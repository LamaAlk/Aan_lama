import * as THREE from 'three';
import {keepInsideView,magnetize,type ViewLimits} from './ViewLimits';
import { RenderEffects } from './RenderEffects';
import {beginBootPhase, recordFrame, wantsFrameSamples} from '../utils/bootProfiler';
import {setActiveSceneForExport} from './exportGlb';

export const deskDepthScale = (step:number) => 1.13 ** -THREE.MathUtils.clamp(step,-2,2);

export type CameraAxis = 'x' | 'y' | 'z';
export type CameraField = 'position' | 'rotation';
export type CameraTransform = Record<CameraField, Record<CameraAxis, number>>;

export class SceneManager {
 readonly scene = new THREE.Scene();
 readonly camera = new THREE.PerspectiveCamera(45,1,0.01,200);
 readonly renderer: THREE.WebGLRenderer;
 readonly objects = new Map<string,THREE.Object3D>();
 readonly raycaster = new THREE.Raycaster();
 readonly effects:RenderEffects;
 onFrame?: () => void;
 onAfterRender?: () => void;
 private firstRender = true;
 private observer: ResizeObserver;
 private frame = 0;
 private disposed = false;
 private target = new THREE.Vector3(0,0.8,0);
 private destination: {position:THREE.Vector3;target:THREE.Vector3;fov:number;orbit:boolean;orientation?:THREE.Quaternion}|null=null;
 private previous=0;

 private frameSurface:'table'|'wall'|null=null;
 private frameOffset=0;
 private frameOffsetGoal=0;
 private frameDepth=0;
 private frameDepthGoal=0;
 private frameLift=0;
 private frameLiftGoal=0;
 lockFrame(surface:'table'|'wall',offset=0,depth=0,lift=0){
  const changed=this.frameSurface!==surface;
  this.frameSurface=surface;
  this.frameOffsetGoal=THREE.MathUtils.clamp(Number.isFinite(offset)?offset:0,0,1);
  this.frameDepthGoal=Number.isFinite(depth)?THREE.MathUtils.clamp(depth,-2,2):0;
  this.frameLiftGoal=Number.isFinite(lift)?THREE.MathUtils.clamp(lift,-1,1):0;
  if(changed){this.frameOffset=this.frameOffsetGoal;this.frameDepth=this.frameDepthGoal;this.frameLift=this.frameLiftGoal}
  this.destination=null;
  this.constrainFrame();
 }
 private constrainFrame(){
 if(!this.frameSurface)return;
 const root=this.objects.get(this.frameSurface);const mesh=root?.children.find(o=>o instanceof THREE.Mesh);if(!mesh)return;
 mesh.updateWorldMatrix(true,false);const box=new THREE.Box3().setFromObject(mesh);const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
 const top=this.frameSurface==='table',halfW=size.x*.5,halfH=(top?size.z:size.y)*.5;
 const tangent=Math.tan(THREE.MathUtils.degToRad(this.camera.fov*.5));const framingDistance=.995*Math.min(halfH,halfW/Math.max(.001,this.camera.aspect))/tangent;
 const distance=framingDistance * deskDepthScale(this.frameDepth);
 const travel=Math.max(0,halfW-framingDistance*tangent*this.camera.aspect);center.x+=travel*(2*this.frameOffset-1);
 if(top){center.z-=size.z*.18*this.frameLift;center.y=box.max.y;this.camera.position.set(center.x,center.y+distance,center.z);this.camera.up.set(0,0,-1)}else{center.y+=size.y*.18*this.frameLift;center.z=box.max.z;this.camera.position.set(center.x,center.y,center.z+distance);this.camera.up.set(0,1,0)}
 this.target.copy(center);this.camera.lookAt(center);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld(true);
 }
 private contextLost=false;
 private failed=false;
 private onVisibility=()=>{this.previous=0;if(document.hidden){cancelAnimationFrame(this.frame);this.frame=0}else this.schedule()};
 private schedule(){if(!this.disposed&&!this.contextLost&&!this.failed&&!document.hidden&&!this.frame)this.frame=requestAnimationFrame(this.tick)}
 private report(error:unknown){this.host.dispatchEvent(new CustomEvent('raqim:scene-error',{detail:String(error),bubbles:true}))}
 resume(){if(this.disposed)return;this.failed=false;this.previous=0;this.schedule()}
 unregister(id:string){if(this.disposed)return false;const root=this.objects.get(id);if(!root)return false;root.traverse(o=>{const key=o.userData.sceneId;if(this.objects.get(key)===o)this.objects.delete(key);delete o.userData.sceneId});root.removeFromParent();return true}

