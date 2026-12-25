import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronsDownUp, ChevronsUpDown, CircleAlert, Plus, Trash2 } from 'lucide-react';
import type { CustomDhikrGroup, MisbahaItem } from '../types';
import { treeStage } from '../utils/dhikrTree';
import { sameDhikr, treeOf, withCustomGroups, type GroupedDhikr } from '../data/dhikrGroups';
import { MisbahaGuide } from './MisbahaGuide';

const OPEN_KEY = 'aan_dhikr_groups_open_v1';
const loadOpen = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const tool = 'shrink-0 w-9 h-9 rounded-md flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10';
const field = 'h-10 min-w-0 rounded-md bg-white dark:bg-[#24211D] px-2.5 text-base outline-none focus-visible:bg-[#eef7e6] dark:focus-visible:bg-[#183323]';
const digits = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '').slice(0, 5);

/** قائمة الأذكار: مجموعات تُفتح وتُطوى، وزائد لإضافة مجموعة أو ذكر داخلها، وعلامة تعجب للشرح */
export const DhikrGroups: React.FC<{
  activeText: string;
  onSelect: (d: GroupedDhikr) => void;
  custom?: CustomDhikrGroup[];
  onCustom: (next: CustomDhikrGroup[]) => void;
  /** المحفوظات لإكمالها */
  saved: MisbahaItem[];
  onResume: (id: number) => void;
  onUnsave: (id: number) => void;
}> = ({ activeText, onSelect, custom = [], onCustom, saved, onResume, onUnsave }) => {
  const [tab, setTab] = useState<'list' | 'saved'>('list');
  const [open, setOpen] = useState<string[]>(loadOpen);
  const change = (next: string[]) => {
    setOpen(next);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* private window */ }
  };
  // القائمة كلها مطوية في البداية حتى يبقى المشهد ظاهرًا
  const [shown, setShown] = useState(false);
  const groups = withCustomGroups(custom);
  const allOpen = groups.every((g) => open.includes(g.name));
  const allLabel = allOpen ? 'طي الكل' : 'فتح الكل';
  const [guide, setGuide] = useState(false);
  /** ما يُضاف الآن: '' مجموعة جديدة، أو اسم المجموعة التي يُضاف إليها ذكر */
  const [adding, setAdding] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [times, setTimes] = useState('100');
  const startAdding = (where: string) => {
    setAdding(adding === where ? null : where);
    setText('');
    setTimes('100');
    if (where && !open.includes(where)) change([...open, where]);
  };
  const addGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const name = text.trim();
    if (!name) return;
    if (!groups.some((g) => g.name === name)) onCustom([...custom, { name, items: [] }]);
    change(open.includes(name) ? open : [...open, name]);
    // بعد المجموعة تُفتح خانة أول ذكر فيها
    setAdding(name);
    setText('');
  };
  const addDhikr = (e: React.FormEvent, name: string) => {
    e.preventDefault();
    const item = { text: text.trim(), target: Number(times) || 100 };
    if (!item.text) return;
    if (!groups.some((g) => g.name === name && g.items.some((d) => sameDhikr(d.text, item.text)))) {
      onCustom(custom.some((c) => c.name === name) ? custom.map((c) => (c.name === name ? { ...c, items: [...c.items, item] } : c)) : [...custom, { name, items: [item] }]);
    }
    setAdding(null);
  };
  const removeDhikr = (name: string, at: number) => onCustom(custom.map((c) => (c.name === name ? { ...c, items: c.items.filter((_, i) => i !== at) } : c)));

  return (
    <div dir="rtl" className="relative w-full px-[20px] md:px-[30px] text-right">
      {guide && <MisbahaGuide onClose={() => setGuide(false)} />}
      <div className="h-12 rounded-md bg-white/75 dark:bg-black/45 flex items-center">
        <button type="button" aria-expanded={shown} onClick={() => setShown(!shown)} className="flex-1 h-full px-4 rounded-md flex items-center gap-2 text-base font-bold cursor-pointer">
          <ChevronDown className={`w-5 h-5 opacity-60 transition-transform duration-200 ${shown ? '' : 'rotate-180'}`} />الأذكار
        </button>
        <button type="button" aria-label="شرح المسبحة" title="شرح المسبحة" onClick={() => setGuide(true)} className="shrink-0 w-12 h-12 rounded-md flex items-center justify-center cursor-pointer"><CircleAlert className="w-5 h-5" /></button>
      </div>
      {shown && <div className="absolute z-30 bottom-full inset-x-[20px] md:inset-x-[30px] mb-1.5 max-h-[min(62dvh,560px)] flex flex-col rounded-md bg-[#fbfbf8] dark:bg-[#1f211d] p-1.5">
      <div role="tablist" aria-label="الأذكار والمحفوظات" className="shrink-0 grid grid-cols-2 gap-1.5 pb-1.5">
        {([['list', 'القائمة'], ['saved', 'المحفوظات']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`h-10 rounded-md text-sm font-bold cursor-pointer ${tab === id ? 'bg-[#2F6F6A] text-white' : 'bg-black/5 dark:bg-white/10'}`}>
            {label}{id === 'saved' && saved.length > 0 ? ` (${saved.length.toLocaleString('ar-SA')})` : ''}
          </button>
        ))}
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
      {tab === 'saved' ? (saved.length === 0
        ? <p className="px-3 py-5 text-sm leading-6 text-center">لا توجد محفوظات. زر الحفظ في الشريط العلوي يضيف الذكر الحالي هنا لإكماله لاحقًا.</p>
        : saved.map((m) => (
          <div key={m.id} className="flex items-center">
            <button type="button" aria-pressed={sameDhikr(m.title, activeText)} onClick={() => { onResume(m.id); setShown(false); }}
              className={`flex-1 min-w-0 min-h-12 px-3 py-1.5 rounded-md text-right cursor-pointer ${sameDhikr(m.title, activeText) ? 'bg-black/10 dark:bg-white/15 font-bold' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}>
              <span className="line-clamp-2 text-[0.875rem] leading-6">{m.title}</span>
              <span className="block text-xs leading-5 font-normal tabular-nums opacity-70">{m.count.toLocaleString('ar-SA')} من {m.goal.toLocaleString('ar-SA')} · {treeStage(treeOf(m)).name}</span>
            </button>
            <button type="button" aria-label={`إزالة «${m.title}» من المحفوظات`} title="إزالة من المحفوظات" onClick={() => onUnsave(m.id)} className={tool}><Trash2 className="w-4 h-4 opacity-60" /></button>
          </div>
        ))) : <>
      <div className="flex items-center">
        <span className="px-2 text-sm">المجموعات</span>
        <button type="button" aria-label="إضافة مجموعة" title="إضافة مجموعة" aria-expanded={adding === ''} onClick={() => startAdding('')} className={`${tool} mr-auto`}><Plus className="w-[18px] h-[18px]" /></button>
        <button type="button" aria-label={allLabel} title={allLabel} onClick={() => change(allOpen ? [] : groups.map((g) => g.name))} className={tool}>
          {allOpen ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
        </button>
      </div>
      {adding === '' && (
        <form onSubmit={addGroup} className="flex gap-1.5 px-2 pb-2">
          <input autoFocus aria-label="اسم المجموعة" placeholder="اسم المجموعة" value={text} maxLength={40} onChange={(e) => setText(e.target.value)} className={`${field} flex-1`} />
          <button type="submit" aria-label="حفظ المجموعة" title="حفظ المجموعة" disabled={!text.trim()} className="shrink-0 w-10 h-10 rounded-md bg-[#2F6F6A] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"><Check className="w-5 h-5" /></button>
        </form>
      )}
      {groups.map((g) => {
        const isOpen = open.includes(g.name);
        const holdsActive = g.items.some((d) => sameDhikr(d.text, activeText));
        return (
          <section key={g.name}>
            <div className="flex items-center">
              <button type="button" aria-expanded={isOpen}
                onClick={() => change(isOpen ? open.filter((n) => n !== g.name) : [...open, g.name])}
                className="flex-1 min-w-0 h-9 px-2 rounded-md flex items-center gap-2 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10">
                <ChevronDown className={`w-4 h-4 shrink-0 opacity-60 transition-transform duration-200 ${isOpen ? '' : 'rotate-90'}`} />
                <span className={`text-[0.875rem] truncate ${holdsActive ? 'font-bold' : 'font-medium'}`}>{g.name}</span>
                <span className="mr-auto min-w-6 h-6 px-1.5 rounded-md bg-black/5 dark:bg-white/10 text-[0.75rem] tabular-nums flex items-center justify-center">
                  {g.items.length.toLocaleString('ar-SA')}
                </span>
              </button>
              <button type="button" aria-label={`إضافة ذكر إلى ${g.name}`} title="إضافة ذكر" aria-expanded={adding === g.name} onClick={() => startAdding(g.name)} className={tool}><Plus className="w-4 h-4" /></button>
            </div>
            <div className="grid transition-[grid-template-rows] duration-200 ease-out" style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}>
              <div className="overflow-hidden min-h-0" inert={!isOpen}>
                {g.items.map((d, i) => {
                  const active = sameDhikr(d.text, activeText);
                  return (
                    <div key={d.title} className="flex items-center">
                      <button type="button" aria-pressed={active} title={d.text} onClick={() => { onSelect(d); setShown(false); }}
                        className={`flex-1 min-w-0 min-h-10 pr-8 pl-2 py-1.5 rounded-md text-right cursor-pointer ${active ? 'bg-black/10 dark:bg-white/15 font-bold' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}>
                        <span className="block text-[0.6875rem] leading-4 font-normal opacity-65">{d.note ? `${d.title} · ${d.note}` : d.title}</span>
                        <span className="line-clamp-2 text-[0.875rem] leading-6">{d.text}</span>
                      </button>
                      {i >= g.builtIn && <button type="button" aria-label={`حذف «${d.text}» من القائمة`} title="حذف من القائمة" onClick={() => removeDhikr(g.name, i - g.builtIn)} className={tool}><Trash2 className="w-4 h-4 opacity-60" /></button>}
                    </div>
                  );
                })}
                {adding === g.name && (
                  <form onSubmit={(e) => addDhikr(e, g.name)} className="flex gap-1.5 px-2 py-1.5">
                    <input autoFocus aria-label="نص الذكر" placeholder="نص الذكر" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} className={`${field} flex-1`} />
                    <input aria-label="العدد" inputMode="numeric" value={times} onFocus={(e) => e.target.select()} onChange={(e) => setTimes(digits(e.target.value))} className={`${field} w-14 text-center tabular-nums`} />
                    <button type="submit" aria-label="حفظ الذكر" title="حفظ الذكر" disabled={!text.trim()} className="shrink-0 w-10 h-10 rounded-md bg-[#2F6F6A] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"><Check className="w-5 h-5" /></button>
                  </form>
                )}
                {g.own && g.items.length === 0 && (
                  <button type="button" onClick={() => { onCustom(custom.filter((c) => c.name !== g.name)); setAdding(null); }} className="h-9 pr-8 flex items-center gap-1.5 text-[0.8125rem] opacity-70 cursor-pointer"><Trash2 className="w-4 h-4" />حذف المجموعة الفارغة</button>
                )}
              </div>
            </div>
          </section>
        );
      })}
      </>}
      </div>
      </div>}
    </div>
  );
};

