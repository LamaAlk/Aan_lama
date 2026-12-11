import * as THREE from 'three';

/** The frame of the desk scene, in Lama's rule (Dec 2026): the camera may tilt and move as it likes, but
 *  - nothing past the left or right edge of the table shows,
 *  - at most a tenth of the picture (`frontShare`) shows past the table's front edge,
 *  - at most `topPx` screen pixels show above the top of the board.
 *  Bounds are world units, margins are CSS pixels. `magnets` are the x centres of the desk's elements:
 *  the camera is drawn to the nearest one when it comes close, and to looking straight ahead. */
export type ViewLimits = {
 minX: number; maxX: number;
 deskY: number; frontZ: number; backZ: number;
 /** top of the board, the board's front plane, and the wall's front plane (where the side edges rise) */
 top: number; wallZ: number; sideZ: number;
 frontPx: number; topPx: number;
 /** extra room before the front edge as a share of the picture's height (Lama: a tenth) */
 frontShare: number;
 /** the farthest the camera may stand (Lama's pose: H 3.6, Y 4.3) and how far up it may look (degrees, −45 + 40) */
 maxY: number; maxZ: number; maxPitch: number;
 magnets: number[];
};

const v = new THREE.Vector3();
type Probe = { left: number; right: number; top: number; front: number };

/** Projects the edges of the frame and reports how far each one is inside the picture, in pixels. */
export function overflow(camera: THREE.PerspectiveCamera, L: ViewLimits, W: number, H: number): Probe {
 camera.updateMatrixWorld(true);
 camera.updateProjectionMatrix();
 const out: Probe = { left: 0, right: 0, top: 0, front: 0 };
 const project = (x: number, y: number, z: number) => {
  v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  if (v.z > -camera.near) return null; // behind the camera: not in the picture
  v.applyMatrix4(camera.projectionMatrix);
  return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
 };
 const S = 24;
 // the side edges: along the desk from front to back, then up the wall to the top of the board
 for (const side of ['left', 'right'] as const) {
  const x = side === 'left' ? L.minX : L.maxX;
  for (let i = 0; i <= S * 2; i++) {
   const t = i / S;
   const p = t <= 1 ? project(x, L.deskY, L.frontZ + (L.sideZ - L.frontZ) * t) : project(x, L.deskY + (L.top - L.deskY) * (t - 1), L.sideZ);
   if (!p || p.y < 0 || p.y > H) continue;
   if (side === 'left') out.left = Math.max(out.left, p.x); else out.right = Math.max(out.right, W - p.x);
  }
 }
 for (let i = 0; i <= S; i++) {
  const x = L.minX + (L.maxX - L.minX) * i / S;
  const top = project(x, L.top, L.wallZ);
  if (top && top.x >= 0 && top.x <= W) out.top = Math.max(out.top, top.y - L.topPx);
  const front = project(x, L.deskY, L.frontZ);
  if (front && front.x >= 0 && front.x <= W) out.front = Math.max(out.front, H - front.y - L.frontPx - L.frontShare * H);
 }
 return out;
}

const bisect = (apply: (k: number) => void, bad: (k: number) => boolean, lo: number, hi: number) => {
 // returns the smallest k in [lo, hi] that is not bad (assumes bad(lo) and !bad(hi))
 for (let i = 0; i < 18; i++) { const k = (lo + hi) / 2; apply(k); if (bad(k)) lo = k; else hi = k; }
 apply(hi); return hi;
};

function pass(camera: THREE.PerspectiveCamera, L: ViewLimits, W: number, H: number) {
 if (W <= 0 || H <= 0) return false;
 const eps = .5;
 let o = overflow(camera, L, W, H);
 if (o.left <= eps && o.right <= eps && o.top <= eps && o.front <= eps) return false;
 // sideways: slide toward the table; if the far side then shows, the lens is too wide — narrow it and retry
 for (let tries = 0; tries < 60 && (o.left > eps || o.right > eps); tries++) {
  const x0 = camera.position.x, span = L.maxX - L.minX, dir = o.left > eps ? 1 : -1;
  const far = () => { const s = overflow(camera, L, W, H); return dir > 0 ? s.right > eps : s.left > eps; };
  if (far()) { camera.fov *= .97; o = overflow(camera, L, W, H); continue; }
  bisect(k => { camera.position.x = x0 + dir * span * k; }, () => { const s = overflow(camera, L, W, H); return dir > 0 ? s.left > eps : s.right > eps; }, 0, 1);
  if (far()) { camera.position.x = x0; camera.fov *= .97; }
  o = overflow(camera, L, W, H);
 }
 // up and down: tip the view down (wall above the board) or up (floor before the table); if that uncovers the
 // other edge, narrow the lens and retry
 for (let tries = 0; tries < 60 && (o.top > eps || o.front > eps); tries++) {
  const start = camera.quaternion.clone(), dir = o.top > eps ? -1 : 1;
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(start); axis.y = 0;
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0);
  axis.normalize();
  const turn = new THREE.Quaternion();
  const other = () => { const s = overflow(camera, L, W, H); return dir < 0 ? s.front > eps : s.top > eps; };
  if (other()) { camera.fov *= .97; o = overflow(camera, L, W, H); continue; }
  bisect(a => { camera.quaternion.copy(turn.setFromAxisAngle(axis, dir * a).multiply(start)); }, () => { const s = overflow(camera, L, W, H); return dir < 0 ? s.top > eps : s.front > eps; }, 0, Math.PI / 2);
  if (other()) { camera.quaternion.copy(start); camera.fov *= .97; }
  o = overflow(camera, L, W, H);
 }
 camera.updateMatrixWorld(true);
 camera.updateProjectionMatrix();
 return true;
}

/** Pulls the camera back inside the frame (a few passes, since fixing one edge can move another).
 *  Returns true when it changed anything. */
export function keepInsideView(camera: THREE.PerspectiveCamera, L: ViewLimits, W: number, H: number) {
 let changed = false;
 if (camera.position.y > L.maxY) { camera.position.y = L.maxY; changed = true; }
 if (camera.position.z > L.maxZ) { camera.position.z = L.maxZ; changed = true; }
 const look = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'), cap = THREE.MathUtils.degToRad(L.maxPitch);
 if (look.x > cap) { look.x = cap; look.z = 0; camera.quaternion.setFromEuler(look); changed = true; }
 if (changed) camera.updateMatrixWorld(true);
 for (let i = 0; i < 6 && pass(camera, L, W, H); i++) changed = true;
 return changed;
}

/** Magnet: near an element's centre the camera eases onto it, and near straight ahead it squares up.
 *  Returns true when it moved the camera. */
export function magnetize(camera: THREE.PerspectiveCamera, L: ViewLimits, strength = .18) {
 let moved = false;
 const look = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
 const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
 // the x where the view meets the desk (or the camera's own x when it looks up)
 const t = forward.y < -1e-3 ? (L.deskY - camera.position.y) / forward.y : 0;
 const aimX = camera.position.x + forward.x * Math.max(0, t);
 let best = Infinity, target = aimX;
 for (const m of L.magnets) { const d = Math.abs(m - aimX); if (d < best) { best = d; target = m; } }
 const reach = .3;
 if (best > 1e-4 && best < reach) { camera.position.x += (target - aimX) * strength; moved = true; }
 const yaw = THREE.MathUtils.radToDeg(look.y);
 if (Math.abs(yaw) > .01 && Math.abs(yaw) < 4) { look.y *= 1 - strength; look.z = 0; camera.quaternion.setFromEuler(look); moved = true; }
 if (moved) camera.updateMatrixWorld(true);
 return moved;
}
