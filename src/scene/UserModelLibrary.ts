import * as THREE from 'three';
import { disposeModel } from './OpenModels';
export const MODEL_CHANGE='raqim:user-model-change';
export type ModelSlot='calendar'|'extra';
export type ModelRecord={id:string;name:string;file:Blob;format:string;thumbnail?:string};
const db=()=>new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('raqim-model-library',1);r.onupgradeneeded=()=>r.result.createObjectStore('models',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function request<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('models',mode);const r=run(tx.objectStore('models'));tx.oncomplete=()=>{d.close();resolve(r.result)};tx.onerror=()=>{d.close();reject(tx.error)};tx.onabort=()=>{d.close();reject(tx.error)}})}
export const listModels=()=>request('readonly',s=>s.getAll()) as Promise<ModelRecord[]>;
export const getModel=(id:string)=>request('readonly',s=>s.get(id)) as Promise<ModelRecord | undefined>;
export async function importModel(file:File){const format=file.name.split('.').pop()?.toLowerCase()||'';if(!['fbx','obj','glb'].includes(format))throw Error('صيغة غير مدعومة');const record:ModelRecord={id:crypto.randomUUID(),name:file.name,file,format};const model=await loadModel(record);try{record.thumbnail=renderModelThumbnail(model)}finally{disposeModel(model)}await request('readwrite',s=>s.put(record));return record}
export function modelSelection(slot:ModelSlot){return localStorage.getItem('raqim.model.'+slot)||''}
export function selectModel(slot:ModelSlot,id:string){localStorage.setItem('raqim.model.'+slot,id);window.dispatchEvent(new Event(MODEL_CHANGE))}
export async function loadModel(record:ModelRecord){const bytes=await record.file.arrayBuffer();let root:THREE.Object3D;if(record.format==='fbx'){const {FBXLoader}=await import('three/addons/loaders/FBXLoader.js');root=new FBXLoader().parse(bytes,'')}else if(record.format==='obj'){const {OBJLoader}=await import('three/addons/loaders/OBJLoader.js');root=new OBJLoader().parse(new TextDecoder().decode(bytes))}else{const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');root=(await new GLTFLoader().parseAsync(bytes,'')).scene;}root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(root);if(bounds.isEmpty()){disposeModel(root);throw Error('المجسم لا يحتوي على هندسة')}root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}});return root}

export type ModelPlacement={id:string;x:number;z:number};
export const MODEL_DRAG_TYPE='application/x-raqim-model';
const PLACEMENTS='raqim.model.placements.v1';
export function modelPlacements():ModelPlacement[]{
 try{const raw=localStorage.getItem(PLACEMENTS);if(raw){const v=JSON.parse(raw);return Array.isArray(v)?v.filter(p=>typeof p.id==='string'&&Number.isFinite(p.x)&&Number.isFinite(p.z)):[]}}catch{}
 const old=modelSelection('extra');return old?[{id:old,x:3.1,z:-.35}]:[];
}
export function placeModel(id:string,x?:number,z?:number){
 const current=modelPlacements(),old=current.find(p=>p.id===id),index=current.length;
 const next={id,x:x??old?.x??(2.4+index%3*.8),z:z??old?.z??(.65-Math.floor(index/3)*.65)};
 localStorage.setItem(PLACEMENTS,JSON.stringify([...current.filter(p=>p.id!==id),next]));window.dispatchEvent(new Event(MODEL_CHANGE));
}
export function hideModel(id:string){
 localStorage.setItem(PLACEMENTS,JSON.stringify(modelPlacements().filter(p=>p.id!==id)));window.dispatchEvent(new Event(MODEL_CHANGE));
}
export function renderModelThumbnail(model:THREE.Object3D):string|undefined{
 let renderer:THREE.WebGLRenderer|undefined;
 try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setSize(240,180);renderer.setClearColor(0x27221e,0);
  const scene=new THREE.Scene(),bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  const clone=model.clone(true),scale=1.5/Math.max(.001,size.x,size.y,size.z);const group=new THREE.Group();group.add(clone);group.scale.setScalar(scale);clone.position.sub(center);scene.add(group);
  scene.add(new THREE.HemisphereLight(0xfff8eb,0x746556,2.5));const key=new THREE.DirectionalLight(0xffffff,3);key.position.set(3,5,4);scene.add(key);
  const camera=new THREE.PerspectiveCamera(36,240/180,.1,30);camera.position.set(3,2.5,3.5);camera.lookAt(0,0,0);renderer.render(scene,camera);
  return renderer.domElement.toDataURL('image/png');
 }catch{return undefined}finally{renderer?.dispose();renderer?.forceContextLoss()}
}
export async function ensureModelThumbnail(record:ModelRecord){
 if(record.thumbnail)return record;
 const model=await loadModel(record);try{const thumbnail=renderModelThumbnail(model);if(!thumbnail)return record;const next={...record,thumbnail};await request('readwrite',s=>s.put(next));return next;}finally{disposeModel(model)}
}
