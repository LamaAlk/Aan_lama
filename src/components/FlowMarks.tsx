import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check } from 'lucide-react';
import type { DuaReference } from '../types';
import { refUrl } from '../utils/flowVerify';


const SAGE = '#7E9A86'; // has sources

/**
 * A dua's «!»: sage green when it has sources, grey when it has none.
 * Tapping it lists the sources; each opens a Google search that shows the source itself.
 */
/** رسالة منبثقة وسط الشاشة، خارج الورقة حتى لا تُقص */
export const Popup: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({ onClose, children }) => {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div data-rep-popover="true" dir="rtl" className="fixed inset-0 z-[80] grid place-items-center p-5 bg-black/20 backdrop-blur-sm"
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }} onPointerDown={(e) => e.stopPropagation()}>
      <div role="dialog" aria-modal="true" className="relative w-full max-w-[300px] max-h-[70vh] overflow-auto rounded-2xl bg-white dark:bg-neutral-900 text-[#1B1A18] dark:text-[#F3EFE7] p-4 shadow-2xl text-xs font-alexandria space-y-2 text-right">
        <button type="button" aria-label="إغلاق" onClick={onClose} className="absolute top-2 left-2 w-7 h-7 grid place-items-center cursor-pointer text-base">×</button>
        {children}
      </div>
    </div>,
    document.body,
  );
};

/** مصدر الآية: رسالة منبثقة باسم السورة ورقم الآيات، ومنها يُفتح المصحف */
export const SourceMark: React.FC<{ surah: string; from: number; to: number; onOpen?: () => void }> = ({ surah, from, to, onOpen }) => {
  const [open, setOpen] = useState(false);
  const ar = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  return (
    <span className="inline-flex">
      <button type="button" onClick={() => setOpen(true)} title="المصدر" aria-label="المصدر" className="w-6 h-6 flex items-center justify-center text-[#8B6F47] dark:text-[#C5A572] cursor-pointer">
        <BookOpen className="w-3.5 h-3.5" />
      </button>
      {open && (
        <Popup onClose={() => setOpen(false)}>
          <p className="text-[11px] opacity-60">المصدر</p>
          <p className="text-sm font-bold leading-7">سورة {surah}، {to !== from ? `الآيات ${ar(from)}–${ar(to)}` : `الآية ${ar(from)}`}</p>
          {onOpen && <button type="button" onClick={() => { setOpen(false); onOpen(); }} className="w-full h-9 rounded-lg bg-[#1A1917] text-white dark:bg-[#F3EFE7] dark:text-[#161513] cursor-pointer">فتح في المصحف</button>}
        </Popup>
      )}
    </span>
  );
};

export const DuaRefsMark: React.FC<{refs?:DuaReference[];text?:string;onChange?:(refs:DuaReference[])=>void}> = ({refs=[],text='',onChange}) => {
 const [open,setOpen]=useState(false);
 const [label,setLabel]=useState('');
 const [query,setQuery]=useState('');
 const searchText=text.trim().slice(0,350);
 const sites=[{label:'الدرر السنية',domain:'dorar.net'},{label:'موقع ابن باز',domain:'binbaz.org.sa'},{label:'إسلام ويب',domain:'islamweb.net'},{label:'الإسلام سؤال وجواب',domain:'islamqa.info'}];
 const search=(q:string)=>refUrl({label:'بحث',query:q});
 return <div dir="rtl" className="relative inline-flex items-center gap-1" data-flow-scroll="true">
 <button type="button" aria-label="البحث عن مراجع الدعاء" title={refs.length?refs.length+' مراجع':'بحث وتحقق'} aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="-ml-2 -mb-1.5 w-4 h-4 flex items-end justify-start leading-none text-black dark:text-white font-bold text-[10px] cursor-pointer">!</button>
 {open&&<Popup onClose={()=>setOpen(false)}>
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
 </Popup>}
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
        تصحيح
      </button>
    );
  return null;
};
