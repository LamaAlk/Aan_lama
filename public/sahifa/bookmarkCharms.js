/* RAQIM — book charms and bookmark straps («فاصل الكتاب والزينة»).
 *
 * A charm hangs from one book by a leather strap: anchor → strap → ring → body. Its position on the book
 * (top edge by the spine, top edge by the fore-edge, or the spine) is measured from the book's own geometry.
 *
 * Motion has two regimes, decided each step by the real space below the anchor:
 *  - lying: the anchor is less than a strap length above whatever is under it (the desk or another book, found by
 *    a ray). The strap drops to that surface and the charm lies on it as a mass with friction, tied by an
 *    inextensible strap: when the book is dragged the charm stays behind until the strap pulls it, slides, and the
 *    strap's own stiffness straightens it back out of the edge. A small tip of the body follows the pull.
 *  - hanging: the anchor is a strap length or more above the surface. Two-axis damped pendulum, g / L restoring.
 * Both regimes are driven by the anchor's actual acceleration (the book being dragged, opened, nudged), integrated
 * at a fixed 1/120 s step, and both sleep when still, so the scene stops drawing and the photo mode can start.
 *
 * Material families move differently through their spring, damping and gain (leather: soft and damped; gold:
 * heavier, cleaner, longer settle; resin: in between). In the photo (path-traced) mode the charm is real geometry
 * with plain physical materials, so it renders there in its last resolved pose; nothing is hidden. */
import * as THREE from 'three';

const CM = .05, STEP = 1 / 120, G = 9.81, UNITS_PER_M = 5;

export const CHARM_PRESETS = [
  { id: 'leather-tag-blush', name: 'وسم جلدي', shape: 'tag_rect', material: 'leather', color: '#c78d7f', metalColor: '#c9a45f', scale: 1, strapLengthCm: 9, strapWidthCm: 2.4, thicknessMm: 2.2 },
  { id: 'heart-tag-burgundy', name: 'قلب جلدي', shape: 'tag_heart', material: 'leather', color: '#7a2d2d', metalColor: '#c9a45f', scale: 1, strapLengthCm: 8, strapWidthCm: 2.4, thicknessMm: 2.5 },
  { id: 'heart-tag-blush', name: 'قلب جلدي وردي', shape: 'tag_heart', material: 'leather', color: '#d49a92', metalColor: '#c9a45f', scale: .92, strapLengthCm: 8, strapWidthCm: 2.2, thicknessMm: 2.2 },
  { id: 'resin-disc-rose', name: 'دائرة ريزن', shape: 'disc_round', material: 'resin', color: '#e5cbd3', scale: .9, strapLengthCm: 8.6, strapWidthCm: 2, thicknessMm: 3.2 },
  { id: 'bookmark-blade-sand', name: 'فاصل جلدي', shape: 'bookmark_blade', material: 'leather', color: '#b57b67', scale: 1, strapLengthCm: 11, strapWidthCm: 2.6, thicknessMm: 2 },
];
export const MATERIAL_LABEL = { leather: 'جلد', metal_gold: 'ذهب', resin: 'ريزن' };
export const SIDE_LABEL = { top: 'أعلى قرب الكعب', topFore: 'أعلى قرب الطرف', spine: 'على الكعب' };

/** per material: the yaw spring (k, c) when lying, damping when hanging, the gain from the book's motion, sleep */
//   k: the strap's straightening spring (1/s²), friction: sliding friction on the surface (1/s),
//   hangDamp: air + strap damping when hanging (1/s), tip: the body's lift spring, gain: how strongly the book's
//   motion reaches the charm. Leather: soft strap, high friction, quick to settle. Gold: heavier, slides further,
//   rings longer. Resin: in between.
export const CHARM_PHYSICS = {
  leather:    { k: 16, friction: 7.5, hangDamp: 3.0, tipK: 60, tipC: 14, gain: .9,  sleepVel: .004, sleepDist: .0006 },
  metal_gold: { k: 12, friction: 3.2, hangDamp: 1.4, tipK: 90, tipC: 6, gain: 1.08, sleepVel: .003, sleepDist: .0004 },
  resin:      { k: 14, friction: 4.6, hangDamp: 2.0, tipK: 75, tipC: 9, gain: .98, sleepVel: .0035, sleepDist: .0005 },
};

