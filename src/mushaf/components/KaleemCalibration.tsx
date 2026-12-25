/**
 * التهيئة: ١) تسجيل صامت دقيقةً لحفظ صوت الخلفية. ٢) قراءة سورة الناس: تحفظ مستوى الصوت، وتقيس كم كلمة تعرّف عليها.
 * نصوصها بصيغة عملية، بلا مخاطبة مذكر أو مؤنث.
 */
import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { EarIcon, EyeIcon, MouthIcon } from '../../components/SenseIcons';
import { arabicWordSimilarity } from '../utils/kaleemAudio';

export const CALIBRATION_KEY = 'kaleem_calibration_v1';
const NOISE_SECONDS = 60;
/** التلوين يسبق المتصفح: مع سماع الصوت تتلوّن الكلمة التالية بلون فاتح، ثم تغمق حين يتعرّف عليها */
const WORD_MS = 420;
const MAX_LEAD = 3;

export function loadVoiceThreshold(): number {
  try {
    const t = Number(JSON.parse(localStorage.getItem(CALIBRATION_KEY) || 'null')?.threshold);
    return t > 0 ? t : Infinity;
  } catch {
    return Infinity;
  }
}

/** الشرح قبل التهيئة: قسم لكل حاسة */
const SENSES = [
  { Icon: EarIcon, title: 'التعزيز السمعي', text: 'سماع المقطع وتكراره بصوت قارئ أو أكثر' },
  { Icon: EyeIcon, title: 'التعزيز البصري', text: 'التركيز على كل آية بلونها، ثم إخفاء الكلمات على مراحل' },
  { Icon: MouthIcon, title: 'التعزيز بالتسميع', text: 'التلاوة غيبًا مع تصحيح الكلمة الناقصة، ثم تقرير الأداء' },
];

type Step = 'guide' | 'intro' | 'noise' | 'voice' | 'result';

const NAS = [
  'قُلْ أَعُوذُ بِرَبِّ النَّاسِ', 'مَلِكِ النَّاسِ', 'إِلَٰهِ النَّاسِ', 'مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ',
  'الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ', 'مِنَ الْجِنَّةِ وَالنَّاسِ',
].map((a) => a.split(' '));
const NAS_WORDS = NAS.flat();

/** كلمات السورة التي وردت بترتيبها في المسموع (أطول تطابق مرتّب، فلا تضر البسملة ولا الإعادة). */
function matchedWords(heard: string): Set<number> {
  const said = heard.split(/\s+/).filter(Boolean), n = NAS_WORDS.length, m = said.length;
  const same = NAS_WORDS.map((w) => said.map((x) => arabicWordSimilarity(x, w) >= 0.6));
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    best[i][j] = same[i][j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  }
  const found = new Set<number>();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (same[i][j]) { found.add(i); i++; j++; } else if (best[i + 1][j] >= best[i][j + 1]) i++; else j++;
  }
  return found;
}

