/**
 * «الرسم الهندسي»: a hand-drawn stroke becomes the nearest clean drawing — a straight line at a true
 * angle, a circle/ellipse, a rectangle, a triangle, an arrow (straight or curved), or, when it is none
 * of these, the same curve drawn smoothly. Pure geometry, no DOM.
 */
export type Pt = [number, number];
/** A cubic Bézier: start, two handles, end. */
export type Cubic = [Pt, Pt, Pt, Pt];

export type Shape =
  | { kind: 'line'; a: Pt; b: Pt; headStart?: number; headEnd?: number }
  | { kind: 'curve'; segs: Cubic[]; headStart?: number; headEnd?: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rot: number }
  | { kind: 'poly'; pts: Pt[]; closed: boolean };

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const len = (a: Pt) => Math.hypot(a[0], a[1]);
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a: Pt): Pt => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const pathLength = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + dist(p[i - 1], q) : 0), 0);
/** Angle between two directions, degrees 0..180. */
const between = (a: Pt, b: Pt) => (Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * 180) / Math.PI;

export function segDistance(p: Pt, a: Pt, b: Pt) {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return dist(p, add(a, mul(ab, t)));
}

/** Evenly spaced points along the stroke. */
export function resample(pts: Pt[], step: number): Pt[] {
  if (pts.length < 2) return pts.slice();
  const out: Pt[] = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let d = dist(a, b);
    while (carry + d >= step && d > 0) {
      const t = (step - carry) / d;
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(a);
      d = dist(a, b);
      carry = 0;
    }
    carry += d;
  }
  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) > step * 0.25) out.push(last);
  else out[out.length - 1] = last;
  return out;
}

/** Ramer–Douglas–Peucker; returns the kept indexes. */
export function simplify(p: Pt[], eps: number): number[] {
  const keep = new Set([0, p.length - 1]);
  const stack: Array<[number, number]> = [[0, p.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    let worst = 0;
    let at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = segDistance(p[k], p[i], p[j]);
      if (d > worst) {
        worst = d;
        at = k;
      }
    }
    if (worst > eps && at > 0) {
      keep.add(at);
      stack.push([i, at], [at, j]);
    }
  }
  return [...keep].sort((a, b) => a - b);
}

const diag = (p: Pt[]) => {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};

/** Turn a segment a→b to the nearest multiple of 15°, keeping its start and length. */
export function snapAngle(a: Pt, b: Pt, stepDeg = 15): Pt {
  const l = dist(a, b);
  const step = (stepDeg * Math.PI) / 180;
  const t = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / step) * step;
  return [a[0] + l * Math.cos(t), a[1] + l * Math.sin(t)];
}

const isStraight = (p: Pt[]) => {
  const a = p[0];
  const b = p[p.length - 1];
  const chord = dist(a, b);
  if (chord < pathLength(p) * 0.9) return false;
  return Math.max(...p.map((q) => segDistance(q, a, b))) <= Math.max(3, chord * 0.055);
};

// ── smooth curve: least-squares cubic fit (Schneider), splitting where the error is too large ──
const bez = (c: Cubic, t: number): Pt => {
  const u = 1 - t;
  return [0, 1].map(
    (i) => u * u * u * c[0][i] + 3 * u * u * t * c[1][i] + 3 * u * t * t * c[2][i] + t * t * t * c[3][i],
  ) as Pt;
};

