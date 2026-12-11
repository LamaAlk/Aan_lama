// node scripts/materials.test.mjs — paper anchors on the installed three, page-block split, binder protection
import * as THREE from 'three';
// a minimal canvas for the procedural textures (node has no DOM)
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
import { thinSheet, splitPageBlock, shaderDiagnostics, upgradeMaterials, isProtected } from '../public/sahifa/materials.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// thin sheet: the anchor exists in this revision and the patch lands in the compiled shader text
const m = new THREE.MeshPhysicalMaterial(); ok(thinSheet(m) && !shaderDiagnostics.length, `thin-sheet anchor found in three r${THREE.REVISION}`);
const sh = { uniforms: {}, vertexShader: '#include <common>', fragmentShader: '#include <common>\n#include <lights_physical_pars_fragment>' };
m.onBeforeCompile(sh); ok(sh.fragmentShader.includes('uThinTrans * saturate( - dot( geometryNormal, directLight.direction ) )'), 'transmission term injected into RE_Direct_Physical');
// page block: 2 face triangles up + 2 down vs 8 side triangles on a box
const g = splitPageBlock(new THREE.BoxGeometry(1, .2, 1.4)); const [a, b] = g.groups;
ok(a.count === 12 && b.count === 24 && a.materialIndex === 0 && b.materialIndex === 1, `box splits into faces ${a.count / 3} tris / sides ${b.count / 3} tris`);
ok(splitPageBlock(g) === g && g.groups.length === 2, 'split is idempotent (clones share the geometry)');
// binder protection: a material shared between the binder and a book is never upgraded
const shared = new THREE.MeshStandardMaterial({ name: 'SBW_animal' });
const world = new THREE.Group(), binder = new THREE.Group(); binder.name = 'binder_notebook'; world.add(binder);
binder.add(new THREE.Mesh(new THREE.BoxGeometry(), shared)); const book = new THREE.Mesh(new THREE.BoxGeometry(), shared); world.add(book);
const other = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Album Tab Leather' })); world.add(other);
const rep = upgradeMaterials(world);
ok(book.material === shared && !shared.userData.raqimClass, 'a material the binder uses is left untouched everywhere');
ok(isProtected(binder.children[0]) && other.material.userData.raqimClass === 'leather' && rep.leather === 1, 'other materials are still classified (album tab → leather)');
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
