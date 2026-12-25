/**
 * الذاكرة البصرية: لكل آية لونها، والكلمات تختفي على مراحل ويبقى مكانها بلون آيتها.
 * النقر على كلمة مخفية يظهرها، والنقر عليها مرة ثانية يخفيها.
 * في «الآيات بألوانها»: النص كله أسود ويصعد من الأسفل إلى الأعلى، والآية التي عليها التركيز تنفصل وحدها
 * بلونها فوق منتصف الشاشة بقليل، ثم ترجع سوداء مع ما حولها.
 * الانتقال إلى الآية التالية: بالصوت (سماعها كاملة ثلاث مرات)، أو بتمرير الإصبع عليها، أو بالنقر، أو بالاستماع
 * (يقرأ القارئ الآية الملونة ثم يقف حتى تتلون التي تليها).
 * الحفظ والاختبار النصفي والكامل: أزرارها تحت العين في الشريط الأيسر (MushafFrame).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Hand, Headphones, Loader2, Mic, MousePointerClick, Pause, RotateCcw } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { countRecitations } from '../utils/recite';
import { loadPassage, PASSAGE_KEY, PassagePicker, VOICES } from './VoiceMemoryPanel';

/** الهايلايت: ألوان RGB و CMY الصريحة */
const MARKS = ['#FF0000', '#00FF00', '#0000FF', '#00FFFF', '#FF00FF', '#FFFF00'];
/** تلوين الخط: مثلها، لكن السماوي أغمق والبرتقالي بدل الأصفر ليظهرا على الورق */
const INKS = ['#FF0000', '#00FF00', '#0000FF', '#008B8B', '#FF00FF', '#FF8000'];
/** الخط فوق الهايلايت أسود، وأبيض على الأزرق */
const onMark = (mark: string) => (mark === '#0000FF' ? '#FFFFFF' : '#000000');
export type VisualLevel = 'all' | 'half' | 'colors';
/** ما ينقل إلى الآية التالية */
type Advance = 'voice' | 'swipe' | 'tap' | 'listen';
const ADVANCES: Array<[Advance, string, typeof Mic]> = [
  ['voice', 'بالصوت', Mic], ['swipe', 'بتمرير الإصبع', Hand], ['tap', 'بالنقر', MousePointerClick], ['listen', 'بالاستماع', Headphones],
];
export const ADVANCE_KEY = 'aan-visual-advance';
const RECITER_KEY = 'aan-visual-reciter';
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };

/** مرات القراءة لكل آية */
const REPEATS = 3;
const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const SIZE_KEY = 'aan-visual-font-size';
/** طريقة إبراز الآية: لون الخط، أو هايلايت فاقع خلفه */
type Paint = 'text' | 'highlight';
const PAINTS: Array<[Paint, string]> = [['text', 'تلوين الخط'], ['highlight', 'هايلايت']];
/** مثال على كل طريقة: حرف أزرق، وحرف أسود خلفيته صفراء */
const SAMPLE: Record<Paint, React.CSSProperties> = {
  text: { color: '#0000FF', backgroundColor: '#FFFFFF' },
  highlight: { color: '#000000', backgroundColor: '#FFFF00' },
};
const PAINT_KEY = 'aan-visual-paint';
const loadPaint = (): Paint => {
  try {
    if (localStorage.getItem(PAINT_KEY) === 'highlight') return 'highlight';
  } catch { /* private window */ }
  return 'text';
};
const MIN_SIZE = 16;
const MAX_SIZE = 72;
/** حجم الآية الملونة */
const FOCUS_SIZE_KEY = 'aan-visual-focus-size';
const MAX_FOCUS = 120;
const clampSize = (n: number, max = MAX_SIZE) => Math.min(max, Math.max(MIN_SIZE, Math.round(n)));
const loadSize = () => {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    if (n) return clampSize(n);
  } catch { /* private window */ }
  return window.innerWidth < 640 ? 26 : 31;
};
const wordsOf = (a: AyahItem) => a.text.trim().split(/\s+/);

