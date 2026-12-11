/* RAQIM — shared numerical material functions («تحرير» studio). Pure functions, no Three.js, no DOM: the same
 * module is loaded by Sahifa (static page) and by the book designer (runtime import), and tested in Node.
 * Units: physical sizes in mm; texture resolution is independent of the physical amplitude. */
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export function smoothstep(a, b, x) { const t = clamp((x - a) / Math.max(1e-6, b - a)); return t * t * (3 - 2 * t); }

/** «لوحة الملمس»: a threshold-centred soft transition; narrower = sharper edges (it cannot add missing detail) */
export function shapeGray(gray, { threshold = .5, transition = .24, invert = false } = {}) {
  const h = invert ? 1 - gray : gray, w = Math.max(.005, transition);
  return smoothstep(threshold - w / 2, threshold + w / 2, h);
}
/** scalar data from RGBA (no sRGB decode: height / roughness are data) */
export function grayscale(rgba) {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) { const k = i * 4; out[i] = (.2126 * rgba[k] + .7152 * rgba[k + 1] + .0722 * rgba[k + 2]) / 255; }
  return out;
}
/** tangent-space normals from a height field in mm over a tile of tileWmm × tileHmm (OpenGL +Y) */
export function normalsFromHeight(height, w, h, tileWmm, tileHmm, wrap = 'repeat') {
  const out = new Uint8ClampedArray(w * h * 4);
  const ix = (x, n) => wrap === 'repeat' ? ((x % n) + n) % n : wrap === 'mirror' ? (n === 1 ? 0 : (() => { const p = 2 * (n - 1); let m = ((x % p) + p) % p; return m < n ? m : p - m; })()) : clamp(x, 0, n - 1);
  const at = (x, y) => height[ix(y, h) * w + ix(x, w)], dx = tileWmm / w, dy = tileHmm / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = -(at(x + 1, y) - at(x - 1, y)) / (2 * dx);
    const ny = (at(x, y + 1) - at(x, y - 1)) / (2 * dy);      // image rows run down, tangent V runs up
    const len = Math.hypot(nx, ny, 1), k = (y * w + x) * 4;
    out[k] = Math.round((nx / len * .5 + .5) * 255); out[k + 1] = Math.round((ny / len * .5 + .5) * 255); out[k + 2] = Math.round((1 / len * .5 + .5) * 255); out[k + 3] = 255;
  }
  return out;
}
export const microHeight = (gray, settings, amplitudeMM = .12) => Float32Array.from(gray, v => amplitudeMM * (shapeGray(v, settings) - .5));

/** «لوحة التضاريس»: white up by whitePx, black down by blackPx, the neutral grey is the base plane.
 *  Pixels are calibrated reference texels (referencePxPerMM), so resolution / zoom / DPR never change the height. */
export function reliefHeightMM(value, r) {
  const v = r.invert ? 1 - clamp(value) : clamp(value), n = clamp(r.neutral, .001, .999);
  const px = v >= n ? (v - n) / (1 - n) * r.whitePx : -(n - v) / n * r.blackPx;
  return px / Math.max(.001, r.referencePxPerMM);
}
export const reliefMap = (gray, settings) => Float32Array.from(gray, v => reliefHeightMM(v, settings));

/** «استجابة الضوء»: piecewise-linear chart (x = input 0…1, y = the chosen target 0…1), endpoints fixed in x */
export function curveValue(points, x) {
  const p = points.slice().sort((a, b) => a[0] - b[0]); if (p.length < 2) return clamp(x); x = clamp(x);
  if (x <= p[0][0]) return clamp(p[0][1]);
  for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const [a, b] = [p[i - 1], p[i]], t = clamp((x - a[0]) / Math.max(1e-6, b[0] - a[0])); return clamp(a[1] + (b[1] - a[1]) * t); }
  return clamp(p.at(-1)[1]);
}
export function responseMap(input, base, curve) {
  const lut = Float32Array.from({ length: 256 }, (_, i) => curveValue(curve.points, i / 255)), amount = curve.enabled ? clamp(curve.amount) : 0;
  const out = new Uint8ClampedArray(input.length * 4);
  for (let i = 0; i < input.length; i++) { const v = base * (1 - amount) + amount * lut[Math.round(clamp(input[i]) * 255)], b = Math.round(clamp(v) * 255), k = i * 4; out[k] = out[k + 1] = out[k + 2] = b; out[k + 3] = 255; }
  return out;
}

