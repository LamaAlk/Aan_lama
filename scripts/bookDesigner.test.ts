// esbuild-bundled node test: rest UVs, material slots, cover_round, zipper clearance (engineering addendum §3, §8 tests 2–3)
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import * as E from '../src/bookDesigner/engine';
import { SolidGrid } from '../src/bookDesigner/BookView';
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const params = (pat: E.Pattern, over: Partial<E.BookParams> = {}) => ({ ...E.applyPattern({ ...E.DEFAULT_PARAMS }, pat), ...over });
function grid(p: E.BookParams) {
  const st = E.buildState(p), G = st.G!, half = E.coverHalfHeights(st);
  const Z = Array.from({ length: E.NV }, (_, j) => half.map(h => (1 - 2 * j / (E.NV - 1)) * h));
  const g = new SolidGrid(E.NV, st.P.length, G.t, { S: st.S, Z, height: G.coverH });
  const i0 = st.P.findIndex(q => Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6), back = Math.round((i0 + st.T.lastIndexOf('back')) / 2);
  return { st, g, back, G };
}
// 1. UVs constant through the motion
for (const pat of ['leather', 'file', 'file2', 'travel'] as E.Pattern[]) {
  const { st, g, back } = grid(params(pat)); const uv0 = Float32Array.from(g.geometry.attributes.uv.array), uv1 = Float32Array.from(g.geometry.attributes.uv1.array);
  let same = true; for (const open of [0, .25, .5, .75, 1]) { g.update(E.poseCover({ ...params(pat), open, zip_open: 1 }, st).points, back); same &&= g.geometry.attributes.uv.array.every((v, i) => v === uv0[i]) && g.geometry.attributes.uv1.array.every((v, i) => v === uv1[i]); }
  ok(same, `${pat}: UVs identical at open 0/.25/.5/.75/1`);
}
// 2. artwork u follows rest length: equal steps in cm give equal steps in u (no stretch at the spine arcs)
{ const { st, g } = grid(params('leather')); const uv = g.geometry.attributes.uv, L = st.S.at(-1)!; let err = 0;
  for (let i = 0; i < st.P.length; i++) err = Math.max(err, Math.abs(uv.getX(6 * st.P.length + i) - st.S[i] / L)); ok(err < 1e-6, `artwork u = rest arc length / ${L.toFixed(2)} cm (error ${err.toExponential(1)})`); }
// 3. physical tile: grain uv1 is centimetres, so a 1 cm tile has the same size on A5 and B5
{ const a = grid(params('leather', { paper: 'A5' })), b = grid(params('leather', { paper: 'B5' }));
  const span = (x: ReturnType<typeof grid>) => x.g.geometry.attributes.uv1.getX(x.st.P.length - 1) - x.g.geometry.attributes.uv1.getX(0);
  ok(Math.abs(span(a) - a.st.S.at(-1)!) < 1e-4 && Math.abs(span(b) - b.st.S.at(-1)!) < 1e-4 && span(b) > span(a), `uv1 spans the cover in cm (A5 ${span(a).toFixed(2)}, B5 ${span(b).toFixed(2)})`); }
// 4. slots: every triangle in exactly one of outer / inner / rim; the outer face is under the back panel
{ const { st, g, back } = grid(params('leather')); g.update(E.poseCover(params('leather'), st).points, back);
  const gr = g.geometry.groups, total = g.geometry.index!.count; ok(gr.length === 3 && gr[0].start === 0 && gr[0].start + gr[0].count === gr[1].start && gr[1].start + gr[1].count === gr[2].start && gr[2].start + gr[2].count === total, 'three groups tile the index exactly once');
  const n = E.NV * st.P.length, k = 6 * st.P.length + back, pos = g.geometry.attributes.position, outerIsA = gr[0].materialIndex === 0;
  ok((outerIsA ? pos.getY(k) < pos.getY(k + n) : pos.getY(k + n) < pos.getY(k)), 'material 0 (outer, takes the image) is the face under the back panel'); }
// 5. the solid is closed and consistently oriented (rims wound like the faces): every directed edge, matched by
//    position, has exactly one opposite partner. Checked half-open and for both reading directions.
for (const dir of ['rtl', 'ltr'] as const) { const p = params('leather', { direction: dir, open: .5 }); const { st, g, back } = grid(p); g.update(E.poseCover(p, st).points, back);
  const idx = g.geometry.index!, pos = g.geometry.attributes.position, key = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(4)).join(',');
  const edges = new Map<string, number>(); for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) { const a = key(idx.getX(t + e)), b = key(idx.getX(t + (e + 1) % 3)); if (a === b) continue; const k = a + '|' + b; edges.set(k, (edges.get(k) ?? 0) + 1); }
  let bad = 0; for (const [k, n] of edges) { const [a, b] = k.split('|'); if (n !== 1 || edges.get(b + '|' + a) !== 1) bad++; }
  ok(bad === 0, `${dir}: closed, consistently wound solid (${edges.size} edges, ${bad} unmatched)`); }
// 6. cover_round: 0/25/50/100 pulls the exposed corners in monotonically, spine corners untouched
{ let prev = -1, mono = true, spine = true; const insets: string[] = [];
  for (const cr of [0, 25, 50, 100]) { const p = params('leather', { cover_round: cr }), st = E.buildState(p), half = E.coverHalfHeights(st), H = st.G!.coverH / 2;
    const corner = H - half[0], back = H - half.at(-1)!; insets.push(corner.toFixed(2)); if (corner < prev - 1e-9 || Math.abs(corner - back) > 1e-6) mono = false; prev = corner;
    const i0 = st.P.findIndex(q => Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6); if (Math.abs(half[i0] - H) > 1e-9 || Math.abs(half[st.NF] - H) > 1e-9) spine = false; }
  ok(mono && insets[0] === '0.00' && +insets[3] > 0, `corner inset at the free edges grows 0/25/50/100 → ${insets.join(' / ')} cm, front = back`); ok(spine, 'the spine keeps full height (binding not rounded)'); }
// 7. rounding a corner does not move the rest shape or the paper block
{ const a = E.buildState(params('leather', { cover_round: 0 })), b = E.buildState(params('leather', { cover_round: 60 }));
  ok(Math.abs(a.S.at(-1)! - b.S.at(-1)!) < 1e-9 && a.x0 === b.x0 && a.W === b.W && a.c === b.c, `rest length and paper block unchanged (${b.P.length - a.P.length} extra columns near the corners)`); }
// 8. zipper stays on the cover with rounded corners
{ const p = params('file2', { cover_round: 60, zip_open: 0 }), st = E.buildState(p), z = E.poseZip(p, st, E.poseCover(p, st).rows), G = st.G!, r = st.cornerR;
  let worst = -Infinity; for (const [x, , zc] of z.teethLower) { const X = Math.abs(x), Z = Math.abs(zc), dx = X - (G.panelW - r), dz = Z - (G.coverH / 2 - r); if (dx > 0 && dz > 0) worst = Math.max(worst, Math.hypot(dx, dz) - r); else worst = Math.max(worst, Z - G.coverH / 2, X - G.panelW); }
  ok(worst < -.05, `zipper keeps ≥ ${(-worst).toFixed(2)} cm inside the rounded cover`); }
// 9. the front panel's motion (flexAt) is unchanged by the extra columns: the free edge reaches the same place
{ const f = (cr: number) => { const p = params('leather', { cover_round: cr, open: .4 }), st = E.buildState(p), c = E.poseCover(p, st); return c.rows[6][0]; };
  const a = f(0), b = f(60); ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < .05, `free edge while opening moves ${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(3)} cm with rounding (motion preserved)`); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
