// قاعدة أي ورقة: الخلفية صورة ورق حقيقية، والتسطير فيكتور يُرسم فوقها.
// القصّة ليّنة غير حادة (حافة متعرجة قليلًا بزوايا مدوّرة)، وبعض الأوراق فيها ثنية في الطرف.
import { trackPromise } from './loadProgress';

export const PAPER_BACKGROUNDS = [
  './mastoor/paper/paper_cream.jpg',
  './mastoor/paper/paper_antique.jpg',
  './mastoor/paper/paper_white.jpg',
  './mastoor/paper/paper_speckled.jpg',
];

const bgCache = new Map<string, Promise<HTMLImageElement | null>>();
const bgReady = new Map<string, HTMLImageElement>();

export function loadPaperBackground(url: string): Promise<HTMLImageElement | null> {
  const hit = bgCache.get(url);
  if (hit) return hit;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      bgReady.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  bgCache.set(url, p);
  trackPromise(p);
  return p;
}

/** الصورة إن كانت محمّلة مسبقًا (لرسم فوري بدون انتظار) */
export function paperBackgroundIfReady(url: string): HTMLImageElement | null {
  return bgReady.get(url) ?? null;
}

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface PaperPaintOptions {
  bg: HTMLImageElement | null;
  /** جهة الكعب (ظل التجليد): 'left' عند x=0 أو 'right' عند x=w */
  gutter: 'left' | 'right' | null;
  gutterWidth?: number;
  seed: number;
  /** حافة ليّنة بقصة غير حادة (تتطلب alphaTest في الخامة) */
  softEdge: boolean;
  /** ثنية في الزاوية السفلية الخارجية */
  fold: 'left' | 'right' | null;
}

/**
 * يرسم أساس الورقة ويعيد دالة إنهاء.
 * بين النداءين ارسمي التسطير والنص (يُقصّان داخل حدود الورقة)، ثم استدعي الإنهاء ليرسم الثنية.
 */
export function paintPaperBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  o: PaperPaintOptions
): () => void {
  const rnd = seeded(o.seed);
  const foldSize = Math.round(Math.min(w, h) * (0.07 + rnd() * 0.04));
  ctx.clearRect(0, 0, w, h);
  ctx.save();

  if (o.softEdge) {
    // حافة متعرجة بدقة شعرة مع زوايا مدوّرة — قصة يدوية لا قصّ آلي
    const inset = 3;
    const r = 9;
    const amp = 1.4;
    const step = 14;
    const pts: [number, number][] = [];
    const edge = (x0: number, y0: number, x1: number, y1: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(2, Math.round(len / step));
      const nx = -(y1 - y0) / len;
      const ny = (x1 - x0) / len;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const j = (rnd() - 0.5) * 2 * amp;
        pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
      }
    };
    const L = inset, T = inset, R = w - inset, B = h - inset;
    const cut = o.fold;
    // الزاوية المثنية تُقصّ قطريًا
    const brX = cut === 'right' ? R - foldSize : R - r;
    const blX = cut === 'left' ? L + foldSize : L + r;
    const brY = cut === 'right' ? B - foldSize : B - r;
    const blY = cut === 'left' ? B - foldSize : B - r;
    edge(L + r, T, R - r, T);
    edge(R, T + r, R, brY);
    if (cut === 'right') edge(R, brY, R - foldSize, B);
    edge(brX, B, blX, B);
    if (cut === 'left') edge(L + foldSize, B, L, blY);
    edge(L, blY, L, T + r);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    // الانتقال بين الأضلاع يقطع الزاوية قطعًا صغيرًا فلا تبقى حادة
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.clip();
  }

  if (o.bg) {
    // تغطية كاملة مع الحفاظ على النسبة
    const s = Math.max(w / o.bg.naturalWidth, h / o.bg.naturalHeight);
    const dw = o.bg.naturalWidth * s;
    const dh = o.bg.naturalHeight * s;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(o.bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#F4EFE4';
    ctx.fillRect(0, 0, w, h);
  }

  if (o.gutter) {
    const gw = o.gutterWidth ?? Math.round(w * 0.13);
    const g =
      o.gutter === 'left' ? ctx.createLinearGradient(0, 0, gw, 0) : ctx.createLinearGradient(w, 0, w - gw, 0);
    g.addColorStop(0, 'rgba(26, 18, 10, 0.38)');
    g.addColorStop(0.18, 'rgba(34, 24, 14, 0.2)');
    g.addColorStop(0.46, 'rgba(42, 30, 18, 0.07)');
    g.addColorStop(1, 'rgba(42, 30, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(o.gutter === 'left' ? 0 : w - gw, 0, gw, h);
  }

  return () => {
    ctx.restore();
    if (!o.fold || !o.softEdge) return;
    // الجزء المثني: مثلث ظهر الورقة مقلوب فوق الزاوية مع ظل ناعم تحته
    const inset = 3;
    const B = h - inset;
    const X = o.fold === 'right' ? w - inset : inset;
    const dir = o.fold === 'right' ? -1 : 1;
    const a: [number, number] = [X, B - foldSize];
    const b: [number, number] = [X + dir * foldSize, B];
    const c: [number, number] = [X + dir * foldSize, B - foldSize];
    const tri = () => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.closePath();
    };
    // ظل ناعم تحت الجزء المثني
    ctx.save();
    ctx.shadowColor = 'rgba(40, 28, 14, 0.34)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = dir * 2.5;
    ctx.shadowOffsetY = -2.5;
    tri();
    ctx.fillStyle = '#E6DECD';
    ctx.fill();
    ctx.restore();
    // ظهر الورقة: نفس صورة الورق أغمق قليلًا، مع تدرّج من خط الثني
    ctx.save();
    tri();
    ctx.clip();
    if (o.bg) {
      const s = Math.max(w / o.bg.naturalWidth, h / o.bg.naturalHeight);
      ctx.drawImage(o.bg, (w - o.bg.naturalWidth * s) / 2, (h - o.bg.naturalHeight * s) / 2, o.bg.naturalWidth * s, o.bg.naturalHeight * s);
    }
    const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const fg = ctx.createLinearGradient(mid[0], mid[1], c[0], c[1]);
    fg.addColorStop(0, 'rgba(255, 252, 244, 0.28)');
    fg.addColorStop(0.35, 'rgba(120, 100, 70, 0.06)');
    fg.addColorStop(1, 'rgba(90, 72, 48, 0.2)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    // خط الثني
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.restore();
  };
}

/** مسار مستطيل بقصة ليّنة (حواف متعرجة بدقة شعرة وزوايا مقطوعة قطعًا صغيرًا) — يُبنى فقط ولا يُرسم */
export function softPaperPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pw: number,
  ph: number,
  seed: number
) {
  const rnd = seeded(seed);
  const r = Math.min(pw, ph) * 0.012 + 2;
  const amp = Math.max(0.6, Math.min(pw, ph) * 0.0022);
  const step = Math.max(6, Math.min(pw, ph) * 0.02);
  const pts: [number, number][] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(len / step));
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const j = (rnd() - 0.5) * 2 * amp;
      pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
    }
  };
  const L = x, T = y, R = x + pw, B = y + ph;
  edge(L + r, T, R - r, T);
  edge(R, T + r, R, B - r);
  edge(R - r, B, L + r, B);
  edge(L, B - r, L, T + r);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/**
 * تعتيق ورق الكتب القديمة (روح مكتبات القلاع): أطراف محروقة الدفء، بقع شاي، ونمش أرشيفي.
 * يُرسم بالضرب (multiply) فوق صورة الورق وتحت التسطير.
 */