 private onContextLost=(event:Event)=>{event.preventDefault();this.contextLost=true;cancelAnimationFrame(this.frame);this.frame=0;this.previous=0};
 private onContextRestored=()=>{if(this.disposed||!this.contextLost)return;this.contextLost=false;this.resize();this.schedule()};
 constructor(readonly host:HTMLElement){
  setActiveSceneForExport(this);
  this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  this.renderer.setPixelRatio(window.devicePixelRatio || 1);
  this.renderer.shadowMap.enabled=true;
  this.renderer.shadowMap.type=THREE.PCFShadowMap;
  // Shadows are kept as a snapshot and redrawn only when a light or a shadow-casting body changes.
  this.renderer.shadowMap.autoUpdate=false;
  this.renderer.shadowMap.needsUpdate=true;
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
  this.camera.position.set(0,4,6);
  this.camera.lookAt(this.target);
  try{this.effects=new RenderEffects(this)}catch(error){this.renderer.dispose();throw error}
  host.appendChild(this.renderer.domElement);
  this.renderer.domElement.addEventListener('webglcontextlost',this.onContextLost);
  this.renderer.domElement.addEventListener('webglcontextrestored',this.onContextRestored);
  this.observer=new ResizeObserver(()=>this.resize());
  this.observer.observe(host);this.resize();
  document.addEventListener('visibilitychange',this.onVisibility);this.schedule();
 }
 private resize(){if(this.disposed||this.contextLost)return;const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.renderer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.effects.resize(w,h);this.constrainFrame();
 const size=this.renderer.getDrawingBufferSize(new THREE.Vector2());
 this.host.dispatchEvent(new CustomEvent('raqim:render-size',{detail:{width:size.x,height:size.y}}));
 }
 register(id:string,object:THREE.Object3D,parent?:string){
  if(this.disposed)throw Error('Scene disposed');
  if(this.objects.has(id))throw Error('Duplicate scene object: '+id);
  const root=parent?this.objects.get(parent):this.scene;
  if(!root)throw Error('Unknown parent: '+parent);
  object.userData.sceneId=id;root.add(object);this.objects.set(id,object);return object;
 }
 orbitCamera(dx:number,dy:number){this.frameSurface=null;this.destination=null;const delta=this.camera.position.clone().sub(this.target);const s=new THREE.Spherical().setFromVector3(delta);s.theta-=dx*.005;s.phi=THREE.MathUtils.clamp(s.phi-dy*.005,.005,Math.PI*.48);this.camera.up.set(0,1,0);this.camera.position.copy(this.target).add(new THREE.Vector3().setFromSpherical(s));this.camera.lookAt(this.target);this.camera.updateMatrixWorld(true)}
 readTransform():CameraTransform{
  const {position,rotation}=this.camera;
  return {
   position:{x:position.x,y:position.y,z:position.z},
   rotation:{x:THREE.MathUtils.radToDeg(rotation.x),y:THREE.MathUtils.radToDeg(rotation.y),z:THREE.MathUtils.radToDeg(rotation.z)},
  };
 }
 setTransform(field:CameraField,axis:CameraAxis,value:number){
  if(this.disposed||!Number.isFinite(value))return;
  const position=this.camera.position;
  if(field==='position'){
   const nextTarget=this.target[axis]+(value-position[axis]);
   if(!Number.isFinite(nextTarget))return;
   this.releaseCamera();
   this.target[axis]=nextTarget;
   position[axis]=value;
  }else{
   const distance=Math.max(.01,this.target.distanceTo(position));
   if(!Number.isFinite(distance))return;
   this.releaseCamera();
   this.camera.rotation[axis]=THREE.MathUtils.degToRad(value%360);
   const forward=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion);
   this.target.copy(position).addScaledVector(forward,distance);
  }
  this.camera.updateMatrixWorld(true);
 }
 zoomCamera(delta:number){this.frameSurface=null;this.destination=null;this.camera.fov=THREE.MathUtils.clamp(this.camera.fov+delta,15,85);this.camera.updateProjectionMatrix()}
 viewPose(){return {position:this.camera.position.clone(),target:this.target.clone(),fov:this.camera.fov}}
 /** The frame the camera must stay inside (see ViewLimits.ts); null turns it off. */
 viewLimits:ViewLimits|null=null;
 /** True while the stick is held: the magnets wait until it is let go. */
 steering=false;
 releaseCamera(){this.frameSurface=null;this.destination=null}
 moveCamera(position:THREE.Vector3,target:THREE.Vector3,fov=45,options:{immediate?:boolean;orbit?:boolean}={}){
  if(this.disposed)return;
  if(![...position.toArray(),...target.toArray(),fov].every(Number.isFinite))throw Error('Invalid camera pose');
  this.releaseCamera();
  this.camera.up.set(0,1,0);
  const nextFov=THREE.MathUtils.clamp(fov,2,120);
  if(options.immediate){
   this.camera.position.copy(position);this.target.copy(target);this.camera.fov=nextFov;
   this.camera.lookAt(target);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld(true);
   return;
  }
  this.destination={position:position.clone(),target:target.clone(),fov:nextFov,orbit:options.orbit??false};
 }
 moveCameraTransform(transform:CameraTransform,fov:number,immediate=false){
  const {position,rotation}=transform;
  const eye=new THREE.Vector3(position.x,position.y,position.z);
  const orientation=new THREE.Quaternion().setFromEuler(new THREE.Euler(
   THREE.MathUtils.degToRad(rotation.x),THREE.MathUtils.degToRad(rotation.y),THREE.MathUtils.degToRad(rotation.z),
  ));
  const target=new THREE.Vector3(0,0,-4.1).applyQuaternion(orientation).add(eye);
  this.moveCamera(eye,target,fov,{immediate});
  if(immediate){
   this.camera.quaternion.copy(orientation);
   this.camera.updateMatrixWorld(true);
  }else if(this.destination)this.destination.orientation=orientation;
 }
 setCameraFov(fov:number){
  this.camera.fov=THREE.MathUtils.clamp(fov,2,120);
  if(this.destination)this.destination.fov=this.camera.fov;
  this.camera.updateProjectionMatrix();
 }
 pick(clientX:number,clientY:number){
  const r=this.renderer.domElement.getBoundingClientRect();
  if(this.disposed||this.contextLost||r.width<=0||r.height<=0||clientX<r.left||clientX>r.right||clientY<r.top||clientY>r.bottom)return null;
  this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  this.raycaster.setFromCamera(new THREE.Vector2((clientX-r.left)/r.width*2-1,1-(clientY-r.top)/r.height*2),this.camera);
  for(const hit of this.raycaster.intersectObjects(this.scene.children,true)){
   let visible=true;for(let node:THREE.Object3D|null=hit.object;node;node=node.parent){if(!node.visible){visible=false;break}}
   if(!visible)continue;
   let obj:THREE.Object3D|null=hit.object;
   while(obj){if(obj.userData.sceneId)return {id:String(obj.userData.sceneId),point:hit.point,object:obj,materialIndex:hit.face?.materialIndex};obj=obj.parent}
  }return null;
 }
 private tick=(time:number)=>{
  this.frame=0;
  if(this.disposed||this.contextLost||document.hidden||this.failed)return;
  const dt=this.previous?Math.min(.1,(time-this.previous)/1000):0;this.previous=time;
  if(this.destination){
   const d=this.destination,k=1-Math.exp(-7*dt);
   if(d.orbit){
    const from=new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.target));
    const to=new THREE.Spherical().setFromVector3(d.position.clone().sub(d.target));
    const yaw=THREE.MathUtils.euclideanModulo(to.theta-from.theta+Math.PI,Math.PI*2)-Math.PI;
    from.theta+=yaw*k;
    from.phi=THREE.MathUtils.lerp(from.phi,to.phi,k);
    from.radius=THREE.MathUtils.lerp(from.radius,to.radius,k);
    this.target.lerp(d.target,k);
    this.camera.position.copy(new THREE.Vector3().setFromSpherical(from).add(this.target));
   }else{
    this.camera.position.lerp(d.position,k);
    this.target.lerp(d.target,k);
   }
   this.camera.fov=THREE.MathUtils.lerp(this.camera.fov,d.fov,k);
   if(d.orientation)this.camera.quaternion.slerp(d.orientation,k);
   const aligned=!d.orientation||this.camera.quaternion.angleTo(d.orientation)<.0001;
   if(aligned&&this.camera.position.distanceToSquared(d.position)<1e-8&&this.target.distanceToSquared(d.target)<1e-8&&Math.abs(this.camera.fov-d.fov)<.001){
    this.camera.position.copy(d.position);this.target.copy(d.target);this.camera.fov=d.fov;this.destination=null;
    if(d.orientation)this.camera.quaternion.copy(d.orientation);
   }
   if(!d.orientation)this.camera.lookAt(this.target);
   this.camera.updateProjectionMatrix();
  }
  const easing=1-Math.exp(-9*dt);
  this.frameOffset=THREE.MathUtils.lerp(this.frameOffset,this.frameOffsetGoal,easing);
  this.frameDepth=THREE.MathUtils.lerp(this.frameDepth,this.frameDepthGoal,easing);
  this.frameLift=THREE.MathUtils.lerp(this.frameLift,this.frameLiftGoal,easing);
  if(this.frameSurface&&(Math.abs(this.frameOffset-this.frameOffsetGoal)+Math.abs(this.frameDepth-this.frameDepthGoal)+Math.abs(this.frameLift-this.frameLiftGoal)>0.00001))this.constrainFrame();
  if(this.viewLimits&&!this.frameSurface){
   const distance=Math.max(.01,this.target.distanceTo(this.camera.position));
   const el=this.renderer.domElement,pulled=!this.destination&&!this.steering&&magnetize(this.camera,this.viewLimits);
   if(keepInsideView(this.camera,this.viewLimits,el.clientWidth,el.clientHeight)||pulled){
    this.target.copy(this.camera.position).addScaledVector(new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion),distance);
    const d=this.destination;
    if(d&&this.camera.position.distanceToSquared(d.position)<1e-4){d.fov=this.camera.fov;this.destination=null}
   }
  }
  const sample=wantsFrameSamples();
  const started=sample?performance.now():0;
  const finishFirst=this.firstRender?beginBootPhase('scene: first render submission'):undefined;
  try {
   this.onFrame?.();
   if(this.shadowCheck++%30===0)this.fitShadowBudget();
   this.refreshShadowSnapshot();
   const updated=sample?performance.now():0;
   this.effects.render();
   if(sample)recordFrame(updated-started,performance.now()-updated,this.renderer.info);
   if(this.firstRender){this.firstRender=false;finishFirst?.()}
   this.onAfterRender?.();
  } catch(error){finishFirst?.('error');this.failed=true;this.report(error);return}
  this.schedule();
 };
