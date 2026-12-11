import test from 'node:test'; import assert from 'node:assert/strict';
const T = await import('../../public/sahifa/leatherTie.js');
// a 10 × 14 cm cover sampled every cm, authored mask: red near the spine, green toward the edge
const pts = []; for (let y = 0; y <= 14; y++) for (let x = 0; x <= 10; x++) pts.push(x, y);
const n = pts.length / 2, rest = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = pts[2 * i] / 10; rest.set([1 - u, u, 0], i * 3); }
const strap = (tensionN, pressurePa = 0) => ({ centerCm: [5, 7], tangent: [1, 0], halfLengthCm: 5, halfWidthCm: .5, falloffCm: 1, tensionN, pressurePa });
const state = () => ({ restRGB: Float32Array.from(rest), restXYcm: Float32Array.from(pts), influence: new Float32Array(n), effectiveRGB: new Float32Array(n * 3) });
const at = (x, y) => (y * 11 + x);
test('a tight strap shifts only its contact band toward green; the rest mask is untouched', () => {
  const s = state(); for (let k = 0; k < 120; k++) T.updateTieMask({ ...s, contacts: [strap(6)], flexibleLeather: true, dt: 1 / 60 });
  const g = i => s.effectiveRGB[i * 3 + 1] - rest[i * 3 + 1];
  assert.ok(g(at(5, 7)) > .05 && g(at(5, 7)) <= .18 + 1e-6, `in contact: +${g(at(5, 7)).toFixed(3)}`);
  assert.ok(Math.abs(g(at(5, 0))) < 1e-6 && Math.abs(g(at(5, 14))) < 1e-6, 'far from the strap: unchanged');
  assert.deepEqual(Array.from(s.restRGB), Array.from(rest));
});
test('slack or removed: no new influence, back to the authored mask within five time constants', () => {
  const s = state(); for (let k = 0; k < 60; k++) T.updateTieMask({ ...s, contacts: [strap(6)], flexibleLeather: true, dt: 1 / 60 });
  for (let k = 0; k < Math.ceil(5 * .35 * 60); k++) T.updateTieMask({ ...s, contacts: [strap(0)], flexibleLeather: true, dt: 1 / 60 });
  let worst = 0; for (let i = 0; i < n * 3; i++) worst = Math.max(worst, Math.abs(s.effectiveRGB[i] - rest[i])); assert.ok(worst < .002, `max deviation ${worst}`);
  assert.equal(T.strapTension(.10, .12, .3), 0, 'a slack strap pulls nothing');
});
test('a rigid board stays exactly its authored mask under the same load', () => {
  const s = state(); for (let k = 0; k < 120; k++) T.updateTieMask({ ...s, contacts: [strap(8, 60000)], flexibleLeather: false, dt: 1 / 60 });
  assert.deepEqual(Array.from(s.effectiveRGB), Array.from(rest));
});
test('compression is bounded by the skin thickness and the cap', () => { assert.ok(T.skinCompressionMm(1e6, .5) <= .1 + 1e-9); assert.ok(T.skinCompressionMm(1e6, 4) <= .25 + 1e-9); assert.equal(T.skinCompressionMm(0, 2), 0); });
