/* The book designer engine: a line-for-line port of Lama's Blender add-on «تصميم الكتب»
 * (raqim_book_designer.py). Every size is in centimetres. Coordinates follow the add-on:
 * x runs across the cover from the spine, y is up from the table, z runs along the page height.
 * The 3D view maps (x, y, z) to three.js as (sx·x, y, −z). */

export const NV = 13; // rows across the height of cover / sheets
export const LC = 24; // columns along a sheet

export type Product = 'BOOK' | 'NOTES' | 'PAPER' | 'CAL';
export type Pattern = 'leather' | 'card' | 'file' | 'file2' | 'rings' | 'travel' | 'lux';
export type FlapKind = 'none' | 'inside' | 'outside-full' | 'outside-angled' | 'outside-tab';
export type PaperDyn = 'thin' | 'thick' | 'xthick' | 'card' | 'ring';

export const PAPER: Record<string, [number, number]> = {
  A4: [21, 29.7], B5: [17.6, 25], A5: [14.8, 21], A6: [10.5, 14.8], TN: [11, 21],
  N76: [7.6, 7.6], N127: [12.7, 7.6], CAL: [29.7, 21],
};
export const PAPER_ITEMS: [string, string][] = [
  ['A4', 'A4 · 21×29.7'], ['B5', 'B5 · 17.6×25'], ['A5', 'A5 · 14.8×21'], ['A6', 'A6 · 10.5×14.8'],
  ['TN', 'المسافر · 11×21'], ['N76', 'ملاحظات · 7.6×7.6'], ['N127', 'ملاحظات · 12.7×7.6'], ['CAL', 'تقويم · 29.7×21'],
];

type Preset = {
  paper: string; cover_type: string; spine_pct: number; flap_kind: FlapKind; flap_pct: number; tab_pct: number; panel3_pct: number;
  closure: 'none' | 'elastic'; tilt: number; thick: string; path_round: number; cover_round: number; pages: number; margin: number;
  dome: 'none' | 'top'; spine_type: 'sew' | 'zip'; f_spine: number; f_mid: number; f_corner: number; color: [number, number, number];
};
export const PRESETS: Record<Pattern, Preset> = {
  leather: { paper: 'B5', cover_type: 'pu', spine_pct: 14, flap_kind: 'inside', flap_pct: 0, tab_pct: 100, panel3_pct: 0, closure: 'none', tilt: 1.1, thick: '0.4', path_round: 20, cover_round: 20, pages: 60, margin: 0.0, dome: 'none', spine_type: 'sew', f_spine: .12, f_mid: .45, f_corner: .85, color: [0.43, 0.29, 0.19] },
  card: { paper: 'B5', cover_type: 'board', spine_pct: 20, flap_kind: 'none', flap_pct: 0, tab_pct: 100, panel3_pct: 0, closure: 'none', tilt: 1.0, thick: '0.3', path_round: 0, cover_round: 0, pages: 60, margin: 0.5, dome: 'top', spine_type: 'sew', f_spine: .12, f_mid: .45, f_corner: .85, color: [0.73, 0.64, 0.50] },
  file: { paper: 'A5', cover_type: 'leather', spine_pct: 9, flap_kind: 'outside-angled', flap_pct: 20, tab_pct: 60, panel3_pct: 70, closure: 'none', tilt: 1.0, thick: '0.12', path_round: 30, cover_round: 15, pages: 50, margin: 1.0, dome: 'none', spine_type: 'sew', f_spine: .3, f_mid: .6, f_corner: .9, color: [0.29, 0.23, 0.20] },
  file2: { paper: 'A5', cover_type: 'pu', spine_pct: 30, flap_kind: 'none', flap_pct: 0, tab_pct: 100, panel3_pct: 0, closure: 'none', tilt: 1.0, thick: '0.6', path_round: 15, cover_round: 20, pages: 100, margin: 0.0, dome: 'none', spine_type: 'zip', f_spine: .1, f_mid: .35, f_corner: .6, color: [0.25, 0.20, 0.19] },
  rings: { paper: 'A5', cover_type: 'pu', spine_pct: 34, flap_kind: 'outside-tab', flap_pct: 20, tab_pct: 20, panel3_pct: 0, closure: 'none', tilt: 1.0, thick: '0.6', path_round: 15, cover_round: 20, pages: 100, margin: 1.0, dome: 'none', spine_type: 'sew', f_spine: .05, f_mid: .15, f_corner: .3, color: [0.48, 0.29, 0.16] },
  travel: { paper: 'TN', cover_type: 'leather', spine_pct: 16, flap_kind: 'none', flap_pct: 0, tab_pct: 100, panel3_pct: 0, closure: 'elastic', tilt: 1.0, thick: '0.12', path_round: 40, cover_round: 25, pages: 60, margin: 0.3, dome: 'none', spine_type: 'sew', f_spine: .25, f_mid: .55, f_corner: .8, color: [0.35, 0.16, 0.13] },
  lux: { paper: 'A5', cover_type: 'pu', spine_pct: 45, flap_kind: 'outside-tab', flap_pct: 20, tab_pct: 18, panel3_pct: 0, closure: 'none', tilt: 1.0, thick: '0.6', path_round: 15, cover_round: 20, pages: 100, margin: 1.0, dome: 'none', spine_type: 'sew', f_spine: .08, f_mid: .25, f_corner: .45, color: [0.48, 0.12, 0.17] },
};
export const PATTERN_ITEMS: [Pattern, string][] = [
  ['leather', '1. الدفتر الجلدي'], ['card', '2. المجلد الكرتون'], ['file', '3. كتب الملف'], ['file2', '3-2. كتب الملف 2 (سستة)'],
  ['rings', '4. أجندة الحلقات'], ['travel', '5. دفتر المسافر'], ['lux', '6. أجندة الحلقات الفاخرة'],
];
export const PRODUCT_DEFAULTS: Record<Exclude<Product, 'BOOK'>, Partial<BookParams>> = {
  NOTES: { paper: 'N76', pages: 100, paper_type: 'thin', binding: 'glue', line_style: 'lined', line_count: 8 },
  PAPER: { paper: 'A4', pages: 50, paper_type: 'thick', binding: 'glue', line_style: 'lined', line_count: 30 },
  CAL: { paper: 'CAL', pages: 12, paper_type: 'xthick', binding: 'spiral', line_style: 'grid', line_count: 6 },
};
export const COVER: Record<string, [number, [number, number, number]]> = {
  leather: [.12, [.2, .5, .85]], pu: [.4, [.1, .35, .6]], board: [.3, [.12, .45, .85]], cloth: [.2, [.02, .06, .1]], paper: [.035, [.4, .75, 1]],
};
export const PTYPE: Record<string, number> = { thin: .08, thick: .15, xthick: .3 };
const PDYN: Record<PaperDyn, { flex: number; sag: number; ring?: boolean }> = {
  thin: { flex: .95, sag: .35 }, thick: { flex: .6, sag: .18 }, xthick: { flex: .8, sag: .42 },
  card: { flex: .06, sag: .03 }, ring: { flex: .25, sag: .1, ring: true },
};
export const ZIPC: Record<string, [number, number, number]> = { gold: [.83, .6, .2], silver: [.8, .8, .82], black: [.03, .03, .03] };

