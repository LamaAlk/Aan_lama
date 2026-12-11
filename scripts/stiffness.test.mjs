// node scripts/stiffness.test.mjs — the authored-stiffness rules from the 3D engineering review (§8, §11)
import * as THREE from 'three';
import { readCompliance, prepareSheet, deformSheet, maxCurvature, pageState, stepPageTurn, releasePage } from '../public/sahifa/stiffness.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// a sheet 10 × 0.012 × 14 (x outward, y thickness, z along the spine), 40 × 1 × 6 segments
function sheet(colorAt, side = 'right') {
  const g = new THREE.BoxGeometry(10, .012, 14, 40, 1, 6); g.translate(5, 0, 0);
  if (side === 'left') { g.scale(-1, 1, 1); }
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.set(colorAt(Math.abs(p.getX(i)) / 10, p.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const meta = { raqim_part: 'page', page_side: side, binding_origin: [0, 0, 0], outward_axis: [side === 'right' ? 1 : -1, 0, 0], up_axis: [0, 1, 0], spine_axis: [0, 0, 1], thickness_mm: .12 };
  return { mesh: new THREE.Mesh(g), meta };
}
const arc = s => { let L = 0; for (let j = 0; j < s.segments; j++) L += Math.hypot(s.X[j + 1] - s.X[j], s.Y[j + 1] - s.Y[j]); return L; };
const BLUE = () => [0, 0, 1], RED = () => [1, 0, 0], GREEN = () => [0, 1, 0];

// decoding
const g = new THREE.BufferGeometry(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0,0,1, 1,0,0, 0,1,0, 0,0,0, .5,.5,0]), 3));
const c = readCompliance(g); ok(c[0] === 0 && Math.abs(c[1] - .28) < 1e-6 && c[2] === 1 && c[3] === 0 && Math.abs(c[4] - .64) < 1e-6, `decode blue/red/green/black/mix → ${[...c].map(x => x.toFixed(2))}`);

// all-blue: rigid rotation, zero local curvature through a full turn
{ const { mesh, meta } = sheet(BLUE), s = prepareSheet(mesh, meta); let m = 0; for (let a = 0; a <= Math.PI; a += .1) { deformSheet(s, a, .9); m = Math.max(m, maxCurvature(s)); } ok(m < 1e-9, `all-blue sheet stays straight (max curvature ${m.toExponential(1)})`); }
// cardboard cover: rigid even if its mask says green
{ const { mesh, meta } = sheet(GREEN); meta.raqim_part = 'cardboard_cover'; const s = prepareSheet(mesh, meta); deformSheet(s, 1, .9); ok(maxCurvature(s) < 1e-9, 'cardboard cover turns without bending'); }
// red bends less than green, same interaction
{ const r = prepareSheet(...Object.values(sheet(RED))), gr = prepareSheet(...Object.values(sheet(GREEN))); deformSheet(r, 1, .6); deformSheet(gr, 1, .6);
  ok(maxCurvature(r) < maxCurvature(gr) && maxCurvature(r) > 0, `red bends less than green (${maxCurvature(r).toFixed(4)} < ${maxCurvature(gr).toFixed(4)})`); }
// length preserved
{ const s = prepareSheet(...Object.values(sheet(GREEN))); deformSheet(s, 1.2, .9); ok(Math.abs(arc(s) - 10) < 1e-3, `sheet keeps its length (${arc(s).toFixed(4)} of 10)`); }
// a blue zone stays straight inside a flexible sheet: blue near the spine, green outside
{ const s = prepareSheet(...Object.values(sheet(t => t < .5 ? [0, 0, 1] : [0, 1, 0]))); deformSheet(s, .8, .9);
  let blueBend = 0; for (let j = 0; j < s.segments * .45; j++) blueBend = Math.max(blueBend, Math.abs(s.theta[j + 1] - s.theta[j])); ok(blueBend < 1e-9, 'a blue band stays locally straight while the green part curls'); }
// mirrored frames: right and left pages lift the same way, on opposite sides, no flipped UVs
{ const R = prepareSheet(...Object.values(sheet(GREEN, 'right'))), L = prepareSheet(...Object.values(sheet(GREEN, 'left')));
  deformSheet(R, .9, .4); deformSheet(L, .9, .4);
  const pr = R.g.attributes.position, pl = L.g.attributes.position; let mirror = 0, lift = 0;
  for (let i = 0; i < pr.count; i++) { mirror = Math.max(mirror, Math.abs(pr.getX(i) + pl.getX(i)), Math.abs(pr.getY(i) - pl.getY(i)), Math.abs(pr.getZ(i) - pl.getZ(i))); lift = Math.max(lift, pr.getY(i)); }
  const uvSame = R.g.attributes.uv.array.every((v, i) => v === sheet(GREEN).mesh.geometry.attributes.uv.array[i]);
  ok(mirror < 1e-6 && lift > 1, `left page is the exact mirror of the right one (error ${mirror.toExponential(1)}), both lift up`); ok(uvSame, 'UVs untouched by deformation'); }
// turned over at π lands on the other side with the same length
{ const s = prepareSheet(...Object.values(sheet(BLUE))); deformSheet(s, Math.PI, 0); const p = s.g.attributes.position; let minX = 0; for (let i = 0; i < p.count; i++) minX = Math.min(minX, p.getX(i)); ok(Math.abs(minX + 10) < .02, `at π the sheet lies on the opposite side (x → ${minX.toFixed(3)})`); }
// release: 70 % completes, 60 % falls back; then settles
{ const st = pageState(0); st.dragging = true; st.target = .72 * Math.PI; for (let i = 0; i < 400; i++) stepPageTurn(st); releasePage(st); let n = 0; while (stepPageTurn(st) && n < 4000) n++; ok(st.angle === Math.PI, `released at 72 % → completes (settled in ${n} steps)`); }
{ const st = pageState(0); st.dragging = true; st.target = .6 * Math.PI; for (let i = 0; i < 400; i++) stepPageTurn(st); releasePage(st); while (stepPageTurn(st)); ok(st.angle === 0, 'released at 60 % → falls back'); }
{ const st = pageState(1); st.dragging = true; st.target = .2 * Math.PI; for (let i = 0; i < 400; i++) stepPageTurn(st); releasePage(st); while (stepPageTurn(st)); ok(st.angle === 0, 'turning back from the other side: past 70 % completes'); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