function fitCubic(p: Pt[], t1: Pt, t2: Pt, tol: number, depth = 0): Cubic[] {
  const first = p[0];
  const last = p[p.length - 1];
  const third = dist(first, last) / 3;
  const fallback: Cubic = [first, add(first, mul(t1, third)), add(last, mul(t2, third)), last];
  if (p.length < 4) return [fallback];
  const u = [0];
  for (let i = 1; i < p.length; i++) u.push(u[i - 1] + dist(p[i - 1], p[i]));
  const total = u[u.length - 1] || 1;
  let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  p.forEach((q, i) => {
    const t = u[i] / total;
    const s = 1 - t;
    const a1 = mul(t1, 3 * s * s * t);
    const a2 = mul(t2, 3 * s * t * t);
    const base = bez([first, first, last, last], t);
    const d = sub(q, base);
    c00 += dot(a1, a1);
    c01 += dot(a1, a2);
    c11 += dot(a2, a2);
    x0 += dot(a1, d);
    x1 += dot(a2, d);
  });
  const det = c00 * c11 - c01 * c01;
  let al = det ? (x0 * c11 - x1 * c01) / det : third;
  let ar = det ? (c00 * x1 - c01 * x0) / det : third;
  if (al < total * 0.01 || ar < total * 0.01 || al > total * 2 || ar > total * 2) al = ar = third;
  const c: Cubic = [first, add(first, mul(t1, al)), add(last, mul(t2, ar)), last];
  let worst = 0;
  let at = Math.floor(p.length / 2);
  p.forEach((q, i) => {
    const d = dist(q, bez(c, u[i] / total));
    if (d > worst) {
      worst = d;
      at = i;
    }
  });
  if (worst <= tol || depth >= 5 || p.length < 8) return [c];
  at = Math.max(3, Math.min(p.length - 4, at));
  const mid = unit(sub(p[at - 2], p[at + 2]));
  return [
    ...fitCubic(p.slice(0, at + 1), t1, mid, tol, depth + 1),
    ...fitCubic(p.slice(at), mul(mid, -1), t2, tol, depth + 1),
  ];
}

