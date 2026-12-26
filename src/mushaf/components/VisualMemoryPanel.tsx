/**
 * الذاكرة البصرية: النص كله أسود ويصعد من الأسفل إلى الأعلى، والآية التي عليها التركيز تنفصل وحدها
 * بلونها فوق منتصف الشاشة بقليل، ثم ترجع سوداء مع ما حولها.
 * الانتقال إلى الآية التالية: بالصوت (سماعها كاملة ثلاث مرات)، أو بتمرير الإصبع عليها، أو بالنقر، أو بالاستماع
 * (يقرأ القارئ الآية الملونة ثم يقف حتى تتلون التي تليها).
 * الاختبارات في KaleemRecitationPanel، وأيقونتها في الشريط الأيسر.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Hand, Headphones, Loader2, Mic, MousePointerClick, Pause, Play, RotateCcw } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { countRecitations } from '../utils/recite';
import { logPractice } from '../utils/practiceLog';
import { loadPassage, PASSAGE_KEY, VOICES } from './VoiceMemoryPanel';
import { option, optionIcon, OptionsRow, OptionsTitle, PassageFields, wideOption } from './KaleemOptions';

/** الهايلايت: ألوان RGB و CMY الصريحة */
const MARKS = ['#FF0000', '#00FF00', '#0000FF', '#00FFFF', '#FF00FF', '#FFFF00'];
/** تلوين الخط: مثلها، لكن السماوي أغمق والبرتقالي بدل الأصفر ليظهرا على الورق */
export const INKS = ['#FF0000', '#00FF00', '#0000FF', '#008B8B', '#FF00FF', '#FF8000'];
/** الخط فوق الهايلايت أسود، وأبيض على الأزرق */
const onMark = (mark: string) => (mark === '#0000FF' ? '#FFFFFF' : '#000000');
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

/** حجم النص: حرف ض بلون النص المقصود، وبعده القياس */
const SizeField: React.FC<{ label: string; color: string; value: number; max: number; onChange: (n: number) => void }> = ({ label, color, value, max, onChange }) => {
  /** ما يُكتب في الخانة قبل اعتماده */
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  return (
    <label title={label} className="shrink-0 flex items-center gap-1.5">
      <span aria-hidden="true" className={`text-xl leading-none font-bold ${color}`}>ض</span>
      <input type="number" inputMode="numeric" aria-label={label} min={MIN_SIZE} max={max} value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (n >= MIN_SIZE && n <= max) onChange(Math.round(n));
        }}
        onBlur={() => { const n = clampSize(Number(draft) || value, max); onChange(n); setDraft(String(n)); }}
        className={`${option} w-11 text-center tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none max-[699px]:h-10 max-[699px]:bg-[#F1F1F1]`} />
    </label>
  );
};

