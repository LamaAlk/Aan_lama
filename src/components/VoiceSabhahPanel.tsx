import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DhikrGroups, DhikrHeading } from './DhikrGroups';
import { sameDhikr, type GroupedDhikr } from '../data/dhikrGroups';
import { toArabicDigits } from '../mushaf/data/surahs';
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
} from '../mushaf/utils/kaleemAudio';
import { KaleemCalibration } from './KaleemCalibration';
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
  /** الذكر وعدده وهدفه مشتركة مع المسبحة العادية */
  phrase: string;
  target: number;
  count: number;
  totalDailyTasbih: number;
  onSelect: (d: GroupedDhikr) => void;
  onTarget: (n: number) => void;
  /** زيادة العدد، أو تصحيحه بالسالب عند المراجعة */
  onCount: (delta: number) => void;
}

/** بعد التهيئة: text إن تعرّف المتصفح على النطق، وtaps إن لم يتعرّف فتُستعمل بصمة الخمس مرات */
const READY_KEY = 'aan_voice_sabhah_ready_v1';
const loadReady = (): 'text' | 'taps' | null => {
  try {
    const v = localStorage.getItem(READY_KEY);
    return v === 'text' || v === 'taps' ? v : null;
  } catch {
    return null;
  }
};

type EngineMode = 'idle' | 'calibrating_noise' | 'enrolling' | 'listening';

