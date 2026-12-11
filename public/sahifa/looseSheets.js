/* RAQIM — loose sheets on the desk («أوراق حرة»): editable, independent thin paper surfaces.
 *
 * One thin curved surface per sheet (not a box, not a slab): a smoothly tapered corner lift and a faint ripple, at
 * the real paper size. Thickness for contact is the sheet's real thickness (0.1 mm), stacked by an explicit order,
 * never by an inflated bounding box. Content is a neutral placeholder diagram until she uploads her own page; her
 * image is used at its own resolution (only the GPU's maximum texture size bounds it).
 */
import * as THREE from 'three';

export const SHEET_FORMATS = {
  A3: { name: 'A3 أفقي', widthCM: 42, heightCM: 29.7 },
  A4: { name: 'A4', widthCM: 21, heightCM: 29.7 },
  A5: { name: 'A5', widthCM: 14.8, heightCM: 21 },
};
export const SHEET_THICKNESS_CM = .01;   // 0.1 mm office paper

/** the starter geometry: a single thin curved surface with a tapered corner lift (directive's module, adapted) */
export function createLooseSheet({ widthCM = 42, heightCM = 29.7, unitsPerMeter = 5, material, rows = 25, cols = 33, curlMM = 1.8, corner = 'right', seed = 0 } = {}) {
  const u = unitsPerMeter / 100;
  const w = widthCM * u, h = heightCM * u;
  const g = new THREE.PlaneGeometry(w, h, cols - 1, rows - 1);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  for (let i = 0; i < p.count; i++) {
    const s = uv.getX(i), t = uv.getY(i), x = corner === 'left' ? 1 - s : s;
    const a = smooth((x - .65) / .35) * smooth((t - .68) / .32);
    const ripple = .06 * Math.sin(s * 8 + seed) * Math.sin(t * Math.PI) * Math.sin(s * Math.PI);
    p.setY(i, Math.max(0, (a + ripple) * curlMM * unitsPerMeter / 1000));
  }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material ?? new THREE.MeshPhysicalMaterial({
    color: '#eee5d2', metalness: 0, roughness: .92, specularIntensity: .3, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.raqimZone = 'paperFace';
  mesh.userData.dimensionsCM = [widthCM, heightCM];
  const root = new THREE.Group(); root.add(mesh); root.userData.raqimKind = 'looseSheet'; return root;
}

/** rebuild a sheet's lift in place (curl slider) without touching its material */
export function setSheetCurl(root, { curlMM, corner = 'right', seed = 0, unitsPerMeter = 5 }) {
  const mesh = root.children[0], g = mesh.geometry, p = g.attributes.position, uv = g.attributes.uv;
  const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  for (let i = 0; i < p.count; i++) {
    const s = uv.getX(i), t = uv.getY(i), x = corner === 'left' ? 1 - s : s;
    const a = smooth((x - .65) / .35) * smooth((t - .68) / .32), ripple = .06 * Math.sin(s * 8 + seed) * Math.sin(t * Math.PI) * Math.sin(s * Math.PI);
    p.setY(i, Math.max(0, (a + ripple) * curlMM * unitsPerMeter / 1000));
  }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
}

/** a neutral placeholder page: ruled title band, a few boxes and arrows, no content from any reference photo */
export function placeholderPage(format, seed = 0) {
  const f = SHEET_FORMATS[format] || SHEET_FORMATS.A4, px = 40;   // 40 px per cm (≈ 100 dpi)
  const c = document.createElement('canvas'); c.width = Math.round(f.widthCM * px); c.height = Math.round(f.heightCM * px);
  const x = c.getContext('2d'), W = c.width, H = c.height; let s = seed + 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#f2ece0'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(70,60,50,.55)'; x.fillStyle = 'rgba(70,60,50,.55)'; x.lineWidth = Math.max(2, W / 400);
  x.fillRect(W * .08, H * .07, W * .45, H * .018); x.globalAlpha = .5; x.fillRect(W * .08, H * .105, W * .3, H * .01); x.globalAlpha = 1;
  const boxes = [];
  for (let i = 0; i < 4 + Math.floor(r() * 3); i++) {
    const bw = W * (.16 + r() * .14), bh = H * (.08 + r() * .08), bx = W * (.08 + r() * (.84 - .3)), by = H * (.2 + r() * .6);
    x.strokeRect(bx, by, bw, bh); boxes.push([bx + bw / 2, by + bh / 2]);
    x.globalAlpha = .35; for (let k = 0; k < 3; k++) x.fillRect(bx + bw * .1, by + bh * (.25 + k * .22), bw * (.5 + r() * .3), Math.max(2, bh * .06)); x.globalAlpha = 1;
  }
  x.setLineDash([W / 120, W / 160]);
  for (let i = 1; i < boxes.length; i++) { x.beginPath(); x.moveTo(...boxes[i - 1]); x.lineTo(...boxes[i]); x.stroke(); }
  x.setLineDash([]);
  return c;
}

/** paper material for a sheet: albedo in sRGB with mipmaps and anisotropy; thin, rough, two-sided */
export function sheetTexture(source, { anisotropy = 8 } = {}) {
  const t = new THREE.Texture(source); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
export function looseSheetMaterial(source, opts = {}) {
  const t = sheetTexture(source, opts);
  return new THREE.MeshPhysicalMaterial({ name: 'loose_sheet', map: t, metalness: 0, roughness: .92, specularIntensity: .3, side: THREE.DoubleSide });
}
