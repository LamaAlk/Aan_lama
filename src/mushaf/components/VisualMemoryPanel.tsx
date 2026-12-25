/**
 * الذاكرة البصرية: لكل آية لونها، والكلمات تختفي على مراحل ويبقى مكانها بلون آيتها.
 * النقر على كلمة مخفية يظهرها، والنقر عليها مرة ثانية يخفيها.
 * في «الآيات بألوانها»: كل آية تتسلسل وحدها في سطر فوق منتصف الشاشة بقليل، ثم تنزل بالأسود مع ما سبقها.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { loadPassage, PASSAGE_KEY, PassagePicker } from './VoiceMemoryPanel';

/** ألوان RGB و CMY الصريحة */
const COLORS = ['#FF0000', '#00FF00', '#0000FF', '#00FFFF', '#FF00FF', '#FFFF00'];
type Level = 'all' | 'half' | 'colors';
const LEVELS: Array<[Level, string]> = [['all', 'الآيات بألوانها'], ['half', 'نصف الكلمات'], ['colors', 'الألوان فقط']];

/** لكل آية ثانيتان: تسلسل كلماتها، ثم وقفة، ثم نزولها */
const WRITE_MS = 1100;
const HOLD_MS = 300;
const DROP_MS = 600;
const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const SIZE_KEY = 'aan-visual-font-size';
const MIN_SIZE = 16;
const MAX_SIZE = 72;
const clampSize = (n: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(n)));
const loadSize = () => {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    if (n) return clampSize(n);
  } catch { /* private window */ }
  return window.innerWidth < 640 ? 26 : 31;
};
const wordsOf = (a: AyahItem) => a.text.trim().split(/\s+/);