export function smoothCurve(p: Pt[], tol: number): Cubic[] {
  // two light averaging passes take the hand's tremor out before fitting
  let q = p;
  for (let pass = 0; pass < 2; pass++) {
    q = q.map((pt, i) =>
      i === 0 || i === q.length - 1
        ? pt
        : [(q[i - 1][0] + 2 * pt[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * pt[1] + q[i + 1][1]) / 4],
    );
  }
  const k = Math.min(4, q.length - 1);
  return fitCubic(q, unit(sub(q[k], q[0])), unit(sub(q[q.length - 1 - k], q[q.length - 1])), tol);
}

/** The shaft of a line or arrow: straight at a true angle, or a smooth curve. */
function shaft(p: Pt[]): Shape {
  if (isStraight(p)) return { kind: 'line', a: p[0], b: snapAngle(p[0], p[p.length - 1]) };
  return { kind: 'curve', segs: smoothCurve(p, Math.max(5, pathLength(p) * 0.022)) };
}

const headSize = (barb: number, shaftLen: number) => Math.max(14, Math.min(barb, shaftLen * 0.35, 90));

/** An arrow drawn in one go: shaft, then the two sides of the head without lifting. */
function oneStrokeArrow(p: Pt[], eps: number): Shape | null {
  const idx = simplify(p, eps);
  for (let k = 1; k < idx.length - 1; k++) {
    const i = idx[k];
    const tip = p[i];
    const body = p.slice(0, i + 1);
    const tail = p.slice(i);
    const bodyLen = pathLength(body);
    const reach = Math.max(...tail.map((q) => dist(q, tip)));
    if (bodyLen < 40 || reach < Math.max(10, bodyLen * 0.05) || reach > bodyLen * 0.45) continue;
    if (pathLength(tail) > bodyLen * 1.1) continue;
    const back = sub(p[Math.max(0, i - 6)], tip); // the way the shaft came from
    const first = sub(p[idx[k + 1]], tip);
    if (between(back, first) > 75) continue; // the head turns back along the shaft
    // both sides of the line, or one clear barb
    const side = tail.map((q) => unit(back)[0] * (q[1] - tip[1]) - unit(back)[1] * (q[0] - tip[0]));
    if (Math.max(...side.map(Math.abs)) < reach * 0.2) continue;
    return { ...(shaft(body) as Extract<Shape, { kind: 'line' | 'curve' }>), headEnd: headSize(reach, bodyLen) };
  }
  return null;
}

export const shaftEnds = (s: Shape): [Pt, Pt] | null =>
  s.kind === 'line' ? [s.a, s.b] : s.kind === 'curve' ? [s.segs[0][0], s.segs[s.segs.length - 1][3]] : null;

/** Which way the shaft points as it arrives at an end (unit vector towards the tip). */
export function endDirection(s: Extract<Shape, { kind: 'line' | 'curve' }>, atStart: boolean): Pt {
  if (s.kind === 'line') return unit(atStart ? sub(s.a, s.b) : sub(s.b, s.a));
  const c = atStart ? s.segs[0] : s.segs[s.segs.length - 1];
  const tip = atStart ? c[0] : c[3];
  const from = bez(c, atStart ? 0.08 : 0.92);
  return unit(sub(tip, from));
}

/** The two sides of an arrow head. */
export function headPoints(tip: Pt, dir: Pt, size: number): [Pt, Pt, Pt] {
  const side = (deg: number): Pt => {
    const t = (deg * Math.PI) / 180;
    const d = mul(dir, -1);
    return add(tip, mul([d[0] * Math.cos(t) - d[1] * Math.sin(t), d[0] * Math.sin(t) + d[1] * Math.cos(t)], size));
  };
  return [side(30), tip, side(-30)];
}

/**
 * The head drawn with a second (or third) stroke: when `stroke` is a small mark at an end of the line or
 * curve just drawn, return that line with an arrow head there; otherwise null.
 */
export function addHead(prev: Shape, stroke: Pt[]): Shape | null {
  if (prev.kind !== 'line' && prev.kind !== 'curve') return null;
  const ends = shaftEnds(prev)!;
  const shaftLen = prev.kind === 'line' ? dist(prev.a, prev.b) : dist(ends[0], ends[1]) * 1.3;
  const l = pathLength(stroke);
  if (l < 8 || l > shaftLen * 0.9) return null;
  const near = Math.max(18, shaftLen * 0.13);
  for (const atStart of [false, true]) {
    const tip = ends[atStart ? 0 : 1];
    const close = Math.min(...stroke.map((q) => dist(q, tip)));
    if (close > near) continue;
    const far = stroke.reduce((m, q) => (dist(q, tip) > dist(m, tip) ? q : m), stroke[0]);
    if (dist(far, tip) > shaftLen * 0.5) continue;
    const dir = endDirection(prev, atStart);
    // the mark must lean back from the tip, as the side of a head does
    const lean = between(sub(far, tip), mul(dir, -1));
    if (lean < 8 || lean > 80) continue;
    const key = atStart ? 'headStart' : 'headEnd';
    return { ...prev, [key]: Math.max(prev[key] || 0, headSize(dist(far, tip), shaftLen)) };
  }
  return null;
}

function closedShape(p: Pt[], size: number): Shape | null {
  const ring = p.slice();
  const n = ring.length;
  const c: Pt = [ring.reduce((s, q) => s + q[0], 0) / n, ring.reduce((s, q) => s + q[1], 0) / n];
  // principal axis
  let xx = 0, yy = 0, xy = 0;
  ring.forEach((q) => {
    const d = sub(q, c);
    xx += d[0] * d[0];
    yy += d[1] * d[1];
    xy += d[0] * d[1];
  });
  let rot = Math.atan2(2 * xy, xx - yy) / 2;
  if (Math.abs(xx - yy) + Math.abs(2 * xy) < (xx + yy) * 0.12) rot = 0;
  rot = Math.round(rot / (Math.PI / 12)) * (Math.PI / 12);
  const frame = (q: Pt, t: number): Pt => {
    const d = sub(q, c);
    return [d[0] * Math.cos(t) + d[1] * Math.sin(t), -d[0] * Math.sin(t) + d[1] * Math.cos(t)];
  };
  const out = (q: Pt, t: number): Pt => [
    c[0] + q[0] * Math.cos(t) - q[1] * Math.sin(t),
    c[1] + q[0] * Math.sin(t) + q[1] * Math.cos(t),
  ];
  const local = ring.map((q) => frame(q, rot));
  const lx = local.map((q) => q[0]);
  const ly = local.map((q) => q[1]);
  const mid: Pt = [(Math.max(...lx) + Math.min(...lx)) / 2, (Math.max(...ly) + Math.min(...ly)) / 2];
  let rx = (Math.max(...lx) - Math.min(...lx)) / 2;
  let ry = (Math.max(...ly) - Math.min(...ly)) / 2;
  const ellipseError =
    local.reduce((s, q) => s + Math.abs(Math.hypot((q[0] - mid[0]) / (rx || 1), (q[1] - mid[1]) / (ry || 1)) - 1), 0) / n;

  // corners: simplify the loop starting from the point farthest from the centre (a likely corner)
  const s = ring.reduce((m, q, i) => (dist(q, c) > dist(ring[m], c) ? i : m), 0);
  const loop = [...ring.slice(s), ...ring.slice(0, s), ring[s]];
  let corners = simplify(loop, size * 0.07).slice(0, -1).map((i) => loop[i]);
  corners = corners.filter((q, i) => {
    const prev = corners[(i - 1 + corners.length) % corners.length];
    const next = corners[(i + 1) % corners.length];
    return between(sub(q, prev), sub(next, q)) > 28 && dist(q, prev) > size * 0.1;
  });
  const polyError = (poly: Pt[]) =>
    ring.reduce((sum, q) => sum + Math.min(...poly.map((a, i) => segDistance(q, a, poly[(i + 1) % poly.length]))), 0) / n;
  const polygonal = corners.length >= 3 && corners.length <= 6 && polyError(corners) / Math.min(rx, ry || rx) < ellipseError * 0.8;

  if (!polygonal && ellipseError < 0.14) {
    if (Math.abs(rx - ry) < Math.max(rx, ry) * 0.16) rx = ry = (rx + ry) / 2;
    const at = out(mid, rot);
    return { kind: 'ellipse', cx: at[0], cy: at[1], rx, ry, rot: rx === ry ? 0 : (rot * 180) / Math.PI };
  }
  if (corners.length === 4) {
    // four corners: a rectangle when its angles are near square
    const angles = corners.map((q, i) => between(sub(corners[(i + 3) % 4], q), sub(corners[(i + 1) % 4], q)));
    if (angles.every((a) => Math.abs(a - 90) < 28)) {
      const e = corners.map((q, i) => sub(corners[(i + 1) % 4], q)).reduce((m, v) => (len(v) > len(m) ? v : m));
      let t = Math.atan2(e[1], e[0]);
      t = Math.round(t / (Math.PI / 12)) * (Math.PI / 12);
      const k = corners.map((q) => frame(q, t));
      const xs = k.map((q) => q[0]).sort((a, b) => a - b);
      const ys = k.map((q) => q[1]).sort((a, b) => a - b);
      let [x1, x2, y1, y2] = [(xs[0] + xs[1]) / 2, (xs[2] + xs[3]) / 2, (ys[0] + ys[1]) / 2, (ys[2] + ys[3]) / 2];
      const w = x2 - x1;
      const h = y2 - y1;
      if (Math.abs(w - h) < Math.max(w, h) * 0.12) {
        const half = (w + h) / 4;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        [x1, x2, y1, y2] = [mx - half, mx + half, my - half, my + half];
      }
      return { kind: 'poly', closed: true, pts: ([[x1, y1], [x2, y1], [x2, y2], [x1, y2]] as Pt[]).map((q) => out(q, t)) };
    }
  }
  if (corners.length >= 3 && corners.length <= 6) {
    // flatten edges that are nearly level or upright
    const pts = corners.map((q) => [q[0], q[1]] as Pt);
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const deg = Math.abs((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);
      if (deg < 8 || deg > 172) a[1] = b[1] = (a[1] + b[1]) / 2;
      else if (Math.abs(deg - 90) < 8) a[0] = b[0] = (a[0] + b[0]) / 2;
    });
    return { kind: 'poly', closed: true, pts };
  }
  return null;
}