export function defaultConfig(presetId = 'heart-tag-burgundy') {
  const p = CHARM_PRESETS.find(x => x.id === presetId) || CHARM_PRESETS[1];
  return { enabled: true, preset: p.id, shape: p.shape, material: p.material, color: p.color, metalColor: p.metalColor || '#c9a45f', scale: p.scale,
    strapLengthCm: p.strapLengthCm, strapWidthCm: p.strapWidthCm, thicknessMm: p.thicknessMm, side: 'top', anchorU: .16, motionScale: 1 };
}
/** validated copy of a saved config (unknown keys dropped, numbers clamped) */
export function sanitizeConfig(raw) {
  const d = defaultConfig(raw?.preset), n = (v, a, b, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
  const hex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : null);
  return { enabled: raw?.enabled !== false, preset: d.preset,
    shape: ['tag_rect', 'tag_heart', 'disc_round', 'bookmark_blade'].includes(raw?.shape) ? raw.shape : d.shape,
    material: raw?.material in CHARM_PHYSICS ? raw.material : d.material, color: hex(raw?.color) || d.color, metalColor: hex(raw?.metalColor) || d.metalColor,
    scale: n(raw?.scale, .5, 1.8, d.scale), strapLengthCm: n(raw?.strapLengthCm, 3, 20, d.strapLengthCm), strapWidthCm: n(raw?.strapWidthCm, 1.2, 4, d.strapWidthCm),
    thicknessMm: n(raw?.thicknessMm, .8, 5, d.thicknessMm), side: raw?.side in SIDE_LABEL ? raw.side : 'top', anchorU: n(raw?.anchorU, .05, .95, .16), motionScale: n(raw?.motionScale, 0, 2, 1) };
}

/* ── materials ─────────────────────────────────────────────────────────── */
const grain = (() => {   // a fine, tileable leather grain (normal map), shared by every leather charm
  if (typeof document === 'undefined') return null;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), h = new Float32Array(N * N); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 1100; k++) { const x = rnd() * N, y = rnd() * N, r = 1.5 + rnd() * 3; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = Math.hypot(dx, dy) / r; if (d > 1) continue; const i = ((Math.round(y + dy) + N) % N) * N + ((Math.round(x + dx) + N) % N); h[i] = Math.max(h[i], Math.sqrt(1 - d * d)); } }
  const img = g.createImageData(N, N), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const nx = (at(x - 1, y) - at(x + 1, y)), ny = (at(x, y + 1) - at(x, y - 1)), l = Math.hypot(nx, ny, 1), o = (y * N + x) * 4; img.data[o] = (nx / l * .5 + .5) * 255; img.data[o + 1] = (ny / l * .5 + .5) * 255; img.data[o + 2] = (1 / l * .5 + .5) * 255; img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t;
})();
export function charmMaterial(kind, color) {
  if (kind === 'metal_gold') return new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: .24, envMapIntensity: 1 });
  if (kind === 'resin') return new THREE.MeshPhysicalMaterial({ color, roughness: .22, metalness: 0, ior: 1.48, transmission: .12, thickness: .25 * CM * 10, specularIntensity: .6, clearcoat: .12, clearcoatRoughness: .18 });
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: .78, metalness: 0, ior: 1.48, specularIntensity: .42, clearcoat: .04, clearcoatRoughness: .7, sheen: .06, sheenRoughness: .92 });
  if (grain) { m.normalMap = grain; m.normalScale = new THREE.Vector2(.35, .35); }
  return m;
}
const hardware = color => new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: .28 });

