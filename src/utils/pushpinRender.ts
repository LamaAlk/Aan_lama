/**
 * A push-pin made the way Lama drew it: one half-profile (cap, waisted neck, domed base, needle)
 * turned around its own axis (a lathe), then lit and seen from above at any lean.
 * Each look (colour, lean, size) is drawn once by ray-marching the solid of revolution on a small
 * canvas — with its own soft shadow cast on the board — and kept.
 */

/** The half-profile, in the units of her drawing (height 1497 from the top of the cap to the
 *  needle's point; radius from the axis). y runs down from the top of the cap. */
const H = 1497;
const NEEDLE_TOP = 945; // where the needle leaves the base
const radiusAt = (y: number): number => {
  if (y < 0 || y > H) return -1;
  if (y < 22) return 268 + 22 * Math.sqrt(Math.max(0, 1 - ((22 - y) / 22) ** 2)); // the cap's rounded top edge
  if (y < 187) {
    const t = (y - 22) / 165;
    return 150 + 140 * Math.sqrt(Math.max(0, 1 - t * t)); // the cap's curved underside
  }
  if (y < 692) {
    // the neck, flaring a touch at both ends
    const e = Math.min(y - 187, 692 - y);
    return 145 + Math.max(0, 12 - e) * 0.6;
  }
  if (y < 917) {
    const t = (y - 692) / 225;
    return 150 + 245 * Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)); // the domed base
  }
  if (y < NEEDLE_TOP) {
    const t = (y - 917) / (NEEDLE_TOP - 917);
    return 395 - 30 * t * t; // the base's rounded bottom edge
  }
  if (y < 1370) return 38 - 8 * ((y - NEEDLE_TOP) / (1370 - NEEDLE_TOP)); // the needle
  return 30 * (1 - (y - 1370) / (H - 1370)); // its point
};

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const hexRgb = (hex: string): V3 => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const cache = new Map<string, string>();

/**
 * Draw a pin. `tilt` (radians) is how far its axis leans from straight up out of the board;
 * `angle` (radians, screen) is which way it leans; `px` is how many screen pixels one cap-width
 * (580 units) spans. The needle's point sits in the middle of the returned square image of side
 * `box` px.
 */
export const renderPushpin = (color: string, tilt: number, angle: number, px = 18, box = 96): string => {
  const tq = Math.round(tilt * 20) / 20;
  const aq = Math.round(angle / (Math.PI / 18)) * (Math.PI / 18);
  const key = `${color}|${tq}|${aq.toFixed(3)}|${px}|${box}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const DPR = 2;
  const N = box * DPR;
  const scale = (px * DPR) / 580; // canvas pixels per unit
  const axis: V3 = [Math.sin(tq) * Math.cos(aq), Math.sin(tq) * Math.sin(aq), Math.cos(tq)];

  // signed-distance-like value to the solid (negative inside)
  const f = (p: V3) => {
    const h = dot(p, axis); // height from the needle's point along the axis
    const rad = Math.hypot(p[0] - h * axis[0], p[1] - h * axis[1], p[2] - h * axis[2]);
    if (h < 0) return Math.max(-h, rad - 30);
    if (h > H) return Math.max(h - H, rad - 290);
    return rad - radiusAt(H - h);
  };
  const march = (o: V3, d: V3, tMax: number): number => {
    let t = 0;
    for (let i = 0; i < 140 && t < tMax; i++) {
      const p: V3 = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
      const v = f(p);
      if (v < 1.2) return t;
      t += Math.max(v * 0.55, 2.5);
    }
    return -1;
  };

  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const pin = ctx.createImageData(N, N);
  const shadow = ctx.createImageData(N, N);
  const base = hexRgb(color);
  const steel: V3 = [176, 182, 188];
  const L = norm([-0.45, -0.55, 0.72]); // light from the top-left, above the board
  const toLight: V3 = L;
  const zTop = H + 400;

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const X = (i - N / 2 + 0.5) / scale;
      const Y = (j - N / 2 + 0.5) / scale;
      const k = (j * N + i) * 4;
      // the pin, seen straight from above
      const t = march([X, Y, zTop], [0, 0, -1], zTop + 600);
      if (t >= 0) {
        const p: V3 = [X, Y, zTop - t];
        const e = 2.5;
        const n = norm([
          f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]),
          f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]),
          f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e]),
        ]);
        const h = dot(p, axis);
        const metal = H - h > NEEDLE_TOP;
        const col = metal ? steel : base;
        const diff = Math.max(0, dot(n, L));
        const half = norm([L[0], L[1], L[2] + 1]);
        // a soft, light shine; the steel shines a bit more
        const spec = Math.pow(Math.max(0, dot(n, half)), metal ? 60 : 28) * (metal ? 0.7 : 0.32);
        const rim = Math.pow(1 - Math.max(0, n[2]), 3) * 0.18; // edges turning away darken
        for (let ch = 0; ch < 3; ch++) {
          const v = col[ch] * (0.32 + 0.78 * diff - rim) + 255 * spec;
          pin.data[k + ch] = Math.max(0, Math.min(255, v));
        }
        pin.data[k + 3] = 255;
      } else {
        // the board here: is the pin between it and the light?
        const s = march([X, Y, 0.5], toLight, H * 1.6);
        if (s >= 0) shadow.data[k + 3] = 255;
      }
    }
  }

  // soft shadow first, then the pin over it
  const tmp = document.createElement('canvas');
  tmp.width = N;
  tmp.height = N;
  tmp.getContext('2d')?.putImageData(shadow, 0, 0);
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.filter = `blur(${2.2 * DPR}px)`;
  ctx.drawImage(tmp, 0, 0);
  ctx.restore();
  const tmp2 = document.createElement('canvas');
  tmp2.width = N;
  tmp2.height = N;
  tmp2.getContext('2d')?.putImageData(pin, 0, 0);
  // a hair of blur to smooth the edges
  ctx.filter = 'blur(0.35px)';
  ctx.drawImage(tmp2, 0, 0);
  ctx.filter = 'none';

  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
};
