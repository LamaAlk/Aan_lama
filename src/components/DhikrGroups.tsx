import React, { useLayoutEffect, useRef, useState } from 'react';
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
        <b className="text-[13px]">الأذكار</b>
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
              <span className={`text-[14px] ${holdsActive ? 'font-bold' : 'font-medium'}`}>{g.name}</span>
              <span className="mr-auto min-w-6 h-6 px-1.5 rounded-md bg-black/5 dark:bg-white/10 text-[12px] tabular-nums flex items-center justify-center">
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
                      <span className="block text-[11px] leading-4 font-normal opacity-65">{d.note ? `${d.title} · ${d.note}` : d.title}</span>
                      <span className="line-clamp-2 text-[14px] leading-6">{d.text}</span>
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
