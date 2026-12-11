// the studio's paper patch finds its anchor in the three that Sahifa loads (0.187), and compiles into the chunk
import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
const { paperAnchor, patchPaper } = await import('../../public/sahifa/material-studio/material-renderer.mjs');
const { newRecipe } = await import('../../public/sahifa/material-studio/material-core.mjs');
test(`paper anchor present in three r${THREE.REVISION}`, () => { assert.ok(paperAnchor(), 'no known anchor'); });
test('paper patch lands in the lights chunk', () => {
  const m = new THREE.MeshPhysicalMaterial(); assert.equal(patchPaper(m, newRecipe('paperMatte')), true);
  const sh = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <lights_physical_pars_fragment>' }; m.onBeforeCompile(sh);
  assert.match(sh.fragmentShader, /paperT \* max\(0\.0,-dot\(geometryNormal,directLight\.direction\)\)/);
  assert.doesNotMatch(sh.fragmentShader, /#include <lights_physical_pars_fragment>/);
});
