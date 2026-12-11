// Portable recipe model: no Three.js or React dependency.
export const VERSION = 'raqim-material/1';
export const SLOTS = ['front','back','spine','flap','lining','rim','paperFace','paperEdge'];
export const MAPS = ['albedo','normal','height','roughness','ao','polish','furAlpha','flow','density','length','emboss'];
export const FAMILY_LABEL = {leather:'جلد',fur:'وبر',paper:'ورق',cardboard:'كرتون'};
export const MAP_LABEL = {albedo:'اللون والنقشة',normal:'النورمال البنفسجي',height:'الارتفاعات',roughness:'الخشونة',ao:'التجاويف',polish:'قناع الصقل',furAlpha:'قناع خصل الوبر',flow:'اتجاه الشعر RG',density:'كثافة الوبر',length:'طول الوبر',emboss:'النقش البارز / الغائر'};
const base = {color:'#ffffff',roughness:.75,normalStrength:.35,reliefMM:.12,specular:.4,ior:1.46,sheen:0,sheenRoughness:.8,polish:0,coatRoughness:.55,transmission:0,thicknessMM:.12,embossMM:.15,embossInvert:false};
const furBase = {lengthMM:1.5,density:0.8,directionDeg:0,lean:.65,clump:.25,softness:.7,widthMM:1.2,flowFromNormal:false};
const p=(family,label,props={},fur={})=>({family,label,props:{...base,...props},fur:{...furBase,...fur}});
export const PRESETS = {
  leatherNatural:p('leather','جلد طبيعي',{roughness:.72,ior:1.48,polish:.08,sheen:.03,reliefMM:.15}),
  leatherSmooth:p('leather','جلد ناعم',{roughness:.48,ior:1.48,polish:.16,coatRoughness:.4,normalStrength:.18,reliefMM:.06}),
  leatherCroc:p('leather','جلد تمساح',{roughness:.48,ior:1.48,polish:.23,coatRoughness:.38,normalStrength:.65,reliefMM:.35}),
  leatherGrain:p('leather','جلد محبب',{roughness:.77,normalStrength:.55,reliefMM:.22,polish:.04}),
  furShort:p('fur','وبر قصير',{roughness:.82,sheen:.65,specular:.25},{lengthMM:1.2,widthMM:1.2}),
  furLong:p('fur','شعر طويل',{roughness:.86,sheen:.65,specular:.25},{lengthMM:4,widthMM:1.7,lean:.8,clump:.45}),
  furVelvet:p('fur','مخمل',{roughness:.93,sheen:.85,specular:.2,normalStrength:.2},{lengthMM:.35,widthMM:.65,density:.9,lean:.8,clump:.1}),
  furTuft:p('fur','وبر متكتل',{roughness:.88,sheen:.65,specular:.25},{lengthMM:2.5,widthMM:1.5,clump:.65,lean:.45}),
  paperMatte:p('paper','ورق مطفي',{color:'#fffaf0',roughness:.92,specular:.35,sheen:.08,normalStrength:.2,reliefMM:.025,transmission:.25,thicknessMM:.12}),
  paperFiber:p('paper','ورق ليفي',{color:'#f5ead8',roughness:.96,specular:.3,sheen:.13,normalStrength:.4,reliefMM:.04,transmission:.16,thicknessMM:.18}),
  paperCoated:p('paper','ورق مصقول',{roughness:.46,specular:.45,normalStrength:.08,reliefMM:.008,transmission:.12,thicknessMM:.18}),
  boardRaw:p('cardboard','كرتون خام',{color:'#b69b76',roughness:.95,normalStrength:.25,reliefMM:.06,thicknessMM:2}),
  boardWrapped:p('cardboard','كرتون مغلف',{roughness:.8,normalStrength:.15,reliefMM:.04,thicknessMM:2.5})
};
export const DEFAULT_PRESET={leather:'leatherNatural',fur:'furShort',paper:'paperMatte',cardboard:'boardRaw'};
export const COMMON_CONTROLS=[['roughness','الخشونة',0,1,.01],['normalStrength','قوة التفاصيل',0,1.5,.01]];
export const FAMILY_CONTROLS={leather:[['polish','الصقل',0,.6,.01],['reliefMM','عمق التضاريس (مم)',0,1,.01]],fur:[],paper:[['transmission','نفاذ الضوء المنتشر',0,.7,.01],['thicknessMM','سمك الورقة (مم)',.04,.6,.01]],cardboard:[['reliefMM','خشونة بارزة (مم)',0,.4,.01]]};
export const FUR_CONTROLS=[['lengthMM','طول الوبر (مم)',.2,8,.1],['density','كثافة الوبر',0,1,.01],['directionDeg','اتجاه التمشيط',-180,180,1],['lean','ميل الشعرة',0,1,.01],['clump','التكتل',0,1,.01],['softness','النعومة',0,1,.01],['widthMM','عرض الخصلة (مم)',.3,3,.1]];
export const SIMPLE_MAPS={leather:['albedo','normal','height'],fur:['albedo','normal','furAlpha'],paper:['albedo','normal'],cardboard:['albedo','normal','height']};
export const ADV_MAPS={leather:['roughness','ao','polish','emboss'],fur:['roughness','ao','flow','density','length'],paper:['roughness','ao'],cardboard:['roughness','ao','emboss']};
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const finite=(x,def,a,b)=>typeof x==='number'&&Number.isFinite(x)?clamp(x,a,b):def;
export function newRecipe(preset='leatherNatural') {
  if (!Object.hasOwn(PRESETS,preset)) preset='leatherNatural';
  const v=PRESETS[preset]; return {format:VERSION,preset,family:v.family,props:{...v.props},fur:{...v.fur},maps:{}};
}
export function defaultMap(assetId,kind){return {assetId,uv:kind==='albedo'||kind==='emboss'?'artwork':'tile',fit:'cover',tileCM:3,scale:1,rotationDeg:0,offset:[0,0],flipGreen:false};}
export function sanitizeRecipe(raw){
  if(!raw||raw.format!==VERSION) throw Error('Unsupported material recipe');
  const r=newRecipe(raw.preset); if(raw.family!==r.family) throw Error('Preset/family mismatch');
  const ranges={roughness:[0,1],normalStrength:[0,1.5],reliefMM:[0,1],specular:[0,1],ior:[1,2.5],sheen:[0,1],sheenRoughness:[.05,1],polish:[0,.6],coatRoughness:[.05,1],transmission:[0,.7],thicknessMM:[.04,10],embossMM:[0,1]};
  for(const [k,[a,b]] of Object.entries(ranges)) r.props[k]=finite(raw.props?.[k],r.props[k],a,b);
  if(/^#[0-9a-f]{6}$/i.test(raw.props?.color||''))r.props.color=raw.props.color;
  r.props.embossInvert=raw.props?.embossInvert===true;
  for(const [k,,a,b] of FUR_CONTROLS)r.fur[k]=finite(raw.fur?.[k],r.fur[k],a,b);
  r.fur.flowFromNormal=raw.fur?.flowFromNormal===true;
  for(const k of MAPS){const m=raw.maps?.[k];if(!m||typeof m.assetId!=='string'||!/^[-a-zA-Z0-9_]{1,120}$/.test(m.assetId))continue;
    r.maps[k]={...defaultMap(m.assetId,k),uv:m.uv==='tile'?'tile':'artwork',fit:m.fit==='stretch'?'stretch':'cover',tileCM:finite(m.tileCM,3,.1,100),scale:finite(m.scale,1,.1,10),rotationDeg:finite(m.rotationDeg,0,-180,180),offset:[finite(m.offset?.[0],0,-2,2),finite(m.offset?.[1],0,-2,2)],flipGreen:m.flipGreen===true};}
  return r;
}
export function changePreset(recipe,preset){const next=newRecipe(preset);const allowed=new Set([...SIMPLE_MAPS[next.family],...ADV_MAPS[next.family]]);for(const [k,m] of Object.entries(recipe.maps||{}))if(allowed.has(k))next.maps[k]={...m,offset:[...m.offset]};return next;}
export function textureRepeat(map,widthCM,heightCM,imageWidth,imageHeight){
  if(map.uv==='tile')return [widthCM/map.tileCM*map.scale,heightCM/map.tileCM*imageWidth/imageHeight*map.scale];
  if(map.fit==='stretch')return [map.scale,map.scale];
  const target=widthCM/heightCM,source=imageWidth/imageHeight;
  return target>source?[map.scale,map.scale*source/target]:[map.scale*target/source,map.scale];
}
// This is deliberately independent of finish. Blue=stiff, red=medium, green=flex.
export function stiffnessFromRGB(r,g,b,rigid=false){if(rigid)return 1;const sum=r+g+b;return sum>1e-6?clamp((.55*r+.12*g+1*b)/sum):.55;}
export function hingeUV(u,v,side){return [side==='right'?u:1-u,v];} // local artwork u=left to right, hinge at inner edge
export function stableRandom(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function qualityBudget(projectedPx,selected,quality='medium'){
 if(!selected||projectedPx<180||quality==='low')return 0;
 return Math.min(quality==='high'?5500:2200,Math.round(projectedPx*(quality==='high'?4:2)));
}
