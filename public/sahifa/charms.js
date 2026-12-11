/* RAQIM charms («الزينة»): Lama's leather bag charms, each one a body + a strap.
 * The bodies are vector outlines traced from her photos (charms.json, centimetres, y up, the top of the
 * body at y = 0). They are built here as padded leather (extruded outline with rounded edges), stitched,
 * and hung from pins on the cork board.
 * Gel physics: each charm swings from its pin (a damped pendulum) and its leather lags and wobbles
 * behind the swing like a gel (a second spring, applied in the vertex shader: the farther from the pin,
 * the more it bends and squashes). Tap or drag a charm to flick it. */
import * as THREE from 'three';

const CM = 0.05;                                       // 1 cm in scene units (5 units = 1 m)

const grainTexture = (() => {                           // fine leather grain, tiling, as a normal map
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), h = new Float32Array(N * N);
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let k = 0; k < 900; k++) {                       // pebbles
    const x = rnd() * N, y = rnd() * N, r = 2 + rnd() * 4;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy) / r; if (d > 1) continue;
      const i = ((Math.round(y + dy) + N) % N) * N + ((Math.round(x + dx) + N) % N); h[i] = Math.max(h[i], Math.sqrt(1 - d * d));
    }
  }
  const img = g.createImageData(N, N), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * 1.2, ny = (at(x, y + 1) - at(x, y - 1)) * 1.2, l = Math.hypot(nx, ny, 1), o = (y * N + x) * 4;
    img.data[o] = (nx / l * .5 + .5) * 255; img.data[o + 1] = (ny / l * .5 + .5) * 255; img.data[o + 2] = (1 / l * .5 + .5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
})();

/** gel deformation: every material of a charm reads the same uniforms */
function gelMaterial(params, gel) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .5, sheen: .25, sheenRoughness: .6, clearcoat: .06, normalMap: grainTexture, normalScale: new THREE.Vector2(.35, .35), ...params });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uBend: gel.bend, uSquash: gel.squash, uLen: gel.len, uRoot: gel.root, uRootInv: gel.rootInv });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBend; uniform float uSquash; uniform float uLen; uniform mat4 uRoot; uniform mat4 uRootInv;')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        // into the charm's own space (its pin at the origin): the leather below lags the swing like a gel
        vec4 rp = uRootInv * modelMatrix * mvPosition;
        float hgt = clamp(-rp.y / uLen, 0.0, 1.0);
        rp.x += uBend * hgt * hgt * uLen;
        rp.y *= 1.0 + uSquash * hgt;
        rp.x *= 1.0 - uSquash * .5 * hgt;
        mvPosition = viewMatrix * (uRoot * rp);
        gl_Position = projectionMatrix * mvPosition;
        #if defined( RAQIM_GEL_NORMAL ) && ! defined( FLAT_SHADED )
          // the bend shears x by uBend·h²·len, so the surface (and its normal) turns by atan(2·uBend·h) about z
          vec3 nR = mat3( uRootInv * modelMatrix ) * objectNormal;
          float th = atan( 2.0 * uBend * hgt ), c = cos( th ), s = sin( th );
          nR.xy = vec2( c * nR.x - s * nR.y, s * nR.x + c * nR.y );
          vNormal = normalize( mat3( viewMatrix * uRoot ) * nR );
        #endif`);
  };
  m.defines = { ...(m.defines || {}), RAQIM_GEL_NORMAL: '' };
  // the shadow passes bend the same way (a plain depth material would cast the unbent shape)
  const patchDepth = d => { d.onBeforeCompile = m.onBeforeCompile; return d; };
  m.userData.gelDepth = patchDepth(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  m.userData.gelDistance = patchDepth(new THREE.MeshDistanceMaterial());
  return m;
}

const shapeOf = (outline, holes = []) => {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x * CM, y * CM)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x * CM, y * CM))));
  return s;
};
/** a leather piece: the outline padded to a thickness with rounded edges */
function piece(outline, holes, depthCm, roundCm, mat, segs = 4) {
  const geo = new THREE.ExtrudeGeometry(shapeOf(outline, holes), {
    depth: Math.max(.0001, (depthCm - 2 * roundCm) * CM), bevelEnabled: roundCm > 0, bevelThickness: roundCm * CM, bevelSize: roundCm * CM * .85,
    bevelSegments: segs, curveSegments: 6,
  });
  geo.translate(0, 0, -(depthCm / 2 - roundCm) * CM); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
  return m;
}
const stadium = (w, h, n = 16) => {
  const r = w / 2, pts = [];
  for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; pts.push([r * Math.cos(a), -r + r * Math.sin(a)]); }
  for (let k = 0; k <= n; k++) { const a = Math.PI + Math.PI * k / n; pts.push([r * Math.cos(a), -(h - r) + r * Math.sin(a)]); }
  return pts;
};
const loopStrap = (w, h, band, depth, mat) => piece(stadium(w, h), [stadium(w - 2 * band, h - 2 * band).map(([x, y]) => [x, y - band]).reverse()], depth, Math.min(depth, band) * .4, mat, 2);
/** running stitch along an inset path, on the front face */
function stitches(path, zCm, mat, rCm = .045) {
  const n = Math.floor(path.length / 2), geo = new THREE.CapsuleGeometry(rCm * CM, 1, 2, 6), inst = new THREE.InstancedMesh(geo, mat, n);
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = new THREE.Vector3(path[2 * i][0] * CM, path[2 * i][1] * CM, zCm * CM), b0 = path[(2 * i + 1) % path.length];
    const b = new THREE.Vector3(b0[0] * CM, b0[1] * CM, zCm * CM), d = b.clone().sub(a), len = d.length();
    q.setFromUnitVectors(up, d.normalize());
    M.compose(a.clone().lerp(b, .5), q, new THREE.Vector3(1, len * .55, 1)); inst.setMatrixAt(i, M);
  }
  return inst;
}
const tube = (pts, rCm, mat, closed = false) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z = 0]) => new THREE.Vector3(x * CM, y * CM, z * CM)), closed, 'centripetal');
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, closed ? 96 : 64, rCm * CM, 10, closed), mat); m.castShadow = true;
  return m;
};

