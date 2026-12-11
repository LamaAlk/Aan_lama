/* «مسطور» — the pure pipeline (Lama's reference: «حلول وممنوعات لتهيئة مثالية للمشروع»), in plain three.js.
 *
 * Textures: texel density 2× — each managed texture is rebuilt at twice the pixels its object covers on screen
 *   (500 × 500 px on screen → 1000 × 1000), from the untouched original, with createImageBitmap(resizeQuality 'high')
 *   into a CanvasTexture, raw RGBA8 / sRGB, the original's aspect ratio, any size (no power-of-two clamp).
 *   Mipmaps on, LinearMipmapLinear, the GPU's maximum anisotropy. The previous level is disposed at once.
 * Storage: uploads are kept lossless (PNG) in the browser's IndexedDB; the encoding runs in a Web Worker.
 * Relief maps: 16-bit PNG decoded here byte for byte (the browser's own decoder drops it to 8 bits), kept in
 *   half float, linear (NoColorSpace).
 * Models: .glb with Meshopt only (exact positions); no Draco, no Basis / KTX2; every piece stays its own object.
 * Threads: 6-sided tubes (never THREE.Line).
 * Not here, on purpose: FXAA, adaptive resolution, Decimate, JPG or 8-bit normal maps. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/* ───────── texel density 2× ───────── */
const _box = new THREE.Box3(), _v = new THREE.Vector3();
/** pixels the object covers on screen (its bounds projected), or 0 when it is out of view */
export function screenArea(object, camera, renderer) {
  _box.setFromObject(object); if (_box.isEmpty()) return { w: 0, h: 0 };
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, front = false;
  for (let i = 0; i < 8; i++) {
    _v.set(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z).project(camera);
    if (_v.z < 1) front = true;
    x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
  }
  if (!front) return { w: 0, h: 0 };
  const cx = v => THREE.MathUtils.clamp(v, -1, 1);
  return { w: (cx(x1) - cx(x0)) / 2 * size.x, h: (cx(y1) - cx(y0)) / 2 * size.y };
}

/* Lama's resolution rule (10 Dec): an element that covers less than 30 % of the screen shows its image at 1000 px at
 * most; once it covers about 30 % it shows the image at its full original resolution. So the table and the board show
 * in full, papers and notes by how near they are. A little hysteresis (full from 30 %, back to 1000 px under 25 %) keeps
 * it from flickering at the edge. */
export const LOD_CAP = 1000, LOD_FULL = .30, LOD_BACK = .25;
/** true = full resolution, false = capped, null = out of view; remembers its state on `memo` */
export function coverageLevel(memo, object, camera, renderer) {
  const { w, h } = screenArea(object, camera, renderer); if (!w || !h) return null;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2()), cover = (w * h) / (size.x * size.y);
  memo.full = memo.full ? cover >= LOD_BACK : cover >= LOD_FULL;
  return memo.full;
}
export class TexelManager {
  constructor(renderer) { this.renderer = renderer; this.items = new Set(); this.maxAniso = renderer.capabilities.getMaxAnisotropy(); this.maxSize = renderer.capabilities.maxTextureSize; }
  /** manage material[slot] of `mesh` from `source` (an image, canvas, ImageBitmap or Blob); colour maps in sRGB */
  add(mesh, material, slot, source, { color = true } = {}) {
    const item = { mesh, material, slot, source, color, size: 0, busy: false, bitmap: null };
    this.items.add(item); return () => { this.items.delete(item); material[slot]?.dispose(); material[slot] = null; material.needsUpdate = true; };
  }
  /** call every frame; rebuilds a texture only when its needed size changes by more than a quarter */
  update(camera) {
    for (const it of this.items) {
      if (it.busy) continue;
      const full = coverageLevel(it, it.mesh, camera, this.renderer); if (full === null) continue;
      const want = full ? this.maxSize : LOD_CAP;   // never above the original either way (#build)
      if (it.want === want) continue;
      it.want = want; it.busy = true; this.#build(it, want).finally(() => { it.busy = false; });
    }
  }
  async #build(it, longSide) {
    if (!it.bitmap) it.bitmap = await createImageBitmap(it.source);   // the original, untouched
    const sw = it.bitmap.width, sh = it.bitmap.height, k = Math.min(1, longSide / Math.max(sw, sh));   // never above the original
    const tw = Math.max(1, Math.round(sw * k)), th = Math.max(1, Math.round(sh * k));
    const level = k === 1 ? it.bitmap : await createImageBitmap(it.bitmap, { resizeWidth: tw, resizeHeight: th, resizeQuality: 'high' });
    const canvas = document.createElement('canvas'); canvas.width = tw; canvas.height = th;
    canvas.getContext('2d').drawImage(level, 0, 0); if (level !== it.bitmap) level.close();
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = it.color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = this.maxAniso;
    const old = it.material[it.slot]; if (old) { t.wrapS = old.wrapS; t.wrapT = old.wrapT; t.repeat.copy(old.repeat); t.offset.copy(old.offset); t.rotation = old.rotation; }
    it.material[it.slot] = t; it.material.needsUpdate = true; old?.dispose();   // the previous level leaves the GPU now
    it.size = Math.max(tw, th);
    this.onChange?.();
  }
}