export type BookParams = {
  product: Product; pattern: Pattern; paper: string; direction: 'rtl' | 'ltr';
  spine_pct: number; spine_type: 'sew' | 'zip'; ring_holes: number; path_round: number; cover_round: number;
  dome: 'none' | 'top'; dome_d: number; zip_margin: number; zip_metal: 'gold' | 'silver' | 'black';
  flap_kind: FlapKind; flap_pct: number; tab_pct: number; panel3_pct: number; closure: 'none' | 'elastic';
  cover_type: string; thick: string; pages: number; paper_type: 'thin' | 'thick' | 'xthick';
  binding: 'glue' | 'spiral' | 'none';
  f_spine: number; f_mid: number; f_corner: number;
  open: number; flap_open: number; zip_open: number; page_pos: number; pdyn: PaperDyn;
  line_style: 'blank' | 'lined' | 'grid' | 'dots' | 'cornell'; line_count: number; line_top: number; line_bottom: number; line_margin: number;
  line_color: [number, number, number]; paper_color: [number, number, number]; cover_color: [number, number, number];
};

export const DEFAULT_PARAMS: BookParams = {
  product: 'BOOK', pattern: 'leather', paper: 'B5', direction: 'rtl', spine_pct: 14, spine_type: 'sew', ring_holes: 0,
  path_round: 20, cover_round: 20, dome: 'none', dome_d: .6, zip_margin: 1.5, zip_metal: 'gold', flap_kind: 'inside',
  flap_pct: 0, tab_pct: 100, panel3_pct: 0, closure: 'none', cover_type: 'pu', thick: '0.4', pages: 60, paper_type: 'thick',
  binding: 'glue', f_spine: .12, f_mid: .45, f_corner: .85, open: 0, flap_open: 0, zip_open: 0, page_pos: 0, pdyn: 'thick',
  line_style: 'lined', line_count: 24, line_top: 2, line_bottom: 1, line_margin: 2.2,
  line_color: [.55, .68, .78], paper_color: [.96, .94, .89], cover_color: [.43, .29, .19],
};

// ---------------------------- the rules -----------------------------------
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export type Pt = [number, number];

export function qE(A: number, B: number) {
  return A + B > 0 ? Math.PI * (3 * (A + B) - Math.sqrt((3 * A + B) * (A + 3 * B))) / 4 : 0;
}

/** centres (cm, along the page height) of n punched holes, evenly over 80% of the height */
export function holeZ(n: number, H: number) {
  if (n <= 1) return Array(n).fill(0) as number[];
  return Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * H * .8 / (n - 1));
}

export type Geometry = ReturnType<typeof calc>;

