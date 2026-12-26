import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AyahItem } from '../types/quran';
import { MushafBookmark } from './BookmarkPopover';
import {
  formatClockArabic,
  SURAHS,
  toArabicDigits,
} from '../data/surahs';
import { fetchMushafPage, fetchSurahAyahRange } from '../services/quranApi';
import {
  arabicWordSimilarity,
  buildSyntheticLevelBars,
  extractAnalyserLevelBars,
  getAyahAudioUrl,
  getCorsAyahAudioUrl,
  HELPER_RECITERS,
  HelperReciterId,
  normalizeArabicWord,
} from '../utils/kaleemAudio';
import { loadAyahWords } from '../utils/wordAudio';
import { KaleemCalibration, loadVoiceThreshold } from '../../components/KaleemCalibration';
import { loadPassage, PASSAGE_KEY } from './VoiceMemoryPanel';
import { INKS } from './VisualMemoryPanel';
import { KaleemGuide } from './KaleemGuide';
import { loadSupervisor, SchedulePopup, SupervisorPopup, useAanBridge } from './KaleemExtras';
import {
  AlertCircle,
  AlarmClock,
  BookOpen,
  Headphones,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileBarChart2,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Square,
  Volume2,
  X,
} from 'lucide-react';

/** ذاكرة النطق: يقرأ القارئ الآية مرة ثم تُقرأ بعده. والاختبارات الأربعة: لا يقرأ القارئ إلا عند الخطأ أو التوقف */
export type RecitationKind = 'echo' | 'full' | 'partial' | 'partial-visual' | 'full-visual';
export const TEST_NAMES: Record<Exclude<RecitationKind, 'echo'>, string> = {
  full: 'إخفاء كامل', partial: 'إخفاء جزئي', 'partial-visual': 'إخفاء جزئي بصري', 'full-visual': 'إخفاء كامل بصري',
};
const isPartial = (k: RecitationKind) => k === 'partial' || k === 'partial-visual';
/** الكلمات الظاهرة من البداية في الإخفاء الجزئي: كلمة ظاهرة وكلمة مخفية */
const shownFromStart = (k: RecitationKind, t: { wordNumber: number; isEndOfAyah: boolean }) =>
  isPartial(k) && t.wordNumber % 2 === 1 && !(t.wordNumber === 1 && t.isEndOfAyah);

type WordStatus = 'pending' | 'correct' | 'stumble' | 'stop';

interface RecitationToken {
  idx: number;
  text: string;
  normalized: string;
  ayahNumber: number;
  globalAyahNumber: number;
  surahNumber: number;
  surahName: string;
  pageNumber: number;
  isEndOfAyah: boolean;
  /** رقم الكلمة في آيتها، من ١ */
  wordNumber: number;
}

export interface RecitationIssueEntry {
  id: string;
  type: 'stop' | 'stumble';
  wordIndex: number;
  wordText: string;
  surahName: string;
  ayahNumber: number;
  globalAyahNumber: number;
  pageNumber: number;
  atSecond: number;
  detail: string;
}

export interface RecitationReport {
  id: string;
  createdAt: number;
  passageLabel: string;
  totalWords: number;
  recitedWords: number;
  durationSeconds: number;
  wordsPerMinute: number;
  stopCount: number;
  stumbleCount: number;
  fluencyPct: number;
  issues: RecitationIssueEntry[];
}

const REPORTS_STORAGE_KEY = 'kaleem_recitation_reports_v1';