/** Every shadow-casting light adds a texture unit to each lit material. On a GPU with 16 units the
  *  richest materials (the commode table, the calendar leather) fail to compile and render black once
  *  too many lamps cast shadows, so only the strongest few keep their shadow; the rest still light. */
/** The desk only moves in set ways (camera stations, a lamp switched, a page turned, a body moved),
  *  so the shadow maps are a snapshot: each frame a cheap fingerprint of every shadow-casting light and
  *  body is compared, and the shadows are redrawn only when it changes. Moving the camera alone
  *  redraws nothing. */
 private shadowPrint=NaN;
 private refreshShadowSnapshot(){
  let print=0,k=1;
  const add=(v:number)=>{print+=v*k;k=k*1.000173+.731;if(k>1e4)k=1.37};
  this.scene.traverse(o=>{
   if(o instanceof THREE.Light){
    if(!o.castShadow&&!(o as THREE.Light&{isAmbientLight?:boolean}).isAmbientLight){add(o.visible?1:0);return}
    add(o.visible?3:2);add(o.intensity);o.matrixWorld.elements.forEach(add);
    const target=(o as THREE.SpotLight).target;if(target)target.matrixWorld.elements.forEach(add);
    if(o instanceof THREE.SpotLight){add(o.angle);add(o.distance);add(o.penumbra)}
    return;
   }
   if((o as THREE.Mesh).isMesh&&o.castShadow){add(o.visible?5:4);o.matrixWorld.elements.forEach(add);
    const g=(o as THREE.Mesh).geometry;add(g.id);const pos=g.attributes.position as THREE.BufferAttribute|undefined;add(pos?.version??0)}
  });
  if(print!==this.shadowPrint){this.shadowPrint=print;this.renderer.shadowMap.needsUpdate=true}
 }
 private shadowCheck=0;
 private fitShadowBudget(){
  const budget=Math.max(2,this.renderer.capabilities.maxTextures-11);
  const casters:THREE.Light[]=[];
  this.scene.traverse(o=>{
   if(!(o instanceof THREE.SpotLight||o instanceof THREE.PointLight||o instanceof THREE.DirectionalLight))return;
   if(o.userData.wantsShadow===undefined)o.userData.wantsShadow=o.castShadow;
   if(!o.userData.wantsShadow)return;
   let shown=o.intensity>0;
   for(let n:THREE.Object3D|null=o;n&&shown;n=n.parent)if(!n.visible)shown=false;
   if(shown)casters.push(o);else if(o.castShadow)o.castShadow=false;
  });
  casters.sort((a,b)=>Number(b instanceof THREE.DirectionalLight)-Number(a instanceof THREE.DirectionalLight)||b.intensity-a.intensity);
  casters.forEach((light,i)=>{const keep=i<budget;if(light.castShadow!==keep)light.castShadow=keep});
 }
 dispose(){if(this.disposed)return;this.disposed=true;setActiveSceneForExport(null);this.onAfterRender=undefined;document.removeEventListener('visibilitychange',this.onVisibility);this.destination=null;this.renderer.domElement.removeEventListener('webglcontextlost',this.onContextLost);this.renderer.domElement.removeEventListener('webglcontextrestored',this.onContextRestored);cancelAnimationFrame(this.frame);this.observer.disconnect();const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();this.scene.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.scene.clear();this.objects.clear();this.effects.dispose();this.renderer.dispose();this.renderer.domElement.remove()}
}
