import * as THREE from 'three';
import { FRUITS, growth, SAPLING, TREE_FULL } from './dhikrTree';

/* شجرة الذكر ثلاثية الأبعاد. الهيكل المكتمل يُبنى مرة واحدة ببذرة عشوائية ثابتة، ثم يُحسب شكله
   عند أي عدد: الأغصان تطول وتغلظ، والأوراق تتفتح، ثم الأزهار، ثم ثمرة لكل مئة. */

export interface DhikrTreeScene { set(n: number): void; dispose(): void }

const V = THREE.Vector3;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 2.4;

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Branch {
  parent: Branch | null;
  at: number;
  dir: THREE.Vector3;
  bend: THREE.Vector3;
  /** تعرّج الجذع والأفرع */
  wave: THREE.Vector3;
  len: number;
  rad: number;
  birth: number;
  span: number;
  depth: number;
  // عند النمو الحالي
  from: THREE.Vector3;
  size: number;
}
interface Leaf { on: Branch; at: number; off: THREE.Vector3; turn: THREE.Quaternion; size: number; birth: number; gone: number }

const ROOT_SPAN = 0.92;

function pointOn(b: Branch, t: number, out: THREE.Vector3) {
  const l = b.len * b.size;
  return out.copy(b.from).addScaledVector(b.dir, l * t).addScaledVector(b.bend, l * t * t).addScaledVector(b.wave, l * Math.sin(t * 4.6));
}
function tangentOf(b: Branch, t: number, out: THREE.Vector3) {
  return out.copy(b.dir).addScaledVector(b.bend, 2 * t).addScaledVector(b.wave, 4.6 * Math.cos(t * 4.6)).normalize();
}

const up3 = new V(0, 1, 0);

function growSkeleton(rnd: () => number): Branch[] {
  const all: Branch[] = [];
  const add = (b: Omit<Branch, 'from' | 'size'>) => { const x = { ...b, from: new V(), size: 0 }; all.push(x); return x; };
  const none = new V();
  const trunk = add({ parent: null, at: 0, dir: new V(0.1, 1, 0.04).normalize(), bend: new V(-0.16, 0, 0.06), wave: new V(0.1, 0, -0.05), len: 1.95, rad: 0.27, birth: -0.06, span: 0.8, depth: 0 });
  const tangent = (b: Branch, t: number) => tangentOf(b, t, new V());
  const side = (axis: THREE.Vector3, turn: number, open: number) => {
    const u = new V(Math.cos(turn), 0, Math.sin(turn));
    u.addScaledVector(axis, -u.dot(axis)).normalize();
    return axis.clone().multiplyScalar(Math.cos(open)).addScaledVector(u, Math.sin(open)).normalize();
  };
  // ثمانية أفرع طويلة؛ في طرف كل فرع تاج مستقل يتجه إلى أعلى كأنه شجرة
  const N1 = 8;
  for (let i = 0; i < N1; i++) {
    const k = i / (N1 - 1), top = i === N1 - 1, at = top ? 1 : 0.4 + 0.58 * k, turn = i * 2.399 + 0.5, open = top ? 0.2 : 1.4 - 0.45 * k;
    const b1 = add({
      parent: trunk, at, dir: side(up3, turn, open), bend: new V(0, top ? 0 : 0.1 + 0.08 * rnd(), 0),
      wave: new V(Math.sin(turn) * 0.05, 0.045, -Math.cos(turn) * 0.05),
      len: top ? 0.62 : 2.75 - 1.15 * k + rnd() * 0.12, rad: 0.11 - 0.035 * k, birth: 0.09 + 0.2 * k, span: 0.4, depth: 1,
    });
    const n2 = 8;
    for (let j = 0; j < n2; j++) {
      const last = j === n2 - 1, a2 = last ? 1 : 0.86 + 0.14 * (j / (n2 - 2));
      const b2 = add({
        parent: b1, at: a2, dir: side(up3, j * 2.399 + rnd() * 0.5, last ? 0.05 : 0.5 + 0.85 * ((j * 5) % 7) / 6), bend: new V(0, 0.1 + rnd() * 0.12, 0), wave: none,
        len: (last ? 0.5 : 0.36 + rnd() * 0.12) * (top ? 1.15 : 1), rad: 0.027, birth: b1.birth + 0.05 + 0.012 * j, span: 0.3, depth: 2,
      });
      for (let q = 0; q < 3; q++) {
        const a3 = q === 2 ? 1 : 0.5 + 0.28 * q;
        add({
          parent: b2, at: a3, dir: side(tangent(b2, a3), q * 2.4 + rnd() * 2, q === 2 ? 0.25 : 0.85 + rnd() * 0.35), bend: new V((rnd() - 0.5) * 0.3, rnd() * 0.12, (rnd() - 0.5) * 0.3), wave: none,
          len: 0.2 + rnd() * 0.1, rad: 0.011, birth: b2.birth + 0.05 + 0.04 * q, span: 0.24, depth: 3,
        });
      }
    }
  }
  return all;
}

