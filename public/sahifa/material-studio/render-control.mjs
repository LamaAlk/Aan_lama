// Integration utility: Three r181 / existing composer and tracer. No automatic scene rebuild on every frame.
export function createRenderControl({renderer,composer,scene,camera,photo,getSize,onQuality=()=>{}}){
 const dirty=new Set(['geometry','camera','lights','materials','environment','viewport']);
 let active=true,drawRequested=true,photoReady=false,lastFrame=0,lastAdapt=0,intervals=[],dpr=Math.min(devicePixelRatio,1.5),interacting=false,photoVersion=0;
 const invalidate=kind=>{dirty.add(kind);drawRequested=true;if(['geometry','lights','materials','environment','viewport','camera'].includes(kind)){photoReady=false;photoVersion++;}if(['geometry','lights','shadowAlpha'].includes(kind))renderer.shadowMap.needsUpdate=true;};
 function resize(){const {width,height}=getSize();renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);composer.setPixelRatio(dpr);composer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();invalidate('viewport');}
 function adapt(now){if(!interacting||photo.on||now-lastAdapt<1800||intervals.length<24)return;lastAdapt=now;const sorted=[...intervals].sort((a,b)=>a-b),p90=sorted[Math.floor(sorted.length*.9)];intervals=[];const next=p90>35?Math.max(.75,dpr-.15):p90<20?Math.min(1.5,devicePixelRatio,dpr+.1):dpr;if(Math.abs(next-dpr)>.01){dpr=next;resize();onQuality({dpr,p90PresentationMs:p90});}}
 // Call each animation tick. Supply true only while actual transforms / geometry are changing.
 function frame(now,{moving=false,cameraMoved=false,canPhoto=false}={}){
  if(!active)return;if(moving)invalidate('geometry');if(cameraMoved)invalidate('camera');
  if(interacting&&lastFrame&&now-lastFrame<150)intervals.push(now-lastFrame);if(intervals.length>180)intervals.shift();lastFrame=now;adapt(now);
  const tracer=photo.tracer;
  if(photo.on&&tracer&&canPhoto&&!moving&&!cameraMoved&&!interacting){
   if(!photoReady){
    // Reliable baseline: rebuild only on scene/material/light/env edits, camera-only update otherwise.
    // Verify faster updateMaterials/updateLights against installed 0.0.24 before substituting.
    const onlyCamera=[...dirty].every(x=>x==='camera');
    if(onlyCamera&&photo.sceneInitialized)tracer.updateCamera();else{tracer.setScene(scene,camera);photo.sceneInitialized=true;}
    dirty.clear();photoReady=true;
   }
   if(tracer.samples<128)tracer.renderSample();return;
  }
  if(moving||cameraMoved||interacting||drawRequested){renderer.info.reset();composer.render();drawRequested=false;}
 }
 return {invalidate,resize,frame,get photoVersion(){return photoVersion;},setInteracting(on){interacting=on;drawRequested=true;if(on){intervals=[];lastFrame=0;}},requestDraw(){drawRequested=true;},stop(){active=false;}};
}
// Keep grading optional and disable for all material inspection / acceptance images.
export function makeInspectionToggle({gradePass,bloom,gtao}){let previous=null;return enabled=>{if(enabled&&!previous){previous={grade:gradePass?.enabled,bloom:bloom?.enabled,ao:gtao?.blendIntensity};if(gradePass)gradePass.enabled=false;if(bloom)bloom.enabled=false;if(gtao)gtao.blendIntensity=.35;}else if(!enabled&&previous){if(gradePass)gradePass.enabled=previous.grade;if(bloom)bloom.enabled=previous.bloom;if(gtao)gtao.blendIntensity=previous.ao;previous=null;}};}
