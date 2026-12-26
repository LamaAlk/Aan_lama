import * as THREE from 'three';
import { FRUITS, growth, SPRAYS, SPRAYS_PER_DHIKR, TREE_FULL } from './dhikrTree';
import { barkTexture, groundTexture, leafTextures } from './dhikrTreeTextures';

/* شجرة الذكر ثلاثية الأبعاد. الهيكل المكتمل يُبنى مرة واحدة ببذرة عشوائية ثابتة، ثم يُحسب شكله
   عند أي عدد: الأغصان تطول وتغلظ، والأوراق تتفتح، ثم الأزهار، ثم ثمرة لكل مئة. */

export interface DhikrTreeScene { set(n: number): void; /** تنكمش الشجرة وتتمدد مرة، مع ذرات ضوء */ pulse(): void; /** صورة ثابتة للشجرة عند عدد ما */ still(n: number, w: number, h: number): string; dispose(): void }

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
interface Leaf { on: Branch; at: number; off: THREE.Vector3; turn: THREE.Quaternion; size: number }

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
  const trunk = add({ parent: null, at: 0, dir: new V(0.1, 1, 0.04).normalize(), bend: new V(-0.12, 0, 0.05), wave: new V(0.05, 0, -0.03), len: 2.15, rad: 0.25, birth: -0.06, span: 0.8, depth: 0 });
  const tangent = (b: Branch, t: number) => tangentOf(b, t, new V());
  const side = (axis: THREE.Vector3, turn: number, open: number) => {
    const u = new V(Math.cos(turn), 0, Math.sin(turn));
    u.addScaledVector(axis, -u.dot(axis)).normalize();
    return axis.clone().multiplyScalar(Math.cos(open)).addScaledVector(u, Math.sin(open)).normalize();
  };
  // أفرع تملأ قبة مستديرة؛ في طرف كل فرع تاج مستقل يتجه إلى أعلى كأنه شجرة
  const N1 = 11;
  for (let i = 0; i < N1; i++) {
    const k = i / (N1 - 1), top = i === N1 - 1, at = top ? 1 : 0.42 + 0.56 * k, turn = i * 2.399 + 0.5, open = top ? 0.1 : 1.36 - 0.72 * k;
    const b1 = add({
      parent: trunk, at, dir: side(up3, turn, open), bend: new V(0, top ? 0 : 0.1 + 0.08 * rnd(), 0),
      wave: new V(Math.sin(turn) * 0.05, 0.045, -Math.cos(turn) * 0.05),
      len: top ? 0.5 : 1.42 - 0.5 * k + rnd() * 0.12, rad: 0.115 - 0.035 * k, birth: 0.09 + 0.2 * k, span: 0.4, depth: 1,
    });
    const n2 = 8;
    for (let j = 0; j < n2; j++) {
      const last = j === n2 - 1, a2 = last ? 1 : 0.74 + 0.26 * (j / (n2 - 2));
      const b2 = add({
        parent: b1, at: a2, dir: side(up3, j * 2.399 + rnd() * 0.5, last ? 0.05 : 0.5 + 0.85 * ((j * 5) % 7) / 6), bend: new V(0, 0.1 + rnd() * 0.12, 0), wave: none,
        len: (last ? 0.5 : 0.4 + rnd() * 0.14) * (top ? 1.15 : 1), rad: 0.027, birth: b1.birth + 0.05 + 0.012 * j, span: 0.3, depth: 2,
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

export function createDhikrTree(canvas: HTMLCanvasElement, start: number, dark: () => boolean, region: () => DOMRect | null, animate = true): DhikrTreeScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  let quality = 1;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const sky = new THREE.HemisphereLight('#ffffff', '#9aae7e', 2);
  const sun = new THREE.DirectionalLight('#fff6e6', 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 2.7, bottom: -2.7, near: 0.5, far: 17 });
  // الشمس فوق الشجرة مباشرة، فينزل ظلها عموديًا على الأرض
  sun.position.set(0, 8.6, 0);
  sun.target.position.set(0, 1.6, 0);
  scene.add(sky, sun, sun.target);

  const rnd = random(114);
  const branches = growSkeleton(rnd);
  const tree = new THREE.Group();
  scene.add(tree);

  // ---- الجذع والأغصان: شبكة واحدة تُعاد حسابها عند النمو
  const RINGS = [16, 11, 4, 3], SIDES = [14, 8, 5, 4];
  let verts = 0;
  const idx: number[] = [], uv: number[] = [];
  branches.forEach((b) => {
    const n = RINGS[b.depth], m = SIDES[b.depth], around = [3, 2, 1, 1][b.depth];
    for (let r = 0; r < n - 1; r++) for (let s = 0; s < m; s++) {
      const a = verts + r * (m + 1) + s, up = a + m + 1;
      idx.push(a, up, a + 1, a + 1, up, up + 1);
    }
    for (let r = 0; r < n; r++) for (let s = 0; s <= m; s++) uv.push((s / m) * around, ((r / (n - 1)) * b.len) / 0.9);
    verts += n * (m + 1);
  });
  const bark = new THREE.BufferGeometry();
  const bPos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3), bNor = new THREE.BufferAttribute(new Float32Array(verts * 3), 3), bCol = new THREE.BufferAttribute(new Float32Array(verts * 3), 3);
  bark.setAttribute('position', bPos); bark.setAttribute('normal', bNor); bark.setAttribute('color', bCol);
  bark.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  bark.setIndex(idx);
  const barkTex = barkTexture();
  const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, map: barkTex, bumpMap: barkTex, bumpScale: 3 });
  const barkMesh = new THREE.Mesh(bark, barkMat);
  barkMesh.castShadow = barkMesh.receiveShadow = true;
  barkMesh.frustumCulled = false;
  tree.add(barkMesh);

  // ---- الأوراق
  const leaves: Leaf[] = [];
  const up = new V(0, 1, 0);
  const aim = (d: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(up, d.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * Math.PI * 2));
  const any = () => new V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
  const trunk = branches[0];
  // كل بطاقة غصين بخمس وعشرين ورقة؛ والبطاقات بعدد يجعل ورق الشجرة مئة ضعف التسبيح تمامًا
  {
    const spots: Leaf[] = [];
    const bearing = branches.filter((b) => b.depth >= 2), share = bearing.reduce((a, b) => a + (b.depth === 3 ? 5 : 3), 0);
    let due = 0;
    bearing.forEach((b) => {
      due += (SPRAYS * (b.depth === 3 ? 5 : 3)) / share;
      while (spots.length < Math.round(due)) {
        const at = b.depth === 3 ? 0.25 + 0.75 * Math.sqrt(rnd()) : 0.4 + 0.6 * rnd();
        spots.push({ on: b, at, off: any().multiplyScalar(0.13), turn: aim(b.dir.clone().multiplyScalar(0.7).add(any().multiplyScalar(1)).add(new V(0, 0.1, 0))), size: 0.31 + rnd() * 0.12 });
      }
    });
    // الترتيب عشوائي بين الأغصان التي ظهرت، فتتوزع الأوراق الأولى على الشجرة كلها
    spots.sort((a, b) => a.on.birth - b.on.birth);
    const ready: Leaf[] = [];
    let next = 0;
    for (let i = 0; i < SPRAYS; i++) {
      const g = growth((i + 1) / SPRAYS_PER_DHIKR);
      while (next < spots.length && (spots[next].on.birth < g - 0.07 || ready.length === 0)) ready.push(spots[next++]);
      const pick = Math.floor(rnd() * ready.length);
      leaves.push(ready[pick]);
      ready[pick] = ready[ready.length - 1];
      ready.pop();
    }
  }
  const wind = { value: 0 };
  const SWAY = `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 at = instanceMatrix[3].xyz; float w = sin(uWind * 1.5 + at.x * 1.9 + at.y * 1.3) * 0.5 + sin(uWind * 2.7 + at.z * 3.1) * 0.3;
          transformed.x += w * 0.1 * position.y; transformed.z += w * 0.07 * position.y; }
        #endif`;
  const sway = (m: THREE.Material) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = wind;
      sh.vertexShader = `uniform float uWind;\n${sh.vertexShader}`.replace('#include <begin_vertex>', SWAY);
    };
    return m;
  };
  // إضاءة كتلة الأوراق ككرة واحدة ناعمة، وعمقها الداخلي يغمق كلما كبرت الشجرة
  const shadeBy = { value: 0 };
  const leafTex = leafTextures();
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex.color, alphaMap: leafTex.shape, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 });
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.uniforms.uShade = shadeBy;
    sh.vertexShader = `uniform float uWind;\nattribute vec3 aOut;\nattribute float aOpen;\nvarying float vOpen;\n${sh.vertexShader}`
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalMatrix * normalize(aOut + 0.35 * normalize(transformedNormal * normalMatrix));')
      .replace('#include <begin_vertex>', `${SWAY}\n vOpen = clamp(aOpen + 0.22 * (position.y - 0.5), 0.0, 1.0);`);
    sh.fragmentShader = `uniform float uShade;\nvarying float vOpen;\n${sh.fragmentShader}`
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 deep = mix(vec3(0.95, 0.98, 0.75), vec3(0.1, 0.19, 0.12), uShade), open = mix(vec3(1.5, 1.35, 1.0), vec3(0.64, 0.8, 0.54), uShade);
          diffuseColor.rgb *= mix(deep, open, smoothstep(0.1, 0.95, vOpen)); }`);
  };
  const card = new THREE.PlaneGeometry(1, 1, 2, 1);
  card.translate(0, 0.5, 0);
  { const q = card.getAttribute('position'); for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); q.setZ(i, Math.abs(x) * 0.28 - y * y * 0.18); } card.computeVertexNormals(); }
  const leafMesh = new THREE.InstancedMesh(card, leafMat, leaves.length);
  leafMesh.castShadow = leafMesh.receiveShadow = true;
  leafMesh.frustumCulled = false;
  const tint = new THREE.Color(), GREENS = ['#ffffff', '#eef7d2', '#dcebc6', '#fff7d6', '#cfe3c2'];
  for (let i = 0; i < leaves.length; i++) leafMesh.setColorAt(i, tint.set(GREENS[Math.floor(rnd() * GREENS.length)]));
  tree.add(leafMesh);

  // ---- مواضع الأزهار والثمار: أطراف الأغصان، كل موضع هو الأبعد عن سابقيه
  const evalAt = (g: number) => branches.forEach((b) => {
    b.size = b.parent ? easeOut((g - b.birth) / b.span) * (b.depth === 1 ? 0.12 + 0.36 * smooth((g - 0.15) / 0.45) + 0.52 * smooth((g - 0.45) / 0.55) : 0.3 + 0.7 * smooth(g / 0.85)) : 0.05 + 0.95 * smooth((g - 0.04) / 0.92) ** 0.92;
    if (b.parent) pointOn(b.parent, b.at, b.from); else b.from.set(0, 0, 0);
  });
  evalAt(1);
  // اتجاه كل غصين إلى الخارج، وقربه من الهواء والضوء
  const padOf = (b: Branch): Branch => (b.depth <= 1 ? b : padOf(b.parent as Branch));
  const outOf = (b: Branch, p: THREE.Vector3) => {
    const pad = pointOn(padOf(b), 1, new V()).add(new V(0, 0.12, 0)), local = p.clone().sub(pad), whole = p.clone().sub(new V(0, 1.75, 0));
    return { dir: local.clone().normalize().multiplyScalar(0.75).add(whole.clone().normalize().multiplyScalar(0.6)).add(new V(0, 0.2, 0)).normalize(), open: 0.5 * clamp01(local.length() / 0.6) + 0.4 * clamp01(whole.length() / 1.75) + 0.3 * clamp01(0.5 + local.y / 0.9) };
  };
  {
    const outs = new Float32Array(leaves.length * 3), opens = new Float32Array(leaves.length);
    for (let i = 0; i < leaves.length; i++) {
      const o = outOf(leaves[i].on, pointOn(leaves[i].on, leaves[i].at, new V()));
      o.dir.toArray(outs, i * 3);
      opens[i] = clamp01(o.open);
    }
    card.setAttribute('aOut', new THREE.InstancedBufferAttribute(outs, 3));
    card.setAttribute('aOpen', new THREE.InstancedBufferAttribute(opens, 1));
  }
  const tips = branches.filter((b) => b.depth === 3).map((b) => ({ b, p: pointOn(b, 1, new V()) })).filter(({ p }) => Math.hypot(p.x, p.z) > 0.45);
  const picked: typeof tips = [tips.reduce((a, t) => (t.p.z + t.p.y * 0.2 > a.p.z + a.p.y * 0.2 ? t : a))];
  while (picked.length < FRUITS) {
    let best = tips[0], far = -1;
    for (const t of tips) { const d = Math.min(...picked.map((q) => q.p.distanceToSquared(t.p))); if (d > far) { far = d; best = t; } }
    picked.push(best);
  }
  const pushOut = picked.map(({ b, p }) => outOf(b, p).dir);
  const blossomMesh = new THREE.InstancedMesh(blossomGeometry(), sway(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: '#5a2a35', emissiveIntensity: 0.35 })), FRUITS * 2);
  blossomMesh.frustumCulled = false;
  const blossomTurn = Array.from({ length: FRUITS * 2 }, (_, i) => { const p = picked[i % FRUITS].p; return aim(new V(p.x, 0.5 + rnd() * 0.6, p.z).add(any().multiplyScalar(0.5))); });
  const blossomOff = Array.from({ length: FRUITS * 2 }, (_, i) => (i < FRUITS ? new V() : any().multiplyScalar(0.16)));
  const fruitMesh = new THREE.InstancedMesh(fruitGeometry(), new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3 }), FRUITS);
  fruitMesh.castShadow = fruitMesh.receiveShadow = true;
  fruitMesh.frustumCulled = false;
  picked.forEach((_, i) => fruitMesh.setColorAt(i, tint.set('#8fae3c')));
  tree.add(blossomMesh, fruitMesh);

  // ---- أرض دائرية مقصوصة لها سُمك، ويقع ظل الشجرة عليها عموديًا
  const soil = groundTexture();
  const ground = new THREE.Group();
  const earth = new THREE.MeshStandardMaterial({ color: '#8a6744', roughness: 1 });
  // وحدة نصف قطرها 1 وسمكها 1 وسطحها عند الصفر؛ تُمدّ بنصف القطر والسُمك المطلوبين
  const slabGeo = new THREE.CylinderGeometry(1, 1, 1, 96);
  slabGeo.translate(0, -0.5, 0);
  const slab = new THREE.Mesh(slabGeo, [earth, new THREE.MeshStandardMaterial({ map: soil, roughness: 1 }), earth]);
  slab.receiveShadow = true;
  const BLADES = 260, blade = new THREE.ConeGeometry(0.012, 0.11, 3);
  blade.translate(0, 0.05, 0);
  const grass = new THREE.InstancedMesh(blade, sway(new THREE.MeshStandardMaterial({ roughness: 0.9 })), BLADES);
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  const lean = new THREE.Euler();
  for (let i = 0; i < BLADES; i++) {
    const far = 0.2 + 0.76 * Math.sqrt(rnd()), a = rnd() * Math.PI * 2, k = 0.5 + rnd() * 0.7;
    lean.set((rnd() - 0.5) * 0.7, rnd() * 6.3, (rnd() - 0.5) * 0.7);
    grass.setMatrixAt(i, new THREE.Matrix4().compose(new V(Math.cos(a) * far, 0, Math.sin(a) * far), new THREE.Quaternion().setFromEuler(lean), new V(k, k, k)));
    grass.setColorAt(i, tint.set(['#7f9f45', '#6d8f3b', '#93b055', '#5f8236'][i % 4]));
  }
  ground.add(slab, grass);
  scene.add(ground);
  let radius = 1;

  const seed = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshStandardMaterial({ color: '#a8723c', roughness: 0.5 }));
  seed.scale.set(0.8, 1.2, 0.8);
  seed.castShadow = true;
  scene.add(seed);

  // ---- الفراشات
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.012); wingShape.bezierCurveTo(0.02, 0.09, 0.1, 0.1, 0.1, 0.05); wingShape.bezierCurveTo(0.1, 0.02, 0.05, 0.005, 0.03, 0); wingShape.bezierCurveTo(0.08, -0.005, 0.08, -0.06, 0.045, -0.06); wingShape.bezierCurveTo(0.02, -0.06, 0.005, -0.02, 0, -0.012);
  const wing = new THREE.ShapeGeometry(wingShape, 6); wing.rotateX(-Math.PI / 2);
  const fly = new THREE.Group();
  const wingMat = new THREE.MeshStandardMaterial({ color: '#f2a03d', side: THREE.DoubleSide, roughness: 0.7 });
  const wingL = new THREE.Mesh(wing, wingMat), wingR = new THREE.Mesh(wing, wingMat), mirror = new THREE.Group();
  mirror.add(wingR); mirror.scale.x = -1; fly.add(wingL, mirror);
  scene.add(fly);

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
  const p0 = new V(), tan = new V(), nx = new V(), nz = new V(), n = new V(), M = new THREE.Matrix4(), S = new V(), Q = new THREE.Quaternion();
  const young = new THREE.Color('#a5d468'), old = new THREE.Color('#b8977a'), pale = new THREE.Color('#bd9d80'), c1 = new THREE.Color();
  const RIPE = [new THREE.Color('#8fae3c'), new THREE.Color('#e3b23a'), new THREE.Color('#dd6a2c'), new THREE.Color('#b81f2e')];
  let frame = 1, tall = 1, wide = 0.5;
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
        // يبدأ الفرع من قلب الجذع ثم ينتفخ عند خروجه، فيبدو ملتحمًا به
        const join = b.depth === 0 ? (t === 1 ? 0.02 : 1) : r === 0 ? 0.3 : b.depth === 1 ? 1 + 0.55 * Math.max(0, 1 - t * 4) : 1;
        const rr = rad * (1 - (b.depth === 0 ? 0.88 - 0.38 * smooth((g - 0.3) / 0.35) : 0.62) * t) * flare * join;
        c1.copy(young).lerp(b.depth === 0 ? old : pale, wood);
        for (let s = 0; s <= m; s++, v++) {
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
    const leafy = 0.34 + 0.66 * smooth(g / 0.8), shownSprays = Math.min(leaves.length, count * SPRAYS_PER_DHIKR);
    tall = pointOn(trunk, 1, p0).y; wide = 0.18;
    for (const b of branches) if (b.depth === 3 && b.size > 0) { pointOn(b, 1, p0); tall = Math.max(tall, p0.y); wide = Math.max(wide, Math.hypot(p0.x, p0.z)); }
    tall += 0.24 * leafy * smooth(g / 0.3); wide += 0.24 * leafy * smooth(g / 0.3);
    leafMesh.count = Math.max(1, Math.ceil(shownSprays));
    for (let i = 0; i < leafMesh.count; i++) {
      const l = leaves[i], s = l.size * leafy * Math.min(1, l.on.size * 3) * easeOut((shownSprays - i) / 4);
      pointOn(l.on, l.at, p0).addScaledVector(l.off, l.on.size);
      leafMesh.setMatrixAt(i, M.compose(p0, l.turn, S.setScalar(Math.max(s, 1e-5))));
    }
    leafMesh.instanceMatrix.needsUpdate = true;
    shadeBy.value = smooth((g - 0.5) / 0.5);
    // أزهار تنقلب ثمارًا
    for (let i = 0; i < FRUITS * 2; i++) {
      const at = i % FRUITS, b = picked[at].b, open = easeOut((g - (0.8 + 0.14 * (((i * 37) % 180) / 180))) / 0.08), left = 1 - smooth((fruitN - at + 0.25) / 0.5);
      pointOn(b, 1, p0).addScaledVector(blossomOff[i], b.size).addScaledVector(pushOut[at], 0.3 * leafy);
      blossomMesh.setMatrixAt(i, M.compose(p0, blossomTurn[i], S.setScalar(Math.max(1e-5, 0.085 * open * left))));
    }
    blossomMesh.instanceMatrix.needsUpdate = true;
    Q.identity();
    for (let i = 0; i < FRUITS; i++) {
      const k = clamp01(fruitN - i), age = Math.max(clamp01((fruitN - i - 0.4) / 7), smooth((fruitN - 82) / 8)) * 3, a = Math.min(2, Math.floor(age));
      pointOn(picked[i].b, 1, p0).addScaledVector(pushOut[i], 0.31 * leafy).y -= 0.02;
      const s = k <= 0 ? 1e-5 : 0.03 + 0.07 * easeOut(k);
      fruitMesh.setMatrixAt(i, M.compose(p0, Q, S.setScalar(s)));
      fruitMesh.setColorAt(i, tint.copy(RIPE[a]).lerp(RIPE[a + 1], age - a));
    }
    fruitMesh.instanceMatrix.needsUpdate = true;
    if (fruitMesh.instanceColor) fruitMesh.instanceColor.needsUpdate = true;
    seed.visible = count < 1;
    seed.position.set(0.0, 0.075 - 0.09 * smooth(count), 0);
    // القصيرة تبقى قصيرة في المشهد، ولا تُقرَّب حتى تملأه
    frame = Math.max(tall, wide * 1.2, tall + (3 - tall) * 0.55);
    radius = Math.max(0.55, wide * 0.72);
    grass.scale.setScalar(radius);
  };

  // ---- الحركة
  let shown = Math.max(0, start), target = shown, slow = 0, frames = 0, pop = 9, theme: boolean | null = null, turn = 0.5, last = 0, raf = 0, size = '', drawn = '', alive = true, dirty = true;
  shape(shown);
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (size === `${w}x${h}x${quality}`) return;
    size = `${w}x${h}x${quality}`;
    // سقف لعدد النقاط حتى يبقى المشهد سريعًا بملء الشاشة
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / (w * h))) * quality);
    renderer.setSize(w, h, false);
    dirty = true;
  };
  /** يضبط سُمك الأرض ليظهر على الشاشة بعدد البكسلات المطلوب */
  const TILT = 0.27;
  const aimAt = (aspect: number, height: number, thick: number) => {
    camera.aspect = aspect;
    const top = frame * 1.05, bottom = -(frame * 0.16 + 0.12), half = Math.max((top - bottom) / 2, (wide * 1.08) / aspect), y = Math.max((top + bottom) / 2, bottom + half);
    const dist = half / Math.tan((camera.fov * Math.PI) / 360) + wide * 0.4;
    camera.position.set(Math.sin(turn) * dist, y + dist * TILT, Math.cos(turn) * dist);
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
    const perPixel = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / height;
    slab.scale.set(radius, thick * perPixel * Math.hypot(1, TILT), radius);
  };
  const draw = (now: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(draw);
    if (now - last < 30 || document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0.03);
    // جهاز بطيء: تخف الدقة درجة درجة
    slow = slow * 0.95 + (now - last) * 0.05;
    frames += 1;
    if (frames > 60 && slow > 48 && quality > 0.55) { quality *= 0.8; frames = 0; }
    last = now;
    resize();
    const moving = Math.abs(target - shown) > 0.02;
    if (moving) {
      shown += (target - shown) * (1 - Math.exp(-dt * 5));
      if (Math.abs(target - shown) <= 0.02) shown = target;
      shape(shown);
    }
    if (dark() !== theme) { theme = dark(); sky.intensity = theme ? 1.35 : 2; sun.intensity = theme ? 2.9 : 3.5; dirty = true; }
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
    fly.visible = growth(shown) >= 0.6;
    if (fly.visible) {
      const t = wind.value * 0.32, flap = 0.35 + 0.75 * Math.abs(Math.sin(wind.value * 7));
      fly.position.set(Math.cos(t) * (wide * 0.95 + 0.12 * Math.sin(t * 2.3)), 0.6 + 0.25 * Math.sin(t * 3.1), Math.sin(t) * (wide * 0.95 + 0.12 * Math.cos(t * 1.7)));
      fly.rotation.y = -t + Math.PI;
      wingL.rotation.z = wingR.rotation.z = flap;
    }
    // المشهد بملء الشاشة، والشجرة كاملة في مكانها المحدد منه
    const box = region(), full = canvas.getBoundingClientRect(), rw = Math.max(40, box?.width || full.width), rh = Math.max(40, box?.height || full.height);
    camera.setViewOffset(rw, rh, box ? full.left - box.left : 0, box ? full.top - box.top : 0, full.width, full.height);
    aimAt(rw / rh, rh, 25);
    if (frames % 3 === 0 || moving || size !== drawn) renderer.shadowMap.needsUpdate = true;
    drawn = size;
    renderer.render(scene, camera);
  };
  if (animate) raf = requestAnimationFrame(draw);

  return {
    still(nw, w, h) {
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      shape(nw);
      sparks.visible = false;
      fly.visible = false;
      camera.clearViewOffset();
      aimAt(w / h, h, h * 0.05);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      return canvas.toDataURL('image/webp', 0.88);
    },
    pulse() { if (pop > 1.2) { pop = 0; for (let k = 0; k < SPARKS; k++) light(k, frame); } },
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
      [sparkTex, barkTex, leafTex.color, leafTex.shape, soil].forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
