import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SABHAH_PRESETS } from '../data/adhkar';
import { toArabicDigits } from '../data/surahs';
import {
  buildVoiceSegmentRecord,
  countPhraseInTranscript,
  rmsPercentile,
  createVoiceprintFromSegments,
  BAND_COLORS,
  BAND_NAMES,
  letterBand,
  growVoiceprint,
  judgeSegmentCriteria,
  yesCount,
  MatchTier,
  VoiceprintID,
  VoiceprintMatchResult,
  VoiceSegmentRecord,
} from '../utils/kaleemAudio';
import { CriteriaCounts, ReviewState, VoiceWaveformTimeline } from './VoiceWaveformTimeline';
import {
  Check,
  FileAudio,
  Fingerprint,
  Mic,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

const VOICEPRINTS_STORAGE_KEY = 'kaleem_voice_sabhah_prints_v1';
const TARGET_OPTIONS = [33, 99, 100, 0] as const;
const BEAD_COUNT = 33;
const CALIBRATION_REPS = 5;
/** Lama: the beads on top are one second of sound, a bead every 20 ms. */
const SECOND_BEADS = 50;
const idleBeads = () => Array.from({ length: SECOND_BEADS }, () => 0.05);
const EMPTY_CRITERIA: CriteriaCounts = { segments: 0, peaks: 0, duration: 0, contour: 0, signature: 0, text: 0 };
const EMPTY_REVIEW: ReviewState = { instant: 0, average: 0, windows: 0, lastValues: [] };

function loadVoiceprints(): VoiceprintID[] {
  try {
    const raw = localStorage.getItem(VOICEPRINTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function tierColorClass(tier: MatchTier): string {
  if (tier === 'exact') return 'text-[#10B968] dark:text-[#22E584]';
  if (tier === 'close') return 'text-[#15803D] dark:text-[#4ADE80]';
  return 'text-[#EA580C] dark:text-[#FB923C]';
}

interface VoiceSabhahPanelProps {
  initialPhraseText?: string;
  initialPhraseTarget?: number;
  totalDailyTasbih: number;
  onRecordTasbih: (linkedDhikrId?: string, target?: number) => void;
}

type EngineMode = 'idle' | 'calibrating_noise' | 'enrolling' | 'listening';
type AudioInputSource = 'none' | 'mic' | 'file';

export const VoiceSabhahPanel: React.FC<VoiceSabhahPanelProps> = ({
  initialPhraseText,
  initialPhraseTarget,
  totalDailyTasbih,
  onRecordTasbih,
}) => {
  const [voiceprints, setVoiceprints] = useState<VoiceprintID[]>(() => loadVoiceprints());
  const [selectedVpId, setSelectedVpId] = useState<string | null>(() => {
    const saved = loadVoiceprints();
    return saved[0]?.id ?? null;
  });

  // Active phrase & target (mirrors regular SabhahView)
  const [activePhraseText, setActivePhraseText] = useState<string>(
    initialPhraseText || SABHAH_PRESETS[0].text
  );
  const [activePhraseSource, setActivePhraseSource] = useState<string>(
    SABHAH_PRESETS[0].source
  );
  const [target, setTarget] = useState<number>(initialPhraseTarget || 33);
  const [count, setCount] = useState<number>(0);
  const [cycles, setCycles] = useState<number>(0);

  // Live Engine & Sound Levels State
  const [mode, setMode] = useState<EngineMode>('idle');
  const [inputSource, setInputSource] = useState<AudioInputSource>('none');
  const [micError, setMicError] = useState<string | null>(null);
  const [liveLevel, setLiveLevel] = useState<number>(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => idleBeads());
  const [liveWaveSamples, setLiveWaveSamples] = useState<number[]>([]);
  const [liveDurationMs, setLiveDurationMs] = useState<number>(0);
  const [isSpeakingNow, setIsSpeakingNow] = useState<boolean>(false);
  const [thresholdPct, setThresholdPct] = useState<number>(64);

  // 5-Repetition First Test Calibration & Live Segments
  const [calibrationSegments, setCalibrationSegments] = useState<VoiceSegmentRecord[]>([]);
  const [liveSegments, setLiveSegments] = useState<VoiceSegmentRecord[]>([]);
  const [lastMatch, setLastMatch] = useState<VoiceprintMatchResult | null>(null);
  const [matchPulse, setMatchPulse] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Uploaded Local Audio File State (رفع ملف صوتي من اللابتوب)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string | null>(null);
  const [isFilePaused, setIsFilePaused] = useState<boolean>(false);
  const [fileCurrentSec, setFileCurrentSec] = useState<number>(0);
  const [fileDurationSec, setFileDurationSec] = useState<number>(0);

  // Audio Graph Refs
  const streamRef = useRef<MediaStream | null>(null);
  const fileAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  // Mutable DSP Segment Buffers for 60fps loop + instant Sabhah tap
  const segmentRmsRef = useRef<number[]>([]);
  // Lama: the hiss share (above 3 kHz) of each frame, in step with segmentRmsRef — where س، غ، ف show
  const segmentHfRef = useRef<number[]>([]);
  // every frame heard during the five-tap training — to learn the room's silence and her speaking level
  const trainingRmsRef = useRef<number[]>([]);
  const segmentWaveRef = useRef<number[]>([]);
  const segmentStartMsRef = useRef<number>(0);
  const segmentSpeechStartMsRef = useRef<number>(0);
  const calibrationSegmentsRef = useRef<VoiceSegmentRecord[]>([]);
  calibrationSegmentsRef.current = calibrationSegments;

  const modeRef = useRef<EngineMode>('idle');
  modeRef.current = mode;
  const thresholdRef = useRef<number>(thresholdPct);
  thresholdRef.current = thresholdPct;
  const phraseRef = useRef<string>(activePhraseText);
  phraseRef.current = activePhraseText;
  const targetRef = useRef<number>(target);
  targetRef.current = target;

  const activeVp = voiceprints.find((v) => v.id === selectedVpId) ?? null;
  // Lama: the models are tied to the dhikr; up to three per dhikr — loud, normal, soft (optional)
  const [trainLevel, setTrainLevel] = useState<'loud' | 'normal' | 'soft'>('normal');
  const trainLevelRef = useRef(trainLevel);
  trainLevelRef.current = trainLevel;
  const phraseModels = voiceprints.filter((v) => v.label === activePhraseText);
  const phraseModelsRef = useRef<VoiceprintID[]>(phraseModels);
  phraseModelsRef.current = phraseModels;

  /** Builds the part against every model of this dhikr and keeps the one nearest to yes. */
  const buildAgainstModels = useCallback(
    (frames: number[], hf: number[], durationMs: number, manualBoundary: boolean) => {
      const models = phraseModelsRef.current.length > 0 ? phraseModelsRef.current : activeVpRef.current ? [activeVpRef.current] : [];
      let best: { ref: VoiceprintID; seg: VoiceSegmentRecord; yes: number } | null = null;
      for (const ref of models) {
        const seg = buildVoiceSegmentRecord({
          index: Date.now() % 1000,
          rawFrames: frames,
          hfFrames: hf,
          durationMs,
          referenceVp: ref,
          thresholdPct: thresholdRef.current,
          manualBoundary,
        });
        const yes = yesCount(judgeSegmentCriteria(ref, seg));
        if (!best || yes > best.yes) best = { ref, seg, yes };
      }
      return best;
    },
    []
  );
  const activeVpRef = useRef<VoiceprintID | null>(activeVp);
  activeVpRef.current = activeVp;

  // Persist recorded voiceprints
  useEffect(() => {
    try {
      localStorage.setItem(VOICEPRINTS_STORAGE_KEY, JSON.stringify(voiceprints));
    } catch {
      // ignore
    }
  }, [voiceprints]);

  // Revoke object URL on change/unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (uploadedFileUrl) {
        URL.revokeObjectURL(uploadedFileUrl);
      }
    };
  }, [uploadedFileUrl]);

  // Lama: each yardstick counted on its own, so a test recording shows which one is truest
  const [criteriaCounts, setCriteriaCounts] = useState<CriteriaCounts>(EMPTY_CRITERIA);
  // Lama: in the moment the count takes the answer nearest to yes (any yardstick); every five seconds
  // a review replaces that window with the true average of the yardsticks
  const windowRef = useRef({ peaks: 0, duration: 0, contour: 0, signature: 0, instant: 0, textAtStart: 0 });
  const [review, setReview] = useState<ReviewState>(EMPTY_REVIEW);
  const reviewedTotalRef = useRef(0);
  const liveBaseRef = useRef(0);
  // «نموذج N» and «أستغفر الله k» keep counting on from the training taps
  const modelNoRef = useRef(0);
  const dhikrNoRef = useRef(0);
  const countRef = useRef(0);

  const tallyCriteria = useCallback((ref: VoiceprintID, seg: VoiceSegmentRecord) => {
    const v = judgeSegmentCriteria(ref, seg);
    const w = windowRef.current;
    w.peaks += v.peaks ? 1 : 0;
    w.duration += v.duration ? 1 : 0;
    w.contour += v.contour ? 1 : 0;
    w.signature += v.signature ? 1 : 0;
    const nearestYes = v.peaks || v.duration || v.contour || v.signature;
    if (nearestYes) w.instant += 1;
    setReview((r) => ({ ...r, instant: r.instant + (nearestYes ? 1 : 0) }));
    setCriteriaCounts((c) => ({
      ...c,
      segments: c.segments + 1,
      peaks: c.peaks + (v.peaks ? 1 : 0),
      duration: c.duration + (v.duration ? 1 : 0),
      contour: c.contour + (v.contour ? 1 : 0),
      signature: c.signature + (v.signature ? 1 : 0),
    }));
    return nearestYes;
  }, []);

  const criteriaRef = useRef<CriteriaCounts>(EMPTY_CRITERIA);
  criteriaRef.current = criteriaCounts;
  countRef.current = count;

  const resetReview = useCallback(() => {
    modelNoRef.current = calibrationSegmentsRef.current.length || (activeVpRef.current?.calibrationSegments?.slice(0, 5).length ?? 0);
    dhikrNoRef.current = modelNoRef.current;
    windowRef.current = { peaks: 0, duration: 0, contour: 0, signature: 0, instant: 0, textAtStart: criteriaRef.current.text ?? 0 };
    reviewedTotalRef.current = 0;
    liveBaseRef.current = countRef.current;
    setReview(EMPTY_REVIEW);
  }, []);

  // every five seconds while listening: the true average of the yardsticks replaces the window's instant count
  useEffect(() => {
    if (mode !== 'listening') return;
    resetReview();
    const id = window.setInterval(() => {
      const w = windowRef.current;
      const text = criteriaRef.current.text;
      const values = [w.peaks, w.duration, w.contour, w.signature];
      if (text !== null && textAliveRef.current) values.push(Math.max(0, text - w.textAtStart));
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const before = Math.round(reviewedTotalRef.current);
      reviewedTotalRef.current += mean;
      const after = Math.round(reviewedTotalRef.current);
      const correction = after - before - w.instant;
      if (correction !== 0) setCount((prev) => Math.max(0, prev + correction));
      setReview((r) => ({ ...r, average: after, windows: r.windows + 1, lastValues: values }));
      windowRef.current = { peaks: 0, duration: 0, contour: 0, signature: 0, instant: 0, textAtStart: text ?? 0 };
    }, 5000);
    return () => window.clearInterval(id);
  }, [mode, resetReview]);

  // التعرّف بالكتابة: the browser's speech-to-text hears the microphone and counts the dhikr's words
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const transcriptCountBaseRef = useRef(0);
  // the text yardstick joins the average only once the speech service actually answers
  const textAliveRef = useRef(false);
  const stopTranscriptCounter = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    try {
      rec?.stop();
    } catch {
      // ignore
    }
  }, []);
  const startTranscriptCounter = useCallback(() => {
    stopTranscriptCounter();
    const w = window as unknown as Record<string, any>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setCriteriaCounts((c) => ({ ...c, text: null }));
      return;
    }
    transcriptCountBaseRef.current = 0;
    setCriteriaCounts((c) => ({ ...c, text: 0 }));
    const begin = () => {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = false;
      let heardThisRun = 0;
      rec.onresult = (event: any) => {
        textAliveRef.current = true;
        let full = '';
        for (let i = 0; i < event.results.length; i++) full += `${event.results[i][0]?.transcript ?? ''} `;
        heardThisRun = countPhraseInTranscript(full, phraseRef.current);
        setCriteriaCounts((c) => ({ ...c, text: transcriptCountBaseRef.current + heardThisRun }));
      };
      rec.onerror = (ev: any) => {
        // no permission, or the speech service can't be reached: show «—», not a false zero
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'network') {
          recognitionRef.current = null;
          setCriteriaCounts((c) => ({ ...c, text: null }));
        }
      };
      // The browser ends a session after a pause; carry the count over and keep listening
      rec.onend = () => {
        transcriptCountBaseRef.current += heardThisRun;
        if (recognitionRef.current === rec) begin();
      };
      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        recognitionRef.current = null;
      }
    };
    begin();
  }, [stopTranscriptCounter]);

  const resetActiveSegmentBuffer = useCallback(() => {
    const now = performance.now();
    segmentRmsRef.current = [];
    segmentHfRef.current = [];
    segmentWaveRef.current = [];
    segmentStartMsRef.current = now;
    segmentSpeechStartMsRef.current = 0;
    setLiveWaveSamples([]);
    setLiveDurationMs(0);
  }, []);

  const stopAudioEngine = useCallback(() => {
    stopTranscriptCounter();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (fileAudioRef.current) {
      try {
        fileAudioRef.current.pause();
        fileAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      fileAudioRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    analyserRef.current = null;
    setMode('idle');
    modeRef.current = 'idle';
    setInputSource('none');
    setIsFilePaused(false);
    setLiveLevel(0);
    setLiveBars(idleBeads());
    setLiveWaveSamples([]);
    setLiveDurationMs(0);
    setIsSpeakingNow(false);
  }, [stopTranscriptCounter]);

  useEffect(() => {
    return () => stopAudioEngine();
  }, [stopAudioEngine]);

  const incrementCounter = useCallback(
    (linkedId?: string, effectiveTarget?: number) => {
      const t = effectiveTarget ?? targetRef.current;
      onRecordTasbih(linkedId, t > 0 ? t : 33);
      setMatchPulse(true);
      window.setTimeout(() => setMatchPulse(false), 380);

      setCount((prev) => {
        const next = prev + 1;
        if (t > 0 && next >= t) {
          setCycles((c) => c + 1);
          return 0;
        }
        return next;
      });
    },
    [onRecordTasbih]
  );

  /**
   * Stamps a thin RED vertical boundary line (نهاية جزء وبداية جزء جديد) on the sound-level strip:
   * - In 5-rep enrollment: evaluates against prior repetitions & builds Voiceprint ID on rep 5.
   * - In live listening: evaluates against active Voiceprint ID & increments counter.
   * - In idle mode: works cleanly just like the regular Sabhah!
   */
  const handleSabhahRingTap = useCallback(() => {
    const currentMode = modeRef.current;

    if (currentMode === 'idle' || currentMode === 'calibrating_noise') {
      incrementCounter(activeVpRef.current?.id, targetRef.current);
      return;
    }

    const now = performance.now();
    const effectiveStart =
      segmentSpeechStartMsRef.current > 0
        ? segmentSpeechStartMsRef.current
        : segmentStartMsRef.current || now - 900;
    const durationMs = Math.max(280, now - effectiveStart);
    const capturedFrames = [...segmentRmsRef.current];
    const capturedHf = [...segmentHfRef.current];

    if (currentMode === 'enrolling') {
      const existing = calibrationSegmentsRef.current;
      const runningRef =
        existing.length > 0
          ? createVoiceprintFromSegments({
              label: phraseRef.current,
              target: targetRef.current || 33,
              segments: existing,
            })
          : null;

      const newSeg = buildVoiceSegmentRecord({
        index: existing.length + 1,
        rawFrames: capturedFrames,
        hfFrames: capturedHf,
        durationMs,
        referenceVp: runningRef,
        thresholdPct: thresholdRef.current,
        manualBoundary: true,
      });

      newSeg.modelNo = existing.length + 1;
      newSeg.dhikrNo = existing.length + 1;
      const nextList = [...existing, newSeg];
      setCalibrationSegments(nextList);
      calibrationSegmentsRef.current = nextList;
      incrementCounter(undefined, targetRef.current);

      setLastMatch({
        matched: newSeg.matched,
        overallScore: newSeg.overallScore,
        durationScore: newSeg.durationScore,
        boundaryScore: newSeg.boundaryScore,
        peaksScore: newSeg.peaksScore,
        durationTier: newSeg.durationTier,
        peaksTier: newSeg.peaksTier,
        candidateDurationMs: newSeg.durationMs,
        candidateEnvelope: newSeg.envelope,
        candidatePeaks: newSeg.peakIndices,
        candidatePeakSpan: newSeg.peakSpan,
      });

      resetActiveSegmentBuffer();

      if (nextList.length >= CALIBRATION_REPS) {
        const heard = trainingRmsRef.current;
        const created = createVoiceprintFromSegments({
          label: phraseRef.current,
          target: targetRef.current || 33,
          segments: nextList,
          silenceRms: rmsPercentile(heard, 0.15),
          speechRms: rmsPercentile(heard, 0.9),
        });
        created.level = trainLevelRef.current;
        setVoiceprints((prev) => [
          created,
          ...prev.filter((v) => !(v.label === created.label && (v.level ?? 'normal') === created.level)),
        ]);
        setSelectedVpId(created.id);
        activeVpRef.current = created;
        setLiveSegments(nextList);
        const silencePct = created.speechRms
          ? Math.round(((created.silenceRms ?? 0) / created.speechRms) * 100)
          : 0;
        setStatusBanner(
          `اكتملت العينات الخمس واعتُمدت البصمة (${created.code}) — صمت الغرفة ≈ ${toArabicDigits(silencePct)}٪ من صوتك · القيم المتكررة: ${toArabicDigits(created.hissBins?.length ?? 0)} صفير (س غ ف) و${toArabicDigits(created.valleyBins?.length ?? 0)} قاع — أكملي بدون يديك.`
        );
        setMode('listening');
        modeRef.current = 'listening';
      }
      return;
    }

    if (currentMode === 'listening') {
      const best = buildAgainstModels(capturedFrames, capturedHf, durationMs, true);
      const refVp = best?.ref ?? activeVpRef.current;
      if (best) {
        const seg = best.seg;
        tallyCriteria(best.ref, seg);
        modelNoRef.current += 1;
        dhikrNoRef.current += 1;
        seg.modelNo = modelNoRef.current;
        seg.dhikrNo = dhikrNoRef.current;
        setLiveSegments((prev) => [...prev.slice(-11), seg]);
        setLastMatch({
          matched: seg.matched,
          overallScore: seg.overallScore,
          durationScore: seg.durationScore,
          boundaryScore: seg.boundaryScore,
          peaksScore: seg.peaksScore,
          durationTier: seg.durationTier,
          peaksTier: seg.peaksTier,
          candidateDurationMs: seg.durationMs,
          candidateEnvelope: seg.envelope,
          candidatePeaks: seg.peakIndices,
          candidatePeakSpan: seg.peakSpan,
        });
      }
      incrementCounter(refVp?.id, targetRef.current);
      resetActiveSegmentBuffer();
    }
  }, [incrementCounter, resetActiveSegmentBuffer, tallyCriteria, buildAgainstModels]);

  // Support Spacebar tap just like the regular Sabhah
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleSabhahRingTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSabhahRingTap]);

  /**
   * Shared real-time Web Audio DSP loop used by BOTH:
   * 1. Live Microphone (`sourceKind = 'mic'`)
   * 2. Uploaded Audio File from Laptop (`sourceKind = 'file'`)
   */
  const runAnalyserDspLoop = useCallback(
    (
      analyser: AnalyserNode,
      targetMode: 'enrolling' | 'listening',
      sourceKind: 'mic' | 'file',
      audioEl?: HTMLAudioElement
    ) => {
      const timeData = new Float32Array(analyser.fftSize);
      // the last second of levels, for the bead strip on top
      const secondHistory: { t: number; v: number }[] = [];
      const lastSecondBeads = (now: number): number[] => {
        while (secondHistory.length > 0 && secondHistory[0].t < now - 1000) secondHistory.shift();
        const beads = new Array<number>(SECOND_BEADS).fill(0);
        for (const h of secondHistory) {
          const b = Math.min(SECOND_BEADS - 1, Math.floor(((h.t - (now - 1000)) / 1000) * SECOND_BEADS));
          if (h.v > beads[b]) beads[b] = h.v;
        }
        return beads;
      };
      const noiseSamples: number[] = [];
      const startedAt = performance.now();

      // Adaptive thresholds (for uploaded files, skip room noise wait & adapt cleanly to recording floor)
      let noiseFloor = sourceKind === 'file' ? 0.012 : 0.015;
      let speechOnsetThreshold = sourceKind === 'file' ? 0.024 : 0.036;
      let speechOffsetThreshold = sourceKind === 'file' ? 0.016 : 0.022;

      if (sourceKind === 'file') {
        resetActiveSegmentBuffer();
        setMode(targetMode);
        modeRef.current = targetMode;
      } else {
        setMode('calibrating_noise');
        modeRef.current = 'calibrating_noise';
      }

      let inSpeech = false;
      // Lama: the range is the speaker's own — from 0 up to her loudest peak. The first utterance
      // starts at its first peak and teaches the level; after that the thresholds follow it.
      let voicePeak = 0;
      let segmentMax = 0;
      let roomFloor = 0;
      let silenceStartMs = 0;
      let lastUiUpdate = 0;
      let phaseCounter = 0;

      // hiss share: power above 3 kHz over all power, per frame
      const spectrum = new Float32Array(analyser.frequencyBinCount);
      const hiBin = Math.max(1, Math.round(3000 / (analyser.context.sampleRate / analyser.fftSize)));
      const computeHiss = (): number => {
        analyser.getFloatFrequencyData(spectrum);
        let all = 0;
        let hi = 0;
        for (let k = 1; k < spectrum.length; k++) {
          const pw = Math.pow(10, spectrum[k] / 10);
          all += pw;
          if (k >= hiBin) hi += pw;
        }
        return all > 0 ? hi / all : 0;
      };

      const computeFrame = (): { rms: number; signedPeak: number } => {
        analyser.getFloatTimeDomainData(timeData);
        let sumSq = 0;
        let maxAbs = 0;
        let signed = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i];
          sumSq += v * v;
          if (Math.abs(v) > maxAbs) {
            maxAbs = Math.abs(v);
            signed = v;
          }
        }
        return {
          rms: Math.sqrt(sumSq / timeData.length),
          signedPeak: signed,
        };
      };

      const commitAutoDetectedSegment = (cleanFrames: number[], spokenDurationMs: number, cleanHf: number[]) => {
        if (spokenDurationMs >= 240 && cleanFrames.length >= 5 && activeVpRef.current) {
          const best = buildAgainstModels(cleanFrames, cleanHf, spokenDurationMs, false)!;
          const refVp = best.ref;
          const seg = best.seg;
          const nearestYes = tallyCriteria(refVp, seg);
          modelNoRef.current += 1;
          seg.modelNo = modelNoRef.current;
          if (nearestYes) {
            dhikrNoRef.current += 1;
            seg.dhikrNo = dhikrNoRef.current;
          }
          // grows with use: a part most yardsticks agree on, letters included, joins the model
          const verdict = judgeSegmentCriteria(refVp, seg);
          if (verdict.signature && yesCount(verdict) >= 3) {
            setVoiceprints((prev) => prev.map((v) => (v.id === refVp.id ? growVoiceprint(v, seg) : v)));
          }
          setLiveSegments((prev) => [...prev.slice(-11), seg]);
          setLastMatch({
            matched: seg.matched,
            overallScore: seg.overallScore,
            durationScore: seg.durationScore,
            boundaryScore: seg.boundaryScore,
            peaksScore: seg.peaksScore,
            durationTier: seg.durationTier,
            peaksTier: seg.peaksTier,
            candidateDurationMs: seg.durationMs,
            candidateEnvelope: seg.envelope,
            candidatePeaks: seg.peakIndices,
            candidatePeakSpan: seg.peakSpan,
          });
          if (nearestYes) {
            incrementCounter(refVp.id, targetRef.current);
          }
        }
        resetActiveSegmentBuffer();
      };

      const tick = (now: number) => {
        if (!analyserRef.current) return;

        // If uploaded file is paused, keep idle visually without advancing segment timer
        if (audioEl && audioEl.paused && !audioEl.ended) {
          if (now - lastUiUpdate > 80) {
            lastUiUpdate = now;
            setLiveLevel(0);
            setLiveBars(idleBeads());
            setIsSpeakingNow(false);
          }
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const { rms, signedPeak } = computeFrame();
        const hiss = computeHiss();
        phaseCounter += 1;

        if (modeRef.current === 'calibrating_noise') {
          noiseSamples.push(rms);
          if (now - startedAt >= 300) {
            const avgNoise =
              noiseSamples.reduce((a, b) => a + b, 0) / Math.max(1, noiseSamples.length);
            noiseFloor = Math.max(0.008, Math.min(0.055, avgNoise));
            speechOnsetThreshold = Math.max(0.024, noiseFloor * 2.25);
            speechOffsetThreshold = Math.max(0.015, noiseFloor * 1.5);
            resetActiveSegmentBuffer();
            setMode(targetMode);
            modeRef.current = targetMode;
          }
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const speakingNow = rms >= speechOffsetThreshold;
        const gain = sourceKind === 'file' ? 4.8 : 9.5;
        const normAmp = Math.min(1, rms * gain);
        const sign =
          Math.abs(signedPeak) > 0.002
            ? Math.sign(signedPeak)
            : phaseCounter % 2 === 0
            ? 1
            : -1;
        const waveVal = Number((normAmp * sign).toFixed(3));
        secondHistory.push({ t: now, v: normAmp });

        if (modeRef.current === 'enrolling') {
          trainingRmsRef.current.push(rms);
          if (segmentSpeechStartMsRef.current === 0 && rms >= speechOnsetThreshold) {
            segmentSpeechStartMsRef.current = now;
            segmentRmsRef.current = [rms];
            segmentHfRef.current = [hiss];
          } else if (segmentSpeechStartMsRef.current > 0) {
            segmentRmsRef.current.push(rms);
            segmentHfRef.current.push(hiss);
          } else if (segmentRmsRef.current.length < 40) {
            segmentRmsRef.current.push(rms);
            segmentHfRef.current.push(hiss);
          }

          segmentWaveRef.current.push(waveVal);
          if (segmentWaveRef.current.length > 72) segmentWaveRef.current.shift();

          if (now - lastUiUpdate > 38) {
            lastUiUpdate = now;
            const bars = lastSecondBeads(now);
            setLiveLevel(normAmp);
            setLiveBars(bars);
            setIsSpeakingNow(speakingNow);
            setLiveWaveSamples([...segmentWaveRef.current]);
            const refStart =
              segmentSpeechStartMsRef.current > 0
                ? segmentSpeechStartMsRef.current
                : segmentStartMsRef.current;
            setLiveDurationMs(
              segmentSpeechStartMsRef.current > 0 ? Math.max(0, now - refStart) : 0
            );
            if (audioEl) {
              setFileCurrentSec(audioEl.currentTime || 0);
              if (Number.isFinite(audioEl.duration)) setFileDurationSec(audioEl.duration);
            }
          }
        } else if (modeRef.current === 'listening') {
          segmentWaveRef.current.push(waveVal);
          if (segmentWaveRef.current.length > 72) segmentWaveRef.current.shift();

          // Lama's rule (الكلام والصمت): a part starts at the first high wave and ends at the first silence — one part each
          const silenceBreakMs = 150;
          // After training: the room's silence is learned (and keeps learning between utterances),
          // her speaking level too — the cutter sits between them instead of at a zero silence
          // with loud / normal / soft models, the softest speaking level sets the bar so soft recitation still cuts in
          const models = phraseModelsRef.current.length > 0 ? phraseModelsRef.current : activeVpRef.current ? [activeVpRef.current] : [];
          const speechLevels = models.map((m) => m.speechRms ?? 0).filter((v) => v > 0);
          const speechLevel = speechLevels.length > 0 ? Math.min(...speechLevels) : 0;
          const silences = models.map((m) => m.silenceRms ?? 0).filter((v) => v > 0);
          if (roomFloor === 0 && silences.length > 0) roomFloor = Math.min(...silences);
          const highWaveThreshold =
            speechLevel > roomFloor && roomFloor > 0
              ? roomFloor + (speechLevel - roomFloor) * 0.45
              : voicePeak > 0
              ? Math.max(speechOnsetThreshold, voicePeak * 0.45)
              : speechOnsetThreshold * 2;
          const silenceThreshold =
            speechLevel > roomFloor && roomFloor > 0
              ? roomFloor + (speechLevel - roomFloor) * 0.15
              : voicePeak > 0
              ? Math.max(speechOffsetThreshold, voicePeak * 0.12)
              : speechOffsetThreshold;

          if (!inSpeech) {
            if (rms >= highWaveThreshold) {
              inSpeech = true;
              segmentSpeechStartMsRef.current = now;
              silenceStartMs = 0;
              segmentRmsRef.current = [rms];
              segmentHfRef.current = [hiss];
              segmentMax = rms;
              setIsSpeakingNow(true);
            } else if (roomFloor > 0 && rms < silenceThreshold) {
              // between utterances: keep learning what this room's silence is
              roomFloor = roomFloor * 0.98 + rms * 0.02;
            }
          } else {
            segmentRmsRef.current.push(rms);
            segmentHfRef.current.push(hiss);
            if (rms > segmentMax) segmentMax = rms;

            if (rms < silenceThreshold) {
              if (silenceStartMs === 0) silenceStartMs = now;
              if (now - silenceStartMs >= silenceBreakMs) {
                const spokenDurationMs = silenceStartMs - segmentSpeechStartMsRef.current;
                const trimCount = Math.min(segmentRmsRef.current.length - 1, 10);
                const keep = Math.max(4, segmentRmsRef.current.length - trimCount);
                const cleanFrames = segmentRmsRef.current.slice(0, keep);
                const cleanHf = segmentHfRef.current.slice(0, keep);
                inSpeech = false;
                silenceStartMs = 0;
                setIsSpeakingNow(false);
                // learn her level: the loudest peak so far, slowly easing if she speaks softer
                voicePeak = voicePeak > 0 ? Math.max(segmentMax, voicePeak * 0.9) : segmentMax;
                commitAutoDetectedSegment(cleanFrames, spokenDurationMs, cleanHf);
              }
            } else {
              silenceStartMs = 0;
            }
          }

          if (now - lastUiUpdate > 38) {
            lastUiUpdate = now;
            const bars = lastSecondBeads(now);
            setLiveLevel(normAmp);
            setLiveBars(bars);
            setLiveWaveSamples([...segmentWaveRef.current]);
            setLiveDurationMs(
              inSpeech && segmentSpeechStartMsRef.current > 0
                ? Math.max(0, now - segmentSpeechStartMsRef.current)
                : 0
            );
            if (audioEl) {
              setFileCurrentSec(audioEl.currentTime || 0);
              if (Number.isFinite(audioEl.duration)) setFileDurationSec(audioEl.duration);
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [incrementCounter, resetActiveSegmentBuffer, tallyCriteria, buildAgainstModels]
  );

  /** Starts real Microphone Web Audio DSP capture */
  const startMicSession = useCallback(
    async (targetMode: 'enrolling' | 'listening') => {
      setMicError(null);
      setStatusBanner(null);
      stopAudioEngine();

      if (targetMode === 'enrolling') {
        setCalibrationSegments([]);
        trainingRmsRef.current = [];
        calibrationSegmentsRef.current = [];
        setLastMatch(null);
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMicError('المتصفح لا يدعم الوصول إلى الميكروفون؛ يمكنك رفع ملف صوتي من جهازك.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
        });
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        source.connect(analyser);

        streamRef.current = stream;
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        setInputSource('mic');

        runAnalyserDspLoop(analyser, targetMode, 'mic');
        if (targetMode === 'listening') startTranscriptCounter();
      } catch {
        setMicError('يرجى السماح بصلاحية الميكروفون، أو رفع ملف صوتي من جهازك للاختبار.');
        stopAudioEngine();
      }
    },
    [runAnalyserDspLoop, stopAudioEngine, startTranscriptCounter]
  );

  /** Starts REAL Web Audio playback & live sound-level analysis on an uploaded audio file from the laptop */
  const startUploadedFileSession = useCallback(
    async (objectUrl: string, fileName: string, targetMode: 'enrolling' | 'listening') => {
      setMicError(null);
      setStatusBanner(null);
      stopAudioEngine();

      if (targetMode === 'enrolling') {
        setCalibrationSegments([]);
        trainingRmsRef.current = [];
        calibrationSegmentsRef.current = [];
        setLiveSegments([]);
        setLastMatch(null);
        setCount(0);
      }

      try {
        const audio = new Audio(objectUrl);
        audio.preload = 'auto';
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const src = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        src.connect(analyser);
        analyser.connect(ctx.destination);

        fileAudioRef.current = audio;
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        setInputSource('file');
        setIsFilePaused(false);
        setFileCurrentSec(0);

        audio.onloadedmetadata = () => {
          if (Number.isFinite(audio.duration)) setFileDurationSec(audio.duration);
        };
        audio.onended = () => {
          setIsFilePaused(true);
          setIsSpeakingNow(false);
          setLiveLevel(0);
          setLiveBars(idleBeads());
        };

        await audio.play();
        runAnalyserDspLoop(analyser, targetMode, 'file', audio);
        // speech-to-text hears only the microphone
        setCriteriaCounts((c) => ({ ...c, text: null }));

        if (targetMode === 'enrolling') {
          setStatusBanner(
            `يعمل الملف «${fileName}» الآن — اضغط السبحة (أو Space) بنهاية كل ذكر لأول ٥ مرات لبناء البصمة.`
          );
        }
      } catch {
        setMicError('تعذّر تشغيل الملف الصوتي المختار؛ جرّب ملف MP3 أو WAV أو M4A.');
        stopAudioEngine();
      }
    },
    [runAnalyserDspLoop, stopAudioEngine]
  );

  const handleLocalFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so re-selecting the same file works cleanly
    e.target.value = '';
    if (!file) return;

    if (uploadedFileUrl) {
      URL.revokeObjectURL(uploadedFileUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setUploadedFileUrl(nextUrl);
    setUploadedFileName(file.name);
    setFileCurrentSec(0);
    setFileDurationSec(0);

    const startMode: 'enrolling' | 'listening' = activeVp ? 'listening' : 'enrolling';
    startUploadedFileSession(nextUrl, file.name, startMode);
  };

  const handleToggleFilePause = () => {
    const audio = fileAudioRef.current;
    if (!audio) {
      if (uploadedFileUrl && uploadedFileName) {
        startUploadedFileSession(
          uploadedFileUrl,
          uploadedFileName,
          activeVp ? 'listening' : 'enrolling'
        );
      }
      return;
    }
    if (audio.paused || audio.ended) {
      if (audio.ended) audio.currentTime = 0;
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      audio.play().catch(() => {});
      setIsFilePaused(false);
    } else {
      audio.pause();
      setIsFilePaused(true);
    }
  };

  const handleRemoveUploadedFile = () => {
    if (inputSource === 'file') {
      stopAudioEngine();
    }
    if (uploadedFileUrl) {
      URL.revokeObjectURL(uploadedFileUrl);
    }
    setUploadedFileUrl(null);
    setUploadedFileName(null);
    setFileCurrentSec(0);
    setFileDurationSec(0);
  };

  const handleDeleteVoiceprint = (id: string) => {
    if (selectedVpId === id) {
      stopAudioEngine();
      setLastMatch(null);
      setLiveSegments([]);
      setCalibrationSegments([]);
      trainingRmsRef.current = [];
      calibrationSegmentsRef.current = [];
    }
    setVoiceprints((prev) => {
      const next = prev.filter((v) => v.id !== id);
      if (selectedVpId === id) {
        setSelectedVpId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const formatMmSs = (sec: number): string => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${toArabicDigits(String(m).padStart(2, '0'))}:${toArabicDigits(
      String(r).padStart(2, '0')
    )}`;
  };

  const activeBeadIndex = count % BEAD_COUNT;
  const isEnrollingFlow = mode === 'enrolling' || mode === 'calibrating_noise';
  const isActiveCapture = mode === 'enrolling' || mode === 'listening';

  const displayedSegments = isEnrollingFlow
    ? calibrationSegments
    : liveSegments.length > 0
    ? liveSegments
    : activeVp?.calibrationSegments ?? [];

  return (
    <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col md:flex-row bg-[#EFE9DC] mono:bg-[#F3F3F3] dark:bg-[#11100D]">
      {/* Hidden File Input for Uploading Local Audio from Laptop */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleLocalFileSelected}
        className="hidden"
      />

      {/* Right Archival Sidebar — Identical Structure to Regular SabhahView */}
      <aside className="w-full md:w-[270px] shrink-0 border-b md:border-b-0 md:border-l border-[#DFD6C5] mono:border-neutral-200 dark:border-[#2B2620] bg-[#FAF7F0] mono:bg-white dark:bg-[#171512] p-4 flex flex-col justify-between gap-4 overflow-y-auto">
        <div className="space-y-4">
          <div className="pb-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620]">
            <p className="text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
              مثل السبحة العادية · مع شريط مستويات الصوت
            </p>
            <h2 className="font-surah text-2xl font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2] mt-0.5">
              المسبحة الصوتية
            </h2>
          </div>

          {/* Preset Phrases List */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
              أذكار مأثورة للتسبيح الصوتي
            </p>
            <div className="divide-y divide-[#ECE4D4] mono:divide-neutral-200 dark:divide-[#28241E]">
              {SABHAH_PRESETS.map((preset) => {
                const isSelected = activePhraseText === preset.text;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      stopAudioEngine();
                      setActivePhraseText(preset.text);
                      phraseRef.current = preset.text;
                      setActivePhraseSource(preset.source);
                      setTarget(preset.target);
                      setCount(0);
                      setCalibrationSegments([]);
                      trainingRmsRef.current = [];
                      calibrationSegmentsRef.current = [];
                      setLiveSegments([]);
                      setLastMatch(null);
                      // the dhikr's own model (normal first) becomes the active one
                      const own = voiceprints.filter((v) => v.label === preset.text);
                      const pick = own.find((v) => (v.level ?? 'normal') === 'normal') ?? own[0];
                      if (pick) {
                        setSelectedVpId(pick.id);
                        setLiveSegments(pick.calibrationSegments ?? []);
                      }
                    }}
                    className={`w-full py-2 px-2 text-right rounded-md transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#EFE7D6] mono:bg-neutral-100 dark:bg-[#24201B] text-[#14532D] mono:text-black dark:text-[#4ADE80]'
                        : 'text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8] hover:bg-[#F5EFE2] mono:hover:bg-neutral-50 dark:hover:bg-[#1F1C18]'
                    }`}
                  >
                    <span className="font-quran text-sm truncate">{preset.text}</span>
                    <span className="text-[10.5px] tabular-nums opacity-70 shrink-0">
                      {toArabicDigits(preset.target)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Saved Voiceprint IDs */}
          {voiceprints.length > 0 && (
            <div className="pt-2 border-t border-[#E6DEC9] dark:border-[#2B2620] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#7A6F5D] dark:text-[#9E9484]">
                <span className="font-medium inline-flex items-center gap-1">
                  <Fingerprint className="w-3.5 h-3.5 text-[#14532D] dark:text-[#4ADE80]" />
                  <span>البصمات المسجّلة (ID)</span>
                </span>
                <span className="tabular-nums">{toArabicDigits(voiceprints.length)}</span>
              </div>
              <div className="space-y-1 max-h-[130px] overflow-y-auto">
                {voiceprints.map((vp) => {
                  const isSel = vp.id === selectedVpId;
                  return (
                    <div
                      key={vp.id}
                      className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 ${
                        isSel
                          ? 'border-[#14532D] mono:border-black dark:border-[#4ADE80] bg-[#EFE7D5]/80 dark:bg-[#24201B]'
                          : 'border-[#E6DEC9] dark:border-[#2E2922] bg-[#FCF9F2] dark:bg-[#1B1916]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          stopAudioEngine();
                          setSelectedVpId(vp.id);
                          setActivePhraseText(vp.label);
                          phraseRef.current = vp.label;
                          setActivePhraseSource(`بصمة صوتية محفوظة · ${vp.code}`);
                          setTarget(vp.target);
                          setLiveSegments(vp.calibrationSegments ?? []);
                          setCount(0);
                          setLastMatch(null);
                        }}
                        className="flex-1 min-w-0 text-right cursor-pointer"
                      >
                        <div className="font-quran text-xs font-semibold text-[#1C1917] dark:text-[#F5EFE2] truncate">
                          {vp.label}
                        </div>
                        <div className="text-[9.5px] font-mono text-[#14532D] dark:text-[#4ADE80] tabular-nums">
                          {vp.code} · {toArabicDigits((vp.durationMs / 1000).toFixed(1))} ث ·{' '}
                          {vp.level === 'loud' ? 'عالٍ' : vp.level === 'soft' ? 'منخفض' : 'عادي'}
                          {vp.learnedCount ? ` · تعلّم من ${toArabicDigits(vp.learnedCount)}` : ''}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVoiceprint(vp.id)}
                        aria-label="حذف البصمة"
                        className="w-6 h-6 rounded inline-flex items-center justify-center text-[#9A3412]/80 hover:bg-[#E7DFCF] dark:text-[#F87171] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Bottom Totals + Upload Audio File from Laptop */}
        <div className="pt-3 border-t border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
              إجمالي تسبيح اليوم
            </span>
            <span className="font-bold tabular-nums text-[#14532D] mono:text-black dark:text-[#4ADE80]">
              {toArabicDigits(totalDailyTasbih)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-9 rounded-lg border border-[#14532D]/40 mono:border-black bg-[#14532D]/8 hover:bg-[#14532D]/15 dark:bg-[#4ADE80]/12 text-[#14532D] mono:text-black dark:text-[#6EE7B7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>رفع صوت من الجهاز</span>
          </button>
        </div>
      </aside>

      {/* Main Stage: Calm Centered Sabhah + Sound Levels Strip Directly Underneath */}
      <main className="flex-1 min-w-0 min-h-0 mushaf-paper flex flex-col items-center justify-center px-4 sm:px-6 py-4 text-center overflow-y-auto">
        <div className="w-full flex flex-col items-center gap-3.5">
          {micError && (
            <div className="w-full p-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
              {micError}
            </div>
          )}

          {statusBanner && (
            <div className="w-full px-3 py-2 rounded-xl border border-[#14532D]/30 bg-[#14532D]/10 dark:bg-[#2E7D4F]/20 text-xs text-[#14532D] dark:text-[#6EE7B7] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-right">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{statusBanner}</span>
              </span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-[10.5px] underline cursor-pointer shrink-0"
              >
                إخفاء
              </button>
            </div>
          )}

          {/* Phrase Header */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-center gap-2 text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] flex-wrap">
              <span>{activePhraseSource}</span>
              {activeVp && !isEnrollingFlow && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-bold text-[#14532D] dark:text-[#4ADE80]">
                    ID: {activeVp.code}
                  </span>
                </>
              )}
            </div>
            {/* Lama: the dhikr coloured by her five sound levels (the lam of «الله» purple) */}
            <p className="font-quran text-2xl sm:text-[28px] leading-[1.7] text-[#181613] mono:text-black dark:text-[#F5EFE2]">
              {activePhraseText.split(' ').map((word, w) => {
                const isAllah = /^(الله|بالله|لله|والله|تالله|فالله)[،,]?$/.test(word.replace(/[\u064B-\u065F\u0670]/g, ''));
                const units: string[] = [];
                for (const c of Array.from(word) as string[]) {
                  if (/[\u064B-\u065F\u0670]/.test(c) && units.length) units[units.length - 1] += c;
                  else units.push(c);
                }
                return (
                  <React.Fragment key={w}>
                    {w > 0 && ' '}
                    {units.map((u, k) => {
                      const band = letterBand(u[0], isAllah && u[0] === 'ل');
                      return (
                        <span key={k} style={band ? { color: BAND_COLORS[band] } : undefined}>
                          {u}
                        </span>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-2 text-[10.5px]">
              {(['ring', 'clear', 'stop', 'hidden'] as const).map((b) => (
                <span key={b} className="font-semibold" style={{ color: BAND_COLORS[b] }}>
                  {BAND_NAMES[b]}
                </span>
              ))}
              <span className="text-[#7A6F5D] dark:text-[#9E9484]">· ٨٠ م.ث لكل حرف</span>
            </div>
            {isEnrollingFlow && (
              <p className="text-[11px] text-[#5D5344] dark:text-[#B8AE9E]">
                الاختبار الأول (٥ مرات): اضغط السبحة بنهاية كل ذكر لوضع{' '}
                <span className="text-[#DC2626] font-semibold">الخط الأحمر</span> ورؤية التطابق بالأسفل
              </p>
            )}
          </div>

          {/* Lama: the sound levels sit beside the sabhah button, not under it — one screen */}
          <div className="w-full flex items-start gap-4">
          {/* 33-Bead Tactile Circular Rosary Ring */}
          <button
            type="button"
            onClick={handleSabhahRingTap}
            aria-label="اضغط للتسبيح أو إعلان نهاية الذكر"
            className="group relative shrink-0 mt-2 w-[186px] h-[186px] sm:w-[202px] sm:h-[202px] rounded-full flex items-center justify-center cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] active:scale-[0.98] transition-transform"
          >
            <svg
              viewBox="0 0 260 260"
              className="absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <circle
                cx="130"
                cy="130"
                r="108"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-[#D5CBB7] mono:text-neutral-300 dark:text-[#353028]"
              />
              {Array.from({ length: BEAD_COUNT }, (_, i) => {
                const angle = (i / BEAD_COUNT) * Math.PI * 2 - Math.PI / 2;
                const cx = 130 + Math.cos(angle) * 108;
                const cy = 130 + Math.sin(angle) * 108;
                const isLit = i < activeBeadIndex;
                const isCurrent = i === activeBeadIndex && count > 0;
                return (
                  <circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r={isCurrent ? 7.2 : isLit ? 5.8 : 4.8}
                    className={
                      isCurrent
                        ? 'fill-[#22E584] mono:fill-black transition-all duration-150'
                        : isLit
                        ? 'fill-[#15803D] mono:fill-neutral-700 dark:fill-[#4ADE80] transition-all duration-150'
                        : 'fill-[#DDD4C1] mono:fill-neutral-300 dark:fill-[#332E27] transition-all duration-150'
                    }
                  />
                );
              })}
            </svg>

            <div
              className={`relative z-10 w-[124px] h-[124px] rounded-full border bg-[#FCF9F2] mono:bg-white dark:bg-[#1E1B17] shadow-[0_10px_24px_-12px_rgba(28,22,14,0.28)] transition-all duration-150 flex flex-col items-center justify-center ${
                matchPulse
                  ? 'scale-105 border-[#22E584] ring-4 ring-[#22E584]/20'
                  : isEnrollingFlow
                  ? 'border-[#EF4444]/80 ring-2 ring-[#EF4444]/20'
                  : 'border-[#DFD6C5] mono:border-neutral-200 dark:border-[#342F27] group-hover:border-[#14532D]'
              }`}
            >
              <span className="text-3xl font-bold tabular-nums text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
                {toArabicDigits(count)}
              </span>
              <span className="text-[10.5px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums mt-0.5">
                {isEnrollingFlow
                  ? `اختبار ${toArabicDigits(calibrationSegments.length)} / ${toArabicDigits(
                      CALIBRATION_REPS
                    )}`
                  : target > 0
                  ? `الهدف ${toArabicDigits(target)}`
                  : 'عدّ مفتوح'}
              </span>
              {isEnrollingFlow ? (
                <span className="text-[9px] font-semibold text-[#DC2626] dark:text-[#F87171] mt-0.5">
                  اضغط بنهاية الذكر
                </span>
              ) : cycles > 0 ? (
                <span className="text-[9.5px] text-[#14532D] dark:text-[#4ADE80] tabular-nums mt-0.5">
                  الدورات: {toArabicDigits(cycles)}
                </span>
              ) : null}
            </div>
          </button>

          {/* SOUND LEVELS STRIP — beside the sabhah ring */}
          <div className="flex-1 min-w-0 space-y-1.5 text-right">
            <VoiceWaveformTimeline
              segments={displayedSegments}
              liveSamples={liveWaveSamples}
              liveBars={liveBars}
              liveLevel={liveLevel}
              liveDurationMs={liveDurationMs}
              isActiveCapture={isActiveCapture && !isFilePaused}
              isCalibrationMode={
                isEnrollingFlow || (!activeVp && displayedSegments.length < CALIBRATION_REPS)
              }
              calibrationTarget={CALIBRATION_REPS}
              isSpeakingNow={isSpeakingNow}
              showMechanismLegend={true}
              compact={true}
              criteriaCounts={isEnrollingFlow ? undefined : criteriaCounts}
              review={mode === 'listening' ? review : undefined}
              phrase={activePhraseText}
              phraseShort={(() => {
                const plain = activePhraseText.replace(/[\u064B-\u065F\u0670]/g, '');
                return plain.split(/\s+/).length > 4 ? activePhraseSource : plain;
              })()}
              trainingSamples={isEnrollingFlow ? calibrationSegments : activeVp?.calibrationSegments ?? []}
            />

            {/* Single-Line 3-Factor Scores + Sensitivity */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px]">
              <div className="flex flex-wrap items-center gap-3 tabular-nums text-[#5D5344] dark:text-[#B8AE9E]">
                <span>
                  المدة:{' '}
                  <strong className={lastMatch ? tierColorClass(lastMatch.durationTier) : ''}>
                    {lastMatch ? `${toArabicDigits(lastMatch.durationScore)}٪` : '—'}
                  </strong>
                </span>
                <span>
                  البداية والنهاية:{' '}
                  <strong className="text-[#DC2626] dark:text-[#F87171]">
                    {lastMatch ? `${toArabicDigits(lastMatch.boundaryScore)}٪` : '—'}
                  </strong>
                </span>
                <span>
                  القمم الفريدة:{' '}
                  <strong className={lastMatch ? tierColorClass(lastMatch.peaksTier) : ''}>
                    {lastMatch ? `${toArabicDigits(lastMatch.peaksScore)}٪` : '—'}
                  </strong>
                </span>
              </div>

              <div className="inline-flex items-center gap-1 text-[10px] text-[#7A6F5D] dark:text-[#9E9484]">
                <span>الدقة:</span>
                {[
                  { label: 'مرن', val: 56 },
                  { label: 'متوازن', val: 64 },
                  { label: 'دقيق', val: 75 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setThresholdPct(opt.val)}
                    className={`px-1.5 py-0.5 rounded font-medium cursor-pointer ${
                      thresholdPct === opt.val
                        ? 'bg-[#14532D] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
                        : 'bg-[#E8DFCE] mono:bg-neutral-200 dark:bg-[#24201B] text-[#5D5344] dark:text-[#B8AE9E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          </div>

          {/* Lama: the dhikr's models — optional loud / normal / soft, each its own five-tap training */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10.5px]">
            <span className="text-[#7A6F5D] dark:text-[#9E9484]">نماذج هذا الذكر (اختياري لدقة أعلى):</span>
            {(
              [
                ['loud', 'صوت عالٍ'],
                ['normal', 'صوت عادي'],
                ['soft', 'صوت منخفض'],
              ] as const
            ).map(([lvl, name]) => {
              const has = phraseModels.some((m) => (m.level ?? 'normal') === lvl);
              const on = trainLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  disabled={isEnrollingFlow}
                  onClick={() => setTrainLevel(lvl)}
                  title={has ? 'مسجّل — اختره ثم «إعادة ٥ مرات» لتسجيله من جديد' : 'غير مسجّل — اختره ثم سجّل ٥ مرات'}
                  className={`h-6 px-2 rounded-full border inline-flex items-center gap-1 cursor-pointer ${
                    on
                      ? 'border-[#14532D] mono:border-black bg-[#14532D] mono:bg-black text-white'
                      : 'border-[#D8CEBC] dark:border-[#363028] text-[#5D5344] dark:text-[#B8AE9E]'
                  }`}
                >
                  <span>{name}</span>
                  <span className={has ? '' : 'opacity-50'}>{has ? '✓' : '—'}</span>
                </button>
              );
            })}
          </div>

          {/* Unified Compact Controls Row */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            {/* Start / Stop Live Mic */}
            <button
              type="button"
              onClick={() => {
                if (isActiveCapture && inputSource === 'mic') {
                  stopAudioEngine();
                } else {
                  startMicSession(activeVp ? 'listening' : 'enrolling');
                }
              }}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isActiveCapture && inputSource === 'mic'
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : 'bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
              }`}
            >
              {isActiveCapture && inputSource === 'mic' ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>إيقاف الميكروفون</span>
                </>
              ) : activeVp ? (
                <>
                  <Radio className="w-3.5 h-3.5" />
                  <span>تشغيل بصوتك</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  <span>اختبار ٥ مرات بصوتك</span>
                </>
              )}
            </button>

            {/* Upload Local Audio File from Laptop */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3.5 rounded-full border border-[#14532D]/45 mono:border-black bg-[#14532D]/8 hover:bg-[#14532D]/15 dark:bg-[#4ADE80]/12 text-[#14532D] mono:text-black dark:text-[#6EE7B7] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>رفع صوت من الجهاز</span>
            </button>

            {/* Re-calibrate 5 reps */}
            {activeVp && !isEnrollingFlow && (
              <button
                type="button"
                onClick={() => {
                  if (uploadedFileUrl && uploadedFileName && inputSource === 'file') {
                    startUploadedFileSession(uploadedFileUrl, uploadedFileName, 'enrolling');
                  } else {
                    startMicSession('enrolling');
                  }
                }}
                title="إعادة اختبار البصمة الصوتية (٥ مرات)"
                className="h-8 px-2.5 rounded-lg border border-[#D8CEBC] dark:border-[#363028] text-[11px] font-medium text-[#5D5344] dark:text-[#B8AE9E] hover:text-[#1C1917] inline-flex items-center gap-1 cursor-pointer"
              >
                <Fingerprint className="w-3.5 h-3.5" />
                <span>إعادة ٥ مرات</span>
              </button>
            )}

            {/* Target Selector */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EFE8DA] mono:bg-neutral-100 dark:bg-[#23201B] border border-[#DFD6C5] mono:border-neutral-200 dark:border-[#322D25]">
              {TARGET_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setTarget(opt);
                    setCount(0);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                    target === opt
                      ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                      : 'text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484]'
                  }`}
                >
                  {opt === 0 ? 'مفتوح' : toArabicDigits(opt)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setCount(0);
                setCycles(0);
                setLiveSegments([]);
                setCalibrationSegments([]);
                trainingRmsRef.current = [];
                calibrationSegmentsRef.current = [];
                setLastMatch(null);
                setCriteriaCounts((c) => ({ ...EMPTY_CRITERIA, text: c.text === null ? null : 0 }));
                transcriptCountBaseRef.current = 0;
                countRef.current = 0;
                resetReview();
              }}
              className="h-8 px-2.5 rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] text-[11px] text-[#6E6352] dark:text-[#A39A8B] hover:text-[#1C1917] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>تصفير</span>
            </button>
          </div>

          {/* Clean Compact Uploaded Audio File Bar (visible whenever user uploads an audio file from laptop) */}
          {uploadedFileName && uploadedFileUrl && (
            <div
              dir="rtl"
              className="w-full px-3 py-2 rounded-xl border border-[#DFD6C5] mono:border-neutral-300 dark:border-[#2E2922] bg-[#FAF7F0] mono:bg-white dark:bg-[#1A1815] flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FileAudio className="w-4 h-4 text-[#14532D] dark:text-[#4ADE80] shrink-0" />
                <span className="font-semibold text-[#1C1917] dark:text-[#F5EFE2] truncate">
                  {uploadedFileName}
                </span>
                {fileDurationSec > 0 && (
                  <span className="text-[10.5px] tabular-nums text-[#7A6F5D] dark:text-[#9E9484] shrink-0">
                    {formatMmSs(fileCurrentSec)} / {formatMmSs(fileDurationSec)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleFilePause}
                  className="h-7 px-2.5 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  {inputSource === 'file' && !isFilePaused ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>إيقاف مؤقت</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>تشغيل</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    startUploadedFileSession(uploadedFileUrl, uploadedFileName, 'enrolling')
                  }
                  title="إعادة اختبار الـ ٥ مرات على هذا الملف الصوتي"
                  className="h-7 px-2 rounded-lg border border-[#D8CEBC] dark:border-[#363028] text-[10.5px] font-medium text-[#5D5344] dark:text-[#B8AE9E] hover:text-[#1C1917] cursor-pointer"
                >
                  اختبار ٥ مرات
                </button>

                <button
                  type="button"
                  onClick={handleRemoveUploadedFile}
                  aria-label="إزالة الملف الصوتي"
                  className="w-7 h-7 rounded-lg border border-[#D8CEBC] dark:border-[#363028] text-[#7A6F5D] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
