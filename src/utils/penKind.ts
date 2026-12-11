/**
 * The notebook's brushes: an ordinary pen, a chalk pen and ten Arabic calligraphy hands.
 * Each has a number (the brushes dial shows only numbers) and draws itself segment by segment.
 */
export type PenKind =
  | 'plain'
  | 'chalk'
  | 'naskh'
  | 'naskh2'
  | 'diwani'
  | 'diwani2'
  | 'diwani3'
  | 'farisi'
  | 'thuluth'
  | 'shadow'
  | 'dashed'
  | 'dotted2';

/** In dial order: the number each one wears. */
export const PEN_KINDS: PenKind[] = [
  'plain',
  'chalk',
  'naskh',
  'naskh2',
  'diwani',
  'diwani2',
  'diwani3',
  'farisi',
  'thuluth',
  'shadow',
  'dashed',
  'dotted2',
];

/** The name of each brush — for screen readers and hover only; the dial itself shows numbers. */
export const PEN_NAMES: Record<PenKind, string> = {
  plain: 'قلم عادي',
  chalk: 'قلم طباشيري',
  naskh: 'خط النسخ',
  naskh2: 'خط النسخ ٢',
  diwani: 'الخط الديواني',
  diwani2: 'الخط الديواني ٢',
  diwani3: 'الخط الديواني ٣',
  farisi: 'الخط الفارسي',
  thuluth: 'خط الثلث',
  shadow: 'خط الظل',
  dashed: 'خط رسومي متقطع',
  dotted2: 'خط نقطي مزدوج',
};

const KEY = 'RAQIM_PEN_KIND_V1';

export const getPenKind = (): PenKind => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'arabic') return 'naskh'; // the first Arabic pen became «خط النسخ»
    return (PEN_KINDS as string[]).includes(v || '') ? (v as PenKind) : 'plain';
  } catch {
    return 'plain';
  }
};
export const setPenKind = (k: PenKind) => {
  try {
    localStorage.setItem(KEY, k);
  } catch {
    /* storage unavailable */
  }
};

/** A flat nib: its width across the slant, and the slant. */
const NIBS: Partial<Record<PenKind, { w: number; deg: number }>> = {
  naskh: { w: 9, deg: -55 },
  naskh2: { w: 6, deg: -38 },
  diwani: { w: 10, deg: -22 },
  diwani2: { w: 7, deg: -14 },
  diwani3: { w: 13, deg: -30 },
  farisi: { w: 9, deg: -72 },
  thuluth: { w: 12, deg: -45 },
  shadow: { w: 4, deg: -50 },
};

const flatNib = (
  ctx: CanvasRenderingContext2D,
  color: string,
  nib: { w: number; deg: number },
  x0: number,
  y0: number,
  x1: number,
  y1: number
) => {
  const a = (nib.deg * Math.PI) / 180;
  const nx = (Math.cos(a) * nib.w) / 2;
  const ny = (Math.sin(a) * nib.w) / 2;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0 + nx, y0 + ny);
  ctx.lineTo(x1 + nx, y1 + ny);
  ctx.lineTo(x1 - nx, y1 - ny);
  ctx.lineTo(x0 - nx, y0 - ny);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
};

/** How far along the stroke we are — the dashed and dotted brushes keep their rhythm across segments. */
let travelled = 0;
let lastDot = -1;
export const resetPenTravel = () => {
  travelled = 0;
  lastDot = -1;
};

/** Draw one stroke segment of the given pen on a canvas context. */
export const strokeSegment = (
  ctx: CanvasRenderingContext2D,
  kind: PenKind,
  color: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) => {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const len = Math.hypot(x1 - x0, y1 - y0);
  const nib = NIBS[kind];
  if (kind === 'shadow') {
    // a pale shadow laid down beside a fine nib line
    ctx.globalAlpha = 0.3;
    flatNib(ctx, color, { w: 8, deg: -50 }, x0 + 3, y0 + 4, x1 + 3, y1 + 4);
    ctx.globalAlpha = 1;
    flatNib(ctx, color, nib!, x0, y0, x1, y1);
  } else if (nib) {
    flatNib(ctx, color, nib, x0, y0, x1, y1);
  } else if (kind === 'chalk') {
    // a soft powdery line: scattered specks along the way
    ctx.fillStyle = color;
    const steps = Math.max(1, Math.ceil(len / 1.2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      for (let k = 0; k < 5; k++) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * 3.6;
        ctx.globalAlpha = 0.25 + Math.random() * 0.4;
        const s = 0.7 + Math.random() * 1.2;
        ctx.fillRect(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, s, s);
      }
    }
  } else if (kind === 'dashed') {
    // a line of dashes: 8 on, 6 off
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'butt';
    const PERIOD = 14;
    const ON = 8;
    const steps = Math.max(1, Math.ceil(len));
    for (let i = 0; i < steps; i++) {
      const d = travelled + i;
      if (d % PERIOD >= ON) continue;
      const ta = i / steps;
      const tb = (i + 1) / steps;
      ctx.beginPath();
      ctx.moveTo(x0 + (x1 - x0) * ta, y0 + (y1 - y0) * ta);
      ctx.lineTo(x0 + (x1 - x0) * tb, y0 + (y1 - y0) * tb);
      ctx.stroke();
    }
    travelled += len;
  } else if (kind === 'dotted2') {
    // two rows of dots running side by side
    ctx.fillStyle = color;
    const nx = len ? -(y1 - y0) / len : 0;
    const ny = len ? (x1 - x0) / len : 1;
    const PERIOD = 6;
    const steps = Math.max(1, Math.ceil(len));
    for (let i = 0; i < steps; i++) {
      const slot = Math.floor((travelled + i) / PERIOD);
      if (slot === lastDot) continue;
      lastDot = slot;
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      for (const s of [-3, 3]) {
        ctx.beginPath();
        ctx.arc(cx + nx * s, cy + ny * s, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    travelled += len;
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
};

/** A little S-shaped stroke in a brush — what the legend shows beside each number. */
export const drawPenPreview = (ctx: CanvasRenderingContext2D, kind: PenKind, color: string, w: number, h: number) => {
  resetPenTravel();
  let px = 6;
  let py = h * 0.62;
  const N = 48;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const x = 6 + (w - 12) * t;
    const y = h * 0.5 + Math.sin(t * Math.PI * 2) * h * 0.16 + (0.5 - t) * h * 0.12;
    strokeSegment(ctx, kind, color, px, py, x, y);
    px = x;
    py = y;
  }
  resetPenTravel();
};
