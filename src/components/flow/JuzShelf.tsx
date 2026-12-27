/**
 * رف الأجزاء الثلاثين برسمة لمى: صف كعوب بحجمها الحقيقي وبينها ٥ بكسل، يمتد خارج الشاشة. ما يمر عليه الأصبع أو الماوس
 * يلف مكانه حتى يواجه غلافه ويزيح ما بعده إلى الخارج بلا تصغير، والصف يتمرر مع المؤشر فيصل من الأول إلى الثلاثين.
 * والنقر على الجزء المواجه يفتحه بحركة الدفتر ثم ينتقل إلى المصحف.
 */
import React, { useEffect, useRef } from 'react';
import front from '../../assets/juz/front.webp';
import spine from '../../assets/juz/spine.webp';
import './flow-arrive.css';

/** ما له اسم مشهور يُكتب باسمه، والباقي برقمه كتابةً */
const ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر', 'السادس عشر', 'السابع عشر', 'الثامن عشر', 'التاسع عشر', 'العشرون',
  'الحادي والعشرون', 'الثاني والعشرون', 'الثالث والعشرون', 'الرابع والعشرون', 'الخامس والعشرون'];
export const JUZ_NAMES = [...ORDINALS.map((n) => `الجزء ${n}`), 'جزء الأحقاف', 'جزء الذاريات', 'جزء قد سمع', 'جزء تبارك', 'جزء عمّ'];
/** نسبة عرض رسمة الغلاف إلى طولها */
export const JUZ_ART = 670 / 969;
/** يطلب فتح جزء؛ يسمعه JuzArrival */
export const JUZ_EVENT = 'aan:juz-open';

/** وجه الغلاف: الرسمة كما هي، والاسم داخل القوس */
export function JuzFace({ i = 0, w, name = JUZ_NAMES[i] }: { i?: number; w: number; name?: string }) {
  return (
    <div className="absolute inset-0 bg-white">
      <img src={front} alt="" draggable={false} className="absolute inset-0 w-full h-full" />
      <div dir="rtl" className="absolute inset-x-[10%] top-[46%] text-center text-black font-quran" style={{ lineHeight: 1.7 }}>
        <div style={{ fontSize: Math.min(Math.max(10, w * 0.125), w * 0.135), lineHeight: name.length > 13 || name.includes('\n') ? 1.4 : undefined, whiteSpace: 'pre' }}>{name.length > 13 ? name.replace(' ', '\n') : name}</div>
      </div>
    </div>
  );
}

/** ميل العين: كم يبان من عمق الكتاب فوقه. مثله في flow-arrive.css */
export const TILT = 0.24;
const N = JUZ_NAMES.length;
/** سرعة اللفة والإزاحة: كلما زادت أبطأت (ملّي ثانية) */
const TURN = 170;
/** الفراغ بين كل جزء وجاره، وهامش الصف من طرفي الرف */
const GAP = 5, SIDE = 16;

/** وقفة الرف وهو متروك: كتب الاستعراض ثلاثة، واحد أمامي واثنان بزاوية (رقم الجزء من صفر: مقدار لفته) */
const REST: Record<number, number> = { 7: 1, 8: 0.25, 9: 0.18 };
const rest = (i: number) => REST[i] || 0;

