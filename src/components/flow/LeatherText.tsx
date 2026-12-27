/**
 * كتابة بارزة من الجلد، تُرسم برمجيًا لأي اسم بخط أميري، من أسفل لأعلى:
 * أثر الحرق على الجلد، ثم قاعدة متفحمة أوسع من الحرف، ثم ظل الحرف عليها، ثم الحرف: أطرافه محروقة سوداء
 * وسطحه أبيض راح منه لون الجلد. منتظمة على كل الحروف وبالأبيض والأسود فقط، والضوء من جهة ضوء السبحة.
 */
import React, { useEffect, useState } from 'react';
import './flow-arrive.css';

type RGB = [number, number, number];
const WHITE: RGB = [246, 243, 237], BLACK: RGB = [7, 6, 5];

export interface Branded { url: string; w: number; h: number; pad: number }
const FONT = "'Amiri', serif";
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** تنعيم بثلاث تمريرات متوسط (Safari لا يدعم ctx.filter) */
function blur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.max(1, Math.round(sigma * 0.95));
  let a = src, b = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, n: number, m: number, step: number, row: number) => {
    for (let j = 0; j < m; j++) {
      const o = j * row;
      let sum = 0;
      for (let i = 0; i <= r && i < n; i++) sum += from[o + i * step];
      for (let i = 0; i < n; i++) {
        to[o + i * step] = sum / (2 * r + 1);
        if (i + r + 1 < n) sum += from[o + (i + r + 1) * step];
        if (i - r >= 0) sum -= from[o + (i - r) * step];
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    pass(a, b, w, h, 1, w);
    const c = a === src ? new Float32Array(src.length) : a;
    pass(b, c, h, w, w, 1);
    a = c;
  }
  return a;
}

/** ضجيج ناعم ثابت البذرة */
function noise(seed: number) {
  const at = (x: number, y: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const one = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v);
    return (at(xi, yi) * (1 - p) + at(xi + 1, yi) * p) * (1 - q) + (at(xi, yi + 1) * (1 - p) + at(xi + 1, yi + 1) * p) * q;
  };
  return (x: number, y: number) => one(x, y) * 0.55 + one(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + one(x * 4.3 + 1, y * 4.3 + 9) * 0.17;
}

/** أسطر الاسم بعرض محدد، ثلاثة على الأكثر */
function wrap(c: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.length - 1;
    if (last >= 0 && c.measureText(`${lines[last]} ${word}`).width <= max) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  const cut = (l: string, more: boolean) => {
    if (!more && c.measureText(l).width <= max) return l;
    let s = l;
    while (s.length > 1 && c.measureText(`${s}…`).width > max) s = s.slice(0, -1);
    return `${s.trim()}…`;
  };
  return lines.slice(0, 3).map((l, i) => cut(l, i === 2 && lines.length > 3));
}

function draw(text: string, size: number, width: number, light: boolean, align: 'center' | 'right'): Branded | null {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  // كثافة الرسم: الخط الصغير أدق ليبقى عمقه واضحًا
  const S = size < 16 ? 6 : 3;
  const F = size * S, pad = Math.ceil(F * 0.5), lead = F * 1.35, font = `700 ${F}px ${FONT}`;
  c.font = font;
  const lines = wrap(c, text, width * S);
  if (!lines.length) return null;
  const tw = Math.ceil(Math.max(...lines.map((l) => c.measureText(l).width)));
  const w = canvas.width = tw + pad * 2, h = canvas.height = Math.ceil(lead * lines.length + pad * 1.2);
  c.font = font; c.direction = 'rtl'; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.fillStyle = c.strokeStyle = '#000'; c.lineWidth = F * (S > 3 ? 0.075 : 0.05); c.lineJoin = 'round';
  lines.forEach((l, i) => { const x = align === 'center' ? w / 2 : w - pad, y = pad * 0.6 + lead * i + F * 0.92; c.fillText(l, x, y); c.strokeText(l, x, y); });
  const img = c.getImageData(0, 0, w, h), px = img.data, n = w * h, M = new Float32Array(n);
  for (let i = 0; i < n; i++) M[i] = px[i * 4 + 3] / 255;

  const grain = noise(7);
  const b0 = blur(M, w, h, F * 0.024), b2 = blur(M, w, h, F * 0.04), near = blur(M, w, h, F * 0.06), far = blur(M, w, h, F * 0.17);
  const H = new Float32Array(n), up = F * 0.17, step = F * 0.05;
  const base = new Float32Array(n);
  for (let i = 0; i < n; i++) { base[i] = smooth(0.04, 0.62, near[i]); H[i] = up * (b0[i] * 0.5 + b2[i] * 0.5); }
  const L = [-0.3, -0.74, 0.6], drop = Math.max(1, Math.round(F * 0.05)), dx = Math.max(1, Math.round(F * 0.02));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, m = M[i];
    let a = 0, r = 0, g = 0, b = 0;
    const over = (col: RGB, k: number) => { const q = clamp(k); r = col[0] * q + r * (1 - q); g = col[1] * q + g * (1 - q); b = col[2] * q + b * (1 - q); a = q + a * (1 - q); };
    over(BLACK, clamp(far[i] * 2) * (light ? 0.14 : 0.46));
    over(BLACK, base[i] * (light ? 0.55 : 0.9));
    // حافة القاعدة المتفحمة تلتقط ضوءًا خفيفًا من أسفل، فتبان طبقة تحت الحرف
    if (y >= 2) over(WHITE, Math.max(0, base[i - 2 * w] - base[i]) * (light ? 0.3 : 0.2));
    if (y >= drop && x >= dx) over(BLACK, b2[i - drop * w - dx] * 0.9);
    if (m > 0) {
      const top = smooth(0.62, 0.93, b0[i]), k = 0.92 + 0.26 * (grain(x / step, y / step) - 0.5);
      over([0, 1, 2].map((q) => BLACK[q] * (1 - top) + WHITE[q] * k * top) as RGB, m);
    }
    // ضوء المجسم
    const xl = x ? i - 1 : i, xr = x < w - 1 ? i + 1 : i, yu = y ? i - w : i, yd = y < h - 1 ? i + w : i;
    const gx = (H[xr] - H[xl]) / 2, gy = (H[yd] - H[yu]) / 2, e = (-gx * L[0] - gy * L[1] + L[2]) / Math.sqrt(gx * gx + gy * gy + 1) / 0.6 - 1;
    if (e > 0) over([255, 255, 255], e * 0.35 * m); else over(BLACK, -e * 0.95 * m);
    const o = i * 4;
    px[o + 3] = a * 255;
    if (a > 0) { px[o] = r / a; px[o + 1] = g / a; px[o + 2] = b / a; }
  }
  c.putImageData(img, 0, 0);
  return { url: canvas.toDataURL(), w: w / S, h: h / S, pad: pad / S };
}