/* ── shapes (centimetres, y up, the hole / ring at the top, the body below y = 0) ── */
function outline(shape) {
  const s = new THREE.Shape();
  if (shape === 'tag_heart') {
    s.moveTo(0, -4.1);
    s.bezierCurveTo(-1.2, -3.1, -2.3, -2.2, -2.3, -1.0); s.bezierCurveTo(-2.3, .1, -1.2, .5, -.55, .25);
    s.bezierCurveTo(-.25, .12, -.08, -.05, 0, -.25); s.bezierCurveTo(.08, -.05, .25, .12, .55, .25);
    s.bezierCurveTo(1.2, .5, 2.3, .1, 2.3, -1.0); s.bezierCurveTo(2.3, -2.2, 1.2, -3.1, 0, -4.1);
    return s;
  }
  if (shape === 'disc_round') { s.absarc(0, -1.6, 1.6, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, -.45, .22, 0, Math.PI * 2, true); s.holes.push(h); return s; }
  if (shape === 'bookmark_blade') {   // a long blade with a swallow-tail notch
    const w = 1.1, L = 9.5, r = .4;
    s.moveTo(-w + r, 0); s.lineTo(w - r, 0); s.quadraticCurveTo(w, 0, w, -r); s.lineTo(w, -L); s.lineTo(0, -L + 1.2); s.lineTo(-w, -L); s.lineTo(-w, -r); s.quadraticCurveTo(-w, 0, -w + r, 0);
    const h = new THREE.Path(); h.absellipse(0, -.55, .22, .22, 0, Math.PI * 2, true); s.holes.push(h); return s;
  }
  const w = 1.6, H = 4.4, r = .55;   // rounded rectangle tag
  s.moveTo(-w + r, 0); s.lineTo(w - r, 0); s.quadraticCurveTo(w, 0, w, -r); s.lineTo(w, -H + r); s.quadraticCurveTo(w, -H, w - r, -H); s.lineTo(-w + r, -H); s.quadraticCurveTo(-w, -H, -w, -H + r); s.lineTo(-w, -r); s.quadraticCurveTo(-w, 0, -w + r, 0);
  const h = new THREE.Path(); h.absarc(0, -.6, .22, 0, Math.PI * 2, true); s.holes.push(h); return s;
}
function bodyGeometry(cfg) {
  const t = cfg.thicknessMm / 10, kind = cfg.material;
  // gold and resin charms are puffed (a wide, many-step bevel): a domed face catches curved highlights; leather stays flat-cut
  const bevel = kind === 'resin' ? { bevelThickness: t * .48, bevelSize: Math.min(.32, t * .9), bevelSegments: 7 } : kind === 'metal_gold' ? { bevelThickness: t * .48, bevelSize: Math.min(.3, t * 1.1), bevelSegments: 8 } : { bevelThickness: t * .3, bevelSize: t * .3, bevelSegments: 3 };
  const g = new THREE.ExtrudeGeometry(outline(cfg.shape), { depth: Math.max(.02, t - 2 * bevel.bevelThickness), curveSegments: 18, bevelEnabled: true, ...bevel });
  g.translate(0, 0, -t / 2); g.scale(CM, CM, CM); g.computeVertexNormals();
  // UVs in centimetres for the grain
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CM / 3, p.getY(i) / CM / 3);
  return g;
}
/** a row of stitches just inside a leather tag's outline */
function stitches(cfg, mat) {
  if (cfg.material !== 'leather') return null;
  const pts = outline(cfg.shape).getSpacedPoints(70), c = new THREE.Vector2(), group = new THREE.Group();
  for (const q of pts) c.add(q); c.divideScalar(pts.length);
  const geo = new THREE.CapsuleGeometry(.025 * CM, .16 * CM, 2, 4), t = cfg.thicknessMm / 10;
  const inst = new THREE.InstancedMesh(geo, mat, Math.floor(pts.length / 2)); const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
  for (let i = 0; i < inst.count; i++) {
    const a = pts[i * 2], b = pts[(i * 2 + 1) % pts.length], mid = a.clone().add(b).multiplyScalar(.5), inward = c.clone().sub(mid).normalize().multiplyScalar(.28);
    const p = mid.add(inward); q4.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2);
    m4.compose(new THREE.Vector3(p.x * CM, p.y * CM, (t / 2 + .005) * CM), q4, new THREE.Vector3(1, 1, 1)); inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true; group.add(inst);
  const back = inst.clone(); back.scale.z = -1; group.add(back);
  return group;
}