export function KaleemCalibration({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>('guide');
  const [left, setLeft] = useState(NOISE_SECONDS);
  const [error, setError] = useState('');
  const mic = useRef<{ stream: MediaStream; ctx: AudioContext; timer: number } | null>(null);
  const phase = useRef<Step>('guide');
  const noise = useRef<number[]>([]);
  const voice = useRef<number[]>([]);
  const listener = useRef<any>(null);
  const [canHear, setCanHear] = useState(true);
  const [heard, setHeard] = useState('');
  const matched = matchedWords(heard);
  const [ahead, setAhead] = useState(0);
  const heardUpTo = matched.size ? Math.max(...matched) + 1 : 0;
  const upTo = useRef(0);
  const voiced = useRef(0);
  const began = useRef(0);
  useEffect(() => {
    if (heardUpTo === upTo.current) return;
    // ما قُرئ أثناء انتظار المتصفح يبقى متقدمًا
    voiced.current = Math.max(0, voiced.current - (heardUpTo - upTo.current) * WORD_MS);
    upTo.current = heardUpTo;
  }, [heardUpTo]);
  const percent = Math.round((matched.size * 100) / NAS_WORDS.length);

  const stopListening = () => {
    const l = listener.current;
    listener.current = null;
    if (l) try { l.onend = null; l.onresult = null; l.abort(); } catch { /* already stopped */ }
  };
  const listen = () => {
    stopListening();
    setHeard('');
    setAhead(0);
    voiced.current = 0;
    upTo.current = 0;
    const w = window as unknown as Record<string, any>;
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) { setCanHear(false); return; }
    const rec = new Rec();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    let before = '', now = '';
    rec.onresult = (e: any) => {
      now = Array.from(e.results as ArrayLike<any>).map((x: any) => {
        const options = Array.from(x as ArrayLike<any>).map((o: any) => String(o?.transcript ?? ''));
        return options.reduce((a, b) => (matchedWords(b).size > matchedWords(a).size ? b : a), options[0] ?? '');
      }).join(' ');
      setHeard(`${before} ${now}`);
    };
    // the browser closes the session after a pause: go on from what was heard
    rec.onend = () => {
      if (listener.current !== rec) return;
      before = `${before} ${now}`; now = '';
      window.setTimeout(() => { if (listener.current === rec) try { rec.start(); } catch { /* the level is still measured */ } }, 30);
    };
    rec.onerror = (e: any) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { listener.current = null; setCanHear(false); } };
    listener.current = rec;
    try { rec.start(); } catch { setCanHear(false); }
  };

  const stopMic = () => {
    const m = mic.current;
    if (!m) return;
    window.clearInterval(m.timer);
    m.stream.getTracks().forEach((t) => t.stop());
    m.ctx.close().catch(() => {});
    mic.current = null;
  };
  useEffect(() => () => { stopMic(); stopListening(); }, []);

  const go = (s: Step) => { phase.current = s; setStep(s); };

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      await ctx.resume().catch(() => {});
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      noise.current = [];
      voice.current = [];
      began.current = Date.now();
      const timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        if (phase.current === 'noise') {
          noise.current.push(rms);
          const remaining = NOISE_SECONDS - Math.floor((Date.now() - began.current) / 1000);
          setLeft(Math.max(0, remaining));
          // يُفتح التعرف الصوتي قبل نهاية الدقيقة بثانيتين حتى لا تضيع أول كلمة
          if (remaining <= 2 && !listener.current) listen();
          if (remaining <= 0) { voiced.current = 0; go('voice'); }
        } else if (phase.current === 'voice') {
          voice.current.push(rms);
          const quiet = noise.current.reduce((x, y) => x + y, 0) / Math.max(1, noise.current.length);
          if (rms > Math.max(0.004, quiet * 1.8)) voiced.current = Math.min(voiced.current + 100, MAX_LEAD * WORD_MS);
          setAhead(voiced.current > 0 ? Math.min(MAX_LEAD, Math.ceil(voiced.current / WORD_MS)) : 0);
        }
      }, 100);
      mic.current = { stream, ctx, timer };
      go('noise');
    } catch {
      setError('إذن الميكروفون مطلوب لبدء التهيئة. يمكن تفعيله من إعدادات المتصفح ثم إعادة المحاولة.');
    }
  };

  const finish = () => {
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const n = mean(noise.current);
    const loud = voice.current.filter((v) => v > Math.max(0.004, n * 1.8));
    if (loud.length < 10) {
      setError('الصوت غير واضح. المطلوب إعادة القراءة بصوت أعلى ثم «إنهاء القراءة».');
      return;
    }
    const v = mean(loud);
    try {
      localStorage.setItem(CALIBRATION_KEY, JSON.stringify({ noise: n, voice: v, threshold: n + (v - n) * 0.25 }));
    } catch {
      // private window: the calibration lasts for this visit only
    }
    setError('');
    stopListening();
    go('result');
  };
  const again = () => { voice.current = []; setError(''); go('voice'); listen(); };
  /** يعيد الخطوة الحالية من أولها */
  const restart = () => {
    if (phase.current !== 'noise') { again(); return; }
    stopListening();
    noise.current = [];
    began.current = Date.now();
    setLeft(NOISE_SECONDS);
  };
  const close = () => { stopMic(); stopListening(); onClose(); };
  const button = 'w-full h-10 rounded-md bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer';

  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="التهيئة" className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
      <div className="relative w-full max-w-[340px] rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] p-5 flex flex-col items-center gap-3 text-center shadow-2xl">
        <h2 className="text-base font-bold">{step === 'guide' ? 'ثلاث حواس للحفظ' : 'التهيئة'}</h2>
        {step !== 'guide' && step !== 'intro' && (
          <button type="button" onClick={restart} aria-label="إعادة الخطوة من البداية" title="إعادة الخطوة من البداية"
            className="absolute top-3 left-3 w-10 h-10 rounded-full bg-[#F1F1F1] dark:bg-[#23201B] text-[#2F6F6A] dark:text-[#8FC7BF] flex items-center justify-center cursor-pointer">
            <RotateCcw className="w-5 h-5" />
          </button>
        )}
        {step === 'guide' && SENSES.map(({ Icon, title, text }) => (
          <div key={title} className="w-full flex items-center gap-3 text-right">
            <span className="w-14 h-14 shrink-0 rounded-md bg-[#E3EFED] dark:bg-[#23302E] text-[#2F6F6A] dark:text-[#8FC7BF] flex items-center justify-center"><Icon className="w-8 h-8" /></span>
            <span><b className="block text-sm">{title}</b><span className="block text-xs leading-5 text-[#767B78]">{text}</span></span>
          </div>
        ))}
        {step === 'guide' && <button type="button" onClick={() => go('intro')} className={button}>التالي: التهيئة</button>}
        {step === 'intro' && (
          <ol className="text-sm leading-7 text-right list-decimal ps-5">
            <li>تسجيل صامت لمدة دقيقة لحفظ صوت الخلفية</li>
            <li>تجربة قراءة سورة الناس وقياس مدى المواءمة</li>
          </ol>
        )}
        {step === 'noise' && (<><p className="text-sm leading-7">١ من ٢ · تسجيل صامت لحفظ صوت الخلفية</p><div className="text-4xl font-bold tabular-nums text-[#2F6F6A]">{left.toLocaleString('ar-EG')}</div></>)}
        {(step === 'voice' || step === 'result') && (
          <>
            <p className="text-sm leading-7">{step === 'voice' ? '٢ من ٢ · قراءة سورة الناس بالصوت المعتاد' : 'نتيجة المواءمة'}</p>
            <p className="font-quran text-xl leading-[2.1]">
              {NAS.map((ayah, a) => (
                <React.Fragment key={a}>
                  {ayah.map((word, k) => {
                    const at = NAS.slice(0, a).reduce((t, x) => t + x.length, 0) + k;
                    const color = matched.has(at) ? 'text-[#15803D] dark:text-[#4ADE80]' : step === 'voice' && at >= heardUpTo && at < heardUpTo + ahead ? 'text-[#15803D]/55 dark:text-[#4ADE80]/60' : step === 'result' && canHear ? 'text-[#EA580C]' : '';
                    return <span key={k} className={color}>{word} </span>;
                  })}
                  <span className="text-[#A8A29E]">﴿{(a + 1).toLocaleString('ar-EG')}﴾ </span>
                </React.Fragment>
              ))}
            </p>
          </>
        )}
        {step === 'result' && (canHear && matched.size > 0 ? (
          <>
            <div className="text-4xl font-bold tabular-nums text-[#2F6F6A]">{percent.toLocaleString('ar-EG')}٪</div>
            <p className="text-xs text-[#767B78] leading-5">تم التعرف على {matched.size.toLocaleString('ar-EG')} من {NAS_WORDS.length.toLocaleString('ar-EG')} كلمة، وحُفظ مستوى الصوت والخلفية.</p>
          </>
        ) : (
          <p className="text-xs text-[#767B78] leading-5">حُفظ مستوى الصوت والخلفية. لم يتمكن المتصفح من تحويل القراءة إلى كلمات لقياس المواءمة.</p>
        ))}
        {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
        {step === 'intro' && <button type="button" onClick={start} className={button}>بدء التهيئة</button>}
        {step === 'voice' && <button type="button" onClick={finish} className={button}>إنهاء القراءة</button>}
        {step === 'result' && <button type="button" onClick={close} className={button}>اعتماد</button>}
        {step !== 'result' && <button type="button" onClick={close} className="text-xs text-[#767B78] cursor-pointer">تخطي</button>}
      </div>
    </div>
  );
}
