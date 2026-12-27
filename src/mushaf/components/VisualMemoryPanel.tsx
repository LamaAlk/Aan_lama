/**
 * الذاكرة البصرية: النص كله أسود ويصعد من الأسفل إلى الأعلى، والآية التي عليها التركيز تنفصل وحدها
 * بلونها فوق منتصف الشاشة بقليل، ثم ترجع سوداء مع ما حولها.
 * الانتقال إلى الآية التالية: بالصوت (سماعها كاملة ثلاث مرات)، أو بتمرير الإصبع عليها، أو بالنقر، أو بالاستماع
 * (يقرأ القارئ الآية الملونة ثم يقف حتى تتلون التي تليها).
 * الاختبارات في KaleemRecitationPanel، وأيقونتها في الشريط الأيسر.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw, Check, Volume1, Volume2 } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { countRecitations } from '../utils/recite';
import { logPractice } from '../utils/practiceLog';
import { loadPassage, PASSAGE_KEY, VOICES } from './VoiceMemoryPanel';
import { saveReadOpts, useReadOpts } from '../../utils/readOpts';
import { option, OptionsRow, OptionsTitle, PassageFields } from './KaleemOptions';

/** الهايلايت: ألوان RGB و CMY الصريحة */
const MARKS = ['#FF0000', '#00FF00', '#0000FF', '#00FFFF', '#FF00FF', '#FFFF00'];
/** تلوين الخط: مثلها، لكن السماوي أغمق والبرتقالي بدل الأصفر ليظهرا على الورق */
export const INKS = ['#FF0000', '#00FF00', '#0000FF', '#008B8B', '#FF00FF', '#FF8000'];
/** الخط فوق الهايلايت أسود، وأبيض على الأزرق */
const onMark = (mark: string) => (mark === '#0000FF' ? '#FFFFFF' : '#000000');
/** ما ينقل إلى الآية التالية، حسب مربعي «صوتي» و«استماع» */
type Advance = 'listen' | 'echo' | 'voice' | 'tap';
/** الخط الغامق فوق الخلفية الفاتحة، حين يجتمع تلوين الخط والخلفية */
const DARKS = ['#A80000', '#006B00', '#0000A8', '#005E5E', '#94008F', '#9A4A00'];
const RECITER_KEY = 'aan-visual-reciter';
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };

