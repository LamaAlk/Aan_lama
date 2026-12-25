import {useState} from 'react';
import {ImagePlus,Loader2,Trash2} from 'lucide-react';
import type {AyahFlowItem} from '../types';
import {SURAHS_META} from '../utils/quranData';
import {fetchVerseRun} from '../utils/quranSearch';
import {compressPicture} from '../utils/compressPicture';
import {flowImportToken} from '../cloud/cloud';

type Kind='ayah'|'surah'|'dua'|'note'|'unknown';
type Row={kind:Kind;text:string;surahNumber:number;fromAyah:number;toAyah:number;repetitions:number;referenceOnly:boolean};
const empty=(text=''):Row=>({kind:'unknown',text,surahNumber:0,fromAyah:1,toAyah:1,repetitions:1,referenceOnly:false});
const norm=(s:string)=>s.normalize('NFC').replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06edـ]/g,'').replace(/ٱ/g,'ا').replace(/[^ء-ي]/g,'');
const field='w-full min-w-0 rounded border border-neutral-300 bg-white dark:bg-neutral-800 px-2 py-1.5 text-xs';
const kinds:Record<Kind,string>={unknown:'غير واضح — اختيار التصنيف',ayah:'آيات',surah:'سورة',dua:'أدعية',note:'ملاحظات'};
export default function FlowImageImport({onImport}:{onImport:(title:string,items:AyahFlowItem[])=>void}){
 const [rows,setRows]=useState<Row[]>([]);
 const [title,setTitle]=useState('التحصين');
 const [paste,setPaste]=useState('');
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const change=(i:number,p:Partial<Row>)=>{setConfirmed(false);setRows(old=>old.map((r,j)=>i===j?{...r,...p}:r));};
 const read=async(file:File)=>{
  setBusy(true);setStatus('');setConfirmed(false);
  try{
   if(!file.type.startsWith('image/'))throw Error('يلزم اختيار صورة.');
   const token=await flowImportToken();
   const data=await compressPicture(file,2200);
   const res=await fetch('/api/flow/import-image',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({imageBase64:data.split(',')[1],mimeType:'image/jpeg'})});
   const body=await res.json().catch(()=>null);
   if(!res.ok||!body)throw Error(body?.error||'خدمة القراءة غير متاحة في هذه النسخة.');
   if(!Array.isArray(body.items)||!body.items.length)throw Error('لم يُعثر على نص واضح.');
   setRows(body.items.map((r:Row)=>({...empty(),...r})));if(body.title)setTitle(body.title);
   setStatus('تلزم مراجعة التصنيف والتكرار والنص المستخرج قبل الحفظ.');
  }catch(e){setStatus(e instanceof Error?e.message:'تعذر قراءة الصورة.')}finally{setBusy(false)}
 };
 const save=async()=>{
  if(!confirmed||busy)return;
  setBusy(true);setStatus('');
  try{
   const items:AyahFlowItem[]=[];
   for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(!r.text.trim()||r.kind==='unknown')throw Error('تلزم مراجعة العنصر '+(i+1)+' وتحديد تصنيفه.');
    const base={id:crypto.randomUUID(),text:r.text.trim(),importedText:r.text.trim(),repetitions:Math.max(1,Math.min(99,Math.floor(r.repetitions)||1))};
    if(r.kind==='dua'||r.kind==='note'){items.push({...base,kind:r.kind,surahNumber:0,ayahNumber:0,surahName:''});continue;}
    const meta=SURAHS_META.find(m=>m.number===Number(r.surahNumber));
    if(!meta)throw Error('يلزم تحديد السورة للعنصر '+(i+1));
    const from=r.kind==='surah'?1:Number(r.fromAyah),to=r.kind==='surah'?meta.versesCount:Number(r.toAyah);
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>meta.versesCount)throw Error('تلزم مراجعة نطاق الآيات في العنصر '+(i+1));
    const run=await fetchVerseRun(meta.number,from,to);
    if(run.length!==to-from+1)throw Error('تعذر جلب النص الكامل من المصحف للعنصر '+(i+1));
    const canonical=run.map(v=>v.text).join(' ۝ ');
    if(!r.referenceOnly&&norm(r.text)!==norm(canonical))throw Error('العنصر '+(i+1)+' لا يطابق النص القرآني المحدد. يلزم تصحيح النطاق أو اعتماد نص المصحف بعد المراجعة.');
    items.push({...base,kind:'ayah',surahNumber:meta.number,ayahNumber:from,ayahEnd:to,surahName:meta.name,text:canonical,verified:true});
   }
   onImport(title.trim()||'التحصين',items);
  }catch(e){setStatus(e instanceof Error?e.message:'تعذر حفظ الخطة.')}finally{setBusy(false)}
 };
 return <div data-flow-scroll="true" className="min-h-0 overflow-y-auto px-4 pb-4 space-y-3 text-right" dir="rtl">
 <label className="block rounded-xl border border-dashed border-neutral-400 p-4 text-center text-sm cursor-pointer"><ImagePlus className="mx-auto mb-1"/>{busy?'جاري تحويل الصورة إلى نص…':'رفع صورة — تُحوَّل إلى نص وتُصنَّف: آيات · سورة · أدعية · ملاحظات'}<input type="file" accept="image/*" disabled={busy} className="block w-full mt-2 text-xs" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void read(f)}}/></label>
 <p className="text-[10px] text-neutral-500">ترسل الصورة إلى خدمة Gemini عند الاستيراد. يُستحسن عدم رفع معلومات شخصية. تلزم مراجعة التصنيف والنص قبل اعتماده.</p>
 <details><summary className="text-xs cursor-pointer">أو لصق النص يدوياً (بدون خدمة الصور)</summary><textarea className={field} rows={4} value={paste} onChange={e=>setPaste(e.target.value)} placeholder="كل آية أو دعاء أو ملاحظة في سطر"/><button type="button" className="border rounded px-2 py-1 text-xs" onClick={()=>{setRows(paste.split(/\n+/).map(t=>t.trim()).filter(Boolean).slice(0,100).map(empty));setConfirmed(false)}} disabled={busy}>تقسيم النص للمراجعة</button></details>
 <label className="block text-xs">اسم الملف<input className={field} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 {rows.map((r,i)=><div key={i} className="rounded-lg border border-neutral-300 p-2 space-y-1.5">
 <div className="flex gap-2"><span className="text-xs">{i+1}</span><select className={field} value={r.kind} onChange={e=>change(i,{kind:e.target.value as Kind})}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button type="button" aria-label="حذف العنصر" onClick={()=>{setRows(old=>old.filter((_,j)=>i!==j));setConfirmed(false)}}><Trash2 size={15}/></button></div>
 <textarea className={field+' font-quran'} rows={3} value={r.text} onChange={e=>change(i,{text:e.target.value})}/>
 {(r.kind==='ayah'||r.kind==='surah')&&<><select className={field} value={r.surahNumber} onChange={e=>change(i,{surahNumber:Number(e.target.value)})}><option value={0}>اختيار السورة</option>{SURAHS_META.map(m=><option key={m.number} value={m.number}>{m.name}</option>)}</select>{r.kind==='ayah'&&<div className="flex gap-2 text-xs"><label>من<input type="number" min={1} className={field} value={r.fromAyah} onChange={e=>change(i,{fromAyah:Number(e.target.value)})}/></label><label>إلى<input type="number" min={1} className={field} value={r.toAyah} onChange={e=>change(i,{toAyah:Number(e.target.value)})}/></label></div>}<label className="flex gap-1 text-xs"><input type="checkbox" checked={r.referenceOnly} onChange={e=>change(i,{referenceOnly:e.target.checked})}/> اعتماد النص الكامل من المصحف وفق السورة والنطاق أعلاه</label></>}
 <label className="flex gap-2 items-center text-xs">التكرار<input type="number" min={1} max={99} value={r.repetitions} onChange={e=>change(i,{repetitions:Number(e.target.value)})} className="w-16 border rounded px-1"/></label>
 </div>)}
 {rows.length>0&&<><label className="flex gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> راجعت النص والتصنيف، وأوافق على جلب النص القرآني من المصحف.</label><button type="button" disabled={!confirmed||busy} onClick={()=>void save()} className="w-full bg-black text-white rounded-full p-2 text-xs disabled:opacity-40">إضافة البطاقات إلى المجموعة</button></>}
 <div role="status" className="text-xs">{busy&&<Loader2 size={14} className="inline animate-spin"/>} {status}</div>
 </div>;
}
