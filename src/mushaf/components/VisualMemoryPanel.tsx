/**
 * الذاكرة البصرية: لكل آية لونها، والكلمات تختفي على مراحل ويبقى مكانها بلون آيتها.
 * النقر على كلمة مخفية يظهرها، والنقر عليها مرة ثانية يخفيها.
 * في «الآيات بألوانها»: النص كله أسود ويصعد من الأسفل إلى الأعلى، والآية التي عليها التركيز تنفصل وحدها
 * بلونها فوق منتصف الشاشة بقليل، ثم ترجع سوداء مع ما حولها.
 * «بصوتي»: لا تنتقل الآية إلا بعد سماعها كاملة ثلاث مرات (مطابقة الكلمات بالتعرف الصوتي، لا المخارج).
 * وبدون الميكروفون لا انتقال تلقائي: سهمان على الجنب، أو النقر على الآية.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Mic, RotateCcw } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { countRecitations } from '../utils/recite';
import { loadPassage, PASSAGE_KEY, PassagePicker } from './VoiceMemoryPanel';

/** الهايلايت: ألوان RGB و CMY الصريحة */
const MARKS = ['#FF0000', '#00FF00', '#0000FF', '#00FFFF', '#FF00FF', '#FFFF00'];
/** تلوين الخط: مثلها، لكن السماوي أغمق والبرتقالي بدل الأصفر ليظهرا على الورق */
const INKS = ['#FF0000', '#00FF00', '#0000FF', '#008B8B', '#FF00FF', '#FF8000'];
/** الخط فوق الهايلايت أسود، وأبيض على الأزرق */
const onMark = (mark: string) => (mark === '#0000FF' ? '#FFFFFF' : '#000000');
type Level = 'all' | 'half' | 'colors';
const LEVELS: Array<[Level, string]> = [['all', 'الآيات بألوانها'], ['half', 'نصف الكلمات'], ['colors', 'الألوان فقط']];