/* ───────── lossless storage (IndexedDB, PNG encoded in a worker) ───────── */
const DB = 'mas6or-textures', STORE = 'files';
const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
let worker;
function encoder() {
  worker ??= new Worker(URL.createObjectURL(new Blob([`onmessage = async e => {
    const { id, bitmap } = e.data, c = new OffscreenCanvas(bitmap.width, bitmap.height);
    c.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close();
    postMessage({ id, blob: await c.convertToBlob({ type: 'image/png' }) });
  };`], { type: 'text/javascript' })));
  return worker;
}
let nextId = 0;
/** keep an uploaded image lossless: PNG made in a worker, stored under `key` */
export async function saveLossless(key, source) {
  const bitmap = await createImageBitmap(source), id = ++nextId, w = encoder();
  const blob = await new Promise(ok => { const on = e => { if (e.data.id === id) { w.removeEventListener('message', on); ok(e.data.blob); } }; w.addEventListener('message', on); w.postMessage({ id, bitmap }, [bitmap]); });
  await tx('readwrite', s => s.put(blob, key)); return blob;
}
export const loadLossless = key => tx('readonly', s => s.get(key));
export const forgetLossless = key => tx('readwrite', s => s.delete(key));
/** any file (a .glb from her device, a generated book) kept in this browser only */
export const putFile = (key, blob) => tx('readwrite', s => s.put(blob, key));
export const getFile = key => tx('readonly', s => s.get(key));
export const dropFile = key => tx('readwrite', s => s.delete(key));
export const fileKeys = async (prefix = '') => (await tx('readonly', s => s.getAllKeys())).filter(k => String(k).startsWith(prefix)).sort();

/* ───────── 16-bit relief maps ───────── */
async function inflate(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
/** decode a PNG keeping all 16 bits: { width, height, channels, data: Uint16Array (0…65535) } */
export async function decodePNG16(buffer) {
  const v = new DataView(buffer), u8 = new Uint8Array(buffer); let o = 8, width, height, depth, type; const idat = [];
  while (o < u8.length) {
    const len = v.getUint32(o), name = String.fromCharCode(...u8.subarray(o + 4, o + 8));
    if (name === 'IHDR') { width = v.getUint32(o + 8); height = v.getUint32(o + 12); depth = u8[o + 16]; type = u8[o + 17]; if (u8[o + 20]) throw new Error('interlaced PNG'); }
    else if (name === 'IDAT') idat.push(u8.subarray(o + 8, o + 8 + len)); else if (name === 'IEND') break;
    o += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[type]; if (!channels) throw new Error('palette PNG');
  const bpp = channels * depth / 8, stride = width * bpp, raw = await inflate(new Uint8Array(await new Blob(idat).arrayBuffer()));
  const px = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride, prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[prev + x] : 0, c = x >= bpp && y ? px[prev + x - bpp] : 0, r = raw[src + x];
      let p;
      if (f === 0) p = r; else if (f === 1) p = r + a; else if (f === 2) p = r + b; else if (f === 3) p = r + ((a + b) >> 1);
      else { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); p = r + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      px[row + x] = p & 255;
    }
  }
  const data = new Uint16Array(width * height * channels);
  if (depth === 16) for (let i = 0; i < data.length; i++) data[i] = px[2 * i] << 8 | px[2 * i + 1];
  else if (depth === 8) for (let i = 0; i < data.length; i++) data[i] = px[i] * 257;
  else throw new Error(`PNG depth ${depth}`);
  return { width, height, channels, depth, data };
}
/** a 16-bit PNG relief map (normal / bump / roughness) as a linear half-float texture, mipmapped, max anisotropy */
export async function loadRelief16(url, renderer) {
  const png = await decodePNG16(await (await fetch(url)).arrayBuffer());
  const n = png.width * png.height, out = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const ch = k < png.channels ? k : (k === 3 ? -1 : 0);
    out[i * 4 + k] = THREE.DataUtils.toHalfFloat(ch < 0 ? 1 : png.data[i * png.channels + (png.channels < 3 ? 0 : ch)] / 65535);
  }
  const t = new THREE.DataTexture(out, png.width, png.height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  t.userData.bits = png.depth; return t;
}

/* ───────── models ───────── */
let gltf;
/** a .glb from Blender / Cinema 4D: Meshopt only; every piece stays separate so the camera can cull it */
export async function loadGlb(url) {
  gltf ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await gltf.loadAsync(url);
  scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = true; } });
  return scene;
}

/** a sealed model from the site's storage (the Blender add-on's .m6): unsealed here, in memory, never as a file */
const SEAL_SALT = 0x6D617336;
export async function loadSealedGlb(url) {
  const buf = await (await fetch(url)).arrayBuffer(), head = new Uint8Array(buf, 0, 4);
  if (String.fromCharCode(...head) !== 'M6S1') throw new Error('not a Mas6or file');
  const dv = new DataView(buf), n = dv.getUint32(4, true), seed = (dv.getUint32(8, true) ^ SEAL_SALT) >>> 0;
  const w = new Uint32Array(buf, 12, (buf.byteLength - 12) >> 2);
  for (let i = 0; i < w.length; i++) {
    let h = (i ^ seed) >>> 0;
    h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
    w[i] ^= h;
  }
  gltf ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await gltf.parseAsync(buf.slice(12, 12 + n), '');
  w.fill(0);   // the unsealed bytes do not stay around
  scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = true; } });
  return scene;
}

/* ───────── threads ───────── */
/** a thread (the red strings on the board) as a 6-sided tube, which the path tracer and shadows both see */
export function thread(points, { radius = .004, color = 0xb3121b, segments = 64 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => p.isVector3 ? p : new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 6, false), new THREE.MeshPhysicalMaterial({ color, roughness: .7, sheen: .4 }));
  m.castShadow = m.receiveShadow = true; return m;
}
