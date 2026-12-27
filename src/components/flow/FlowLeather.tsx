/**
 * جلد الغلاف: خامتان (أسود وبني) وصفيحة جلد لينة.
 * الصفيحة شرائح متداخلة من الكعب إلى الطرف. الزوايا تُحسب مرة واحدة ثم يحركها المتصفح (transform وopacity فقط)،
 * فلا كود يعمل مع كل إطار.
 */
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import './flow-leather.css';
import blackLeather from '../../assets/flow/leather-black.webp';
import brownLeather from '../../assets/flow/leather-brown.webp';

export const LEATHER_BLACK = '#1b1a1c', LEATHER_BROWN = '#5a321d';
/** img: وجه الجلد، inside: باطنه */
export const LEATHERS: Record<string, { name: string; img: string; inside: string }> = {
  [LEATHER_BLACK]: { name: 'جلد أسود', img: blackLeather, inside: '#2b2a2d' },
  [LEATHER_BROWN]: { name: 'جلد بني', img: brownLeather, inside: '#6b4128' },
};
/** بلاطة الخامة بالبكسل: أكبر = حبيبات أكبر */
const GRAIN = 230;

/** وجه الجلد للخلفيات، أو null إن لم يكن اللون جلدًا */
export const leatherOutside = (color: string, angle = 170): React.CSSProperties | null => {
  const l = LEATHERS[color];
  return l ? { backgroundColor: color, backgroundImage: `linear-gradient(${angle}deg,rgba(255,244,230,.16),rgba(255,244,230,0) 38%,rgba(0,0,0,.34)),url(${l.img})`, backgroundSize: `auto,${GRAIN}px` } : null;
};
/** باطن الجلد: أملس مطفي */
export const leatherInside = (color: string): React.CSSProperties | null => {
  const l = LEATHERS[color];
  return l ? { backgroundColor: l.inside, backgroundImage: 'linear-gradient(170deg,rgba(255,255,255,.07),rgba(255,255,255,0) 42%,rgba(0,0,0,.28))' } : null;
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (6 * t - 15) + 10); };
/** دفعة تعلو في منتصف الحركة وتنتهي عند طرفيها */
const swell = (x: number) => { const t = clamp(x); return 16 * t * t * (1 - t) * (1 - t); };
/** ارتداد خفيف بعد النزول */
const settle = (x: number) => { const t = clamp(x); return Math.sin(Math.PI * t) * (1 - t) * 1.6; };

export interface SheetMotion {
  /** عرض كل شريحة من الكعب إلى الطرف */
  widths: number[];
  /** زوايا الشرائح بالدرجات عند الزمن t من ٠ إلى ١ */
  angles: (t: number) => number[];
}

/** اللسان: ملفوف نصف لفة حول سماكة الدفتر، ينفك من طرفه أولًا والكعب آخر شيء */
export function flapMotion(width: number, thick: number, from = 0.03, to = 0.42): SheetMotion {
  const F = 7, B = 4, fold = Math.min(width * 0.5, (Math.PI / 2) * thick);
  const widths = [...Array<number>(F).fill(fold / F), ...Array<number>(B).fill((width - fold) / B)];
  return {
    widths,
    angles: (t) => {
      const p = (t - from) / (to - from), q = (t - to + 0.03) / 0.2;
      const roll = Array.from({ length: F }, (_, i) => (180 / F) * (1 - ease(clamp(p) * 1.35 - 0.35 * (1 - i / (F - 1)))));
      const sum = roll.reduce((a, b) => a + b, 0), lag = Math.min(180 - sum, 46 * swell(p)) + 9 * settle(q);
      return [...roll, ...Array.from({ length: B }, (_, i) => (lag * (i + 1)) / ((B * (B + 1)) / 2))];
    },
  };
}

