import {setAmbient} from '../utils/ambientLight';
import * as THREE from 'three';
import { type StudioBeam } from '../scene/StudioBeam';
import React, {useEffect,useState,useRef} from 'react';
import {loadSharedLibrary,publishSharedLibrary} from '../cloud/cloud';
import {useCloudSession} from '../cloud/CloudSession';
export type Lamp = {id:string; x:number; y:number; size:number; power:number; dark:number; color:string; shape:'desk'|'floor'|'bulb'; on:boolean; beam?:'cone'|'spot'|'diffuse'|'strip'|'ring'; body?:string; mask?:string; angle?:number; spread?:number; beamX?:number; beamY?:number; beamHeight?:number; tiltH?:number; tiltV?:number; blend?:React.CSSProperties['mixBlendMode']; layerOpacity?:number; glow?:number; glowRadius?:number; glowColor?:string; engine?:'layer'|'physical'; z?:number; gloss?:number; contrast?:number; fill?:number; penumbra?:number; hiddenBody?:boolean};
const KEY='raqim_lighting_v1', EVT='raqim:lighting';
const defaults:Lamp[]=[{id:'desk',x:78,y:22,size:100,power:100,dark:35,color:'#ffd49a',shape:'desk',on:true},{id:'floor',x:15,y:35,size:100,power:100,dark:35,color:'#ffe2b5',shape:'floor',on:false}];
/** The room's lamp layer is fixed (Lama, Dec 2026): her «الاستديو المحايد» as it lit her screenshot of 8 Dec.
 *  Saved, shared and edited lamp lists are no longer read or written. */