/* ── the instance ─────────────────────────────────────────────────────── */
/** the book's top edge / spine anchor, from its geometry in its own frame (never from screen positions) */
export function bookAnchor(root, cfg, exclude) {
  const inv = root.matrixWorld.clone().invert(), box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || exclude?.has(o) || o.userData.raqimTransient) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const m = inv.clone().multiply(o.matrixWorld), bb = g.boundingBox;
    for (let i = 0; i < 8; i++) box.expandByPoint(v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m));
  });
  const u = cfg.anchorU, x0 = box.min.x, x1 = box.max.x, z0 = box.min.z, z1 = box.max.z, yTop = box.max.y, yMid = (box.min.y + box.max.y) / 2;
  // a book has two edges across its spine (head and tail); both are offered and the one with a surface under it wins
  const ends = (z, s) => cfg.side === 'spine'
    ? { local: new THREE.Vector3(x0, yMid, z + (s > 0 ? -1 : 1) * (z1 - z0) * (1 - u)), out: new THREE.Vector3(-1, 0, 0) }
    : cfg.side === 'topFore' ? { local: new THREE.Vector3(x1 - (x1 - x0) * u, yTop - .004, z), out: new THREE.Vector3(0, 0, s) }
    : { local: new THREE.Vector3(x0 + (x1 - x0) * u, yTop - .004, z), out: new THREE.Vector3(0, 0, s) };
  return [ends(z0, -1), ends(z1, 1)];
}

