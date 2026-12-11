/* RAQIM — case-bound book geometry («بنية الكتاب»), shared by the Sahifa desk books and the generator.
 *
 * The rules come from measuring a reference hardcover in Blender (docs/book-quality/reference-study.md), not from
 * a triangle quota. What makes a real case-bound book read as one:
 *  - boards are a few millimetres thick with softly rounded edges (no flat-shaded bevel facets);
 *  - a hinge groove (joint) runs beside the spine on the outer face of each board;
 *  - the spine is an arch, not a slab, and the text block is rounded-and-backed: its spine side bulges outward and
 *    its fore-edge is concave by a similar amount;
 *  - the boards overhang the text block (the "squares") at the head, tail and fore-edge.
 * Density goes where the light shows shape: edge rounds, the groove, the spine arch, the fore-edge curve. Flat
 * board faces get only what the planar UV and the deformations need.
 *
 * Every part keeps the local frame and bounding box of the part it replaces (x across the width with the spine at
 * −x, y through the thickness, z head ↔ tail), so the opening animation, hinge pivots, page shader (local y) and
 * page-face/edge split keep working. UVs keep the texel placement the old part had on its main face (a fitted
 * affine map), and uv1 holds physical centimetres.
 */
import * as THREE from 'three';

/** measured reference ratios (hardcover, rounded-and-backed). Thickness T is the whole closed book. */
export const HARDCOVER_RULES = {
  edgeRadiusOfBoard: .45,      // board edge round radius / board thickness (reference: smooth-shaded 2.8 mm board)
  edgeSegmentsPerHalf: 2,      // segments per 45° of an edge round (4 across a full quarter round)
  grooveWidthOfT: .18,         // hinge groove width / T   (reference 6.6 mm on a 36 mm book)
  grooveDepthOfT: .024,        // hinge groove depth / T   (reference .87 mm)
  grooveCentreOfT: .21,        // groove centre from the board's spine edge / T (reference 7.5 mm)
  spineBulgeOfT: .15,          // spine arch / T           (reference 5.6 mm)
  foreEdgeConcaveOfBlock: .11, // fore-edge concavity / text block thickness (reference 3.4 mm on 29.6 mm)
  blockEdgeRadiusCM: .05,      // text block corner round
  layerPitchCM: .06,           // visible paper layer (a gathering of a few leaves) — 0.6 mm
  layerGapCM: .006,            // hair gap between layers, reads as the dark line between gatherings
  layerJitterCM: .03,          // irregular set-back of each layer at the fore-edge (head/tail: 60 % of it)
  minTrianglesPerBook: 1000,   // the owner's floor for the book body (boards + spine + block), not a quota
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** positions along one axis: a few in the flat core, tan-spaced in each edge round so the arc steps are even */
function axisSamples(half, r, coreSeg, S, extra = []) {
  const core = Math.max(0, half - r), out = new Set();
  for (let i = 0; i <= coreSeg; i++) out.add(+(-core + 2 * core * i / coreSeg).toFixed(7));
  for (let k = 1; k <= S; k++) { const x = core + r * Math.tan(k / S * Math.PI / 4); out.add(+x.toFixed(7)); out.add(+(-x).toFixed(7)); }
  for (const e of extra) if (Math.abs(e) < half) out.add(+e.toFixed(7));
  // merge samples closer than a micron-scale tolerance (float noise at the ends would leave zero-width strips)
  const tol = Math.max(1e-9, half * 1e-5), sorted = [...out].map(v => clamp(v, -half, half)).sort((a, b) => a - b), res = [];
  for (const v of sorted) if (!res.length || v - res[res.length - 1] > tol) res.push(v);
  res[0] = -half; res[res.length - 1] = half;
  return res;
}

/**
 * A closed slab of half extents (hx, hy, hz) whose every edge is rounded with radius r, as one welded, indexed
 * surface (smooth normals all round). `xs/ys/zs` add sample positions; `deform(p)` moves each vertex afterwards.
 */
export function roundedSlab({ hx, hy, hz, r, S = 2, seg = [4, 2, 4], xs = [], ys = [], zs = [], deform = null, wrap = null }) {
  r = Math.min(r, hx, hy, hz);
  const X = axisSamples(hx, r, seg[0], S, xs), Y = axisSamples(hy, r, seg[1], S, ys), Z = axisSamples(hz, r, seg[2], S, zs);
  const H = [hx, hy, hz], pos = [], index = [], key = new Map(), unwrap = [];
  // wrap = [mainAxis, sign, sAxis, tAxis]: planar coordinates on the main face that continue around the edge rounds
  // by arc length, so a texture runs over an edge the way leather is turned over a board, without streaks
  const unwrapOf = (q, d) => {
    if (!wrap) return [0, 0]; const [m, sg, ...ax] = wrap, rest = (H[m] - r) * sg;
    return ax.map(a => { if (Math.abs(d[a]) < 1e-12) return q[a];
      const arc = r * Math.atan2(Math.abs(d[a]), d[m] * sg), down = Math.abs(q[m] - rest);
      return q[a] + Math.sign(d[a]) * (arc + down); });
  };
  const vert = (x, y, z) => {
    const k = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`; let i = key.get(k); if (i !== undefined) return i;
    const p = [x, y, z], q = p.map((v, a) => clamp(v, -(H[a] - r), H[a] - r)), d = p.map((v, a) => v - q[a]);
    const L = Math.hypot(...d); const o = L > 1e-12 ? q.map((v, a) => v + r * d[a] / L) : p;
    i = pos.length / 3; pos.push(...o); unwrap.push(...unwrapOf(q, d)); key.set(k, i); return i;
  };
  // six faces: [axis fixed, sign, u axis samples, v axis samples]
  const faces = [[0, 1, Y, Z], [0, -1, Y, Z], [1, 1, X, Z], [1, -1, X, Z], [2, 1, X, Y], [2, -1, X, Y]];
  for (const [a, s, U, V] of faces) {
    const [au, av] = [0, 1, 2].filter(k => k !== a);
    const g = [];
    for (let i = 0; i < U.length; i++) { g.push([]); for (let j = 0; j < V.length; j++) {
      const p = [0, 0, 0]; p[a] = s * H[a]; p[au] = U[i]; p[av] = V[j]; g[i].push(vert(p[0], p[1], p[2])); } }
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const A = g[i][j], B = g[i + 1][j], C = g[i + 1][j + 1], D = g[i][j + 1];
      // outward winding: u × v is +x for (y,z), −y for (x,z), +z for (x,y); flip where that points inward
      const flip = (s > 0) === (a === 1);
      if (!flip) index.push(A, B, C, A, C, D); else index.push(A, C, B, A, D, C);
    }
  }
  const P = new Float32Array(pos);
  if (deform) { const v = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]); deform(v); P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z; } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(index); g.computeVertexNormals();
  if (wrap) g.userData.unwrap = { data: new Float32Array(unwrap), sAxis: wrap[2], tAxis: wrap[3] };
  return g;
}

/** fit uv = A·(s,t) + c on the old part's main face, so the new surface keeps the texture's placement and scale */
function fitPlanarUV(old, axisN, sign, sAxis, tAxis) {
  const p = old.attributes.position, n = old.attributes.normal, uv = old.attributes.uv; if (!uv || !n) return null;
  const rows = [];
  for (let i = 0; i < p.count; i++) if (n.getComponent(i, axisN) * sign > .95) rows.push([p.getComponent(i, sAxis), p.getComponent(i, tAxis), uv.getX(i), uv.getY(i)]);
  if (rows.length < 3) return null;
  // least squares for u and v: [s t 1]·[a b c]
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bu = [0, 0, 0], bv = [0, 0, 0];
  for (const [s, t, u, v] of rows) { const x = [s, t, 1]; for (let i = 0; i < 3; i++) { bu[i] += x[i] * u; bv[i] += x[i] * v; for (let j = 0; j < 3; j++) M[i][j] += x[i] * x[j]; } }
  const solve = b => { const m = new THREE.Matrix3().set(...M[0], ...M[1], ...M[2]); if (Math.abs(m.determinant()) < 1e-18) return null;
    return new THREE.Vector3(...b).applyMatrix3(m.invert()); };
  const cu = solve(bu), cv = solve(bv); return cu && cv ? { cu, cv, sAxis, tAxis } : null;
}
function applyUV(g, fit, fallback, offset = [0, 0, 0]) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), uv1 = new Float32Array(p.count * 2), w = g.userData.unwrap;
  for (let i = 0; i < p.count; i++) {
    const s = w ? w.data[i * 2] + offset[w.sAxis] : p.getComponent(i, fit?.sAxis ?? fallback[0]);
    const t = w ? w.data[i * 2 + 1] + offset[w.tAxis] : p.getComponent(i, fit?.tAxis ?? fallback[1]);
    uv[i * 2] = fit ? fit.cu.x * s + fit.cu.y * t + fit.cu.z : s; uv[i * 2 + 1] = fit ? fit.cv.x * s + fit.cv.y * t + fit.cv.z : t;
    uv1[i * 2] = s / fallback[2]; uv1[i * 2 + 1] = t / fallback[2];   // centimetres
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

/** one indexed geometry from several (positions + normals only; UVs are applied afterwards) */
function mergeIndexed(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) { P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3);
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[oi + i] = ix[i] + ov; ov += g.attributes.position.count; oi += ix.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}

/** half extents of a geometry's bounding box and its centre */
function extents(g) { g.computeBoundingBox(); const b = g.boundingBox; return { c: b.getCenter(new THREE.Vector3()), h: b.getSize(new THREE.Vector3()).multiplyScalar(.5) }; }

/**
 * Rebuild one desk book (the SB*_Book hierarchy) in place. `parts` = { front, back, spine, pages } meshes. Returns a
 * report (triangles per zone, before/after). Each new geometry fills the old part's box; `unitsPerCm` is the scene
 * scale (.05 in Sahifa: 5 units per metre).
 */
export function rebuildCaseBound(parts, { unitsPerCm = .05, rules = HARDCOVER_RULES, skipPages = false } = {}) {
  const { front, back, spine, pages } = parts; if (!front || !back || !spine || !pages) return null;
  const R = rules, CM = unitsPerCm, report = { before: {}, after: {} };
  const tri = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const T = extents(spine.geometry).h.y * 2;                // closed book thickness = spine height
  const bt = extents(front.geometry).h.y * 2;               // board thickness
  const block = extents(pages.geometry).h.y * 2;
  const S = R.edgeSegmentsPerHalf;

  const board = (mesh, outerSign) => {
    const old = mesh.geometry, { c, h } = extents(old), r = R.edgeRadiusOfBoard * bt;
    const gw = R.grooveWidthOfT * T, gd = R.grooveDepthOfT * T, gc = -h.x + R.grooveCentreOfT * T;
    const xs = []; for (let k = -3; k <= 3; k++) xs.push(gc + gw / 2 * k / 3);
    const g = roundedSlab({ hx: h.x, hy: h.y, hz: h.z, r, S, seg: [8, 1, 8], xs, wrap: [1, outerSign, 0, 2], deform: v => {
      // the hinge groove: a smooth trough on the outer face only, fading to nothing through the round
      const along = Math.abs(v.x - gc) / (gw / 2); if (along >= 1) return;
      const outer = clamp((v.y * outerSign - (h.y - r)) / r, 0, 1);
      v.y -= outerSign * gd * outer * (.5 + .5 * Math.cos(Math.PI * along));
    } });
    g.translate(c.x, c.y, c.z);
    applyUV(g, fitPlanarUV(old, 1, outerSign, 0, 2), [0, 2, CM], c.toArray());
    return g;
  };
  const spineGeo = () => {
    const old = spine.geometry, { c, h } = extents(old), bulge = R.spineBulgeOfT * T;
    const g = roundedSlab({ hx: h.x, hy: h.y, hz: h.z, r: R.edgeRadiusOfBoard * Math.min(bt, h.x * 2), S, seg: [1, 12, 8], wrap: [0, -1, 2, 1], deform: v => {
      const k = clamp(v.y / h.y, -1, 1); v.x -= bulge * (1 - k * k);   // the arch, shared by inner and outer faces
    } });
    g.translate(c.x, c.y, c.z);
    applyUV(g, fitPlanarUV(old, 0, -1, 2, 1), [2, 1, CM], c.toArray());
    return g;
  };
  const blockGeo = () => {
    // the text block as real stacked layers of paper (gatherings of a few leaves each), not one solid: every layer
    // is a thin welded sheet with its own thickness, a hair gap to the next and a small irregular set-back at the
    // head, tail and fore-edge. Rounding and backing shifts each layer toward the spine by its own amount, so the
    // concave fore-edge and convex spine side are made of stepped layers, as in a real book.
    const old = pages.geometry, { c, h } = extents(old);
    const shift = Math.min(R.spineBulgeOfT * T * .9, R.foreEdgeConcaveOfBlock * block * 1.6);
    const n = clamp(Math.round(block / CM / R.layerPitchCM), 8, 64), pitch = 2 * h.y / n, gap = Math.min(pitch * .18, R.layerGapCM * CM);
    let seed = 1 + Math.round(h.x * 1e4) % 97; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const parts = [];
    for (let k = 0; k < n; k++) {
      // gaps only between layers: the outermost faces stay flush with the boards
      const y0 = -h.y + pitch * k + (k > 0 ? gap / 2 : 0), y1 = -h.y + pitch * (k + 1) - (k < n - 1 ? gap / 2 : 0);
      const yc = (y0 + y1) / 2, kk = clamp(yc / h.y, -1, 1), dx = -shift * (1 - kk * kk);
      const fore = rnd() * R.layerJitterCM * CM, head = rnd() * R.layerJitterCM * CM * .6, tail = rnd() * R.layerJitterCM * CM * .6;
      const hy = (y1 - y0) / 2, hx = h.x - fore / 2, hz = h.z - (head + tail) / 2;
      const g = roundedSlab({ hx, hy, hz, r: Math.min(hy * .9, R.blockEdgeRadiusCM * CM), S: 1, seg: [2, 1, 2] });
      g.translate(c.x + dx - fore / 2, c.y + yc, c.z + (tail - head) / 2);
      parts.push(g);
    }
    const g = mergeIndexed(parts);
    applyUV(g, fitPlanarUV(old, 1, 1, 0, 2), [0, 2, CM]);
    g.userData.raqimLayers = n;
    return g;
  };
  const swaps = [[front, () => board(front, 1), 'front'], [back, () => board(back, -1), 'back'], [spine, spineGeo, 'spine'], [pages, blockGeo, 'pages']];
  for (const [mesh, make, zone] of swaps) {
    if (skipPages && zone === 'pages') continue;   // left to the physical leaves (one shell per sheet)
    report.before[zone] = tri(mesh.geometry);
    const g = make(); g.userData.raqimZone = zone; g.userData.raqimGenerator = 'case-bound/1';
    mesh.geometry = g; mesh.userData.raqimZone = zone;
    report.after[zone] = tri(g);
  }
  report.totalBefore = Object.values(report.before).reduce((a, b) => a + b, 0);
  report.totalAfter = Object.values(report.after).reduce((a, b) => a + b, 0);
  report.thicknessCM = +(T / CM).toFixed(2);
  return report;
}

/** count triangles and basic validity of one book's body (decorations and transient charms excluded) */
export function auditBook(root) {
  const rows = [];
  root.traverse(o => {
    if (!o.isMesh || o.userData.raqimTransient) return;
    const g = o.geometry, p = g.getAttribute('position'); if (!p) return;
    let bad = 0; for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) bad++;
    rows.push({ name: o.name, zone: o.userData.raqimZone ?? null, triangles: Math.floor((g.index?.count ?? p.count) / 3), vertices: p.count,
      uv: !!g.getAttribute('uv'), uv1: !!g.getAttribute('uv1'), normal: !!g.getAttribute('normal'), groups: g.groups.length, nonFinite: bad });
  });
  return rows;
}