const FIXED_LAMPS:Lamp[]=[{id:'neutral',x:50,y:30,size:100,power:75,dark:10,color:'#ffffff',shape:'desk',on:true,engine:'layer',beam:'diffuse',spread:190,beamHeight:110,glow:8,glowRadius:36,gloss:20,contrast:100,fill:60,penumbra:70,hiddenBody:true}];
let lamps:Lamp[]=FIXED_LAMPS;
function setLamps(_v:Lamp[]){/* fixed lighting */}
export function useLamps(){const [v,set]=useState(lamps);useEffect(()=>{const f=()=>set(lamps);window.addEventListener(EVT,f);return()=>window.removeEventListener(EVT,f)},[]);return v;}
type Preset={name:string; lamps:Lamp[]};
const readyLamp=(id:string,p:Partial<Lamp>):Lamp=>({...defaults[0],id,engine:'layer',beam:'spot',spread:100,beamHeight:110,glow:8,glowRadius:36,gloss:35,contrast:110,fill:15,penumbra:70,...p});
const readyPresets:Preset[]=[
 {name:'النحاسي الدافئ',lamps:[readyLamp('warm',{shape:'floor',x:83,y:18,beamX:-19,beamY:22,color:'#ffce8b',dark:55,power:95,gloss:65,contrast:125})]},
 {name:'ضوء الصباح',lamps:[readyLamp('morning',{hiddenBody:true,x:15,y:25,beam:'diffuse',color:'#fff1d7',dark:12,power:80,spread:170,fill:45,contrast:100})]},
 {name:'الليلي السينمائي',lamps:[readyLamp('night',{x:75,y:25,color:'#ffb765',dark:85,power:100,spread:70,gloss:75,contrast:145,fill:3})]},
 {name:'الاستديو المحايد',lamps:[readyLamp('neutral',{hiddenBody:true,x:50,y:30,beam:'diffuse',color:'#ffffff',dark:10,power:75,spread:190,fill:60,gloss:20,contrast:100})]},
 {name:'الغروب الكهرماني',lamps:[readyLamp('sunset',{hiddenBody:true,x:20,y:35,beam:'diffuse',color:'#ffae65',dark:45,power:85,spread:150,gloss:55,contrast:120})]},
 {name:'الضوء المزدوج',lamps:[readyLamp('cool',{hiddenBody:true,x:20,y:30,beam:'diffuse',color:'#91b9ff',dark:65,power:55,spread:150,fill:15}),readyLamp('warm2',{x:80,y:25,color:'#ffd092',dark:65,power:95,gloss:60,contrast:125})]}
];
let presets:Preset[]=[];
try{presets=JSON.parse(localStorage.getItem(KEY+'_presets')||'[]')}catch{}
try{if(!localStorage.getItem(KEY+'_ready_v2')){presets=[...presets,...readyPresets.filter(p=>!presets.some(q=>q.name===p.name))];localStorage.setItem(KEY+'_presets',JSON.stringify(presets));localStorage.setItem(KEY+'_ready_v2','1')}}catch{}
function setPresets(v:Preset[]){presets=v;try{localStorage.setItem(KEY+'_presets',JSON.stringify(v))}catch{}window.dispatchEvent(new Event(EVT));}
let revision=0;
let dirty=localStorage.getItem(KEY+'_dirty')==='1';
let activePreset=localStorage.getItem(KEY+'_active')||'';
function markDirty(){revision++;dirty=true;try{localStorage.setItem(KEY+'_dirty','1')}catch{}}
function setActive(name:string){activePreset=name;try{localStorage.setItem(KEY+'_active',name)}catch{}window.dispatchEvent(new Event(EVT));}
function usePresetState(){const [,refresh]=useState(0);useEffect(()=>{const f=()=>refresh(n=>n+1);window.addEventListener(EVT,f);return()=>window.removeEventListener(EVT,f)},[]);return {presets,activePreset};}
const readLampImage = (file: File): Promise<string> => new Promise((resolve,reject)=>{
 const reader=new FileReader(); reader.onerror=reject; reader.onload=()=>{const img=new Image();img.onerror=reject;img.onload=()=>{const k=Math.min(1,768/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/png'));};img.src=String(reader.result);};reader.readAsDataURL(file);
});
/** Actual WebGL lighting preview. It does not pretend to illuminate the existing HTML desk. */
const emptyPreviewLamps: Lamp[] = [];

export function PhysicalLightPreview({ list = emptyPreviewLamps, studioBeam }: { list?: Lamp[]; studioBeam?: StudioBeam }) {
 const beamApplier=useRef<((beam:StudioBeam)=>void)|null>(null);
 const hasStudioBeam=!!studioBeam;
 const host=useRef<HTMLDivElement>(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  const el=host.current;if(!el)return;
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true});}catch{setError('WebGL غير متاح على هذا الجهاز');return;}
  setError('');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x111111);
  const camera=new THREE.PerspectiveCamera(45,1,.1,100);camera.position.set(7,6,9);camera.lookAt(0,1,0);
  const dark=Math.max(0,...list.map(l=>l.dark));
  scene.add(new THREE.AmbientLight(0xffffff,hasStudioBeam ? .22 : Math.max(0,1-dark/100)*1.5));
  const materials:THREE.Material[]=[];const geometries:THREE.BufferGeometry[]=[];
  const mesh=(geometry:THREE.BufferGeometry,color:number,roughness:number,metalness=0)=>{
   const material=new THREE.MeshPhysicalMaterial({color,roughness,metalness});materials.push(material);geometries.push(geometry);
   const m=new THREE.Mesh(geometry,material);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;
  };
  const floor=mesh(new THREE.BoxGeometry(10,.2,7),0x806348,.65);floor.position.y=-.1;
  const wall=mesh(new THREE.BoxGeometry(10,5,.2),0x9a9a9a,.85);wall.position.set(0,2.5,-3.5);
  const book=mesh(new THREE.BoxGeometry(2,.35,2.8),0x604333,.55);book.position.set(-1,.175,0);
  const metal=mesh(new THREE.SphereGeometry(.65,32,24),0xc58b52,.28,.7);metal.position.set(1.5,.65,0);
  const lights:THREE.Light[]=[];
  for(const l of list.filter(l=>l.engine==='physical'&&l.on)){
   const x=(l.x-50)/10,y=Math.max(.1,l.z??3),z=(l.y-50)/15;
   const power=Math.max(0,l.power/100)*100;
   const h=THREE.MathUtils.degToRad(l.tiltH??0),v=THREE.MathUtils.degToRad(l.tiltV??0),a=THREE.MathUtils.degToRad(l.angle??0);
   const direction=new THREE.Vector3(Math.sin(h),-Math.cos(v),Math.sin(v)).applyAxisAngle(new THREE.Vector3(0,1,0),a).normalize();
   if(l.beam==='diffuse'||l.beam==='ring'){
    const light=new THREE.PointLight(l.color,power,Math.max(1,(l.beamHeight??60)/5),2);light.position.set(x,y,z);light.castShadow=true;scene.add(light);lights.push(light);
   }else{
    const light=new THREE.SpotLight(l.color,power,Math.max(1,(l.beamHeight??60)/5),THREE.MathUtils.degToRad(Math.min(85,Math.max(2,(l.spread??60)*(l.beam==='spot'?.25:.6)))),.5,2);
    light.position.set(x,y,z);light.target.position.copy(light.position).add(direction);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.0002;scene.add(light,light.target);lights.push(light);
   }
  }
  el.appendChild(renderer.domElement);
  const draw=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);};
  const observer=new ResizeObserver(draw);observer.observe(el);draw();
  return()=>{observer.disconnect();lights.forEach(l=>{if(l instanceof THREE.PointLight||l instanceof THREE.SpotLight)l.shadow.dispose();l.dispose();});materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());renderer.dispose();renderer.domElement.remove();};
 },[list,hasStudioBeam]);
 useEffect(()=>{if(studioBeam)beamApplier.current?.(studioBeam)},[studioBeam]);
 return <><div ref={host} data-light-preview style={{height:220,width:'100%'}}/>{error&&<span role="alert">{error}</span>}</>;
}

