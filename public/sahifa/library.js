/* RAQIM material library («مكتبة الخامات»), as chosen in Blender.
 * Photo materials: her photo is the colour, the BlenderKit material gives the relief. Only the photo
 * settings and the relief size can be changed. Crocodile leathers: only the colour (a picker) and the
 * scale can be changed. The reliefs are drawn here as seamless height maps (white high, black low). */

const N = 512;
const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** seamless value noise, several octaves */
function noise(cells, octaves, seed, stretch = [1, 1]) {
  const out = new Float32Array(N * N); let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const cx = Math.max(1, Math.round(cells * stretch[0] * 2 ** o)), cy = Math.max(1, Math.round(cells * stretch[1] * 2 ** o)), r = rng(seed + o * 101);
    const lat = Float32Array.from({ length: cx * cy }, () => r()), f = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) { const gy = y / N * cy, y0 = Math.floor(gy), ty = f(gy - y0);
      for (let x = 0; x < N; x++) { const gx = x / N * cx, x0 = Math.floor(gx), tx = f(gx - x0);
        const a = lat[(y0 % cy) * cx + x0 % cx], b = lat[(y0 % cy) * cx + (x0 + 1) % cx], c = lat[((y0 + 1) % cy) * cx + x0 % cx], d = lat[((y0 + 1) % cy) * cx + (x0 + 1) % cx];
        out[y * N + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty); } }
    total += amp; amp *= .5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
/** seamless cells: distance to the cell edge (scales, pebbles, tufts) */
function cells(count, seed, squash = [1, 1]) {
  const r = rng(seed), pts = Array.from({ length: count }, () => [r() * N, r() * N]), out = new Float32Array(N * N);
  const G = 32, grid = Array.from({ length: G * G }, () => []);
  pts.forEach((p, i) => grid[Math.floor(p[1] / N * G) * G + Math.floor(p[0] / N * G)].push(i));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let d1 = 1e9, d2 = 1e9; const gx = Math.floor(x / N * G), gy = Math.floor(y / N * G);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const cx = (gx + i + G) % G, cy = (gy + j + G) % G;
      for (const k of grid[cy * G + cx]) { let dx = Math.abs(pts[k][0] - x), dy = Math.abs(pts[k][1] - y); dx = Math.min(dx, N - dx) * squash[0]; dy = Math.min(dy, N - dy) * squash[1];
        const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    }
    out[y * N + x] = d2 - d1;
  }
  let mx = 0; for (const v of out) mx = Math.max(mx, v); for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / (mx * .45));
  return out;
}
const toURL = (h, colorize) => {
  const c = canvas(), g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const [r, gg, b] = colorize ? colorize(h[i], i) : [h[i] * 255, h[i] * 255, h[i] * 255]; img.data.set([r, gg, b, 255], i * 4); }
  g.putImageData(img, 0, 0); return c.toDataURL('image/png');
};
const mix = (...layers) => { const out = new Float32Array(N * N); for (const [h, w] of layers) for (let i = 0; i < out.length; i++) out[i] += h[i] * w; return out; };

const RELIEF = {
  cutpile: () => mix([noise(96, 3, 11), .7], [noise(24, 2, 12), .3]),
  tufted: () => mix([cells(2600, 21), .75], [noise(64, 2, 22), .25]),
  fluffy: () => mix([noise(40, 4, 31), .65], [noise(160, 2, 32), .35]),
  carpet: () => { const n = noise(120, 2, 41), w = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) w[y * N + x] = .5 + .25 * Math.sin(x / N * Math.PI * 2 * 64) * Math.sin(y / N * Math.PI * 2 * 64); return mix([w, .55], [n, .45]); },
  velvet: () => mix([noise(16, 3, 51), .8], [noise(200, 1, 52), .2]),
  hair: () => mix([noise(6, 4, 61, [1, 14]), .75], [noise(48, 2, 62, [1, 8]), .25]),
  croc: () => mix([cells(380, 71, [1, 1.6]), .85], [noise(80, 2, 72), .15]),
  crocfine: () => mix([cells(900, 81, [1, 1.3]), .9], [noise(90, 2, 82), .1]),
};
const cache = {};
const relief = k => (cache[k] ||= toURL(RELIEF[k]()));
/** faux cow print, drawn: fur in white/grey with soft spots */
const cowPrint = (spot, seed) => () => {
  const blobs = noise(5, 4, seed), fur = noise(6, 3, seed + 9, [1, 10]);
  return toURL(blobs, (v, i) => { const s = Math.min(1, Math.max(0, (v - .55) * 9)), f = .86 + fur[i] * .14; return [0, 1, 2].map(k => ((1 - s) * 236 + s * spot[k]) * f); });
};
const grey = seed => () => { const n = noise(10, 3, seed); return toURL(n, v => { const g = 170 + v * 60; return [g, g, g]; }); };

