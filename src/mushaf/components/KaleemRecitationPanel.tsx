import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AyahItem } from '../types/quran';
import { SURAHS, toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { arabicWordSimilarity, normalizeArabicWord } from '../utils/kaleemAudio';

/**
 * Lama: التلاوة — لا يظهر إلا اسم السورة والجزء المراد تسميعه وزر «بدء».
 * بعد البدء تختفي الكلمات، ولا يظهر إلا ما قاله القارئ (أخضر صحيح، برتقالي تعثر، أحمر توقف).
 */

type WordStatus = 'correct' | 'stumble' | 'stop';

interface RecitationToken {
  idx: number;
  text: string;
  ayahIndex: number;
  isEndOfAyah: boolean;
}

/** يحوّل الاسم المكتوب إلى رقم السورة («الناس»، «سورة الناس»، «١١٤»، «114») */
function resolveSurah(input: string): (typeof SURAHS)[number] | null {
  const raw = input.trim();
  if (!raw) return null;
  const digits = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (/^\d+$/.test(digits)) return SURAHS.find((s) => s.number === Number(digits)) ?? null;
  const norm = (t: string) =>
    normalizeArabicWord(t.replace(/^سورة\s+/, '').replace(/\s+/g, ''));
  const q = norm(raw);
  return (
    SURAHS.find((s) => norm(s.name) === q) ??
    SURAHS.find((s) => norm(s.name).includes(q) || q.includes(norm(s.name))) ??
    null
  );
}

export const KaleemRecitationPanel: React.FC = () => {
  const [surahText, setSurahText] = useState('');
  const [fromAyah, setFromAyah] = useState('');
  const [toAyah, setToAyah] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [ayahs, setAyahs] = useState<AyahItem[] | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [wordStatuses, setWordStatuses] = useState<Record<number, WordStatus>>({});
  const [micError, setMicError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const currentIdxRef = useRef(0);
  const lastAdvanceAtRef = useRef(Date.now());
  const mismatchStrikesRef = useRef(0);
  const stopFlaggedForIdxRef = useRef(-1);
  const processedWordsCountRef = useRef(0);

  const tokens = useMemo<RecitationToken[]>(() => {
    const list: RecitationToken[] = [];
    (ayahs ?? []).forEach((a, ayahIndex) => {
      const words = a.text.trim().split(/\s+/).filter(Boolean);
      words.forEach((w, i) =>
        list.push({ idx: list.length, text: w, ayahIndex, isEndOfAyah: i === words.length - 1 })
      );
    });
    return list;
  }, [ayahs]);
  const tokensRef = useRef(tokens);
  tokensRef.current = tokens;

  const processSpokenWord = useCallback((spokenRaw: string) => {
    const normalized = normalizeArabicWord(spokenRaw);
    if (!normalized) return;
    const list = tokensRef.current;
    const idx = currentIdxRef.current;
    if (idx >= list.length) return;
    const now = Date.now();
    const waitMs = now - lastAdvanceAtRef.current;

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
      const hadStumble = mismatchStrikesRef.current >= 1 || (waitMs >= 1800 && waitMs < 3200);
      const hadStop = stopFlaggedForIdxRef.current === idx || waitMs >= 3200;
      setWordStatuses((prev) => {
        const next = { ...prev };
        for (let k = 0; k <= bestOffset; k++) {
          const t = idx + k;
          next[t] = t === idx ? (hadStop ? 'stop' : hadStumble ? 'stumble' : 'correct') : prev[t] ?? 'correct';
        }
        return next;
      });
      const nextIdx = idx + bestOffset + 1;
      currentIdxRef.current = nextIdx;
      setCurrentIdx(nextIdx);
      lastAdvanceAtRef.current = now;
      mismatchStrikesRef.current = 0;
      stopFlaggedForIdxRef.current = -1;
    } else {
      mismatchStrikesRef.current += 1;
    }
  }, []);

  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const startListening = useCallback(() => {
    setMicError(null);
    const w = window as unknown as Record<string, any>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError('متصفحك لا يدعم التعرف الصوتي المباشر.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 2;
    processedWordsCountRef.current = 0;
    lastAdvanceAtRef.current = Date.now();

    rec.onresult = (event: any) => {
      let fullText = '';
      for (let i = 0; i < event.results.length; i++) fullText += `${event.results[i][0]?.transcript ?? ''} `;
      const spoken = fullText.trim().split(/\s+/).filter(Boolean);
      if (spoken.length > processedWordsCountRef.current) {
        const fresh = spoken.slice(processedWordsCountRef.current);
        processedWordsCountRef.current = spoken.length;
        fresh.forEach((wd) => processSpokenWord(wd));
      }
    };
    rec.onerror = (ev: any) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicError('يرجى السماح بصلاحية الميكروفون.');
        stopListening();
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
      }
    };
    recognitionRef.current = rec;
    isListeningRef.current = true;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setMicError('تعذّر تشغيل الميكروفون الآن، حاول مرة أخرى.');
      stopListening();
    }
  }, [processSpokenWord, stopListening]);

  // التوقف الطويل (٣٫٢ ث) يُعلَّم أحمر، وانتهاء المقطع يوقف الاستماع
  useEffect(() => {
    if (!isListening) return;
    const id = window.setInterval(() => {
      const idx = currentIdxRef.current;
      if (idx >= tokensRef.current.length) {
        stopListening();
        return;
      }
      if (Date.now() - lastAdvanceAtRef.current >= 3200) stopFlaggedForIdxRef.current = idx;
    }, 300);
    return () => window.clearInterval(id);
  }, [isListening, stopListening]);

  useEffect(() => () => stopListening(), [stopListening]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const surah = resolveSurah(surahText);
    if (!surah) {
      setFormError('اكتب اسم سورة صحيح.');
      return;
    }
    const toNum = (t: string, fallback: number) => {
      const n = Number(t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
    };
    const from = Math.min(surah.ayahCount, toNum(fromAyah, 1));
    const to = Math.max(from, Math.min(surah.ayahCount, toNum(toAyah, surah.ayahCount)));
    setIsLoading(true);
    try {
      const fetched = await fetchSurahAyahRange(surah.number, from, to, []);
      setAyahs(fetched);
      setWordStatuses({});
      setCurrentIdx(0);
      currentIdxRef.current = 0;
      mismatchStrikesRef.current = 0;
      stopFlaggedForIdxRef.current = -1;
      startListening();
    } catch {
      setFormError('تعذّر تحميل الآيات، حاول مرة أخرى.');
    } finally {
      setIsLoading(false);
    }
  };

  const backToForm = () => {
    stopListening();
    setAyahs(null);
    setMicError(null);
  };

  const inputCls =
    'w-full h-11 px-3 rounded-xl text-sm text-center bg-[#FFFDF8] mono:bg-white dark:bg-[#1A1815] text-[#1C1917] dark:text-[#F5EFE2] focus:outline-none';

  if (!ayahs) {
    return (
      <div className="flex-1 min-h-0 w-full mushaf-paper flex items-center justify-center p-6">
        <form dir="rtl" onSubmit={handleStart} className="w-full max-w-xs flex flex-col gap-3">
          <input
            className={inputCls}
            placeholder="اسم السورة"
            value={surahText}
            onChange={(e) => setSurahText(e.target.value)}
            list="kaleem-surah-names"
            autoFocus
          />
          <datalist id="kaleem-surah-names">
            {SURAHS.map((s) => (
              <option key={s.number} value={s.name} />
            ))}
          </datalist>
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="من آية"
              inputMode="numeric"
              value={fromAyah}
              onChange={(e) => setFromAyah(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder="إلى آية"
              inputMode="numeric"
              value={toAyah}
              onChange={(e) => setToAyah(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="h-11 rounded-full bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2] text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {isLoading ? '…' : 'بدء'}
          </button>
          {formError && <p className="text-xs text-center text-[#B91C1C] dark:text-[#FCA5A5]">{formError}</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 w-full mushaf-paper flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-9 py-8">
        <div
          dir="rtl"
          className="max-w-3xl mx-auto font-quran text-[26px] sm:text-[31px] leading-[2.4] text-justify [text-align-last:center] select-none"
        >
          {tokens
            .filter((t) => t.idx < currentIdx)
            .map((t) => {
              const st = wordStatuses[t.idx] ?? 'correct';
              const color =
                st === 'stop'
                  ? 'text-[#DC2626] dark:text-[#F87171]'
                  : st === 'stumble'
                  ? 'text-[#EA580C] dark:text-[#FB923C]'
                  : 'text-[#14532D] mono:text-black dark:text-[#6EE7B7]';
              return (
                <React.Fragment key={t.idx}>
                  <span className={`inline mx-[3px] ${color}`}>{t.text}</span>
                  {t.isEndOfAyah && (
                    <span className="inline mx-2 text-[21px] text-[#8A6A3B] dark:text-[#C4A46D]">
                      ﴿{toArabicDigits(ayahs[t.ayahIndex].numberInSurah)}﴾
                    </span>
                  )}{' '}
                </React.Fragment>
              );
            })}
        </div>
      </div>
      <div className="shrink-0 flex flex-col items-center gap-1.5 pb-5">
        {micError && <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{micError}</p>}
        <button
          type="button"
          onClick={isListening ? stopListening : backToForm}
          className={`h-10 px-6 rounded-full text-sm font-semibold cursor-pointer ${
            isListening
              ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
              : 'bg-[#14532D] hover:bg-[#104424] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
          }`}
        >
          {isListening ? 'إيقاف' : 'تسميع جديد'}
        </button>
      </div>
    </div>
  );
};
