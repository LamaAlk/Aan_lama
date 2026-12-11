import * as THREE from 'three';
import {solid} from './GeometryFactory';
import {createPhysicalPaper,type PhysicalPaper} from './PhysicalPaper';
const paperRigs=new WeakMap<THREE.Group,PhysicalPaper>();
export const notebookPaperRig=(root:THREE.Group)=>paperRigs.get(root)!;
export type StitchSettings={width?:number;insetScale?:number};
export function notebookModel(cover:THREE.Material,paper:THREE.Material,binding:THREE.Material,showBookmark=true,stitchSettings:StitchSettings={}){
 const root=new THREE.Group();
 const coverThread=new THREE.MeshPhysicalMaterial({color:0xb49a79,roughness:.94,sheen:.35});
 const threadWidth=THREE.MathUtils.clamp(stitchSettings.width??.0032,.0005,.012);
 const frameScale=THREE.MathUtils.clamp(stitchSettings.insetScale??.85,.5,.98);
 const stitchGeometry=new THREE.CapsuleGeometry(threadWidth/2,.012,3,6);
 const stitchUp=new THREE.Vector3(0,1,0);
 const stitchMatrix=new THREE.Matrix4();
 const stitchRotation=new THREE.Quaternion();
 const stitchScale=new THREE.Vector3(1,1,1);
 for(const side of [-1,1]){
 const board=solid({width:1,height:.035,depth:1.5},cover,.016,3);
 board.position.set(side*.502,-.068,0);board.rotation.z=side*.018;root.add(board);
 // Independent sparse saddle stitches following the inset cover perimeter.
 const outline=new THREE.Path();const x=.5*frameScale,z=.75*frameScale,r=.023*frameScale;
 outline.moveTo(-x+r,-z);outline.lineTo(x-r,-z);outline.quadraticCurveTo(x,-z,x,-z+r);outline.lineTo(x,z-r);outline.quadraticCurveTo(x,z,x-r,z);outline.lineTo(-x+r,z);outline.quadraticCurveTo(-x,z,-x,z-r);outline.lineTo(-x,-z+r);outline.quadraticCurveTo(-x,-z,-x+r,-z);
 const count=64;const stitches=new THREE.InstancedMesh(stitchGeometry,coverThread,count);
 for(let i=0;i<count;i++){const u=(i+.5)/count,p=outline.getPointAt(u),t=outline.getTangentAt(u);stitchRotation.setFromUnitVectors(stitchUp,new THREE.Vector3(t.x,0,t.y).normalize());stitchMatrix.compose(new THREE.Vector3(p.x,.018,p.y),stitchRotation,stitchScale);stitches.setMatrixAt(i,stitchMatrix)}
 stitches.name='notebook-cover-stitch-frame';stitches.userData={threadWidth,frameScale};stitches.instanceMatrix.needsUpdate=true;stitches.castShadow=true;stitches.receiveShadow=true;board.add(stitches);
 }
 const rig=createPhysicalPaper(paper,{hinge:0,width:.94,depth:1.44,centerZ:0,baseY:-.048,thickness:.0026});
 root.add(rig.root);paperRigs.set(root,rig);
 const spine=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.46,32),binding);spine.rotation.x=Math.PI/2;spine.position.y=-.025;root.add(spine);
 const thread=new THREE.MeshPhysicalMaterial({color:0x92724e,roughness:.85});
 for(let i=0;i<9;i++){const z=-.61+i*.15;const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.04,.044,z-.018),new THREE.Vector3(0,.029,z),new THREE.Vector3(.04,.044,z+.018)]);root.add(new THREE.Mesh(new THREE.TubeGeometry(curve,12,.003,6,false),thread))}
 if(showBookmark){
 const ribbon=new THREE.PlaneGeometry(.065,.48,4,32);ribbon.rotateX(-Math.PI/2);const rp=ribbon.attributes.position;for(let i=0;i<rp.count;i++){const z=rp.getZ(i);rp.setY(i,.012-.043*Math.sin((z+.24)/.48*Math.PI))}ribbon.computeVertexNormals();
 const bookmark=new THREE.Mesh(ribbon,new THREE.MeshPhysicalMaterial({color:0x8c1728,roughness:.65,sheen:1,sheenColor:new THREE.Color(0xb84450),side:THREE.DoubleSide}));bookmark.position.set(.02,0,.91);root.add(bookmark);
 }
 return root;
}