export function calc(p: BookParams) {
  const [Wp, Hp] = PAPER[p.paper];
  const pr = PRESETS[p.pattern] ?? PRESETS.leather;
  const zm = p.spine_type === 'zip' ? p.zip_margin : 0;
  const m = Math.max(pr.margin, .6), panelW = Wp + m + zm, coverH = Hp + m + 2 * zm; // the cover is always larger than the paper
  const t = parseFloat(p.thick);
  const k = Math.min(.5, p.path_round / 100), E = 1.8;
  const fac = 1 - 2 * k + 2 * qE(E * k, k);
  const dome = p.dome === 'top' && k === 0 ? p.dome_d : 0;
  const inside = p.flap_kind === 'inside', out = p.flap_kind.startsWith('outside');
  // the spine ends where the pages end: its height comes from the sheet count, not from a ratio
  const Tb0 = p.pages * PTYPE[p.paper_type] / 10;
  const h = Math.max(.3, (pr.tilt > 1 ? .88 * Tb0 : Tb0) + t + (inside ? t : 0) + .06 + (p.ring_holes ? .6 : 0));
  const Sp = h * fac + Math.PI * dome / 2, r = k * h, rh = E * r;
  const F = inside ? 3 * h : 0;
  const Tb = Tb0;
  const tilt = pr.tilt, need = h;
  const yRest = Tb + t + (inside ? t : 0);
  const yEnd = tilt <= 1 ? h : Math.max(h / tilt, yRest + .02); // the free edge rests on the airy fore-edge
  const hf = F > 0 ? Math.max(.05, yEnd - t) : 0, rf = k * hf, rfh = E * rf;
  const w = F > 0 ? Math.max(0, (h - hf * fac) / 2) : 0;
  const rest = F - (F > 0 ? h : 0);
  const a = Math.asin(clamp((h - yEnd) / panelW, -1, 1));
  const Ho = yEnd + t, ro = k * Ho;
  const S2 = out ? Ho * fac : 0, P3 = out ? Wp * p.panel3_pct / 100 : 0, FL = out ? Wp * p.flap_pct / 100 : 0;
  const flatW = 2 * panelW + Sp + F + S2 + P3 + FL;
  const needPct = (need * fac + Math.PI * dome / 2) / Wp * 100;
  return { Wp, Hp, zm, panelW, coverH, Sp, t, k, h, r, rh, dome, F, Tb, need, yEnd, hf, rf, rfh, w, rest, a, out, Ho, ro, S2, P3, FL, flatW, needPct, inside };
}

/** Closed fold path (cm): front end → spine → back → extensions, with the part each point belongs to. */
export function profile(G: Geometry): [Pt[], string[]] {
  const P: Pt[] = [], tag: string[] = [];
  const arc = (cx: number, cy: number, RX: number, RY: number, a0: number, a1: number, n = 16, t_ = 'spine') => {
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; P.push([cx + RX * Math.cos(a), cy + RY * Math.sin(a)]); tag.push(t_); }
  };
  P.push([G.dome + G.panelW * Math.cos(G.a), G.h - G.panelW * Math.sin(G.a)]); tag.push('front');
  if (G.dome) arc(G.dome / 2, G.h, G.dome / 2, G.dome / 2, 0, Math.PI);
  arc(0, G.h - G.r, G.rh, G.r, Math.PI / 2, Math.PI);
  arc(0, G.r, G.rh, G.r, Math.PI, 1.5 * Math.PI);
  P.push([G.panelW, 0]); tag.push('back');
  if (G.out) {
    const X = G.panelW, ro = G.ro;
    arc(X, ro, 1.8 * ro, ro, -Math.PI / 2, 0, 16, 'ext'); arc(X, G.Ho - ro, 1.8 * ro, ro, 0, Math.PI / 2, 16, 'ext');
    P.push([X - (G.P3 + G.FL), G.Ho]); tag.push('ext');
  }
  if (G.F > 0) {
    const X = G.panelW + G.w; P.push([X, 0]); tag.push('ext');
    arc(X, G.rf, G.rfh, G.rf, -Math.PI / 2, 0, 16, 'ext'); arc(X, G.hf - G.rf, G.rfh, G.rf, 0, Math.PI / 2, 16, 'ext');
    P.push([G.panelW - Math.max(0, G.rest), G.hf]); tag.push('ext');
  }
  const Q: Pt[] = [], T: string[] = [];
  P.forEach((pt, i) => { if (!Q.length || dist(Q[Q.length - 1], pt) > 1e-4) { Q.push(pt); T.push(tag[i]); } });
  return [Q, T];
}

export function flexAt(p: BookParams, u: number, v: number) {
  if (p.cover_type === 'board' || p.cover_type === 'cloth') return 0;
  const s = p.f_spine, m = p.f_mid, c = p.f_corner;
  const r = Math.min(1, u / .65), e = r * r * (3 - 2 * r); let f = s + (m - s) * e;
  const w = Math.min(1, u * (1 - v) * 1.35); f += (c - m) * w * w * (3 - 2 * w);
  return clamp(f, 0, 1);
}

/** Writing lines on one page, in cm from the top — this is what the writing app reads. */
export function linesSpec(p: BookParams) {
  const [Wp, Hp] = PAPER[p.paper];
  const top = p.line_top, bot = p.line_bottom;
  const n = Math.max(1, p.line_count), sp = (Hp - top - bot) / n;
  const ys = p.line_style === 'lined' || p.line_style === 'cornell' ? Array.from({ length: n }, (_, i) => +(top + sp * (i + 1)).toFixed(3)) : [];
  return { style: p.line_style, count: n, spacing_cm: +sp.toFixed(3), top_cm: top, bottom_cm: bot, margin_x_cm: p.line_margin, page_cm: [Wp, Hp], lines_y_cm: ys };
}

/** Applying a pattern copies its preset into the parameters, as the add-on does. */
export function applyPattern(p: BookParams, pattern: Pattern): BookParams {
  const pr = PRESETS[pattern];
  const next: BookParams = {
    ...p, pattern, paper: pr.paper, cover_type: pr.cover_type, spine_pct: pr.spine_pct, flap_kind: pr.flap_kind, flap_pct: pr.flap_pct,
    tab_pct: pr.tab_pct, panel3_pct: pr.panel3_pct, closure: pr.closure, thick: pr.thick, path_round: pr.path_round,
    cover_round: pr.cover_round, pages: pr.pages, dome: pr.dome, spine_type: pr.spine_type, f_spine: pr.f_spine, f_mid: pr.f_mid,
    f_corner: pr.f_corner, cover_color: [...pr.color] as [number, number, number],
    pdyn: pattern === 'rings' || pattern === 'lux' ? 'ring' : pattern === 'file2' ? 'xthick' : 'thick',
  };
  return autoSpine(next);
}

