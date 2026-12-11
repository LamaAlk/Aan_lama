/* RAQIM — authored stiffness for pages and covers.
 *
 * Lama paints the stiffness in Blender as an RGB mask (a colour attribute that is data, never albedo):
 *   BLUE  (0,0,1)  stiff: no local bending        → compliance 0
 *   RED   (1,0,0)  medium                         → compliance 0.28
 *   GREEN (0,1,0)  flexible                       → compliance 1
 * Mixed colours interpolate; unpainted black counts as rigid. A cardboard cover is all blue: it turns on its
 * hinge and never bends. Stiffness is not mass; mass, thickness and damping are separate values.
 *
 * Each sheet or cover carries its own hinge frame (glTF extras from Blender custom properties):
 *   raqim_part: "page" | "cardboard_cover", page_side: "right" | "left",
 *   binding_origin, outward_axis, up_axis, spine_axis (object-local), thickness_mm, stiffness_attribute.
 * A right page (outward +X) and a left page (outward −X) use the same local physics mirrored by their frame,
 * so their artwork and UVs are never flipped.
 *
 * Bending (deformSheet) integrates the tangent angle along the sheet from the spine to the free edge, so the
 * sheet keeps its length: no vertex is pushed by its colour, nothing stretches or cracks. A strip averages the
 * mask across the sheet's height; masks that change across both directions need the 2-D solver (XPBD, later). */
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export const COMPLIANCE = { blue: 0, red: .28, green: 1 };

/** per-vertex compliance from the authored RGB mask */
export function readCompliance(geometry, attributeName = 'color') {
  const a = geometry.getAttribute(attributeName);
  if (!a || a.itemSize < 3) throw new Error(`Missing authored RGB stiffness mask «${attributeName}»`);
  const out = new Float32Array(a.count);
  for (let i = 0; i < a.count; i++) {
    const r = Math.max(0, a.getX(i)), g = Math.max(0, a.getY(i)), b = Math.max(0, a.getZ(i)), sum = r + g + b;
    out[i] = sum > 1e-6 ? (COMPLIANCE.red * r + COMPLIANCE.green * g + COMPLIANCE.blue * b) / sum : 0;
  }
  return out;
}

/** the hinge frame from the authored metadata; throws on a frame that is not orthonormal */
export function hingeFrame(meta) {
  const origin = new THREE.Vector3(...(meta.binding_origin ?? [0, 0, 0]));
  const E = new THREE.Vector3(...meta.outward_axis).normalize(), U = new THREE.Vector3(...meta.up_axis).normalize(), Z = new THREE.Vector3(...meta.spine_axis).normalize();
  if (Math.abs(E.dot(U)) > 1e-3 || Math.abs(E.dot(Z)) > 1e-3 || Math.abs(U.dot(Z)) > 1e-3) throw new Error('Non-orthogonal page basis');
  return { origin, E, U, Z };
}

/** prepare a sheet for deformation: its own geometry copy, rest pose in hinge coordinates, compliance per station */
export function prepareSheet(mesh, meta, segments = 64) {
  mesh.geometry = mesh.geometry.clone();                       // never deform a shared geometry
  const g = mesh.geometry, p = g.attributes.position, rest = Float32Array.from({ length: p.count * 3 }, (_, k) => p.getComponent(k / 3 | 0, k % 3));
  const { origin, E, U, Z } = hingeFrame(meta);
  const rigid = meta.raqim_part === 'cardboard_cover';
  const compliance = rigid ? new Float32Array(p.count) : readCompliance(g, meta.stiffness_attribute ?? 'color');
  const local = new Float32Array(p.count * 3), v = new THREE.Vector3(); let width = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromArray(rest, 3 * i).sub(origin);
    const s = v.dot(E); local[3 * i] = s; local[3 * i + 1] = v.dot(U); local[3 * i + 2] = v.dot(Z);
    if (s < -1e-4) throw new Error('Sheet extends behind its authored hinge; split the spine geometry');
    width = Math.max(width, s);
  }
  if (width <= 0) throw new Error('Invalid sheet width');
  // compliance per longitudinal station (averaged across the sheet's height), sampled at the strip's segments
  const buckets = new Map();
  for (let i = 0; i < p.count; i++) { const k = Math.round(clamp(local[3 * i] / width, 0, 1) * 1e5), a = buckets.get(k) ?? [0, 0]; a[0] += compliance[i]; a[1]++; buckets.set(k, a); }
  const st = [...buckets].map(([k, a]) => [k / 1e5, a[0] / a[1]]).sort((a, b) => a[0] - b[0]);
  const sample = t => { if (t <= st[0][0]) return st[0][1]; for (let j = 1; j < st.length; j++) if (t <= st[j][0]) { const [a, x] = st[j - 1], [b, y] = st[j]; return lerp(x, y, (t - a) / (b - a || 1)); } return st.at(-1)[1]; };
  const C = Float32Array.from({ length: segments }, (_, i) => sample((i + .5) / segments));
  return { mesh, g, rest, origin, E, U, Z, local, width, C, rigid, segments,
    theta: new Float32Array(segments + 1), X: new Float32Array(segments + 1), Y: new Float32Array(segments + 1) };
}

