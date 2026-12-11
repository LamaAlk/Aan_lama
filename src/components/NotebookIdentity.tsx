import React,{useState} from 'react';
import {DeskBook} from '../types';
type Identity={paper:string;pattern:string;spacing:number;binding:string;sections:{name:string;from:number;to:number;color:string}[]};
const defaults:Identity={paper:'#f4eedf',pattern:'أسطر',spacing:24,binding:'جلدي',sections:[]};
export function NotebookIdentity({book,onChange,onClose}:{book:DeskBook;onChange:(b:DeskBook)=>void;onClose:()=>void}){
 const key='raqim.identity.'+book.id;
 const [identity,setIdentity]=useState<Identity>(()=>{try{return {...defaults,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{return defaults}});
 const [tab,setTab]=useState(0),[page,setPage]=useState(0),[notice,setNotice]=useState('');
 const save=(p:Partial<Identity>)=>{const next={...identity,...p};setIdentity(next);try{localStorage.setItem(key,JSON.stringify(next));setNotice('')}catch{setNotice('تعذر الحفظ')}};
 const update=(p:Partial<DeskBook>)=>onChange({...book,...p,clothV:1});
 const count=book.pages.length;
 const background=identity.pattern==='نقاط'?'radial-gradient(#999 1px, transparent 1px)':identity.pattern==='مربعات'?'linear-gradient(#9995 1px,transparent 1px),linear-gradient(90deg,#9995 1px,transparent 1px)':identity.pattern==='أسطر'?'linear-gradient(#9995 1px,transparent 1px)':'none';
 return <section dir="rtl" className="fixed z-[250] top-[8vh] right-[5vw] bg-[#faf7ef] text-[#40372c] rounded-xl shadow-2xl p-4 overflow-auto" style={{width:'min(700px,90vw)',height:'min(620px,84dvh)',resize:'both'}} onPointerDown={e=>e.stopPropagation()}>
 <header className="flex justify-between mb-3"><strong>هوية الدفتر</strong><button onClick={onClose}>إغلاق ×</button></header>
 <nav className="flex flex-wrap gap-2 mb-4">{['الغلاف','الدفتر','فواصل الكتب','التجليد','تحرير الصفحة'].map((t,i)=><button key={t} className={'p-2 rounded '+(tab===i?'bg-[#d9d3c3]':'')} onClick={()=>setTab(i)}>{t}</button>)}</nav>
 <div className="grid grid-cols-2 gap-4">
 <div className="relative rounded shadow min-h-[260px] p-4 overflow-hidden" style={{backgroundColor:tab===0?book.color:identity.paper,backgroundImage:tab===0?(book.coverImageUrl?'url('+book.coverImageUrl+')':'none'):background,backgroundSize:tab===0?'cover':identity.spacing+'px '+identity.spacing+'px'}}>
 {tab===0?<strong className="text-white">{book.title}</strong>:<div style={{whiteSpace:'pre-wrap',lineHeight:identity.spacing+'px'}}>{book.pages[page]}</div>}
 {identity.sections.filter(s=>tab===0||(page+1>=s.from&&page+1<=s.to)).map((s,i)=><span key={i} className="absolute left-0 text-white text-xs p-1" style={{top:40+i*24,background:s.color}}>{s.name}</span>)}
 </div><div className="flex flex-col gap-3">
 {tab===0&&<><label>اسم الدفتر<input className="block border rounded w-full" value={book.title} onChange={e=>update({title:e.target.value})}/></label><label>لون الغلاف <input type="color" value={book.color} onChange={e=>update({color:e.target.value})}/></label><label>صورة الخلفية<input type="file" accept="image/*,.svg" onChange={e=>{const f=e.target.files?.[0];if(!f)return;const r=new FileReader();r.onload=()=>update({coverImageUrl:String(r.result),coverPicture:undefined,coverTexture:undefined});r.readAsDataURL(f)}}/></label><button onClick={()=>update({coverImageUrl:undefined,coverPicture:undefined})}>إزالة صورة الخلفية</button></>}
 {tab===1&&<><label>لون الورق <input type="color" value={identity.paper} onChange={e=>save({paper:e.target.value})}/></label><select value={identity.pattern} onChange={e=>save({pattern:e.target.value})}>{['أسطر','نقاط','مربعات','فارغ'].map(t=><option key={t}>{t}</option>)}</select><label>التباعد <input type="range" min="8" max="48" value={identity.spacing} onChange={e=>save({spacing:+e.target.value})}/></label></>}
 {tab===2&&<><button onClick={()=>save({sections:[...identity.sections,{name:'قسم جديد',from:1,to:Math.max(1,count),color:'#ad6555'}]})}>+ قسم جديد</button>{identity.sections.map((s,i)=><div key={i} className="border p-2 rounded">{(['name','from','to','color'] as const).map(k=><label key={k} className="block">{({name:'الاسم',from:'من صفحة',to:'إلى صفحة',color:'اللون'})[k]} <input className="max-w-full border" type={k==='color'?'color':k==='name'?'text':'number'} min={1} max={count} value={s[k]} onChange={e=>save({sections:identity.sections.map((v,j)=>j===i?{...v,[k]:k==='from'||k==='to'?Math.max(1,Math.min(count,+e.target.value)):e.target.value}:v)})}/></label>)}<button onClick={()=>save({sections:identity.sections.filter((_,j)=>j!==i)})}>حذف</button></div>)}</>}
 {tab===3&&<><label>نوع التجليد<select value={identity.binding} onChange={e=>save({binding:e.target.value})}>{['بدون','جلدي','خياطة','حلزوني'].map(t=><option key={t}>{t}</option>)}</select></label><label>عدد الصفحات <input type="number" min={1} max={1000} value={count} onChange={e=>{const n=Math.max(1,Math.min(1000,+e.target.value||1));if(n<count&&book.pages.slice(n).some(Boolean)){setNotice('لا يمكن حذف صفحات مكتوبة');return}update({pages:Array.from({length:n},(_,i)=>book.pages[i]||'')});setPage(Math.min(page,n-1))}}/></label></>}
 {tab===4&&<><label>الصفحة <input type="number" min={1} max={count} value={page+1} onChange={e=>setPage(Math.max(0,Math.min(count-1,+e.target.value-1)))}/></label><textarea rows={8} value={book.pages[page]||''} onChange={e=>update({pages:book.pages.map((p,i)=>i===page?e.target.value:p)})}/></>}
 <small>{notice}</small></div></div></section>
}
