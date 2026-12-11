/* RAQIM book materials: a material-specific shading layer over the imported Blender PBR.
 * Classification comes from glTF extras (Blender custom property «raqim_material») when present,
 * otherwise from the material's name. The imported textures and factors are kept; each class only adds
 * what MeshPhysicalMaterial supports (ior, specular, clearcoat with its own mask and micro-normal,
 * sheen) plus small shader extensions where three has none (edge wear, thin-paper transmission, page
 * separation on the page block). Everything a path tracer cannot read is an extension on top of a
 * plain physical material, so the path tracer falls back to that material.
 * Her main notebook (binder_notebook) is never touched. */
import * as THREE from 'three';

const N = 256;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function canvasTexture(draw, srgb = false, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = N; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t;
}
/** a seamless height field → tangent-space normal map */
function normalFrom(height, strength) {
  return canvasTexture(g => {
    const img = g.createImageData(N, N), at = (x, y) => height[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1), o = (y * N + x) * 4;
      img.data[o] = (nx / l * .5 + .5) * 255; img.data[o + 1] = (ny / l * .5 + .5) * 255; img.data[o + 2] = (1 / l * .5 + .5) * 255; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
function pores(seed, count, rMin, rMax) {          // pebbled grain + pores: a height field
  const h = new Float32Array(N * N), r = rng(seed);
  for (let k = 0; k < count; k++) {
    const x = r() * N, y = r() * N, rad = rMin + r() * (rMax - rMin), depth = r() < .25 ? -1 : 1;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const d = Math.hypot(dx, dy) / rad; if (d > 1) continue;
      const i = ((Math.round(y + dy) + N) % N) * N + ((Math.round(x + dx) + N) % N); h[i] += depth * (1 - d * d) * .5;
    }
  }
  return h;
}
function noiseMask(seed, cells, lo, hi) {          // soft patches: where leather was polished by hands
  const r = rng(seed), lat = Float32Array.from({ length: cells * cells }, () => r());
  return canvasTexture(g => {
    const img = g.createImageData(N, N), f = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = x / N * cells, gy = y / N * cells, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = f(gx - x0), ty = f(gy - y0);
      const v = (lat[(y0 % cells) * cells + x0 % cells] * (1 - tx) + lat[(y0 % cells) * cells + (x0 + 1) % cells] * tx) * (1 - ty)
        + (lat[((y0 + 1) % cells) * cells + x0 % cells] * (1 - tx) + lat[((y0 + 1) % cells) * cells + (x0 + 1) % cells] * tx) * ty;
      const m = (lo + (hi - lo) * v) * 255, o = (y * N + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = m; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
let shared = null;
const textures = () => (shared ||= {
  leatherMicro: (() => { const t = normalFrom(pores(5, 1400, 1.2, 3.2), 1.6); t.repeat.set(6, 6); return t; })(),
  polishMask: (() => { const t = noiseMask(9, 6, .15, 1); t.repeat.set(1.5, 1.5); return t; })(),
});

/** which class a material belongs to */
export function classify(m) {
  const tag = m.userData?.raqim_material || m.userData?.gltfExtensions?.raqim_material;
  if (tag) return tag;
  const n = (m.name || '').toLowerCase();
  if (n.startsWith('binder_notebook')) return null;                          // never touched
  if (n === 'sbw_paper') return 'paper';
  if (n === 'sbw_gold') return 'gold_foil';
  if (n === 'sbw_elastic') return 'fabric';
  if (n === 'sbw_alligator') return 'polished_leather';
  if (n === 'sbw_monster' || n === 'sbw_zebra') return 'velvet';
  if (n === 'sbw_animal' || n === 'sbw_earthworm') return 'leather';
  // her photo albums (albums.glb)
  if (n === 'album cowhide fur' || n === 'album zebra fur') return 'fur';
  if (n === 'album tab leather') return 'leather';
  if (n === 'album cord' || n === 'album stitch') return 'fabric';
  if (n === 'book_paper') return 'cardboard';                                // the album's dark 6-hole card sheets
  return null;
}

/** edge wear from the cover's own UVs (each cover piece is unwrapped 0..1): the borders are rubbed smoother
 *  and slightly lighter. One material can serve the back, spine and front together. */
function edgeWear(mat, amount) {
  mat.userData.wear = { value: amount };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uWear = mat.userData.wear;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWearUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWearUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWearUv; uniform float uWear;\nfloat raqimEdge(){ vec2 e = min(vWearUv, 1.0 - vWearUv); return 1.0 - smoothstep(0.0, 0.05, min(e.x, e.y)); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor * 0.62, raqimEdge() * uWear);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + 0.015, raqimEdge() * uWear * 0.6);');
  };
  mat.customProgramCacheKey = () => 'raqim-wear';
}

function toPhysical(m) {
  if (m.isMeshPhysicalMaterial) return m;
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  p.name = m.name; p.userData = { ...m.userData };
  return p;
}

/** Her main notebook is protected as a whole subtree: nothing under an object named binder_notebook…
 *  is changed, and no material or texture it uses is changed anywhere else either (shared resources). */
const PROTECTED = /^binder_notebook/i;
export function isProtected(o) { for (let p = o; p; p = p.parent) if (PROTECTED.test(p.name || '')) return true; return false; }
export function protectedResources(world) {
  const mats = new Set(), maps = new Set();
  world.traverse(o => { if (!o.isMesh || !isProtected(o)) return;
    for (const m of [o.material].flat()) { if (!m) continue; mats.add(m); for (const k in m) if (m[k]?.isTexture) maps.add(m[k]); } });
  return { mats, maps };
}

/** shader patches that could not find their anchor in this three revision: never silent */
export const shaderDiagnostics = [];
function diagnose(feature, detail) {
  if (shaderDiagnostics.some(d => d.feature === feature)) return;
  shaderDiagnostics.push({ feature, detail, three: THREE.REVISION });
  console.warn(`[RAQIM] ${feature}: ${detail} (three r${THREE.REVISION})`);
}

/** upgrade the classified materials of a loaded world (or of one loaded asset, e.g. an album); returns a report */
export function upgradeMaterials(world, report = {}) {
  const T = textures(), done = new Map(), guard = protectedResources(world);
  world.updateMatrixWorld(true);
  world.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || isProtected(o) || guard.mats.has(o.material)) return;
    const src = o.material, kind = classify(src); if (!kind || kind === 'paper') return;   // paper has its own material
    let m = done.get(src);
    if (!m) {
      m = toPhysical(src); m.userData.raqimClass = kind; done.set(src, m);
      report[kind] = (report[kind] || 0) + 1;
      switch (kind) {
        case 'leather':
          Object.assign(m, { ior: 1.48, specularIntensity: .45, clearcoat: .08, clearcoatRoughness: .65, sheen: .05, sheenRoughness: .8 });
          m.clearcoatMap = T.polishMask; m.clearcoatNormalMap = T.leatherMicro; m.clearcoatNormalScale = new THREE.Vector2(.25, .25);   // stronger pores alias into glitter under a low key light
          break;
        case 'polished_leather':
          Object.assign(m, { ior: 1.48, specularIntensity: .55, clearcoat: .25, clearcoatRoughness: .38, roughness: Math.min(m.roughness, 1) * .75 });
          m.clearcoatMap = T.polishMask; m.clearcoatNormalMap = T.leatherMicro; m.clearcoatNormalScale = new THREE.Vector2(.35, .35);
          break;
        case 'velvet': case 'fuzz':
          Object.assign(m, { roughness: Math.max(.85, m.roughness), specularIntensity: .25, clearcoat: 0, sheen: 1, sheenRoughness: .75 });
          m.sheenColor = new THREE.Color(1, 1, 1); m.sheenColorMap = m.map;            // sheen tinted by the fur's own colour
          break;
        case 'fur':                                       // authored sheen (KHR_materials_sheen) stays authoritative
          if (!(m.sheen > 0)) { m.sheen = .7; m.sheenRoughness = .8; m.sheenColor = new THREE.Color(1, 1, 1); m.sheenColorMap = m.map; }
          Object.assign(m, { roughness: Math.max(.85, m.roughness), specularIntensity: .25, clearcoat: 0 });
          break;
        case 'cardboard':                                 // opaque card: matte, no transmission, no sheen
          Object.assign(m, { metalness: 0, roughness: Math.max(.82, m.roughness), ior: 1.47, specularIntensity: .35, sheen: 0, clearcoat: 0, transmission: 0 });
          break;
        case 'fabric':
          Object.assign(m, { roughness: .85, specularIntensity: .3, sheen: .6, sheenRoughness: .7 }); m.sheenColor = m.color.clone();
          break;
        case 'gold_foil':
          Object.assign(m, { metalness: 1, roughness: .28, clearcoat: 0 }); m.color.set('#d9b24c');
          break;
      }
      m.needsUpdate = true;
    }
    o.material = m;
    if ((kind === 'leather' || kind === 'polished_leather') && !m.userData.wear && o.geometry.attributes.uv && /^sbw_/i.test(src.name || '')) edgeWear(m, kind === 'leather' ? .9 : .6);
  });
  return report;
}

/* ── paper ─────────────────────────────────────────────────────────────────────
 * Three separate things, each its own material slot (so the path tracer sees them too):
 *  - a thin individual sheet: matte, fibrous, and light reaching its back shows through (thinSheet)
 *  - the page block's top and bottom faces: the same paper, opaque (a block is not a sheet)
 *  - the page block's sides: opaque, one shadowed seam per page (pageStack)
 * Cardboard is classified separately (class «cardboard») and never transmits. */

// The end of RE_Direct_Physical's diffuse term differs between three revisions; each known form is listed,
// and an unknown revision is reported instead of silently losing the effect.
const DIFFUSE_ANCHORS = [
  { rev: '≥r182', find: 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );\n}', albedo: 'material.diffuseContribution' },
  { rev: 'r181', find: 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', albedo: 'material.diffuseColor' },
];

/** a thin individual sheet: direct light arriving at its back face passes through, warm-tinted.
 *  (Direct light only; an approximation of diffuse transmission, not a full BSDF. The path tracer
 *  sees the plain physical paper.) */
export function thinSheet(mat, { transmit = .45, tint = '#ffe9c8' } = {}) {
  const lights = THREE.ShaderChunk.lights_physical_pars_fragment;
  const anchor = DIFFUSE_ANCHORS.find(a => lights.includes(a.find));
  if (!anchor) { diagnose('thin paper transmission', 'no known diffuse anchor in lights_physical_pars_fragment; the sheet renders as opaque paper'); return false; }
  Object.assign(mat, { metalness: 0, ior: 1.46, specularIntensity: .35, clearcoat: 0, transmission: 0 });
  mat.userData.thin = { trans: { value: transmit }, tint: { value: new THREE.Color(tint) } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.uThinTrans = mat.userData.thin.trans; sh.uniforms.uThinTint = mat.userData.thin.tint;
    const back = `\n\treflectedLight.directDiffuse += uThinTrans * saturate( - dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( ${anchor.albedo} ) * uThinTint;`;
    const patched = anchor.find.endsWith('}') ? lights.replace(anchor.find, anchor.find.slice(0, -1) + back.slice(1) + '\n}') : lights.replace(anchor.find, anchor.find + back);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uThinTrans; uniform vec3 uThinTint;')
      .replace('#include <lights_physical_pars_fragment>', patched);
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + '|raqim-thin-sheet';
  mat.needsUpdate = true;
  return true;
}

/** the page block's sides: opaque paper with one thin shadowed seam per page, faded out where it would shimmer.
 *  pagesPerUnit follows the block: pages ÷ block thickness (scene units). */
export function pageStack(mat, { pagesPerUnit = 1800 } = {}) {
  Object.assign(mat, { metalness: 0, ior: 1.46, specularIntensity: .3, sheen: .04, sheenRoughness: .95, clearcoat: 0, transmission: 0 });
  mat.userData.stack = { pages: { value: pagesPerUnit } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.uPages = mat.userData.stack.pages;
    if (!sh.fragmentShader.includes('#include <normal_fragment_maps>')) { diagnose('page seams', 'normal_fragment_maps include missing'); return; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPagePos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPagePos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPages; varying vec3 vPagePos;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float p = vPagePos.y * uPages, w = fwidth( p );
        float seam = 1.0 - smoothstep( 0.0, 0.18 + w, abs( fract( p ) - 0.5 ) * 2.0 - 0.6 );
        float fade = 1.0 - smoothstep( 0.35, 1.2, w );
        diffuseColor.rgb *= 1.0 - 0.22 * seam * fade;
        roughnessFactor = min( 1.0, roughnessFactor + 0.08 * fade );`);
  };
  mat.customProgramCacheKey = () => 'raqim-page-stack';
  mat.needsUpdate = true;
}

/** split a page block's geometry into two material groups by face direction (object space):
 *  group 0 = the faces that look up or down (the pages), group 1 = the sides (the stack).
 *  Done once per geometry (clones share it); returns the geometry. */
export function splitPageBlock(geometry) {
  if (geometry.userData.raqimPageGroups) return geometry;
  const pos = geometry.attributes.position, idx = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const faces = [], sides = [];
  for (let t = 0; t < idx.length; t += 3) {
    a.fromBufferAttribute(pos, idx[t]); b.fromBufferAttribute(pos, idx[t + 1]); c.fromBufferAttribute(pos, idx[t + 2]);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    (Math.abs(n.y) > .5 ? faces : sides).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  geometry.setIndex([...faces, ...sides]);
  geometry.clearGroups(); geometry.addGroup(0, faces.length, 0); geometry.addGroup(faces.length, sides.length, 1);
  geometry.userData.raqimPageGroups = { faces: faces.length / 3, sides: sides.length / 3 };
  return geometry;
}