/** build every charm; returns { group, charms } with each charm's root at its pin */
export async function buildCharms(url = './charms.json') {
  const V = await (await fetch(url)).json(), C = V.colors;
  const group = new THREE.Group(); group.name = 'RAQIM_Charms';
  const charms = [];
  const make = (id, label, lenCm, buildFn) => {
    const gel = { bend: { value: 0 }, squash: { value: 0 }, len: { value: lenCm * CM }, root: { value: new THREE.Matrix4() }, rootInv: { value: new THREE.Matrix4() } };
    const root = new THREE.Group(); root.name = id;
    const mat = (color, extra = {}) => gelMaterial({ color, ...extra }, gel);
    buildFn(root, mat);
    group.add(root);
    charms.push({ id, label, root, gel, angle: 0, vel: Math.random() * .4 - .2, lag: 0, lagVel: 0, sq: 0, sqVel: 0, len: lenCm * CM });
  };

  make('arch', 'البطاقة المقوّسة', 22, (r, mat) => {
    const m = mat(C.arch, { roughness: .45 }), th = mat('#c88a6d', { roughness: .7, normalMap: null });
    r.add(loopStrap(1.1, 12, .45, .18, m));
    const body = new THREE.Group(); body.position.y = -11.2 * CM; r.add(body);
    body.add(piece(V.arch.outer, [], .35, .12, m));
    const panel = piece(V.arch.inner, [], .18, .07, m); panel.position.z = .26 * CM; body.add(panel);
    for (const s of V.arch.stitch) body.add(stitches(s, .36, th));
  });
  for (const [key, hex, label] of [['heart_darkred', C.heart_darkred, 'قلب عنابي'], ['heart_red', C.heart_red, 'قلب أحمر'], ['heart_pink', C.heart_pink, 'قلب وردي']])
    make(key, label, 22, (r, mat) => r.add(piece(V.hearttag.outer, V.hearttag.holes, .25, .06, mat(hex, { roughness: .55 }), 2)));
  make('puffy', 'القلب المنفوخ', 17, (r, mat) => {
    const m = mat(C.puffy, { roughness: .42, sheen: .35 }), th = mat('#8a2a33', { roughness: .7, normalMap: null });
    r.add(loopStrap(2.0, 9.5, .85, .25, m));
    const keeper = piece([[-1.3, 0], [1.3, 0], [1.3, -.7], [-1.3, -.7]], [[[-1.05, -.18], [-1.05, -.52], [1.05, -.52], [1.05, -.18]]], .5, .12, m, 2); keeper.position.y = -6.3 * CM; r.add(keeper);
    const tab = piece([[-1.2, 0], [1.2, 0], [1.2, -1.4], [-1.2, -1.4]], [], .3, .1, m, 2); tab.position.set(0, -8.4 * CM, .05 * CM); r.add(tab);
    const body = new THREE.Group(); body.position.y = -9.3 * CM; r.add(body);
    body.add(piece(V.puffy.outer, [], .9, .4, m, 8));
    body.add(stitches(V.puffy.stitch[0], .47, th));
  });
  make('bunny', 'الأرنب', 17, (r, mat) => {
    const m = mat(C.bunny, { roughness: .62, sheen: .2 }), th = mat('#d8c9a8', { roughness: .8, normalMap: null }), eye = mat(C.bunny_x, { roughness: .8, normalMap: null });
    r.add(loopStrap(1.3, 4.4, .5, .2, m));
    const body = new THREE.Group(); body.position.y = -3.9 * CM; r.add(body);
    body.add(piece(V.bunny.outer, V.bunny.holes, .7, .32, m, 6));
    body.add(stitches(V.bunny.stitch[0], .37, th));
    const bow = piece([[-1.5, .75], [-1.2, .1], [-1.45, -.6], [-.2, -.12], [.2, -.12], [1.45, -.6], [1.2, .1], [1.5, .75], [.2, .12], [-.2, .12]], [], .3, .1, m, 3);
    bow.position.set(0, -6.3 * CM, .4 * CM); body.add(bow);
    const knot = piece([[-.32, .32], [.32, .32], [.32, -.32], [-.32, -.32]], [], .5, .2, m, 3); knot.position.set(0, -6.3 * CM, .6 * CM); body.add(knot);
    for (const ex of [-1.15, 1.15]) for (const s of [1, -1]) body.add(tube([[ex - .45, -2.8 - .45 * s, .4], [ex, -2.8, .45], [ex + .45, -2.8 + .45 * s, .4]], .07, eye));
  });
  for (const [key, hex, label] of [['oval_blue', C.oval_blue, 'البيضاوية الزرقاء'], ['oval_pink', C.oval_pink, 'البيضاوية الوردية']])
    make(key, label, 19, (r, mat) => {
      const m = mat(hex, { roughness: .55 }), met = new THREE.MeshStandardMaterial({ color: '#dcdde2', metalness: 1, roughness: .22 });
      r.add(tube([[0, -9.5], [-1.4, -7.5], [-1.9, -4.0], [-1.0, -.7], [-.35, 0], [.35, 0], [1.0, -.7], [1.9, -4.0], [1.4, -7.5], [0, -9.5]], .16, m));
      for (const x of [-.35, .35]) { const t = tube([[x, 0], [x, .8]], .22, met); r.add(t); }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(.42 * CM, 16, 12), m); knot.scale.set(1.25, 1, .9); knot.position.y = -7.0 * CM; r.add(knot);
      const body = new THREE.Group(); body.position.y = -9.6 * CM; r.add(body);
      body.add(piece(V.oval.outer, [], .45, .2, m, 5));
      body.add(tube(V.oval.ring.map(([x, y]) => [x, y, .24]), .13, m, true));
      body.add(stitches(V.oval.stitch[0], .24, m));
    });
  group.traverse(o => { const ud = o.isMesh && o.material?.userData; if (ud?.gelDepth) { o.customDepthMaterial = ud.gelDepth; o.customDistanceMaterial = ud.gelDistance; } });
  return { group, charms };
}

