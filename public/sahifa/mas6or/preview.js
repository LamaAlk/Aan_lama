/* «مسطور» — the quick preview box in «الإضافة»: what she is about to add turns slowly on a small studio
 * turntable before it lands on the desk. Its own small renderer (geometry and textures are shared with the scene
 * as objects; each renderer keeps its own GPU copy), drawn only while the panel shows it. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createPreview(host) {
  const canvas = document.createElement('canvas'); canvas.className = 'pv-canvas'; host.append(canvas);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r); const envRT = pm.fromScene(new RoomEnvironment(), .04); scene.environment = envRT.texture; scene.environmentIntensity = .55; pm.dispose();
  const key = new THREE.DirectionalLight(0xffe2c0, 2.6); key.position.set(-2, 4, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xbfd2ff, 1.1); rim.position.set(2.5, 2, -3);
  scene.add(key, rim, new THREE.HemisphereLight(0xfff1de, 0x2a1d14, .35));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 64), new THREE.ShadowMaterial({ opacity: .35 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, 1, .01, 100);
  const turn = new THREE.Group(); scene.add(turn);
  let current = null, raf = 0, last = performance.now(), visible = true, upright = false;
  function size() { const w = host.clientWidth || 300, h = Math.round(w * .56); r.setSize(w, h, false); canvas.style.width = '100%'; canvas.style.height = h + 'px'; camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function frame() {
    const box = new THREE.Box3().setFromObject(turn); if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), rad = Math.max(s.x, s.y, s.z) * .62;
    const d = rad / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.aspect < 1 ? 1.25 : 1);
    if (upright) camera.position.set(c.x, c.y + s.y * .05, c.z + d); else camera.position.set(c.x, c.y + d * .62, c.z + d * .78);
    camera.lookAt(c); floor.position.y = box.min.y - .001;
    key.target.position.copy(c); key.shadow.camera.left = key.shadow.camera.bottom = -rad * 2; key.shadow.camera.right = key.shadow.camera.top = rad * 2; key.shadow.camera.updateProjectionMatrix();
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!visible || !current) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    turn.rotation.y += dt * (upright ? .25 : .45);
    if (upright) turn.rotation.y = Math.sin(now / 2400) * .35;
    r.render(scene, camera);
  }
  const io = new IntersectionObserver(e => { visible = e[0]?.isIntersecting ?? true; }); io.observe(canvas);
  size(); raf = requestAnimationFrame(loop);
  return {
    /** show an object (it is re-parented under the turntable; pass a clone) — upright: wall items face the camera */
    show(obj, { isUpright = false } = {}) {
      if (current) turn.remove(current);
      current = obj; upright = isUpright; turn.rotation.set(0, 0, 0);
      if (obj) { obj.position.set(0, 0, 0); obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); turn.add(obj); const b = new THREE.Box3().setFromObject(obj); obj.position.sub(b.getCenter(new THREE.Vector3())); obj.position.y += (b.max.y - b.min.y) / 2; floor.visible = !upright; frame(); }
    },
    resize: size,
    dispose() { cancelAnimationFrame(raf); io.disconnect(); if (current) turn.remove(current); envRT.dispose(); r.dispose(); r.forceContextLoss?.(); canvas.remove(); },
  };
}
