import test from 'node:test'; import assert from 'node:assert/strict';
import { reliefHeightMM, shapeGray, curveValue, normalsFromHeight, vectorPatternSVG, defaultMaterial, responseMap } from '../../public/sahifa/material-studio/material-maps.mjs';
test('directive §11 assertions', () => {
  assert.equal(reliefHeightMM(1, { whitePx: 4, blackPx: 2, neutral: .5, referencePxPerMM: 16 }), .25);
  assert.equal(reliefHeightMM(0, { whitePx: 4, blackPx: 2, neutral: .5, referencePxPerMM: 16 }), -.125);
  assert.equal(reliefHeightMM(.5, { whitePx: 4, blackPx: 2, neutral: .5, referencePxPerMM: 16 }), 0);
  assert.equal(shapeGray(.5, { threshold: .5, transition: .2 }), .5);
  assert.ok(shapeGray(.6, { threshold: .5, transition: .1 }) > shapeGray(.6, { threshold: .5, transition: .6 }));
  assert.equal(curveValue([[0, .9], [1, .1]], .5), .5);
  assert.deepEqual([...normalsFromHeight(new Float32Array(4), 2, 2, 10, 10).slice(0, 4)], [128, 128, 255, 255]);
  assert.ok(vectorPatternSVG({ ...defaultMaterial('paper').vector, enabled: true }, 148, 210).includes('patternUnits="userSpaceOnUse"'));
});
test('relief height does not depend on texture resolution', () => {
  const ramp = n => Float32Array.from({ length: n }, (_, i) => i / (n - 1));
  const peak = n => Math.max(...Array.from(ramp(n), v => reliefHeightMM(v, { whitePx: 4, blackPx: 2, neutral: .5, referencePxPerMM: 16 })));
  assert.equal(peak(512), peak(2048));
});
test('a rising height to the right tilts the normal toward −X (OpenGL convention)', () => {
  const w = 8, h = 4, H = Float32Array.from({ length: w * h }, (_, i) => (i % w) * .1), n = normalsFromHeight(H, w, h, 8, 4, 'clamp');
  const k = (1 * w + 3) * 4; assert.ok(n[k] < 128 && Math.abs(n[k + 1] - 128) <= 1);
});
test('response chart off or amount 0 keeps the base scalar', () => {
  const out = responseMap(Float32Array.from([0, .5, 1]), .6, { enabled: true, amount: 0, points: [[0, 1], [1, 0]] });
  assert.equal(out[0], Math.round(.6 * 255)); assert.equal(out[8], Math.round(.6 * 255));
});
