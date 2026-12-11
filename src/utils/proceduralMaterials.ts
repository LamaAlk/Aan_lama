/**
 * Materials drawn by code, so they feel real up close: leather, paper, wood and cloth.
 * Each one is drawn on a seamless tile (it repeats without a seam) from its colour, with its own
 * light and shade, and the same tile is used as a relief so the app's light plays over it.
 */

export type ProceduralKind =
  | 'fur'
  | 'nap'
  | 'leather'
  | 'paper'
  | 'cloth'
  | 'wood'
  | 'mdf'
  | 'plaster'
  | 'carved'
  | 'cowhide'
  | 'zebra'
  | 'tiger'
  | 'paper_smooth'
  | 'paper_textured'
  | 'paper_kraft'
  | 'paper_vintage';
export const PROCEDURAL_LABEL: Record<ProceduralKind, string> = {
  fur: 'جلد (خامة سابقة)',
  nap: 'جلد (خامة سابقة)',
  leather: 'جلد',
  paper: 'ورق',
  cloth: 'قماش',
  wood: 'خشب',
  mdf: 'خشب MDF',
  plaster: 'جبس الجدار',
  carved: 'خشب عربي محفور',
  cowhide: 'جلد بقري',
  zebra: 'حمار وحشي',
  tiger: 'نمر',
  paper_smooth: 'ورق ناعم',
  paper_textured: 'ورق محبّب',
  paper_kraft: 'ورق كرافت',
  paper_vintage: 'ورق عتيق',
};

/** The ones offered in the materials folder: each kind in cream, mid and dark tones. */
export const PROCEDURAL_SWATCHES: Array<{ kind: ProceduralKind; hex: string; tone: string }> = [
  { kind: 'leather', hex: '#DCC8A4', tone: 'كريمي' },
  { kind: 'leather', hex: '#6B3E22', tone: 'بني' },
  { kind: 'leather', hex: '#1E1B19', tone: 'أسود' },
  { kind: 'paper', hex: '#FBF7EE', tone: 'عاجي' },
  { kind: 'paper', hex: '#F1E6D0', tone: 'كريمي' },
  { kind: 'paper', hex: '#C9A878', tone: 'كرافت' },
  { kind: 'paper', hex: '#E4E2DD', tone: 'رمادي فاتح' },
];

