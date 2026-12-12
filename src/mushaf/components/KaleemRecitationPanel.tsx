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
import {
  AlertCircle,
  BookOpen,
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
}) => {
  // Initial prototype opens directly on Surah An-Nas (114) with only Basmalah until recited
  const [sourceMode, setSourceMode] = useState<'page' | 'surah'>('surah');
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(114);
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(6);
  const [ayahs, setAyahs] = useState<AyahItem[]>(SURAH_AN_NAS_AYAHS);
  const [isLoadingText, setIsLoadingText] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Progressive reveal & Helper Reciter preferences
  const [progressiveReveal, setProgressiveReveal] = useState<boolean>(true);
  const [autoHelperOnStop, setAutoHelperOnStop] = useState<boolean>(false);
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
  const autoHelperRef = useRef(autoHelperOnStop);
  autoHelperRef.current = autoHelperOnStop;

  useEffect(() => {
    currentIdxRef.current = currentIdx;
  }, [currentIdx]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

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
      const words = a.text.trim().split(/\s+/).filter(Boolean);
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

  const passageLabel = useMemo(() => {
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
          setLoadError('تعذّر تحميل الآيات، حاول مرة أخرى.');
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
    (spokenRaw: string) => {
      const normalized = normalizeArabicWord(spokenRaw);
      if (!normalized || normalized.length === 0) return;

      const list = tokensRef.current;
      const idx = currentIdxRef.current;
      if (idx >= list.length) return;

      const now = Date.now();
      const waitMs = now - lastAdvanceAtRef.current;

      // Search current expected word and small lookahead (+2 words) for smooth alignment
      let bestOffset = -1;
      let bestSim = 0;
      const lookahead = Math.min(3, list.length - idx);
      for (let off = 0; off < lookahead; off++) {
        const sim = arabicWordSimilarity(normalized, list[idx + off].text);
        if (sim > bestSim) {
          bestSim = sim;
          bestOffset = off;
        }
      }

      if (bestOffset >= 0 && bestSim >= 0.6) {
        const hadStumble =
          mismatchStrikesRef.current >= 1 || (waitMs >= 1800 && waitMs < 3200);
        const hadStop = stopFlaggedForIdxRef.current === idx || waitMs >= 3200;

        setWordStatuses((prev) => {
          const next = { ...prev };
          for (let k = 0; k <= bestOffset; k++) {
            const targetIdx = idx + k;
            if (targetIdx === idx) {
              if (hadStop || prev[targetIdx] === 'stop') {
                next[targetIdx] = 'stop';
              } else if (hadStumble || prev[targetIdx] === 'stumble') {
                next[targetIdx] = 'stumble';
              } else {
                next[targetIdx] = 'correct';
              }
            } else {
              next[targetIdx] = prev[targetIdx] ?? 'correct';
            }
          }
          return next;
        });

        if (hadStumble && !hadStop) {
          recordWordIssue(
            'stumble',
            idx,
            mismatchStrikesRef.current >= 1
              ? 'تعثر في نطق الكلمة قبل تصحيحها'
              : 'تردد قبل النطق بالكلمة'
          );
        }

        const nextIdx = idx + bestOffset + 1;
        currentIdxRef.current = nextIdx;
        setCurrentIdx(nextIdx);
        lastAdvanceAtRef.current = now;
        setSilenceMs(0);
        mismatchStrikesRef.current = 0;
        stopFlaggedForIdxRef.current = -1;
      } else {
        // Unmatched spoken word: count toward stumble (orange)
        mismatchStrikesRef.current += 1;
        if (mismatchStrikesRef.current === 2) {
          recordWordIssue('stumble', idx, `نطق مختلف أو تعثر عند «${list[idx].text}»`);
        }
      }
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
      setMicError('متصفحك لا يدعم التعرف الصوتي المباشر؛ يمكنك التدرّب بالنقر على الكلمات أو القارئ المساعد.');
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
      if (spokenWords.length > processedWordsCountRef.current) {
        const newlySpoken = spokenWords.slice(processedWordsCountRef.current);
        processedWordsCountRef.current = spokenWords.length;
        newlySpoken.forEach((word) => processSpokenWord(word));
      }
    };

    rec.onerror = (ev: any) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicError('يرجى السماح بصلاحية الميكروفون لبدء تحويل التلاوة الصوتية إلى نص.');
        stopListening();
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setMicError('حدث انقطاع مؤقت في التقاط الصوت، يمكنك المتابعة.');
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
      setMicError('تعذّر تشغيل الميكروفون الآن، حاول مرة أخرى.');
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
      const idx = currentIdxRef.current;
      if (idx >= tokensRef.current.length) {
        stopListening();
        return;
      }
      const elapsedSilent = Date.now() - lastAdvanceAtRef.current;
      setSilenceMs(elapsedSilent);

      if (elapsedSilent >= 3200 && stopFlaggedForIdxRef.current !== idx) {
        stopFlaggedForIdxRef.current = idx;
        recordWordIssue(
          'stop',
          idx,
          `توقف لمدة ${toArabicDigits(Math.round(elapsedSilent / 1000))} ثوانٍ عند «${
            tokensRef.current[idx].text
          }»`
        );
        if (autoHelperRef.current && tokensRef.current[idx]) {
          playHelperAyah(tokensRef.current[idx].globalAyahNumber);
        }
      }
    }, 300);

    return () => {
      window.clearInterval(interval);
      window.clearInterval(silenceWatcher);
    };
  }, [isListening, recordWordIssue, playHelperAyah, stopListening]);

  // Live elapsed timer when running the online audio sample test
  useEffect(() => {
    if (!isDemoAudioRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isDemoAudioRunning]);

  // Runs a real online Quran recitation sample through Kaleem's progressive word reveal & stop/stumble engine
  const startDemoAudio = useCallback(async () => {
    if (isDemoAudioRunning) {
      stopDemoAudio();
      return;
    }
    stopListening();
    stopHelperAudio();
    resetSession();

    const token = demoTokenRef.current + 1;
    demoTokenRef.current = token;
    setIsDemoAudioRunning(true);
    setLiveTranscript('جاري تشغيل نموذج تلاوة صوتية حقيقية من الإنترنت...');

    // Build per-ayah token slices from current tokensRef
    const allTokens = tokensRef.current;
    const byAyah: {
      globalAyahNumber: number;
      surahNumber: number;
      ayahNumber: number;
      ayahTokens: RecitationToken[];
    }[] = [];
    for (const tok of allTokens) {
      const last = byAyah[byAyah.length - 1];
      if (!last || last.globalAyahNumber !== tok.globalAyahNumber) {
        byAyah.push({
          globalAyahNumber: tok.globalAyahNumber,
          surahNumber: tok.surahNumber,
          ayahNumber: tok.ayahNumber,
          ayahTokens: [tok],
        });
      } else {
        last.ayahTokens.push(tok);
      }
    }

    // Create & resume shared AudioContext inside user gesture to capture REAL sound levels from CORS-enabled audio
    let sharedCtx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      sharedCtx = new AudioCtx();
      if (sharedCtx.state === 'suspended') {
        await sharedCtx.resume().catch(() => {});
      }
      meterCtxRef.current = sharedCtx;
    } catch {
      sharedCtx = null;
    }

    // Pick 2 illustrative words (one orange stumble, one red stop) so user sees full diagnostics
    const demoStumbleIdx = allTokens.length >= 12 ? Math.floor(allTokens.length * 0.55) : -1;
    const demoStopIdx = allTokens.length >= 14 ? Math.floor(allTokens.length * 0.78) : -1;

    let spokenSoFar = '';
    const revealWordAt = (tok: RecitationToken) => {
      const idx = tok.idx;
      if (idx === demoStumbleIdx) {
        recordWordIssue('stumble', idx, `تعثر تجريبي مرصود عند «${tok.text}»`);
      } else if (idx === demoStopIdx) {
        recordWordIssue('stop', idx, `توقف تجريبي مرصود عند «${tok.text}»`);
      } else {
        setWordStatuses((prev) => (prev[idx] ? prev : { ...prev, [idx]: 'correct' }));
      }
      const nextIdx = Math.max(currentIdxRef.current, idx + 1);
      currentIdxRef.current = nextIdx;
      setCurrentIdx(nextIdx);
      spokenSoFar = `${spokenSoFar} ${tok.text}`.trim();
      setLiveTranscript(spokenSoFar);
    };

    for (const group of byAyah) {
      if (demoTokenRef.current !== token) return;
      const url = getCorsAyahAudioUrl(reciterId, group.surahNumber, group.ayahNumber);

      await new Promise<void>((resolve) => {
        if (demoTokenRef.current !== token) {
          resolve();
          return;
        }
        const audio = new Audio(url);
        audio.crossOrigin = 'anonymous';
        demoAudioRef.current = audio;

        let localAnalyser: AnalyserNode | null = null;
        let freqData: Uint8Array<ArrayBuffer> | null = null;
        let timeData: Float32Array<ArrayBuffer> | null = null;

        if (sharedCtx && sharedCtx.state !== 'closed') {
          try {
            const src = sharedCtx.createMediaElementSource(audio);
            localAnalyser = sharedCtx.createAnalyser();
            localAnalyser.fftSize = 512;
            localAnalyser.smoothingTimeConstant = 0.25;
            src.connect(localAnalyser);
            localAnalyser.connect(sharedCtx.destination);
            freqData = new Uint8Array(localAnalyser.frequencyBinCount);
            timeData = new Float32Array(localAnalyser.fftSize);
          } catch {
            localAnalyser = null;
          }
        }

        let lastRevealedLocal = -1;
        let finished = false;
        let fallbackStarted = false;
        let fallbackInterval: number | null = null;
        let lastMeterUi = 0;
        let stepSeed = 0;

        const done = () => {
          if (finished) return;
          finished = true;
          if (demoRafRef.current !== null) {
            cancelAnimationFrame(demoRafRef.current);
            demoRafRef.current = null;
          }
          if (fallbackInterval !== null) {
            window.clearInterval(fallbackInterval);
            fallbackInterval = null;
          }
          // Ensure every word in this ayah is revealed cleanly upon end
          if (demoTokenRef.current === token) {
            for (let k = lastRevealedLocal + 1; k < group.ayahTokens.length; k++) {
              revealWordAt(group.ayahTokens[k]);
            }
          }
          resolve();
        };

        const startTimedFallback = () => {
          if (finished || fallbackStarted || demoTokenRef.current !== token) return;
          fallbackStarted = true;
          let pulse = 0;
          fallbackInterval = window.setInterval(() => {
            if (demoTokenRef.current !== token) {
              done();
              return;
            }
            pulse += 1;
            const amp = 0.35 + 0.45 * Math.abs(Math.sin(pulse * 0.9));
            setSoundBars(buildSyntheticLevelBars(amp, pulse, 28));
            setSoundLevelPct(Math.round(amp * 100));
            if (pulse % 4 === 1) {
              lastRevealedLocal += 1;
              if (lastRevealedLocal >= group.ayahTokens.length) {
                done();
              } else {
                revealWordAt(group.ayahTokens[lastRevealedLocal]);
              }
            }
          }, 130);
        };

        const tick = (now: number) => {
          if (finished || demoTokenRef.current !== token) {
            done();
            return;
          }
          stepSeed += 1;
          const dur = audio.duration;
          if (Number.isFinite(dur) && dur > 0) {
            const pct = Math.max(0, Math.min(0.999, audio.currentTime / dur));
            const targetLocal = Math.min(
              group.ayahTokens.length - 1,
              Math.floor(pct * group.ayahTokens.length)
            );
            while (lastRevealedLocal < targetLocal) {
              lastRevealedLocal += 1;
              revealWordAt(group.ayahTokens[lastRevealedLocal]);
            }
          }

          if (now - lastMeterUi > 38) {
            lastMeterUi = now;
            let gotReal = false;
            if (localAnalyser && freqData && timeData) {
              localAnalyser.getFloatTimeDomainData(timeData);
              let sumSq = 0;
              for (let i = 0; i < timeData.length; i++) sumSq += timeData[i] * timeData[i];
              const rms = Math.sqrt(sumSq / timeData.length);
              const { bars, peak } = extractAnalyserLevelBars(localAnalyser, freqData, 28);
              if (peak > 0.03 || rms > 0.002) {
                gotReal = true;
                setSoundBars(bars);
                setSoundLevelPct(Math.min(100, Math.round(Math.max(peak, rms * 3.8) * 100)));
              }
            }
            if (!gotReal) {
              const simAmp = 0.25 + 0.5 * Math.abs(Math.sin(stepSeed * 0.14));
              setSoundBars(buildSyntheticLevelBars(simAmp, stepSeed, 28));
              setSoundLevelPct(Math.round(simAmp * 100));
            }
          }

          demoRafRef.current = requestAnimationFrame(tick);
        };

        audio.onplaying = () => {
          if (demoTokenRef.current !== token) {
            done();
            return;
          }
          if (sharedCtx && sharedCtx.state === 'suspended') {
            sharedCtx.resume().catch(() => {});
          }
          demoRafRef.current = requestAnimationFrame(tick);
        };
        audio.onended = done;
        audio.onerror = startTimedFallback;

        audio.play().catch(startTimedFallback);
      });
    }

    if (demoTokenRef.current === token) {
      stopDemoAudio();
    }
  }, [
    isDemoAudioRunning,
    reciterId,
    recordWordIssue,
    resetSession,
    stopDemoAudio,
    stopHelperAudio,
    stopListening,
  ]);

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
  const stopCount = useMemo(
    () => issues.filter((i) => i.type === 'stop').length,
    [issues]
  );
  const stumbleCount = useMemo(
    () => issues.filter((i) => i.type === 'stumble').length,
    [issues]
  );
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

  // Generate & open Performance Report
  const handleGenerateReport = () => {
    if (isListening) stopListening();
    const report: RecitationReport = {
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
    };
    setActiveReport(report);
    setSavedReports((prev) => [report, ...prev]);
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

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col lg:flex-row overflow-hidden">
      {/* Right Control & Live Diagnostics Sidebar */}
      <aside className="w-full lg:w-[310px] shrink-0 border-b lg:border-b-0 lg:border-l border-[#DFD6C5] mono:border-neutral-200 dark:border-[#2B2620] bg-[#FAF7F0] mono:bg-white dark:bg-[#171512] p-4 flex flex-col gap-3.5 overflow-y-auto">
        {/* Passage Source Selector */}
        <div className="space-y-2 pb-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620]">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#EFE7D5] mono:bg-neutral-100 dark:bg-[#23201B]">
            <button
              type="button"
              onClick={() => setSourceMode('surah')}
              className={`h-7 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                sourceMode === 'surah'
                  ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                  : 'text-[#6E6352] dark:text-[#A39A8B]'
              }`}
            >
              اختيار السورة للتسميع
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('page')}
              className={`h-7 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                sourceMode === 'page'
                  ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                  : 'text-[#6E6352] dark:text-[#A39A8B]'
              }`}
            >
              صفحة المصحف ({toArabicDigits(currentQuranPage)})
            </button>
          </div>

          {sourceMode === 'surah' && (
            <div className="space-y-2 pt-1">
              <select
                value={selectedSurahNum}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  const meta = SURAHS.find((s) => s.number === num) ?? SURAHS[0];
                  setSelectedSurahNum(num);
                  setFromAyah(1);
                  setToAyah(meta.ayahCount);
                }}
                className="w-full h-8 px-2.5 text-xs rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FFFDF8] mono:bg-white dark:bg-[#141210]"
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {toArabicDigits(s.number)}. {s.name} ({toArabicDigits(s.ayahCount)})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10.5px] text-[#6E6352] dark:text-[#9E9484] space-y-0.5">
                  <span>من آية</span>
                  <input
                    type="number"
                    min={1}
                    max={selectedSurahMeta.ayahCount}
                    value={fromAyah}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 1;
                      setFromAyah(v);
                      if (toAyah < v) setToAyah(v);
                    }}
                    className="w-full h-8 px-2 text-xs tabular-nums rounded-lg border border-[#D8CEBC] dark:border-[#363028] bg-[#FFFDF8] dark:bg-[#141210]"
                  />
                </label>
                <label className="text-[10.5px] text-[#6E6352] dark:text-[#9E9484] space-y-0.5">
                  <span>إلى آية</span>
                  <input
                    type="number"
                    min={fromAyah}
                    max={selectedSurahMeta.ayahCount}
                    value={toAyah}
                    onChange={(e) => setToAyah(Number(e.target.value) || fromAyah)}
                    className="w-full h-8 px-2 text-xs tabular-nums rounded-lg border border-[#D8CEBC] dark:border-[#363028] bg-[#FFFDF8] dark:bg-[#141210]"
                  />
                </label>
              </div>
            </div>
          )}

          {bookmarks.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
              {bookmarks.slice(0, 4).map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => {
                    setSourceMode('surah');
                    setSelectedSurahNum(bm.surahNumber);
                    const start = bm.ayahNumber ?? 1;
                    const meta = SURAHS.find((s) => s.number === bm.surahNumber);
                    setFromAyah(start);
                    setToAyah(Math.min(meta?.ayahCount ?? start + 4, start + 4));
                  }}
                  className="px-2 py-0.5 rounded border border-[#D8CEBC] dark:border-[#363028] bg-[#F5EFE2] dark:bg-[#23201B] text-[10px] text-[#5D5344] dark:text-[#C5BCAC] hover:border-[#14532D] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {bm.surahName}
                  {bm.ayahNumber ? ` · ${toArabicDigits(bm.ayahNumber)}` : ''}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Helper Reciter Settings (القارئ المساعد) */}
        <div className="space-y-2 pb-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620]">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#3D372E] dark:text-[#E5DDD0]">
            <span>القارئ المساعد للتصحيح</span>
            <Volume2 className="w-3.5 h-3.5 text-[#14532D] dark:text-[#4ADE80]" />
          </div>
          <select
            value={reciterId}
            onChange={(e) => {
              stopHelperAudio();
              setReciterId(e.target.value as HelperReciterId);
            }}
            className="w-full h-8 px-2.5 text-xs rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FFFDF8] mono:bg-white dark:bg-[#141210]"
          >
            {HELPER_RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                الشيخ {r.name}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5D5344] dark:text-[#B8AE9E] cursor-pointer">
              <input
                type="checkbox"
                checked={autoHelperOnStop}
                onChange={(e) => setAutoHelperOnStop(e.target.checked)}
                className="accent-[#14532D]"
              />
              <span>تشغيل تلقائي عند التوقف</span>
            </label>
          </div>
        </div>

        {/* Live Performance Metrics */}
        <div className="space-y-2 pb-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620]">
          <div className="grid grid-cols-2 gap-2 text-center tabular-nums">
            <div className="p-2 rounded-lg bg-[#F5EFE2]/80 mono:bg-neutral-50 dark:bg-[#221F1A]">
              <div className="text-base font-bold text-[#14532D] mono:text-black dark:text-[#4ADE80]">
                {toArabicDigits(wordsPerMinute)}
              </div>
              <div className="text-[10px] text-[#7A6F5D] dark:text-[#9E9484]">كلمة / دقيقة</div>
            </div>
            <div className="p-2 rounded-lg bg-[#F5EFE2]/80 mono:bg-neutral-50 dark:bg-[#221F1A]">
              <div className="text-base font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
                {formatClockArabic(elapsedSeconds)}
              </div>
              <div className="text-[10px] text-[#7A6F5D] dark:text-[#9E9484]">زمن التلاوة</div>
            </div>
            <div className="p-2 rounded-lg bg-[#DC2626]/8 border border-[#DC2626]/20">
              <div className="text-base font-bold text-[#DC2626] dark:text-[#F87171]">
                {toArabicDigits(stopCount)}
              </div>
              <div className="text-[10px] text-[#B91C1C] dark:text-[#FCA5A5]">توقف (أحمر)</div>
            </div>
            <div className="p-2 rounded-lg bg-[#EA580C]/8 border border-[#EA580C]/20">
              <div className="text-base font-bold text-[#EA580C] dark:text-[#FB923C]">
                {toArabicDigits(stumbleCount)}
              </div>
              <div className="text-[10px] text-[#C2410C] dark:text-[#FDBA74]">تعثر (برتقالي)</div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            className="w-full h-9 rounded-lg bg-[#1C1917] hover:bg-[#2F2B25] mono:bg-black dark:bg-[#F2ECE0] dark:hover:bg-white text-[#FCF9F2] dark:text-[#171512] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span>استخراج ومشاركة تقرير الأداء</span>
          </button>
        </div>

        {/* Live Stops & Stumbles Log */}
        <div className="flex-1 min-h-[110px] flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#6E6352] dark:text-[#9E9484]">
            <span className="font-semibold">مواضع التوقف والتعثر</span>
            <span className="tabular-nums">{toArabicDigits(issues.length)}</span>
          </div>

          {issues.length === 0 ? (
            <p className="text-[11px] text-[#8A7F6E] dark:text-[#8E8475] leading-relaxed">
              تُرصَد التوقفات تلقائياً باللون الأحمر والتعثرات باللون البرتقالي أثناء التلاوة، ويمكنك النقر على أي موضع لتشغيل القارئ المساعد.
            </p>
          ) : (
            <div className="space-y-1.5 overflow-y-auto max-h-[190px]">
              {issues.map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded-lg border border-[#E6DEC9] dark:border-[#2E2922] bg-[#FCF9F2] mono:bg-white dark:bg-[#1E1B17] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className={`font-bold ${
                          item.type === 'stop'
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#EA580C] dark:text-[#FB923C]'
                        }`}
                      >
                        {item.type === 'stop' ? 'توقف' : 'تعثر'}
                      </span>
                      <span aria-hidden="true" className="text-[#8A7F6E]">·</span>
                      <span className="font-quran text-sm text-[#1C1917] dark:text-[#F2ECE0] truncate">
                        {item.wordText}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#7A6F5D] dark:text-[#9E9484] tabular-nums">
                      {item.surahName} · آية {toArabicDigits(item.ayahNumber)} ·{' '}
                      {formatClockArabic(item.atSecond)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => playHelperAyah(item.globalAyahNumber)}
                    title="استمع لتصحيح القارئ المساعد"
                    className="w-7 h-7 rounded-full bg-[#14532D]/12 dark:bg-[#4ADE80]/15 text-[#14532D] mono:text-black dark:text-[#4ADE80] inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {playingGlobalAyah === item.globalAyahNumber ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Previous Reports Quick Re-open */}
          {savedReports.length > 0 && (
            <div className="pt-2 mt-auto border-t border-[#E6DEC9] dark:border-[#2B2620]">
              <button
                type="button"
                onClick={() => setActiveReport(savedReports[0])}
                className="text-[11px] font-medium text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline cursor-pointer"
              >
                عرض آخر تقرير محفوظ ({savedReports[0].passageLabel})
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Progressive Recitation Stage */}
      <main className="flex-1 min-w-0 min-h-0 mushaf-paper flex flex-col overflow-hidden">
        {/* Top Recitation Action Bar */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                isListening
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : 'bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
              }`}
            >
              {isListening ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>إيقاف التلاوة</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  <span>بدء التلاوة الصوتية</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={startDemoAudio}
              title="اختبار الميزة بصوت قارئ حقيقي من الإنترنت دون الحاجة للميكروفون"
              className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isDemoAudioRunning
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : 'border border-[#14532D]/40 mono:border-black bg-[#14532D]/8 hover:bg-[#14532D]/15 dark:bg-[#4ADE80]/12 text-[#14532D] mono:text-black dark:text-[#6EE7B7]'
              }`}
            >
              {isDemoAudioRunning ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>إيقاف النموذج الصوتي</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>اختبار بنموذج صوتي</span>
                </>
              )}
            </button>

            {activeToken && (
              <button
                type="button"
                onClick={() => playHelperAyah(activeToken.globalAyahNumber)}
                className="h-9 px-3.5 rounded-full border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FCF9F2] mono:bg-white dark:bg-[#221F1A] hover:border-[#14532D] text-xs font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {audioLoadingAyah === activeToken.globalAyahNumber ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : playingGlobalAyah === activeToken.globalAyahNumber ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {playingGlobalAyah === activeToken.globalAyahNumber
                    ? 'إيقاف القارئ المساعد'
                    : 'القارئ المساعد'}
                </span>
              </button>
            )}

            {/* Quick Manual Fluency Markers while reciting */}
            {activeToken && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    recordWordIssue('stop', currentIdx, `توقف مسجّل عند «${activeToken.text}»`);
                  }}
                  title="تمييز الكلمة الحالية كتوقف (أحمر)"
                  className="h-8 px-2.5 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/8 hover:bg-[#DC2626]/16 text-[#DC2626] dark:text-[#F87171] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  توقف
                </button>
                <button
                  type="button"
                  onClick={() => {
                    recordWordIssue('stumble', currentIdx, `تعثر مسجّل عند «${activeToken.text}»`);
                  }}
                  title="تمييز الكلمة الحالية كتعثر (برتقالي)"
                  className="h-8 px-2.5 rounded-lg border border-[#EA580C]/30 bg-[#EA580C]/8 hover:bg-[#EA580C]/16 text-[#EA580C] dark:text-[#FB923C] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  تعثر
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Surah Switcher directly in the top recitation bar */}
            <select
              aria-label="اختر السورة للتسميع"
              value={selectedSurahNum}
              onChange={(e) => {
                const num = Number(e.target.value);
                const meta = SURAHS.find((s) => s.number === num) ?? SURAHS[0];
                stopListening();
                stopHelperAudio();
                stopDemoAudio();
                setSourceMode('surah');
                setSelectedSurahNum(num);
                setFromAyah(1);
                setToAyah(meta.ayahCount);
              }}
              className="h-8 max-w-[165px] px-2.5 text-xs font-medium rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FCF9F2] mono:bg-white dark:bg-[#221F1A] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] cursor-pointer"
            >
              {SURAHS.map((s) => (
                <option key={s.number} value={s.number}>
                  {toArabicDigits(s.number)}. {s.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setProgressiveReveal((v) => !v)}
              title={
                progressiveReveal
                  ? 'عرض أرقام الآيات فقط وإظهار الكلمات أثناء القراءة'
                  : 'إظهار نص الآيات كاملاً'
              }
              className="h-8 px-2.5 rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] text-[11px] font-medium text-[#4A4338] dark:text-[#DFD7C8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {progressiveReveal ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>أرقام الآيات فقط</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>إظهار النص</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                stopListening();
                stopHelperAudio();
                stopDemoAudio();
                resetSession();
              }}
              title="إعادة التلاوة من البداية"
              className="h-8 px-2.5 rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] text-[11px] text-[#6E6352] dark:text-[#A39A8B] hover:text-[#1C1917] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>إعادة</span>
            </button>
          </div>
        </div>

        {/* Live Sound Levels Visualizer Strip (المستويات الصوتية المباشرة) */}
        <div className="shrink-0 px-4 sm:px-6 py-2 border-b border-[#E6DEC9]/75 mono:border-neutral-200 dark:border-[#2B2620] bg-[#FAF6EC]/90 mono:bg-neutral-50 dark:bg-[#1B1916] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`w-2 h-2 rounded-full ${
                isListening || isDemoAudioRunning
                  ? 'bg-[#22E584] animate-pulse shadow-[0_0_8px_rgba(34,229,132,0.65)]'
                  : 'bg-[#B9B0A0] dark:bg-[#5E564B]'
              }`}
            />
            <span className="text-[11px] font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">
              المستويات الصوتية
            </span>
            <span className="text-[10.5px] font-semibold tabular-nums text-[#14532D] mono:text-black dark:text-[#4ADE80]">
              {isListening || isDemoAudioRunning
                ? `${toArabicDigits(soundLevelPct)}٪`
                : 'جاهز'}
            </span>
          </div>

          <div
            dir="ltr"
            aria-label="المستويات الصوتية المباشرة للتلاوة"
            className="flex-1 min-w-[160px] max-w-md h-8 flex items-end gap-[3px] px-2 py-1 rounded-lg bg-[#F1E9D8]/80 mono:bg-white dark:bg-[#141210] border border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620]"
          >
            {soundBars.map((val, idx) => {
              const active = isListening || isDemoAudioRunning;
              const clamped = active ? Math.max(0.08, Math.min(1, val)) : 0.1;
              const colorClass = !active
                ? 'bg-[#D5CBB7] mono:bg-neutral-300 dark:bg-[#332E27]'
                : clamped >= 0.62
                ? 'bg-[#22E584]'
                : clamped >= 0.3
                ? 'bg-[#15803D] dark:bg-[#2E9E5B]'
                : 'bg-[#9A8E7A] dark:bg-[#5E564B]';
              return (
                <div key={idx} className="flex-1 h-full flex items-end">
                  <div
                    className={`w-full rounded-t-[2px] transition-[height] duration-75 ease-out ${colorClass}`}
                    style={{ height: `${Math.round(clamped * 100)}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 min-w-0 max-w-xs text-[11px]">
            {isListening ? (
              <Mic className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
            ) : isDemoAudioRunning ? (
              <Volume2 className="w-3.5 h-3.5 text-[#14532D] dark:text-[#4ADE80] shrink-0" />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-[#8A7F6E] shrink-0" />
            )}
            <span className="truncate text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8]">
              {micError ||
                audioError ||
                liveTranscript ||
                (isListening
                  ? 'جاري الاستماع وتحويل تلاوتك إلى نص...'
                  : 'اضغط «بدء التلاوة» أو «اختبار بنموذج صوتي»')}
            </span>
            {isListening && silenceMs >= 1800 && (
              <span
                className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                  silenceMs >= 3200
                    ? 'text-[#DC2626] dark:text-[#F87171]'
                    : 'text-[#EA580C] dark:text-[#FB923C]'
                }`}
              >
                {silenceMs >= 3200
                  ? `توقف (${toArabicDigits((silenceMs / 1000).toFixed(1))} ث)`
                  : `تردد (${toArabicDigits((silenceMs / 1000).toFixed(1))} ث)`}
              </span>
            )}
          </div>
        </div>

        {/* Progressive Word-by-Word Quranic Recitation Canvas */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-9 py-6">
          <div className="max-w-3xl mx-auto">
            {/* Passage Header */}
            <div className="pb-4 mb-5 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2B2620] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-surah text-xl sm:text-2xl font-bold text-[#1C1917] mono:text-black dark:text-[#F5EFE2]">
                  {passageLabel}
                </h2>
                <p className="text-[11px] text-[#7A6F5D] dark:text-[#9E9484] mt-0.5 tabular-nums">
                  {progressiveReveal
                    ? `أرقام الآيات فقط (${toArabicDigits(ayahs.length)} آية) · تظهر الكلمات تدريجياً أثناء التلاوة — التقدّم: ${toArabicDigits(currentIdx)} / ${toArabicDigits(tokens.length)} كلمة`
                    : `التقدّم: ${toArabicDigits(currentIdx)} / ${toArabicDigits(tokens.length)} كلمة · انقر على أي موضع ملوّن لتشغيل القارئ المساعد`}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                {progressiveReveal && currentIdx < tokens.length && (
                  <button
                    type="button"
                    onClick={() => handleStepWordManual()}
                    className="h-7 px-2.5 rounded-md border border-[#D8CEBC] dark:border-[#363028] bg-[#FAF7F0] dark:bg-[#221F1A] text-[#14532D] mono:text-black dark:text-[#4ADE80] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    + كشف الكلمة التالية
                  </button>
                )}
                <span className="text-[#DC2626] dark:text-[#F87171] font-medium">● توقف (أحمر)</span>
                <span className="text-[#EA580C] dark:text-[#FB923C] font-medium">● تعثر (برتقالي)</span>
              </div>
            </div>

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

                {/* Initial Prototype Prompt for Surah An-Nas: ONLY Basmalah visible until reader starts reciting */}
                {sourceMode === 'surah' &&
                selectedSurahNum === 114 &&
                progressiveReveal &&
                currentIdx === 0 &&
                issues.length === 0 ? (
                  <div
                    dir="rtl"
                    className="font-sans mt-6 mb-8 max-w-md mx-auto text-center space-y-4 py-6 px-5 rounded-2xl border border-[#DFD6C5] mono:border-neutral-300 dark:border-[#2E2922] bg-[#FAF6EC]/85 mono:bg-white dark:bg-[#1C1A16]/85"
                  >
                    <p className="text-[11px] font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80]">
                      نموذج اختباري أولي لميزة التلاوة
                    </p>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-[#2C2720] mono:text-neutral-800 dark:text-[#EAE2D4]">
                      تفضّل بقراءة <span className="font-bold">سورة الناس</span> من حفظك بصوتك؛ ستظهر
                      الآيات كلمةً بكلمة أثناء تلاوتك مع رصد التوقف والتعثر تلقائياً.
                    </p>
                    <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={isListening ? stopListening : startListening}
                        className={`h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                          isListening
                            ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                            : 'bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
                        }`}
                      >
                        {isListening ? (
                          <>
                            <Mic className="w-4 h-4 animate-pulse" />
                            <span>جاري الاستماع — ابدأ بقراءة «قل أعوذ...»</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4" />
                            <span>ابدأ قراءة سورة الناس بصوتك</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={startDemoAudio}
                        className="h-10 px-4 rounded-full border border-[#14532D]/45 mono:border-black bg-[#14532D]/10 hover:bg-[#14532D]/18 dark:bg-[#4ADE80]/15 text-[#14532D] mono:text-black dark:text-[#6EE7B7] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>اختبار بنموذج صوتي من النت</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  groupedAyahs.map(({ ayah, tokens: ayahTokens }) => {
                    const isPlayingThisAyah = playingGlobalAyah === ayah.number;
                    const firstTokIdx = ayahTokens[0]?.idx ?? -1;
                    const lastTokIdx = ayahTokens[ayahTokens.length - 1]?.idx ?? -1;
                    const isCurrentAyah =
                      currentIdx >= firstTokIdx && currentIdx <= lastTokIdx;
                    const isCompletedAyah = lastTokIdx >= 0 && currentIdx > lastTokIdx;

                    // In progressive reveal mode, show ONLY words already recited or flagged
                    const visibleTokens = progressiveReveal
                      ? ayahTokens.filter(
                          (tok) =>
                            tok.idx < currentIdx ||
                            (wordStatuses[tok.idx] && wordStatuses[tok.idx] !== 'pending')
                        )
                      : ayahTokens;

                    // On Surah An-Nas prototype, hide future unreached ayah numbers until the reader reaches/finishes them
                    const isAnNasPrototype =
                      sourceMode === 'surah' && selectedSurahNum === 114 && progressiveReveal;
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
                                    ? 'انقر لتشغيل القارئ المساعد وتصحيح هذه الآية'
                                    : 'انقر للتقدّم في التلاوة'
                                }
                                className={`inline mx-[3px] transition-all duration-200 cursor-pointer ${colorClass}`}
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
                              title={`الآية ${toArabicDigits(ayah.numberInSurah)} — انقر لتشغيل القارئ المساعد`}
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
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </main>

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
                            title="استمع لتصحيح القارئ المساعد"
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
