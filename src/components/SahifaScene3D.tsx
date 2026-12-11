/**
 * مسطور — the 3D view: shows a scene (GLB/glTF) exported from Lama's 3D studio.
 *
 * Ways a scene arrives:
 *  1. «استيراد مشهد» — pick a .glb / .gltf file.
 *  2. From the studio (another page/app): open
 *       https://lamaalk.github.io/Aan_lama/?page=mas6or&view=3d
 *     with window.open, wait for the message { type: 'aan:mas6or-ready' } from that window, then send
 *       win.postMessage({ type: 'aan:scene', name: 'اسم المشهد', glb: <ArrayBuffer of a .glb> }, 'https://lamaalk.github.io', [glb])
 *     The page answers { type: 'aan:scene-received', name }.
 * The last scene is kept on this device (IndexedDB), so it is there next time.
 */
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Upload } from 'lucide-react';

const DB = 'aan-mas6or', STORE = 'scenes', KEY = 'last';
const idb = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function saveScene(v: { name: string; glb: ArrayBuffer }) {
  const db = await idb();
  await new Promise<void>((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, KEY); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
async function loadScene(): Promise<{ name: string; glb: ArrayBuffer } | null> {
  const db = await idb();
  return new Promise((res) => { const r = db.transaction(STORE).objectStore(STORE).get(KEY); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
}

export function SahifaScene3D() {
  const host = useRef<HTMLDivElement | null>(null);
  const api = useRef<{ show: (glb: ArrayBuffer) => Promise<void> } | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  // the viewer
  useEffect(() => {
    const el = host.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
    camera.position.set(2.5, 1.8, 3);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    let model: THREE.Object3D | null = null;
    let raf = 0, alive = true;
    const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    const loop = () => { if (!alive) return; controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
    loop();
    const dispose = (o: THREE.Object3D) => o.traverse((c) => {
      const m = c as THREE.Mesh; m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => { Object.values(mt).forEach((v) => { if (v instanceof THREE.Texture) v.dispose(); }); mt.dispose(); });
    });
    api.current = {
      show: async (glb) => {
        const gltf = await new GLTFLoader().parseAsync(glb, '');
        if (model) { scene.remove(model); dispose(model); }
        model = gltf.scene;
        scene.add(model);
        // frame it
        const box = new THREE.Box3().setFromObject(model);
        const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length() || 1;
        controls.target.copy(c);
        camera.position.copy(c).add(new THREE.Vector3(0.6, 0.45, 0.75).multiplyScalar(s));
        camera.near = s / 200; camera.far = s * 50; camera.updateProjectionMatrix();
      },
    };
    void loadScene().then((v) => { if (v && alive) { setName(v.name); void api.current?.show(v.glb).catch(() => setStatus('تعذّر عرض المشهد المحفوظ')); } }).catch(() => undefined);
    return () => {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      if (model) dispose(model);
      pmrem.dispose(); renderer.dispose(); renderer.domElement.remove(); api.current = null;
    };
  }, []);

  const receive = async (glb: ArrayBuffer, n: string) => {
    setStatus('يُحمَّل المشهد…');
    try {
      await api.current?.show(glb);
      setName(n); setStatus('');
      await saveScene({ name: n, glb });
    } catch {
      setStatus('الملف ليس مشهد GLB/glTF صالحًا');
    }
  };

  // scenes sent from the studio
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; name?: string; glb?: ArrayBuffer } | null;
      if (!d || d.type !== 'aan:scene' || !(d.glb instanceof ArrayBuffer)) return;
      void receive(d.glb, d.name || 'مشهد').then(() => (e.source as Window | null)?.postMessage({ type: 'aan:scene-received', name: d.name }, { targetOrigin: e.origin }));
    };
    window.addEventListener('message', onMsg);
    try { window.opener?.postMessage({ type: 'aan:mas6or-ready' }, '*'); } catch { /* no opener */ }
    return () => window.removeEventListener('message', onMsg);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (f: File | undefined) => { if (f) void f.arrayBuffer().then((b) => receive(b, f.name.replace(/\.(glb|gltf)$/i, ''))); };

  return (
    <div className="relative flex-1 min-h-0" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
      <div ref={host} className="absolute inset-0" aria-label={name ? `المشهد: ${name}` : 'المشهد ثلاثي الأبعاد'} />
      <div dir="rtl" className="absolute top-12 right-4 flex items-center gap-2">
        <label className="inline-flex items-center gap-1.5 rounded-full bg-[#161513] text-white px-3 py-1.5 text-xs font-bold cursor-pointer">
          <Upload size={13} /> استيراد مشهد
          <input type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {name && <span className="rounded-full bg-white/80 dark:bg-black/40 px-3 py-1 text-xs">{name}</span>}
        {status && <span role="status" className="text-xs text-[#8A857C]">{status}</span>}
      </div>
      {!name && !status && <p dir="rtl" className="absolute inset-x-0 top-1/2 text-center text-sm text-[#8A857C] pointer-events-none">صدّري المشهد من الاستديو، أو اسحبي ملف GLB هنا</p>}
    </div>
  );
}