const made = new Map<string, Branded | null>();
let ready = false;
const load = () => document.fonts.load(`700 40px ${FONT}`, 'أبجد ١٢٣').then((f) => { ready = f.length > 0; });
// يُطلب الخط مبكرًا حتى تُرسم الأسماء قبل ما تبدأ حركة الرف
let loading: Promise<unknown> | null = load();
/** الرسم بعد وصول خط أميري؛ وقبله null ويُعرض الاسم نصًا عاديًا */
export function useLeatherText() {
  const [, wake] = useState(0);
  useEffect(() => {
    if (ready) return;
    let on = true;
    (loading ??= load()).then(() => { if (on) wake(1); }, () => { loading = null; });
    return () => { on = false; };
  }, []);
  return (text: string, size: number, width: number, color: string, light: boolean, align: 'center' | 'right' = 'center') => {
    if (!ready) return null;
    const s = Math.round(size * 2) / 2, key = [text, s, Math.round(width), color, light, align].join('|');
    if (!made.has(key)) { if (made.size > 200) made.clear(); made.set(key, draw(text, s, width, light, align)); }
    return made.get(key) ?? null;
  };
}

let ruler: CanvasRenderingContext2D | null = null;
/** أكبر حجم حتى max تتسع به أطول كلمة في العرض بلا قص، ولا ينزل عن min */
export function fitSize(text: string, min: number, max: number, width: number) {
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return min;
  ruler.font = `700 100px ${FONT}`;
  const longest = Math.max(1, ...text.split(/\s+/).map((word) => ruler!.measureText(word).width));
  // الحجم يُقرَّب عند الرسم إلى نصف بكسل
  return Math.max(min, Math.min(max, Math.floor((width / longest) * 200) / 2));
}

/** الاسم على وجه الدفتر، من اليمين */
export function LeatherText({ text, size, width, color, light }: { text: string; size: number; width: number; color: string; light: boolean }) {
  const t = useLeatherText()(text, size, width, color, light, 'right');
  return t ? <img src={t.url} alt={text} draggable={false} className="block max-w-none ml-auto" style={{ width: t.w, height: t.h, marginInlineStart: -t.pad, marginBlock: -t.pad * 0.6 }} /> : <>{text}</>;
}
