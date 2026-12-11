import { Color, SRGBColorSpace } from 'three';

export type Finish = 'wood' | 'paper' | 'plaster' | 'leather';

const pigments = new Map<string, string>();
const cache = new Map<Finish, { normal: string; roughness: string }>();

/** A seeded random stream, so every visit grows the same fibres and grain. */
function stream(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise with `period` cells across the tile. */
function periodicNoise(size: number, period: number, seed: number) {
  const random = stream(seed);
  const lattice = Float32Array.from({ length: period * period }, () => random());
  const field = new Float32Array(size * size);
  const fade = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    const gy = y / size * period, y0 = Math.floor(gy), ty = fade(gy - y0);
    for (let x = 0; x < size; x++) {
      const gx = x / size * period, x0 = Math.floor(gx), tx = fade(gx - x0);
      const at = (i: number, j: number) => lattice[((j % period) * period) + (i % period)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      field[y * size + x] = top + (bottom - top) * ty;
    }
  }
  return field;
}

/** Pebbled hide: a tileable cellular field (distance to the second-nearest grain minus the nearest)
 *  gives rounded grains parted by fine creases, the way real full-grain leather is. */
const leatherHeights = new Map<number, Float32Array>(); // the leather colour and its normals share one field
function leatherHeight(size: number) {
  const hit = leatherHeights.get(size); if (hit) return hit;
  const cells = 72, random = stream(7);
  const points = Float32Array.from({ length: cells * cells * 2 }, () => random());
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const gy = y / size * cells, cy = Math.floor(gy);
    for (let x = 0; x < size; x++) {
      const gx = x / size * cells, cx = Math.floor(gx);
      let first = 9, second = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const px = cx + i, py = cy + j;
        const k = ((((py % cells) + cells) % cells) * cells + (((px % cells) + cells) % cells)) * 2;
        const ex = px + points[k] - gx, ey = py + points[k + 1] - gy, d = Math.sqrt(ex * ex + ey * ey);
        if (d < first) { second = first; first = d; } else if (d < second) second = d;
      }
      height[y * size + x] = Math.min(1, (second - first) * 2.2);
    }
  }
  const broad = periodicNoise(size, 6, 11), fine = periodicNoise(size, 96, 13);
  for (let i = 0; i < height.length; i++) height[i] = Math.sqrt(height[i]) * .8 + broad[i] * .14 + fine[i] * .06;
  leatherHeights.set(size, height);
  return height;
}

/** Paper: a felt of short cellulose fibres laid every way over a soft cloud of pulp. */
function paperHeight(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  const random = stream(3), k = size / 512;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2600 * k * k; i++) {
    const x = random() * size, y = random() * size, angle = random() * Math.PI, length = (3 + random() * 11) * k;
    const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length, bend = (random() - .5) * 4;
    ctx.strokeStyle = `rgba(255,255,255,${.05 + random() * .12})`;
    ctx.lineWidth = (.6 + random() * .9) * k;
    // the wrapped copies that fall wholly outside the tile draw nothing: skip them (same pixels, ~9x fewer strokes)
    const reach = length + Math.abs(bend) + ctx.lineWidth + 2;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      if (x + ox + reach < 0 || x + ox - reach > size || y + oy + reach < 0 || y + oy - reach > size) continue;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(x + ox + dx / 2 - dy / length * bend, y + oy + dy / 2 + dx / length * bend, x + ox + dx, y + oy + dy);
      ctx.stroke();
    }
  }
  const strokes = ctx.getImageData(0, 0, size, size).data;
  const cloud = periodicNoise(size, 12, 5), grain = periodicNoise(size, 160, 9);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = strokes[i * 4] / 255 * .55 + cloud[i] * .3 + grain[i] * .15;
  return height;
}

/** Normal and roughness from one 2048 px height field for the surfaces seen up close: paper and leather. */
function detailedMaps(finish: 'paper' | 'leather') {
  const size = 2048;
  const height = finish === 'paper' ? paperHeight(size) : leatherHeight(size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const at = (x: number, y: number) => height[((y + size) % size) * size + (x + size) % size];
  const strength = finish === 'paper' ? 1.1 : 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      { const o = (y * size + x) * 4, d = image.data; d[o] = 128 + 127 * dx / length; d[o + 1] = 128 + 127 * dy / length; d[o + 2] = 128 + 127 / length; d[o + 3] = 255; }
    }
  }
  ctx.putImageData(image, 0, 0);
  const normal = canvas.toDataURL();
  // Leather: grain tops are polished by hands, the creases stay matt. Paper: fibres catch a little sheen.
  height.forEach((value, index) => {
    const roughness = finish === 'leather' ? 120 + (1 - value) * 90 : 224 + (1 - value) * 28;
    { const o = index * 4, d = image.data; d[o] = d[o + 1] = d[o + 2] = roughness; d[o + 3] = 255; }
  });
  ctx.putImageData(image, 0, 0);
  const maps = { normal, roughness: canvas.toDataURL() };
  cache.set(finish, maps);
  return maps;
}

