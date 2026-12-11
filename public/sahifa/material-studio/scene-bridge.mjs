import * as THREE from 'three';
import {createSlotBinding} from './material-renderer.mjs';
import {makeFurCards} from './fur-cards.mjs';
import {qualityBudget} from './material-core.mjs';
// The host supplies exact authored targets and persistent slot identifiers, not a global material-name search.
// Each target: {mesh, materialIndex, dimensions:{widthCM,heightCM}, thinSheet, flipY}
export function createBookMaterialAdapter({targets,renderer,camera,unitsPerMeter=5,quality=()=> 'medium',isSelected=()=>true,invalidate=()=>{},onWarning=console.warn}){
 const bindings=targets.map(t=>createSlotBinding({...t,maxAnisotropy:renderer.capabilities.getMaxAnisotropy(),onChange:invalidate}));
 let fur=[],revision=0,active=null,disposed=false;
 const clearFur=()=>{for(const f of fur)f.dispose();fur=[];};
 function projectedPx(mesh){mesh.updateWorldMatrix(true,false);const box=new THREE.Box3().setFromObject(mesh),sphere=box.getBoundingSphere(new THREE.Sphere());camera.updateMatrixWorld();const z=-sphere.center.clone().applyMatrix4(camera.matrixWorldInverse).z;return 2*sphere.radius*renderer.domElement.clientHeight/(2*Math.max(.001,z)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));}
 function rebuildFur(){clearFur();if(active?.family!=='fur'||!isSelected())return;const q=quality(),max=Math.max(0,...targets.map(t=>projectedPx(t.mesh))),budget=qualityBudget(max,true,q);if(!budget)return;
  const each=Math.max(1,Math.floor(budget/Math.max(1,targets.length)));bindings.forEach((b,i)=>{if(!b.current)return;try{const f=makeFurCards({surface:b.mesh,materialIndex:targets[i].materialIndex??null,bundle:b.current,unitsPerMeter,projectedPx:projectedPx(b.mesh),selected:true,quality:q,maxCards:each,seed:143+i});if(f)fur.push(f);}catch(e){onWarning(e.message);}});invalidate('geometry');}
 return {async apply(recipe){const id=++revision;const q=quality();
  // all targets are built first; only if every one succeeded are they swapped in together (no half-applied edit)
  // full resolution on every quality tier: the render quality drops effects, never the material's own detail
  const staged=await Promise.allSettled(bindings.map(b=>b.stage(recipe,renderer.capabilities.maxTextureSize)));
  const failed=staged.find(s=>s.status==='rejected');
  if(failed||disposed||id!==revision){for(const s of staged)if(s.status==='fulfilled')s.value.discard();if(failed)throw failed.reason;return;}
  clearFur();const result=staged.map(s=>s.value.commit());active=recipe;for(const r of result)for(const w of r?.warnings||[])onWarning(w);rebuildFur();invalidate('materials');return result;},
 preview(recipe){for(const b of bindings)b.preview(recipe);},
 // Call after actual CPU deformation. For skinned GLB covers, use a skinned/groom adapter or omit cards during animation.
 onPose(){for(const f of fur)f.update();invalidate('geometry');},
 onSelectionOrLOD(){rebuildFur();},
 setPhotoMode(on){for(const f of fur)f.mesh.visible=!on;invalidate('geometry');},
 reset(){revision++;clearFur();for(const b of bindings)b.reset();active=null;invalidate('materials');},
 dispose(){disposed=true;revision++;clearFur();for(const b of bindings)b.dispose();}};
}
// Temporary per-book material sample lighting. Restore actual world values on exit.
// Prefer a separate small preview scene when isolation is essential; this helper does not mutate scene lights.
export function createInspectionLights(){const root=new THREE.Group();root.name='RAQIM_MaterialInspection';const key=new THREE.DirectionalLight(0xffffff,2.8),fill=new THREE.HemisphereLight(0xffffff,0x8b8880,.35);key.position.set(2,3,4);root.add(key,key.target,fill);return {root,key,fill,setAngle(angleDeg){const a=THREE.MathUtils.degToRad(angleDeg);key.position.set(Math.cos(a)*4,2,Math.sin(a)*4);}};}