export function LightingScene(){
useEffect(()=>{let active=true;const refresh=async()=>{const before=revision;try{const raw=await loadSharedLibrary();const data=raw?JSON.parse(raw):null;if(active&&!dirty&&before===revision&&Array.isArray(data?.sceneLighting)){setLamps(data.sceneLighting);if(Array.isArray(data.sceneLightingPresets))setPresets([...data.sceneLightingPresets,...readyPresets.filter(p=>!data.sceneLightingPresets.some((q:Preset)=>q.name===p.name))]);}}catch{}};void refresh();const timer=window.setInterval(refresh,60000);return()=>{active=false;clearInterval(timer)}},[]);

return null;}
export function LightingStudio({mode='lighting',selectedId}:{mode?:'lighting'|'sizes';selectedId?:string}={}){const list=useLamps();const presetState=usePresetState();const {isAdmin}=useCloudSession();const [selected,select]=useState(list[0]?.id||'');const [status,setStatus]=useState('');const [busy,setBusy]=useState(false);const [name,setName]=useState('');const [preset,setPreset]=useState('');const l=list.find(x=>x.id===(selectedId||selected))||list[0];const change=(p:Partial<Lamp>)=>{if(!l)return;markDirty();setActive('');setLamps(list.map(x=>x.id===l.id?{...x,...p}:x))};const add=()=>{const id=crypto.randomUUID();markDirty();setActive('');setLamps([...list,{...defaults[0],id,x:50,y:25,beam:'cone',engine:'physical'}]);select(id)};
const publish=async()=>{if(!isAdmin)return;setBusy(true);try{const raw=await loadSharedLibrary();if(!raw)throw new Error('تعذر قراءة المكتبة العامة');const data=JSON.parse(raw);await publishSharedLibrary(JSON.stringify({...data,sceneLighting:lamps,sceneLightingPresets:presets}));dirty=false;try{localStorage.removeItem(KEY+'_dirty')}catch{}setStatus('تم نشر الإضاءة للجميع');}catch(e){setStatus('تعذر النشر: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}};
return <div className="flex flex-col gap-3 text-xs [&_input[type=range]]:w-full [&_input[type=file]]:w-full [&_select]:max-w-full"><strong className="bg-[#242424] text-white rounded-md text-center py-2">{mode==='sizes'?'شكل وحجم المصباح':`المصباح ${Math.max(0,list.findIndex(x=>x.id===l?.id))+1}`}</strong>{mode==='lighting'&&<div className="flex flex-col gap-2 border rounded p-2"><strong>أنماط الإضاءة</strong><span>النمط المفعّل: {presetState.activePreset||'إعدادات يدوية'}</span><input placeholder="اسم النمط" value={name} onChange={e=>setName(e.target.value)}/><button disabled={!name.trim()} onClick={()=>{const n=name.trim();markDirty();setPresets([...presets.filter(p=>p.name!==n),{name:n,lamps:list.map(l=>({...l}))}]);setPreset(n);setName('');setStatus('تم إنشاء النمط محلياً؛ اضغطي تفعيل النمط')}}>إنشاء / حفظ النمط</button><select value={preset} onChange={e=>setPreset(e.target.value)}><option value="">اختر نمطاً</option>{presetState.presets.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}</select><button disabled={!preset} onClick={()=>{const p=presets.find(x=>x.name===preset);if(p){markDirty();setAmbient('none');const next=p.lamps.map(l=>({...l}));setLamps(next);setActive(p.name);select(next[0]?.id||'');setStatus(JSON.stringify(lamps)===JSON.stringify(next)?'تم استبدال الإضاءة السابقة وتفعيل '+p.name:'تعذر تفعيل النمط')}}}>تفعيل النمط</button><button disabled={!preset} onClick={()=>{revision++;setPresets(presets.filter(p=>p.name!==preset));if(activePreset===preset){setLamps([]);setActive('');select('')}setPreset('');setStatus('تم حذف النمط محلياً')}}>حذف النمط</button></div>}{mode==='lighting'&&<button onClick={add}>+ إضافة مصباح</button>}{!selectedId&&<select value={l?.id||''} onChange={e=>select(e.target.value)}>{list.map((x,i)=><option key={x.id} value={x.id}>مصباح {i+1}</option>)}</select>}{l&&<>{mode==='sizes'&&<label>الشكل <select value={l.shape} onChange={e=>change({shape:e.target.value as Lamp['shape']})}><option value="desk">مكتبي</option><option value="floor">واقف</option><option value="bulb">لمبة</option></select></label>}{mode==='lighting'&&<div className="flex flex-col gap-2 border rounded p-2"><div className="grid grid-cols-2 gap-2 items-start" dir="rtl"><div className="min-w-0 flex flex-col gap-2"><section className="border rounded-lg p-2 flex flex-col gap-2 bg-white"><strong>جسم المصباح وقناعه</strong>{(['body','mask'] as const).map(k=><label key={k}>{k==='body'?'صورة الجسم':'قناع الجسم (PNG شفاف)'}<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(f)try{change({[k]:await readLampImage(f)})}catch{setStatus('تعذر قراءة الصورة')}}}/>{l[k]&&<button onClick={()=>change({[k]:undefined})}>حذف الصورة</button>}</label>)}<strong>إضاءة Three.js ثلاثية الأبعاد</strong><label>ارتفاع المصدر Z <input type="range" min={0.1} max={10} step={0.1} value={l.z??3} onChange={e=>change({z:Number(e.target.value),engine:'physical'})}/></label>{l.body&&<img src={l.body} alt="جسم المصباح" className="w-full aspect-square object-contain bg-[#252525] rounded"/>}</section><section className="border rounded-lg p-2 flex flex-col gap-2 bg-white"><strong>نوع الشعاع</strong><select value={l.beam||'diffuse'} onChange={e=>change({beam:e.target.value as Lamp['beam']})}><option value="cone">مخروطي</option><option value="spot">مركز</option><option value="diffuse">منتشر</option><option value="strip">خطي</option><option value="ring">حلقي</option></select>{([['angle','اتجاه الشعاع',0,360,0],['spread','اتساع الشعاع',1,200,60],['beamHeight','ارتفاع الشعاع',1,200,60],['tiltH','زاوية H',-75,75,0],['tiltV','زاوية V',-89,89,0],['beamX','إزاحة مخرج الضوء أفقياً',-50,50,0],['beamY','إزاحة مخرج الضوء رأسياً',-50,50,0]] as const).map(([k,label,min,max,def])=><label key={k}>{label}<input type="range" min={min} max={max} value={l[k]??def} onChange={e=>change({[k]:Number(e.target.value)})}/></label>)}</section></div><div className="min-w-0 flex flex-col gap-2"><section className="border rounded-lg overflow-hidden bg-[#242424]"><PhysicalLightPreview list={list}/></section><span className="text-[10px]">معاينة إضاءة تجريبية</span><section className="border rounded-lg p-2 flex flex-col gap-2 bg-white"><strong>اللمعان والتباين وتعبئة الظلال</strong>{([['gloss','لمعان الضوء',0,100,35],['contrast','تباين الضوء والظل',50,180,100],['fill','تعبئة الظلال',0,100,0],['penumbra','نعومة حافة الشعاع',0,100,70]] as const).map(([k,label,min,max,def])=><label key={k}>{label}<input type="range" min={min} max={max} value={l[k]??def} onChange={e=>change({[k]:Number(e.target.value)})}/></label>)}</section></div></div></div>}{mode==='lighting'&&<label>اللون <input type="color" value={l.color} onChange={e=>change({color:e.target.value})}/></label>}{([['x','موضع المصباح X %'],['y','موضع المصباح Y %'],['size','الحجم'],['power','قوة الضوء %'],['dark','ظلام الغرفة %']] as const).filter(([k])=>mode==='sizes'?['x','y','size'].includes(k):['x','y','power','dark'].includes(k)).map(([k,label])=><label key={k} className="flex justify-between items-center gap-2">{label}<input className="border rounded w-24 p-1" type="number" min={0} max={k==='size'?undefined:100} value={l[k]} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))change({[k]:Math.max(0,k==='size'?n:Math.min(100,n))})}}/></label>)}{mode==='lighting'&&<label><input type="checkbox" checked={l.on} onChange={e=>change({on:e.target.checked})}/> تشغيل افتراضي</label>}{mode==='lighting'&&<button onClick={()=>{markDirty();setActive('');setLamps(list.filter(x=>x.id!==l.id))}}>حذف المصباح</button>}</>}<button disabled={!isAdmin||busy} className="bg-[#166534] text-white rounded p-2 disabled:opacity-50" onClick={()=>void publish()}>حفظ ونشر للجميع</button><span role="status">{status}</span></div>}