export function agePaper(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const rnd = seeded(seed * 7919 + 13);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';

  // عتمة دافئة تزداد نحو الأطراف
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  vg.addColorStop(0, 'rgba(255, 255, 255, 0)');
  vg.addColorStop(0.7, 'rgba(196, 160, 112, 0.22)');
  vg.addColorStop(1, 'rgba(120, 78, 36, 0.48)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  // حواف أغمق قليلًا (ورق عتيق لمسته الأيدي)
  const ew = Math.min(w, h) * 0.05;
  const edges: [number, number, number, number, number, number, number, number][] = [
    [0, 0, ew, 0, 0, 0, ew, h],
    [w, 0, w - ew, 0, w - ew, 0, ew, h],
    [0, 0, 0, ew, 0, 0, w, ew],
    [0, h, 0, h - ew, 0, h - ew, w, ew],
  ];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(110, 70, 30, 0.3)');
    g.addColorStop(1, 'rgba(110, 70, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }

  // بقع شاي دائرية بحافة أغمق
  const stains = 1 + Math.floor(rnd() * 2);
  for (let i = 0; i < stains; i++) {
    const cx = (rnd() < 0.5 ? 0.12 + rnd() * 0.22 : 0.66 + rnd() * 0.22) * w;
    const cy = (0.12 + rnd() * 0.76) * h;
    const r = Math.min(w, h) * (0.06 + rnd() * 0.08);
    const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    g.addColorStop(0, 'rgba(176, 128, 66, 0.06)');
    g.addColorStop(0.82, 'rgba(160, 110, 50, 0.1)');
    g.addColorStop(0.95, 'rgba(130, 84, 34, 0.14)');
    g.addColorStop(1, 'rgba(130, 84, 34, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // نمش أرشيفي
  for (let i = 0; i < 26; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 0.8 + rnd() * Math.min(w, h) * 0.004;
    ctx.fillStyle = `rgba(138, 92, 44, ${0.08 + rnd() * 0.14})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