const SEG = 28, BSEG = 40, BLADE_INSIDE_CM = 3;   // curve samples; how far the bookmark runs inside the book
// section of the blade: x across the width (−.5….5), y across the thickness (−.5….5); corners rounded by two points
const BLADE_PROFILE = [[0, .5], [.46, .5], [.5, .32], [.5, -.32], [.46, -.5], [0, -.5], [-.46, -.5], [-.5, -.32], [-.5, .32], [-.46, .5]];
export function createCharm(book, rawCfg) {
  const cfg = sanitizeConfig(rawCfg);
  const root = new THREE.Group(); root.name = 'RAQIM_BookCharm'; root.userData.raqimTransient = true; root.userData.bookId = book.id;
  const bodyMat = charmMaterial(cfg.material, cfg.color), metal = hardware(cfg.material === 'metal_gold' ? cfg.color : cfg.metalColor);
  const strapMat = charmMaterial('leather', cfg.material === 'leather' ? cfg.color : '#5a3a2a');   // a closed solid: front faces only
  const pivot = new THREE.Group(), body = new THREE.Mesh(bodyGeometry(cfg), bodyMat); body.castShadow = body.receiveShadow = true;
  body.scale.setScalar(cfg.scale);
  const st = stitches(cfg, metal.clone()); if (st) { st.children.forEach(c => (c.material = new THREE.MeshStandardMaterial({ color: '#c4843f', roughness: .62 }))); body.add(st); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.38 * CM, .06 * CM, 8, 24), metal); ring.castShadow = true;
  pivot.add(body, ring);
  // the bookmark: a solid leather blade (rounded-rectangle section, ~1.8 mm thick) that starts between the pages,
  // leaves the book at the head and bends with a leather radius, never a ribbon fold; rebuilt in place while it moves
  const strapGeo = new THREE.BufferGeometry(), NP = BLADE_PROFILE.length, pos = new Float32Array((BSEG + 1) * NP * 3), idx = [];
  for (let i = 0; i < BSEG; i++) for (let k = 0; k < NP; k++) { const a = i * NP + k, b = i * NP + (k + 1) % NP; idx.push(a, b, a + NP, b, b + NP, a + NP); }
  // end caps (fans around the section's centre line)
  for (const i of [0, BSEG]) for (let k = 1; k < NP - 1; k++) { const o = i * NP; i ? idx.push(o, o + k + 1, o + k) : idx.push(o, o + k, o + k + 1); }
  strapGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); strapGeo.setIndex(idx);
  const uv = new Float32Array((BSEG + 1) * NP * 2), Lb = cfg.strapLengthCm + BLADE_INSIDE_CM;
  for (let i = 0; i <= BSEG; i++) for (let k = 0; k < NP; k++) uv.set([i / BSEG * Lb / 3, (BLADE_PROFILE[k][0] + .5) * cfg.strapWidthCm / 3], (i * NP + k) * 2);
  strapGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const edgeCol = new Float32Array((BSEG + 1) * NP * 3), dark = [.16, .1, .08];
  for (let i = 0; i <= BSEG; i++) for (let k = 0; k < NP; k++) edgeCol.set(Math.abs(BLADE_PROFILE[k][0]) >= .5 || i === 0 || i === BSEG ? dark : [1, 1, 1], (i * NP + k) * 3);
  strapGeo.setAttribute('color', new THREE.BufferAttribute(edgeCol, 3)); strapMat.vertexColors = true;
  const strapMesh = new THREE.Mesh(strapGeo, strapMat); strapMesh.castShadow = strapMesh.receiveShadow = true; strapMesh.frustumCulled = false;
  const stitchGeo = new THREE.CapsuleGeometry(.022 * CM, .2 * CM, 2, 4); stitchGeo.rotateX(Math.PI / 2);
  const bladeStitch = new THREE.InstancedMesh(stitchGeo, new THREE.MeshStandardMaterial({ color: '#c4843f', roughness: .62 }), 2 * Math.ceil(Lb / .3));
  bladeStitch.castShadow = true; bladeStitch.frustumCulled = false; root.add(bladeStitch);
  // a domed brass rivet near the end, where the ring passes through the leather
  const rivet = new THREE.Mesh(new THREE.SphereGeometry(.42 * CM, 20, 10, 0, Math.PI * 2, 0, Math.PI * .32), metal);
  rivet.scale.set(1, .55, 1); rivet.castShadow = true; root.add(rivet);
  root.add(strapMesh, pivot);
  for (const o of [body, ring, strapMesh, bladeStitch, rivet]) o.userData.raqimTransient = true;
  const own = new Set(); root.traverse(o => own.add(o));
  const charm = { book, cfg, root, pivot, body, ring, strapMesh, bladeStitch, rivet, own,
    state: { yaw: 0, tip: 0, tipVel: 0, ax: 0, az: 0, vx: 0, vz: 0, mode: 'lying', sleeping: false, pos: null, vel: new THREE.Vector3() },
    prev: null, prevVel: new THREE.Vector3(), acc: 0, surfaceY: null, rayFrame: 0 };
  return charm;
}
export function disposeCharm(c) {
  c.root.removeFromParent();
  c.root.traverse(o => { if (o.geometry) o.geometry.dispose(); for (const m of [o.material].flat()) if (m && m !== undefined) m.dispose?.(); });
}
export function nudgeCharm(c, a, b = 0) {   // a, b in rad/s-ish: a sideways flick and a push along the strap
  const s = c.state; s.sleeping = false; s.vx += b * .6; s.vz += a * .4; s.tipVel += a * .5;
  if (s.pos && c.anchorW) { const side = new THREE.Vector3(0, 1, 0).cross(s.pos.clone().sub(c.anchorW).setY(0)).normalize(); s.vel.addScaledVector(side, a * .05); }
}