export function JuzShelf({ left, width, bottom, height }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** طول الكتاب */
  height: number;
}) {
  const faceW = Math.round(height * JUZ_ART), spineW = height * (91 / 1008);
  /** ارتفاع الكعب مع ورقه البارز فوقه: ارتفاع كل كتاب بأي زاوية كان */
  const full = height + TILT * faceW;
  /** ما فوق الواجهة من ورق يختفي حين يواجهك الكتاب */
  const frontal = (p: number) => Math.max(0, (p - 0.8) / 0.2);
  const zoom = (p: number) => full / (height + TILT * (faceW * (1 - p) + spineW * p * (1 - frontal(p))));
  /** عرض الكتاب وهو ملفوف بمقدار p */
  const wideAt = (p: number) => (spineW * (1 - p) + faceW * p) * zoom(p);
  const openW = wideAt(1);
  const step = spineW + GAP, more = openW - spineW, view = width - SIDE * 2;
  const restMore = Object.values(REST).reduce((a, p) => a + wideAt(p) - spineW, 0);
  const row = useRef<HTMLDivElement>(null);
  /**
   * p: مقدار لفة كل جزء من ٠ (كعب) إلى ١ (واجهة). pan: ما خرج من الصف يمين الشاشة، وto هدفه.
   * from: أين دخل المؤشر (d من يمين الرف) وعلى أي جزء (f: رقمه وكسر موضعه فيه).
   */
  const st = useRef({ p: Array.from({ length: N }, (_, i) => rest(i)), on: -1, pan: 0, to: 0, raf: 0, last: 0, enter: false, from: null as { d: number; f: number } | null });

  const lay = () => {
    const el = row.current, { p, pan } = st.current;
    if (!el) return;
    let x = -pan;
    for (let i = 0; i < N; i++) {
      const book = el.children[i] as HTMLElement, face = book.querySelector<HTMLElement>('[data-face]')!, back = book.querySelector<HTMLElement>('[data-spine]')!, top = book.querySelector<HTMLElement>('[data-top]')!;
      const c = 1 - p[i], spine = spineW * c, open = faceW * p[i];
      // بنفس الارتفاع في كل زواياه
      book.style.transform = `translateX(${-x}px) scale(${zoom(p[i])})`;
      // صندوق يدور تحت عين أعلى منه قليلًا: الأوجه الثلاثة تلتقي عند ركنه الأمامي
      back.style.transform = `matrix(${c}, ${-p[i] * TILT}, 0, 1, 0, ${-spineW * p[i] * TILT})`;
      face.style.visibility = p[i] > 0.002 ? 'visible' : 'hidden';
      face.style.transform = `matrix(${p[i]}, ${c * TILT}, 0, 1, ${-spine}, 0)`;
      top.style.opacity = String(1 - frontal(p[i]));
      top.style.transform = `matrix(${p[i]}, ${c * TILT}, ${-c}, ${p[i] * TILT}, ${-spine}, 0)`;
      (face.lastElementChild as HTMLElement).style.opacity = String(0.6 * (1 - p[i]));
      const cast = book.querySelector<HTMLElement>('[data-cast]')!;
      cast.style.width = `${spine + open}px`;
      cast.style.opacity = String(1 - 2.6 * c * p[i]); // قاعدته مائلة وقت اللفة
      x += wideAt(p[i]) + GAP;
    }
  };
  const draw = useRef(lay);
  draw.current = lay;

  const run = (now: number) => {
    const s = st.current, k = 1 - Math.exp(-Math.min(50, now - s.last) / TURN);
    let busy = false;
    s.last = now;
    for (let i = 0; i < N; i++) {
      const to = s.on < 0 ? rest(i) : i === s.on ? 1 : 0, d = to - s.p[i];
      if (Math.abs(d) < 0.002) s.p[i] = to; else { s.p[i] += d * k; busy = true; }
    }
    const d = s.to - s.pan;
    if (Math.abs(d) < 0.2) s.pan = s.to; else { s.pan += d * k; busy = true; }
    draw.current();
    s.raf = busy ? requestAnimationFrame(run) : 0;
  };
  /** يواجه الجزء i (أو لا شيء) ويتمرر الصف إلى pan */
  const face = (i: number, pan: number) => {
    const s = st.current, length = step * N - GAP + (i >= 0 ? more : restMore);
    s.on = i;
    s.to = Math.max(0, Math.min(length - view, pan));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { s.p = s.p.map((_, n) => (i < 0 ? rest(n) : n === i ? 1 : 0)); s.pan = s.to; draw.current(); return; }
    if (!s.raf) { s.last = performance.now(); s.raf = requestAnimationFrame(run); }
  };
  const dist = (x: number) => row.current!.getBoundingClientRect().right - SIDE - x;
  /** أول لمسة أو دخول: الجزء الذي تحت المؤشر فعلًا، فيلف مكانه */
  const grab = (d: number) => {
    const s = st.current;
    let x = d + s.to, i = 0;
    for (; i < N - 1; i++) {
      const wide = wideAt(s.p[i]) + GAP;
      if (x < wide) break;
      x -= wide;
    }
    s.from = { d, f: i + Math.max(0, Math.min(0.98, x / openW)) };
  };
  /** من نقطة الدخول إلى طرفي الرف تتوزع بقية الأجزاء، والصف يتمرر ليبقى الجزء المواجه تحت المؤشر */
  const pass = (d: number) => {
    const { from } = st.current;
    if (!from) return;
    const f = Math.max(0, Math.min(N - 0.02, d < from.d ? from.f * Math.max(0, d) / Math.max(1, from.d) : from.f + (N - from.f) * (d - from.d) / Math.max(1, view - from.d)));
    const i = Math.floor(f);
    face(i, i * step + (f - i) * openW - d);
  };
  const enter = (i: number) => { window.dispatchEvent(new CustomEvent(JUZ_EVENT, { detail: i })); };

  useEffect(() => { draw.current(); }, [spineW, faceW, height]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!row.current?.contains(e.target as Node)) { st.current.from = null; if (st.current.on >= 0) face(-1, 0); } };
    window.addEventListener('pointerdown', away);
    return () => { window.removeEventListener('pointerdown', away); cancelAnimationFrame(st.current.raf); st.current.raf = 0; };
  }, [height, width]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={row} dir="ltr" role="group" aria-label="أجزاء القرآن" className="absolute isolate cursor-pointer select-none"
      style={{ left, width, top: bottom - height, height, touchAction: 'none', clipPath: 'inset(-60px 0 -24px)' }}
      onPointerDown={(e) => {
        const s = st.current, was = s.on, d = dist(e.clientX), touch = e.pointerType !== 'mouse';
        if (touch || !s.from) { grab(d); pass(d); }
        s.enter = !touch || s.on === was;
      }}
      onPointerMove={(e) => {
        const s = st.current, was = s.on, d = dist(e.clientX), touch = e.pointerType !== 'mouse';
        if (touch && !e.buttons) return;
        if (!s.from) grab(d);
        pass(d);
        if (s.on !== was) s.enter = !touch;
      }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') { st.current.from = null; face(-1, 0); } }}
      onWheel={(e) => {
        const s = st.current, d = dist(e.clientX);
        s.to = Math.max(0, Math.min(step * N - GAP + more - view, s.to + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY)));
        grab(d); pass(d);
      }}
      onClick={(e) => { const s = st.current; if (e.detail > 0 && s.enter && s.on >= 0) enter(s.on); }}>
      {JUZ_NAMES.map((name, i) => (
        <div key={i} className="absolute top-0 h-full" style={{ right: SIDE, width: spineW, transformOrigin: '100% 100%' }}>
          <button type="button" aria-label={name} className="aan-bk block w-full h-full cursor-pointer focus:outline-none" style={{ '--d': `${0.09 + i * 0.022}s` } as React.CSSProperties}
            onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) { row.current!.scrollLeft = 0; face(i, i * step + openW / 2 - view / 2); } }} onClick={(e) => { if (e.detail === 0) enter(i); }}>
            {/* ظل الكتاب على سطح الرف */}
            <span data-cast="" aria-hidden="true" className="absolute right-0 bottom-0 h-[2px]" style={{ zIndex: -1, width: spineW, boxShadow: '0 2px 2px rgba(0,0,0,.4), 0 4px 6px rgba(0,0,0,.36)' }} />
            {/* السطح العلوي: الورق بين الدفتين */}
            <span data-top="" aria-hidden="true" className="absolute right-0" style={{ width: faceW, height: spineW, bottom: '100%', transformOrigin: '100% 100%', transform: `matrix(0, ${TILT}, -1, 0, ${-spineW}, 0)`,
              background: 'linear-gradient(270deg,rgba(0,0,0,0) 10%,rgba(40,34,26,.3)),linear-gradient(180deg,#8d8a84,rgba(141,138,132,0) 9%,rgba(141,138,132,0) 91%,#6f6c67),linear-gradient(270deg,#e9e7e2 5%,rgba(233,231,226,0) 5%),repeating-linear-gradient(180deg,#faf8f2 0 1.6px,#cfcabd 1.6px 2.4px)' }} />
            <span data-face="" className="absolute right-0 top-0 h-full overflow-hidden rounded-b-[2px]" style={{ width: faceW, transformOrigin: '100% 100%', visibility: 'hidden' }}>
              <JuzFace i={i} w={faceW} />
              <span aria-hidden="true" className="absolute inset-0 bg-[#0d0a08]" style={{ opacity: 0 }} />
            </span>
            <span data-spine="" aria-hidden="true" className="absolute right-0 top-0 w-full h-full" style={{ transformOrigin: '100% 100%' }}>
              <img src={spine} alt="" draggable={false} className="absolute inset-0 w-full h-full max-w-none" />
              {/* استدارة الكعب */}
              <span className="absolute inset-0" style={{ background: 'linear-gradient(90deg,rgba(0,0,0,.3),rgba(0,0,0,.05) 26%,rgba(0,0,0,0) 55%,rgba(0,0,0,.18))' }} />
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