export function LightingPresetMenu(){
 const list=useLamps();const state=usePresetState();const [name,setName]=useState('');
 return <div className="flex flex-col gap-2 p-2">
 <strong>المصابيح الحالية — {list.filter(l=>l.on).length} تعمل</strong>
 {list.map((l,i)=><button type="button" key={l.id} aria-pressed={l.on} className="flex justify-between border rounded p-2" onClick={()=>{markDirty();setActive('');setLamps(lamps.map(x=>x.id===l.id?{...x,on:!x.on}:x))}}><span>مصباح الاستديو {i+1}</span><span>{l.on?'● تشغيل':'○ إطفاء'}</span></button>)}
 <strong>الأنماط المحفوظة</strong>
 <div className="flex gap-1"><input className="border rounded min-w-0 flex-1" placeholder="اسم النمط الجديد" value={name} onChange={e=>setName(e.target.value)}/><button type="button" aria-label="إضافة نمط" disabled={!name.trim()} onClick={()=>{const n=name.trim();markDirty();setPresets([...presets.filter(p=>p.name!==n),{name:n,lamps:list.map(l=>({...l}))}]);setName('')}}>＋</button></div>
 {state.presets.map(p=><div key={p.name} className="flex gap-2 items-center"><button type="button" className={'flex-1 text-right rounded p-2 '+(state.activePreset===p.name?'bg-amber-200 text-black':'')} onClick={()=>{markDirty();setAmbient('none');setLamps(p.lamps.map(l=>({...l})));setActive(p.name)}}>{p.name}</button><button type="button" aria-label={'حذف '+p.name} onClick={()=>{markDirty();setPresets(presets.filter(x=>x.name!==p.name));if(activePreset===p.name){setLamps([]);setActive('')}}}>×</button></div>)}
 <button type="button" onClick={()=>{markDirty();setAmbient('none');setLamps(lamps.map(l=>({...l,on:false,dark:0})));setActive('')}}>إطفاء جميع المصابيح</button>
 </div>
}