/** مرات القراءة لكل آية: يكتبها القارئ في خانة «تكرار» */
const REPEATS_KEY = 'aan-visual-repeats';
const MAX_REPEATS = 7;
/** توزيع القرّاء: واحد، أو قارئ لكل آية، أو لكل مرة تكرار */
type Voicing = 'one' | 'ayah' | 'turn';
const VOICINGS: Array<[Voicing, string]> = [['one', 'قارئ واحد'], ['ayah', 'لكل آية قارئ'], ['turn', 'لكل كرّة قارئ']];
const VOICING_KEY = 'aan-visual-voicing';
const VOLUME_KEY = 'aan-visual-volume';
/** ما يُترك بعد التعرف على آخر كلمة قبل الانتقال، ليكتمل نطقها */
const TAIL_MS = 2000;
const loadRepeats = () => Math.min(MAX_REPEATS, Math.max(1, Math.round(Number(read(REPEATS_KEY))) || 3));
const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const SIZE_KEY = 'aan-visual-font-size';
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
    <label title={label} className="shrink-0 flex items-center gap-0.5 sm:gap-1.5">
      <span aria-hidden="true" className={`text-lg sm:text-xl leading-none font-bold ${color}`}>ض</span>
      <input type="number" inputMode="numeric" aria-label={label} min={MIN_SIZE} max={max} value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (n >= MIN_SIZE && n <= max) onChange(Math.round(n));
        }}
        onBlur={() => { const n = clampSize(Number(draft) || value, max); onChange(n); setDraft(String(n)); }}
        className={`${option} w-8 sm:w-11 text-center tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`} />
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
  const [count, setCount] = useState(0);
  const [repeats, setRepeats] = useState(loadRepeats);
  /** يقرؤه الصوت والقارئ وهما يعملان، فلا يبدأ المقطع من أوله عند تغيير العدد */
  const repeatsRef = useRef(repeats);
  repeatsRef.current = repeats;
  const opts = useReadOpts();
  /** قائمة التكرار: مكانها تحت زرها، وnull وهي مغلقة */
  const [menu, setMenu] = useState<{ bottom: number; left: number } | null>(null);
  /** كلمات الآية التي سُمعت من صوت المستخدم، فتتلون معها كلمة كلمة */
  const [spoken, setSpoken] = useState(0);
  const [voicing, setVoicing] = useState<Voicing>(() => VOICINGS.find((v) => v[0] === read(VOICING_KEY))?.[0] ?? 'one');
  const [volume, setVolume] = useState(() => { const v = Number(read(VOLUME_KEY) ?? 1); return v >= 0 && v <= 1 ? v : 1; });
  const changeVolume = (by: number) => {
    const v = Math.round(Math.min(1, Math.max(0, volume + by)) * 10) / 10;
    setVolume(v);
    keep(VOLUME_KEY, String(v));
  };
  /** في الترديد: الدور الآن على المستخدم */
  const [hearing, setHearing] = useState(false);
  const [size, setSize] = useState(loadSize);
  const [focusSize, setFocusSize] = useState(() => clampSize(Number(read(FOCUS_SIZE_KEY)) || loadSize() * 2, MAX_FOCUS));
  const [reciter, setReciter] = useState(() => VOICES.find((v) => v[0] === read(RECITER_KEY)) ?? VOICES[0]);
  const advanceBy: Advance = opts.mic ? (opts.listen ? 'echo' : 'voice') : opts.listen ? 'listen' : 'tap';
  const voice = advanceBy === 'voice', byFinger = advanceBy === 'tap', withReciter = opts.listen;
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
  const focusOn = (i: number) => { setReach(-1); setProgress(0); setCount(0); setSpoken(0); setHearing(false); setFocus(i); };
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
    // تبقى الآية حتى يكتمل عدد التكرار
    if (focus >= 0 && count + 1 < repeats) { setCount(count + 1); setReach(-1); setProgress(0); return; }
    if (focus < ayahs.length - 1) focusOn(focus + 1); else setCount(repeats);
  };
  const tapAyah = () => {
    // الآية الأطول من الشاشة تنزل أولًا إلى بقيتها
    const box = boxRef.current, el = box?.querySelector<HTMLElement>('[data-focus]');
    sweptAt.current = Date.now();
    // خطوة أقل من نصف الشاشة، ليبقى آخر ما قُرئ ظاهرًا ولا يفوت سطر
    if (box && el && el.offsetHeight > box.clientHeight * 0.7 && progress < 1) {
      const step = Math.min(0.5, (box.clientHeight * 0.45) / Math.max(1, el.offsetHeight - box.clientHeight * 0.8));
      setProgress((v) => Math.min(1, v + step));
    }
    else nextAyah();
  };
  const finger = {
    onPointerDown: (e: React.PointerEvent) => { sweep.current = { x: e.clientX, y: e.clientY, moved: false, reach }; },
    onPointerMove: (e: React.PointerEvent) => {
      const s = sweep.current;
      if (!s) return;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) s.moved = true;
      if (!s.moved || advanceBy !== 'tap') return;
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

  useEffect(() => { setPaused(false); setMicError(''); setHearing(false); }, [advanceBy]);

  // مع القارئ: يقرأ الآية الملونة، وفي «الترديد» يسمع ترديدها بصوت المستخدم قبل الإعادة أو التالية
  const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!sequencing || !withReciter || paused) return;
    const number = focus < 0 ? 1 : ayahs[focus]?.number;
    if (!number) return;
    const el = (player.current ??= new Audio());
    el.volume = volume;
    const base = Math.max(0, VOICES.findIndex((v) => v[0] === reciter[0]));
    /** ملف الآية بصوت القارئ الذي عليه الدور */
    const source = (turn: number) => {
      const v = voicing === 'one' ? reciter : VOICES[(base + (voicing === 'ayah' ? Math.max(focus, 0) : turn)) % VOICES.length];
      return `https://cdn.islamic.network/quran/audio/${v[2]}/${v[0]}/${number}.mp3`;
    };
    let gone = false, timer = 0, times = 0;
    let rec: any = null;
    setHearing(false);
    const need = focus < 0 ? 1 : repeatsRef.current; // البسملة مرة واحدة
    const tick = () => { times += 1; setCount(times); };
    const later = (fn: () => void) => { timer = window.setTimeout(() => { if (!gone) fn(); }, 500); };
    const next = () => { if (focus < ayahs.length - 1) focusOn(focus + 1); else setPaused(true); };
    const replay = () => {
      if (voicing === 'turn') el.src = source(times); else el.currentTime = 0;
      el.play().catch(() => setPaused(true));
    };
    /** بعد ترديدي: يعيد القارئ، أو التالية بعد اكتمال العدد */
    const after = () => {
      setHearing(false);
      setProgress(1);
      tick();
      later(times >= need ? next : replay);
    };
    /** يسمع ترديد الآية مرة واحدة كاملة */
    const hear = () => {
      const w = window as unknown as Record<string, any>;
      const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Speech) { setMicError('هذا المتصفح لا يدعم التعرف الصوتي.'); setPaused(true); return; }
      const target = focus < 0 ? BASMALAH : ayahs[focus].text;
      const heard: string[] = [];
      let done = false, closing = 0;
      const session = (rec = new Speech());
      session.lang = 'ar-SA';
      session.continuous = true;
      session.interimResults = true;
      const finish = () => {
        if (done || gone) return;
        done = true;
        try { session.stop(); } catch { /* already stopped */ }
        after();
      };
      skipRef.current = finish;
      setSpoken(0);
      setHearing(true);
      session.onresult = (event: any) => {
        if (done) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) heard.push(...text.split(/\s+/).filter(Boolean));
          else interim += ` ${text}`;
        }
        const r = countRecitations([...heard, ...interim.split(/\s+/).filter(Boolean)], target, 1);
        setSpoken(r.at);
        if (r.passes >= 1 && !closing) closing = window.setTimeout(finish, TAIL_MS);
      };
      session.onerror = (e: any) => {
        if (gone || e.error === 'no-speech' || e.error === 'aborted') return;
        done = true;
        setMicError(e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'يلزم السماح بالميكروفون.' : 'انقطع التعرف الصوتي، يلزم التحقق من الاتصال.');
        setPaused(true);
      };
      // المتصفح ينهي الجلسة بعد السكوت؛ نكمل الاستماع
      session.onend = () => {
        if (done || gone) return;
        try { session.start(); } catch { setPaused(true); }
      };
      try { session.start(); } catch { setMicError('تعذّر تشغيل الميكروفون.'); setPaused(true); }
    };
    el.onended = () => {
      if (advanceBy === 'listen') { setProgress(1); tick(); later(times < need ? replay : next); return; }
      hear();
    };
    el.ontimeupdate = () => { if (el.duration > 0) setProgress(Math.round((el.currentTime / el.duration) * 10) / 10); };
    el.onerror = () => { if (!gone) { setMicError('تعذّر تشغيل صوت القارئ، يلزم التحقق من الاتصال.'); setPaused(true); } };
    // بعد أن تتلون الآية وتقف في مكانها
    timer = window.setTimeout(() => {
      el.src = source(0);
      el.play().catch((e) => {
        if (gone || e?.name !== 'NotAllowedError') return;
        setMicError('يلزم النقر على زر التشغيل لبدء الصوت.');
        setPaused(true);
      });
    }, 450);
    return () => { gone = true; window.clearTimeout(timer); el.onended = null; el.ontimeupdate = null; el.onerror = null; el.pause(); try { rec?.abort(); } catch { /* already stopped */ } };
  }, [sequencing, advanceBy, paused, focus, ayahs, reciter, run, voicing]);
  useEffect(() => { if (player.current) player.current.volume = volume; }, [volume]);

  // بصوتي: يسمع التلاوة، وبعد اكتمال عدد التكرار ينتقل للآية التالية
  useEffect(() => {
    if (!sequencing || !voice) return;
    const w = window as unknown as Record<string, any>;
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech) {
      setMicError('هذا المتصفح لا يدعم التعرف الصوتي.');
      return;
    }
    let step = opening ? -1 : 0;
    let done = false, closing = 0;
    /** الكلمات النهائية عبر كل الجلسات، وما استُهلك منها للآيات السابقة */
    const heard: string[] = [];
    let offset = 0;
    let latest: string[] = [];
    setFocus(step);
    setCount(0);
    setProgress(0);
    setSpoken(0);
    const rec = new Speech();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    const stop = () => {
      done = true;
      window.clearTimeout(closing);
      try { rec.stop(); } catch { /* already stopped */ }
    };
    const advance = (from: number) => {
      offset = from;
      step += 1;
      setFocus(step);
      setCount(0);
      setProgress(0);
      setSpoken(0);
      if (step >= ayahs.length) stop();
    };
    skipRef.current = () => { if (!done) { window.clearTimeout(closing); closing = 0; advance(latest.length); } };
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
      const need = step < 0 ? 1 : repeatsRef.current; // البسملة مرة واحدة
      const r = countRecitations(latest.slice(offset), target, need);
      if (r.passes >= need) {
        setSpoken(r.at);
        const used = offset + r.used;
        if (!closing) closing = window.setTimeout(() => { closing = 0; if (!done) advance(used); }, TAIL_MS);
        return;
      }
      if (closing) return;
      setCount(r.passes);
      setSpoken(r.at);
      setProgress((r.passes + r.at / target.split(/\s+/).length) / need);
    };
    rec.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setMicError(e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'يلزم السماح بالميكروفون.' : 'انقطع التعرف الصوتي، يلزم التحقق من الاتصال.');
      done = true;
    };
    // المتصفح ينهي الجلسة بعد السكوت؛ نكمل الاستماع
    rec.onend = () => {
      if (done) return;
      try { rec.start(); } catch { setMicError('تعذّر تشغيل الميكروفون.'); }
    };
    try { rec.start(); } catch { setMicError('تعذّر تشغيل الميكروفون.'); }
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
      // يتأخر الصعود بسطر ونصف، ليبقى ما قبل موضع القراءة ظاهرًا
      ? a.top - b.top - b.height * 0.1 + Math.max(0, Math.max(0, a.height - b.height * 0.8) * progress - focusSize * 2.6)
      : a.top + a.height / 2 - b.top - b.height * 0.4;
    const target = Math.min(max, Math.max(0, box.scrollTop + offset));
    box.scrollTo({ top: target, behavior: 'smooth' });

    wholeRows(target);
  }, [sequencing, focus, size, focusSize, run, opts, count, advanceBy, progress]);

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

  /** قياسا النص في صف الخيارات */
  const styleControls = (
    <>
      <SizeField label="حجم النص الملون" color="text-[#0000FF]" value={focusSize} max={MAX_FOCUS} onChange={(n) => { setFocusSize(n); keep(FOCUS_SIZE_KEY, String(n)); }} />
      <SizeField label="حجم باقي النص" color="text-black dark:text-[#F5F1E8]" value={size} max={MAX_SIZE} onChange={(n) => { setSize(n); keep(SIZE_KEY, String(n)); }} />
    </>
  );
  return (
    <div dir="rtl" className="flex-1 min-h-0 w-full flex flex-col gap-2 p-2 overflow-hidden bg-[#F1F1F1] dark:bg-[#11100D]">
      <OptionsRow>
        <PassageFields passage={passage} onChange={setPassage}
          extra={withReciter ? (
            <label className="shrink-0 flex items-center justify-center gap-2 text-[11px]">
              القارئ
              <select className={option} value={reciter[0]}
                onChange={(e) => { const v = VOICES.find((x) => x[0] === e.target.value); if (v) { setReciter(v); keep(RECITER_KEY, v[0]); } }}>
                {VOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          ) : null} />
        {withReciter ? (
          <button type="button" aria-label={paused ? 'إكمال الاستماع' : 'إيقاف الاستماع مؤقتًا'} title={paused ? 'إكمال الاستماع' : 'إيقاف مؤقت'} onClick={() => setPaused(!paused)}
            className={`${option} shrink-0 w-7 sm:w-9 flex items-center justify-center`}>
            {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
          </button>
        ) : null}
        <div className="shrink-0 flex items-center gap-1 sm:gap-2 sm:ms-2">{styleControls}</div>
      </OptionsRow>
      {micError
        ? <p role="alert" className="shrink-0 text-[10.5px] leading-5 font-bold text-center text-[#B91C1C]">{micError}</p>
        : <OptionsTitle title={{ voice: 'قراءة بصوتي', listen: 'استماع', echo: 'استماع ثم ترديد', tap: 'التنقل بالنقر' }[advanceBy]} />}

      {menu && (
        <div className="fixed inset-0 z-[70]" onClick={() => setMenu(null)}>
          <div dir="rtl" role="dialog" aria-label="عدد التكرار" onClick={(e) => e.stopPropagation()} style={menu}
            className="absolute w-[220px] flex flex-col gap-1 rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] shadow-2xl p-2">
            <div role="radiogroup" aria-label="عدد التكرار" className="grid grid-cols-7 gap-1">
              {Array.from({ length: MAX_REPEATS }, (_, k) => k + 1).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={repeats === n} onClick={() => { setRepeats(n); keep(REPEATS_KEY, String(n)); setMenu(null); }}
                  className={`aspect-square rounded grid place-items-center text-[13px] font-bold tabular-nums cursor-pointer ${repeats === n ? 'bg-[#15803D] text-white' : 'bg-[#EFEFEF] dark:bg-[#2A261F]'}`}>
                  {toArabicDigits(n)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper overflow-hidden">
        <button type="button" aria-label="البدء من أول آية" title="البدء من أول آية" onClick={() => { setMicError(''); setPaused(false); setRun((n) => n + 1); }}
          className="absolute bottom-2 left-0.5 sm:left-2 z-10 w-9 h-9 inline-flex items-center justify-center cursor-pointer">
          <RotateCcw className="w-4 h-4" />
        </button>
        {/* العداد: على جنب الآية التي عليها التركيز */}
        {sequencing && (opts.mic || repeats > 1) && focus < ayahs.length && (
          <div aria-label={focus >= 0 ? `المرة ${toArabicDigits(count)} من ${toArabicDigits(repeats)}` : 'البسملة'}
            className="absolute z-10 left-2 top-[40%] -translate-y-1/2 flex flex-col items-center leading-none tabular-nums">
            {focus >= 0 && <>
              <span className="text-2xl font-bold">{toArabicDigits(count)}</span>
              <span className="text-[11px] text-[#8C8C8C] mt-1">من {toArabicDigits(repeats)}</span>
            </>}
            {opts.mic && <button type="button" onClick={() => skipRef.current()} className="mt-3 text-[11px] text-[#2F6F6A] cursor-pointer">تخطي</button>}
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
                  const c = i % MARKS.length;
                  const focused = sequencing && focus === i;
                  const list = wordsOf(a);
                  // مع صوتي تتلون الكلمات المسموعة فقط؛ ومع القارئ أو النقر تتلون الآية كلها
                  const shown = voice || (advanceBy === 'echo' && hearing) ? spoken : list.length;
                  const whole = shown >= list.length;
                  const tint: React.CSSProperties = {
                    ...(opts.mark ? { backgroundColor: opts.ink ? `${MARKS[c]}38` : MARKS[c], color: opts.ink ? DARKS[c] : onMark(MARKS[c]) } : opts.ink ? { color: INKS[c] } : {}),
                  };
                  const leading = focused && whole && opts.mark ? '' : 'leading-[1.7]';
                  const words = list.map((word, k) => (
                    <React.Fragment key={k}>
                      <span data-word={k} className={`inline-block ${leading} rounded-md px-0.5`}
                        style={focused ? { ...dim(k), ...(!whole && k < shown ? tint : {}) } : undefined}>{word}</span>{' '}
                    </React.Fragment>
                  ));
                  const marked = focused && whole && opts.mark;
                  const ink = focused && whole && !opts.mark && opts.ink ? { color: INKS[c] } : undefined;
                  const mark: React.CSSProperties | undefined = marked
                    // الهامش السفلي يعوّض نزول خط المصحف عن وسط سطره (قيس على الخط نفسه)
                    ? { ...tint, display: 'inline-block', lineHeight: 1.6, padding: '0 .2em .4em', borderRadius: 6 }
                    : undefined;
                  return (
                    <span key={a.number} data-focus={focused ? '' : undefined}
                      {...(focused && byFinger ? finger : {})}
                      onClick={sequencing && !voice && !focused ? () => { if (Date.now() - sweptAt.current > 400) focusOn(i); } : undefined}
                      className={`${focused ? 'block my-4' : ''} ${!focused ? 'text-black dark:text-[#F5F1E8]' : ''}`}
                      style={{ ...(focused ? { fontSize: focusSize } : {}), ...ink, ...(focused && byFinger ? { touchAction: 'none', cursor: 'pointer' } : {}) }}>
                      <span style={mark}>
                        {words}
                        <span className={`inline-block ${leading} px-0.5 rounded-md`}>﴿{toArabicDigits(a.numberInSurah)}﴾</span>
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
      <div className="shrink-0 flex items-center justify-center gap-1 text-[#111] dark:text-[#F5F1E8] text-[11px] sm:text-[12px]">
        <span className="font-bold whitespace-nowrap">التكرار :</span>
        {([['mic', 'أنا'], ['listen', 'القارئ']] as const).map(([key, name]) => (
          <button key={key} type="button" role="checkbox" aria-checked={opts[key]} onClick={() => saveReadOpts({ ...opts, [key]: !opts[key] })}
            className="h-9 px-2 sm:px-3 flex items-center gap-1.5 rounded bg-white dark:bg-[#23201B] whitespace-nowrap cursor-pointer">
            <span aria-hidden="true" className="w-4 h-4 shrink-0 grid place-items-center border border-current">
              {opts[key] && <Check className="w-3 h-3" strokeWidth={4} />}
            </span>
            {name}
          </button>
        ))}
        <button type="button" aria-label="عدد التكرار" aria-haspopup="dialog" aria-expanded={!!menu}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setMenu({ bottom: window.innerHeight - r.top + 4, left: Math.max(8, Math.min(window.innerWidth - 228, r.left)) });
          }}
          className="h-9 px-2 sm:px-3 flex items-center gap-1.5 rounded bg-white dark:bg-[#23201B] whitespace-nowrap cursor-pointer">
          العدد
          <b aria-hidden="true" className="w-5 h-5 grid place-items-center border border-current tabular-nums">{toArabicDigits(repeats)}</b>
        </button>
      </div>
      <div className="shrink-0 flex items-center justify-center gap-1 text-[#111] dark:text-[#F5F1E8]">
        {VOICINGS.map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={voicing === id}
            onClick={() => { setVoicing(id); keep(VOICING_KEY, id); if (!opts.listen) saveReadOpts({ ...opts, listen: true }); }}
            className="h-9 px-1.5 sm:px-3 flex items-center gap-1.5 rounded bg-white dark:bg-[#23201B] text-[11px] sm:text-[12px] whitespace-nowrap cursor-pointer">
            <span aria-hidden="true" className="w-4 h-4 shrink-0 grid place-items-center border border-current">
              {voicing === id && <Check className="w-3 h-3" strokeWidth={4} />}
            </span>
            {name}
          </button>
        ))}
        {([[-0.2, 'خفض الصوت', Volume1], [0.2, 'رفع الصوت', Volume2]] as const).map(([by, label, Icon]) => (
          <button key={label} type="button" aria-label={label} title={label} onClick={() => changeVolume(by)} disabled={by < 0 ? volume <= 0 : volume >= 1}
            className="w-8 h-9 shrink-0 grid place-items-center cursor-pointer disabled:opacity-35">
            <Icon className="w-5 h-5" fill="currentColor" />
          </button>
        ))}
      </div>
    </div>
  );
};
