import * as THREE from 'three';
export type Dimensions={width:number;height:number;depth:number};
function positive(...values:number[]){if(values.some(v=>!Number.isFinite(v)||v<=0))throw Error('Invalid geometry dimensions')}
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const MAX_TRIANGLES_PER_MESH=1_000_000;
export function triangleCount(g:THREE.BufferGeometry){return Math.floor((g.index?.count??g.attributes.position.count)/3)}
export function validateGeometry(g:THREE.BufferGeometry){if(triangleCount(g)>MAX_TRIANGLES_PER_MESH){g.dispose();throw Error('Geometry exceeds one million triangles')}return g}
export function solid(d:Dimensions,material:THREE.Material,radius=0,segments=1){
 positive(d.width,d.height,d.depth);
 const mesh=new THREE.Mesh(validateGeometry(radius>0?new RoundedBoxGeometry(d.width,d.height,d.depth,Math.max(1,Math.min(143,Math.floor(Number.isFinite(segments)?segments:1))),Math.min(radius,d.width/2,d.height/2,d.depth/2)):new THREE.BoxGeometry(d.width,d.height,d.depth)),material);
 mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
export function framedBoard(width:number,height:number,depth:number,rail:number,frame:THREE.Material,surface:THREE.Material,panelSegments:readonly [number,number]=[1,1]){
 positive(width,height,depth,rail);
 if(rail<=0||rail*2>=Math.min(width,height))throw Error('Invalid frame width');
 const group=new THREE.Group();
 const [segmentsX,segmentsY]=panelSegments;
 const panel=new THREE.Mesh(validateGeometry(new THREE.BoxGeometry(width-2*rail,height-2*rail,depth*.6,segmentsX,segmentsY,1)),surface);
 panel.castShadow=true;panel.receiveShadow=true;group.add(panel);
 const points=[[-width/2,-height/2],[width/2,-height/2],[width/2,height/2],[-width/2,height/2]];
 const inner=points.map(([x,y])=>[x-Math.sign(x)*rail,y-Math.sign(y)*rail]);
 for(let i=0;i<4;i++){const j=(i+1)%4;const shape=new THREE.Shape();[points[i],points[j],inner[j],inner[i]].forEach(([x,y],k)=>k?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});g.translate(0,0,-depth/2);const mesh=new THREE.Mesh(g,frame);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh)}
 return group;
}
export function bookPage(width:number,height:number,material:THREE.Material,segments=24,crossSegments=1){
 positive(width,height);
 const nx=Math.max(1,Math.min(500000,Math.floor(Number.isFinite(segments)?segments:24)));const ny=Math.max(1,Math.min(Math.floor(500000/nx),Math.floor(Number.isFinite(crossSegments)?crossSegments:1)));
 const g=new THREE.PlaneGeometry(width,height,nx,ny);g.rotateX(-Math.PI/2);g.translate(width/2,0,0);
 // Keep UVs proportional to the initial arc length while concentrating loops at the hinge.
 const positions=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<positions.count;i++){
  const u=Math.pow(uv.getX(i),1.4);
  positions.setX(i,u*width);
  uv.setX(i,u);
 }
 const mesh=new THREE.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
export function bendPage(mesh:THREE.Mesh<THREE.PlaneGeometry>,width:number,angle:number,curve:number){
 const p=mesh.geometry.attributes.position;
 for(let i=0;i<p.count;i++){const u=mesh.geometry.attributes.uv.getX(i);const x=u*width;const a=angle+curve*u;const dx=Math.abs(curve)<1e-6?x*Math.cos(angle):width*(Math.sin(a)-Math.sin(angle))/curve;const y=Math.abs(curve)<1e-6?x*Math.sin(angle):width*(Math.cos(angle)-Math.cos(a))/curve;p.setX(i,dx);p.setY(i,y)}
 p.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();
}

/** Count actual mesh triangles, including all independent components of a model. */
export function modelPolygonStats(root:THREE.Object3D){
 let triangles=0,vertices=0,meshes=0;
 root.traverse(o=>{if(o instanceof THREE.Mesh){const copies=o instanceof THREE.InstancedMesh?o.count:1;meshes++;triangles+=triangleCount(o.geometry)*copies;vertices+=o.geometry.attributes.position.count*copies}});
 return {triangles,vertices,meshes};
}
