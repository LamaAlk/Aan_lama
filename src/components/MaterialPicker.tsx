import React, { useEffect, useState } from 'react';
import { MATERIAL_CATEGORY_LABEL, MATERIAL_LIBRARY, materialThumb, addLibraryMaterial, type MaterialCategory } from '../utils/materialLibrary';

/** Thumbnails are drawn one by one after the panel opens, so it never freezes. */
const thumbs = new Map<string, string>();

/** «مكتبة الخامات» in the studio: pick the material a part wears (or none: colour only). */
export const MaterialPicker: React.FC<{
  value?: string;
  /** the part's default material, marked as such */
  def?: string;
  /** which categories suit this part first (the rest stay reachable) */
  prefer?: MaterialCategory[];
  onPick: (id: string | undefined) => void;
}> = ({ value, def, prefer = [], onPick }) => {
  const [, bump] = useState(0);
  const [name,setName]=useState('');
  const [category,setCategory]=useState<MaterialCategory>(prefer[0]||'wood');
  const [error,setError]=useState('');
  const [filter,setFilter]=useState('all');const [query,setQuery]=useState('');
  useEffect(() => {
    let alive = true;
    const todo = MATERIAL_LIBRARY.filter((m) => !thumbs.has(m.id));
    let i = 0;
    const step = () => {
      if (!alive || i >= todo.length) return;
      const m = todo[i++];
      thumbs.set(m.id, materialThumb(m));
      bump((n) => n + 1);
      window.setTimeout(step, 0);
    };
    window.setTimeout(step, 0);
    return () => {
      alive = false;
    };
  }, []);

  const cats = Object.keys(MATERIAL_CATEGORY_LABEL) as MaterialCategory[];
  const order = [...prefer, ...cats.filter((c) => !prefer.includes(c))];
  const current = value ?? def;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <strong>إضافة خامة إلى مكتبتي</strong>
        <input value={name} onChange={e=>setName(e.target.value)} placeholder="اسم الخامة"/>
        <select value={category} onChange={e=>setCategory(e.target.value as MaterialCategory)}>{Object.entries(MATERIAL_CATEGORY_LABEL).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <input type="file" accept="image/*" multiple onChange={async e=>{const files=Array.from((e.target.files||[]) as ArrayLike<File>);e.target.value='';setError('');const failed:string[]=[];for(const f of files){try{const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(f);});const m=addLibraryMaterial(files.length===1&&name.trim()?name.trim():f.name,category,data);thumbs.set(m.id,materialThumb(m));bump(n=>n+1);}catch{failed.push(f.name);}}if(failed.length)setError('تعذر حفظ: '+failed.join('، ')+' — تحقق من مساحة التخزين');}}/>
        {error&&<span role="alert">{error}</span>}
      </div>
      <button
        type="button"
        onClick={() => onPick('none')}
        className={`self-start text-[11px] px-2 py-1 rounded border cursor-pointer ${value === 'none' ? 'bg-[#1f2937] text-white border-[#1f2937]' : 'bg-[#f3f4f6] border-[#d1d5db]'}`}
      >
        بدون خامة (اللون فقط)
      </button>
      <div className="flex gap-2"><input className="min-w-0 flex-1 border rounded p-1" placeholder="بحث في الخامات" value={query} onChange={e=>setQuery(e.target.value)}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">كل التصنيفات</option>{cats.map(c=><option key={c} value={c}>{MATERIAL_CATEGORY_LABEL[c]}</option>)}</select></div>
      {!MATERIAL_LIBRARY.length&&<p className="text-xs text-gray-600">المكتبة فارغة على هذا الجهاز. أضف صور الخامات الأصلية من زر الرفع أعلاه.</p>}
      {order.filter(c=>(filter==='all'||filter===c)&&MATERIAL_LIBRARY.some(m=>m.category===c&&m.label.toLowerCase().includes(query.toLowerCase()))).map((c) => (
        <div key={c}>
          <div className="text-[11px] font-bold text-[#6b7280] mb-1">{MATERIAL_CATEGORY_LABEL[c]}</div>
          <div className="grid grid-cols-4 gap-1.5">
            {MATERIAL_LIBRARY.filter((m) => m.category === c && m.label.toLowerCase().includes(query.toLowerCase())).map((m) => {
              const on = current === m.id && value !== 'none';
              const t = thumbs.get(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  onClick={() => onPick(m.id === def ? undefined : m.id)}
                  className="flex flex-col items-center gap-0.5 cursor-pointer"
                >
                  <span
                    className={`block w-full aspect-square rounded-md border-2 bg-[#e5e7eb] bg-cover ${on ? 'border-[#00b85c] shadow-[0_0_0_2px_rgba(0,184,92,0.3)]' : 'border-[#e5e7eb]'}`}
                    style={t ? { backgroundImage: `url(${t})` } : { backgroundColor: m.hex }}
                  />
                  <span className="text-[9.5px] leading-tight text-[#374151] text-center">
                    {m.label}
                    {m.id === def && <span className="text-[#00b85c]"> ●</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