/** The clean drawing nearest to a hand-drawn stroke. `null` for a dot. */
export function recognize(raw: Pt[]): Shape | null {
  const total = pathLength(raw);
  if (raw.length < 2 || total < 12) return null;
  const p = resample(raw, Math.max(2, total / 160));
  const size = diag(p);
  if (isStraight(p)) return { kind: 'line', a: p[0], b: snapAngle(p[0], p[p.length - 1]) };

  const gap = dist(p[0], p[p.length - 1]);
  if (total > 50 && gap < Math.min(total * 0.18, size * 0.35)) {
    const closed = closedShape(p, size);
    if (closed) return closed;
  }
  const arrow = oneStrokeArrow(p, Math.max(4, size * 0.025));
  if (arrow) return arrow;

  // a few straight runs with clear corners (an L, a zigzag)
  const idx = simplify(p, Math.max(5, size * 0.05));
  if (idx.length >= 3 && idx.length <= 5) {
    const runs = idx.slice(1).map((j, k) => p.slice(idx[k], j + 1));
    const sharp = idx.slice(1, -1).every((i, k) => between(sub(p[i], p[idx[k]]), sub(p[idx[k + 2]], p[i])) > 50);
    if (sharp && runs.every((r) => r.length > 3 && isStraight(r))) {
      const pts: Pt[] = [p[0]];
      runs.forEach((r) => {
        const from = pts[pts.length - 1];
        const end = r[r.length - 1];
        pts.push(snapAngle(from, [from[0] + end[0] - r[0][0], from[1] + end[1] - r[0][1]]));
      });
      return { kind: 'poly', closed: false, pts };
    }
  }
  return shaft(p);
}

