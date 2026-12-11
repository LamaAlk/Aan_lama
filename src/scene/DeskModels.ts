import * as THREE from 'three';
import {solid} from './GeometryFactory';
export function calendarModel(paper:THREE.Material,leather:THREE.Material){
 // The calendar lies open upward: the spiral runs across the middle, the month page is flipped up
 // behind it and the day page lies in front. Each page is 1.9 x 1 (DeskSurfaceProjection matches).
 const root=new THREE.Group();
 const ringZ=CALENDAR_RING_Z,page=CALENDAR_PAGE_DEPTH;
 for(const side of [-1,1]){
  const base=solid({width:2,height:.045,depth:page+.08},leather,.02,4);
  base.position.set(0,-.025,ringZ+side*(.03+(page+.08)/2));root.add(base);
 }
 // The stack is one volume. Pigmented edge bands keep the paper strata visible
 // without the sub-pixel gaps of 24 coplanar-looking sheets.
 const sheetStack=(thickness:number,rows:number)=>{
  const geometry=new THREE.BoxGeometry(1.9,thickness,page,1,rows,1);
  const position=geometry.attributes.position;
  const bands=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++){
   const row=Math.round((position.getY(i)/thickness+.5)*rows);
   bands.fill(row%2===0?.93:1,i*3,i*3+3);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(bands,3));
  const edge=new THREE.MeshStandardMaterial({color:'#e6d8bd',vertexColors:true,roughness:.9});
  const stack=new THREE.Mesh(geometry,[edge,edge,paper,edge,edge,edge]);
  stack.castShadow=stack.receiveShadow=true;
  return stack;
 };
 const day=sheetStack(.0646,16);day.position.set(0,.03105,ringZ+.04+page/2);root.add(day);
 const month=sheetStack(.02,4);month.position.set(0,.0075,ringZ-.04-page/2);root.add(month);
 const metal=new THREE.MeshPhysicalMaterial({color:0xb49a65,metalness:.85,roughness:.28});
 const ring=new THREE.TorusGeometry(.052,.009,12,40);
 const rings=new THREE.InstancedMesh(ring,metal,12);for(let i=0;i<12;i++)rings.setMatrixAt(i,new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(-.82+i*.149,.03,ringZ));rings.instanceMatrix.needsUpdate=true;rings.castShadow=true;root.add(rings);
 return root;
}
/** Where the spiral of the open calendar runs and how deep each of its two pages is (local units). */
export const CALENDAR_RING_Z=.06,CALENDAR_PAGE_DEPTH=1;