/** Periodic height fields keep the normal and roughness channels aligned across tile seams. */
export function finishMaps(finish: Finish) {
  const cached = cache.get(finish);
  if (cached) return cached;
  if (finish === 'paper' || finish === 'leather') return detailedMaps(finish);

  const size = 2048;
  const height = new Float32Array(size * size);
  const tau = 2 * Math.PI;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * tau;
      const v = y / size * tau;
      height[y * size + x] = finish === 'wood'
        ? .65 * Math.sin(17 * v + .75 * Math.sin(2 * u)) + .22 * Math.sin(39 * v + Math.sin(3 * u))
        : .35 * Math.sin(17 * u + 23 * v) * Math.cos(13 * u - 19 * v)
          + .25 * Math.cos(31 * u + 29 * v) + .2 * Math.sin(11 * u - 7 * v);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const at = (x: number, y: number) => height[((y + size) % size) * size + (x + size) % size];
  const strength = .18;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      { const o = (y * size + x) * 4, d = image.data; d[o] = 128 + 127 * dx / length; d[o + 1] = 128 + 127 * dy / length; d[o + 2] = 128 + 127 / length; d[o + 3] = 255; }
    }
  }
  ctx.putImageData(image, 0, 0);
  const normal = canvas.toDataURL();
  height.forEach((value, index) => {
    const roughness = 236 + value * (finish === 'wood' ? 19 : 10);
    { const o = index * 4, d = image.data; d[o] = d[o + 1] = d[o + 2] = roughness; d[o + 3] = 255; }
  });
  ctx.putImageData(image, 0, 0);
  const maps = { normal, roughness: canvas.toDataURL() };
  cache.set(finish, maps);
  return maps;
}

export function finishColor(finish: Finish, color: string) {
  const key = finish + '/' + color;
  const cached = pigments.get(key);
  if (cached) return cached;

  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const rgb = new Color(color).getRGB(new Color(), SRGBColorSpace);
  const tau = 2 * Math.PI;
  if (finish === 'leather') {
    // Same seeded grain as the normal map, so the creases darken exactly where they dip, over a slow
    // mottle of the hide's own dye.
    const grainSize = 2048;
    canvas.width = canvas.height = grainSize;
    const grain = leatherHeight(grainSize), mottle = periodicNoise(grainSize, 5, 21);
    const hide = ctx.createImageData(grainSize, grainSize);
    for (let i = 0; i < grain.length; i++) {
      const tint = .8 + .24 * grain[i] + .1 * (mottle[i] - .5);
      { const o = i * 4, d = hide.data; d[o] = 255 * rgb.r * tint; d[o + 1] = 255 * rgb.g * tint; d[o + 2] = 255 * rgb.b * tint; d[o + 3] = 255; }
    }
    ctx.putImageData(hide, 0, 0);
    const result = canvas.toDataURL();
    if (pigments.size >= 24) pigments.clear();
    pigments.set(key, result);
    return result;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * tau;
      const v = y / size * tau;
      const fibers = Math.sin(71 * u - 43 * v) * Math.sin(47 * u + 67 * v);
      let variation;
      if (finish === 'wood') {
        const warp = .75 * Math.sin(2 * u);
        const growth = Math.sin(17 * v + warp);
        const pores = Math.pow(Math.max(0, Math.sin(39 * v + Math.sin(3 * u))), 6);
        variation = .065 * Math.sin(4 * v + .3 * Math.sin(u)) + .05 * growth - .045 * pores + .013 * fibers;
      } else {
        const mottling = Math.sin(3 * u + 2 * v) * Math.sin(2 * u - 3 * v);
        variation = finish === 'paper' ? .009 * mottling + .012 * fibers : .024 * mottling + .022 * fibers;
      }
      const tint = 1 + variation;
      { const o = (y * size + x) * 4, d = image.data; d[o] = 255 * rgb.r * tint; d[o + 1] = 255 * rgb.g * tint; d[o + 2] = 255 * rgb.b * tint; d[o + 3] = 255; }
    }
  }
  ctx.putImageData(image, 0, 0);
  const result = canvas.toDataURL();
  if (pigments.size >= 24) pigments.clear();
  pigments.set(key, result);
  return result;
}
