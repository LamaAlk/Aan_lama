import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {modelPolygonStats} from './GeometryFactory';
export const openModels={table:'WoodenTable_01',books:'book_encyclopedia_set_01'} as const;
export function disposeModel(root:THREE.Object3D){
 const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>(),ts=new Set<THREE.Texture>();
 root.traverse(o=>{if(o instanceof THREE.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m)}});
 for(const m of ms){for(const v of Object.values(m))if(v instanceof THREE.Texture)ts.add(v);m.dispose()}gs.forEach(g=>g.dispose());ts.forEach(t=>t.dispose());
}
export async function loadOpenModel(id:string,size:THREE.Vector3,anisotropy:number){
 const response=await fetch('https://api.polyhaven.com/files/'+encodeURIComponent(id));
 if(!response.ok)throw Error('Asset manifest unavailable: '+id);
 const manifest=await response.json();
 const variants=manifest.gltf??{};
 const file=id===openModels.books?(variants['8k']?.gltf??variants['4k']?.gltf??variants['2k']?.gltf??variants['1k']?.gltf):variants['2k']?.gltf;
 if(!file?.url)throw Error('glTF unavailable: '+id);
 const gltf=await new GLTFLoader().loadAsync(file.url);
 const root=gltf.scene;
 try{
 if(modelPolygonStats(root).triangles>(id===openModels.books?1_000_000:4_500))throw Error('Model exceeds polygon budget');
 const bounds=new THREE.Box3().setFromObject(root),original=bounds.getSize(new THREE.Vector3());
 if(Math.min(original.x,original.y,original.z)<=0)throw Error('Invalid model bounds');
 root.scale.multiply(size.clone().divide(original));root.updateMatrixWorld(true);
 const fitted=new THREE.Box3().setFromObject(root);const center=fitted.getCenter(new THREE.Vector3());
 root.position.sub(center);
 root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material])for(const v of Object.values(m))if(v instanceof THREE.Texture){v.anisotropy=Math.min(16,anisotropy);v.needsUpdate=true}}});
 return root;
 }catch(e){disposeModel(root);throw e}
}