export const proceduralId = (kind: ProceduralKind, hex: string) => `gen:${kind}:${hex}`;
export const parseProceduralId = (id: string): { kind: ProceduralKind; hex: string } | null => {
  const m = /^gen:([a-z_]+):(#[0-9a-f]{6})$/i.exec(id);
  if (m && (!(m[1] in PROCEDURAL_LABEL) || m[1] === 'fur' || m[1] === 'nap')) return null;
  return m ? { kind: m[1] as ProceduralKind, hex: m[2] } : null;
};

const hexRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const shade = (hex: string, k: number, a = 1) => {
  const [r, g, b] = hexRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgba(${f(r)},${f(g)},${f(b)},${a})`;
};

/** A small seeded random, so the same material always looks the same. */
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** Draw something at (x, y) and again across the tile's edges, so the tile repeats seamlessly. */
const wrap = (S: number, x: number, y: number, pad: number, draw: (x: number, y: number) => void) => {
  for (const dx of [0, -S, S]) {
    for (const dy of [0, -S, S]) {
      const X = x + dx;
      const Y = y + dy;
      if (X > -pad && X < S + pad && Y > -pad && Y < S + pad) draw(X, Y);
    }
  }
};

/** Per-pixel noise over the whole canvas (its real pixels, whatever the drawing scale). */
const addGrain = (ctx: CanvasRenderingContext2D, _S: number, amount: number, rand: () => number) => {
  const img = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
};

/** Leather: a pebbled grain of small raised cells, fine creases, and pores. */
const drawLeather = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = shade(hex, -0.12);
  ctx.fillRect(0, 0, S, S);
  // the raised cells: lit on top, shaded at the rim
  for (let i = 0; i < 2600; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 3 + rand() * 6;
    const rot = rand() * Math.PI;
    wrap(S, x, y, r + 2, (X, Y) => {
      const g = ctx.createRadialGradient(X - r * 0.25, Y - r * 0.3, 0, X, Y, r);
      g.addColorStop(0, shade(hex, 0.14, 0.9));
      g.addColorStop(0.65, shade(hex, -0.04, 0.65));
      g.addColorStop(1, shade(hex, -0.34, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(X, Y, r, r * (0.7 + rand() * 0.3), rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // creases: fine and few, so they read as grain, not scratches
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const a = rand() * Math.PI * 2;
    const len = 30 + rand() * 90;
    wrap(S, x, y, len, (X, Y) => {
      ctx.strokeStyle = shade(hex, -0.35, 0.09);
      ctx.lineWidth = 0.6 + rand() * 0.5;
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.bezierCurveTo(
        X + Math.cos(a) * len * 0.3 + (rand() - 0.5) * 20,
        Y + Math.sin(a) * len * 0.3 + (rand() - 0.5) * 20,
        X + Math.cos(a) * len * 0.7 + (rand() - 0.5) * 20,
        Y + Math.sin(a) * len * 0.7 + (rand() - 0.5) * 20,
        X + Math.cos(a) * len,
        Y + Math.sin(a) * len
      );
      ctx.stroke();
    });
  }
  // pores
  for (let i = 0; i < 1800; i++) {
    const x = rand() * S;
    const y = rand() * S;
    ctx.fillStyle = shade(hex, -0.45, 0.35);
    ctx.fillRect(x, y, 1, 1);
  }
  addGrain(ctx, S, 12, rand);
};

/** Fine paper: a calm, slightly cloudy sheet with cotton fibres and a few flecks — like good
 *  handmade or cotton paper, never a stucco. */
interface PaperOpts {
  clouds: number;
  cloud: number; // how strong the cloud is
  fibres: number;
  fibreAlpha: number;
  fibreLen: number;
  flecks: number;
  grain: number;
}
const PAPER_FINE: PaperOpts = { clouds: 70, cloud: 0.055, fibres: 3200, fibreAlpha: 1, fibreLen: 1, flecks: 160, grain: 5 };

const drawPaper = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number, o: PaperOpts = PAPER_FINE) => {
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, S, S);
  // a soft, uneven cloud in the sheet (how the pulp settled)
  for (let i = 0; i < o.clouds; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 30 + rand() * 130;
    const light = rand() > 0.5;
    wrap(S, x, y, r, (X, Y) => {
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
      g.addColorStop(0, shade(hex, light ? o.cloud * 1.1 : -o.cloud, 0.55));
      g.addColorStop(1, shade(hex, 0, 0));
      ctx.fillStyle = g;
      ctx.fillRect(X - r, Y - r, r * 2, r * 2);
    });
  }
  // cotton fibres: fine, short, curling a little, barely there
  ctx.lineCap = 'round';
  for (let i = 0; i < o.fibres; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const a = rand() * Math.PI * 2;
    const len = (5 + rand() * 16) * o.fibreLen;
    const bend = (rand() - 0.5) * 8;
    const col = shade(hex, rand() > 0.5 ? 0.08 : -0.09, (0.05 + rand() * 0.08) * o.fibreAlpha);
    const w = 0.35 + rand() * 0.45;
    wrap(S, x, y, len + 6, (X, Y) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.quadraticCurveTo(
        X + Math.cos(a) * len * 0.5 + Math.cos(a + Math.PI / 2) * bend,
        Y + Math.sin(a) * len * 0.5 + Math.sin(a + Math.PI / 2) * bend,
        X + Math.cos(a) * len,
        Y + Math.sin(a) * len
      );
      ctx.stroke();
    });
  }
  // a few flecks
  for (let i = 0; i < o.flecks; i++) {
    const x = rand() * S;
    const y = rand() * S;
    ctx.fillStyle = shade(hex, -0.25 - rand() * 0.2, 0.12 + rand() * 0.18);
    ctx.beginPath();
    ctx.arc(x, y, 0.4 + rand() * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  addGrain(ctx, S, o.grain, rand);
};

/** Cold-pressed (watercolour) paper: the sheet's tooth — small bumps lit from the top-left. */
const drawPaperTextured = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  drawPaper(ctx, S, hex, rand, { ...PAPER_FINE, fibres: 1600, flecks: 60, grain: 0 });
  for (let i = 0; i < 5200; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 1.6 + rand() * 4.5;
    wrap(S, x, y, r + 2, (X, Y) => {
      const g = ctx.createRadialGradient(X - r * 0.35, Y - r * 0.35, 0, X, Y, r);
      g.addColorStop(0, shade(hex, 0.1, 0.32));
      g.addColorStop(0.6, shade(hex, 0, 0));
      g.addColorStop(1, shade(hex, -0.14, 0.24));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(X, Y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  addGrain(ctx, S, 6, rand);
};

/** Old paper: a yellowed, uneven sheet with foxing (small rust-brown spots). */
const drawPaperVintage = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  drawPaper(ctx, S, hex, rand, { clouds: 110, cloud: 0.1, fibres: 2600, fibreAlpha: 1.2, fibreLen: 1, flecks: 260, grain: 0 });
  for (let i = 0; i < 26; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 2 + rand() * 9;
    wrap(S, x, y, r * 2, (X, Y) => {
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, r * 2);
      g.addColorStop(0, `rgba(120,72,30,${0.16 + rand() * 0.16})`);
      g.addColorStop(1, 'rgba(120,72,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(X - r * 2, Y - r * 2, r * 4, r * 4);
    });
  }
  addGrain(ctx, S, 8, rand);
};

/** MDF / engineered wood: an even board, very fine pressed fibres and a light speckle — no planks, no rings. */
const drawMdf = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  drawPaper(ctx, S, hex, rand, { clouds: 50, cloud: 0.035, fibres: 0, fibreAlpha: 0, fibreLen: 0, flecks: 0, grain: 0 });
  ctx.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const a = rand() * Math.PI;
    const len = 1 + rand() * 3;
    const col = shade(hex, rand() > 0.5 ? 0.12 : -0.14, 0.09);
    wrap(S, x, y, 4, (X, Y) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len);
      ctx.stroke();
    });
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = shade(hex, rand() > 0.5 ? 0.18 : -0.22, 0.16);
    ctx.fillRect(rand() * S, rand() * S, 1, 1);
  }
  addGrain(ctx, S, 6, rand);
};

/** Wall plaster: broad, soft trowel sweeps and a fine sand in the finish. */
const drawPlaster = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 64; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rx = 50 + rand() * 140;
    const ry = 14 + rand() * 40;
    const rot = rand() * Math.PI;
    const light = rand() > 0.5;
    wrap(S, x, y, rx, (X, Y) => {
      ctx.save();
      ctx.translate(X, Y);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, shade(hex, light ? 0.07 : -0.07, 0.6));
      g.addColorStop(1, shade(hex, 0, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    });
  }
  for (let i = 0; i < 7000; i++) {
    ctx.fillStyle = shade(hex, rand() > 0.5 ? 0.12 : -0.15, 0.1);
    ctx.beginPath();
    ctx.arc(rand() * S, rand() * S, 0.35 + rand() * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  addGrain(ctx, S, 9, rand);
};

/** Grain only (no planks): long wavy lines, whole periods across the tile. */
const woodGrain = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number, lines: number) => {
  for (let g = 0; g < lines; g++) {
    const y = rand() * S;
    const amp = 0.3 + rand() * 2.4;
    const k = 1 + Math.floor(rand() * 3);
    const ph = rand() * Math.PI * 2;
    ctx.strokeStyle = shade(hex, rand() > 0.5 ? 0.14 : -0.26, 0.06 + rand() * 0.18);
    ctx.lineWidth = 0.4 + rand() * 1.4;
    for (const dy of [0, -S, S]) {
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) {
        const yy = y + dy + Math.sin((x / S) * Math.PI * 2 * k + ph) * amp;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }
};

/** Carved Arabic wood (for the board's frame): an eight-pointed-star lattice cut into dark wood,
 *  each groove shaded on one side and lit on the other. */
const drawCarved = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, S, S);
  woodGrain(ctx, S, hex, rand, 160);
  const C = S / 4; // four cells across, so the lattice tiles
  const star = (cx: number, cy: number, r: number) => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.62;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    return pts;
  };
  const groove = (path: () => void) => {
    // the cut: a dark channel, its lower edge in shadow and its upper edge catching light
    ctx.strokeStyle = shade(hex, -0.55, 0.55);
    ctx.lineWidth = 5;
    ctx.save();
    ctx.translate(1.2, 1.2);
    path();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = shade(hex, -0.35, 0.7);
    ctx.lineWidth = 3;
    path();
    ctx.stroke();
    ctx.strokeStyle = shade(hex, 0.3, 0.35);
    ctx.lineWidth = 1;
    ctx.save();
    ctx.translate(-1.6, -1.6);
    path();
    ctx.stroke();
    ctx.restore();
  };
  ctx.lineJoin = 'round';
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const cx = gx * C + C / 2;
      const cy = gy * C + C / 2;
      const pts = star(cx, cy, C * 0.38);
      groove(() => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
      });
      // the lattice: each star's points run out to the cell's edges, meeting the next cell's
      groove(() => {
        ctx.beginPath();
        for (let i = 0; i < 16; i += 4) {
          const [x, y] = pts[i];
          const a = (i * Math.PI) / 8 - Math.PI / 2;
          ctx.moveTo(x, y);
          ctx.lineTo(cx + Math.cos(a) * (C / 2), cy + Math.sin(a) * (C / 2));
        }
      });
      // the star's face sits a little lower than the wood around it
      ctx.fillStyle = shade(hex, -0.12, 0.35);
      ctx.beginPath();
      star(cx, cy, C * 0.3).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    }
  }
  addGrain(ctx, S, 7, rand);
};

/** Short hair laid over a hide, following a gentle flow. */
/** A soft, irregular blob (a cowhide patch). */
const blob = (ctx: CanvasRenderingContext2D, X: number, Y: number, r: number, wob: number[]) => {
  ctx.beginPath();
  const n = wob.length;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * wob[i % n];
    const x = X + Math.cos(a) * rr;
    const y = Y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
};

/** Cowhide: cream hide with large irregular patches in the colour, without hair. */
const drawCowhide = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = '#EFE8DA';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 11; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 34 + rand() * 76;
    const wob = Array.from({ length: 28 }, (_, j) => 0.72 + 0.28 * Math.sin(j * 1.7 + rand() * 6) + (rand() - 0.5) * 0.18);
    const col = shade(hex, (rand() - 0.5) * 0.16);
    wrap(S, x, y, r * 1.3, (X, Y) => {
      ctx.fillStyle = col;
      blob(ctx, X, Y, r, wob);
    });
  }
  addGrain(ctx, S, 8, rand);
};

/** Zebra: bold wavy stripes that swell and thin, on a cream hide. */
const drawZebra = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = '#EDE6D6';
  ctx.fillRect(0, 0, S, S);
  const N = 9;
  ctx.fillStyle = hex;
  for (let i = 0; i < N; i++) {
    const y0 = (i / N) * S;
    const k1 = 1 + Math.floor(rand() * 2);
    const k2 = 2 + Math.floor(rand() * 2);
    const ph1 = rand() * Math.PI * 2;
    const ph2 = rand() * Math.PI * 2;
    const t0 = S / N / 2.3;
    for (const dy of [0, -S, S]) {
      const mid = (x: number) => y0 + dy + Math.sin((x / S) * Math.PI * 2 * k1 + ph1) * 14;
      const half = (x: number) => (t0 / 2) * (0.55 + 0.45 * Math.sin((x / S) * Math.PI * 2 * k2 + ph2));
      ctx.beginPath();
      for (let x = 0; x <= S; x += 4) ctx.lineTo(x, mid(x) - half(x));
      for (let x = S; x >= 0; x -= 4) ctx.lineTo(x, mid(x) + half(x));
      ctx.closePath();
      ctx.fill();
    }
  }
  addGrain(ctx, S, 7, rand);
};

/** Tiger: a warm orange coat with tapered, broken black stripes without hair. */
const drawTiger = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 30; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 40 + rand() * 120;
    wrap(S, x, y, r, (X, Y) => {
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
      g.addColorStop(0, shade(hex, rand() > 0.5 ? 0.15 : -0.15, 0.5));
      g.addColorStop(1, shade(hex, 0, 0));
      ctx.fillStyle = g;
      ctx.fillRect(X - r, Y - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 16; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 90 + rand() * 170;
    const w = 7 + rand() * 9;
    const tilt = (rand() - 0.5) * 0.5;
    const wav = rand() * Math.PI * 2;
    wrap(S, x, y, len, (X, Y) => {
      ctx.fillStyle = '#17110C';
      ctx.beginPath();
      const steps = 24;
      const side = (s: 1 | -1) => {
        for (let j = 0; j <= steps; j++) {
          const t = s === 1 ? j / steps : 1 - j / steps;
          const cx = X + Math.sin(t * Math.PI * 2 + wav) * 10 + tilt * t * len;
          const cy = Y + t * len;
          const half = w * Math.sin(t * Math.PI) * (0.6 + 0.4 * Math.sin(t * 9 + wav));
          ctx.lineTo(cx + s * half, cy);
        }
      };
      side(1);
      side(-1);
      ctx.closePath();
      ctx.fill();
    });
  }
  addGrain(ctx, S, 8, rand);
};

/** Book cloth: a fine plain weave — threads over and under, each a little uneven, with slubs. */
const drawCloth = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, S, S);
  const step = 4; // thread spacing
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const over = ((x / step) + (y / step)) % 2 === 0;
      const k = (rand() - 0.5) * 0.1;
      // the thread on top catches light along its length; the one under sits in shade
      const g = over ? ctx.createLinearGradient(x, y, x, y + step) : ctx.createLinearGradient(x, y, x + step, y);
      g.addColorStop(0, shade(hex, -0.14 + k, 1));
      g.addColorStop(0.5, shade(hex, 0.1 + k, 1));
      g.addColorStop(1, shade(hex, -0.16 + k, 1));
      ctx.fillStyle = g;
      ctx.fillRect(x + 0.3, y + 0.3, step - 0.6, step - 0.6);
    }
  }
  // slubs: a few thicker bits along the weft
  for (let i = 0; i < 90; i++) {
    const x = rand() * S;
    const y = Math.floor(rand() * (S / step)) * step;
    const len = 8 + rand() * 26;
    wrap(S, x, y, len, (X, Y) => {
      ctx.fillStyle = shade(hex, (rand() - 0.4) * 0.22, 0.55);
      ctx.fillRect(X, Y + 0.6, len, step - 1.2);
    });
  }
  addGrain(ctx, S, 8, rand);
};

/** Planks of wood: a tone for each plank, long wavy grain, a few cathedral figures, dark seams. */
const drawWood = (ctx: CanvasRenderingContext2D, S: number, hex: string, rand: () => number) => {
  const PLANKS = 4;
  const H = S / PLANKS;
  for (let i = 0; i < PLANKS; i++) {
    const y0 = i * H;
    // each plank has its own tone
    ctx.fillStyle = shade(hex, (rand() - 0.5) * 0.16);
    ctx.fillRect(0, y0, S, H);
    // long grain lines running the plank's length (whole periods, so the tile repeats)
    for (let g = 0; g < 70; g++) {
      const y = y0 + rand() * H;
      const amp = 0.3 + rand() * 1.8;
      const k = 1 + Math.floor(rand() * 3);
      const ph = rand() * Math.PI * 2;
      ctx.strokeStyle = shade(hex, rand() > 0.5 ? 0.16 : -0.28, 0.07 + rand() * 0.2);
      ctx.lineWidth = 0.4 + rand() * 1.5;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) {
        const yy = y + Math.sin((x / S) * Math.PI * 2 * k + ph) * amp;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // cathedral figures: stretched rings where the grain bows
    for (let f = 0; f < 2; f++) {
      const cx = rand() * S;
      const cy = y0 + H * (0.25 + rand() * 0.5);
      const rx = 70 + rand() * 120;
      const ry = 5 + rand() * 9;
      for (let r = 1; r <= 5; r++) {
        wrap(S, cx, cy, rx, (X, Y) => {
          ctx.strokeStyle = shade(hex, -0.3, 0.1);
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.ellipse(X, Y, (rx * r) / 5, (ry * r) / 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        });
      }
    }
    // the seam between planks: a dark line with a lit edge under it
    ctx.fillStyle = shade(hex, -0.6, 0.7);
    ctx.fillRect(0, y0, S, 1.4);
    ctx.fillStyle = shade(hex, 0.25, 0.22);
    ctx.fillRect(0, y0 + 1.4, S, 1);
  }
  addGrain(ctx, S, 7, rand);
};

const cache = new Map<string, string>();

/** Every material is designed on a 512 tile; bigger sizes draw the very same tile with finer pixels. */
const DESIGN = 512;

/** The material as a picture (JPEG data URL), drawn once and kept. `size` is the tile's pixels:
 *  512 for the screen, 1024–2048 for high resolution (same look, sharper), less for thumbnails. */
export const generateProcedural = (kind: ProceduralKind, hex: string, size = 512): string => {
  const key = `${kind}${hex}${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';
  ctx.scale(size / DESIGN, size / DESIGN);
  const S = DESIGN;
  const rand = rng(hexRgb(hex).reduce((a, v) => a * 31 + v, kind.length * 7919));
  if (kind === 'paper') drawPaper(ctx, S, hex, rand);
  else if (kind === 'paper_smooth') drawPaper(ctx, S, hex, rand, { ...PAPER_FINE, clouds: 40, cloud: 0.03, fibres: 1100, fibreAlpha: 0.7, flecks: 30, grain: 3 });
  else if (kind === 'paper_textured') drawPaperTextured(ctx, S, hex, rand);
  else if (kind === 'paper_kraft') drawPaper(ctx, S, hex, rand, { clouds: 90, cloud: 0.07, fibres: 7500, fibreAlpha: 2.2, fibreLen: 1.5, flecks: 420, grain: 9 });
  else if (kind === 'paper_vintage') drawPaperVintage(ctx, S, hex, rand);
  else if (kind === 'cloth') drawCloth(ctx, S, hex, rand);
  else if (kind === 'wood') drawWood(ctx, S, hex, rand);
  else if (kind === 'mdf') drawMdf(ctx, S, hex, rand);
  else if (kind === 'plaster') drawPlaster(ctx, S, hex, rand);
  else if (kind === 'carved') drawCarved(ctx, S, hex, rand);
  else if (kind === 'cowhide') drawCowhide(ctx, S, hex, rand);
  else if (kind === 'zebra') drawZebra(ctx, S, hex, rand);
  else if (kind === 'tiger') drawTiger(ctx, S, hex, rand);
  else drawLeather(ctx, S, hex, rand);
  const url = c.toDataURL('image/jpeg', 0.9);
  cache.set(key, url);
  return url;
};

/** The same material as a file (for the relief layer). */
export const proceduralFile = async (kind: ProceduralKind, hex: string): Promise<File> => {
  const url = generateProcedural(kind, hex);
  const blob = await (await fetch(url)).blob();
  return new File([blob], `${kind}-${hex.slice(1)}.jpg`, { type: 'image/jpeg' });
};
