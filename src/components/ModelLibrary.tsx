import {useEffect,useState,useRef} from 'react';
import {Box,Eye,EyeOff,Upload,Calendar,Grip,Plus} from 'lucide-react';
import {importModel,listModels,modelSelection,selectModel,modelPlacements,placeModel,hideModel,ensureModelThumbnail,MODEL_DRAG_TYPE,MODEL_CHANGE,type ModelRecord} from '../scene/UserModelLibrary';

export function ModelLibrary({compact=false}:{compact?:boolean}={}){
 const [models,setModels]=useState<ModelRecord[]>([]);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const [calendar,setCalendar]=useState('');
 const [visible,setVisible]=useState<string[]>([]);
 const input=useRef<HTMLInputElement>(null);
 const refresh=()=>{void listModels().then(setModels).catch(e=>setNotice(String(e)));setCalendar(modelSelection('calendar'));setVisible(modelPlacements().map(p=>p.id))};
 useEffect(()=>{refresh();let active=true;void listModels().then(async records=>{for(const record of records){if(!active)break;try{await ensureModelThumbnail(record)}catch{} }if(active)refresh()}).catch(()=>{});window.addEventListener(MODEL_CHANGE,refresh);return()=>{active=false;window.removeEventListener(MODEL_CHANGE,refresh)}},[]);
 const addFiles=async(files:File[])=>{
  if(busy||!files.length)return;
  setBusy(true);const errors:string[]=[];let count=0;
  try{for(const file of files){try{await importModel(file);count++}catch(error){errors.push(file.name+': '+String(error))}}refresh();setNotice([count?'تم حفظ '+count+' نموذج':'',...errors].filter(Boolean).join(' · '));}finally{setBusy(false)}
 };
 return <section dir="rtl" className={compact?"grid gap-2 p-2 text-xs text-black bg-[#e8e8e8] rounded-md":"grid gap-3 p-3 text-sm text-white"}>
  <header className="flex items-center justify-between"><span>مجسمات المكتب</span><button type="button" onClick={()=>input.current?.click()} disabled={busy} className="flex items-center gap-1 rounded border border-white/25 px-2 py-1"><Plus size={15}/> استيراد</button></header>
  <input ref={input} hidden type="file" multiple accept=".fbx,.obj,.glb" disabled={busy} onChange={e=>{const files=Array.from<File>(e.currentTarget.files??[]);e.currentTarget.value='';void addFiles(files)}}/>
  <div className={compact?"grid grid-cols-4 gap-1.5 max-h-[260px] overflow-y-auto":"grid grid-cols-2 gap-2"}>
   {models.map(model=><article key={model.id} draggable onDragStart={e=>{e.dataTransfer.setData(MODEL_DRAG_TYPE,model.id);e.dataTransfer.effectAllowed='copyMove'}} className={compact?"min-w-0 rounded-lg border border-neutral-300 bg-white overflow-hidden cursor-grab":"min-w-0 rounded-lg border border-white/20 bg-black/10 overflow-hidden cursor-grab"}>
    <div className="relative aspect-[4/3] grid place-items-center bg-black/20">
      {model.thumbnail?<img src={model.thumbnail} alt={model.name} draggable={false} className="h-full w-full object-contain"/>:<Box size={30} aria-hidden="true"/>}
      <Grip size={14} className="absolute top-2 right-2"/>
      <button type="button" className="absolute top-1 left-1 rounded bg-black/40 text-white p-1" aria-label={(visible.includes(model.id)?'إخفاء ':'إظهار ')+model.name} aria-pressed={visible.includes(model.id)} onClick={()=>visible.includes(model.id)?hideModel(model.id):placeModel(model.id)}>{visible.includes(model.id)?<Eye size={17}/>:<EyeOff size={17}/>}</button>
    </div>
    <div className="p-2"><div className="truncate text-xs" title={model.name}>{model.name}</div><small className="opacity-60">{model.format.toUpperCase()}</small><button type="button" aria-pressed={calendar===model.id} className="mt-1 flex w-full items-center justify-center gap-1 rounded border border-white/20 p-1 text-[10px]" onClick={()=>selectModel('calendar',calendar===model.id?'':model.id)}><Calendar size={12}/>{calendar===model.id?'إرجاع التقويم الأصلي':'استبدال التقويم'}</button></div>
   </article>)}
  </div>
  <button type="button" disabled={busy} className={compact?"flex items-center justify-center gap-1 rounded border border-neutral-400 p-2 text-center text-xs":"flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/40 p-3 text-center text-xs"} onClick={()=>input.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void addFiles(Array.from<File>(e.dataTransfer.files))}}><Upload size={20}/>{busy?'جارٍ الاستيراد…':'إفلات ملفات FBX / OBJ / GLB أو اختيارها'}</button>
  <p className="text-xs opacity-70">اسحبي أي مجسم من بطاقته إلى الطاولة، أو استخدمي زر العين. كل مجسم مستقل.</p>
  <p role="status" className="text-xs">{notice}</p>
 </section>;
}
