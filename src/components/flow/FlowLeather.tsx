/**
 * جلد الغلاف: خامتان (أسود وبني) وصفيحة جلد لينة.
 * الصفيحة شرائح متداخلة من الكعب إلى الطرف. الزوايا تُحسب مرة واحدة ثم يحركها المتصفح (transform وopacity فقط)،
 * فلا كود يعمل مع كل إطار.
 */
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import './flow-leather.css';
import blackLeather from '../../assets/flow/leather-black.webp';
import brownLeather from '../../assets/flow/leather-brown.webp';
import blackPanel from '../../assets/flow/panel-black.webp';
import brownPanel from '../../assets/flow/panel-brown.webp';
import coverRelief from '../../assets/flow/cover-relief.webp';
import recess from '../../assets/flow/recess.webp';
import recessSlim from '../../assets/flow/recess-slim.webp';
import whiteLeather from '../../assets/flow/leather-white.webp';
import whitePanel from '../../assets/flow/panel-white.webp';

export const LEATHER_BLACK = '#1b1a1c', LEATHER_BROWN = '#5a321d', LEATHER_WHITE = '#fbfbfa';
/** الثلاثة من جلد واحد بالبنية نفسها. img: صورة وجهه كاملة. الباطن: inside لونه وpanel بلاطة حبيباته. light: فاتح، فيخف حرق حوافه وظله */
export const LEATHERS: Record<string, { name: string; img: string; inside: string; panel: string; light?: boolean }> = {
  [LEATHER_BLACK]: { name: 'جلد أسود', img: blackLeather, inside: '#262321', panel: blackPanel },
  [LEATHER_BROWN]: { name: 'جلد بني', img: brownLeather, inside: '#623a23', panel: brownPanel },
  [LEATHER_WHITE]: { name: 'جلد أبيض', img: whiteLeather, inside: '#f8f8f7', panel: whitePanel, light: true },
};
/** بلاطة حبيبات الباطن بالبكسل: أكبر = حبيبات أكبر */
const GRAIN = 92;

/** مجسم الغلاف (بطانة، مفصل، كعب بأضلاع، حواف محروقة): ضوء وظل شفاف فوق أي خامة */
export const COVER_RELIEF = `url(${coverRelief})`;
/** حرق حواف قطعة جلد: يغمق عند الطرف ويتلاشى للداخل */
const burn = (px: number, a: number, c = '20,9,4') => ['90deg', '180deg'].map((d) =>
  `linear-gradient(${d},rgba(${c},${a}),rgba(${c},${a * 0.45}) ${px * 0.3}px,rgba(${c},0) ${px}px,rgba(${c},0) calc(100% - ${px}px),rgba(${c},${a * 0.45}) calc(100% - ${px * 0.3}px),rgba(${c},${a}))`).join(',');
const EDGE = burn(20, 0.78), EDGE_LIGHT = burn(20, 0.16, '90,90,90');
const edgeOf = (color: string) => (LEATHERS[color]?.light ? EDGE_LIGHT : EDGE);

/** وجه الجلد للخلفيات، أو null إن لم يكن اللون جلدًا */
export const leatherOutside = (color: string): React.CSSProperties | null => {
  const l = LEATHERS[color];
  return l ? { backgroundColor: color, backgroundImage: `url(${l.img})`, backgroundSize: 'cover', backgroundPosition: 'center' } : null;
};
/** اللسان من برا: نفس الخامة بحواف محروقة */
export const leatherFlap = (color: string): React.CSSProperties | null => {
  const l = LEATHERS[color];
  return l ? { backgroundColor: color, backgroundImage: `${edgeOf(color)},url(${l.img})`, backgroundSize: 'auto,auto,cover', backgroundPosition: '0 0,0 0,center' } : null;
};
/** باطن الجلد: مطفي بحبيبات ناعمة وحواف محروقة */
export const leatherInside = (color: string): React.CSSProperties | null => {
  const l = LEATHERS[color];
  return l ? { backgroundColor: l.inside, backgroundImage: `${edgeOf(color)},url(${l.panel})`, backgroundSize: `auto,auto,${GRAIN}px` } : null;
};

/** تجويف مضغوط في الجلد يملأ أباه، على أي مقاس. slim: بارتفاع ٢٠ للقوائم المنسدلة */
export const LeatherRecess = ({ slim, light }: { slim?: boolean; light?: boolean }) => (
  <div aria-hidden="true" className="absolute pointer-events-none" style={{ inset: -6, opacity: light ? 0.55 : 1, borderStyle: 'solid', borderColor: 'transparent', borderWidth: slim ? '16px 28px' : 28, borderImage: slim ? `url(${recessSlim}) 48 84 fill / 16px 28px stretch` : `url(${recess}) 84 fill / 28px stretch` }} />
);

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