export function applyProduct(p: BookParams, product: Product): BookParams {
  if (product === 'BOOK') return { ...p, product };
  const next = { ...p, product, ...PRODUCT_DEFAULTS[product] } as BookParams;
  next.pdyn = next.binding === 'spiral' ? 'ring' : next.paper_type;
  return next;
}

export function applyCover(p: BookParams, coverType: string): BookParams {
  const [t, f] = COVER[coverType];
  const thick = ({ .12: '0.12', .4: '0.4', .3: '0.3', .2: '0.2', .035: '0.035' } as Record<number, string>)[t];
  return autoSpine({ ...p, cover_type: coverType, thick, f_spine: f[0], f_mid: f[1], f_corner: f[2] });
}

export function autoSpine(p: BookParams): BookParams {
  if (p.product !== 'BOOK') return p;
  const G = calc(p);
  return G.h < G.need - 1e-6 ? { ...p, spine_pct: Math.ceil(G.needPct) } : p;
}

// ---------------------------- the built book (state between poses) -----------------------------
export type BookState = {
  kind: 'book' | 'pad'; n: number; W: number; Hh: number; Tb: number; c: number; ce: number; sx: number;
  G?: Geometry; P: Pt[]; T: string[]; NF: number; holes: number; yb: number; x0: number; xk?: number[]; ringR: number;
  t: number; gut: number;
  /** rest arc length (cm) of every path column, from the front's free edge; constant through any pose */
  S: number[];
  /** cover corner radius (cm) at the two free ends of the path (0 = square corners) */
  cornerR: number;
};

/* ---------------------------- rest-state UVs and corners ---------------------------------- */
/** cumulative arc length along a polyline (cm) */
export function arcLengths(points: Pt[]) {
  const s = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) s[i] = s[i - 1] + dist(points[i - 1], points[i]);
  return s;
}
/** how far a corner of radius r pulls a row in, at distance d (cm) from the free edge */
export function cornerInsetCm(d: number, r: number) {
  if (r <= 0 || d >= r) return 0;
  const y = Math.max(0, d);
  return r - Math.sqrt(Math.max(0, r * r - (r - y) ** 2));
}
/** «مرونة زوايا الدفتر» is geometry: the radius of the exposed cover corners.
 *  0–100 % of half the smaller panel side (legacy saved percentages keep their meaning). */
export function coverCornerRadius(p: BookParams, G: Geometry) {
  return .5 * Math.min(G.panelW, G.coverH) * clamp(p.cover_round, 0, 100) / 100;
}
/** add columns near the two free ends of the path (the front's edge and the path's last run) so a rounded corner
 *  has columns to follow: m even steps inside the radius, the rest of the front panel keeps its even spacing.
 *  Only straight runs are split, so the rest shape (and the paper block fitted to it) does not change. */
function refineEnds(P: Pt[], T: string[], NF: number, r: number, m = 8): [Pt[], string[]] {
  if (r <= 0) return [P, T];
  const along = (a: Pt, b: Pt, d: number): Pt => { const l = dist(a, b); return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; };
  // the front panel: P[0] (free edge) … P[NF] (where the spine begins), a straight run
  const a = P[0], b = P[NF], L = dist(a, b), rf = Math.min(r, L * .5);
  const rest = Math.max(1, Math.round((L - rf) / (L / NF)));
  const front: Pt[] = [a];
  for (let k = 1; k <= m; k++) front.push(along(a, b, rf * k / m));
  for (let k = 1; k < rest; k++) front.push(along(a, b, rf + (L - rf) * k / rest));
  let Q = [...front, ...P.slice(NF)], U = [...front.map(() => 'front'), ...T.slice(NF)];
  // the path's last straight run (the back panel, or the flap's last piece)
  const n = Q.length, c = Q[n - 1], e = Q[n - 2], lc = dist(c, e), rb = Math.min(r, lc * .5);
  if (rb > 1e-3) {
    const tail: Pt[] = []; for (let k = m; k >= 1; k--) tail.push(along(c, e, rb * k / m));
    const tag = U[n - 1]; Q = [...Q.slice(0, -1), ...tail, c]; U = [...U.slice(0, -1), ...tail.map(() => tag), tag];
  }
  return [Q, U];
}

/** Paper block under gravity on the back panel. Pressed at the spine (binding / zipper), with air between the
 *  sheets toward the fore-edge, so it is thinner at the spine (c per sheet) than at the edge (ce per sheet).
 *  It is placed and sized so that it never passes through the cover; the cover rests on its airy edge. */