/** one display frame: fixed sub-steps, driven by the anchor's real acceleration. Returns true while it moves. */
export function stepCharm(c, dt, { raycastDown, frozen = false } = {}) {
  const { book, cfg, state: s } = c, P = CHARM_PHYSICS[cfg.material];
  book.root.updateMatrixWorld(true);
  if (!c.anchor) {   // the head or the tail edge: the one where the charm lands on something (not off the desk)
    const options = bookAnchor(book.root, cfg, c.own), L0 = cfg.strapLengthCm * CM;
    const score = o => { const w = o.local.clone().applyMatrix4(book.root.matrixWorld), out = o.out.clone().transformDirection(book.root.matrixWorld).setY(0).normalize();
      const y = raycastDown ? raycastDown(w.clone().addScaledVector(out, .6 * L0 + .02), c.own, book) : w.y - 2 * L0; return w.y - y; };
    const [a, b] = options; c.anchor = score(a) <= score(b) ? a : b;
  }
  const A = c.anchor;
  const anchorW = A.local.clone().applyMatrix4(book.root.matrixWorld);
  const outW = A.out.clone().transformDirection(book.root.matrixWorld).setY(0).normalize();
  // the anchor's acceleration (world, m/s²), from its last positions
  let accel = new THREE.Vector3();
  if (c.prev && dt > 0) { const vel = anchorW.clone().sub(c.prev).divideScalar(dt * UNITS_PER_M); accel = vel.clone().sub(c.prevVel).divideScalar(dt); c.prevVel.copy(vel); }
  const moved = c.prev ? anchorW.distanceToSquared(c.prev) > 1e-10 : true;
  c.prev = anchorW.clone();
  if (accel.length() > 60) accel.setLength(60);   // a teleport (restore, drop) is not an impulse
  if (moved || !s.sleeping) { s.sleeping = false; }
  if (frozen) { place(c, anchorW, outW); return false; }
  // the surface under the charm: found again only when something moved
  const L = cfg.strapLengthCm * CM;
  if (moved || c.surfaceY === null || c.reprobe) {
    // two surfaces: the ledge just past the edge (where the strap folds over) and the one under the charm itself
    const probe = s.pos ? new THREE.Vector3(s.pos.x, anchorW.y, s.pos.z) : anchorW.clone().addScaledVector(outW, Math.min(L, .6 * L + .02));
    c.surfaceY = raycastDown ? raycastDown(probe, c.own, book) : anchorW.y - 2 * L;
    c.ledgeY = raycastDown ? raycastDown(anchorW.clone().addScaledVector(outW, .012), c.own, book) : c.surfaceY;
    c.reprobe = false;
  }
  const drop = Math.max(0, anchorW.y - c.surfaceY);
  s.mode = drop >= L * .98 ? 'hanging' : 'lying';
  c.anchorW = anchorW;
  const run = Math.max(.01, L - Math.max(0, drop) * .9);            // the strap's length left on the surface
  const rest = anchorW.clone().addScaledVector(outW, run).setY(0);
  if (!s.pos) s.pos = rest.clone();
  if (!s.sleeping) {
    const n = Math.min(12, Math.max(1, Math.ceil(dt / STEP))), h = dt / n, gain = P.gain * cfg.motionScale;
    const aOut = accel.dot(outW), Lm = Math.max(.02, (L + 2 * CM * cfg.scale) / UNITS_PER_M);
    const A0 = anchorW.clone().setY(0), off = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      if (s.mode === 'lying') {
        // the strap straightens toward its rest line (its stiffness, scaled by the motion setting), friction slows it
        off.subVectors(rest, s.pos);
        s.vel.addScaledVector(off, P.k * Math.max(.15, cfg.motionScale) * h).multiplyScalar(Math.exp(-P.friction * h));
        s.pos.addScaledVector(s.vel, h);
        // inextensible strap: never farther than its free length from the anchor
        off.subVectors(s.pos, A0); const d = off.length();
        if (d > run) { off.divideScalar(d); s.pos.copy(A0).addScaledVector(off, run); const radial = s.vel.dot(off); if (radial > 0) s.vel.addScaledVector(off, -radial); }
        const tipAcc = -P.tipK * s.tip - P.tipC * s.tipVel + gain * aOut * .08;
        s.tipVel += tipAcc * h; s.tip = THREE.MathUtils.clamp(s.tip + s.tipVel * h, -.5, .5);
      } else {
        // a pendulum in the frame of the moving anchor: θ'' = −(g/L)·sinθ − (a/L)·cosθ − damping·θ'
        const side = new THREE.Vector3(-outW.z, 0, outW.x), aSide = accel.dot(side);
        s.vx += (-(G / Lm) * Math.sin(s.ax) - gain * (aOut / Lm) * Math.cos(s.ax) - P.hangDamp * s.vx) * h; s.ax += s.vx * h;
        s.vz += (-(G / Lm) * Math.sin(s.az) + gain * (aSide / Lm) * Math.cos(s.az) - P.hangDamp * s.vz) * h; s.az += s.vz * h;
      }
    }
    c.reprobe = s.mode === 'lying' && s.vel.lengthSq() > 1e-6;
    const dir = s.pos.clone().sub(A0); s.yaw = dir.lengthSq() > 1e-10 ? Math.atan2(outW.clone().cross(dir).y, outW.dot(dir)) : 0;
    const still = s.mode === 'lying'
      ? s.vel.length() < P.sleepVel && s.pos.distanceTo(rest) < P.sleepDist && Math.abs(s.tipVel) < .01 && Math.abs(s.tip) < .002
      : Math.abs(s.vx) < .01 && Math.abs(s.vz) < .01 && Math.abs(s.ax) < .002 && Math.abs(s.az) < .002;
    if (still && !moved) { s.sleeping = true; s.vel.set(0, 0, 0); s.vx = s.vz = s.tipVel = 0; s.tip = 0; if (s.mode === 'hanging') s.ax = s.az = 0; else s.pos.copy(rest); s.yaw = 0; }
  }
  place(c, anchorW, outW);
  return !s.sleeping;
}

