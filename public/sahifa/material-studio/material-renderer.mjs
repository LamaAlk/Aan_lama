import * as THREE from 'three';
import {getImage} from './asset-store.mjs';
import {sanitizeRecipe,textureRepeat,clamp} from './material-core.mjs';

const COLOR_MAPS=new Set(['albedo']);
const PROPS={albedo:'map',normal:'normalMap',roughness:'roughnessMap',ao:'aoMap',polish:'clearcoatMap'};
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const imageCache=new Map();
async function readCanvas(assetId,isColor,maxSize){
 const key=`${assetId}:${isColor}:${maxSize}`;
 if(!imageCache.has(key)){
  const promise=(async()=>{const blob=await getImage(assetId);if(!blob)throw Error(`Missing asset ${assetId}`);
   const bitmap=await createImageBitmap(blob,{colorSpaceConversion:isColor?'default':'none',premultiplyAlpha:'none'});
   try{const factor=Math.min(1,maxSize/Math.max(bitmap.width,bitmap.height));const c=canvas(Math.max(2,Math.round(bitmap.width*factor)),Math.max(2,Math.round(bitmap.height*factor)));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);return c;}finally{bitmap.close();}})();
  imageCache.set(key,promise);promise.catch(()=>imageCache.delete(key));
  // Limit retained decoded pixels. GPU textures belong to each binding separately.
  while(imageCache.size>12)imageCache.delete(imageCache.keys().next().value);
 }
 return imageCache.get(key);
}
export function clearDecodedCache(){imageCache.clear();}
function transformTexture(texture,desc,wCM,hCM,source,flipY,maxAnisotropy){
 const [rx,ry]=textureRepeat(desc,wCM,hCM,source.width,source.height);
 texture.wrapS=texture.wrapT=desc.uv==='tile'?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;
 texture.repeat.set(rx,ry);texture.center.set(.5,.5);texture.rotation=THREE.MathUtils.degToRad(desc.rotationDeg);texture.offset.set(...desc.offset);
 // Artwork cover fit is centered using texture.center; no forced square resampling.
 texture.flipY=flipY;texture.anisotropy=Math.min(8,maxAnisotropy);texture.needsUpdate=true;texture.updateMatrix();return texture;
}
function makeTexture(source,desc,kind,options){
 const t=new THREE.CanvasTexture(source);t.colorSpace=COLOR_MAPS.has(kind)?THREE.SRGBColorSpace:THREE.NoColorSpace;
 return transformTexture(t,desc,options.widthCM,options.heightCM,source,options.flipY,options.maxAnisotropy);
}
function grayscaleNormal(source,depthMM,tileWidthMM,tileHeightMM,invert=false){
 const {width:w,height:h}=source,g=source.getContext('2d'),src=g.getImageData(0,0,w,h).data;
 const dst=canvas(w,h),ctx=dst.getContext('2d'),img=ctx.createImageData(w,h),a=img.data;
 const H=(x,y)=>{const i=(clamp(y,0,h-1)*w+clamp(x,0,w-1))*4;const v=(src[i]*.2126+src[i+1]*.7152+src[i+2]*.0722)/255;return (invert?1-v:v)*depthMM;};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const dx=(H(x+1,y)-H(x-1,y))/(2*tileWidthMM/w),dy=(H(x,y+1)-H(x,y-1))/(2*tileHeightMM/h);
   const l=Math.hypot(dx,dy,1),i=(y*w+x)*4;a[i]=(-dx/l*.5+.5)*255;a[i+1]=(dy/l*.5+.5)*255;a[i+2]=(1/l*.5+.5)*255;a[i+3]=255;
 }ctx.putImageData(img,0,0);return dst;
}
function flipGreen(source){const c=canvas(source.width,source.height),g=c.getContext('2d');g.drawImage(source,0,0);const img=g.getImageData(0,0,c.width,c.height);for(let i=1;i<img.data.length;i+=4)img.data[i]=255-img.data[i];g.putImageData(img,0,0);return c;}
export function applyScalars(mat,recipe,{hasRoughness=false}={}){
 const p=recipe.props;mat.color.set(p.color);mat.metalness=0;mat.roughness=p.roughness;
 mat.ior=p.ior;mat.specularIntensity=p.specular;mat.normalScale.setScalar(p.normalStrength);
 mat.clearcoat=recipe.family==='leather'?p.polish:0;mat.clearcoatRoughness=p.coatRoughness;
 mat.sheen=p.sheen;mat.sheenRoughness=p.sheenRoughness;mat.sheenColor.set(recipe.family==='fur'?'#ffffff':p.color);
 mat.transmission=0;mat.opacity=1;mat.transparent=false;
 // Feature defines change only when crossing zero; set needsUpdate when required by revision.
 const key=[mat.clearcoat>0,mat.sheen>0].join(':');if(mat.userData.featureKey!==key){mat.userData.featureKey=key;mat.needsUpdate=true;}
}
// Thin-sheet direct-light approximation. Only single sheets. No glass transmission; not volumetric SSS.
// The diffuse line differs between three revisions: RAQIM's page loads three 0.187 (r187), where it reads
// `irradiance * diffuseBRDF * ( 1.0 - F )`; r181 reads `irradiance * BRDF_Lambert( material.diffuseColor )`.
// Both are known; anything else returns false (the caller reports it) instead of silently doing nothing.
const PAPER_ANCHORS=[
 {find:'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',front:'irradiance * diffuseBRDF * ( 1.0 - F )',albedo:'material.diffuseContribution'},
 {find:'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',front:'irradiance * BRDF_Lambert( material.diffuseColor )',albedo:'material.diffuseColor'},
];
export function paperAnchor(){const chunk=THREE.ShaderChunk.lights_physical_pars_fragment;return PAPER_ANCHORS.find(a=>chunk.includes(a.find))||null;}
export function patchPaper(mat,recipe){
 const chunk=THREE.ShaderChunk.lights_physical_pars_fragment,a=paperAnchor();
 if(!a)return false;
 const u={amount:{value:recipe.props.transmission},thickness:{value:recipe.props.thicknessMM}};
 mat.userData.paperUniforms=u;
 mat.onBeforeCompile=sh=>{sh.uniforms.uPaperAmount=u.amount;sh.uniforms.uPaperThickness=u.thickness;
 sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uPaperAmount; uniform float uPaperThickness;')
 .replace('#include <lights_physical_pars_fragment>',chunk.replace(a.find,`float paperT = clamp(uPaperAmount * exp(-5.0 * uPaperThickness),0.0,0.65);
 reflectedLight.directDiffuse += (1.0-paperT) * ${a.front};
 reflectedLight.directDiffuse += paperT * max(0.0,-dot(geometryNormal,directLight.direction)) * directLight.color * BRDF_Lambert(${a.albedo});`));};
 mat.customProgramCacheKey=()=> 'raqim-paper-thin-v4';mat.needsUpdate=true;return true;
}
export async function createMaterial(raw,options){
 // No resolution cap of our own: every map is used at the resolution it was uploaded at. The only bound is the
 // GPU's own maximum texture size (a texture larger than that cannot exist), passed in by the host.
 const recipe=sanitizeRecipe(raw);const opts={flipY:false,maxSize:16384,maxAnisotropy:4,thinSheet:false,...options};
 if(!(opts.widthCM>0&&opts.heightCM>0))throw Error('Physical dimensions in cm required');
 const mat=new THREE.MeshPhysicalMaterial({side:opts.thinSheet?THREE.DoubleSide:THREE.FrontSide});const textures=[],sources={},warnings=[];
 try{
  await Promise.all(Object.entries(recipe.maps).map(async([kind,desc])=>{sources[kind]=await readCanvas(desc.assetId,COLOR_MAPS.has(kind),opts.maxSize);}));
  for(const [kind,prop] of Object.entries(PROPS)){
    const source=sources[kind];if(!source)continue;
    const c=kind==='normal'&&recipe.maps[kind].flipGreen?flipGreen(source):source;
    const t=makeTexture(c,recipe.maps[kind],kind,opts);textures.push(t);mat[prop]=t;
  }
  // Height and normal are different input channels. If both are supplied, prefer the authored normal.
  // For combined normal+emboss, bake RNM offline or use explicitly validated shared-UV pipeline.
  if(mat.normalMap&&(sources.height||sources.emboss))warnings.push("Normal map takes precedence over height/emboss in this reference adapter; bake or combine independent detail maps before applying both.");
  if(sources.height&&sources.emboss)warnings.push("Emboss takes precedence over height when no normal map is supplied.");
  if(!mat.normalMap&&(sources.height||sources.emboss)){
    const kind=sources.emboss?'emboss':'height',desc=recipe.maps[kind],source=sources[kind];const [rx,ry]=textureRepeat(desc,opts.widthCM,opts.heightCM,source.width,source.height);
    const c=grayscaleNormal(source,kind==='emboss'?recipe.props.embossMM:recipe.props.reliefMM,opts.widthCM*10/rx,opts.heightCM*10/ry,kind==='emboss'&&recipe.props.embossInvert);
    const t=makeTexture(c,desc,'normal',opts);textures.push(t);mat.normalMap=t;
  }
  applyScalars(mat,recipe,{hasRoughness:!!mat.roughnessMap});
  if(recipe.family==='fur'&&mat.map)mat.sheenColorMap=mat.map;
  if(recipe.family==='paper'&&opts.thinSheet&&!patchPaper(mat,recipe))warnings.push("Paper shader anchor missing; using opaque physical fallback.");
  const inputs={};for(const k of ['furAlpha','flow','density','length'])if(sources[k]){const t=makeTexture(sources[k],recipe.maps[k],k,opts);textures.push(t);inputs[k]=t;}
  mat.needsUpdate=true;
  return {material:mat,recipe,inputs,sources,warnings,dispose(){for(const t of textures)t.dispose();mat.dispose();}};
 }catch(e){for(const t of textures)t.dispose();mat.dispose();throw e;}
}
// Race-safe slot application; never dispose GLTF-owned textures or overwrite adjacent books.
// useStudioUV (optional, host-supplied): called with true while a studio material is on this slot and false when the
// authored material is back, so the host can give the slot's vertices panel-measured UVs and restore the authored ones.
export function createSlotBinding({mesh,materialIndex=null,dimensions,thinSheet=false,flipY=false,maxAnisotropy=4,useStudioUV=null,onChange=()=>{}}){
 const original=materialIndex===null?mesh.material:mesh.material[materialIndex];let current=null,revision=0,closed=false;
 const set=m=>{useStudioUV?.(m!==original);if(materialIndex===null)mesh.material=m;else{const a=[...mesh.material];a[materialIndex]=m;mesh.material=a;}};
 // stage: build the new material without touching the scene; commit() swaps it in synchronously (all slots of an
 // edit commit together or not at all), discard() drops it. A newer stage makes an older one stale.
 async function stage(recipe,maxSize=16384){
  const version=++revision;const next=await createMaterial(recipe,{...dimensions,thinSheet,flipY,maxSize,maxAnisotropy});
  return {bundle:next,stale:()=>closed||version!==revision,commit(){if(closed||version!==revision){next.dispose();return null;}const old=current;set(next.material);current=next;old?.dispose();onChange('materials');return next;},discard(){next.dispose();}};
 }
 return {mesh,original,get current(){return current;},stage,async apply(recipe,maxSize=16384){const s=await stage(recipe,maxSize);return s.commit();},preview(raw){if(!current)return;const r=sanitizeRecipe(raw);if(r.family!==current.recipe.family)return;applyScalars(current.material,r,{hasRoughness:!!current.material.roughnessMap});const u=current.material.userData.paperUniforms;if(u){u.amount.value=r.props.transmission;u.thickness.value=r.props.thicknessMM;}onChange('materials');},reset(){revision++;set(original);current?.dispose();current=null;onChange('materials');},dispose(){closed=true;this.reset();}};
}
