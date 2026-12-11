import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SceneManager } from './SceneManager';
export class RenderEffects {
 readonly composer:EffectComposer;
 private bloom:UnrealBloomPass;
 private dof?:BokehPass;
 /** Ground-truth ambient occlusion: the soft dark where the notebook meets the table, in the gutter and under the rings. */
 private ao:GTAOPass;
 private output=new OutputPass();
 private cubeTarget?:THREE.WebGLCubeRenderTarget;
 private cube?:THREE.CubeCamera;
 private previousEnvironment:THREE.Texture|null;
 constructor(private manager:SceneManager){
 const {renderer,scene,camera}=manager;this.previousEnvironment=scene.environment;
 // Preserve edge coverage when rendering through the HDR post-processing pipeline.
 const size=renderer.getDrawingBufferSize(new THREE.Vector2());
 const target=new THREE.WebGLRenderTarget(Math.max(1,size.x),Math.max(1,size.y),{
  type:THREE.HalfFloatType,depthBuffer:true,stencilBuffer:false,
  samples:Math.min(4,renderer.capabilities.maxSamples),
 });
 this.composer=new EffectComposer(renderer,target);
 this.composer.addPass(new RenderPass(scene,camera));
 // Five scene units are one metre: a 6 cm reach catches contact and creases without greying open surfaces.
 this.ao=new GTAOPass(scene,camera,Math.max(1,size.x),Math.max(1,size.y));
 this.ao.updateGtaoMaterial({radius:.3,distanceExponent:1.6,thickness:1,distanceFallOff:1,scale:1.15,samples:16});
 this.ao.blendIntensity=.85;
 this.composer.addPass(this.ao);
 this.bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.3,.4,.85);this.bloom.enabled=false;
 this.composer.addPass(this.bloom);this.composer.addPass(this.output);
 }
 setBloom(enabled:boolean,strength=.3,radius=.4,threshold=.85){this.bloom.enabled=enabled;this.bloom.strength=Math.max(0,strength);this.bloom.radius=THREE.MathUtils.clamp(radius,0,1);this.bloom.threshold=Math.max(0,threshold)}
 setAmbientOcclusion(enabled:boolean,strength=.85){this.ao.enabled=enabled;this.ao.blendIntensity=THREE.MathUtils.clamp(strength,0,1)}
 setDepthOfField(enabled:boolean,focus=3,aperture=.001,maxblur=.01){
  if(!this.dof){if(!enabled)return;this.dof=new BokehPass(this.manager.scene,this.manager.camera,{focus,aperture,maxblur});this.composer.insertPass(this.dof,2);}
  this.dof.enabled=enabled;const uniforms=this.dof.uniforms as Record<string,THREE.IUniform>;uniforms.focus.value=Math.max(.01,focus);uniforms.aperture.value=Math.max(0,aperture);uniforms.maxblur.value=Math.max(0,maxblur);
 }
 captureEnvironment(position:THREE.Vector3,exclude:THREE.Object3D[]=[]){
 if(!this.cubeTarget){this.cubeTarget=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});}
 const cube=this.cube??(this.cube=new THREE.CubeCamera(.05,100,this.cubeTarget));
 const visibility=exclude.map(o=>o.visible);const scene=this.manager.scene;const old=scene.environment;
 try{exclude.forEach(o=>o.visible=false);scene.environment=this.previousEnvironment;cube.position.copy(position);cube.update(this.manager.renderer,scene);scene.environment=this.cubeTarget.texture}
 catch(e){scene.environment=old;throw e}finally{exclude.forEach((o,i)=>o.visible=visibility[i])}
 }
 resize(w:number,h:number){this.composer.setPixelRatio(this.manager.renderer.getPixelRatio());this.composer.setSize(w,h)}
 render(){
  if(this.ao.enabled||this.bloom.enabled||this.dof?.enabled){this.composer.render();return}
  const {renderer,scene,camera}=this.manager;
  renderer.render(scene,camera);
 }
 dispose(){if(this.cubeTarget&&this.manager.scene.environment===this.cubeTarget.texture)this.manager.scene.environment=this.previousEnvironment;this.cubeTarget?.dispose();this.ao.dispose();this.bloom.dispose();this.dof?.dispose();this.output.dispose();this.composer.dispose()}
}