/** put the strap and the body where the state says (world → the charm root sits in the scene, not under the book) */
function place(c, anchorW, outW) {
  const { cfg, state: s } = c, L = cfg.strapLengthCm * CM, w = cfg.strapWidthCm * CM / 2;
  const dir = outW.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw);
  const pts = [], up = new THREE.Vector3(0, 1, 0);
  let end, bodyQ = new THREE.Quaternion();
  if (s.mode === 'lying') {
    const drop = Math.max(0, anchorW.y - c.surfaceY - .002), run = s.pos ? Math.max(.01, Math.hypot(s.pos.x - anchorW.x, s.pos.z - anchorW.z)) : Math.max(.01, L - drop * .9);
    // out of the edge, a soft fold down to the surface, then along it
    // over the edge, onto the ledge below it (a lower book or the desk), then to the charm: never through a book
    const ledge = Math.max(c.ledgeY ?? c.surfaceY, c.surfaceY) + .003;
    // 2 mm leather bends with a radius of about a centimetre: long handles, no crease at the edge
    const p0 = anchorW, p1 = anchorW.clone().addScaledVector(dir, 1.1 * CM + Math.min(.04, drop * .35)), p2 = anchorW.clone().addScaledVector(dir, 1.6 * CM + Math.min(run * .45, .06)).setY(ledge + Math.max(0, (anchorW.y - ledge) * .2)), p3 = anchorW.clone().addScaledVector(dir, run).setY(c.surfaceY + .0045);
    const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
    for (let i = 0; i <= SEG; i++) pts.push(curve.getPoint(i / SEG));
    end = p3;
    // the body lies flat on the surface, its top at the ring, pointing away along the strap; tip = a small lift
    const flat = new THREE.Matrix4().makeBasis(dir.clone().cross(up).normalize().negate(), dir.clone().negate(), up);
    bodyQ.setFromRotationMatrix(flat).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.abs(s.tip)));
    end = end.clone().add(new THREE.Vector3(0, cfg.thicknessMm / 20 * CM * cfg.scale + .001, 0));
  } else {
    const swing = new THREE.Vector3(Math.sin(s.az), -Math.cos(s.ax) * Math.cos(s.az), Math.sin(s.ax)).normalize();
    const hang = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), swing);
    for (let i = 0; i <= SEG; i++) pts.push(anchorW.clone().addScaledVector(swing, L * i / SEG));
    end = pts[SEG];
    bodyQ.copy(hang).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().negate()));
  }
  // the part between the pages: straight back into the book from the anchor, at the anchor's height
  const inside = [];
  for (let i = 6; i >= 1; i--) inside.push(anchorW.clone().addScaledVector(dir, -BLADE_INSIDE_CM * CM * i / 6));
  const all = inside.concat(pts), path = new THREE.CatmullRomCurve3(all, false, 'centripetal').getSpacedPoints(BSEG);
  sweepBlade(c, path, s.mode === 'lying' ? up : dir.clone().negate(), cfg);
  c.pivot.position.copy(end); c.pivot.quaternion.copy(bodyQ);
  c.ring.position.set(0, 0, 0); c.ring.rotation.set(Math.PI / 2, 0, 0);
  c.body.position.set(0, -.25 * CM, 0);
}

