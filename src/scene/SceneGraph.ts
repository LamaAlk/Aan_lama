import * as THREE from 'three';
import { SceneManager } from './SceneManager';
export type TransformData={position:[number,number,number];rotation:[number,number,number];scale:[number,number,number]};
export class SceneGraph {
 constructor(readonly manager:SceneManager){}
 group(id:string,parent?:string){return this.manager.register(id,new THREE.Group(),parent)}
 get(id:string){const o=this.manager.objects.get(id);if(!o)throw Error('Unknown scene node: '+id);return o}
 transform(id:string,patch:Partial<TransformData>){
 const o=this.get(id);
 for(const value of [patch.position,patch.rotation,patch.scale])if(value&&(value.length!==3||!value.every(Number.isFinite)))throw Error('Invalid transform');
 if(patch.scale?.some(v=>v===0))throw Error('Singular scale');
 if(patch.position)o.position.fromArray(patch.position);
 if(patch.rotation)o.rotation.set(...patch.rotation);
 if(patch.scale)o.scale.fromArray(patch.scale);
 o.updateMatrixWorld(true);
 }
 attach(id:string,parent?:string,preserveWorld=true){
 const o=this.get(id),p=parent?this.get(parent):this.manager.scene;
 for(let n:THREE.Object3D|null=p;n;n=n.parent)if(n===o)throw Error('Cyclic scene attachment');
 if(preserveWorld)p.attach(o);else p.add(o);
 }
 snapshot(){return Array.from(this.manager.objects,([id,o])=>({id,parent:o.parent?.userData.sceneId??null,position:o.position.toArray(),rotation:[o.rotation.x,o.rotation.y,o.rotation.z],scale:o.scale.toArray()}))}
}
export function createRoomGraph(manager:SceneManager){
 const graph=new SceneGraph(manager);
 graph.group('room');
 graph.group('floor','room');
 graph.group('wall','room');
 graph.group('board','wall');
 graph.group('board-frame','board');
 graph.group('board-surface','board');
 graph.group('board-content','board-surface');
 graph.group('table','room');
 graph.group('calendar','table');
 graph.group('notebook','table');
 graph.group('books','table');
 graph.group('timeline','table');
 graph.group('lights','room');
 return graph;
}
export function createBookGraph(graph:SceneGraph,id:string,parent='books'){
 graph.group(id,parent);
 for(const part of ['front-cover','rear-cover','binding','left-pages','right-pages','turning-page','ribbon'])graph.group(id+'/'+part,id);
 graph.group(id+'/cover-decoration',id+'/front-cover');
 graph.group(id+'/page-decoration',id+'/turning-page');
 return graph.get(id);
}