const SizeField: React.FC<{ label: string; value: number; max: number; onChange: (n: number) => void }> = ({ label, value, max, onChange }) => {
  /** ما يُكتب في الخانة قبل اعتماده */
  const [draft, setDraft] = useState(String(value));
  return (
    <label className="flex items-center gap-1.5 text-[11px] text-[#767B78] whitespace-nowrap">
      {label}
      <input type="number" inputMode="numeric" min={MIN_SIZE} max={max} value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (n >= MIN_SIZE && n <= max) onChange(Math.round(n));
        }}
        onBlur={() => { const n = clampSize(Number(draft) || value, max); onChange(n); setDraft(String(n)); }}
        className="w-14 h-8 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] text-center text-[13px] text-[#111] dark:text-[#F5F1E8] outline-none" />
    </label>
  );
};

export const VisualMemoryPanel: React.FC<{ level: VisualLevel }> = ({ level }) => {
  const [passage, setPassage] = useState(loadPassage);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  /** الكلمات التي أُظهرت بالنقر */
  const [shown, setShown] = useState<Record<string, boolean>>({});

  /** الآية التي عليها التركيز (‎-1 البسملة)، وبعد آخر آية لا تركيز */
  const [focus, setFocus] = useState(0);
  const [run, setRun] = useState(0);
  const [count, setCount] = useState(1);
  const [paint, setPaint] = useState<Paint>(loadPaint);
  const [size, setSize] = useState(loadSize);
  const [focusSize, setFocusSize] = useState(() => clampSize(Number(read(FOCUS_SIZE_KEY)) || loadSize() * 2, MAX_FOCUS));
  const [reciter, setReciter] = useState(() => VOICES.find((v) => v[0] === read(RECITER_KEY)) ?? VOICES[0]);
  const [advanceBy, setAdvanceBy] = useState<Advance>(() => ADVANCES.find((a) => a[0] === read(ADVANCE_KEY))?.[0] ?? 'voice');
  const voice = advanceBy === 'voice', byFinger = advanceBy === 'swipe' || advanceBy === 'tap';
  const setVoice = (on: boolean) => { if (!on) setAdvanceBy('swipe'); };
  const [paused, setPaused] = useState(false);
  const [micError, setMicError] = useState('');
  /** نسبة ما قُرئ من الآية بالصوت أو بالإصبع، لتنزل معها الآية الطويلة */
  const [progress, setProgress] = useState(0);
  const skipRef = useRef<() => void>(() => {});
  const boxRef = useRef<HTMLDivElement>(null);
  const sequencing = level === 'all' && status === 'ready';
  /** البسملة أولًا (الفاتحة تبدأ بها نصًّا، والتوبة بلا بسملة) */
  const opening = passage.surah !== 9 && !(passage.surah === 1 && passage.from === 1);

  // القراءة الخافتة: الكلمات التي مرّ عليها الإصبع، وبعد آخر كلمة تأتي الآية التالية
  const [reach, setReach] = useState(-1);
  const sweep = useRef<{ x: number; y: number; moved: boolean; reach: number } | null>(null);
  const sweptAt = useRef(0);
  const focusOn = (i: number) => { setReach(-1); setProgress(0); setFocus(i); };
  useEffect(() => {
    if (!sequencing || voice) return;
    focusOn(opening ? -1 : 0);
  }, [sequencing, ayahs, run, advanceBy]);
  const nextAyah = () => {
    sweep.current = null;
    sweptAt.current = Date.now();
    if (focus < ayahs.length - 1) focusOn(focus + 1);
  };
  const tapAyah = () => {
    // الآية الأطول من الشاشة تنزل أولًا إلى بقيتها
    const box = boxRef.current, el = box?.querySelector<HTMLElement>('[data-focus]');
    sweptAt.current = Date.now();
    if (box && el && el.offsetHeight > box.clientHeight * 0.7 && progress < 1) setProgress((v) => Math.min(1, v + 0.5));
    else nextAyah();
  };
  const finger = {
    onPointerDown: (e: React.PointerEvent) => { sweep.current = { x: e.clientX, y: e.clientY, moved: false, reach }; },
    onPointerMove: (e: React.PointerEvent) => {
      const s = sweep.current;
      if (!s) return;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) s.moved = true;
      if (!s.moved || advanceBy !== 'swipe') return;
      const word = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-focus] [data-word]');
      const at = word ? Number(word.dataset.word) : -1;
      // بالترتيب، مع السماح بسرعة الإصبع
      if (at <= s.reach || at > s.reach + 4) return;
      s.reach = at;
      const total = focus < 0 ? BASMALAH.split(' ').length : wordsOf(ayahs[focus]).length;
      if (at >= total - 1) { nextAyah(); return; }
      setReach(at);
      setProgress((at + 1) / total);
    },
    onPointerUp: () => {
      const s = sweep.current;
      sweep.current = null;
      if (!s) return;
      if (s.moved) sweptAt.current = Date.now(); else if (advanceBy === 'tap') tapAyah();
    },
    onPointerCancel: () => { sweep.current = null; },
  };
  /** ما لم يمر عليه الإصبع بعد أفتح */
  const dim = (k: number): React.CSSProperties | undefined => (byFinger && reach >= 0 && k > reach ? { opacity: 0.4 } : undefined);

  // بالاستماع: يقرأ القارئ الآية الملونة، ثم يقف حتى تتلون التي تليها
  const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!sequencing || advanceBy !== 'listen' || paused) return;
    const number = focus < 0 ? 1 : ayahs[focus]?.number;
    if (!number) return;
    const el = (player.current ??= new Audio());
    let gone = false, timer = 0;
    el.onended = () => {
      setProgress(1);
      timer = window.setTimeout(() => {
        if (gone) return;
        if (focus < ayahs.length - 1) focusOn(focus + 1); else setPaused(true);
      }, 500);
    };
    el.ontimeupdate = () => { if (el.duration > 0) setProgress(Math.round((el.currentTime / el.duration) * 10) / 10); };
    el.onerror = () => { if (!gone) { setMicError('تعذّر تشغيل صوت القارئ، يلزم التحقق من الاتصال.'); setPaused(true); } };
    // بعد أن تتلون الآية وتقف في مكانها
    timer = window.setTimeout(() => {
      el.src = `https://cdn.islamic.network/quran/audio/${reciter[2]}/${reciter[0]}/${number}.mp3`;
      el.play().catch((e) => {
        if (gone || e?.name !== 'NotAllowedError') return;
        setMicError('يلزم النقر على «بالاستماع» لبدء الصوت.');
        setPaused(true);
      });
    }, 450);
    return () => { gone = true; window.clearTimeout(timer); el.onended = null; el.ontimeupdate = null; el.onerror = null; el.pause(); };
  }, [sequencing, advanceBy, paused, focus, ayahs, reciter, run]);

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

  // حفظ أو اختبار جديد: تبدأ الكلمات مخفية
  useEffect(() => { setShown({}); }, [level]);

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
      ? a.top - b.top - b.height * 0.1 + Math.max(0, a.height - b.height * 0.8) * progress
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
  }, [sequencing, focus, size, focusSize, run, paint, count, advanceBy, progress]);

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

  const pick = 'h-8 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] text-[12px] px-1.5 cursor-pointer';
  return (
    <div dir="rtl" className="flex-1 min-h-0 w-full flex flex-col gap-2 p-2 overflow-hidden bg-[#F1F1F1] dark:bg-[#11100D]">
      {level === 'all' && (
        <div role="group" aria-label="الانتقال إلى الآية التالية" className="shrink-0 flex justify-center gap-1.5 min-[940px]:absolute min-[940px]:top-[7px] min-[940px]:left-2 min-[940px]:z-10">
          {ADVANCES.map(([id, label, Icon]) => {
            const on = advanceBy === id;
            const Shown = id === 'listen' && on && !paused ? Pause : Icon;
            return (
              <button key={id} type="button" aria-pressed={on}
                onClick={() => {
                  setMicError('');
                  // النقر على «بالاستماع» وهو مختار: إيقاف مؤقت ثم إكمال
                  if (on && id === 'listen') { setPaused(!paused); return; }
                  setPaused(false);
                  setAdvanceBy(id);
                  keep(ADVANCE_KEY, id);
                }}
                className={`h-8 px-2 sm:px-3 rounded-md text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${on ? 'bg-[#2F6F6A] text-white' : 'bg-white dark:bg-[#23201B]'}`}>
                <Shown className="w-4 h-4 shrink-0" />{label}
              </button>
            );
          })}
        </div>
      )}
      <div className="shrink-0 rounded-md bg-white dark:bg-[#171512] py-2 px-2 flex flex-col items-center gap-2">
        <h1 className="text-base font-bold">الذاكرة البصرية</h1>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <div className="flex gap-1.5">
            {PAINTS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={paint === id}
                onClick={() => { setPaint(id); try { localStorage.setItem(PAINT_KEY, id); } catch { /* private window */ } }}
                className={`h-8 pl-3 pr-1 rounded-md text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer ${paint === id ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
                <span aria-hidden="true" className="w-7 h-6 rounded grid place-items-center text-lg leading-none font-bold" style={SAMPLE[id]}>ض</span>
                {label}
              </button>
            ))}
          </div>
          <PassagePicker passage={passage} onChange={setPassage} />
          {level === 'all' && <SizeField label="حجم النص الملون" value={focusSize} max={MAX_FOCUS} onChange={(n) => { setFocusSize(n); keep(FOCUS_SIZE_KEY, String(n)); }} />}
          <SizeField label={level === 'all' ? 'حجم باقي النص' : 'حجم النص'} value={size} max={MAX_SIZE} onChange={(n) => { setSize(n); keep(SIZE_KEY, String(n)); }} />
          {level === 'all' && (
            <label className="flex items-center gap-1.5 text-[11px] text-[#767B78] whitespace-nowrap">
              صوت القارئ
              <select value={reciter[0]} className={`${pick} text-[#111] dark:text-[#F5F1E8]`}
                onChange={(e) => { const v = VOICES.find((x) => x[0] === e.target.value) ?? VOICES[0]; setReciter(v); keep(RECITER_KEY, v[0]); }}>
                {VOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          )}
          <button type="button" aria-label={level === 'all' ? 'البدء من أول آية' : 'إخفاء الكلمات الظاهرة'} title={level === 'all' ? 'البدء من أول آية' : 'إخفاء الكلمات الظاهرة'}
            disabled={level !== 'all' && !Object.values(shown).some(Boolean)}
            onClick={() => { if (level === 'all') { setPaused(false); setRun((n) => n + 1); } else setShown({}); }}
            className="w-8 h-8 shrink-0 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] inline-flex items-center justify-center cursor-pointer disabled:opacity-40">
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
        {micError && <p role="alert" className="text-[12px] text-[#B91C1C]">{micError}</p>}
      </div>

      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper overflow-hidden px-10 sm:px-14 py-4 flex flex-col">
        {/* العداد: على جنب الآية التي عليها التركيز */}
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
                  <p data-focus={sequencing && focus === -1 ? '' : undefined} {...(sequencing && byFinger && focus === -1 ? finger : {})}
                    style={sequencing && byFinger && focus === -1 ? { touchAction: 'none', cursor: 'pointer' } : undefined}
                    className={`text-black dark:text-[#F5F1E8] ${sequencing && focus === -1 ? 'my-4' : ''}`}>
                    {focus === -1 ? BASMALAH.split(' ').map((w, k) => <React.Fragment key={k}><span data-word={k} style={dim(k)}>{w}</span>{' '}</React.Fragment>) : BASMALAH}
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
                          data-word={k}
                          role={covered ? 'button' : undefined}
                          aria-label={hidden ? 'كلمة مخفية، النقر يظهرها' : undefined}
                          onClick={covered ? () => setShown((s) => ({ ...s, [id]: !s[id] })) : undefined}
                          className={`inline-block leading-[1.7] rounded-md px-0.5 ${covered ? 'cursor-pointer transition-colors' : ''}`}
                          style={hidden ? { color: 'transparent', backgroundColor: marking ? color : `${color}40` }
                            : level === 'all' ? (focused ? dim(k) : undefined) : marking ? { color: onMark(color), backgroundColor: color } : { color }}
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
                      {...(focused && byFinger ? finger : {})}
                      onClick={sequencing && !voice && !focused ? () => { if (Date.now() - sweptAt.current > 400) focusOn(i); } : undefined}
                      className={`${focused ? 'block my-4' : ''} ${level === 'all' && !focused ? 'text-black dark:text-[#F5F1E8]' : ''}`}
                      style={{ ...(focused ? { fontSize: focusSize } : {}), ...ink, ...(focused && byFinger ? { touchAction: 'none', cursor: 'pointer' } : {}) }}>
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
    </div>
  );
};
