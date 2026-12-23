import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SABHAH_PRESETS } from '../data/adhkar';
import { toArabicDigits } from '../data/surahs';
import {
  buildVoiceSegmentRecord,
  countPhraseInTranscript,
  rmsPercentile,
  createVoiceprintFromSegments,
  BAND_COLORS,
  BAND_LETTERS,
  BAND_NAMES,
  letterBand,
  growVoiceprint,
  judgeSegmentCriteria,
  yesCount,
  VoiceprintID,
  VoiceSegmentRecord,
} from '../utils/kaleemAudio';
import { CriteriaCounts, VoiceWaveformTimeline } from './VoiceWaveformTimeline';
import {
  Check,
  Fingerprint,
  Mic,
  Square,
  Trash2,
} from 'lucide-react';

const VOICEPRINTS_STORAGE_KEY = 'kaleem_voice_sabhah_prints_v1';
const BEAD_COUNT = 33;
const CALIBRATION_REPS = 5;
/** Lama: the adhkar are shown without harakat — the dialect changes them. */
const noMarks = (t: string) => t.replace(/[\u064B-\u065F\u0670]/g, '');
/** Lama: the beads on top are one second of sound, a bead every 20 ms. */
const SECOND_BEADS = 50;
const idleBeads = () => Array.from({ length: SECOND_BEADS }, () => 0.05);
const EMPTY_CRITERIA: CriteriaCounts = { segments: 0, peaks: 0, duration: 0, contour: 0, signature: 0, text: 0 };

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

interface VoiceSabhahPanelProps {
  initialPhraseText?: string;
  initialPhraseTarget?: number;
  totalDailyTasbih: number;
  onRecordTasbih: (linkedDhikrId?: string, target?: number) => void;
}

