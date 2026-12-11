import * as THREE from 'three';
import {createPhysicalPaper} from './PhysicalPaper';
import {bootTask} from '../utils/bootProfiler';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '../assets/binder/binder.glb?url';
import normalUrl from '../assets/binder/normal.webp';
import surfaceUrl from '../assets/binder/surface.webp';
import maskUrl from '../assets/binder/regions.png';
import regions from '../assets/binder/regions.json';

const colorUrl = `${import.meta.env.BASE_URL}binder/binder-notebook.svg`;
export { colorUrl as binderColorUrl, maskUrl as binderMaskUrl, regions as binderRegions };
export const BINDER_REGION_SELECT = 'raqim:binder-region-select';

export interface BinderRegionLook {
  tint?: string;
  roughness?: number;
  metalness?: number;
  relief?: number;
}

export const binderRegionDefaults = { tint: '#ffffff', roughness: 1, metalness: 1, relief: 1 };

export async function loadBinderAtlas(anisotropy: number, paperMaterial?:THREE.Material) {
  const loader = new THREE.TextureLoader();
  const textureTasks = [colorUrl, normalUrl, surfaceUrl].map((url,i) => bootTask('binder: '+['color atlas','normal map','surface map'][i],()=>loader.loadAsync(url)));
  const [asset, ...maps] = await Promise.allSettled([bootTask('binder: GLB decode',()=>new GLTFLoader().loadAsync(modelUrl)), ...textureTasks] as const);
  const textures = maps.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  const model = asset.status === 'fulfilled' ? asset.value.scene.children[0] : undefined;
  if (!(model instanceof THREE.Mesh) || textures.length !== 3) {
    if (model instanceof THREE.Mesh) {
      model.geometry.dispose();
      for (const material of Array.isArray(model.material) ? model.material : [model.material]) material.dispose();
    }
    textures.forEach(texture => texture.dispose());
    throw Error('تعذّر تحميل مجسّم الدفتر أو خرائطه');
  }

  const [color, normal, surface] = textures;
  color.colorSpace = THREE.SRGBColorSpace;
  for (const texture of textures) {
    texture.flipY = false;
    texture.anisotropy = Math.min(8, anisotropy);
    texture.needsUpdate = true;
  }

  const geometry = model.geometry;
  geometry.clearGroups();
  const original = Array.isArray(model.material) ? model.material : [model.material];
  const materials = regions.map(({ start, count }, index) => {
    geometry.addGroup(start, count, index);
    return new THREE.MeshStandardMaterial({
      map: color, normalMap: normal, roughnessMap: surface, metalnessMap: surface,
      roughness: 1, metalness: 1, side: THREE.DoubleSide,
    });
  });
  model.material = materials;
  // Preserve the atlas, original vertex positions and material indices. Only the
  // explicitly labelled paper regions move into their own independently addressable mesh.
  const paperRegions = new Set([0, 1, 2, 12, 18, 19, 20, 21, 23, 24]);
  geometry.clearGroups();
  regions.forEach(({ start, count }, index) => {
    if(!paperRegions.has(index))geometry.addGroup(start, count, index);
  });
  model.name = 'binder-original-leather';
  original.forEach(material => material.dispose());
  model.castShadow = model.receiveShadow = true;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 2 / (bounds.max.x - bounds.min.x);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

  const root = new THREE.Group();
  root.add(model);
  // Match the original binder's page projection and surface height.
  const paper=createPhysicalPaper(paperMaterial??materials[2],{hinge:-.09,width:.67,depth:.95,centerZ:0,baseY:.089-.042,thickness:.0007});
  root.add(paper.root);
  return {
    root,
    paper,
    apply(looks: Readonly<Record<number, BinderRegionLook>> = {}) {
      materials.forEach((material, index) => {
        const look = { ...binderRegionDefaults, ...looks[index] };
        material.color.set(look.tint);
        material.roughness = look.roughness;
        material.metalness = look.metalness;
        material.normalScale.setScalar(look.relief);
      });
    },
    dispose() {
      root.removeFromParent();
      geometry.dispose();
      paper.dispose();
      materials.forEach(material => material.dispose());
      textures.forEach(texture => texture.dispose());
    },
  };
}
