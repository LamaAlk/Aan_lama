import * as THREE from 'three';
import { BOOK_PAGE_COUNT } from '../utils/deskBookPages';

export interface PaperDimensions { hinge: number; width: number; depth: number; centerZ: number; baseY: number; thickness: number }
export function turnedSheets(page:number, pageCount=BOOK_PAGE_COUNT) {
 return Math.max(0, Math.min(Math.ceil(pageCount/2), Math.floor(Math.max(1,page)/2)));
}
/** A paper leaf is one physical surface with independent front and back triangle
 * winding. A fixed-length chain of strips curls around the binding, not the cover. */
export function paperLeafPoints(width:number, progress:number, strips=32) {
 const p=THREE.MathUtils.clamp(progress,0,1), points:[number,number][]=[[0,0]];
 let x=0,y=0;
 for(let i=0;i<strips;i++){
  const u=(i+.5)/strips;
  const angle=Math.PI*p+Math.sin(Math.PI*p)*.85*(u-.5);
  x+=width/strips*Math.cos(angle);y+=width/strips*Math.sin(angle);
  points.push([x,y]);
 }
 return points;
}
export function createPhysicalPaper(material:THREE.Material,d:PaperDimensions) {
 const root=new THREE.Group();root.name='physical-paper';
 const stackGeometry=new THREE.BoxGeometry(d.width,d.thickness*.84,d.depth);
 const capacity=300;
 const right=new THREE.InstancedMesh(stackGeometry,material,capacity),left=new THREE.InstancedMesh(stackGeometry,material,capacity);
 right.name='unturned-paper';left.name='turned-paper';
 for(const mesh of [right,left]){mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;root.add(mesh)}
 const strips=32, rows=2, faceVertices=(strips+1)*rows;
 const positions=new Float32Array(faceVertices*2*3),uv=new Float32Array(faceVertices*2*2),indices:number[]=[];
 for(let face=0;face<2;face++){
  const offset=face*faceVertices;
  for(let i=0;i<=strips;i++)for(let j=0;j<rows;j++){
   const v=offset+i*rows+j;uv[v*2]=face?1-i/strips:i/strips;uv[v*2+1]=1-j;
  }
  for(let i=0;i<strips;i++){
   const a=offset+i*rows,b=a+1,c=a+2,e=a+3;
   if(face===0)indices.push(a,b,c,b,e,c);else indices.push(a,c,b,b,c,e);
  }
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setIndex(indices);
 const leaf=new THREE.Mesh(geometry,material);leaf.name='flexible-two-sided-sheet';leaf.castShadow=true;leaf.receiveShadow=true;leaf.frustumCulled=false;leaf.visible=false;root.add(leaf);
 const matrix=new THREE.Matrix4();
 let current=0,total=BOOK_PAGE_COUNT/2,initialized=false;
 let motion:{from:number;to:number;start:number;progress?:number}|null=null;
 let preview:{direction:1|-1;progress:number}|null=null;
 function stack(mesh:THREE.InstancedMesh,n:number,side:number){
  mesh.count=Math.max(0,n);mesh.visible=n>0;
  for(let i=0;i<n;i++){matrix.makeTranslation(d.hinge+side*d.width/2,d.baseY+(i+.5)*d.thickness,d.centerZ);mesh.setMatrixAt(i,matrix)}
  mesh.instanceMatrix.needsUpdate=true;
 }
 function settle(n:number){current=n;stack(left,n,-1);stack(right,total-n,1);leaf.visible=false;motion=null;preview=null}
 function drawLeaf(p:number,fromHeight:number,toHeight:number){
  const points=paperLeafPoints(d.width,p,strips);
  const y=THREE.MathUtils.lerp(fromHeight,toHeight,p);
  for(let face=0;face<2;face++)for(let i=0;i<=strips;i++)for(let j=0;j<rows;j++){
   const v=(face*faceVertices+i*rows+j)*3;
   positions[v]=d.hinge+points[i][0];
   positions[v+1]=y+points[i][1]+(face===0?1:-1)*d.thickness*.25*Math.cos(Math.PI*p);
   positions[v+2]=d.centerZ+(j-.5)*d.depth;
  }
  geometry.attributes.position.needsUpdate=true;geometry.computeVertexNormals();leaf.visible=true;
 }
 function previewLeaf(direction:1|-1,p:number){
  if(motion)return;
  const target=current+direction;if(target<0||target>total)return;
  if(!preview){stack(left,Math.min(current,target),-1);stack(right,total-Math.max(current,target),1)}
  preview={direction,progress:THREE.MathUtils.clamp(p,0,1)};
  const lo=Math.min(current,target),hi=Math.max(current,target);
  drawLeaf(direction===1?preview.progress:1-preview.progress,d.baseY+(total-lo-.5)*d.thickness,d.baseY+(hi-.5)*d.thickness);
 }
 settle(0);
 return {root,previewLeaf,cancelPreview(){if(preview)settle(current)}, get turning(){return motion!==null}, get leftCount(){return current}, get rightCount(){return total-current},
  surfaceY(side:'left'|'right'){return d.baseY+Math.max(1,side==='left'?current:total-current)*d.thickness+.001},
  setPage(page:number,count=BOOK_PAGE_COUNT,animate=true){
   const nextTotal=Math.max(1,Math.min(capacity,Math.ceil(count/2)));
   const target=Math.min(nextTotal,turnedSheets(page,count));
   if(!initialized||nextTotal!==total||(!animate&&(motion||current!==target))){initialized=true;total=nextTotal;settle(target);return}
   if(motion?.to===target||(!motion&&current===target))return;
   if(motion)settle(motion.to);
   if(Math.abs(target-current)!==1){settle(target);return}
   const from=current;const progress=preview?.direction===Math.sign(target-from)?preview.progress:0;preview=null;motion={from,to:target,start:performance.now(),progress};
   stack(left,Math.min(from,target),-1);stack(right,total-Math.max(from,target),1);
  },
  update(now=performance.now()){
   if(!motion)return;
   const {from,to,start,progress=0}=motion,t=Math.min(1,(now-start)/Math.max(100,520*(1-progress))),e=progress+(1-progress)*t*t*(3-2*t);
   const lo=Math.min(from,to),hi=Math.max(from,to);
   drawLeaf(to>from?e:1-e,d.baseY+(total-lo-.5)*d.thickness,d.baseY+(hi-.5)*d.thickness);
   if(t>=1)settle(to);
  },
  dispose(){root.removeFromParent();right.dispose();left.dispose();stackGeometry.dispose();geometry.dispose()}
 };
}
export type PhysicalPaper=ReturnType<typeof createPhysicalPaper>;