type EngineMode = 'idle' | 'calibrating_noise' | 'enrolling' | 'listening';
type AudioInputSource = 'none' | 'mic';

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

  // 5-Repetition First Test Calibration & Live Segments
  const [calibrationSegments, setCalibrationSegments] = useState<VoiceSegmentRecord[]>([]);
  const [liveSegments, setLiveSegments] = useState<VoiceSegmentRecord[]>([]);
  const [matchPulse, setMatchPulse] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Audio Graph Refs
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  // Mutable DSP Segment Buffers for 60fps loop + instant Sabhah tap
  const segmentRmsRef = useRef<number[]>([]);
  // Lama: the hiss share (above 3 kHz) of each frame, in step with segmentRmsRef — where س، غ، ف show
  const segmentHfRef = useRef<number[]>([]);
  // every frame heard during the five-tap training — to learn the room's silence and her speaking level
  const trainingRmsRef = useRef<number[]>([]);
  const segmentStartMsRef = useRef<number>(0);
  const segmentSpeechStartMsRef = useRef<number>(0);
  const calibrationSegmentsRef = useRef<VoiceSegmentRecord[]>([]);
  calibrationSegmentsRef.current = calibrationSegments;

  const modeRef = useRef<EngineMode>('idle');
  modeRef.current = mode;
  // matching threshold (the «متوازن» setting)
  const thresholdRef = useRef<number>(64);
  const phraseRef = useRef<string>(activePhraseText);
  phraseRef.current = activePhraseText;
  const targetRef = useRef<number>(target);
  targetRef.current = target;

  const activeVp = voiceprints.find((v) => v.id === selectedVpId) ?? null;
  // Lama: the models are tied to the dhikr; up to three per dhikr — loud, normal, soft (optional)
  const trainLevelRef = useRef<'loud' | 'normal' | 'soft'>('normal');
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

  // Lama: each yardstick counted on its own, so a test recording shows which one is truest
  const [criteriaCounts, setCriteriaCounts] = useState<CriteriaCounts>(EMPTY_CRITERIA);
  // Lama: in the moment the count takes the answer nearest to yes (any yardstick); every five seconds
  // a review replaces that window with the true average of the yardsticks
  const windowRef = useRef({ peaks: 0, duration: 0, contour: 0, signature: 0, instant: 0, textAtStart: 0 });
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
    segmentStartMsRef.current = now;
    segmentSpeechStartMsRef.current = 0;
  }, []);

  const stopAudioEngine = useCallback(() => {
    stopTranscriptCounter();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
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
    setLiveLevel(0);
    setLiveBars(idleBeads());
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

  /** Real-time Web Audio DSP loop on the live microphone */
  const runAnalyserDspLoop = useCallback(
    (analyser: AnalyserNode, targetMode: 'enrolling' | 'listening') => {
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

      // Adaptive thresholds
      let noiseFloor = 0.015;
      let speechOnsetThreshold = 0.036;
      let speechOffsetThreshold = 0.022;

      setMode('calibrating_noise');
      modeRef.current = 'calibrating_noise';

      let inSpeech = false;
      // Lama: the range is the speaker's own — from 0 up to her loudest peak. The first utterance
      // starts at its first peak and teaches the level; after that the thresholds follow it.
      let voicePeak = 0;
      let segmentMax = 0;
      let roomFloor = 0;
      let silenceStartMs = 0;
      let lastUiUpdate = 0;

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
          }
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const { rms } = computeFrame();
        const hiss = computeHiss();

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

        const gain = 9.5;
        const normAmp = Math.min(1, rms * gain);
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


          if (now - lastUiUpdate > 38) {
            lastUiUpdate = now;
            const bars = lastSecondBeads(now);
            setLiveLevel(normAmp);
            setLiveBars(bars);
          }
        } else if (modeRef.current === 'listening') {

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

        runAnalyserDspLoop(analyser, targetMode);
        if (targetMode === 'listening') startTranscriptCounter();
      } catch {
        setMicError('يرجى السماح بصلاحية الميكروفون، أو رفع ملف صوتي من جهازك للاختبار.');
        stopAudioEngine();
      }
    },
    [runAnalyserDspLoop, stopAudioEngine, startTranscriptCounter]
  );


  const handleDeleteVoiceprint = (id: string) => {
    if (selectedVpId === id) {
      stopAudioEngine();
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
                      // the dhikr's own model (normal first) becomes the active one
                      const own = voiceprints.filter((v) => v.label === preset.text);
                      const pick = own.find((v) => (v.level ?? 'normal') === 'normal') ?? own[0];
                      // the samples below change with the dhikr: its own model, or empty until it's trained
                      setSelectedVpId(pick ? pick.id : null);
                      setLiveSegments(pick ? pick.calibrationSegments ?? [] : []);
                    }}
                    className={`w-full py-2 px-2 text-right rounded-md transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#EFE7D6] mono:bg-neutral-100 dark:bg-[#24201B] text-[#14532D] mono:text-black dark:text-[#4ADE80]'
                        : 'text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8] hover:bg-[#F5EFE2] mono:hover:bg-neutral-50 dark:hover:bg-[#1F1C18]'
                    }`}
                  >
                    <span className="font-[Tajawal] text-sm truncate">{noMarks(preset.text)}</span>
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
                        }}
                        className="flex-1 min-w-0 text-right cursor-pointer"
                      >
                        <div className="font-[Tajawal] text-xs font-semibold text-[#1C1917] dark:text-[#F5EFE2] truncate">
                          {noMarks(vp.label)}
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

        {/* Sidebar Bottom Totals */}
        <div className="pt-3 border-t border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
              إجمالي تسبيح اليوم
            </span>
            <span className="font-bold tabular-nums text-[#14532D] mono:text-black dark:text-[#4ADE80]">
              {toArabicDigits(totalDailyTasbih)}
            </span>
          </div>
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
            {/* Lama: the letters' rule first, then the dhikr coloured by it */}
            <div className="mb-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px] font-[Tajawal]">
              {(['ring', 'clear', 'stop', 'hidden'] as const).map((b) => (
                <span key={b} style={{ color: BAND_COLORS[b] }}>
                  <span className="font-bold">{BAND_NAMES[b]}:</span> {BAND_LETTERS[b]}
                </span>
              ))}
              <span className="text-[#7A6F5D] dark:text-[#9E9484]">· ٧٠–٩٠ م.ث للحرف</span>
            </div>
            {/* Lama: the dhikr coloured by her five sound levels (the lam of «الله» purple) */}
            <p
              className={`font-[Tajawal] text-[#181613] mono:text-black dark:text-[#F5EFE2] ${
                activePhraseText.split(/\s+/).length > 8
                  ? 'text-[15px] leading-[1.6] max-h-[4.9em] overflow-y-auto px-2'
                  : 'text-2xl sm:text-[28px] leading-[1.7]'
              }`}
              title={noMarks(activePhraseText)}
            >
              {activePhraseText.split(' ').map((word, w) => {
                const isAllah = /^(الله|بالله|لله|والله|تالله|فالله)[،,]?$/.test(word.replace(/[\u064B-\u065F\u0670]/g, ''));
                const units: string[] = [];
                for (const c of Array.from(word) as string[]) {
                  // Lama: no harakat shown — the dialect changes them
                  if (/[\u064B-\u065F\u0670]/.test(c)) continue;
                  units.push(c);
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
            {isEnrollingFlow && (
              <p className="text-[11px] text-[#5D5344] dark:text-[#B8AE9E]">
                الاختبار الأول (٥ مرات): اضغط السبحة بنهاية كل ذكر لوضع{' '}
                <span className="text-[#DC2626] font-semibold">الخط الأحمر</span> ورؤية التطابق بالأسفل
              </p>
            )}
          </div>

          {/* Lama: the sound levels sit beside the sabhah button, not under it — one screen */}
          <div className="w-full flex items-start gap-4">
          {/* Lama: the sabhah, and under it the one button that starts the voice sabhah */}
          <div className="shrink-0 flex flex-col items-center gap-2.5">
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

          <button
            type="button"
            onClick={() => {
              if (isActiveCapture) {
                stopAudioEngine();
              } else {
                // the dhikr's own model counts straight away; without one, the five-tap training comes first
                startMicSession(phraseModels.length > 0 ? 'listening' : 'enrolling');
              }
            }}
            className={`h-9 px-4 rounded-full text-[12.5px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isActiveCapture
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                : 'bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
            }`}
          >
            {isActiveCapture ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>إيقاف المسبحة الصوتية</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>بدء وضع المسبحة الصوتية</span>
              </>
            )}
          </button>
          </div>

          {/* SOUND LEVELS STRIP — beside the sabhah ring */}
          <div className="flex-1 min-w-0 space-y-1.5 text-right">
            <VoiceWaveformTimeline
              segments={displayedSegments}
              liveBars={liveBars}
              liveLevel={liveLevel}
              isActiveCapture={isActiveCapture}
              compact={true}
              phrase={activePhraseText}
              trainingSamples={
                isEnrollingFlow
                  ? calibrationSegments
                  : activeVp && activeVp.label === activePhraseText
                  ? activeVp.calibrationSegments ?? []
                  : []
              }
            />

          </div>

          </div>
        </div>
      </main>
    </div>
  );
};