function fitBlock(st: BookState) {
  const G = st.G!, t = G.t, n = st.n;
  const P = st.P.map(([x, y]) => [x, y + t / 2] as Pt);
  const Qx: number[] = [], Qy: number[] = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], k = Math.max(1, Math.floor(dist(a, b) / .02));
    for (let s = 0; s < k; s++) { Qx.push(a[0] + (b[0] - a[0]) * s / k); Qy.push(a[1] + (b[1] - a[1]) * s / k); }
  }
  Qx.push(P[P.length - 1][0]); Qy.push(P[P.length - 1][1]);
  const yb = t + .002, clr = t / 2 - 1e-3, nom = Math.max(G.Tb, .02) / n;
  const ok = (x0: number, W: number, cs: number, ce: number) => {
    let best = Infinity;
    for (let i = 0; i < Qx.length; i++) {
      const r = clamp((Qx[i] - x0) / W, 0, 1), top = yb + n * (cs + (ce - cs) * r);
      const dy = Qy[i] > top ? Qy[i] - top : Qy[i] < yb ? yb - Qy[i] : 0;
      const dx = Math.max(Math.max(x0 - Qx[i], 0), Qx[i] - (x0 + W));
      const d = Math.hypot(dx, dy); if (d < best) best = d;
      if (best < clr) return false;
    }
    return best >= clr;
  };
  const holes = st.holes, R = Math.max(.8, (st.Tb + .25 + t / 2) * .55); st.ringR = R; // D-ring width
  const xs0 = holes ? Math.max(.05, R - .55) : .05; // the ring's back sits between the spine and the paper
  let W = st.W; const cs = nom * .88;
  while (W > 1) {
    let cTry = cs;
    while (cTry > nom * .2) {
      for (let x0 = xs0; x0 < 12; x0 += .01) {
        if (!ok(x0, W, cTry, cTry)) continue;
        while (!holes && x0 > -15 && ok(x0 - .01, W, cTry, cTry)) x0 -= .01; // glue the block's back to the spine wall
        let lo = cTry, hi = nom * 1.18; // let the fore-edge breathe as far as the cover allows
        if (ok(x0, W, cTry, hi)) lo = hi;
        else for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (ok(x0, W, cTry, mid)) lo = mid; else hi = mid; }
        // glued spine: every sheet's back edge is pushed into the spine until it meets the cover wall at its own height
        const rad = t / 2 + cTry * .5 + .005, xk: number[] = [];
        for (let k = 0; k < n; k++) {
          const yk = yb + (k + .5) * cTry;
          if (holes) { xk.push(x0); continue; }
          const near: number[] = [];
          for (let i = 0; i < Qx.length; i++) if (Math.abs(Qy[i] - yk) < rad) near.push(i);
          let found = x0, prev = x0, first = true;
          for (let xs = x0; xs > -15; xs -= .01) {
            let hit = false;
            for (const i of near) if (Math.hypot(xs - Qx[i], yk - Qy[i]) < rad) { hit = true; break; }
            if (hit) { found = first ? x0 : prev; break; }
            prev = xs; first = false;
          }
          xk.push(found);
        }
        Object.assign(st, { x0, W, yb, c: cTry, ce: lo, Tb: n * cTry, xk });
        return;
      }
      cTry *= .97;
    }
    W -= .1;
  }
  Object.assign(st, { x0: .05, yb, ce: st.c });
}

export function buildState(p: BookParams): BookState {
  if (p.product === 'BOOK') {
    const G = calc(p); let [P, T] = profile(G);
    const NF = 26; // physical cover topology: sufficient even for a square rigid board
    const a = P[0], b = P[1];
    P = [a, ...Array.from({ length: NF - 1 }, (_, s) => [a[0] + (b[0] - a[0]) * (s + 1) / NF, a[1] + (b[1] - a[1]) * (s + 1) / NF] as Pt), ...P.slice(1)];
    T = [...Array(NF).fill('front'), ...T.slice(1)];
    const cornerR = coverCornerRadius(p, G);
    [P, T] = refineEnds(P, T, NF, cornerR);
    const nf = T.filter(t => t === 'front').length;     // front columns (more near a rounded corner)
    const n = Math.max(1, Math.min(Math.round(p.pages), 400));
    const W = Math.min(G.Wp, G.panelW - .3), Hh = Math.min(G.Hp, G.coverH - .4);
    const roof = (G.F > 0 ? G.hf - .04 : G.yEnd) - .04;
    const Tb = Math.max(.02, Math.min(G.Tb, roof - G.t));
    const st: BookState = { kind: 'book', n, W, Hh, Tb, c: Tb / n, ce: Tb / n, sx: p.direction === 'rtl' ? -1 : 1, G, P, T, NF: nf, holes: p.ring_holes, yb: G.t, x0: .05, ringR: .8, t: G.t, gut: 0, S: Array.from(arcLengths(P)), cornerR };
    fitBlock(st);
    return st;
  }
  const [Wp, Hp] = PAPER[p.paper];
  const t = p.product === 'CAL' ? .2 : 0;
  const n = Math.max(1, Math.min(Math.round(p.pages), 400)), Tb = p.pages * PTYPE[p.paper_type] / 10;
  return { kind: 'pad', n, W: Hp, Hh: Wp, Tb, c: Tb / n, ce: Tb / n, t, sx: 1, P: [], T: [], NF: 0, holes: 0, yb: t, x0: 0, ringR: 0, gut: 0, S: [], cornerR: 0 };
}

// ---------------------------- pose -----------------------------------------
export type Vec3 = [number, number, number];
export type CoverPose = { rows: Pt[][]; points: Vec3[]; open: number };

