import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { DuaReference } from '../types';
import { refUrl } from '../utils/flowVerify';

/** Arabic count words for the sources line: «مصدر واحد», «مصدران», «٣ مصادر». */
const sourcesLine = (n: number) =>
  n === 1 ? 'ذكره مصدر واحد:' : n === 2 ? 'ذكره مصدران:' : `ذكرته ${n.toLocaleString('ar-EG')} مصادر:`;

const SAGE = '#7E9A86'; // has sources
const GREY = '#B5B0A7'; // no sources

/**
 * A dua's «!»: sage green when it has sources, grey when it has none.
 * Tapping it lists the sources; each opens a Google search that shows the source itself.
 */
export const DuaRefsMark: React.FC<{refs?:DuaReference[];text?:string;onChange?:(refs:DuaReference[])=>void}> = ({refs=[],text='',onChange}) => {
 const [open,setOpen]=useState(false);
 const [label,setLabel]=useState('');
 const [query,setQuery]=useState('');
 const box=useRef<HTMLDivElement|null>(null);
 const searchText=text.trim().slice(0,350);
 const sites=[{label:'الدرر السنية',domain:'dorar.net'},{label:'موقع ابن باز',domain:'binbaz.org.sa'},{label:'إسلام ويب',domain:'islamweb.net'},{label:'الإسلام سؤال وجواب',domain:'islamqa.info'}];
 const search=(q:string)=>refUrl({label:'بحث',query:q});
 useEffect(()=>{if(!open)return;const off=(e:PointerEvent)=>{if(box.current&&!box.current.contains(e.target as Node))setOpen(false)};window.addEventListener('pointerdown',off);return()=>window.removeEventListener('pointerdown',off)},[open]);
 return <div ref={box} dir="rtl" className="relative inline-flex items-center gap-1" data-flow-scroll="true">
 <button type="button" aria-label="البحث عن مراجع الدعاء" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="w-6 h-6 rounded-full bg-neutral-900 text-white font-bold text-xs">!</button>
 <span className="text-[10px]">{refs.length?refs.length+' مراجع مضافة':'بحث وتحقق'}</span>
 {open&&<div className="absolute bottom-full mb-2 left-0 w-[270px] max-h-72 overflow-auto rounded-xl bg-white dark:bg-neutral-900 border border-neutral-300 p-3 shadow-xl z-50 text-xs space-y-2">
 <strong>مراجع الدعاء والبحث</strong>
 {refs.map((r,i)=><div key={i} className="flex gap-1 items-center"><a className="flex-1 underline" href={refUrl(r)} target="_blank" rel="noopener noreferrer">{r.label}</a>{onChange&&<button type="button" aria-label="إزالة المرجع" onClick={()=>onChange(refs.filter((_,j)=>j!==i))}>×</button>}</div>)}
 <p className="text-neutral-500">مواقع مقترحة للبحث، وليست مصادر مؤكدة لهذا النص:</p>
 {sites.map(site=><a key={site.domain} className="block rounded border border-neutral-300 p-1.5" href={search('site:'+site.domain+' '+searchText)} target="_blank" rel="noopener noreferrer">{site.label} ↗</a>)}
 <a className="block underline" href={search(searchText+' صحة الدعاء ومصدره')} target="_blank" rel="noopener noreferrer">بحث عام في Google ↗</a>
 {onChange&&<form className="space-y-1" onSubmit={e=>{e.preventDefault();if(label.trim()){onChange([...refs,{label:label.trim(),query:query.trim()||label.trim()+' '+searchText}]);setLabel('');setQuery('')}}}>
 <input className="w-full border rounded p-1" placeholder="اسم المرجع" value={label} onChange={e=>setLabel(e.target.value)}/>
 <input className="w-full border rounded p-1" placeholder="عبارة البحث (اختياري)" value={query} onChange={e=>setQuery(e.target.value)}/>
 <button type="submit" className="rounded border px-2 py-1">إضافة مرجع</button></form>}
 <p className="text-[10px] text-neutral-500">وجود رابط بحث لا يعني صحة نسبة الدعاء.</p>
 </div>}
 </div>;
};

/**
 * A verse's check against the mushaf: a quiet sage tick when it matches; when it differs, a warning with the way to
 * put the mushaf's own text in its place. Nothing while it hasn't been checked (e.g. offline).
 */
export const VerseCheckMark: React.FC<{ verified?: boolean; onUseMushaf: () => void }> = ({ verified, onUseMushaf }) => {
  if (verified === true)
    return (
      <span title="مطابقة للمصحف" aria-label="مطابقة للمصحف" className="inline-flex items-center" style={{ color: SAGE }}>
        <Check className="w-3 h-3" strokeWidth={3} />
      </span>
    );
  if (verified === false)
    return (
      <button
        type="button"
        onClick={onUseMushaf}
        title="النص لا يطابق المصحف — اضغط لوضع نص المصحف مكانه"
        className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 bg-[#FCEFE3] text-[#A1521B] text-[9.5px] font-alexandria cursor-pointer"
        dir="rtl"
      >
        ⚠︎ لا يطابق المصحف · تصحيح
      </button>
    );
  return null;
};
