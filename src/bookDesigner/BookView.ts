import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PaperLayers } from './PaperLayers';
import {
  LC, NV, PAPER, ZIPC, holeZ, linesSpec, poseCover, poseLeaves, poseZip, buildState, coverHalfHeights,
  type BookParams, type BookState, type Vec3,
} from './engine';

/* The 3D view of the book designer. Units are centimetres; book space (x across, y up, z along the
 * page height) maps to three.js as (x, y, −z). Built once per «ولّد» and re-posed on every motion value. */

const toThree = (q: Vec3, out: THREE.Vector3) => out.set(q[0], q[1], -q[2]);
const rgb = (c: [number, number, number]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

/** A grid of rows × cols points given a thickness: two faces offset along the surface normal plus the four rims.
 *  This is the add-on's Solidify modifier (offset 0, even thickness).
 *  Rest-state UVs, fixed through every pose:
 *   uv  (channel 0) artwork: u = rest arc length ÷ the whole cover's length, v = rest height ÷ cover height,
 *       so unevenly spaced columns (spine arcs, rounded corners) never stretch the image;
 *   uv1 (channel 1) physical: centimetres, for grain/relief tiles that keep their size on any book size.
 *  Three material groups: the outer face, the inner face (lining) and the rim, each with its own vertices,
 *  so a rim gets its own sharp normals and its UVs run along the edge (length × thickness). */
export type GridRest = { S: number[]; Z: number[][]; height: number };
export class SolidGrid {
  readonly geometry = new THREE.BufferGeometry();
  private readonly mid: THREE.BufferGeometry;
  private readonly position: THREE.BufferAttribute;
  private readonly rimSrc: number[] = [];        // for each rim vertex: the face vertex it copies
  private outerFace: 0 | 1 | -1 = -1;
  constructor(private readonly rows: number, private readonly cols: number, public thickness: number, rest?: GridRest) {
    const n = rows * cols;
    this.mid = new THREE.BufferGeometry();
    this.mid.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.mid.setIndex(gridIndex(rows, cols, 0, false));
    // rims: the four boundary chains, each copied twice (face A side and face B side)
    const chains: number[][] = [
      Array.from({ length: cols }, (_, i) => i),                              // row 0
      Array.from({ length: cols }, (_, i) => (rows - 1) * cols + i),          // last row
      Array.from({ length: rows }, (_, j) => j * cols),                       // column 0 (the front's free edge)
      Array.from({ length: rows }, (_, j) => j * cols + cols - 1),            // last column
    ];
    const rimStart = 2 * n; let rimCount = 0;
    for (const ch of chains) { for (const k of ch) this.rimSrc.push(k); for (const k of ch) this.rimSrc.push(k + n); rimCount += 2 * ch.length; }
    const total = rimStart + rimCount;
    this.position = new THREE.BufferAttribute(new Float32Array(total * 3), 3);
    this.geometry.setAttribute('position', this.position);
    const uv = new Float32Array(total * 2), uv1 = new Float32Array(total * 2);
    const L = rest ? rest.S[cols - 1] || 1 : 1, H = rest?.height || 1;
    const at = (j: number, i: number): [number, number, number, number] => rest
      ? [rest.S[i] / L, .5 + rest.Z[j][i] / H, rest.S[i], rest.Z[j][i]]
      : [i / (cols - 1), 1 - j / (rows - 1), i, j];
    for (let s = 0; s < 2; s++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (s * n + j * cols + i) * 2, q = at(j, i); uv[k] = q[0]; uv[k + 1] = q[1]; uv1[k] = q[2]; uv1[k + 1] = q[3];
    }
    // rim uv: artwork from its boundary point; physical = (length along the edge, across the thickness)
    let r = rimStart;
    for (const ch of chains) {
      const len: number[] = [0];
      for (let c = 1; c < ch.length; c++) { const [, , x0, z0] = at(Math.floor(ch[c - 1] / cols), ch[c - 1] % cols), [, , x1, z1] = at(Math.floor(ch[c] / cols), ch[c] % cols); len.push(len[c - 1] + Math.hypot(x1 - x0, z1 - z0)); }
      for (let side = 0; side < 2; side++) ch.forEach((k, c) => { const q = at(Math.floor(k / cols), k % cols); uv[r * 2] = q[0]; uv[r * 2 + 1] = q[1]; uv1[r * 2] = len[c]; uv1[r * 2 + 1] = side * thickness; r++; });
    }
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    const faceA = gridIndex(rows, cols, 0, false), faceB = gridIndex(rows, cols, n, true), rim: number[] = [];
    r = rimStart;
    chains.forEach((ch, c) => {
      const m = ch.length, flip = c === 0 || c === 3;      // winding so every rim faces outward
      for (let q = 0; q < m - 1; q++) { const a = r + q, b = a + 1, a2 = r + m + q, b2 = a2 + 1; if (flip) rim.push(b, a, a2, b, a2, b2); else rim.push(a, b, b2, a, b2, a2); }
      r += 2 * m;
    });
    this.geometry.setIndex([...faceA, ...faceB, ...rim]);
    this.geometry.addGroup(0, faceA.length, 0); this.geometry.addGroup(faceA.length, faceB.length, 1); this.geometry.addGroup(faceA.length + faceB.length, rim.length, 2);
    this.geometry.userData.raqimSlots = ['outer', 'inner', 'rim'];
  }
  update(points: Vec3[], backColumn = -1) {
    const mid = this.mid.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    points.forEach((q, i) => { toThree(q, v); mid.setXYZ(i, v.x, v.y, v.z); });
    mid.needsUpdate = true; this.mid.computeVertexNormals();
    const nrm = this.mid.attributes.normal as THREE.BufferAttribute, n = points.length, h = this.thickness / 2;
    for (let i = 0; i < n; i++) {
      const x = mid.getX(i), y = mid.getY(i), z = mid.getZ(i), nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
      this.position.setXYZ(i, x + nx * h, y + ny * h, z + nz * h);
      this.position.setXYZ(i + n, x - nx * h, y - ny * h, z - nz * h);
    }
    this.rimSrc.forEach((k, r) => this.position.setXYZ(2 * n + r, this.position.getX(k), this.position.getY(k), this.position.getZ(k)));
    // which face is the outside: the one under the back panel (it lies on the table). Decided once.
    if (this.outerFace < 0 && backColumn >= 0) {
      const k = Math.floor(this.rows / 2) * this.cols + backColumn;
      this.outerFace = this.position.getY(k) <= this.position.getY(k + n) ? 0 : 1;
      const [ga, gb] = this.geometry.groups; ga.materialIndex = this.outerFace === 0 ? 0 : 1; gb.materialIndex = this.outerFace === 0 ? 1 : 0;
    }
    this.position.needsUpdate = true;
    this.geometry.computeVertexNormals(); this.geometry.computeBoundingSphere();
  }
  dispose() { this.geometry.dispose(); this.mid.dispose(); }
}

function gridIndex(rows: number, cols: number, base: number, flip: boolean) {
  const out: number[] = [];
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = base + j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
    if (flip) out.push(a, c, b, a, d, c); else out.push(a, b, c, a, c, d);
  }
  return out;
}

