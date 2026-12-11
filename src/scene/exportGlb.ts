/**
 * «تصدير المشهد لبليندر»: saves the desk scene as it is now (shapes, pictures, places, lights, camera)
 * into one .glb file that Blender opens with File → Import → glTF 2.0.
 *
 * What the code paints live each frame (post effects, the sky, half-float maps, render targets)
 * has no picture to save; those maps are set aside for the moment of export and put back.
 */
import * as THREE from 'three';
import type { SceneManager } from './SceneManager';

let active: SceneManager | null = null;
export const setActiveSceneForExport = (m: SceneManager | null) => {
  active = m;
};
export const EXPORT_GLB_EVENT = 'raqim:export-glb';

const savable = (t: unknown): boolean => {
  if (!(t instanceof THREE.Texture)) return false;
  if ((t as THREE.Texture).isRenderTargetTexture || t instanceof THREE.CompressedTexture || t instanceof THREE.DataTexture) return false;
  const img = (t as THREE.Texture).image as unknown;
  return (
    (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0) ||
    (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement && img.width > 0) ||
    (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) ||
    (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas)
  );
};

/** The scene as .glb bytes (shared by the admin button and the build-time export). */
export async function sceneGlbData(): Promise<ArrayBuffer> {
  const m = active;
  if (!m) throw Error('المشهد ثلاثي الأبعاد غير مفتوح');
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const restore: Array<() => void> = [];
  const hidden: THREE.Object3D[] = [];
  m.scene.traverse((o) => {
    if (!o.name && typeof o.userData.sceneId === 'string') o.name = o.userData.sceneId;
    // helpers and screen-space bits are not part of the room
    if ((o as THREE.Object3D & { isHelper?: boolean }).isHelper || o.type.endsWith('Helper') || o instanceof THREE.Sprite) {
      if (o.visible) {
        o.visible = false;
        hidden.push(o);
      }
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const rec = mat as unknown as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        const v = rec[key];
        if (v instanceof THREE.Texture && !savable(v)) {
          rec[key] = null;
          restore.push(() => {
            rec[key] = v;
          });
        }
      }
    }
  });
  const bg = m.scene.background;
  const env = m.scene.environment;
  m.scene.background = null;
  m.scene.environment = null;
  try {
    m.camera.name = m.camera.name || 'raqim_camera';
    const cam = m.camera.clone();
    cam.name = 'cam_current_view';
    m.scene.add(cam);
    restore.push(() => m.scene.remove(cam));
    return (await new GLTFExporter().parseAsync(m.scene, {
      binary: true,
      onlyVisible: true,
      maxTextureSize: 2048,
    })) as ArrayBuffer;
  } finally {
    restore.reverse().forEach((f) => f());
    hidden.forEach((o) => (o.visible = true));
    m.scene.background = bg;
    m.scene.environment = env;
  }
}

export async function exportSceneGlb(): Promise<{ ok: boolean; bytes?: number; error?: string }> {
  try {
    const data = await sceneGlbData();
    const blob = new Blob([data], { type: 'model/gltf-binary' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const d = new Date();
    a.download = `raqim-desk-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.glb`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return { ok: true, bytes: data.byteLength };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

if (typeof window !== 'undefined') {
  // build-time export (scripts/export-scene.mjs opens the site with ?export-scene)
  if (location.search.includes('export-scene')) {
    const w = window as unknown as Record<string, unknown>;
    w.__raqimSceneReady = () => {
      let meshes = 0;
      active?.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible) meshes++;
      });
      return meshes;
    };
    w.__raqimSceneGlbBase64 = async () => {
      const bytes = new Uint8Array(await sceneGlbData());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    };
    w.__raqimSceneOutline = () => {
      const out: Array<{ name: string; type: string; depth: number; meshes: number }> = [];
      const walk = (o: THREE.Object3D, depth: number) => {
        if (!o.visible) return;
        let meshes = 0;
        o.traverse((c) => {
          if ((c as THREE.Mesh).isMesh && c.visible) meshes++;
        });
        out.push({ name: o.name || o.userData.sceneId || '', type: o.type, depth, meshes });
        if (depth < 4) o.children.forEach((c) => walk(c, depth + 1));
      };
      if (active) walk(active.scene, 0);
      return out;
    };
  }
  window.addEventListener(EXPORT_GLB_EVENT, () => {
    void exportSceneGlb().then((r) => {
      if (!r.ok) window.alert('تعذّر التصدير: ' + r.error);
    });
  });
}