/** مرات القراءة لكل آية */
const REPEATS = 3;
const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const SIZE_KEY = 'aan-visual-font-size';
/** طريقة إبراز الآية: لون الخط، أو هايلايت فاقع خلفه */
type Paint = 'text' | 'highlight';
const PAINTS: Array<[Paint, string]> = [['text', 'تلوين الخط'], ['highlight', 'هايلايت']];
const PAINT_KEY = 'aan-visual-paint';
const loadPaint = (): Paint => {
  try {
    if (localStorage.getItem(PAINT_KEY) === 'highlight') return 'highlight';
  } catch { /* private window */ }
  return 'text';
};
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

  /** الآية التي عليها التركيز (‎-1 البسملة)، وبعد آخر آية لا تركيز */
  const [focus, setFocus] = useState(0);
  const [run, setRun] = useState(0);
  const [count, setCount] = useState(1);
  const [paint, setPaint] = useState<Paint>(loadPaint);
  const [size, setSize] = useState(loadSize);
  /** ما يُكتب في خانة الحجم قبل اعتماده */
  const [draft, setDraft] = useState(() => String(size));
  const applySize = (n: number) => {
    setSize(n);
    try { localStorage.setItem(SIZE_KEY, String(n)); } catch { /* private window */ }
  };
  /** الانتقال بقراءة المستخدم */
  const [voice, setVoice] = useState(false);
  const [micError, setMicError] = useState('');
  /** نسبة ما سُمع من القراءة الجارية، لتنزل معها الآية الطويلة */
  const [progress, setProgress] = useState(0);
  const skipRef = useRef<() => void>(() => {});
  const boxRef = useRef<HTMLDivElement>(null);
  const sequencing = level === 'all' && status === 'ready';
  /** البسملة أولًا (الفاتحة تبدأ بها نصًّا، والتوبة بلا بسملة) */
  const opening = passage.surah !== 9 && !(passage.surah === 1 && passage.from === 1);

  // بلا ميكروفون: لا انتقال تلقائي، التنقل بالسهمين أو بالنقر على الآية
  useEffect(() => {
    if (!sequencing || voice) return;
    setFocus(opening ? -1 : 0);
    setCount(1);
  }, [sequencing, ayahs, run, voice]);
  const first = opening ? -1 : 0;
  const move = (by: 1 | -1) => {
    // الآية الأطول من الشاشة تنزل على دفعات قبل الانتقال لما بعدها
    const el = boxRef.current?.querySelector<HTMLElement>('[data-focus]');
    const long = !!el && !!boxRef.current && el.offsetHeight > boxRef.current.clientHeight * 0.7;
    if (long && count + by >= 1 && count + by <= REPEATS) { setCount(count + by); return; }
    setCount(1);
    setFocus((f) => Math.min(ayahs.length - 1, Math.max(first, f + by)));
  };

  // بصوتي: يسمع التلاوة، وبعد ثلاث قراءات كاملة ينتقل للآية التالية
  useEffect(() => {
    if (!sequencing || !voice) return;
    const w = window as unknown as Record<string, any>;
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech) {
      setMicError('هذا المتصفح لا يدعم التعرف الصوتي.');
      setVoice(false);
      return;
    }
    let step = opening ? -1 : 0;
    let done = false;
    /** الكلمات النهائية عبر كل الجلسات، وما استُهلك منها للآيات السابقة */
    const heard: string[] = [];
    let offset = 0;
    let latest: string[] = [];
    setFocus(step);
    setCount(0);
    setProgress(0);
    const rec = new Speech();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    const stop = () => {
      done = true;
      try { rec.stop(); } catch { /* already stopped */ }
    };
    const advance = (from: number) => {
      offset = from;
      step += 1;
      setFocus(step);
      setCount(0);
      setProgress(0);
      if (step >= ayahs.length) stop();
    };
    skipRef.current = () => { if (!done) advance(latest.length); };
    rec.onresult = (event: any) => {
      if (done) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0]?.transcript ?? '';
        if (event.results[i].isFinal) heard.push(...text.split(/\s+/).filter(Boolean));
        else interim += ` ${text}`;
      }
      latest = [...heard, ...interim.split(/\s+/).filter(Boolean)];
      const target = step < 0 ? BASMALAH : ayahs[step]?.text;
      if (!target) return;
      const r = countRecitations(latest.slice(offset), target, REPEATS);
      if (r.passes >= REPEATS) {
        advance(offset + r.used);
        return;
      }
      setCount(r.passes);
      setProgress((r.passes + r.at / target.split(/\s+/).length) / REPEATS);
    };
    rec.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setMicError(e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'يلزم السماح بالميكروفون.' : 'انقطع التعرف الصوتي، يلزم التحقق من الاتصال.');
      done = true;
      setVoice(false);
    };
    // المتصفح ينهي الجلسة بعد السكوت؛ نكمل الاستماع
    rec.onend = () => {
      if (done) return;
      try { rec.start(); } catch { setVoice(false); }
    };
    try { rec.start(); } catch { setMicError('تعذّر تشغيل الميكروفون.'); setVoice(false); }
    return stop;
  }, [sequencing, ayahs, run, voice]);

  // يصعد النص حتى تقف الآية الحالية فوق منتصف الشاشة بقليل
  useEffect(() => {
    const box = boxRef.current;
    const el = box?.querySelector<HTMLElement>('[data-focus]');
    if (!box) return;
    box.style.maskImage = '';
    box.style.webkitMaskImage = '';
    if (!sequencing) { if (level !== 'all') box.scrollTop = 0; return; }
    if (!el) return;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const max = box.scrollHeight - box.clientHeight;
    // الآية الأطول من الشاشة تُعرض من أولها وتنزل على مرات قراءتها
    const long = a.height > b.height * 0.7;
    const offset = long
      ? a.top - b.top - b.height * 0.1 + Math.max(0, a.height - b.height * 0.8) * (voice ? progress : (count - 1) / (REPEATS - 1))
      : a.top + a.height / 2 - b.top - b.height * 0.4;
    const target = Math.min(max, Math.max(0, box.scrollTop + offset));
    box.scrollTo({ top: target, behavior: 'smooth' });

    // يظهر مع الآية ثلاثة أسطر فوقها وثلاثة تحتها، أسطرًا كاملة فقط: لا يُقص حرف من القرآن
    const inView = (r: DOMRect) => r.top - b.top + box.scrollTop - target;
    const rows: Array<{ top: number; bottom: number }> = [];
    (Array.from(box.querySelectorAll('span.inline-block, p')) as HTMLElement[]).forEach((w) => {
      const r = w.getBoundingClientRect();
      const top = inView(r);
      const bottom = top + r.height;
      const row = rows.find((x) => Math.abs(x.top + x.bottom - top - bottom) < size);
      if (row) {
        row.top = Math.min(row.top, top);
        row.bottom = Math.max(row.bottom, bottom);
      } else rows.push({ top, bottom });
    });
    const start = inView(a);
    const end = start + a.height;
    const whole = rows.filter((x) => x.top >= 0 && x.bottom <= b.height).sort((x, y) => x.top - y.top);
    const middle = (x: { top: number; bottom: number }) => (x.top + x.bottom) / 2;
    const shownRows = [
      ...whole.filter((x) => middle(x) < start).slice(-3),
      ...whole.filter((x) => middle(x) >= start && middle(x) <= end),
      ...whole.filter((x) => middle(x) > end).slice(0, 3),
    ];
    if (!shownRows.length) return;
    const from = `${shownRows[0].top}px`;
    const to = `${shownRows[shownRows.length - 1].bottom}px`;
    const mask = `linear-gradient(to bottom, transparent ${from}, #000 ${from}, #000 ${to}, transparent ${to})`;
    box.style.maskImage = mask;
    box.style.webkitMaskImage = mask;
  }, [sequencing, focus, size, run, paint, count, voice, progress]);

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
      <div className="shrink-0 rounded-md bg-white dark:bg-[#171512] py-2 px-2 flex flex-col items-center gap-2">
        <h1 className="text-base font-bold">الذاكرة البصرية</h1>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <div className="flex gap-1.5">
            {PAINTS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={paint === id}
                onClick={() => { setPaint(id); try { localStorage.setItem(PAINT_KEY, id); } catch { /* private window */ } }}
                className={`h-8 px-4 rounded-md text-[13px] font-semibold cursor-pointer ${paint === id ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" aria-pressed={voice} onClick={() => { setMicError(''); setVoice((v) => !v); }}
            className={`h-8 px-4 rounded-md text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${voice ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
            <Mic className="w-4 h-4" />
            بصوتي
          </button>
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
        {micError && <p role="alert" className="text-[12px] text-[#B91C1C]">{micError}</p>}
      </div>

      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper overflow-hidden px-10 sm:px-14 py-4 flex flex-col">
        {/* العداد: على جنب الآية التي عليها التركيز */}
        {sequencing && !voice && (
          <div className="absolute z-10 left-1 sm:left-3 top-[40%] -translate-y-1/2 flex flex-col gap-2">
            {([[-1, 'الآية السابقة', ChevronUp], [1, 'الآية التالية', ChevronDown]] as const).map(([by, label, Icon]) => (
              <button key={by} type="button" aria-label={label} title={label} onClick={() => move(by)}
                className="w-9 h-9 rounded-full bg-[#F1F1F1] dark:bg-[#23201B] flex items-center justify-center cursor-pointer"><Icon className="w-5 h-5" /></button>
            ))}
          </div>
        )}
        {sequencing && voice && focus < ayahs.length && (
          <div aria-label={`المرة ${toArabicDigits(count)} من ${toArabicDigits(REPEATS)}`}
            className="absolute left-3 top-[40%] -translate-y-1/2 flex flex-col items-center leading-none tabular-nums">
            <span className="text-2xl font-bold">{toArabicDigits(count)}</span>
            <span className="text-[11px] text-[#8C8C8C] mt-1">من {toArabicDigits(REPEATS)}</span>
            <button type="button" onClick={() => skipRef.current()} className="mt-3 text-[11px] text-[#2F6F6A] cursor-pointer">تخطي</button>
          </div>
        )}
        <div ref={boxRef} className={`flex-1 min-h-0 overflow-y-auto ${level === 'all' ? '' : 'flex'}`}>
          {sequencing && <div className="h-[40%]" />}
          <div className={`max-w-3xl w-full ${level === 'all' ? 'mx-auto' : 'm-auto'}`}>
            {status === 'loading' && <Loader2 className="w-6 h-6 animate-spin mx-auto" />}
            {status === 'error' && <p className="text-center text-sm text-[#B91C1C]">تعذّر تحميل الآيات، يلزم التحقق من الاتصال.</p>}
            {status === 'ready' && (
              <div className="font-quran leading-[2.4] text-center select-none" style={{ fontSize: size }}>
                {opening && (
                  <p data-focus={sequencing && focus === -1 ? '' : undefined} className={`text-black dark:text-[#F5F1E8] ${sequencing && focus === -1 ? 'my-4' : ''}`}>
                    {BASMALAH}
                  </p>
                )}
                {ayahs.map((a, i) => {
                  const marking = paint === 'highlight';
                  const color = (marking ? MARKS : INKS)[i % MARKS.length];
                  const focused = sequencing && focus === i;
                  const words = wordsOf(a).map((word, k) => {
                    const id = `${a.number}-${k}`;
                    const covered = level === 'colors' || (level === 'half' && k % 2 === 1);
                    const hidden = covered && !shown[id];
                    return (
                      <React.Fragment key={id}>
                        <span
                          role={covered ? 'button' : undefined}
                          aria-label={hidden ? 'كلمة مخفية، النقر يظهرها' : undefined}
                          onClick={covered ? () => setShown((s) => ({ ...s, [id]: !s[id] })) : undefined}
                          className={`inline-block leading-[1.7] rounded-md px-0.5 ${covered ? 'cursor-pointer transition-colors' : ''}`}
                          style={hidden ? { color: 'transparent', backgroundColor: marking ? color : `${color}40` }
                            : level === 'all' ? undefined : marking ? { color: onMark(color), backgroundColor: color } : { color }}
                        >
                          {word}
                        </span>{' '}
                      </React.Fragment>
                    );
                  });
                  // في «الآيات بألوانها»: أسود، ولا يتلون ولا ينفصل إلا وقت التركيز عليه
                  const marked = focused && marking;
                  const ink = level === 'all' && focused && !marking ? { color } : undefined;
                  const mark: React.CSSProperties | undefined = marked
                    ? { backgroundColor: color, color: onMark(color), boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }
                    : undefined;
                  return (
                    <span key={a.number} data-focus={focused ? '' : undefined}
                      onClick={sequencing && !voice && !focused ? () => { setCount(1); setFocus(i); } : undefined}
                      className={`${focused ? 'block my-4' : ''} ${level === 'all' && !focused ? 'text-black dark:text-[#F5F1E8]' : ''}`}
                      style={ink ? { ...ink, fontSize: '2em' } : undefined}>
                      <span className={marked ? 'px-2 py-1 rounded-sm' : undefined} style={mark}>
                        {words}
                        <span className="inline-block leading-[1.7] px-0.5 rounded-md" style={level === 'all' ? undefined : marking ? { color: onMark(color), backgroundColor: color } : { color }}>﴿{toArabicDigits(a.numberInSurah)}﴾</span>
                      </span>{' '}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          {sequencing && <div className="h-[60%]" />}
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