/** Page image = paper colour + the writing lines, drawn from linesSpec (so drawing and data never disagree).
 *  Punched holes are cut out (transparent). */
export function pageTexture(p: BookParams, st?: BookState) {
  const L = linesSpec(p), [Wp, Hp] = L.page_cm, ppc = 40, w = Math.round(Wp * ppc), h = Math.round(Hp * ppc);
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!;
  const css = (c: [number, number, number]) => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;
  g.fillStyle = css(p.paper_color); g.fillRect(0, 0, w, h);
  const th = Math.max(1, Math.round(ppc * .03));
  const hline = (ycm: number, col = css(p.line_color)) => { g.fillStyle = col; g.fillRect(0, Math.round(ycm * ppc - th / 2), w, th); };
  const vline = (xcm: number, col = css(p.line_color)) => { g.fillStyle = col; g.fillRect(Math.round(xcm * ppc - th / 2), 0, th, h); };
  if (L.style === 'lined' || L.style === 'cornell') {
    for (const y of L.lines_y_cm) hline(y);
    const mx = L.margin_x_cm; vline(p.direction === 'rtl' ? Wp - mx : mx, 'rgb(224,115,115)');
  }
  if (L.style === 'grid') {
    for (let y = L.top_cm; y < Hp - L.bottom_cm + 1e-6; y += L.spacing_cm) hline(y);
    for (let x = 0; x < Wp; x += L.spacing_cm) vline(x);
  }
  if (L.style === 'dots') {
    const s = L.spacing_cm, r = Math.max(1, Math.round(ppc * .05)); g.fillStyle = css(p.line_color);
    for (let y = L.top_cm + s; y < Hp - L.bottom_cm; y += s) for (let x = s / 2; x < Wp; x += s) g.fillRect(x * ppc - r, y * ppc - r, 2 * r + 1, 2 * r + 1);
  }
  // The sheet corners are actual geometry now; alpha is reserved for punched holes.
  const nh = p.product === 'BOOK' ? p.ring_holes : 0;
  if (nh) {
    g.globalCompositeOperation = 'destination-out';
    for (const zc of holeZ(nh, Hp)) { g.beginPath(); g.arc(.7 * ppc, (.5 - zc / Hp) * h, .3 * ppc, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

type Built = {
  st: BookState; group: THREE.Group; cover?: SolidGrid; backColumn?: number; sheets: PaperLayers[]; elastic?: THREE.Object3D;
  zip?: { lower: THREE.Mesh; upper: THREE.Mesh; teeth: THREE.Mesh[]; slider: THREE.Mesh; metal: THREE.Material };
  dispose: () => void;
};

export class BookView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, .5, 600);
  private readonly controls: OrbitControls;
  private built?: Built;
  private frame = 0;
  private readonly observer: ResizeObserver;
  coverTexture: THREE.Texture | null = null;
  // three slots on the cover: outside (takes the cover image), lining, rim; each can get its own finish
  private readonly coverMaterial = new THREE.MeshPhysicalMaterial({ roughness: .76, metalness: 0, clearcoat: 0, specularIntensity: .32, side: THREE.DoubleSide });
  private readonly liningMaterial = new THREE.MeshStandardMaterial({ roughness: .6, side: THREE.DoubleSide });
  private readonly rimMaterial = new THREE.MeshStandardMaterial({ roughness: .6, side: THREE.DoubleSide });
  private flat: [number, number] = [1, 1];   // the flat cover's rest size (cm), for fitting the image without stretching
  private readonly paperMaterial = new THREE.MeshPhysicalMaterial({ roughness: .94, metalness: 0, specularIntensity: .22, side: THREE.DoubleSide, alphaTest: .5 });
  private readonly paperEdgeMaterial = new THREE.MeshPhysicalMaterial({ roughness: .98, metalness: 0, specularIntensity: .16, side: THREE.DoubleSide });

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    this.scene.background = new THREE.Color('#ece6dc');
    this.scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a68, .65));
    const key = new THREE.DirectionalLight(0xfff1de, 1.65); key.position.set(-30, 60, 40); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 });
    key.shadow.bias = -.0004; this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xdfe8ff, .35); rim.position.set(40, 20, -40); this.scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: .18 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.01; floor.receiveShadow = true; this.scene.add(floor);
    this.camera.position.set(-28, 42, 46);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.target.set(0, 1, 0);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host);
    this.resize();
    const loop = () => { this.frame = requestAnimationFrame(loop); this.controls.update(); this.renderer.render(this.scene, this.camera); };
    loop();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  setCoverTexture(texture: THREE.Texture | null) {
    this.coverTexture?.dispose(); this.coverTexture = texture;
    this.coverMaterial.map = texture; this.fitCover(); this.coverMaterial.needsUpdate = true;
  }

  /** the image covers the flat cover at its own aspect ratio, centred (no stretching) */
  private fitCover() {
    const t = this.coverTexture, img = t?.image as { width?: number; height?: number } | undefined;
    if (!t || !img?.width || !img.height) return;
    const ia = img.width / img.height, ca = this.flat[0] / this.flat[1];
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    if (ia > ca) t.repeat.set(ca / ia, 1); else t.repeat.set(1, ia / ca);
    t.offset.set((1 - t.repeat.x) / 2, (1 - t.repeat.y) / 2); t.needsUpdate = true;
  }

  /** «ولّد»: rebuild every part from the settings, then pose it. */
  build(p: BookParams, frame = false) {
    const first = !this.built;
    this.built?.dispose();
    const st = buildState(p), group = new THREE.Group(), disposers: (() => void)[] = [];
    this.coverMaterial.color = this.coverTexture ? new THREE.Color('#ffffff') : rgb(p.cover_color);
    this.liningMaterial.color = rgb(p.cover_color); this.rimMaterial.color = rgb(p.cover_color);
    this.coverMaterial.roughness = p.cover_type === 'board' || p.cover_type === 'paper' ? .88 : p.cover_type === 'cloth' ? .92 : .76;
    const page = pageTexture(p, st); this.paperMaterial.map?.dispose(); this.paperMaterial.map = page; this.paperMaterial.needsUpdate = true;
    this.paperEdgeMaterial.color.copy(rgb(p.paper_color)).multiplyScalar(.92);
    const metalOf = (c: [number, number, number], rough = .3) => { const m = new THREE.MeshStandardMaterial({ color: rgb(c), metalness: .9, roughness: rough }); disposers.push(() => m.dispose()); return m; };
    const built: Built = { st, group, sheets: [], dispose: () => { group.removeFromParent(); group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); disposers.forEach(d => d()); } };
    if (st.kind === 'book') {
      const G = st.G!;
      const half = coverHalfHeights(st);
      const Z = Array.from({ length: NV }, (_, j) => half.map(hh => (1 - 2 * j / (NV - 1)) * hh));
      built.cover = new SolidGrid(NV, st.P.length, G.t, { S: st.S, Z, height: G.coverH });
      this.flat = [st.S[st.S.length - 1], G.coverH]; this.fitCover();
      const i0 = st.P.findIndex(q => Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6);
      built.backColumn = Math.round((i0 + st.T.lastIndexOf('back')) / 2);
      const cover = new THREE.Mesh(built.cover.geometry, [this.coverMaterial, this.liningMaterial, this.rimMaterial]); cover.castShadow = cover.receiveShadow = true; group.add(cover);
      if (st.holes) { // one D-ring through each punched hole, riveted in the back panel
        const wire = metalOf([.75, .75, .77], .25), Dw = st.ringR, hx = st.x0 + .7, y0 = G.t / 2, y1 = st.yb + st.Tb + .25, rc = Dw / 2, xl = hx - Dw;
        const path: [number, number][] = [[hx, y0], [hx, y1 - rc]];
        for (let a = 1; a <= 16; a++) path.push([hx - rc + rc * Math.cos(a * Math.PI / 16), y1 - rc + rc * Math.sin(a * Math.PI / 16)]);
        path.push([xl, y0]);
        for (const zc of holeZ(st.holes, st.Hh)) {
          const curve = new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(st.sx * x, y, -zc)), true, 'catmullrom', 0);
          const ring = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, .07, 6, true), wire); ring.castShadow = true; group.add(ring);
        }
      }
      if (p.spine_type === 'zip') {
        const metal = metalOf(ZIPC[p.zip_metal]), tape = new THREE.MeshStandardMaterial({ color: '#080807', roughness: .85, side: THREE.DoubleSide });
        disposers.push(() => tape.dispose());
        const lower = new THREE.Mesh(new THREE.BufferGeometry(), tape), upper = new THREE.Mesh(new THREE.BufferGeometry(), tape);
        const slider = new THREE.Mesh(new THREE.BoxGeometry(1.6, .6, 1), metal); slider.castShadow = true;
        group.add(lower, upper, slider);
        built.zip = { lower, upper, teeth: [], slider, metal };
      }
      if (p.closure === 'elastic') {
        const xs = st.P.map(q => q[0]), ys = st.P.map(q => q[1]);
        const rx = (Math.max(...xs) - Math.min(...xs) + 2 * G.t) / 2, ry = (Math.max(...ys) + 2 * G.t) / 2;
        const cx = st.sx * (Math.max(...xs) + Math.min(...xs)) / 2, cy = Math.max(...ys) / 2 + G.t / 2;
        const curve = new THREE.EllipseCurve(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
        const pts = curve.getPoints(64).map(v => new THREE.Vector3(cx + v.x, cy + v.y, 0));
        const mat = new THREE.MeshStandardMaterial({ color: rgb([.54, .29, .16]), roughness: .6 }); disposers.push(() => mat.dispose());
        const el = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, .13, 6, true), mat);
        el.castShadow = true; group.add(el); built.elastic = el;
      }
    } else {
      const [Wp, Hp] = PAPER[p.paper];
      if (p.product === 'CAL' || p.binding !== 'none') {
        if (st.t > 0) {
          const board = new THREE.Mesh(new THREE.BoxGeometry(Wp, st.t, Hp), this.coverMaterial);
          board.position.set(0, st.t / 2, Hp / 2); board.castShadow = board.receiveShadow = true; group.add(board);
        }
        if (p.binding === 'spiral') {
          const wire = metalOf([.75, .75, .77], .25), k = Math.max(2, Math.floor(Wp / .85));
          for (let i = 0; i < k; i++) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(st.Tb / 2 + .5, .06, 6, 24), wire);
            ring.rotation.y = Math.PI / 2; ring.position.set(-Wp / 2 + (i + .5) * Wp / k, st.t + st.Tb / 2, .6); group.add(ring);
          }
        }
      }
    }
    // Every requested sheet is a closed thin solid; only the turning sheet needs the full grid.
    const n = st.n, thickness = Math.max(.000001, Math.min(st.c, st.ce) * .82);
    const mats = [this.paperMaterial, this.paperEdgeMaterial];
    if (n > 1) built.sheets.push(new PaperLayers(n - 1, 5, 16, st.W, st.Hh, thickness, mats));
    built.sheets.push(new PaperLayers(1, NV, LC, st.W, st.Hh, thickness, mats));
    for (const batch of built.sheets) group.add(batch.mesh);
    this.scene.add(group);
    this.built = built;
    this.pose(p);
    if (first || frame) this.frameBook();
  }

  /** Re-pose for the motion values (open, zipper, flap, page position). */
  pose(p: BookParams) {
    const b = this.built; if (!b) return;
    const st = b.st;
    let openOk = true;
    if (st.kind === 'book' && b.cover) {
      const c = poseCover(p, st); b.cover.update(c.points, b.backColumn ?? -1); openOk = c.open > .97;
      if (b.elastic) b.elastic.visible = c.open <= .02;
      if (b.zip) {
        const z = poseZip(p, st, c.rows);
        ribbon(b.zip.lower.geometry, z.lower.a, z.lower.b); ribbon(b.zip.upper.geometry, z.upper.a, z.upper.b);
        for (const m of b.zip.teeth) { m.removeFromParent(); m.geometry.dispose(); }
        b.zip.teeth = [z.teethLower, z.teethUpper].map(line => {
          const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map(q => toThree(q, new THREE.Vector3()))), 96, .18, 5, false), b.zip!.metal);
          b.group.add(m); return m;
        });
        toThree(z.slider, b.zip.slider.position);
      }
    }
    const leaves = poseLeaves(p, st, openOk);
    const active = Math.max(0, st.n - 1 - Math.floor((openOk ? p.page_pos : 0) * st.n));
    if (st.n > 1) b.sheets[0].update(leaves, Array.from({ length: st.n }, (_, i) => i).filter(i => i !== active));
    b.sheets[b.sheets.length - 1].update(leaves, [active]);
  }

  private frameBook() {
    const box = new THREE.Box3().setFromObject(this.built!.group), size = box.getSize(new THREE.Vector3()).length();
    const center = box.getCenter(new THREE.Vector3());
    this.controls.target.copy(center);
    const dir = new THREE.Vector3(-.50, .90, 1.0).normalize();
    this.camera.position.copy(center).addScaledVector(dir, Math.max(20, size * 1.6));
  }

  /** A still of the view, for downloading. */
  snapshot() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }

  /** The book as a .glb file (for Blender). */
  async exportGlb(): Promise<Blob> {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const result = await new GLTFExporter().parseAsync(this.built!.group, { binary: true });
    return new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
  }

  dispose() {
    cancelAnimationFrame(this.frame); this.observer.disconnect(); (this.controls as unknown as { dispose?: () => void }).dispose?.();
    this.built?.dispose(); this.coverMaterial.dispose(); this.liningMaterial.dispose(); this.rimMaterial.dispose(); this.paperMaterial.map?.dispose(); this.paperMaterial.dispose(); this.paperEdgeMaterial.dispose();
    this.coverTexture?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
  }
}

/** A strip between two lines of points (the zipper tapes). */
function ribbon(geometry: THREE.BufferGeometry, A: Vec3[], B: Vec3[]) {
  const pos = new Float32Array(A.length * 2 * 3), v = new THREE.Vector3();
  A.forEach((a, i) => { toThree(a, v); pos.set([v.x, v.y, v.z], i * 6); toThree(B[i], v); pos.set([v.x, v.y, v.z], i * 6 + 3); });
  const index: number[] = [];
  for (let i = 0; i < A.length - 1; i++) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
}