/** The cover's grid (NV rows × P columns) for the current motion values. Returns the 2D rows too (the zipper rides them). */
export function poseCover(p: BookParams, st: BookState): CoverPose {
  const G = st.G!, P = st.P, T = st.T, t = G.t;
  const zipped = p.spine_type === 'zip' && p.zip_open < .97;
  const o = zipped ? 0 : p.open;
  const bell = Math.sin(Math.PI * o);
  const p1 = clamp(o - .18 * bell * (1 - p.f_spine), 0, 1); // the stiff spine follows last
  const qOut = G.out ? p.flap_open : 0;
  const qIn = G.inside ? clamp((o - .06) / .94, 0, 1) ** 1.5 : 0; // inside extension follows the cover
  const i0 = P.findIndex(pt => Math.abs(pt[0]) < 1e-6 && Math.abs(pt[1]) < 1e-6);
  const ib = T.lastIndexOf('back');
  const heads = (seq: Pt[]) => seq.slice(0, -1).map((q, k) => Math.atan2(seq[k + 1][1] - q[1], seq[k + 1][0] - q[0]));
  const unwrap = (h: number[]) => { for (let k = 1; k < h.length; k++) { while (h[k] - h[k - 1] > Math.PI) h[k] -= 2 * Math.PI; while (h[k] - h[k - 1] < -Math.PI) h[k] += 2 * Math.PI; } return h; };
  const fwd = P.slice(0, i0 + 1).reverse(); // (0,0) → spine → front end
  const hF = unwrap(heads(fwd)), seg = fwd.slice(0, -1).map((q, k) => dist(q, fwd[k + 1]));
  const back = P.slice(i0), hB = unwrap(heads(back)), sB = back.slice(0, -1).map((q, k) => dist(q, back[k + 1]));
  const NF = st.NF, nsp = hF.length - NF; // spine segments first, then the front panel's NF segments
  // u along the front panel by rest length (equal to (k + .5) / NF when the columns are even)
  const fLen = seg.slice(nsp).reduce((a, b) => a + b, 0); const uF: number[] = []; { let acc = 0; for (let k = nsp; k < hF.length; k++) { uF.push((acc + seg[k] / 2) / fLen); acc += seg[k]; } }
  const rows: Pt[][] = [];
  for (let j = 0; j < NV; j++) {
    const v = j / (NV - 1);
    let x = 0, y = 0; const ptsF: Pt[] = [[0, 0]];
    for (let k = 0; k < hF.length; k++) {
      let pu: number;
      if (k < nsp) pu = p1; // the spine relaxes with the hinge
      else { const u = uF[k - nsp]; pu = (p.cover_type === 'board' || p.cover_type === 'cloth') ? o : clamp(o + bell * .45 * (flexAt(p, u, v) - p.f_spine), 0, 1); }
      const th = hF[k] + (Math.PI - hF[k]) * pu;
      x += Math.cos(th) * seg[k]; y += Math.sin(th) * seg[k]; ptsF.push([x, y]);
    }
    x = 0; y = 0; const ptsB: Pt[] = [];
    for (let k = 0; k < hB.length; k++) {
      const isExt = i0 + k + 1 > ib;
      const q = isExt ? (G.out ? qOut : qIn) : 0;
      const th = hB[k] + (0 - hB[k]) * q;
      x += Math.cos(th) * sB[k]; y += Math.sin(th) * sB[k]; ptsB.push([x, y]);
    }
    rows.push([...ptsF.reverse(), ...ptsB]); // same order as P
  }
  const points: Vec3[] = [], half = coverHalfHeights(st);
  for (let j = 0; j < NV; j++) {
    const f = 1 - 2 * j / (NV - 1);
    rows[j].forEach(([cx, cy], i) => points.push([st.sx * cx, cy + t / 2, f * half[i]]));
  }
  st.gut = o * o * (3 - 2 * o);
  return { rows, points, open: o };
}

/** half the cover height at every path column: the rounded corners pull the rows in near the free ends */
export function coverHalfHeights(st: BookState) {
  const H = st.G!.coverH / 2, S = st.S, L = S[S.length - 1], r = st.cornerR;
  return S.map(s => H - Math.max(cornerInsetCm(s, r), cornerInsetCm(L - s, r)));
}