const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);
/** sweep the blade section along the path; `upHint` is the blade's face normal where it lies flat */
function sweepBlade(c, path, upHint, cfg) {
  const W = cfg.strapWidthCm * CM, H = Math.max(1.2, Math.min(3, cfg.thicknessMm * .8)) / 10 * CM, NP = BLADE_PROFILE.length;
  const pos = c.strapMesh.geometry.attributes.position, frames = [];
  let prevB = null;
  for (let i = 0; i <= BSEG; i++) {
    _t.subVectors(path[Math.min(BSEG, i + 1)], path[Math.max(0, i - 1)]).normalize();
    // binormal across the width: perpendicular to the path and the hint, kept continuous along the blade
    const b = new THREE.Vector3().crossVectors(_t, upHint); if (b.lengthSq() < 1e-8) b.copy(prevB ?? new THREE.Vector3(1, 0, 0)); b.normalize();
    if (prevB && b.dot(prevB) < 0) b.negate(); prevB = b;
    const n = new THREE.Vector3().crossVectors(b, _t).normalize();
    frames.push([b, n]);
    for (let k = 0; k < NP; k++) { const [x, y] = BLADE_PROFILE[k]; const p = path[i];
      pos.setXYZ(i * NP + k, p.x + b.x * x * W + n.x * y * H, p.y + b.y * x * W + n.y * y * H, p.z + b.z * x * W + n.z * y * H); }
  }
  pos.needsUpdate = true; c.strapMesh.geometry.computeVertexNormals(); c.strapMesh.geometry.computeBoundingSphere();
  // saddle stitches along both edges of the outer face, 4 mm pitch, 2.5 mm in from the edge
  const st = c.bladeStitch, per = st.count / 2, inset = Math.max(0, .5 - .2 * CM / W);
  for (let j = 0; j < per; j++) {
    const f = Math.min(BSEG, Math.round((j + .5) / per * BSEG)), p = path[f], [b, n] = frames[f];
    _t.subVectors(path[Math.min(BSEG, f + 1)], path[Math.max(0, f - 1)]).normalize();
    _m.makeBasis(b, n, _t); _q.setFromRotationMatrix(_m);
    for (const sgn of [-1, 1]) {
      _n.copy(p).addScaledVector(b, sgn * inset * W).addScaledVector(n, H * .5 + .004 * CM);
      st.setMatrixAt(j * 2 + (sgn > 0 ? 1 : 0), _m.compose(_n, _q, _one));
    }
  }
  st.instanceMatrix.needsUpdate = true;
  // the rivet sits on the outer face 9 mm before the end, its dome along the face normal
  const fr = Math.max(0, BSEG - Math.round(.9 * CM / (path[BSEG].distanceTo(path[0]) / BSEG))), [rb, rn] = frames[fr];
  c.rivet.position.copy(path[fr]).addScaledVector(rn, H * .5); c.rivet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rn);
}