function loadSavedReports(): RecitationReport[] {
  try {
    const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

interface KaleemRecitationPanelProps {
  currentQuranPage: number;
  bookmarks: MushafBookmark[];
  onOpenQuranPage: (pageNumber: number) => void;
  onSaveAsDhikr: (payload: { title: string; text: string; source: string }) => void;
  onShowIntro: () => void;
  kind: RecitationKind;
}

const SURAH_AN_NAS_AYAHS: AyahItem[] = [
  {
    number: 6231,
    numberInSurah: 1,
    surahNumber: 114,
    surahName: 'سورة الناس',
    text: 'قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ',
    juz: 30,
    hizbQuarter: 240,
    page: 604,
  },
  {
    number: 6232,
    numberInSurah: 2,
    surahNumber: 114,
    surahName: 'سورة الناس',
    text: 'مَلِكِ ٱلنَّاسِ',
    juz: 30,
    hizbQuarter: 240,
    page: 604,
  },
  {
    number: 6233,
    numberInSurah: 3,
    surahNumber: 114,
    surahName: 'سورة الناس',
    text: 'إِلَٰهِ ٱلنَّاسِ',
    juz: 30,
    hizbQuarter: 240,
    page: 604,
  },
  {
    number: 6234,
    numberInSurah: 4,
    surahNumber: 114,
    surahName: 'سورة الناس',
    text: 'مِن شَرِّ ٱلْوَسْوَاسِ ٱلْخَنَّاسِ',
    juz: 30,
    hizbQuarter: 240,
    page: 604,
  },
  {
    number: 6235,
    numberInSurah: 5,
    surahNumber: 114,
    surahName: 'سورة الناس',
    text: 'ٱلَّذِى يُوَسْوِسُ فِى صُدُورِ ٱلنَّاسِ',
    juz: 30,
    hizbQuarter: 240,
    page: 604,
  },
  {
    number: 6236,
    numberInSurah: 6,
    surahNumber: 114,
    surahName: 'سورة الناس',
    text: 'مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ',
    juz: 30,
    hizbQuarter: 240,
    page: 604,
  },
];

export const KaleemRecitationPanel: React.FC<KaleemRecitationPanelProps> = ({
  currentQuranPage,
  bookmarks,
  onOpenQuranPage,
  onSaveAsDhikr,
  onShowIntro,
  kind,
}) => {
  // Initial prototype opens directly on Surah An-Nas (114) with only Basmalah until recited
  const [sourceMode, setSourceMode] = useState<'page' | 'surah'>('surah');
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(() => loadPassage().surah);
  const [fromAyah, setFromAyah] = useState<number>(() => loadPassage().from);
  const [toAyah, setToAyah] = useState<number>(() => loadPassage().to);
  const [ayahs, setAyahs] = useState<AyahItem[]>(() => (loadPassage().surah === 114 ? SURAH_AN_NAS_AYAHS : []));
  const [isLoadingText, setIsLoadingText] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Progressive reveal & Helper Reciter preferences
  const [progressiveReveal, setProgressiveReveal] = useState<boolean>(true);
  const [autoHelperOnStop] = useState<boolean>(true);
  const [reciterId, setReciterId] = useState<HelperReciterId>('ar.alafasy');

  // Live Recitation state
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [wordStatuses, setWordStatuses] = useState<Record<number, WordStatus>>({});
  const [issues, setIssues] = useState<RecitationIssueEntry[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [silenceMs, setSilenceMs] = useState<number>(0);

  // Online Audio Sample Test Mode (اختبار بنموذج صوتي من الإنترنت بلا ميكروفون)
  const [isDemoAudioRunning, setIsDemoAudioRunning] = useState<boolean>(false);
  const demoTokenRef = useRef<number>(0);
  const demoAudioRef = useRef<HTMLAudioElement | null>(null);
  const demoRafRef = useRef<number | null>(null);

  // Live Sound Levels Visualizer State (المستويات الصوتية المباشرة)
  const [soundBars, setSoundBars] = useState<number[]>(() => Array.from({ length: 28 }, () => 0.05));
  const [soundLevelPct, setSoundLevelPct] = useState<number>(0);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterStreamRef = useRef<MediaStream | null>(null);
  const meterRafRef = useRef<number | null>(null);

  // Helper Reciter Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingGlobalAyah, setPlayingGlobalAyah] = useState<number | null>(null);
  const [audioLoadingAyah, setAudioLoadingAyah] = useState<number | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Reports & Sharing
  const [savedReports, setSavedReports] = useState<RecitationReport[]>(() => loadSavedReports());
  const [activeReport, setActiveReport] = useState<RecitationReport | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Internal mutable refs for low-latency speech callback
  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const currentIdxRef = useRef(0);
  const lastAdvanceAtRef = useRef<number>(Date.now());
  const mismatchStrikesRef = useRef<number>(0);
  const stopFlaggedForIdxRef = useRef<number>(-1);
  const processedWordsCountRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  // مدة الانتظار للتصحيح: after this long on a word, the reciter is played
  const [waitSec, setWaitSec] = useState<number>(() => Number(localStorage.getItem('kaleem_wait_v1')) || 3);
  const waitRef = useRef(waitSec);
  waitRef.current = waitSec;
  // التصحيح الصوتي التلقائي
  const [correctionSound, setCorrectionSound] = useState(() => localStorage.getItem('kaleem_autocorrect_v1') !== 'off');
  const promptStageRef = useRef(0);
  const ignoreUntilRef = useRef(0);
  const promptRef = useRef(0);
  const playRef = useRef<(n: number) => void>(() => {});
  const bridge = useAanBridge();
  const [supervisorUid, setSupervisorUid] = useState(loadSupervisor);
  // only someone added in this account can be the supervisor
  const supervisor = bridge?.friends.find((f) => f.uid === supervisorUid) ?? null;
  const schedule = bridge?.schedule ?? null;
  const [sendingReport, setSendingReport] = useState(false);
  const [popup, setPopup] = useState<'' | 'supervisor' | 'schedule'>('');
  const lastSpokenRef = useRef('');
  const [showCalibration, setShowCalibration] = useState(() => loadVoiceThreshold() === Infinity);
  const thresholdRef = useRef(loadVoiceThreshold());
  const lastVoiceAtRef = useRef(0);
  const autoHelperRef = useRef(autoHelperOnStop);
  autoHelperRef.current = autoHelperOnStop && correctionSound;

  useEffect(() => {
    currentIdxRef.current = currentIdx;
  }, [currentIdx]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    try { localStorage.setItem(PASSAGE_KEY, JSON.stringify({ surah: selectedSurahNum, from: fromAyah, to: toAyah })); } catch { /* private window */ }
  }, [selectedSurahNum, fromAyah, toAyah]);

  // Persist reports
  useEffect(() => {
    try {
      localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(savedReports.slice(0, 15)));
    } catch {
      // ignore
    }
  }, [savedReports]);

  // Check SpeechRecognition availability
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    if (!w.SpeechRecognition && !w.webkitSpeechRecognition) {
      setSpeechSupported(false);
    }
  }, []);

  // Flatten ayahs into word tokens
  const tokens = useMemo<RecitationToken[]>(() => {
    const list: RecitationToken[] = [];
    let idx = 0;
    for (const a of ayahs) {
      // علامة الوقف المنفصلة تتبع الكلمة التي قبلها، وليست كلمة تُنتظر قراءتها
      const words: string[] = [];
      for (const part of a.text.trim().split(/\s+/).filter(Boolean)) {
        if (words.length && !normalizeArabicWord(part)) words[words.length - 1] += ` ${part}`;
        else words.push(part);
      }
      words.forEach((word, wIdx) => {
        list.push({
          idx,
          text: word,
          normalized: normalizeArabicWord(word),
          ayahNumber: a.numberInSurah,
          globalAyahNumber: a.number,
          surahNumber: a.surahNumber,
          surahName: a.surahName,
          pageNumber: a.page,
          isEndOfAyah: wIdx === words.length - 1,
          wordNumber: wIdx + 1,
        });
        idx += 1;
      });
    }
    return list;
  }, [ayahs]);

  const tokensRef = useRef(tokens);
  tokensRef.current = tokens;

  const selectedSurahMeta = useMemo(
    () => SURAHS.find((s) => s.number === selectedSurahNum) ?? SURAHS[0],
    [selectedSurahNum]
  );

  const passageName = useMemo(() => {
    if (ayahs.length === 0) return selectedSurahMeta.name;
    const first = ayahs[0];
    const last = ayahs[ayahs.length - 1];
    if (sourceMode === 'page') {
      return `صفحة ${toArabicDigits(currentQuranPage)} · ${first.surahName}`;
    }
    return first.numberInSurah === last.numberInSurah
      ? `${first.surahName} · آية ${toArabicDigits(first.numberInSurah)}`
      : `${first.surahName} · الآيات ${toArabicDigits(first.numberInSurah)}–${toArabicDigits(
          last.numberInSurah
        )}`;
  }, [ayahs, sourceMode, currentQuranPage, selectedSurahMeta.name]);
  const passageLabel = kind === 'echo' ? passageName : `${TEST_NAMES[kind]} · ${passageName}`;
  const kindRef = useRef(kind);
  kindRef.current = kind;
  const echoedRef = useRef(0);

  const resetSession = useCallback(() => {
    setCurrentIdx(0);
    currentIdxRef.current = 0;
    setWordStatuses({});
    setIssues([]);
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    setSilenceMs(0);
    setLiveTranscript('');
    mismatchStrikesRef.current = 0;
    stopFlaggedForIdxRef.current = -1;
    processedWordsCountRef.current = 0;
    lastAdvanceAtRef.current = Date.now();
    lastSpokenRef.current = '';
    echoedRef.current = 0;
  }, []);

  // Load Quran passage whenever sourceMode / page / surah / range changes
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);

    // Instant built-in load for Surah An-Nas initial test prototype (no network delay)
    if (sourceMode === 'surah' && selectedSurahNum === 114) {
      const clampedFrom = Math.max(1, Math.min(6, fromAyah));
      const clampedTo = Math.max(clampedFrom, Math.min(6, toAyah));
      setAyahs(
        SURAH_AN_NAS_AYAHS.filter(
          (a) => a.numberInSurah >= clampedFrom && a.numberInSurah <= clampedTo
        )
      );
      setIsLoadingText(false);
      resetSession();
      return;
    }

    setIsLoadingText(true);

    const load = async () => {
      try {
        if (sourceMode === 'page') {
          const pageData = await fetchMushafPage(currentQuranPage);
          if (!cancelled) {
            setAyahs(pageData.ayahs);
            resetSession();
          }
        } else {
          const clampedFrom = Math.max(1, Math.min(selectedSurahMeta.ayahCount, fromAyah));
          const clampedTo = Math.max(
            clampedFrom,
            Math.min(selectedSurahMeta.ayahCount, Math.max(clampedFrom, toAyah))
          );
          const fetched = await fetchSurahAyahRange(
            selectedSurahNum,
            clampedFrom,
            clampedTo,
            []
          );
          if (!cancelled) {
            setAyahs(fetched);
            resetSession();
          }
        }
      } catch {
        if (!cancelled) {
          setLoadError('تعذّر تحميل الآيات. تلزم إعادة المحاولة.');
        }
      } finally {
        if (!cancelled) setIsLoadingText(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [sourceMode, currentQuranPage, selectedSurahNum, fromAyah, toAyah, selectedSurahMeta.ayahCount, resetSession]);

  // Helper Reciter Audio Player (القارئ المساعد)
  const stopHelperAudio = useCallback(() => {
    promptRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingGlobalAyah(null);
    setAudioLoadingAyah(null);
  }, []);

  const playHelperAyah = useCallback(
    (globalAyahNumber: number) => {
      setAudioError(null);
      if (playingGlobalAyah === globalAyahNumber) {
        stopHelperAudio();
        return;
      }
      stopHelperAudio();
      const url = getAyahAudioUrl(reciterId, globalAyahNumber);
      const audio = new Audio(url);
      audioRef.current = audio;
      setAudioLoadingAyah(globalAyahNumber);

      audio.oncanplay = () => {
        setAudioLoadingAyah(null);
        setPlayingGlobalAyah(globalAyahNumber);
      };
      audio.onended = () => {
        setPlayingGlobalAyah(null);
        setAudioLoadingAyah(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setAudioLoadingAyah(null);
        setPlayingGlobalAyah(null);
        setAudioError('تعذّر تشغيل صوت القارئ المساعد لهذه الآية.');
        audioRef.current = null;
      };
      audio.play().catch(() => {
        audioRef.current = null;
        setAudioLoadingAyah(null);
        setPlayingGlobalAyah(null);
        setAudioError('يرجى السماح بتشغيل الصوت في المتصفح.');
      });
    },
    [playingGlobalAyah, reciterId, stopHelperAudio]
  );

  const stopSoundMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterCtxRef.current) {
      meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    if (meterStreamRef.current) {
      meterStreamRef.current.getTracks().forEach((t) => t.stop());
      meterStreamRef.current = null;
    }
    setSoundBars(Array.from({ length: 28 }, () => 0.05));
    setSoundLevelPct(0);
  }, []);

  const startMicSoundMeter = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isListeningRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.25;
      src.connect(analyser);

      meterStreamRef.current = stream;
      meterCtxRef.current = ctx;

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Float32Array(analyser.fftSize);
      let lastUi = 0;

      const loop = (now: number) => {
        if (!isListeningRef.current || !meterCtxRef.current) return;
        if (now - lastUi > 42) {
          lastUi = now;
          analyser.getFloatTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) sumSq += timeData[i] * timeData[i];
          const rms = Math.sqrt(sumSq / timeData.length);
          if (rms > thresholdRef.current) lastVoiceAtRef.current = Date.now();
          const { bars } = extractAnalyserLevelBars(analyser, freqData, 28);
          setSoundBars(bars);
          setSoundLevelPct(Math.min(100, Math.round(rms * 420)));
        }
        meterRafRef.current = requestAnimationFrame(loop);
      };
      meterRafRef.current = requestAnimationFrame(loop);
    } catch {
      // Best-effort meter; SpeechRecognition continues smoothly even if dual-capture is busy
    }
  }, []);

  const stopDemoAudio = useCallback(() => {
    demoTokenRef.current += 1;
    if (demoRafRef.current !== null) {
      cancelAnimationFrame(demoRafRef.current);
      demoRafRef.current = null;
    }
    if (demoAudioRef.current) {
      try {
        demoAudioRef.current.pause();
        demoAudioRef.current.src = '';
      } catch {
        // ignore
      }
      demoAudioRef.current = null;
    }
    stopSoundMeter();
    setIsDemoAudioRunning(false);
  }, [stopSoundMeter]);

  useEffect(() => {
    return () => {
      stopHelperAudio();
      stopDemoAudio();
      stopSoundMeter();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [stopDemoAudio, stopHelperAudio, stopSoundMeter]);

  playRef.current = playHelperAyah;

  /** ينطق الكلمات من–إلى بصوت القارئ ثم يسكت. وإذا لم يتوفر توقيت الكلمات قرأ الآية. */
  const speakWords = async (from: number, to: number) => {
    const list = tokensRef.current;
    const parts: RecitationToken[][] = [];
    for (let i = from; i <= to && list[i]; i++) {
      const last = parts[parts.length - 1];
      if (last && last[0].globalAyahNumber === list[i].globalAyahNumber) last.push(list[i]);
      else parts.push([list[i]]);
    }
    stopHelperAudio();
    const run = promptRef.current;
    const audio = new Audio();
    audioRef.current = audio;
    const mine = () => promptRef.current === run && audioRef.current === audio;
    try {
      for (const part of parts) {
        const { url, at } = await loadAyahWords(reciterId, part[0].surahNumber, part[0].ayahNumber);
        const start = at.get(part[0].wordNumber), end = at.get(part[part.length - 1].wordNumber);
        if (!start || !end) throw new Error('no word timing');
        if (!mine()) return;
        await new Promise<void>((resolve, reject) => {
          audio.onerror = () => reject(new Error('audio'));
          audio.onloadedmetadata = () => {
            audio.currentTime = start[0];
            audio.play().catch(reject);
          };
          audio.src = url;
          const watch = window.setInterval(() => {
            if (mine() && !audio.ended && audio.currentTime < end[1]) return;
            window.clearInterval(watch);
            audio.pause();
            resolve();
          }, 20);
          window.setTimeout(() => { if (audio.readyState === 0) { window.clearInterval(watch); reject(new Error('slow')); } }, 6000);
        });
        if (!mine()) return;
      }
      audioRef.current = null;
    } catch {
      if (!mine()) return;
      audioRef.current = null;
      playRef.current(list[to].globalAyahNumber);
    }
    // صدى صوت القارئ يصل للمتصفح متأخرًا، فلا يُحسب قراءة
    ignoreUntilRef.current = Date.now() + 500;
    lastAdvanceAtRef.current = Date.now();
  };
  const speakRef = useRef(speakWords);
  speakRef.current = speakWords;

  // ذاكرة النطق: القارئ يقرأ كل آية مرة قبل قراءتها
  useEffect(() => {
    const t = tokens[currentIdx];
    if (kind !== 'echo' || !isListening || !t || t.wordNumber !== 1 || echoedRef.current === t.globalAyahNumber) return;
    echoedRef.current = t.globalAyahNumber;
    let end = currentIdx;
    while (tokens[end + 1]?.globalAyahNumber === t.globalAyahNumber) end += 1;
    void speakRef.current(currentIdx, end);
  }, [kind, isListening, currentIdx, tokens]);

  // توقيت كلمات الآية الحالية والتالية يُجهّز قبل الحاجة إليه
  const nowToken = tokens[currentIdx];
  useEffect(() => {
    if (!isListening || (!correctionSound && kind !== 'echo') || !nowToken) return;
    const last = ayahs[ayahs.length - 1]?.numberInSurah ?? 0;
    for (const n of [nowToken.ayahNumber, nowToken.ayahNumber + 1]) {
      if (n <= last) loadAyahWords(reciterId, nowToken.surahNumber, n).catch(() => {});
    }
  }, [isListening, correctionSound, reciterId, nowToken?.globalAyahNumber]);

  // Flag a Stop (Red) or Stumble (Orange) at a specific word index
  const recordWordIssue = useCallback(
    (type: 'stop' | 'stumble', wordIdx: number, detail: string) => {
      const tok = tokensRef.current[wordIdx];
      if (!tok) return;

      setWordStatuses((prev) => {
        // Keep 'stop' (red) higher severity than 'stumble' (orange)
        if (prev[wordIdx] === 'stop' && type === 'stumble') return prev;
        return { ...prev, [wordIdx]: type };
      });

      setIssues((prev) => {
        const duplicate = prev.some((i) => i.wordIndex === wordIdx && i.type === type);
        if (duplicate) return prev;
        return [
          ...prev,
          {
            id: `${type}-${wordIdx}-${Date.now()}`,
            type,
            wordIndex: wordIdx,
            wordText: tok.text,
            surahName: tok.surahName,
            ayahNumber: tok.ayahNumber,
            globalAyahNumber: tok.globalAyahNumber,
            pageNumber: tok.pageNumber,
            atSecond: elapsedRef.current,
            detail,
          },
        ];
      });
    },
    []
  );

  // Advance cursor by matching a spoken Arabic word
  const processSpokenWord = useCallback(
    (spokenRaw: string, tentative = false): boolean => {
      const normalized = normalizeArabicWord(spokenRaw);
      if (!normalized || normalized.length === 0) return true;

      const list = tokensRef.current;
      const idx = currentIdxRef.current;
      if (idx >= list.length) return true;

      const now = Date.now();
      const waitMs = now - lastAdvanceAtRef.current;

      // Search current expected word and small lookahead (+2 words) for smooth alignment
      let bestOffset = -1;
      let bestSim = 0;
      // في الإخفاء الجزئي لا تُحسب الكلمات الظاهرة، فتكفي قراءة المخفي وحده
      const visible = (i: number) => shownFromStart(kindRef.current, list[i]);
      for (let off = 0, hidden = 0; idx + off < list.length && hidden < 3; off++) {
        if (!visible(idx + off)) hidden += 1;
        const sim = arabicWordSimilarity(normalized, list[idx + off].text);
        if (sim > bestSim) {
          bestSim = sim;
          bestOffset = off;
        }
      }

      if (bestOffset >= 0 && bestSim >= 0.6) {
        // the words she jumped over were not answered: red
        for (let k = 0; k < bestOffset; k++) if (!visible(idx + k)) recordWordIssue('stop', idx + k, `لم تُقرأ «${list[idx + k].text}»`);
        const at = idx + bestOffset;
        // answered after trying (or after stopping at it): orange
        const tried = bestOffset === 0 && (mismatchStrikesRef.current >= 1 || stopFlaggedForIdxRef.current === idx);
        lastSpokenRef.current = normalized;
        if (tried) {
          setWordStatuses((prev) => ({ ...prev, [at]: 'stumble' }));
          setIssues((prev) => prev.filter((i) => i.wordIndex !== at));
          recordWordIssue('stumble', at, `أُجيبت بعد محاولات «${list[at].text}»`);
        } else {
          setWordStatuses((prev) => ({ ...prev, [at]: 'correct' }));
        }

        let nextIdx = idx + bestOffset + 1;
        if (isPartial(kindRef.current) && !list.slice(nextIdx).some((_, i) => !visible(nextIdx + i))) nextIdx = list.length;
        currentIdxRef.current = nextIdx;
        setCurrentIdx(nextIdx);
        lastAdvanceAtRef.current = now;
        setSilenceMs(0);
        mismatchStrikesRef.current = 0;
        stopFlaggedForIdxRef.current = -1;
      } else {
        if (tentative) return false;
        // saying the last word again, or only the start of the next one, is a stutter; anything else is a wrong try
        const expected = normalizeArabicWord(list[idx].text);
        const stutter = normalized === lastSpokenRef.current || (normalized.length < expected.length && expected.startsWith(normalized));
        if (!stutter) mismatchStrikesRef.current += 1;
        // كلمتان خطأ في الموضع نفسه: يصحح القارئ دون انتظار السكوت
        if (mismatchStrikesRef.current >= 2 && stopFlaggedForIdxRef.current !== idx && autoHelperRef.current) {
          stopFlaggedForIdxRef.current = idx;
          promptStageRef.current = 1;
          void speakRef.current(Math.max(0, idx - 1), idx);
        }
        lastSpokenRef.current = normalized;
      }
      return true;
    },
    [recordWordIssue]
  );

  // Stop speech recognition cleanly
  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setSilenceMs(0);
    stopSoundMeter();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, [stopSoundMeter]);

  // Start live Arabic speech recognition
  const startListening = useCallback(() => {
    setMicError(null);
    const w = window as unknown as Record<string, any>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      setMicError('المتصفح لا يدعم التعرف الصوتي المباشر؛ التدرّب متاح بالنقر على الكلمات أو بالقارئ المساعد.');
      return;
    }

    stopHelperAudio();
    stopDemoAudio();
    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 2;

    processedWordsCountRef.current = 0;
    lastAdvanceAtRef.current = Date.now();

    rec.onresult = (event: any) => {
      let fullText = '';
      for (let i = 0; i < event.results.length; i++) {
        fullText += `${event.results[i][0]?.transcript ?? ''} `;
      }
      const cleanFull = fullText.trim();
      setLiveTranscript(cleanFull);

      const spokenWords = cleanFull.split(/\s+/).filter(Boolean);
      if (audioRef.current || Date.now() < ignoreUntilRef.current) {
        processedWordsCountRef.current = spokenWords.length;
        return;
      }
      const settled = !!event.results[event.results.length - 1]?.isFinal;
      while (processedWordsCountRef.current < spokenWords.length) {
        const at = processedWordsCountRef.current;
        if (!processSpokenWord(spokenWords[at], !settled && at === spokenWords.length - 1)) break;
        processedWordsCountRef.current = at + 1;
      }
    };

    rec.onerror = (ev: any) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicError('يرجى السماح بصلاحية الميكروفون لبدء تحويل التلاوة الصوتية إلى نص.');
        stopListening();
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setMicError('حدث انقطاع مؤقت في التقاط الصوت، والمتابعة ممكنة.');
      }
    };

    rec.onend = () => {
      if (isListeningRef.current && currentIdxRef.current < tokensRef.current.length) {
        processedWordsCountRef.current = 0;
        try {
          rec.start();
        } catch {
          stopListening();
        }
      } else {
        setIsListening(false);
        isListeningRef.current = false;
        stopSoundMeter();
      }
    };

    recognitionRef.current = rec;
    isListeningRef.current = true;
    setIsListening(true);
    try {
      rec.start();
      startMicSoundMeter();
    } catch {
      setMicError('تعذّر تشغيل الميكروفون الآن. تلزم إعادة المحاولة.');
      stopListening();
    }
  }, [processSpokenWord, startMicSoundMeter, stopDemoAudio, stopHelperAudio, stopListening, stopSoundMeter]);

  // Live timer + automatic silence stop detector (3.2s -> Red Stop!)
  useEffect(() => {
    if (!isListening) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    const silenceWatcher = window.setInterval(() => {
      let idx = currentIdxRef.current;
      if (idx >= tokensRef.current.length) {
        stopListening();
        return;
      }
      if (audioRef.current) {
        lastAdvanceAtRef.current = Date.now();
        return;
      }
      const elapsedSilent = Date.now() - lastAdvanceAtRef.current;
      setSilenceMs(elapsedSilent);

      // after التهيئة her voice is known: while she is still saying something, give her longer
      const speaking = Date.now() - lastVoiceAtRef.current < 900;
      const wait = waitRef.current * 1000;
      if (elapsedSilent >= wait && (!speaking || elapsedSilent >= wait + 5000)) {
        const list = tokensRef.current;
        // الموضع المطلوب في الإخفاء الجزئي هو أول كلمة مخفية
        while (list[idx + 1] && shownFromStart(kindRef.current, list[idx])) idx += 1;
        if (idx !== currentIdxRef.current) {
          currentIdxRef.current = idx;
          setCurrentIdx(idx);
        }
        if (stopFlaggedForIdxRef.current === idx) {
          // استمر السكوت بعد التذكير: يكمل القارئ إلى آخر الآية مرة واحدة
          if (!autoHelperRef.current || promptStageRef.current !== 1) return;
          promptStageRef.current = 2;
          let end = idx;
          while (list[end + 1]?.globalAyahNumber === list[idx].globalAyahNumber) end += 1;
          void speakRef.current(idx, end);
          return;
        }
        stopFlaggedForIdxRef.current = idx;
        promptStageRef.current = 1;
        recordWordIssue(
          'stop',
          idx,
          `توقف لمدة ${toArabicDigits(Math.round(elapsedSilent / 1000))} ثوانٍ عند «${
            tokensRef.current[idx].text
          }»`
        );
        // التذكير: الكلمة التي قبل والكلمة الناقصة فقط، ثم يسكت
        if (autoHelperRef.current) void speakRef.current(Math.max(0, idx - 1), idx);
      }
    }, 300);

    return () => {
      window.clearInterval(interval);
      window.clearInterval(silenceWatcher);
    };
  }, [isListening, recordWordIssue, stopListening]);

  // Manual step forward (for clicking veiled next word or Space key practice)
  const handleStepWordManual = (targetIdx?: number) => {
    const idx = targetIdx ?? currentIdx;
    if (idx < 0 || idx >= tokens.length) return;
    setWordStatuses((prev) => ({
      ...prev,
      [idx]: prev[idx] && prev[idx] !== 'pending' ? prev[idx] : 'correct',
    }));
    const nextIdx = Math.max(currentIdx, idx + 1);
    setCurrentIdx(nextIdx);
    currentIdxRef.current = nextIdx;
    lastAdvanceAtRef.current = Date.now();
    setSilenceMs(0);
    if (elapsedSeconds === 0) setElapsedSeconds(1);
  };

  // Compute live metrics
  const stopCount = useMemo(() => Object.values(wordStatuses).filter((x) => x === 'stop').length, [wordStatuses]);
  const stumbleCount = useMemo(() => Object.values(wordStatuses).filter((x) => x === 'stumble').length, [wordStatuses]);
  const wordsPerMinute = useMemo(() => {
    if (currentIdx === 0) return 0;
    const secs = Math.max(5, elapsedSeconds);
    return Math.round((currentIdx / secs) * 60);
  }, [currentIdx, elapsedSeconds]);

  const fluencyPct = useMemo(() => {
    const base = Math.max(1, currentIdx);
    const penalty = stopCount * 1.4 + stumbleCount * 0.7;
    return Math.max(0, Math.min(100, Math.round(((base - penalty) / base) * 100)));
  }, [currentIdx, stopCount, stumbleCount]);

  const [savedNotice, setSavedNotice] = useState(false);
  const hasSession = currentIdx > 0 || issues.length > 0;

  const buildReport = (): RecitationReport => ({
    id: `rep-${Date.now()}`,
    createdAt: Date.now(),
    passageLabel,
    totalWords: tokens.length,
    recitedWords: currentIdx,
    durationSeconds: elapsedSeconds,
    wordsPerMinute,
    stopCount,
    stumbleCount,
    fluencyPct,
    issues: [...issues],
  });

  const handleSaveReport = () => {
    if (isListening) stopListening();
    const report = buildReport();
    setSavedReports((prev) => {
      const last = prev[0];
      // pressing twice does not keep the same recitation twice
      const same = last && last.passageLabel === report.passageLabel && last.recitedWords === report.recitedWords &&
        last.durationSeconds === report.durationSeconds && last.issues.length === report.issues.length;
      return same ? prev : [report, ...prev];
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  useEffect(() => {
    if (!isListening && hasSession) handleSaveReport();
  }, [isListening]);

  const handleViewReport = () => {
    if (isListening) stopListening();
    setActiveReport(hasSession ? buildReport() : savedReports[0] ?? null);
  };

  const buildShareText = (rep: RecitationReport): string => {
    const lines = [
      `تقرير أداء التلاوة — كليم`,
      `المقطع: ${rep.passageLabel}`,
      `الكلمات المتلوة: ${toArabicDigits(rep.recitedWords)} من ${toArabicDigits(rep.totalWords)}`,
      `سرعة القراءة: ${toArabicDigits(rep.wordsPerMinute)} كلمة / دقيقة`,
      `المدة: ${formatClockArabic(rep.durationSeconds)}`,
      `نسبة الطلاقة: ${toArabicDigits(rep.fluencyPct)}٪`,
      `مرات التوقف (أحمر): ${toArabicDigits(rep.stopCount)}`,
      `مرات التعثر (برتقالي): ${toArabicDigits(rep.stumbleCount)}`,
    ];
    if (rep.issues.length > 0) {
      lines.push('', 'مواضع التوقف والتعثر:');
      rep.issues.forEach((item, i) => {
        const tag = item.type === 'stop' ? 'توقف' : 'تعثر';
        lines.push(
          `${toArabicDigits(i + 1)}. [${tag}] ${item.surahName} — آية ${toArabicDigits(
            item.ayahNumber
          )} — كلمة «${item.wordText}» (${formatClockArabic(item.atSecond)})`
        );
      });
    } else {
      lines.push('', 'تلاوة متقنة بلا توقفات أو تعثرات مسجّلة.');
    }
    return lines.join('\n');
  };

  const flashShareNotice = (msg: string) => {
    setShareFeedback(msg);
    window.setTimeout(() => setShareFeedback(null), 2600);
  };

  const handleSendToSupervisor = async (rep: RecitationReport) => {
    if (!bridge || !supervisor) return;
    setSendingReport(true);
    try {
      await bridge.sendReport(supervisor.uid, buildShareText(rep));
      flashShareNotice(`وصل التقرير إلى تنبيهات ${supervisor.name}`);
    } catch {
      flashShareNotice('تعذّر إرسال التقرير. تلزم إعادة المحاولة بعد التحقق من الاتصال.');
    } finally {
      setSendingReport(false);
    }
  };

  const handleCopyReport = async (rep: RecitationReport) => {
    const text = buildShareText(rep);
    try {
      await navigator.clipboard.writeText(text);
      flashShareNotice('تم نسخ التقرير إلى الحافظة');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      flashShareNotice('تم نسخ التقرير');
    }
  };

  const handleNativeShareReport = async (rep: RecitationReport) => {
    const text = buildShareText(rep);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `تقرير التلاوة — ${rep.passageLabel}`,
          text,
        });
        flashShareNotice('تمت مشاركة التقرير');
        return;
      } catch {
        // User cancelled or blocked in iframe -> fallback to copy
      }
    }
    await handleCopyReport(rep);
  };

  const handleDownloadReport = (rep: RecitationReport) => {
    const text = buildShareText(rep);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaleem-report-${rep.id}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashShareNotice('تم تنزيل ملف التقرير');
  };

  // Current active ayah for Helper Reciter quick button
  const activeToken = tokens[Math.min(currentIdx, Math.max(0, tokens.length - 1))] ?? null;

  // Group tokens by ayah for authentic Mushaf reading layout
  const groupedAyahs = useMemo(() => {
    const map = new Map<number, { ayah: AyahItem; tokens: RecitationToken[] }>();
    ayahs.forEach((a) => map.set(a.number, { ayah: a, tokens: [] }));
    tokens.forEach((t) => {
      map.get(t.globalAyahNumber)?.tokens.push(t);
    });
    return Array.from(map.values());
  }, [ayahs, tokens]);

  const pick = 'h-9 min-w-0 rounded-md bg-white dark:bg-[#23201B] text-[12px] text-[#1C1917] dark:text-[#F2ECE0] px-1 sm:px-1.5 cursor-pointer';
  const stopAll = () => {
    stopListening();
    stopHelperAudio();
    stopDemoAudio();
  };
  const notice = micError || audioError;
  const tag = 'text-[11px] text-[#767B78] whitespace-nowrap';
  const [guide, setGuide] = useState(false);
  const title = kind === 'echo' ? 'ذاكرة النطق' : `اختبار · ${TEST_NAMES[kind]}`;
  const how = kind === 'echo' ? 'يقرأ القارئ الآية مرة، ثم تُقرأ بعده' : 'تُقرأ الكلمات المخفية، ولا يقرأ القارئ إلا عند الخطأ أو التوقف';
  // التقرير والمشرف والجدول أيقونات في شريط «آن» العلوي (MushafFrame)
  const canReport = hasSession || savedReports.length > 0;
  useEffect(() => { window.parent?.postMessage({ type: 'aan:kaleem-state', report: canReport }, window.location.origin); }, [canReport]);
  const toolRef = useRef<(tool: string) => void>(() => {});
  toolRef.current = (tool) => {
    if (tool === 'report' && canReport) handleViewReport();
    else if (tool === 'supervisor' || tool === 'schedule') setPopup(tool);
  };
  useEffect(() => {
    const onTool = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === 'aan:kaleem-tool') toolRef.current(String(e.data.tool));
    };
    window.addEventListener('message', onTool);
    return () => window.removeEventListener('message', onTool);
  }, []);

  return (
    <div dir="rtl" className="flex-1 min-h-0 w-full flex flex-col gap-2 p-2 overflow-hidden bg-[#F1F1F1] dark:bg-[#11100D]">
      {/* الشريط العلوي: السورة، الآيات، القارئ (وأول خياراته التصحيح الصوتي التلقائي)، مدة الانتظار؛ في صف واحد */}
      <div className="shrink-0 flex items-center justify-center gap-1 sm:gap-2">
        <select
          aria-label="السورة"
          value={selectedSurahNum}
          onChange={(e) => {
            const num = Number(e.target.value);
            const meta = SURAHS.find((x) => x.number === num) ?? SURAHS[0];
            stopAll();
            setSelectedSurahNum(num);
            setFromAyah(1);
            setToAyah(meta.ayahCount);
          }}
          className={`${pick} flex-1 sm:flex-none sm:max-w-[150px]`}
        >
          {SURAHS.map((x) => (
            <option key={x.number} value={x.number}>{x.name.replace(/^سورة\s+/, '')}</option>
          ))}
        </select>
        <input
          type="number" aria-label="من آية" min={1} max={selectedSurahMeta.ayahCount} value={fromAyah}
          onChange={(e) => {
            const v = Number(e.target.value) || 1;
            setFromAyah(v);
            if (toAyah < v) setToAyah(v);
          }}
          className={`${pick} shrink-0 w-9 sm:w-12 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
        />
        <span className="shrink-0 text-[11px] text-[#767B78]">إلى</span>
        <input
          type="number" aria-label="إلى آية" min={fromAyah} max={selectedSurahMeta.ayahCount} value={toAyah}
          onChange={(e) => setToAyah(Number(e.target.value) || fromAyah)}
          className={`${pick} shrink-0 w-9 sm:w-12 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
        />
        <Headphones aria-hidden="true" className="shrink-0 w-4 h-4 sm:ms-2 text-[#5F6562]" />
        <select
          aria-label="صوت القارئ" title="صوت القارئ"
          value={reciterId}
          onChange={(e) => {
            stopHelperAudio();
            // أول خيار يشغّل التصحيح الصوتي التلقائي أو يوقفه، ويبقى القارئ كما هو
            if (e.target.value === 'autocorrect') {
              const on = !correctionSound;
              setCorrectionSound(on);
              try { localStorage.setItem('kaleem_autocorrect_v1', on ? 'on' : 'off'); } catch { /* private window */ }
              return;
            }
            setReciterId(e.target.value as HelperReciterId);
          }}
          className={`${pick} flex-1 sm:flex-none`}
        >
          <option value="autocorrect">{correctionSound ? '✓' : '○'} التصحيح الصوتي التلقائي</option>
          {HELPER_RECITERS.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        <AlarmClock aria-hidden="true" className="shrink-0 w-4 h-4 sm:ms-2 text-[#5F6562]" />
        <select
          aria-label="مدة الانتظار للتصحيح" title="مدة الانتظار للتصحيح"
          value={waitSec}
          onChange={(e) => {
            const v = Number(e.target.value);
            setWaitSec(v);
            try { localStorage.setItem('kaleem_wait_v1', String(v)); } catch { /* private window */ }
          }}
          className={`${pick} shrink-0`}
        >
          {[2, 3, 5, 8, 10].map((v) => (
            <option key={v} value={v}>{toArabicDigits(v)} ث</option>
          ))}
        </select>
      </div>

      <div className="shrink-0 flex items-center justify-center gap-1.5">
        <h1 className="text-[10.5px] font-bold leading-5">{kind === 'echo' ? `${title} · ${how}` : title}</h1>
        <button type="button" onClick={() => setGuide(true)} aria-label="شرح الشاشة والأيقونات" title="شرح الشاشة والأيقونات"
          className="relative shrink-0 w-5 h-5 rounded-full bg-white dark:bg-[#23201B] text-[12px] font-bold leading-none flex items-center justify-center cursor-pointer after:absolute after:-inset-2.5">!</button>
      </div>
      {guide && <KaleemGuide title={title} how={how} echo={kind === 'echo'} onClose={() => setGuide(false)} />}

      {/* السورة */}
      <main className="relative flex-1 min-w-0 min-h-0 rounded-md mushaf-paper flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-9 py-4 flex">
          <div className="max-w-3xl w-full m-auto">
            {isLoadingText ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#7A6F5D]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs">جاري تحميل السورة...</span>
              </div>
            ) : loadError ? (
              <div className="py-16 text-center space-y-2 text-xs text-[#991B1B] dark:text-[#F87171]">
                <AlertCircle className="w-6 h-6 mx-auto" />
                <p>{loadError}</p>
              </div>
            ) : (
              <div
                dir="rtl"
                className="font-quran text-[26px] sm:text-[31px] leading-[2.4] text-justify [text-align-last:center] select-none"
              >
                {/* Show Basmalah ornament cleanly at the head of Surahs other than Al-Fatihah & At-Tawbah */}
                {sourceMode === 'surah' &&
                  fromAyah === 1 &&
                  selectedSurahNum !== 1 &&
                  selectedSurahNum !== 9 && (
                    <div
                      className={`text-center font-quran text-[#3D372E] mono:text-neutral-800 dark:text-[#E5DDD0] ${
                        selectedSurahNum === 114 &&
                        progressiveReveal &&
                        currentIdx === 0 &&
                        issues.length === 0
                          ? 'mt-6 mb-5 text-[28px] sm:text-[34px]'
                          : 'mb-4 text-[22px] sm:text-[25px] text-[#5D5344] mono:text-neutral-700 dark:text-[#CFC7B8]'
                      }`}
                    >
                      بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                    </div>
                  )}

                {groupedAyahs.map(({ ayah, tokens: ayahTokens }) => {
                    const isPlayingThisAyah = playingGlobalAyah === ayah.number;
                    const firstTokIdx = ayahTokens[0]?.idx ?? -1;
                    const lastTokIdx = ayahTokens[ayahTokens.length - 1]?.idx ?? -1;
                    const isCurrentAyah =
                      currentIdx >= firstTokIdx && currentIdx <= lastTokIdx;
                    const isCompletedAyah = lastTokIdx >= 0 && currentIdx > lastTokIdx;

                    // In progressive reveal mode, show ONLY words already recited or flagged
                    const covering = isPartial(kind) || kind === 'full-visual';
                    const ink = kind === 'partial-visual' || kind === 'full-visual' ? INKS[(ayah.numberInSurah - 1) % INKS.length] : undefined;
                    const visibleTokens = progressiveReveal && !covering
                      ? ayahTokens.filter(
                          (tok) =>
                            tok.idx < currentIdx ||
                            (wordStatuses[tok.idx] && wordStatuses[tok.idx] !== 'pending')
                        )
                      : ayahTokens;

                    // On Surah An-Nas prototype, hide future unreached ayah numbers until the reader reaches/finishes them
                    const isAnNasPrototype =
                      sourceMode === 'surah' && selectedSurahNum === 114 && progressiveReveal && !covering;
                    if (isAnNasPrototype && visibleTokens.length === 0) {
                      return null;
                    }

                    return (
                      <span
                        key={ayah.number}
                        className={`inline transition-colors rounded-md ${
                          isPlayingThisAyah
                            ? 'bg-[#14532D]/10 dark:bg-[#4ADE80]/12 px-1'
                            : ''
                        }`}
                      >
                        {visibleTokens.map((tok) => {
                          const status = wordStatuses[tok.idx] ?? 'pending';
                          const isCursor = !progressiveReveal && tok.idx === currentIdx;

                          // مخفية بكتلة: بلون آيتها في الاختبار البصري، ورمادية في غيره
                          if (covering && status === 'pending' && tok.idx >= currentIdx && !shownFromStart(kind, tok)) {
                            return (
                              <React.Fragment key={tok.idx}>
                                <button type="button" aria-label="كلمة مخفية، النقر يكشفها وتُحسب توقفًا" title="النقر يكشف الكلمة وتُحسب توقفًا"
                                  onClick={() => recordWordIssue('stop', tok.idx, `كُشفت بالنقر «${tok.text}»`)}
                                  className="inline mx-[3px] rounded-md text-transparent leading-[1.5] cursor-pointer"
                                  style={{ background: `linear-gradient(${ink ? `${ink}40` : '#E4E4E4'}, ${ink ? `${ink}40` : '#E4E4E4'}) center / 100% 72% no-repeat` }}>
                                  {tok.text}
                                </button>{' '}
                              </React.Fragment>
                            );
                          }

                          let colorClass =
                            'text-[#181613] mono:text-black dark:text-[#F4EFE4]';
                          if (status === 'stop') {
                            colorClass =
                              'text-[#DC2626] dark:text-[#F87171] bg-[#DC2626]/12 underline decoration-[#DC2626]/70 decoration-2 underline-offset-8 rounded px-1';
                          } else if (status === 'stumble') {
                            colorClass =
                              'text-[#EA580C] dark:text-[#FB923C] bg-[#EA580C]/12 underline decoration-[#EA580C]/70 decoration-2 underline-offset-8 rounded px-1';
                          } else if (status === 'correct') {
                            colorClass =
                              'text-[#14532D] mono:text-black dark:text-[#6EE7B7]';
                          } else if (isCursor) {
                            colorClass =
                              'text-[#181613] dark:text-[#F4EFE4] border-b-2 border-[#14532D] dark:border-[#4ADE80]';
                          }

                          return (
                            <React.Fragment key={tok.idx}>
                              <button
                                type="button"
                                onClick={() => {
                                  if (status === 'stop' || status === 'stumble') {
                                    playHelperAyah(tok.globalAyahNumber);
                                  } else {
                                    handleStepWordManual(tok.idx);
                                  }
                                }}
                                title={
                                  status === 'stop' || status === 'stumble'
                                    ? 'النقر يشغّل القارئ المساعد لتصحيح هذه الآية'
                                    : 'النقر للتقدّم في التلاوة'
                                }
                                className={`inline mx-[3px] cursor-pointer ${colorClass}`}
                                style={ink && status !== 'stop' && status !== 'stumble' ? { color: ink } : undefined}
                              >
                                {tok.text}
                              </button>{' '}
                            </React.Fragment>
                          );
                        })}

                        {/* Ayah Number Medallion */}
                        {(!isAnNasPrototype || isCompletedAyah) && (
                          <>
                            <button
                              type="button"
                              onClick={() => playHelperAyah(ayah.number)}
                              style={ink ? { color: ink, borderColor: ink } : undefined}
                              title={`الآية ${toArabicDigits(ayah.numberInSurah)} — النقر لتشغيل القارئ المساعد`}
                              className={`inline-flex items-center justify-center mx-2 my-1 text-[21px] align-middle cursor-pointer transition-all ${
                                isPlayingThisAyah
                                  ? 'text-[#14532D] dark:text-[#4ADE80] font-bold scale-110'
                                  : isCurrentAyah
                                  ? 'text-[#14532D] mono:text-black dark:text-[#4ADE80] font-bold border-b-2 border-[#14532D] dark:border-[#4ADE80] pb-0.5'
                                  : isCompletedAyah
                                  ? 'text-[#14532D]/85 mono:text-black dark:text-[#6EE7B7]'
                                  : 'text-[#8A6A3B] mono:text-neutral-600 dark:text-[#C4A46D] hover:text-[#14532D]'
                              }`}
                            >
                              ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                            </button>{' '}
                          </>
                        )}
                      </span>
                    );
                  })}
              </div>
            )}
          </div>
        </div>

        {notice && <p className="absolute top-2 inset-x-3 text-center text-xs text-[#B91C1C]">{notice}</p>}
      </main>

      {/* تحت المصحف: التهيئة · أنا مستعد · أنماط الحفظ */}
      <div className="relative shrink-0 h-11 flex items-center justify-center">
        {!isListening && !hasSession && <button type="button" onClick={() => setShowCalibration(true)} className="absolute right-1 h-11 px-2 text-[11px] text-[#5F6562] dark:text-[#A39A8B] cursor-pointer">التهيئة</button>}
        {!isListening && !hasSession && <button type="button" onClick={onShowIntro} className="absolute left-1 h-11 px-2 text-[11px] text-[#5F6562] dark:text-[#A39A8B] cursor-pointer">أنماط الحفظ</button>}
        <div className="flex items-center gap-2 whitespace-nowrap">
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            aria-label={isListening ? 'إيقاف التلاوة' : 'أنا مستعد'}
            className={`h-11 px-5 rounded-full text-sm font-semibold inline-flex items-center gap-2 text-white cursor-pointer ${isListening ? 'bg-[#DC2626]' : 'bg-[#2F6F6A]'}`}
          >
            {isListening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
            <span>{isListening ? 'إيقاف' : 'أنا مستعد'}</span>
          </button>
          {hasSession && (
            <button type="button" onClick={() => { stopAll(); handleViewReport(); }} className="h-11 px-4 rounded-full bg-white dark:bg-[#23201B] text-sm font-semibold cursor-pointer">
              إنهاء ورؤية التقرير
            </button>
          )}
          {hasSession && (
            <button type="button" onClick={() => { stopAll(); resetSession(); }} aria-label="إعادة من البداية" title="إعادة" className="w-9 h-9 rounded-full bg-white dark:bg-[#23201B] inline-flex items-center justify-center cursor-pointer">
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* عدد الكلمات البرتقالية، الحمراء، المدة */}
      <div className="shrink-0 h-14 grid grid-cols-3 items-center text-center tabular-nums">
        {([
          ['الكلمات البرتقالية', toArabicDigits(stumbleCount), 'text-[#EA580C]'],
          ['الكلمات الحمراء', toArabicDigits(stopCount), 'text-[#DC2626]'],
          ['المدة', formatClockArabic(elapsedSeconds), 'text-[#1C1917] dark:text-[#F2ECE0]'],
        ] as const).map(([label, value, color]) => (
          <div key={label} className={`min-w-0 ${color}`}>
            <div className="text-lg font-bold leading-6">{value}</div>
            <div className="text-[11px] truncate">{label}</div>
          </div>
        ))}
      </div>

      {popup === 'supervisor' && <SupervisorPopup bridge={bridge} current={supervisor} onSave={setSupervisorUid} onClose={() => setPopup('')} />}
      {popup === 'schedule' && <SchedulePopup bridge={bridge} passage={passageLabel} onClose={() => setPopup('')} />}

      {showCalibration && (
        <KaleemCalibration
          onClose={() => {
            thresholdRef.current = loadVoiceThreshold();
            setShowCalibration(false);
          }}
        />
      )}

      {/* Performance Report & Share Modal (تقارير الأداء العام + مشاركة التقرير) */}
      {activeReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تقرير الأداء العام للتلاوة"
          dir="rtl"
          onClick={() => setActiveReport(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[88vh] flex flex-col rounded-2xl bg-[#FCF9F2] mono:bg-white dark:bg-[#1B1916] border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#342F27] shadow-[0_28px_64px_-16px_rgba(0,0,0,0.48)] overflow-hidden"
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2E2922] flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] text-[#7A6F5D] dark:text-[#9E9484]">تقرير الأداء العام — كليم</p>
                <h3 className="font-surah text-xl font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
                  {activeReport.passageLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveReport(null)}
                aria-label="إغلاق التقرير"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#7A6F5D] hover:bg-[#EFE7D5] dark:hover:bg-[#2A251F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              {/* Summary KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center tabular-nums">
                <div className="p-3 rounded-xl bg-[#F5EFE2] mono:bg-neutral-50 dark:bg-[#23201B]">
                  <div className="text-lg font-bold text-[#14532D] mono:text-black dark:text-[#4ADE80]">
                    {toArabicDigits(activeReport.wordsPerMinute)}
                  </div>
                  <div className="text-[10.5px] text-[#7A6F5D] dark:text-[#9E9484]">كلمة / دقيقة</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5EFE2] mono:bg-neutral-50 dark:bg-[#23201B]">
                  <div className="text-lg font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
                    {toArabicDigits(activeReport.fluencyPct)}٪
                  </div>
                  <div className="text-[10.5px] text-[#7A6F5D] dark:text-[#9E9484]">نسبة الطلاقة</div>
                </div>
                <div className="p-3 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/20">
                  <div className="text-lg font-bold text-[#DC2626] dark:text-[#F87171]">
                    {toArabicDigits(activeReport.stopCount)}
                  </div>
                  <div className="text-[10.5px] text-[#B91C1C] dark:text-[#FCA5A5]">مرات التوقف</div>
                </div>
                <div className="p-3 rounded-xl bg-[#EA580C]/10 border border-[#EA580C]/20">
                  <div className="text-lg font-bold text-[#EA580C] dark:text-[#FB923C]">
                    {toArabicDigits(activeReport.stumbleCount)}
                  </div>
                  <div className="text-[10.5px] text-[#C2410C] dark:text-[#FDBA74]">مرات التعثر</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#6E6352] dark:text-[#A39A8B] tabular-nums pb-2 border-b border-[#E6DEC9] dark:border-[#2E2922]">
                <span>
                  الكلمات المتلوة: {toArabicDigits(activeReport.recitedWords)} من{' '}
                  {toArabicDigits(activeReport.totalWords)}
                </span>
                <span>المدة الكلية: {formatClockArabic(activeReport.durationSeconds)}</span>
              </div>

              {/* Detailed Stop & Stumble Positions */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#1C1917] dark:text-[#F2ECE0]">
                  مواضع التوقف والتعثر بالتفصيل
                </h4>
                {activeReport.issues.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#14532D]/8 dark:bg-[#4ADE80]/10 text-xs text-[#14532D] dark:text-[#6EE7B7] flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>ما شاء الله! تلاوة متصلة بلا توقفات أو تعثرات مسجّلة.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeReport.issues.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl border border-[#E6DEC9] dark:border-[#2E2922] bg-[#FAF7F0] mono:bg-neutral-50 dark:bg-[#221F1A] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span
                              className={`font-bold ${
                                item.type === 'stop'
                                  ? 'text-[#DC2626] dark:text-[#F87171]'
                                  : 'text-[#EA580C] dark:text-[#FB923C]'
                              }`}
                            >
                              {item.type === 'stop' ? 'توقف' : 'تعثر'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-quran text-base font-semibold text-[#1C1917] dark:text-[#F2ECE0]">
                              «{item.wordText}»
                            </span>
                          </div>
                          <div className="text-[11px] text-[#7A6F5D] dark:text-[#9E9484] tabular-nums">
                            {item.surahName} · آية {toArabicDigits(item.ayahNumber)} · الثانية{' '}
                            {formatClockArabic(item.atSecond)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => playHelperAyah(item.globalAyahNumber)}
                            title="سماع تصحيح القارئ المساعد"
                            className="h-7 px-2 rounded-md bg-[#14532D]/12 dark:bg-[#4ADE80]/15 text-[#14532D] dark:text-[#4ADE80] text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>تصحيح</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveReport(null);
                              onOpenQuranPage(item.pageNumber);
                            }}
                            title="فتح موضع الآية في المصحف"
                            className="h-7 px-2 rounded-md border border-[#D8CEBC] dark:border-[#363028] text-[10.5px] text-[#5D5344] dark:text-[#C5BCAC] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>ص {toArabicDigits(item.pageNumber)}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {shareFeedback && (
                <p className="text-xs font-medium text-[#14532D] dark:text-[#4ADE80] text-center">
                  {shareFeedback}
                </p>
              )}
            </div>

            {/* Share & Action Footer */}
            <div className="shrink-0 px-5 py-3 border-t border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2E2922] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {supervisor && (
                  <button
                    type="button"
                    disabled={sendingReport}
                    onClick={() => void handleSendToSupervisor(activeReport)}
                    className="h-8 px-3 rounded-lg bg-[#2F6F6A] text-white text-xs font-semibold cursor-pointer"
                  >
                    {sendingReport ? 'جارٍ الإرسال…' : `إرسال إلى ${supervisor.name}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNativeShareReport(activeReport)}
                  className="h-8 px-3 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>مشاركة التقرير</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyReport(activeReport)}
                  className="h-8 px-3 rounded-lg border border-[#D8CEBC] dark:border-[#363028] text-xs font-medium text-[#3D372E] dark:text-[#DFD7C8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadReport(activeReport)}
                  className="h-8 px-3 rounded-lg border border-[#D8CEBC] dark:border-[#363028] text-xs font-medium text-[#3D372E] dark:text-[#DFD7C8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تنزيل</span>
                </button>
              </div>

              {activeReport.issues.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const summaryText = activeReport.issues
                      .map(
                        (i) =>
                          `${i.surahName} (آية ${toArabicDigits(i.ayahNumber)}): «${i.wordText}»`
                      )
                      .join(' — ');
                    onSaveAsDhikr({
                      title: `مراجعة تلاوة: ${activeReport.passageLabel}`,
                      text: summaryText,
                      source: 'تقرير كليم للتلاوة',
                    });
                    setActiveReport(null);
                  }}
                  className="h-8 px-2.5 rounded-lg text-[11px] font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>حفظ المراجعة في ذكر فلو</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