/** «الأنماط الفيكتورية»: a vector pattern in mm (blank, grid, ruled, dotted), kept as metadata, rasterised on demand */
const safeColor = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#93a6ba');
export function vectorPatternSVG(v, wMM, hMM) {
  const n = (x, def, min, max) => (Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : def);
  const p = n(v.pitchMM, 5, .5, 100) * n(v.scale, 1, .1, 10), line = n(v.lineMM, .18, .03, p * .45), dot = n(v.dotMM, .55, .03, p * .8);
  const col = safeColor(v.color), alpha = n(v.opacity, .7, 0, 1), angle = n(v.angleDeg, 0, -360, 360);
  const ox = n(v.offsetMM?.[0], 0, -10000, 10000), oy = n(v.offsetMM?.[1], 0, -10000, 10000);
  const path = v.kind === 'grid' ? `<path d="M 0 ${p} V 0 H ${p}" fill="none" stroke="${col}" stroke-width="${line}"/>`
    : v.kind === 'ruled' ? `<path d="M 0 0 H ${p}" fill="none" stroke="${col}" stroke-width="${line}"/>`
    : v.kind === 'dotted' ? `<circle cx="${p / 2}" cy="${p / 2}" r="${dot / 2}" fill="${col}"/>` : '';
  const defs = `<defs><pattern id="raqimPattern" patternUnits="userSpaceOnUse" width="${p}" height="${p}" patternTransform="translate(${ox} ${oy}) rotate(${angle})">${path}</pattern></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${wMM}mm" height="${hMM}mm" viewBox="0 0 ${wMM} ${hMM}">${defs}<rect width="${wMM}" height="${hMM}" fill="url(#raqimPattern)" opacity="${v.enabled ? alpha : 0}"/></svg>`;
}

/** the material document, schema raqim-material/3 */
export function defaultMaterial(family = 'leather') {
  const p = { leather: [.68, .35, .05], fur: [.85, .25, .70], paper: [.90, .18, .10], cardboard: [.94, .12, 0] }[family] ?? [.68, .35, .05];
  return {
    schema: 'raqim-material/3', family, name: 'خامة جديدة',
    surface: { kind: 'color', color: '#b98a69', imageId: null, roughness: p[0], specular: .45, sheen: p[2], clearcoat: 0, resolution: 1024, tileWidthMM: 100, tileHeightMM: 100, zoom: 1, repeatX: 1, repeatY: 1, repeatMode: 'repeat', rotationDeg: 0, offset: [0, 0], fit: 'contain' },
    texture: { imageId: null, source: 'height', strength: p[1], transition: .24, threshold: .5, invert: false, flipGreen: false },
    relief: { imageId: null, enabled: false, mode: 'normal', whitePx: 4, blackPx: 2, neutral: .5, referencePxPerMM: 16, smoothPx: 1, invert: false },
    response: { enabled: true, target: 'roughness', source: 'texture', points: [[0, .85], [.5, .68], [1, .35]], amount: 0 },
    vector: { enabled: false, kind: 'grid', target: 'ink', pitchMM: 5, lineMM: .18, dotMM: .55, color: '#93a6ba', opacity: .7, angleDeg: 0, scale: 1, offsetMM: [0, 0] },
    substrate: { kind: family === 'cardboard' ? 'rigid' : 'flexible', stiffnessMapId: null, thicknessMM: family === 'paper' ? .12 : 2 },
    fur: { enabled: family === 'fur', alphaId: null, flowId: null, densityId: null, lengthId: null, lengthMM: 1.5, density: .65, directionDeg: 0 },
  };
}