/** every material: kind 'photo' (photo + relief size) or 'color' (colour + scale) */
export const LIBRARY = [
  { id: 'cutpile_cowhide', name: 'Cut Pile Cowhide', kind: 'photo', color: './lib/cowhide_brown.webp', relief: 'cutpile', strength: 3.2, repeat: 4 },
  { id: 'tufted_cowhide', name: 'Tufted Cowhide', kind: 'photo', color: './lib/cowhide_dark.webp', relief: 'tufted', strength: 2.4, repeat: 3 },
  { id: 'fluffy_cowhide', name: 'Fluffy Cowhide', kind: 'photo', color: './lib/cowhide_bw.webp', relief: 'fluffy', strength: 3.5, repeat: 4 },
  { id: 'carpet_zebra', name: 'Carpet Zebra', kind: 'photo', color: './lib/zebra.webp', relief: 'carpet', strength: 2.2, repeat: 4 },
  { id: 'velvet_zebra', name: 'Velvet Zebra', kind: 'photo', color: './lib/zebra.webp', relief: 'velvet', strength: 1.4, repeat: 2, gloss: .8 },
  { id: 'hair_cowhide', name: 'Hair Cowhide', kind: 'photo', color: './lib/cowhide_hair.webp', relief: 'hair', strength: 4, repeat: 2 },
  { id: 'faux_cow_brown', name: 'Faux Cow Printed Fur Brown', kind: 'photo', colorFn: cowPrint([92, 52, 28], 91), relief: 'hair', strength: 3.5, repeat: 3 },
  { id: 'faux_cow_bw', name: 'Faux Cow Printed Fur B&W', kind: 'photo', colorFn: cowPrint([30, 30, 32], 97), relief: 'hair', strength: 3.5, repeat: 3 },
  { id: 'crocodile', name: 'Crocodile Leather', kind: 'color', colorFn: grey(101), relief: 'croc', strength: 5, repeat: 2, tint: '#1f6f6a', gloss: .9 },
  { id: 'crocodile_patterned', name: 'Crocodile-Patterned Leather', kind: 'color', colorFn: grey(103), relief: 'croc', strength: 5.5, repeat: 1.5, tint: '#a8642f', gloss: .75 },
  { id: 'dark_blue_croco', name: 'Dark Blue Croco Leather', kind: 'color', colorFn: grey(107), relief: 'crocfine', strength: 4.5, repeat: 2.5, tint: '#1d2b6b', gloss: .95 },
];
const colorCache = {};
/** a cover state (as buildCover reads it) for one library material */
export function libraryState(entry, DEFAULT_COVER) {
  const st = DEFAULT_COVER();
  st.lib = entry.id; st.lock = entry.kind;
  st.color.src = entry.color || (colorCache[entry.id] ||= entry.colorFn());
  st.color.tint = entry.tint || '#ffffff';
  st.color.repeat = 1;
  st.relief.src = relief(entry.relief);
  st.relief.strength = entry.strength; st.relief.repeat = entry.repeat; st.relief.contrast = 1.2; st.relief.sharp = .4;
  if (entry.gloss) st.light.gloss = entry.gloss;
  return st;
}
export const swatchURL = entry => entry.color || (colorCache[entry.id] ||= entry.colorFn());
