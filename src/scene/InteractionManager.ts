import * as THREE from 'three';
import { SceneManager } from './SceneManager';
export class InteractionManager {
 private canvas:HTMLCanvasElement;
 private drag:{id:string;object:THREE.Object3D;plane:THREE.Plane;offset:THREE.Vector3;pointer:number}|null=null;
 private orbit:{pointer:number;x:number;y:number;started:boolean}|null=null;
 private wheel=(e:WheelEvent)=>{if(this.onLookDrag||!this.canOrbit())return;e.preventDefault();this.manager.zoomCamera(e.deltaY*.025)};
 private press:{pointer:number;x:number;y:number;id:string|null;moved:boolean;modified:boolean}|null=null;
 private ray=new THREE.Raycaster();
 private touchTap:{id:string;x:number;y:number;time:number}|null=null;
 private openContext=(e:MouseEvent)=>{
  const hit=this.manager.pick(e.clientX,e.clientY);
  if(hit&&this.bookActions?.context(hit.id))e.preventDefault();
 };
 private doubleClick=(e:MouseEvent)=>{
  const hit=this.manager.pick(e.clientX,e.clientY);
  if(hit)this.bookActions?.lift(hit.id);
 };
 constructor(private manager:SceneManager,private onSelect:(id:string|null,materialIndex?:number)=>void,private canDrag:(id:string)=>boolean=()=>false,private onCommit:(id:string,position:THREE.Vector3)=>void=()=>{},private onActivate:(id:string,event:PointerEvent)=>void=()=>{},private canOrbit:(pointerType?:string)=>boolean=()=>true,private bookActions?:{context:(id:string)=>boolean;lift:(id:string)=>void},private onOrbitStart:()=>void=()=>{},private onSceneTap:(id:string|null,event:PointerEvent)=>void=()=>{},private onLookDrag?:(dx:number,dy:number,start:boolean)=>void){
 this.canvas=manager.renderer.domElement;this.canvas.addEventListener('wheel',this.wheel,{passive:false});
 this.canvas.addEventListener('contextmenu',this.openContext);this.canvas.addEventListener('dblclick',this.doubleClick);
 this.canvas.addEventListener('pointerdown',this.down);this.canvas.addEventListener('pointermove',this.move);this.canvas.addEventListener('pointerup',this.up);this.canvas.addEventListener('pointercancel',this.cancel);this.canvas.addEventListener('lostpointercapture',this.cancel);
 }
 private down=(e:PointerEvent)=>{
 if(e.button!==0||this.press||this.drag||this.orbit)return;
 const hit=this.manager.pick(e.clientX,e.clientY);this.onSelect(hit?.id??null,hit?.materialIndex);
 this.press={pointer:e.pointerId,x:e.clientX,y:e.clientY,id:e.shiftKey?null:hit?.id??null,moved:false,modified:e.shiftKey||e.altKey||e.ctrlKey||e.metaKey};
 if(!hit||!this.canDrag(hit.id)||e.shiftKey){if(this.canOrbit(e.pointerType))this.orbit={pointer:e.pointerId,x:e.clientX,y:e.clientY,started:false};this.canvas.setPointerCapture(e.pointerId);e.preventDefault();return;}
 const origin=hit.object.getWorldPosition(new THREE.Vector3());
 const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),hit.point);
 this.drag={id:hit.id,object:hit.object,plane,offset:origin.sub(hit.point),pointer:e.pointerId};
 this.canvas.setPointerCapture(e.pointerId);e.preventDefault();
 };
 private move=(e:PointerEvent)=>{
 const press=this.press;
 if(press?.pointer===e.pointerId&&!press.moved){
  if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<5)return;
  press.moved=true;
 }
 const orbit=this.orbit;
 if(orbit?.pointer===e.pointerId){
  const start=!orbit.started;
  if(start){orbit.started=true;this.onOrbitStart()}
  const horizontal=e.clientX-orbit.x;
  const vertical=e.clientY-orbit.y;
  if(this.onLookDrag)this.onLookDrag(horizontal,vertical,start);
  else this.manager.orbitCamera(horizontal,e.pointerType==='mouse'?-vertical:vertical);
  orbit.x=e.clientX;
  orbit.y=e.clientY;
  e.preventDefault();
  return;
 }
 const d=this.drag;if(!d||d.pointer!==e.pointerId)return;
 const r=this.canvas.getBoundingClientRect();if(!r.width||!r.height)return;
 this.ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),this.manager.camera);
 const p=this.ray.ray.intersectPlane(d.plane,new THREE.Vector3());if(!p)return;
 p.add(d.offset);d.object.parent?.worldToLocal(p);d.object.position.copy(p);d.object.updateMatrixWorld(true);e.preventDefault();
 };
 private up=(e:PointerEvent)=>{
 const press=this.press;
 if(press?.pointer===e.pointerId){
  this.press=null;
  if(!press.moved&&press.id){
   const tap=this.touchTap;
   if(e.pointerType==='touch'&&tap?.id===press.id&&e.timeStamp-tap.time<340&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<22){
    this.touchTap=null;
    this.bookActions?.lift(press.id);
   }else{
    this.touchTap=e.pointerType==='touch'?{id:press.id,x:e.clientX,y:e.clientY,time:e.timeStamp}:null;
    this.onActivate(press.id,e);
   }
  }
  if(!press.moved&&!press.modified)this.onSceneTap(press.id,e);
 }
 if(this.orbit?.pointer===e.pointerId){this.orbit=null;if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);return;}const d=this.drag;if(!d||d.pointer!==e.pointerId)return;this.drag=null;if(press?.moved)this.onCommit(d.id,d.object.position.clone());if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId)};
 private cancel=(e:PointerEvent)=>{if(this.press?.pointer===e.pointerId)this.press=null;if(this.drag?.pointer===e.pointerId||this.orbit?.pointer===e.pointerId)this.up(e)};
 dispose(){this.canvas.removeEventListener('contextmenu',this.openContext);this.canvas.removeEventListener('dblclick',this.doubleClick);this.canvas.removeEventListener('wheel',this.wheel);this.orbit=null;this.press=null;this.canvas.removeEventListener('pointerdown',this.down);this.canvas.removeEventListener('pointermove',this.move);this.canvas.removeEventListener('pointerup',this.up);this.canvas.removeEventListener('pointercancel',this.cancel);this.canvas.removeEventListener('lostpointercapture',this.cancel);this.drag=null}
}