/** One sheet's grid (NV rows × LC columns), in the add-on's (x, y) per row. */
function leafPoints(p: BookParams, st: BookState, i: number, P_: number, bell: number, dirn: number): Pt[][] {
  const book = st.kind === 'book';
  const D = PDYN[p.pdyn] ?? PDYN.thick, n = st.n, c = st.c, W = st.W;
  let yb: number, ring: boolean, xh: number, LR: number, LL: number;
  if (book) {
    const G = st.G!; ring = !!D.ring; yb = st.yb;
    xh = ring ? .9 : (st.xk ? st.xk[i] : st.x0);
    LR = ring ? W : W + .1; LL = ring ? W : G.Sp + .15 + W + xh;
  } else {
    yb = st.t; ring = p.binding === 'spiral'; xh = ring ? .6 : 0;
    LR = W - xh; LL = W - xh;
  }
  const airy = book && !ring;
  const ce = airy ? st.ce : c;
  // «فوليوم»: as the book opens the sheets breathe like hair given volume — tight at the spine, they rise and
  // spread quickly, are fullest around the middle and settle a little toward the edge.
  const gut = airy ? st.gut : 0, VOL = 1.2, ceV = ce * (1 + VOL * gut);
  const F = (r: number) => { r = clamp(r, 0, 1); const fv = Math.sin(Math.PI / 2 * Math.min(1, r / .55)) * (1 - .22 * Math.max(0, (r - .55) / .45)); return r + (fv - r) * gut; };
  const hgt = (k: number, r: number, left: boolean) => yb + ((left ? n - 1 - k : k) + .5) * (c + (ceV - c) * F(r));
  const gap = (r: number) => c + (ceV - c) * F(r);
  if (airy && (P_ === 0 || P_ === 1)) { // resting on a stack: draw the breathing profile directly
    const left = P_ === 1, Ls = left ? LL : LR, sg = left ? -1 : 1;
    const row: Pt[] = Array.from({ length: LC }, (_, k) => [xh + sg * Ls * k / (LC - 1), hgt(i, k / (LC - 1), left)]);
    return Array.from({ length: NV }, () => row.map(q => [q[0], q[1]] as Pt));
  }
  const yR = hgt(i, 1, false), yL = hgt(i, 1, true), hR = hgt(i, 0, false), hL = hgt(i, 0, true);
  // the spine edge climbs/descends only while it is clear of both stacks
  let sh = hL >= hR ? Math.min(1, P_ / .15) : Math.max(0, (P_ - .85) / .15); sh = sh * sh * (3 - 2 * sh);
  const yh = hR + (hL - hR) * sh;
  const a0 = -Math.atan2(yh - yR, LR), a1 = Math.PI + Math.atan2(yh - yL, LL), L = LR + (LL - LR) * P_;
  const hasR = P_ > 0 && P_ < 1 && i > 0, hasL = P_ > 0 && P_ < 1 && i < n - 1;
  const floor = (x: number) => {
    if (x >= xh) { const r = (x - xh) / LR; return hasR ? hgt(i - 1, r, false) + gap(r) : yb + .5 * c; }
    const r = (xh - x) / LL; return hasL ? hgt(i + 1, r, true) + gap(r) : yb + .5 * c;
  };
  const out: Pt[][] = [];
  for (let j = 0; j < NV; j++) {
    const v = j / (NV - 1); let x = xh, y = yh; const row: Pt[] = [];
    for (let k = 0; k < LC; k++) {
      const u = k / (LC - 1);
      const q = clamp(P_ + D.flex * bell * u * (.35 + .45 * (1 - v)) * dirn, 0, 1);
      let th = a0 + (a1 - a0) * q; th += D.sag * bell * u * (th < Math.PI / 2 ? -1 : 1) * .9;
      if (k) {
        x += Math.cos(th) * L / (LC - 1); y += Math.sin(th) * L / (LC - 1);
        if (P_ > 0 && P_ < 1) y = Math.max(y, floor(x)); // it rests on the stack, never sinks into it
      }
      row.push([x, y]);
    }
    out.push(row);
  }
  return out;
}

/** Geometric radius of the exposed sheet corners, inside the rounded cover. */
export function paperCornerRadius(st: BookState) {
  if (st.kind !== 'book' || !st.G) return 0;
  const inset = Math.max(0, Math.min(st.G.panelW - (st.x0 + st.W), (st.G.coverH - st.Hh) / 2));
  return clamp(st.cornerR - inset, 0, Math.min(st.W, st.Hh / 2) * .95);
}

/** Every sheet's grid for the current page position. Sheets are returned bottom (index 0) to top. */
export function poseLeaves(p: BookParams, st: BookState, openOk: boolean): Vec3[][] {
  const n = st.n, Hh = st.Hh, radius = paperCornerRadius(st);
  const pos = openOk ? p.page_pos * n : 0;
  const k = Math.floor(pos), f = pos - k; // k sheets already turned, sheet k turning by f
  const sheets: Vec3[][] = Array(n);
  for (let idx = 0; idx < n; idx++) {
    const i = n - 1 - idx; // the top sheet (highest i) turns first
    let P_ = 0, b = 0;
    if (idx < k) P_ = 1;
    else if (idx === k && f > 1e-4) { P_ = f * f * (3 - 2 * f); b = Math.sin(Math.PI * P_); }
    const rows = leafPoints(p, st, i, P_, b, 1);
    const pts: Vec3[] = [];
    rows.forEach((row, j) => {
      for (let k = 0; k < row.length; k++) {
        const [x, y] = row[k];
        const half = Hh / 2 - cornerInsetCm(st.W * (1 - k / (LC - 1)), radius);
        const z = (1 - 2 * j / (NV - 1)) * half;
        pts.push(st.kind === 'book' ? [st.sx * x, y, z] : [z, y, -x]);
      }
    });
    sheets[i] = pts;
  }
  return sheets;
}