/** ورقة منحنية على طولها، قاعدتها عند الأصل */
function leafGeometry() {
  const pos: number[] = [], idx: number[] = [], rows = [[0, 0.03, 0], [0.32, 0.25, 0.05], [0.68, 0.2, 0.04], [1, 0, -0.08]];
  rows.forEach(([y, w, z]) => pos.push(-w, y, z + w * 0.32, 0, y, z, w, y, z + w * 0.32));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** زهرة بخمس بتلات ملوّنة من قلبها إلى أطرافها */
function blossomGeometry() {
  const pos: number[] = [], col: number[] = [], heart = new THREE.Color('#e88a4a'), mid = new THREE.Color('#f7b6c8'), rim = new THREE.Color('#fff3f5');
  const put = (x: number, y: number, z: number, c: THREE.Color) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2, at = (r: number, da: number, y: number, c: THREE.Color) => put(Math.cos(a + da) * r, y, Math.sin(a + da) * r, c);
    at(0, 0, 0.05, heart); at(0.6, 0.5, 0.16, mid); at(0.6, -0.5, 0.16, mid);
    at(0.6, 0.5, 0.16, mid); at(1, 0.24, 0.3, rim); at(0.6, -0.5, 0.16, mid);
    at(1, 0.24, 0.3, rim); at(1, -0.24, 0.3, rim); at(0.6, -0.5, 0.16, mid);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** رمانة: كرة وتاج صغير أسفلها، ومعلّقة من الأصل */
function fruitGeometry() {
  const line: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 0.93; line.push(new THREE.Vector2(Math.sin(a), -1.08 + Math.cos(a) * 1)); }
  line.push(new THREE.Vector2(0.2, -2.2), new THREE.Vector2(0.36, -2.42), new THREE.Vector2(0.12, -2.24));
  const g = new THREE.LatheGeometry(line.reverse(), 14);
  return g;
}

export function createDhikrTree(canvas: HTMLCanvasElement, start: number, dark: () => boolean): DhikrTreeScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const sky = new THREE.HemisphereLight('#ffffff', '#b9c48f', 1.9);
  const sun = new THREE.DirectionalLight('#ffe2a8', 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3.4, near: 1, far: 14 });
  scene.add(sky, sun);

  const rnd = random(114);
  const branches = growSkeleton(rnd);
  const tree = new THREE.Group();
  scene.add(tree);

  // ---- الجذع والأغصان: شبكة واحدة تُعاد حسابها عند النمو
  const RINGS = [16, 11, 4, 3], SIDES = [14, 8, 5, 4];
  let verts = 0;
  const idx: number[] = [];
  branches.forEach((b) => {
    const n = RINGS[b.depth], m = SIDES[b.depth];
    for (let r = 0; r < n - 1; r++) for (let s = 0; s < m; s++) {
      const a = verts + r * m + s, c = verts + r * m + ((s + 1) % m);
      idx.push(a, a + m, c, c, a + m, c + m);
    }
    verts += n * m;
  });
  const bark = new THREE.BufferGeometry();
  const bPos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3), bNor = new THREE.BufferAttribute(new Float32Array(verts * 3), 3), bCol = new THREE.BufferAttribute(new Float32Array(verts * 3), 3);
  bark.setAttribute('position', bPos); bark.setAttribute('normal', bNor); bark.setAttribute('color', bCol);
  bark.setIndex(idx);
  const barkMesh = new THREE.Mesh(bark, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  barkMesh.castShadow = barkMesh.receiveShadow = true;
  barkMesh.frustumCulled = false;
  tree.add(barkMesh);

  // ---- الأوراق
  const leaves: Leaf[] = [];
  const up = new V(0, 1, 0);
  const aim = (d: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(up, d.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * Math.PI * 2));
  const any = () => new V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
  const trunk = branches[0];
  // ورقتا النبتة ثم أوراق الساق الأولى، وتذبل حين تكبر الشجرة
  for (const s of [1, -1]) leaves.push({ on: trunk, at: 0.97, off: new V(), turn: new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), s * -1.0), size: 0.3, birth: 0.0, gone: 0.36 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399;
    leaves.push({ on: trunk, at: 0.42 + 0.06 * i, off: new V(), turn: aim(new V(Math.cos(a), 0.75, Math.sin(a))), size: 0.24, birth: 0.035 + 0.02 * i, gone: 0.46 + 0.02 * i });
  }
  branches.forEach((b) => {
    const n = [0, 0, 13, 15][b.depth];
    for (let i = 0; i < n; i++) {
      const at = b.depth === 3 ? (i + 1) / n : 0.35 + 0.65 * ((i + 1) / n);
      leaves.push({
        on: b, at, off: any().multiplyScalar(b.depth === 3 ? 0.07 : 0.03), turn: aim(b.dir.clone().multiplyScalar(0.5).add(any().multiplyScalar(1.05)).add(new V(0, 0.15, 0))),
        size: 0.15 + rnd() * 0.08, birth: Math.min(0.93, b.birth + 0.02 + 0.05 * at + rnd() ** 2 * 0.24), gone: 9,
      });
    }
  });
  const wind = { value: 0 };
  const sway = (m: THREE.Material) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = wind;
      sh.vertexShader = `uniform float uWind;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 at = instanceMatrix[3].xyz; float w = sin(uWind * 1.5 + at.x * 1.9 + at.y * 1.3) * 0.5 + sin(uWind * 2.7 + at.z * 3.1) * 0.3;
          transformed.x += w * 0.16 * position.y; transformed.z += w * 0.1 * position.y; }
        #endif`);
    };
    return m;
  };
  const leafMat = sway(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62 }));
  const leafMesh = new THREE.InstancedMesh(leafGeometry(), leafMat, leaves.length);
  leafMesh.castShadow = leafMesh.receiveShadow = true;
  leafMesh.frustumCulled = false;
  const tint = new THREE.Color(), GREENS = ['#5f9a3c', '#74ad42', '#4c8739', '#8cbd52', '#3f7736'];
  leaves.forEach((l, i) => leafMesh.setColorAt(i, tint.set(i < 11 ? '#8fcb52' : GREENS[Math.floor(rnd() * GREENS.length)]).offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.05)));
  tree.add(leafMesh);

  // ---- مواضع الأزهار والثمار: أطراف الأغصان، كل موضع هو الأبعد عن سابقيه
  const evalAt = (g: number) => branches.forEach((b) => {
    b.size = b.parent ? easeOut((g - b.birth) / b.span) * (b.depth === 1 ? 0.22 + 0.18 * smooth(g / 0.5) + 0.6 * smooth((g - 0.42) / 0.58) : 0.55 + 0.45 * smooth(g / 0.8)) : 0.075 + 0.925 * smooth((g - b.birth) / b.span) ** 0.72;
    if (b.parent) pointOn(b.parent, b.at, b.from); else b.from.set(0, 0, 0);
  });
  evalAt(1);
  const tips = branches.filter((b) => b.depth === 3).map((b) => ({ b, p: pointOn(b, 1, new V()) })).filter(({ p }) => Math.hypot(p.x, p.z) > 0.45);
  const picked: typeof tips = [tips.reduce((a, t) => (t.p.z + t.p.y * 0.2 > a.p.z + a.p.y * 0.2 ? t : a))];
  while (picked.length < FRUITS) {
    let best = tips[0], far = -1;
    for (const t of tips) { const d = Math.min(...picked.map((q) => q.p.distanceToSquared(t.p))); if (d > far) { far = d; best = t; } }
    picked.push(best);
  }
  const blossomMesh = new THREE.InstancedMesh(blossomGeometry(), sway(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: '#5a2a35', emissiveIntensity: 0.35 })), FRUITS * 2);
  blossomMesh.frustumCulled = false;
  const blossomTurn = Array.from({ length: FRUITS * 2 }, (_, i) => { const p = picked[i % FRUITS].p; return aim(new V(p.x, 0.5 + rnd() * 0.6, p.z).add(any().multiplyScalar(0.5))); });
  const blossomOff = Array.from({ length: FRUITS * 2 }, (_, i) => (i < FRUITS ? new V() : any().multiplyScalar(0.16)));
  const fruitMesh = new THREE.InstancedMesh(fruitGeometry(), new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3 }), FRUITS);
  fruitMesh.castShadow = fruitMesh.receiveShadow = true;
  fruitMesh.frustumCulled = false;
  picked.forEach((_, i) => fruitMesh.setColorAt(i, tint.set('#8fae3c')));
  tree.add(blossomMesh, fruitMesh);

  // ---- الأرض والعشب وزهور الأرض
  const ground = new THREE.Group();
  const HILL = 16;
  const soil = new THREE.Mesh(new THREE.SphereGeometry(HILL, 96, 48, 0, Math.PI * 2, 0, 0.8), new THREE.MeshStandardMaterial({ color: '#8cab50', roughness: 1 }));
  soil.position.y = -HILL - 0.01;
  soil.receiveShadow = true;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a5636', roughness: 1 }));
  earth.scale.y = 0.2;
  earth.position.y = -0.02;
  earth.receiveShadow = true;
  const blade = new THREE.ConeGeometry(0.014, 0.17, 3); blade.translate(0, 0.08, 0);
  const GRASS = 1000, MEADOW = 90;
  const grass = new THREE.InstancedMesh(blade, sway(new THREE.MeshStandardMaterial({ roughness: 0.9 })), GRASS);
  const spots = Array.from({ length: GRASS + MEADOW }, () => { const r = 0.5 + 4.2 * rnd() ** 0.85, a = rnd() * Math.PI * 2; return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: Math.sqrt(HILL * HILL - r * r) - HILL, k: 0.6 + rnd() * 0.8, lean: (rnd() - 0.5) * 0.7, turn: rnd() * 6.3 }; });
  for (let i = 0; i < GRASS; i++) grass.setColorAt(i, tint.set(GREENS[i % 5]));
  const meadow = new THREE.InstancedMesh(blossomGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), MEADOW);
  for (let i = 0; i < MEADOW; i++) meadow.setColorAt(i, tint.set(['#ffffff', '#ffe08a', '#d8c4ff'][i % 3]));
  const seed = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshStandardMaterial({ color: '#a8723c', roughness: 0.5 }));
  seed.scale.set(0.8, 1.2, 0.8);
  seed.castShadow = true;
  [grass, meadow].forEach((m) => { m.frustumCulled = false; });
  ground.add(soil, earth, grass, meadow, seed);
  scene.add(ground);

  // ---- الفراشات
  const wing = new THREE.CircleGeometry(0.05, 12); wing.scale(1, 1.3, 1); wing.translate(0.05, 0.012, 0); wing.rotateX(-Math.PI / 2);
  const flies = ['#f2a03d', '#7aa7e8', '#f4d35e', '#e07a9b'].map((c, i) => {
    const m = new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.7 });
    const g = new THREE.Group(), l = new THREE.Mesh(wing, m), r = new THREE.Mesh(wing, m), rs = new THREE.Group();
    rs.add(r); rs.scale.x = -1; g.add(l, rs);
    scene.add(g);
    return { g, l, r, from: 0.5 + 0.13 * i, i };
  });

  // ---- بريق المراحل: ذرات ضوء تصعد عند كل مئة
  const SPARKS = 90, sparkLife = new Float32Array(SPARKS).fill(9), sparkAt = Array.from({ length: SPARKS }, () => ({ p: new V(), v: new V() }));
  const sparkGeo = new THREE.BufferGeometry(), sparkPos = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3), sparkCol = new THREE.BufferAttribute(new Float32Array(SPARKS * 4), 4);
  sparkGeo.setAttribute('position', sparkPos); sparkGeo.setAttribute('color', sparkCol);
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const pen = dot.getContext('2d');
  if (pen) { const g = pen.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); pen.fillStyle = g; pen.fillRect(0, 0, 64, 64); }
  const sparkTex = new THREE.CanvasTexture(dot);
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.12, map: sparkTex, vertexColors: true, transparent: true, depthWrite: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  const GOLD = [new THREE.Color('#e9a820'), new THREE.Color('#f6cf5a'), new THREE.Color('#d98324')];
  const light = (k: number, frame: number) => {
    const a = Math.random() * Math.PI * 2, r = (0.1 + 0.42 * Math.random()) * frame, s = sparkAt[k];
    s.p.set(Math.cos(a) * r, Math.random() * 0.55 * frame, Math.sin(a) * r);
    s.v.set(Math.cos(a) * 0.08, 0.16 + Math.random() * 0.2, Math.sin(a) * 0.08).multiplyScalar(frame);
    sparkLife[k] = -Math.random() * 0.5;
  };

  // ---- حساب الشكل عند عدد ما
  const p0 = new V(), tan = new V(), nx = new V(), nz = new V(), n = new V(), M = new THREE.Matrix4(), S = new V(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const young = new THREE.Color('#7fae4a'), old = new THREE.Color('#93704f'), pale = new THREE.Color('#a07c58'), c1 = new THREE.Color();
  const RIPE = [new THREE.Color('#8fae3c'), new THREE.Color('#e3b23a'), new THREE.Color('#dd6a2c'), new THREE.Color('#b81f2e')];
  let frame = 1, low = 0.2;
  const shape = (count: number) => {
    const g = growth(count), fruitN = Math.max(0, count - TREE_FULL) / 100;
    evalAt(g);
    // أغصان
    let v = 0;
    const girth = 0.09 + 0.91 * g ** 1.35;
    for (const b of branches) {
      const rings = RINGS[b.depth], m = SIDES[b.depth], rad = b.rad * girth * (b.parent ? Math.min(1, 0.3 + b.size) : 1);
      const wood = b.parent ? clamp01(b.size * 1.7 - 0.25) : smooth((g - 0.12) / 0.3);
      for (let r = 0; r < rings; r++) {
        const t = r / (rings - 1);
        pointOn(b, t, p0);
        tangentOf(b, t, tan);
        // قاعدة الجذع مستوية على الأرض
        if (!b.parent) { p0.y -= 0.05 * (1 - t); tan.lerp(up3, Math.max(0, 1 - t * 4)).normalize(); }
        nx.set(1, 0, 0).addScaledVector(tan, -tan.x);
        if (nx.lengthSq() < 0.05) nx.set(0, 0, 1).addScaledVector(tan, -tan.z);
        nx.normalize();
        nz.crossVectors(tan, nx);
        const flare = b.parent ? 1 : 1 + 0.95 * Math.max(0, 1 - t * 5) ** 2 * smooth(g * 1.6);
        const rr = rad * (1 - (b.depth === 0 ? 0.55 : 0.66) * t) * flare;
        c1.copy(young).lerp(b.depth === 0 ? old : pale, wood);
        for (let s = 0; s < m; s++, v++) {
          const a = (s / m) * Math.PI * 2, ridge = b.depth === 0 ? 1 + (0.09 + 0.2 * Math.max(0, 1 - t * 5)) * Math.sin(a * 5 + t * 5) * g : 1 + (b.depth === 1 ? 0.06 * Math.sin(a * 3 + t * 9) : 0);
          n.copy(nx).multiplyScalar(Math.cos(a)).addScaledVector(nz, Math.sin(a));
          bPos.setXYZ(v, p0.x + n.x * rr * ridge, p0.y + n.y * rr * ridge, p0.z + n.z * rr * ridge);
          bNor.setXYZ(v, n.x, n.y, n.z);
          const shade = b.depth === 0 ? 0.88 + 0.16 * Math.sin(a * 5 + t * 6) * wood : 1;
          bCol.setXYZ(v, c1.r * shade, c1.g * shade, c1.b * shade);
        }
      }
    }
    bPos.needsUpdate = bNor.needsUpdate = bCol.needsUpdate = true;
    // أوراق
    const sprout = 0.62 + 0.38 * smooth(g * 3);
    leaves.forEach((l, i) => {
      const k = easeOut((g - l.birth) / 0.11) * (1 - smooth((g - l.gone) / 0.1)) * (l.birth === 0 ? smooth(g / 0.02) : 1);
      const s = l.on.parent && l.on.size <= 0 ? 0 : l.size * k * (l.on.parent ? 1 : sprout);
      pointOn(l.on, l.at, p0).addScaledVector(l.off, l.on.size);
      leafMesh.setMatrixAt(i, M.compose(p0, l.turn, S.setScalar(Math.max(s * (l.on.parent ? 0.72 + 0.28 * g : 1), 1e-5))));
    });
    leafMesh.instanceMatrix.needsUpdate = true;
    // أزهار تنقلب ثمارًا
    for (let i = 0; i < FRUITS * 2; i++) {
      const at = i % FRUITS, b = picked[at].b, open = easeOut((g - (0.68 + 0.27 * (((i * 37) % 180) / 180))) / 0.08), left = 1 - smooth((fruitN - at + 0.25) / 0.5);
      pointOn(b, 1, p0).addScaledVector(blossomOff[i], b.size);
      blossomMesh.setMatrixAt(i, M.compose(p0, blossomTurn[i], S.setScalar(Math.max(1e-5, 0.085 * open * left))));
    }
    blossomMesh.instanceMatrix.needsUpdate = true;
    Q.identity();
    for (let i = 0; i < FRUITS; i++) {
      const k = clamp01(fruitN - i), age = Math.max(clamp01((fruitN - i - 0.4) / 7), smooth((fruitN - 82) / 8)) * 3, a = Math.min(2, Math.floor(age));
      pointOn(picked[i].b, 1, p0).y -= 0.02;
      const s = k <= 0 ? 1e-5 : 0.03 + 0.062 * easeOut(k);
      fruitMesh.setMatrixAt(i, M.compose(p0, Q, S.setScalar(s)));
      fruitMesh.setColorAt(i, tint.copy(RIPE[a]).lerp(RIPE[a + 1], age - a));
    }
    fruitMesh.instanceMatrix.needsUpdate = true;
    if (fruitMesh.instanceColor) fruitMesh.instanceColor.needsUpdate = true;
    // أرض
    for (let i = 0; i < GRASS + MEADOW; i++) {
      const q = spots[i], flower = i >= GRASS, k = flower ? easeOut((g - (0.3 + (0.25 * (i - GRASS)) / MEADOW)) / 0.06) : easeOut((g - 0.09 - (0.4 * i) / GRASS) / 0.08);
      E.set(flower ? 0 : q.lean, q.turn, flower ? 0 : q.lean);
      p0.set(q.x, q.y + (flower ? 0.09 : 0), q.z);
      M.compose(p0, Q.setFromEuler(E), S.setScalar(Math.max(1e-5, k * (flower ? 0.045 : q.k))));
      if (flower) meadow.setMatrixAt(i - GRASS, M); else grass.setMatrixAt(i, M);
    }
    grass.instanceMatrix.needsUpdate = meadow.instanceMatrix.needsUpdate = true;
    seed.visible = g < 0.03;
    seed.position.set(0.0, 0.075 - 0.09 * smooth(g / 0.02), 0);
    ground.scale.setScalar(0.42 + 0.58 * smooth(g / 0.75));
    frame = 1.02 + 1.74 * smooth(g / 0.62) + 0.86 * smooth((g - 0.45) / 0.55);
    low = 0.25 * frame;
  };

  // ---- الحركة
  let shown = Math.max(0, start), target = shown, pop = 9, theme: boolean | null = null, turn = 0.5, last = 0, raf = 0, size = '', alive = true, dirty = true;
  shape(shown);
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (size === `${w}x${h}`) return;
    size = `${w}x${h}`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const draw = (now: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(draw);
    if (now - last < 30 || document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0.03);
    last = now;
    resize();
    const moving = Math.abs(target - shown) > 0.02;
    if (moving) {
      const before = shown;
      shown += (target - shown) * (1 - Math.exp(-dt * 5));
      if (Math.abs(target - shown) <= 0.02) shown = target;
      // عند بلوغ المئة نفسها
      if (shown > before && (Math.floor(shown / 100) > Math.floor(before / 100) || (before < SAPLING && shown >= SAPLING)) && pop > 1.2) { pop = 0; for (let k = 0; k < SPARKS; k++) light(k, frame); }
      shape(shown);
    }
    if (dark() !== theme) { theme = dark(); sky.intensity = theme ? 1.25 : 1.9; sun.intensity = theme ? 2.9 : 3.6; dirty = true; }
    pop += dt;
    if (calm && !moving && pop > 3 && !dirty) return;
    dirty = false;
    if (!calm) { turn += dt * 0.16; wind.value += dt; }
    const bounce = pop < 1.1 ? 1 + 0.07 * Math.sin((pop / 1.1) * Math.PI) * (1 - pop / 1.1) * 1.6 : 1;
    tree.scale.set(1 / Math.sqrt(bounce), bounce, 1 / Math.sqrt(bounce));
    const glow = shown >= 10000, motes = calm ? 0 : glow ? 34 : 16;
    for (let k = 0; k < SPARKS; k++) {
      const s = sparkAt[k];
      sparkLife[k] += dt * (k < motes && pop > 3 ? 0.22 : 0.5);
      if (k < motes && sparkLife[k] > 1 && pop > 1) { light(k, frame); s.v.multiplyScalar(0.55); sparkLife[k] *= 5; }
      s.p.addScaledVector(s.v, dt * (sparkLife[k] > 0 ? 1 : 0));
      sparkPos.setXYZ(k, s.p.x, s.p.y, s.p.z);
      const c = GOLD[k % 3], a = sparkLife[k] <= 0 || sparkLife[k] >= 1 ? 0 : Math.sin(sparkLife[k] * Math.PI);
      sparkCol.setXYZW(k, c.r, c.g, c.b, a);
    }
    sparkPos.needsUpdate = sparkCol.needsUpdate = true;
    sparks.visible = motes > 0 || pop < 4;
    sparks.material.size = 0.03 * frame + 0.02;
    flies.forEach(({ g, l, r, from, i }) => {
      g.visible = growth(shown) >= from;
      if (!g.visible) return;
      const t = wind.value * 0.32 + i * 1.9, flap = 0.35 + 0.75 * Math.abs(Math.sin(wind.value * 7 + i));
      g.position.set(Math.cos(t) * (0.62 * frame + 0.12 * Math.sin(t * 2.3)), 0.75 + 0.45 * i + 0.25 * Math.sin(t * 3.1), Math.sin(t) * (0.62 * frame + 0.12 * Math.cos(t * 1.7)));
      g.rotation.y = -t + Math.PI;
      l.rotation.z = flap; r.rotation.z = flap;
    });
    // الشجرة كاملة في الحاوية مهما كان عرضها
    const half = Math.max(frame * 0.7, (frame * 0.98) / camera.aspect), y = half - low, dist = half / Math.tan((camera.fov * Math.PI) / 360);
    // الشمس دائمًا من أعلى اليمين كما يُرى الشعاع
    sun.position.set(Math.sin(turn + 0.95) * 4.2, 6, Math.cos(turn + 0.95) * 4.2);
    camera.position.set(Math.sin(turn) * dist, y + dist * 0.13, Math.cos(turn) * dist);
    camera.lookAt(0, y, 0);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(draw);

  return {
    set(nw) { target = Math.max(0, nw); if (Math.abs(target - shown) > 400) shown = target - Math.sign(target - shown) * 0.5; },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      sparkTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