export const VisualMemoryPanel: React.FC = () => {
  const [passage, setPassage] = useState(loadPassage);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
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
  const sequencing = status === 'ready';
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
  // وقت التمرين: ما بين كل تقدم في الآيات والذي قبله، والوقوف الطويل لا يُحسب
  const movedAt = useRef(0);
  useEffect(() => {
    const now = Date.now(), gap = (now - movedAt.current) / 1000;
    if (sequencing && movedAt.current && gap <= 60) logPractice('visual', gap);
    movedAt.current = sequencing ? now : 0;
  }, [sequencing, focus, count, progress]);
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

  // النص يملأ البطاقة كلها أسطرًا كاملة فقط: لا يُقص حرف من القرآن عند طرفيها
  const wholeRows = (target: number) => {
    const box = boxRef.current;
    if (!box) return;
    const b = box.getBoundingClientRect();
    const rows: Array<{ top: number; bottom: number }> = [];
    (Array.from(box.querySelectorAll('span.inline-block, p')) as HTMLElement[]).forEach((w) => {
      const r = w.getBoundingClientRect();
      const top = r.top - b.top + box.scrollTop - target;
      const bottom = top + r.height;
      const row = rows.find((x) => Math.abs(x.top + x.bottom - top - bottom) < size);
      if (row) {
        row.top = Math.min(row.top, top);
        row.bottom = Math.max(row.bottom, bottom);
      } else rows.push({ top, bottom });
    });
    // الحركات والنقاط تنزل عن مربع السطر وتعلو عليه، فيُترك لها خُمس ارتفاعه
    rows.forEach((x) => { const room = (x.bottom - x.top) * 0.2; x.top -= room; x.bottom += room; });
    const whole = rows.filter((x) => x.top >= 0 && x.bottom <= b.height);
    const from = whole.length ? Math.min(...whole.map((x) => x.top)) : 0;
    const to = whole.length ? Math.max(...whole.map((x) => x.bottom)) : b.height;
    const mask = whole.length ? `linear-gradient(to bottom, transparent ${from}px, #000 ${from}px, #000 ${to}px, transparent ${to}px)` : '';
    box.style.maskImage = mask;
    box.style.webkitMaskImage = mask;
  };
  const settled = useRef(0);
  const onScroll = () => {
    window.clearTimeout(settled.current);
    settled.current = window.setTimeout(() => { if (sequencing && boxRef.current) wholeRows(boxRef.current.scrollTop); }, 120);
  };
  // يصعد النص حتى تقف الآية الحالية فوق منتصف الشاشة بقليل
  useEffect(() => {
    const box = boxRef.current;
    const el = box?.querySelector<HTMLElement>('[data-focus]');
    if (!box) return;
    box.style.maskImage = '';
    box.style.webkitMaskImage = '';
    if (!sequencing) return;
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

    wholeRows(target);
  }, [sequencing, focus, size, focusSize, run, paint, count, advanceBy, progress]);

  useEffect(() => {
    let gone = false;
    setStatus('loading');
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

  const [styling, setStyling] = useState(false);
  /** أيقونتا الإبراز وقياسا النص: في الصف نفسه على الشاشة الواسعة، وفي نافذة «ض» على الجوال */
  const styleControls = (
    <>
      {PAINTS.map(([id, label]) => (
        <button key={id} type="button" aria-label={label} title={label} aria-pressed={paint === id} onClick={() => { setPaint(id); keep(PAINT_KEY, id); }}
          className={`shrink-0 w-10 h-9 max-[699px]:h-10 rounded-md grid place-items-center cursor-pointer ${paint === id ? 'bg-[#2F6F6A]' : 'bg-white max-[699px]:bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
          <span aria-hidden="true" className="w-7 h-6 rounded grid place-items-center text-lg leading-none font-bold" style={SAMPLE[id]}>ض</span>
        </button>
      ))}
      <SizeField label="حجم النص الملون" color="text-[#0000FF]" value={focusSize} max={MAX_FOCUS} onChange={(n) => { setFocusSize(n); keep(FOCUS_SIZE_KEY, String(n)); }} />
      <SizeField label="حجم باقي النص" color="text-black dark:text-[#F5F1E8]" value={size} max={MAX_SIZE} onChange={(n) => { setSize(n); keep(SIZE_KEY, String(n)); }} />
    </>
  );
  const AdvanceIcon = ADVANCES.find((a) => a[0] === advanceBy)?.[2] ?? Mic;
  /** الانتقال والقارئ في قائمة واحدة: اختيار قارئ يعني الانتقال بالاستماع إليه */
  const pickAdvance = (value: string) => {
    const v = VOICES.find((x) => x[0] === value), next: Advance = v ? 'listen' : (value as Advance);
    if (v) { setReciter(v); keep(RECITER_KEY, v[0]); }
    setMicError('');
    setPaused(false);
    setAdvanceBy(next);
    keep(ADVANCE_KEY, next);
  };
  return (
    <div dir="rtl" className="flex-1 min-h-0 w-full flex flex-col gap-2 p-2 overflow-hidden bg-[#F1F1F1] dark:bg-[#11100D]">
      <OptionsRow>
        <PassageFields passage={passage} onChange={setPassage} />
        {advanceBy === 'listen' ? (
          <button type="button" aria-label={paused ? 'إكمال الاستماع' : 'إيقاف الاستماع مؤقتًا'} title={paused ? 'إكمال الاستماع' : 'إيقاف مؤقت'} onClick={() => setPaused(!paused)}
            className={`${option} shrink-0 w-7 sm:w-9 flex items-center justify-center`}>
            {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
          </button>
        ) : <AdvanceIcon aria-hidden="true" className={optionIcon} />}
        <select aria-label="الانتقال إلى الآية التالية" title="الانتقال إلى الآية التالية" className={wideOption}
          value={advanceBy === 'listen' ? reciter[0] : advanceBy} onChange={(e) => pickAdvance(e.target.value)}>
          {ADVANCES.filter((a) => a[0] !== 'listen').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          <optgroup label="بالاستماع إلى">
            {VOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </optgroup>
        </select>
        <button type="button" aria-label="لون النص وحجمه" title="لون النص وحجمه" onClick={() => setStyling(true)}
          className={`${option} min-[700px]:hidden shrink-0 w-9 !px-1 flex items-center justify-center`}>
          <span aria-hidden="true" className="w-7 h-6 rounded grid place-items-center text-lg leading-none font-bold" style={SAMPLE[paint]}>ض</span>
        </button>
        <div className="max-[699px]:hidden flex items-center gap-2 ms-2">{styleControls}</div>
      </OptionsRow>
      {micError
        ? <p role="alert" className="shrink-0 text-[10.5px] leading-5 font-bold text-center text-[#B91C1C]">{micError}</p>
        : <OptionsTitle title="الذاكرة البصرية · لكل آية لونها" />}

      {styling && (
        <div dir="rtl" role="dialog" aria-modal="true" aria-label="لون النص وحجمه" onClick={() => setStyling(false)} className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[340px] rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] p-4 flex flex-col gap-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2">{styleControls}</div>
            <button type="button" onClick={() => setStyling(false)} className="h-10 rounded-md bg-[#1C1917] text-white text-sm font-semibold cursor-pointer">تم</button>
          </div>
        </div>
      )}

      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper overflow-hidden">
        <button type="button" aria-label="البدء من أول آية" title="البدء من أول آية" onClick={() => { setPaused(false); setRun((n) => n + 1); }}
          className="absolute bottom-2 left-0.5 sm:left-2 z-10 w-9 h-9 inline-flex items-center justify-center cursor-pointer">
          <RotateCcw className="w-4 h-4" />
        </button>
        {/* العداد: على جنب الآية التي عليها التركيز */}
        {sequencing && voice && focus < ayahs.length && (
          <div aria-label={`المرة ${toArabicDigits(count)} من ${toArabicDigits(REPEATS)}`}
            className="absolute z-10 left-2 top-[40%] -translate-y-1/2 flex flex-col items-center leading-none tabular-nums">
            <span className="text-2xl font-bold">{toArabicDigits(count)}</span>
            <span className="text-[11px] text-[#8C8C8C] mt-1">من {toArabicDigits(REPEATS)}</span>
            <button type="button" onClick={() => skipRef.current()} className="mt-3 text-[11px] text-[#2F6F6A] cursor-pointer">تخطي</button>
          </div>
        )}
        <div ref={boxRef} onScroll={onScroll} className="absolute inset-0 overflow-y-auto px-10 sm:px-14 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {sequencing && <div className="h-[40%]" />}
          <div className={`max-w-3xl w-full mx-auto`}>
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
                    return (
                      <React.Fragment key={k}>
                        <span data-word={k} className="inline-block leading-[1.7] rounded-md px-0.5" style={focused ? dim(k) : undefined}>{word}</span>{' '}
                      </React.Fragment>
                    );
                  });
                  // في «الآيات بألوانها»: أسود، ولا يتلون ولا ينفصل إلا وقت التركيز عليه
                  const marked = focused && marking;
                  const ink = focused && !marking ? { color } : undefined;
                  const mark: React.CSSProperties | undefined = marked
                    ? { backgroundColor: color, color: onMark(color), boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }
                    : undefined;
                  return (
                    <span key={a.number} data-focus={focused ? '' : undefined}
                      {...(focused && byFinger ? finger : {})}
                      onClick={sequencing && !voice && !focused ? () => { if (Date.now() - sweptAt.current > 400) focusOn(i); } : undefined}
                      className={`${focused ? 'block my-4' : ''} ${!focused ? 'text-black dark:text-[#F5F1E8]' : ''}`}
                      style={{ ...(focused ? { fontSize: focusSize } : {}), ...ink, ...(focused && byFinger ? { touchAction: 'none', cursor: 'pointer' } : {}) }}>
                      <span className={marked ? 'px-2 py-1 rounded-sm' : undefined} style={mark}>
                        {words}
                        <span className="inline-block leading-[1.7] px-0.5 rounded-md">﴿{toArabicDigits(a.numberInSurah)}﴾</span>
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