/** The zipper: lower half along the back panel, upper half stitched to the front cover's edge. */
export function poseZip(p: BookParams, st: BookState, rows: Pt[][]) {
  const G = st.G!, t = G.t, sx = st.sx;
  const H2 = G.coverH / 2 - .15, X1 = G.panelW - .1;
  // follows the cover's rounded corners (radius less the margin), so the tape never leaves the cover
  const rc = Math.min(Math.max(0, st.cornerR - .12), H2, X1 - .3);
  const path: Pt[] = rc <= 1e-3 ? [
    ...Array.from({ length: 25 }, (_, s) => [.3 + (X1 - .3) * s / 24, -H2] as Pt),
    ...Array.from({ length: 15 }, (_, s) => [X1, -H2 + 2 * H2 * (s + 1) / 16] as Pt),
    ...Array.from({ length: 25 }, (_, s) => [X1 - (X1 - .3) * s / 24, H2] as Pt),
  ] : [
    ...Array.from({ length: 21 }, (_, s) => [.3 + (X1 - rc - .3) * s / 20, -H2] as Pt),
    ...Array.from({ length: 8 }, (_, s) => { const a = -Math.PI / 2 + Math.PI / 2 * (s + 1) / 8; return [X1 - rc + rc * Math.cos(a), -H2 + rc + rc * Math.sin(a)] as Pt; }),
    ...Array.from({ length: 7 }, (_, s) => [X1, -H2 + rc + (2 * H2 - 2 * rc) * (s + 1) / 8] as Pt),
    ...Array.from({ length: 8 }, (_, s) => { const a = Math.PI / 2 * s / 8; return [X1 - rc + rc * Math.cos(a), H2 - rc + rc * Math.sin(a)] as Pt; }),
    ...Array.from({ length: 21 }, (_, s) => [X1 - rc - (X1 - rc - .3) * s / 20, H2] as Pt),
  ];
  const und = (x: number) => G.h + (G.yEnd - G.h) * clamp(x / Math.max(.01, G.panelW), 0, 1);
  const loTop: Vec3[] = path.map(([x, y]) => [x, y, (t + und(x)) / 2]);
  const NF = st.NF, PW = G.panelW, CH = G.coverH, Sf = st.S.slice(0, NF + 1);
  const lerp = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const front = (x: number, y: number) => {
    // column by rest length from the free edge (the front panel's columns may be uneven near a rounded corner)
    const sx_ = clamp(PW - x, 0, Sf[NF] - 1e-6); let i = 0; while (i < NF - 1 && Sf[i + 1] <= sx_) i++;
    const fc = (sx_ - Sf[i]) / Math.max(1e-9, Sf[i + 1] - Sf[i]);
    const jf = clamp((.5 - y / CH) * (NV - 1), 0, NV - 1 - 1e-6), j = Math.floor(jf), fj = jf - j;
    const R0 = rows[j], R1 = rows[j + 1];
    const pA = lerp(lerp(R0[i], R0[i + 1], fc), lerp(R1[i], R1[i + 1], fc), fj);
    const tA = lerp([R0[i + 1][0] - R0[i][0], R0[i + 1][1] - R0[i][1]], [R1[i + 1][0] - R1[i][0], R1[i + 1][1] - R1[i][1]], fj);
    const L = Math.hypot(tA[0], tA[1]) || 1;
    return [pA[0], pA[1] + t / 2, -tA[1] / L, tA[0] / L];
  };
  const upTop: Vec3[] = [], upBot: Vec3[] = [];
  for (const [x, y] of loTop) {
    const [cx, cy, nx, ny] = front(x, y), ix = cx + nx * t / 2, iy = cy + ny * t / 2, half = Math.max(0, (und(x) - t) / 2);
    upTop.push([ix, y, iy]); upBot.push([ix + nx * half, y, iy + ny * half]);
  }
  // to (x across, y up, z along the height) in book space
  const toBook = (q: Vec3): Vec3 => [sx * q[0], q[2], q[1]];
  const k = clamp(Math.floor(p.zip_open * (loTop.length - 1)), 0, loTop.length - 1);
  const [sxl, syl, szl] = loTop[k];
  return {
    lower: { a: loTop.map(q => toBook([q[0], q[1], t])), b: loTop.map(toBook) },
    upper: { a: upTop.map(toBook), b: upBot.map(toBook) },
    teethLower: loTop.map(toBook), teethUpper: upBot.map(toBook),
    slider: toBook([sxl, syl, szl + .1]),
  };
}

/** The settings and writing lines in the same JSON the add-on copies («نسخ للويب»), so the two tools agree. */
export function exportSettings(p: BookParams) {
  const d: Record<string, unknown> = { format: 'raqim-book/1', product: p.product };
  if (p.product === 'BOOK') {
    const G = calc(p), [P] = profile(G);
    const derived: Record<string, number> = {};
    for (const [k, v] of Object.entries(G)) if (typeof v === 'number') derived[k] = +v.toFixed(3);
    Object.assign(d, {
      pattern: p.pattern, direction: p.direction, spine_type: p.spine_type, zip_metal: p.zip_metal, flap_kind: p.flap_kind,
      closure: p.closure, cover_type: p.cover_type, paper: p.paper, page_cm: PAPER[p.paper],
      inputs: { thick: parseFloat(p.thick), pages: p.pages, spinePct: p.spine_pct, pathRound: p.path_round, coverRound: p.cover_round },
      derived_cm: derived, profile_cm: P.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]),
      motion: { spine: p.f_spine, middle: p.f_mid, corner: p.f_corner, paper: p.pdyn },
    });
  } else Object.assign(d, { paper: p.paper, page_cm: PAPER[p.paper], pages: p.pages, binding: p.binding, paper_type: p.paper_type });
  d.writing_lines = linesSpec(p);
  d.colors = { cover: p.cover_color, paper: p.paper_color, line: p.line_color };
  return d;
}

/** Reads settings copied from the add-on («استيراد من الويب» in reverse). */
export function importSettings(p: BookParams, d: Record<string, any>): BookParams {
  let next = { ...p };
  if (d.pattern in PRESETS) next = applyPattern(next, d.pattern);
  for (const k of ['paper', 'direction', 'spine_type', 'cover_type'] as const) if (d[k]) (next as any)[k] = d[k];
  const I = d.inputs ?? {};
  if ('spinePct' in I) next.spine_pct = Math.round(I.spinePct);
  if ('pages' in I) next.pages = Math.round(I.pages);
  return next;
}