/** pose a sheet: hinge angle (0 = closed on its own side, π = turned over) plus a curl budget (rad at full compliance).
 *  Blue stations add no curvature, so an all-blue sheet turns as a rigid board. Length is preserved. */
export function deformSheet(s, hingeAngle, curlAngle = 0) {
  const { g, segments: n, width: w, C, theta, X, Y, local, origin, E, U, Z } = s, ds = w / n;
  const curl = s.rigid ? 0 : clamp(curlAngle, -.9, .9);
  theta[0] = hingeAngle; X[0] = Y[0] = 0;
  for (let j = 0; j < n; j++) {
    theta[j + 1] = theta[j] + curl * C[j] / n;
    const mid = (theta[j] + theta[j + 1]) / 2;
    X[j + 1] = X[j] + ds * Math.cos(mid); Y[j + 1] = Y[j] + ds * Math.sin(mid);
  }
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = clamp(local[3 * i] / w, 0, 1) * n, j = Math.min(n - 1, Math.floor(t)), f = t - j;
    const a = lerp(theta[j], theta[j + 1], f), h = local[3 * i + 1], z = local[3 * i + 2];
    const x = lerp(X[j], X[j + 1], f) - h * Math.sin(a), y = lerp(Y[j], Y[j + 1], f) + h * Math.cos(a);   // thickness follows the section's normal
    v.copy(origin).addScaledVector(E, x).addScaledVector(U, y).addScaledVector(Z, z);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
}

/** the largest local bend along the strip (rad per unit length): ≈ 0 for an all-blue cover */
export const maxCurvature = s => { let m = 0; for (let j = 0; j < s.segments; j++) m = Math.max(m, Math.abs(s.theta[j + 1] - s.theta[j]) / (s.width / s.segments)); return m; };

/* ── turning: the state is an angle in radians, driven by a spring at a fixed step; curl lags the motion ── */
export const PAGE_STEP = 1 / 120;
export const pageState = (startEndpoint = 0) => ({ angle: startEndpoint ? Math.PI : 0, omega: 0, curl: 0, curlVel: 0, target: startEndpoint ? Math.PI : 0, dragging: false, startEndpoint });
export function stepPageTurn(s, dt = PAGE_STEP) {
  const target = clamp(s.target, 0, Math.PI), k = s.dragging ? 100 : 42, c = s.dragging ? 18 : 12;
  s.omega += (k * (target - s.angle) - c * s.omega) * dt; s.angle += s.omega * dt;
  if (s.angle <= 0) { s.angle = 0; if (s.omega < 0) s.omega = 0; }
  if (s.angle >= Math.PI) { s.angle = Math.PI; if (s.omega > 0) s.omega = 0; }
  const curlTarget = clamp(-s.omega * .1, -.65, .65) * Math.sin(s.angle);
  s.curlVel += (65 * (curlTarget - s.curl) - 14 * s.curlVel) * dt; s.curl += s.curlVel * dt;
  if (Math.abs(target - s.angle) < 1e-3 && Math.abs(s.omega) < .01 && Math.abs(s.curl) < 1e-3 && Math.abs(s.curlVel) < .01) { s.angle = target; s.omega = s.curl = s.curlVel = 0; return false; }
  return true;   // still moving
}
/** release: past 70 % it completes, otherwise it falls back (measured from the side it started on) */
export function releasePage(s, threshold = .7) {
  const progress = s.angle / Math.PI;
  s.target = s.startEndpoint === 0 ? (progress >= threshold ? Math.PI : 0) : (progress <= 1 - threshold ? 0 : Math.PI);
  s.dragging = false;
}

/** what the loaded scene authors: every sheet/cover with stiffness metadata, and what is missing */
export function scanStiffness(root) {
  const report = { sheets: [], covers: [], problems: [] };
  root.traverse(o => {
    if (!o.isMesh) return;
    const meta = o.userData, part = meta?.raqim_part; if (!part) return;
    const entry = { name: o.name, part, side: meta.page_side ?? null };
    try {
      hingeFrame(meta);
      if (part === 'cardboard_cover') { entry.compliance = 'rigid (all blue)'; report.covers.push(entry); return; }
      const c = readCompliance(o.geometry, meta.stiffness_attribute ?? 'color');
      let lo = 1, hi = 0; for (const x of c) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      entry.compliance = [lo, hi]; report.sheets.push(entry);
    } catch (e) { report.problems.push({ name: o.name, problem: e.message }); }
  });
  if (!report.sheets.length && !report.covers.length) report.problems.push({ name: '—', problem: 'no authored stiffness yet: pages and covers need raqim_part + hinge axes + an RGB mask from Blender' });
  return report;
}
