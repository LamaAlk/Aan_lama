/* مرقوم — عارض التقويم: شهر كامل، كل يوم بلون صفحاته المقروءة وعلامة إن كان له خطة. للعرض فقط. */
import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AppState } from '../types';
import { getPagesReadInSession } from '../utils/khatmahAnalytics';
import { localDateString } from '../utils/quranLog';

const WEEK = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export const MarqumCalendar: React.FC<{ state: AppState; goal: number; big?: boolean }> = ({ state, goal, big }) => {
  const now = new Date();
  const today = localDateString(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [picked, setPicked] = useState(today);

  const pages = useMemo(() => {
    const map = new Map<string, Set<number>>();
    const put = (day: string, p: number) => { if (!map.has(day)) map.set(day, new Set()); map.get(day)!.add(p); };
    (state.sessions || []).forEach((s) => getPagesReadInSession(s).forEach((p) => put(s.date, p)));
    Object.entries(state.logs || {}).forEach(([p, l]: [string, any]) => { if (l?.timestamp) put(localDateString(new Date(l.timestamp)), Number(p)); });
    return map;
  }, [state.sessions, state.logs]);

  const y = month.getFullYear(), m = month.getMonth();
  const blanks = month.getDay(), count = new Date(y, m + 1, 0).getDate();
  const rows = Math.ceil((blanks + count) / 7);
  const move = (by: number) => setMonth(new Date(y, m + by, 1));
  const pickedDate = new Date(`${picked}T12:00:00`);
  const pickedPages = pages.get(picked)?.size || 0;
  const pickedTasks = state.dayPlans?.[picked] || [];

  return (
    <div dir="rtl" className="w-full h-full flex flex-col px-[30px] py-[14px] text-[#222]">
      <div className="flex items-center justify-between shrink-0 mb-1">
        <button type="button" aria-label="الشهر السابق" className="p-2 bg-[#f2f2f2] rounded-full" onClick={() => move(-1)}><ChevronRight size={big ? 84 : 26} /></button>
        <button type="button" className="font-bold" style={{ fontSize: big ? 56 : 34, lineHeight: 1.3 }} title="العودة إلى اليوم"
          onClick={() => { setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setPicked(today); }}>{MONTHS[m]} {y}</button>
        <button type="button" aria-label="الشهر التالي" className="p-2 bg-[#f2f2f2] rounded-full" onClick={() => move(1)}><ChevronLeft size={big ? 84 : 26} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 shrink-0 mb-1.5 text-center text-[#666]" style={{ fontSize: big ? 38 : 26, lineHeight: 1.25 }}>
        {WEEK.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5 flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const key = localDateString(new Date(y, m, i + 1, 12));
          const n = pages.get(key)?.size || 0;
          const tasks = state.dayPlans?.[key]?.length || 0;
          const strength = n ? 0.25 + 0.75 * Math.min(1, n / goal) : 0;
          return (
            <button key={key} type="button" onClick={() => setPicked(key)} aria-label={`${i + 1} ${MONTHS[m]}، ${n} صفحة، ${tasks} مهمة`}
              className="relative grid place-items-center leading-none"
              style={{ fontSize: big ? 46 : 34, background: n ? `rgba(70,189,95,${strength})` : key === picked ? '#dedede' : '#f2f2f2', color: strength > 0.6 ? '#fff' : '#333', fontWeight: key === picked ? 700 : 400 }}>
              {key === today ? <span className="grid place-items-center w-[1.65em] h-[1.65em] rounded-full bg-[#1a1a1a] text-white font-bold">{i + 1}</span> : i + 1}
              {tasks > 0 && <i className="absolute bottom-1.5 w-2 h-2 rounded-full bg-[#1a1a1a]" />}
            </button>
          );
        })}
      </div>
      <div className="shrink-0 mt-2 truncate" style={{ fontSize: big ? 42 : 28, lineHeight: 1.3 }}>
        <b>{WEEK[pickedDate.getDay()]} {pickedDate.getDate()} {MONTHS[pickedDate.getMonth()]}</b>
        <span className="text-[#666]"> · {pickedPages} صفحة · {pickedTasks.length ? pickedTasks.map((t) => t.title).join('، ') : 'لا توجد خطة'}</span>
      </div>
    </div>
  );
};