/** hang the charms from pins along the cork board */
export function hangOnBoard(group, charms, board) {
  const box = new THREE.Box3().setFromObject(board), size = box.getSize(new THREE.Vector3());
  const front = box.max.z + .015, y = box.max.y - size.y * .08;
  const pinMat = new THREE.MeshStandardMaterial({ color: '#c9a25a', metalness: .9, roughness: .3 });
  charms.forEach((c, i) => {
    const x = box.min.x + size.x * (.12 + .76 * i / Math.max(1, charms.length - 1));
    c.root.position.set(x, y, front + .02);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(.018, 12, 8), pinMat); pin.position.set(x, y + .005, front + .012); pin.castShadow = true;
    group.add(pin);
  });
}

/** gel physics step: a damped pendulum per charm, and a lagging second spring that bends the leather.
 *  The swing is a real pendulum: ω² = g / L with L the pin-to-centre-of-mass distance in metres (about 0.6 of the
 *  charm's length; the world is 5 units = 1 m). No breeze: a charm left alone comes to rest and sleeps, so the
 *  scene can stop drawing and the photo mode can start. Fixed 1/120 s sub-steps keep it stable at any frame rate. */
const STEP = 1 / 120, G = 9.81, UNITS_PER_M = 5;
export function stepCharms(charms, dt) {
  const n = Math.min(12, Math.ceil(dt / STEP)), h = dt / Math.max(1, n);
  for (const c of charms) {
    if (c.asleep) continue;
    const L = Math.max(.02, .6 * c.len / UNITS_PER_M);
    for (let k = 0; k < n; k++) {
    c.vel += (-(G / L) * Math.sin(c.angle) - 1.6 * c.vel) * h;
    c.angle += c.vel * h;
    c.lagVel += (-60 * (c.lag + c.vel * .09) - 5.5 * c.lagVel) * h; // the gel trails the swing and overshoots
    c.lag += c.lagVel * h;
    c.sqVel += (-80 * (c.sq - Math.abs(c.vel) * .05) - 6 * c.sqVel) * h;
    c.sq += c.sqVel * h;
    }
    if (Math.abs(c.angle) < 2e-4 && Math.abs(c.vel) < 2e-3 && Math.abs(c.lag) < 2e-4 && Math.abs(c.lagVel) < 2e-3 && Math.abs(c.sq) < 2e-4) {
      Object.assign(c, { angle: 0, vel: 0, lag: 0, lagVel: 0, sq: 0, sqVel: 0, asleep: true });   // at rest: sleep
    }
    c.root.rotation.z = c.angle;
    c.root.updateMatrixWorld(true);
    c.gel.root.value.copy(c.root.matrixWorld); c.gel.rootInv.value.copy(c.root.matrixWorld).invert();
    c.gel.bend.value = THREE.MathUtils.clamp(c.lag, -.35, .35);
    c.gel.squash.value = THREE.MathUtils.clamp(-c.sq, -.08, .08);
  }
}

/** a flick: tapping or dragging a charm sets it swinging */
export function flick(c, amount) { c.asleep = false; c.vel += amount; c.lagVel -= amount * 2.5; }