const f = (n: number) => Math.round(n * 10) / 10;
const xy = (p: Pt) => `${f(p[0])} ${f(p[1])}`;

/** SVG path data of a clean shape, heads included. */
export function shapePath(s: Shape): string {
  if (s.kind === 'ellipse') {
    const t = (s.rot * Math.PI) / 180;
    const a: Pt = [s.cx + s.rx * Math.cos(t), s.cy + s.rx * Math.sin(t)];
    const b: Pt = [s.cx - s.rx * Math.cos(t), s.cy - s.rx * Math.sin(t)];
    const arc = `A ${f(s.rx)} ${f(s.ry)} ${f(s.rot)} 1 1`;
    return `M ${xy(a)} ${arc} ${xy(b)} ${arc} ${xy(a)} Z`;
  }
  if (s.kind === 'poly') return `M ${s.pts.map(xy).join(' L ')}${s.closed ? ' Z' : ''}`;
  let d = s.kind === 'line' ? `M ${xy(s.a)} L ${xy(s.b)}` : `M ${xy(s.segs[0][0])} ${s.segs.map((c) => `C ${xy(c[1])} ${xy(c[2])} ${xy(c[3])}`).join(' ')}`;
  const ends = shaftEnds(s)!;
  for (const atStart of [true, false]) {
    const size = atStart ? s.headStart : s.headEnd;
    if (!size) continue;
    d += ` M ${headPoints(ends[atStart ? 0 : 1], endDirection(s, atStart), size).map(xy).join(' L ')}`;
  }
  return d;
}

/** Points along a shape, for the eraser to hit. */
export function shapeSamples(s: Shape): Pt[] {
  if (s.kind === 'line') return resample([s.a, s.b], 6);
  if (s.kind === 'poly') return resample(s.closed ? [...s.pts, s.pts[0]] : s.pts, 6);
  if (s.kind === 'curve') return s.segs.flatMap((c) => Array.from({ length: 30 }, (_, i) => bez(c, i / 29)));
  const t = (s.rot * Math.PI) / 180;
  return Array.from({ length: 90 }, (_, i) => {
    const a = (i / 90) * Math.PI * 2;
    const x = s.rx * Math.cos(a);
    const y = s.ry * Math.sin(a);
    return [s.cx + x * Math.cos(t) - y * Math.sin(t), s.cy + x * Math.sin(t) + y * Math.cos(t)] as Pt;
  });
}