/** الغلاف: ينثني عند الكعب بقوس، ويتأخر طرفه عن اليد، ثم يستقر مسطحًا */
export function coverMotion(width: number, from = 0.3, to = 0.8): SheetMotion {
  const H = 4, B = 8, joint = Math.min(26, width * 0.09);
  const widths = [...Array<number>(H).fill(joint / H), ...Array<number>(B).fill((width - joint) / B)];
  return {
    widths,
    angles: (t) => {
      const p = (t - from) / (to - from), q = (t - to + 0.02) / 0.18, total = 180 * ease(p), soft = swell(p) * 0.72;
      const lag = -Math.min(total, 40 * swell(p * 0.94)) - 5 * settle(q);
      return [...Array.from({ length: H }, (_, i) => total * (i ? soft / (H - 1) : 1 - soft)), ...Array.from({ length: B }, (_, i) => (lag * (i + 1)) / ((B * (B + 1)) / 2))];
    },
  };
}

const FRAMES = 36;
/** الضوء من أعلى اليسار: كم تعتم الشريحة وكم تلمع عند ميلها. المسطح صفر، فيطابق الدفتر الثابت */
const dim = (a: number) => 0.5 * Math.sin((a * Math.PI) / 180) ** 2;
const glow = (a: number) => 0.2 * Math.exp(-(((a - 40) / 25) ** 2)) + 0.13 * Math.exp(-(((a - 140) / 22) ** 2));

export function LeatherSheet({ motion, h, ms, front, back, edge, radius = 10 }: {
  motion: SheetMotion;
  h: number;
  /** مدة الفتح كاملة */
  ms: number;
  /** ما يواجهك والصفيحة ممدودة لليسار، وما خلفه. كلٌ بعرض الصفيحة كاملًا */
  front: React.ReactNode;
  back: React.ReactNode;
  /** لون حافة القص */
  edge: string;
  radius?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { widths, angles } = motion, total = widths.reduce((a, b) => a + b, 0);
  const track = useMemo(() => Array.from({ length: FRAMES + 1 }, (_, f) => angles(f / FRAMES)), [motion]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const opt: KeyframeAnimationOptions = { duration: ms, fill: 'both', easing: 'linear' }, runs: Animation[] = [];
    // ميل الشريحة الكلي = مجموع زوايا ما قبلها
    const lean = track.map((a) => { let s = 0; return a.map((x) => (s += x)); });
    el.querySelectorAll<HTMLElement>('[data-strip]').forEach((s) => {
      const i = Number(s.dataset.strip);
      runs.push(s.animate(track.map((a) => ({ transform: `rotateY(${a[i].toFixed(2)}deg)` })), opt));
      for (const face of Array.from(s.children) as HTMLElement[]) {
        const dark = face.querySelector<HTMLElement>(':scope > .lt-dim'), light = face.querySelector<HTMLElement>(':scope > .lt-glow');
        if (dark) runs.push(dark.animate(lean.map((a) => ({ opacity: dim(a[i]).toFixed(3) })), opt));
        if (light) runs.push(light.animate(lean.map((a) => ({ opacity: glow(a[i]).toFixed(3) })), opt));
      }
    });
    return () => runs.forEach((r) => r.cancel());
  }, [track, ms]);

  const strip = (i: number, at: number): React.ReactNode => {
    const s = widths[i], end = i === widths.length - 1;
    return (
      <div data-strip={i} className="lt-strip" style={{ width: s, right: i ? '100%' : 0 }}>
        {[false, true].map((rear) => (
          <div key={String(rear)} className={rear ? 'lt-face lt-rear' : 'lt-face'}
            style={end ? { borderRadius: rear ? `0 ${radius}px ${radius}px 0` : `${radius}px 0 0 ${radius}px`, [rear ? 'right' : 'left']: 0 } : undefined}>
            <div className="absolute top-0" style={{ position: 'absolute', top: 0, width: total, height: h, left: (rear ? -at : -(total - at - s)) + (end && !rear ? 0 : 0.6) }}>{rear ? back : front}</div>
            <div className="lt-dim" /><div className="lt-glow" />
          </div>
        ))}
        {end ? <div className="lt-edge" style={{ background: edge, top: radius, bottom: radius }} /> : strip(i + 1, at + s)}
      </div>
    );
  };
  return <div ref={root} className="lt-sheet" style={{ width: total, height: h }}>{strip(0, 0)}</div>;
}
