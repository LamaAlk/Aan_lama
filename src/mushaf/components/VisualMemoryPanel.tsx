/**
 * الذاكرة البصرية: لكل آية لونها، والكلمات تختفي على مراحل ويبقى مكانها بلون آيتها.
 * النقر على كلمة مخفية يظهرها، والنقر عليها مرة ثانية يخفيها.
 */
import React, { useEffect, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { loadPassage, PASSAGE_KEY, PassagePicker } from './VoiceMemoryPanel';

const COLORS = ['#B42318', '#1D4ED8', '#15803D', '#9333EA', '#C2410C', '#0E7490', '#A21CAF', '#4D7C0F'];
type Level = 'all' | 'half' | 'colors';
const LEVELS: Array<[Level, string]> = [['all', 'الآيات بألوانها'], ['half', 'نصف الكلمات'], ['colors', 'الألوان فقط']];

export function VisualMemoryPanel() {
  const [passage, setPassage] = useState(loadPassage);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [level, setLevel] = useState<Level>('all');
  /** الكلمات التي أُظهرت بالنقر */
  const [shown, setShown] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let gone = false;
    setStatus('loading');
    setShown({});
    try { localStorage.setItem(PASSAGE_KEY, JSON.stringify(passage)); } catch { /* private window */ }
    fetchSurahAyahRange(passage.surah, passage.from, passage.to, [])
      .then((list) => {
        if (gone) return;
        setAyahs(list);
        setStatus(list.length ? 'ready' : 'error');
      })
      .catch(() => { if (!gone) setStatus('error'); });
    return () => { gone = true; };
  }, [passage]);

  return (
    <div dir="rtl" className="flex-1 min-h-0 w-full flex flex-col gap-2 p-2 overflow-hidden bg-[#F1F1F1] dark:bg-[#11100D]">
      <div className="shrink-0 rounded-md bg-white dark:bg-[#171512] py-2 px-2 flex justify-center">
        <PassagePicker passage={passage} onChange={setPassage} />
      </div>

      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper overflow-y-auto px-4 sm:px-9 py-4 flex">
        <div className="max-w-3xl w-full m-auto">
          {status === 'loading' && <Loader2 className="w-6 h-6 animate-spin mx-auto" />}
          {status === 'error' && <p className="text-center text-sm text-[#B91C1C]">تعذّر تحميل الآيات، يلزم التحقق من الاتصال.</p>}
          {status === 'ready' && (
            <div className="font-quran text-[26px] sm:text-[31px] leading-[2.4] text-center select-none">
              {ayahs.map((a, i) => {
                const color = COLORS[i % COLORS.length];
                return (
                  <React.Fragment key={a.number}>
                    {a.text.trim().split(/\s+/).map((word, k) => {
                      const id = `${a.number}-${k}`;
                      const covered = level === 'colors' || (level === 'half' && k % 2 === 1);
                      const hidden = covered && !shown[id];
                      return (
                        <React.Fragment key={id}>
                          <span
                            role={covered ? 'button' : undefined}
                            aria-label={hidden ? 'كلمة مخفية، النقر يظهرها' : undefined}
                            onClick={covered ? () => setShown((s) => ({ ...s, [id]: !s[id] })) : undefined}
                            className={`inline-block leading-[1.7] rounded-md px-0.5 transition-colors ${covered ? 'cursor-pointer' : ''}`}
                            style={hidden ? { color: 'transparent', backgroundColor: `${color}40` } : { color }}
                          >
                            {word}
                          </span>{' '}
                        </React.Fragment>
                      );
                    })}
                    <span style={{ color }}>﴿{toArabicDigits(a.numberInSurah)}﴾</span>{' '}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <div className="shrink-0 rounded-md bg-white dark:bg-[#171512] h-14 p-2 flex gap-2">
        {LEVELS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={level === id} onClick={() => { setLevel(id); setShown({}); }}
            className={`flex-1 min-w-0 h-full rounded-md text-[13px] font-semibold cursor-pointer ${level === id ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
            {label}
          </button>
        ))}
        <button type="button" aria-label="إخفاء الكلمات الظاهرة" title="إخفاء الكلمات الظاهرة" disabled={!Object.values(shown).some(Boolean)} onClick={() => setShown({})}
          className="w-10 h-full shrink-0 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] inline-flex items-center justify-center cursor-pointer disabled:opacity-40">
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