export const VoiceSabhahPanel: React.FC<VoiceSabhahPanelProps> = ({
  phrase: activePhraseText,
  target,
  count,
  totalDailyTasbih,
  onSelect,
  onTarget,
  onCount,
}) => {
  const [voiceprints, setVoiceprints] = useState<VoiceprintID[]>(() => loadVoiceprints());
  /** بصمة الذكر نفسه، والعادية أولًا */
  const ownPrint = (text: string) => {
    const own = voiceprints.filter((v) => sameDhikr(v.label, text));
    return own.find((v) => (v.level ?? 'normal') === 'normal') ?? own[0] ?? null;
  };
  const [selectedVpId, setSelectedVpId] = useState<string | null>(() => ownPrint(activePhraseText)?.id ?? null);
  const [ready, setReady] = useState(loadReady);
  const [showSetup, setShowSetup] = useState(false);
  const showSetupRef = useRef(false);
  showSetupRef.current = showSetup;
  const onCountRef = useRef(onCount);
  onCountRef.current = onCount;

  const cycles = target > 0 ? Math.floor(count / target) : 0;

  // Live Engine & Sound Levels State
  const [mode, setMode] = useState<EngineMode>('idle');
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
  const phraseModels = voiceprints.filter((v) => sameDhikr(v.label, activePhraseText));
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
    // بلا بصمة: العدد من مطابقة النص وحدها
    if (mode !== 'listening' || phraseModelsRef.current.length === 0) return;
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
      if (correction !== 0) onCountRef.current(correction);
      windowRef.current = { peaks: 0, duration: 0, contour: 0, signature: 0, instant: 0, textAtStart: text ?? 0 };
    }, 5000);
    return () => window.clearInterval(id);
  }, [mode, resetReview]);

  // التعرّف بالكتابة: the browser's speech-to-text hears the microphone and counts the dhikr's words
  const incrementRef = useRef<() => void>(() => {});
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
    let counted = 0;
    const byTextOnly = phraseModelsRef.current.length === 0;
    const android = /android/i.test(navigator.userAgent);
    setCriteriaCounts((c) => ({ ...c, text: 0 }));
    const begin = () => {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = byTextOnly;
      let heardThisRun = 0;
      rec.onresult = (event: any) => {
        textAliveRef.current = true;
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const t = String(event.results[i][0]?.transcript ?? '').trim();
          // متصفح أندرويد يعيد ما سبق داخل كل نتيجة جديدة
          if (android && parts.length && t.startsWith(parts[parts.length - 1])) parts[parts.length - 1] = t;
          else parts.push(t);
        }
        heardThisRun = countPhraseInTranscript(parts.join(' '), phraseRef.current);
        const total = transcriptCountBaseRef.current + heardThisRun;
        if (byTextOnly && total > counted) {
          for (let k = counted; k < total; k++) incrementRef.current();
          counted = total;
        }
        setCriteriaCounts((c) => ({ ...c, text: transcriptCountBaseRef.current + heardThisRun }));
      };
      rec.onerror = (ev: any) => {
        // no permission, or the speech service can't be reached: show «—», not a false zero
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'network') {
          recognitionRef.current = null;
          setCriteriaCounts((c) => ({ ...c, text: null }));
          if (byTextOnly) setMicError('تعذّر تحويل الصوت إلى نص. يمكن العد بالصوت بعد تدريب البصمة خمس مرات.');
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
    setLiveLevel(0);
    setLiveBars(idleBeads());
  }, [stopTranscriptCounter]);

  useEffect(() => {
    return () => stopAudioEngine();
  }, [stopAudioEngine]);

  const incrementCounter = useCallback(() => {
    onCountRef.current(1);
    setMatchPulse(true);
    window.setTimeout(() => setMatchPulse(false), 380);
  }, []);
  incrementRef.current = incrementCounter;

  /**
   * Stamps a thin RED vertical boundary line (نهاية جزء وبداية جزء جديد) on the sound-level strip:
   * - In 5-rep enrollment: evaluates against prior repetitions & builds Voiceprint ID on rep 5.
   * - In live listening: evaluates against active Voiceprint ID & increments counter.
   * - In idle mode: works cleanly just like the regular Sabhah!
   */
  const handleSabhahRingTap = useCallback(() => {
    const currentMode = modeRef.current;

    if (currentMode === 'idle' || currentMode === 'calibrating_noise') {
      incrementCounter();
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
      incrementCounter();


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
          ...prev.filter((v) => !(sameDhikr(v.label, created.label) && (v.level ?? 'normal') === created.level)),
        ]);
        setSelectedVpId(created.id);
        activeVpRef.current = created;
        setLiveSegments(nextList);
        const silencePct = created.speechRms
          ? Math.round(((created.silenceRms ?? 0) / created.speechRms) * 100)
          : 0;
        setStatusBanner(
          `اكتملت العينات الخمس واعتُمدت البصمة (${created.code}) — صمت الغرفة ≈ ${toArabicDigits(silencePct)}٪ من مستوى الصوت · القيم المتكررة: ${toArabicDigits(created.hissBins?.length ?? 0)} صفير (س غ ف) و${toArabicDigits(created.valleyBins?.length ?? 0)} قاع — يستمر العد بالصوت دون لمس.`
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
      incrementCounter();
      resetActiveSegmentBuffer();
    }
  }, [incrementCounter, resetActiveSegmentBuffer, tallyCriteria, buildAgainstModels]);

  // Support Spacebar tap just like the regular Sabhah
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || showSetupRef.current) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleSabhahRingTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSabhahRingTap]);

  /**
   * Real-time Web Audio DSP loop for the live microphone
   */
  const runAnalyserDspLoop = useCallback(
    (
      analyser: AnalyserNode,
      targetMode: 'enrolling' | 'listening',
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
            incrementCounter();
          }
        }
        resetActiveSegmentBuffer();
      };

      const tick = (now: number) => {
        if (!analyserRef.current) return;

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
        setMicError('المتصفح لا يدعم الوصول إلى الميكروفون.');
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

        runAnalyserDspLoop(analyser, targetMode);
        if (targetMode === 'listening') startTranscriptCounter();
      } catch {
        setMicError('يلزم السماح بصلاحية الميكروفون.');
        stopAudioEngine();
      }
    },
    [runAnalyserDspLoop, stopAudioEngine, startTranscriptCounter]
  );

  // ذكر آخر: يتوقف الاستماع، وتُعرض بصمته إن وُجدت
  const shownPhrase = useRef<string | null>(null);
  useEffect(() => {
    if (shownPhrase.current === activePhraseText) return;
    if (shownPhrase.current !== null) stopAudioEngine();
    shownPhrase.current = activePhraseText;
    setMicError(null);
    setStatusBanner(null);
    setCalibrationSegments([]);
    trainingRmsRef.current = [];
    calibrationSegmentsRef.current = [];
    const pick = ownPrint(activePhraseText);
    setSelectedVpId(pick?.id ?? null);
    setLiveSegments(pick?.calibrationSegments ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePhraseText]);

  /** الذكر له بصمة، أو تعرّف المتصفح على النطق: يبدأ العد. وإلا فتدريب الخمس مرات */
  const begin = (how: 'text' | 'taps' | null) => startMicSession(phraseModels.length > 0 || how === 'text' ? 'listening' : 'enrolling');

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
        setSelectedVpId(next.find((v) => sameDhikr(v.label, activePhraseText))?.id ?? null);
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
    <div dir="rtl" className="mono flex-1 min-w-0 h-full overflow-hidden flex flex-col">
      {showSetup && (
        <KaleemCalibration text={activePhraseText} onClose={(result) => {
          setShowSetup(false);
          if (!result) return;
          const how = result.heard ? 'text' : 'taps';
          try { localStorage.setItem(READY_KEY, how); } catch { /* private window */ }
          setReady(how);
          void begin(how);
        }} />
      )}
      {/* the chosen dhikr on top; under it the ring with the dhikr list below it, and the sound levels beside them */}
      <main className="flex-1 min-w-0 min-h-0 px-2.5 md:px-5 pt-3 md:pt-[56px] pb-3 text-center overflow-y-auto md:overflow-hidden">
        <div className="w-full md:h-full flex flex-col items-center gap-2">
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
                className="text-[0.6562rem] underline cursor-pointer shrink-0"
              >
                إخفاء
              </button>
            </div>
          )}

          {/* Phrase Header */}
          <div className="shrink-0 w-full space-y-1">
            <DhikrHeading text={activePhraseText} target={target} onTarget={onTarget}>
              {/* Lama: the dhikr coloured by her five sound levels (the lam of «الله» purple) */}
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
            </DhikrHeading>
            {isEnrollingFlow && (
              <p className="text-[0.6875rem] text-[#5D5344] dark:text-[#B8AE9E]">
                تدريب البصمة (٥ مرات): الضغط على السبحة بنهاية كل ذكر يضع{' '}
                <span className="text-[#DC2626] font-semibold">الخط الأحمر</span> ويُظهر التطابق
              </p>
            )}
          </div>

          {/* Lama: the sound levels sit beside the sabhah button, not under it — one screen */}
          <div className="w-full md:flex-1 md:min-h-0 flex flex-col md:flex-row items-stretch gap-4">
          {/* Lama: the sabhah, and under it the one button that starts the voice sabhah */}
          <div className="shrink-0 w-full md:w-[290px] md:min-h-0 flex flex-col items-center gap-2">
          {/* 33-Bead Tactile Circular Rosary Ring */}
          <button
            type="button"
            onClick={handleSabhahRingTap}
            aria-label="تسبيح أو إعلان نهاية الذكر"
            className="group relative shrink-0 w-[186px] h-[186px] sm:w-[202px] sm:h-[202px] rounded-full flex items-center justify-center cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] active:scale-[0.98] transition-transform"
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
              <span className="text-[0.6562rem] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums mt-0.5">
                {isEnrollingFlow
                  ? `اختبار ${toArabicDigits(calibrationSegments.length)} / ${toArabicDigits(
                      CALIBRATION_REPS
                    )}`
                  : target > 0
                  ? `الهدف ${toArabicDigits(target)}`
                  : 'عدّ مفتوح'}
              </span>
              {isEnrollingFlow ? (
                <span className="text-[0.5625rem] font-semibold text-[#DC2626] dark:text-[#F87171] mt-0.5">
                  الضغط بنهاية الذكر
                </span>
              ) : cycles > 0 ? (
                <span className="text-[0.5938rem] text-[#14532D] dark:text-[#4ADE80] tabular-nums mt-0.5">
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
                // أول مرة: التهيئة (الخلفية ثم مطابقة الصوت مع النص)
                if (ready) void begin(ready);
                else setShowSetup(true);
              }
            }}
            className={`h-9 px-4 rounded-full text-[0.7812rem] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isActiveCapture
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                : 'bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
            }`}
          >
            {isActiveCapture ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>إيقاف</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>بدء العد بالصوت</span>
              </>
            )}
          </button>

          {!isActiveCapture && (
            <div className="shrink-0 flex items-center gap-5 text-xs text-[#5E584F] dark:text-[#A59D90]">
              <button type="button" onClick={() => setShowSetup(true)} className="h-8 cursor-pointer">التهيئة</button>
              <button type="button" onClick={() => void startMicSession('enrolling')} className="h-8 cursor-pointer">تدريب البصمة · ٥ مرات</button>
            </div>
          )}

          <div className="w-full md:flex-1 md:min-h-0 md:overflow-y-auto">
            <DhikrGroups activeText={activePhraseText} onSelect={onSelect} />
          {/* Compact Saved Voiceprint IDs */}
          {voiceprints.length > 0 && (
            <div className="pt-2 px-2 space-y-1.5">
              <div className="flex items-center justify-between text-[0.6875rem] text-[#7A6F5D] dark:text-[#9E9484]">
                <span className="font-medium inline-flex items-center gap-1">
                  <Fingerprint className="w-3.5 h-3.5 text-[#14532D] dark:text-[#4ADE80]" />
                  <span>البصمات المسجّلة (ID)</span>
                </span>
                <span className="tabular-nums">{toArabicDigits(voiceprints.length)}</span>
              </div>
              <div className="space-y-1">
                {voiceprints.map((vp) => {
                  const isSel = vp.id === selectedVpId;
                  return (
                    <div
                      key={vp.id}
                      className={`px-2 py-1.5 rounded-md flex items-center justify-between gap-1.5 ${
                        isSel
                          ? 'bg-black/10 dark:bg-white/15'
                          : 'bg-black/[0.03] dark:bg-white/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelect({ title: vp.code, text: vp.label, target: vp.target });
                          setSelectedVpId(vp.id);
                          setLiveSegments(vp.calibrationSegments ?? []);
                        }}
                        className="flex-1 min-w-0 text-right cursor-pointer"
                      >
                        <div className="font-[Tajawal] text-xs font-semibold text-[#1C1917] dark:text-[#F5EFE2] truncate">
                          {noMarks(vp.label)}
                        </div>
                        <div className="text-[0.5938rem] font-mono text-[#14532D] dark:text-[#4ADE80] tabular-nums">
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

          <div className="shrink-0 w-full px-2 flex items-center justify-between text-xs">
            <span className="opacity-70">إجمالي تسبيح اليوم</span>
            <b className="tabular-nums">{toArabicDigits(totalDailyTasbih)}</b>
          </div>
          </div>

          {/* SOUND LEVELS STRIP — beside the sabhah ring */}
          <div className="flex-1 min-w-0 md:min-h-0 md:overflow-y-auto space-y-1.5 text-right">
            {/* Lama: the letters' rule */}
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[0.6875rem]">
              {(['ring', 'clear', 'stop', 'hidden'] as const).map((b) => (
                <span key={b} style={{ color: BAND_COLORS[b] }}>
                  <span className="font-bold">{BAND_NAMES[b]}:</span> {BAND_LETTERS[b]}
                </span>
              ))}
              <span className="text-[#7A6F5D] dark:text-[#9E9484]">· ٧٠–٩٠ م.ث للحرف</span>
            </div>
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
                  : activeVp && sameDhikr(activeVp.label, activePhraseText)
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
