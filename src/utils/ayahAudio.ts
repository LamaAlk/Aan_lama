/**
 * تشغيل صوت آية مع ثانية قبلها. ملفات أكثر القرّاء تبدأ بالحرف نفسه بلا فراغ، والجهاز يتأخر في فتح
 * السماعة فيضيع أول الحرف. فيُشغَّل قبلها صمت ثانية في عنصر الصوت نفسه (ليبقى مسموحًا بعد النقر على
 * الجوال)، وأحداث الصمت لا تصل إلى من يستمع لأحداث الآية.
 */
const LEAD_SECONDS = 1;
const EVENTS = ['loadedmetadata', 'canplay', 'playing', 'timeupdate', 'ended', 'error'] as const;

/** همس لا يُسمع بدل الصفر التام، لأن بعض السماعات تنام مع الصفر */
let hush = '';
function silence() {
  if (hush) return hush;
  const rate = 8000, n = rate * LEAD_SECONDS, v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i % 2 ? 1 : -1, true);
  return (hush = URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' })));
}

/** يبقي السماعة مفتوحة في لحظة الانتقال من الصمت إلى الآية */
let awake: HTMLAudioElement | null = null;
let sleep = 0;
function keepAwake(ms: number) {
  if (!awake) { awake = new Audio(silence()); awake.loop = true; }
  awake.play().catch(() => { /* الصمت في العنصر نفسه يكفي */ });
  window.clearTimeout(sleep);
  sleep = window.setTimeout(() => awake?.pause(), ms);
}

const cancel = new WeakMap<HTMLAudioElement, () => void>();

/** يشغّل الآية من أولها بعد ثانية صمت. الوعد يُرفض كما يُرفض play() نفسه */
export function playAyah(el: HTMLAudioElement, url: string, rate = 1): Promise<void> {
  cancel.get(el)?.();
  return new Promise((resolve, reject) => {
    const ready = new Audio(); // يُحمَّل الملف أثناء الصمت
    ready.preload = 'auto';
    ready.src = url;
    const leave = () => { EVENTS.forEach((e) => el.removeEventListener(e, hold, true)); cancel.delete(el); };
    const recite = () => {
      leave();
      el.src = url;
      el.playbackRate = rate;
      keepAwake(1500);
      el.play().then(resolve, (e) => { if (e?.name !== 'AbortError') reject(e); });
    };
    const hold = (e: Event) => {
      e.stopImmediatePropagation();
      if (el.src !== silence()) { leave(); return; } // أُفرغ العنصر من خارج هنا
      if (e.type === 'ended' || e.type === 'error') recite();
    };
    EVENTS.forEach((e) => el.addEventListener(e, hold, true));
    cancel.set(el, leave);
    el.src = silence();
    el.playbackRate = 1;
    keepAwake(LEAD_SECONDS * 1000 + 3000);
    el.play().catch((e) => {
      // أُوقف أو استُبدل أثناء الصمت: ليس خطأ
      if (cancel.get(el) !== leave || e?.name === 'AbortError') return;
      leave();
      reject(e);
    });
  });
}