/** الذكر المختار يصعد إلى أعلى الدائرة */
export const RisingDhikr: React.FC<{ text: string; children: React.ReactNode }> = ({ text, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(text);
  useLayoutEffect(() => {
    if (shown.current === text) return;
    shown.current = text;
    ref.current?.scrollIntoView({ block: 'nearest' });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate([{ transform: 'translateY(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [text]);
  return <div ref={ref}>{children}</div>;
};

/** فوق المسبحة: الذكر بخط واضح، وبجانبه خانة عدد التكرار القابلة للتعديل */
export const DhikrHeading: React.FC<{ text: string; target: number; onTarget: (n: number) => void; children?: React.ReactNode }> = ({ text, target, onTarget, children }) => {
  const [draft, setDraft] = useState(String(target));
  useEffect(() => setDraft(String(target)), [target, text]);
  const long = text.length > 90;
  return (
    <div dir="rtl" className="w-full flex items-center justify-center gap-3">
      <div className="min-w-0">
        <RisingDhikr text={text}>
          <p className={`font-bold text-[#1A1917] dark:text-[#F3EFE7] ${long ? 'text-base leading-7 max-h-[7rem] overflow-y-auto text-right' : text.length > 34 ? 'text-xl leading-8' : 'text-3xl leading-[1.5]'}`}>{children ?? text}</p>
        </RisingDhikr>
      </div>
      <label className="shrink-0 flex flex-col items-center gap-0.5">
        <span className="text-xs text-[#6E675C] dark:text-[#A59D90]">العدد</span>
        <input type="text" inputMode="numeric" aria-label="عدد التكرار" value={draft}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            // تُقبل الأرقام العربية أيضًا
            const v = digits(e.target.value);
            setDraft(v);
            if (Number(v) > 0) onTarget(Number(v));
          }}
          onBlur={() => setDraft(String(target))}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          className="w-[68px] h-10 rounded-md bg-white dark:bg-[#24211D] text-center text-lg font-bold tabular-nums text-[#1A1917] dark:text-[#F3EFE7] outline-none focus-visible:bg-[#dff5e7] dark:focus-visible:bg-[#183323]" />
      </label>
    </div>
  );
};
