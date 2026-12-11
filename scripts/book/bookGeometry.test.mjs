import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
const M = await import('../../public/sahifa/bookGeometry.js');

function check(g) {
  const p = g.attributes.position, idx = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let inward = 0, degenerate = 0; const edges = new Map();
  g.computeBoundingBox(); const ctr = g.boundingBox.getCenter(new THREE.Vector3());
  for (let t = 0; t < idx.length; t += 3) {
    a.fromBufferAttribute(p, idx[t]); b.fromBufferAttribute(p, idx[t + 1]); c.fromBufferAttribute(p, idx[t + 2]);
    const n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.length() < 1e-14) { degenerate++; continue; }
    const m = a.clone().add(b).add(c).divideScalar(3).sub(ctr); if (n.dot(m) < 0) inward++;
    for (const [u, v] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const k = u < v ? `${u},${v}` : `${v},${u}`; edges.set(k, (edges.get(k) || 0) + 1); }
  }
  const open = [...edges.values()].filter(n => n !== 2).length;
  return { inward, degenerate, open, tris: idx.length / 3 };
}
test('rounded slab: closed, outward, no degenerate triangles', () => {
  const g = M.roundedSlab({ hx: .375, hy: .00875, hz: .525, r: .0079, seg: [8, 1, 8] });
  const r = check(g); console.log('slab', r);
  assert.equal(r.inward, 0); assert.equal(r.open, 0); assert.equal(r.degenerate, 0);
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3());
  assert.ok(Math.abs(s.x - .75) < 1e-6 && Math.abs(s.y - .0175) < 1e-6 && Math.abs(s.z - 1.05) < 1e-6);
});
test('a desk book rebuilt in place: same boxes, rounded spine, groove, ≥ 1000 triangles', () => {
  const box = (w, h, d, x, y) => { const g = new THREE.BoxGeometry(w, h, d); const m = new THREE.Mesh(g); m.position.set(x, y, 0); return m; };
  const parts = { front: box(.75, .0175, 1.05, .375, .10125), back: box(.75, .0175, 1.05, .375, .00875), spine: box(.0175, .11, 1.05, -.00875, .055), pages: box(.735, .075, 1.02, .3725, .055) };
  const before = Object.fromEntries(Object.entries(parts).map(([k, m]) => { m.geometry.computeBoundingBox(); return [k, m.geometry.boundingBox.clone()]; }));
  const rep = M.rebuildCaseBound(parts); console.log(rep);
  assert.ok(rep.totalAfter >= M.HARDCOVER_RULES.minTrianglesPerBook);
  for (const [k, m] of Object.entries(parts)) {
    const r = check(m.geometry); assert.equal(r.open, 0, k); assert.equal(r.degenerate, 0, k);
    assert.ok(m.geometry.attributes.uv && m.geometry.attributes.uv1 && m.geometry.attributes.normal, k);
    m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox, b0 = before[k];
    // y and z extents unchanged (the stack and the hinge depend on them); x may grow only by the spine arch
    assert.ok(Math.abs(bb.max.y - b0.max.y) < 1e-6 && Math.abs(bb.min.y - b0.min.y) < 1e-6, k + ' y');
    const zt = k === 'pages' ? M.HARDCOVER_RULES.layerJitterCM * .05 : 1e-6;   // page layers are set back irregularly at the head
    assert.ok(Math.abs(bb.max.z - b0.max.z) <= zt, k + ' z');
  }
  // the spine arches outward (−x) and the board's outer face has a groove near the spine
  const sp = parts.spine.geometry; sp.computeBoundingBox(); assert.ok(sp.boundingBox.min.x < -.00875 - .01);
  const fp = parts.front.geometry.attributes.position; let minTop = Infinity;
  for (let i = 0; i < fp.count; i++) if (fp.getX(i) < -.3 && fp.getX(i) > -.36 && fp.getY(i) > 0) minTop = Math.min(minTop, fp.getY(i));
  assert.ok(minTop < .00875 - .002, 'groove ' + minTop);
});

test('the text block is layers of paper, not one solid', () => {
  const box = (w, h, d, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, 0); return m; };
  const parts = { front: box(.75, .0175, 1.05, .375, .10125), back: box(.75, .0175, 1.05, .375, .00875), spine: box(.0175, .11, 1.05, -.00875, .055), pages: box(.735, .075, 1.02, .3725, .055) };
  M.rebuildCaseBound(parts); const g = parts.pages.geometry, n = g.userData.raqimLayers;
  console.log('layers', n, 'tris', g.index.count / 3);
  assert.ok(n >= 20, 'a 15 mm block shows ≥ 20 layers');
  // count separate shells through the block's middle: distinct y bands of top faces
  const p = g.attributes.position, nrm = g.attributes.normal, tops = new Set();
  for (let i = 0; i < p.count; i++) if (nrm.getY(i) > .99 && Math.abs(p.getX(i) - .3725) < .05) tops.add(p.getY(i).toFixed(5));
  assert.equal(tops.size, n);
});
