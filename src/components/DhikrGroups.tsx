import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { DHIKR_GROUPS, sameDhikr, type GroupedDhikr } from '../data/dhikrGroups';

const OPEN_KEY = 'aan_dhikr_groups_open_v1';
const loadOpen = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

/** قائمة الأذكار تحت دائرة المسبحة: مجموعات تُفتح وتُطوى، ورمز بالأعلى لفتح الكل أو طي الكل */
export const DhikrGroups: React.FC<{ activeText: string; onSelect: (d: GroupedDhikr) => void }> = ({ activeText, onSelect }) => {
  const [open, setOpen] = useState<string[]>(loadOpen);
  const change = (next: string[]) => {
    setOpen(next);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* private window */ }
  };
  const allOpen = DHIKR_GROUPS.every((g) => open.includes(g.name));
  const allLabel = allOpen ? 'طي الكل' : 'فتح الكل';

  return (
    <div dir="rtl" className="w-full text-right">
      <div className="flex items-center justify-between px-2">
        <b className="text-[0.8125rem]">الأذكار</b>
        <button type="button" aria-label={allLabel} title={allLabel}
          onClick={() => change(allOpen ? [] : DHIKR_GROUPS.map((g) => g.name))}
          className="w-9 h-9 rounded-md flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10">
          {allOpen ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
        </button>
      </div>
      {DHIKR_GROUPS.map((g) => {
        const isOpen = open.includes(g.name);
        const holdsActive = g.items.some((d) => sameDhikr(d.text, activeText));
        return (
          <section key={g.name}>
            <button type="button" aria-expanded={isOpen}
              onClick={() => change(isOpen ? open.filter((n) => n !== g.name) : [...open, g.name])}
              className="w-full h-9 px-2 rounded-md flex items-center gap-2 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10">
              <ChevronDown className={`w-4 h-4 shrink-0 opacity-60 transition-transform duration-200 ${isOpen ? '' : 'rotate-90'}`} />
              <span className={`text-[0.875rem] ${holdsActive ? 'font-bold' : 'font-medium'}`}>{g.name}</span>
              <span className="mr-auto min-w-6 h-6 px-1.5 rounded-md bg-black/5 dark:bg-white/10 text-[0.75rem] tabular-nums flex items-center justify-center">
                {g.items.length.toLocaleString('ar-SA')}
              </span>
            </button>
            <div className="grid transition-[grid-template-rows] duration-200 ease-out" style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}>
              <div className="overflow-hidden min-h-0" inert={!isOpen}>
                {g.items.map((d) => {
                  const active = sameDhikr(d.text, activeText);
                  return (
                    <button key={d.title} type="button" aria-pressed={active} title={d.text} onClick={() => onSelect(d)}
                      className={`w-full min-h-10 pr-8 pl-2 py-1.5 rounded-md text-right cursor-pointer ${active ? 'bg-black/10 dark:bg-white/15 font-bold' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}>
                      <span className="block text-[0.6875rem] leading-4 font-normal opacity-65">{d.note ? `${d.title} · ${d.note}` : d.title}</span>
                      <span className="line-clamp-2 text-[0.875rem] leading-6">{d.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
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
            const v = e.target.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '').slice(0, 5);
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