export function VisualMemoryPanel() {
  const [passage, setPassage] = useState(loadPassage);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [level, setLevel] = useState<Level>('all');
  /** الكلمات التي أُظهرت بالنقر */
  const [shown, setShown] = useState<Record<string, boolean>>({});

  /** تسلسل الآيات: ما نزل منها، والآية المنفردة وعدد كلماتها الظاهرة */
  const [landed, setLanded] = useState(0);
  const [current, setCurrent] = useState<{ i: number; n: number } | null>(null);
  const [run, setRun] = useState(0);
  const [size, setSize] = useState(loadSize);
  /** ما يُكتب في خانة الحجم قبل اعتماده */
  const [draft, setDraft] = useState(() => String(size));
  const applySize = (n: number) => {
    setSize(n);
    try { localStorage.setItem(SIZE_KEY, String(n)); } catch { /* private window */ }
  };
  const stageRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sequencing = level === 'all' && status === 'ready';
  const playing = sequencing && landed < ayahs.length;
  /** البسملة أولًا بالأسود (الفاتحة تبدأ بها نصًّا، والتوبة بلا بسملة)، وموضعها في التسلسل ‎-1 */
  const opening = passage.surah !== 9 && !(passage.surah === 1 && passage.from === 1);
  const stageWords = (i: number) => (i < 0 ? BASMALAH.split(' ') : [...wordsOf(ayahs[i]), `﴿${toArabicDigits(ayahs[i].numberInSurah)}﴾`]);

  useEffect(() => {
    setLanded(opening ? -1 : 0);
    setCurrent(null);
    if (!sequencing) return;
    let gone = false;
    let timer = 0;
    let drops: Animation[] = [];
    const wait = (ms: number) => new Promise<void>((done) => { timer = window.setTimeout(done, ms); });
    (async () => {
      for (let i = opening ? -1 : 0; i < ayahs.length; i++) {
        const count = stageWords(i).length;
        for (let n = 1; n <= count; n++) {
          setCurrent({ i, n });
          await wait(WRITE_MS / count);
          if (gone) return;
        }
        await wait(HOLD_MS);
        if (gone) return;
        const stage = stageRef.current;
        const list = listRef.current;
        const box = list?.parentElement;
        if (!stage || !list || !box) return;
        const from = Array.from(stage.querySelectorAll('[data-w]')) as HTMLElement[];
        const to = Array.from(list.querySelectorAll(`[data-a="${i}"]`)) as HTMLElement[];
        const first = to[0]?.getBoundingClientRect();
        const last = to[to.length - 1]?.getBoundingClientRect();
        const view = box.getBoundingClientRect();
        // في المقاطع الطويلة: يُمرَّر موضع الآية إلى الظاهر قبل نزولها
        if (first && last && last.bottom > view.bottom) box.scrollTop += Math.min(last.bottom - view.bottom + 8, first.top - view.top);
        drops = from.map((el, k) => {
          const a = el.getBoundingClientRect();
          const b = to[k].getBoundingClientRect();
          const x = b.left + b.width / 2 - (a.left + a.width / 2);
          const y = b.top + b.height / 2 - (a.top + a.height / 2);
          return el.animate(
            [
              { transform: 'none', color: getComputedStyle(el).color },
              { transform: `translate(${x}px, ${y}px) scale(${b.height / a.height})`, color: getComputedStyle(to[k]).color },
            ],
            { duration: DROP_MS, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' },
          );
        });
        await Promise.all(drops.map((d) => d.finished)).catch(() => {});
        if (gone) return;
        setLanded(i + 1);
        setCurrent(null);
      }
    })();
    return () => {
      gone = true;
      window.clearTimeout(timer);
      drops.forEach((d) => d.cancel());
    };
  }, [sequencing, ayahs, run]);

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
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <PassagePicker passage={passage} onChange={setPassage} />
          <label className="flex items-center gap-1.5 text-[11px] text-[#8C8C8C]">
            حجم الخط
            <input type="number" inputMode="numeric" min={MIN_SIZE} max={MAX_SIZE} value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                const n = Number(e.target.value);
                if (n >= MIN_SIZE && n <= MAX_SIZE) applySize(Math.round(n));
              }}
              onBlur={() => { const n = clampSize(Number(draft) || size); applySize(n); setDraft(String(n)); }}
              className="w-16 h-8 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] text-center text-[13px] text-[#111] dark:text-[#F5F1E8] outline-none" />
          </label>
        </div>
      </div>

      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper overflow-hidden px-4 sm:px-9 py-4 flex flex-col">
        {/* سطر الآية المنفردة: فوق منتصف الشاشة بقليل */}
        {sequencing && (
          <div ref={stageRef} className={`relative z-10 shrink-0 flex items-end justify-center transition-[height] duration-700 ${playing ? 'h-[46%]' : 'h-0'}`}>
            {current && (current.i < 0 || ayahs[current.i]) && (
              <div key={`${run}-${current.i}`} className="max-w-3xl w-full font-quran leading-[1.9] text-center select-none" style={{ fontSize: stageWords(current.i).length > 30 ? size * 0.75 : size }}>
                {stageWords(current.i).map((word, k) => (
                  <React.Fragment key={k}>
                    <span data-w className={`inline-block px-0.5 transition-opacity duration-300 ${current.i < 0 ? 'text-black dark:text-[#F5F1E8]' : ''} ${k < current.n ? 'opacity-100' : 'opacity-0'}`} style={current.i < 0 ? undefined : { color: COLORS[current.i % COLORS.length] }}>
                      {word}
                    </span>{' '}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto flex">
          <div ref={listRef} className="max-w-3xl w-full m-auto">
            {status === 'loading' && <Loader2 className="w-6 h-6 animate-spin mx-auto" />}
            {status === 'error' && <p className="text-center text-sm text-[#B91C1C]">تعذّر تحميل الآيات، يلزم التحقق من الاتصال.</p>}
            {status === 'ready' && (
              <div className="font-quran leading-[2.4] text-center select-none" style={{ fontSize: size }}>
                {opening && (
                  <p className={`text-black dark:text-[#F5F1E8] ${level === 'all' && landed < 0 ? 'invisible' : ''}`}>
                    {BASMALAH.split(' ').map((word, k) => (
                      <React.Fragment key={k}><span data-a={-1} className="inline-block leading-[1.7] px-0.5">{word}</span>{' '}</React.Fragment>
                    ))}
                  </p>
                )}
                {ayahs.map((a, i) => {
                  const color = COLORS[i % COLORS.length];
                  // في التسلسل: الآية لا تظهر هنا إلا بعد نزولها، وتكون بالأسود
                  const ink = level === 'all' ? `text-black dark:text-[#F5F1E8] ${i < landed ? '' : 'invisible'}` : '';
                  return (
                    <React.Fragment key={a.number}>
                      {wordsOf(a).map((word, k) => {
                        const id = `${a.number}-${k}`;
                        const covered = level === 'colors' || (level === 'half' && k % 2 === 1);
                        const hidden = covered && !shown[id];
                        return (
                          <React.Fragment key={id}>
                            <span
                              data-a={i}
                              role={covered ? 'button' : undefined}
                              aria-label={hidden ? 'كلمة مخفية، النقر يظهرها' : undefined}
                              onClick={covered ? () => setShown((s) => ({ ...s, [id]: !s[id] })) : undefined}
                              className={`inline-block leading-[1.7] rounded-md px-0.5 ${ink} ${covered ? 'cursor-pointer transition-colors' : ''}`}
                              style={hidden ? { color: 'transparent', backgroundColor: `${color}40` } : level === 'all' ? undefined : { color }}
                            >
                              {word}
                            </span>{' '}
                          </React.Fragment>
                        );
                      })}
                      <span data-a={i} className={`inline-block leading-[1.7] px-0.5 ${ink}`} style={level === 'all' ? undefined : { color }}>﴿{toArabicDigits(a.numberInSurah)}﴾</span>{' '}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      <div className="shrink-0 rounded-md bg-white dark:bg-[#171512] h-14 p-2 flex gap-2">
        {LEVELS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={level === id} onClick={() => { setLevel(id); setShown({}); }}
            className={`flex-1 min-w-0 h-full rounded-md text-[13px] font-semibold cursor-pointer ${level === id ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
            {label}
          </button>
        ))}
        <button type="button" aria-label={level === 'all' ? 'إعادة التسلسل' : 'إخفاء الكلمات الظاهرة'} title={level === 'all' ? 'إعادة التسلسل' : 'إخفاء الكلمات الظاهرة'}
          disabled={level !== 'all' && !Object.values(shown).some(Boolean)} onClick={() => (level === 'all' ? setRun((r) => r + 1) : setShown({}))}
          className="w-10 h-full shrink-0 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] inline-flex items-center justify-center cursor-pointer disabled:opacity-40">
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
