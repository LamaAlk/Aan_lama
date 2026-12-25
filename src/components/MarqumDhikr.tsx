/* صفحة الذكر: عدد التكرار فقط، ومصادرها ذكر فلو والمسبحة العادية والمسبحة الصوتية. */
import React from 'react';
import type { AppState } from '../types';
import { todayKey } from '../utils/flowProgress';
import { localDateString } from '../utils/quranLog';

const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

/* عدد المسبحة الصوتية لليوم، كما تحفظه صفحة المصحف */
function voiceToday(): number {
  try {
    const d = JSON.parse(localStorage.getItem('mushaf_dhikr_daily_v1') || 'null');
    return d && (d.date === todayKey() || d.date === new Date().toDateString()) ? Number(d.tasbihTotal) || 0 : 0;
  } catch {
    return 0;
  }
}

type Row = { name: string; count: number };
const total = (rows: Row[]) => rows.reduce((a, r) => a + r.count, 0);

function sabhah(state: AppState): Row[] {
  const today = [todayKey(), localDateString(new Date()), new Date().toISOString().split('T')[0]];
  const map = new Map<string, number>();
  (state.sessions || []).forEach((s) => {
    if ((s.type === 'dhikr' || s.type === 'misbaha') && s.count && today.includes(s.date)) map.set(s.title, (map.get(s.title) || 0) + s.count);
  });
  return Array.from(map, ([name, count]) => ({ name, count }));
}

const voice = (): Row[] => {
  const n = voiceToday();
  return n ? [{ name: 'تكرار بالصوت', count: n }] : [];
};

/* البطاقة المقروءة اليوم تُحسب بعدد تكرارها */
function flow(state: AppState): Row[] {
  const today = todayKey();
  return (state.ayahFlow?.nodes || [])
    .map((n) => ({ name: n.title || 'ملف', count: n.items.reduce((a, it) => a + (it.doneOn === today ? it.repetitions || 1 : 0), 0) }))
    .filter((r) => r.count > 0);
}

const Source: React.FC<{ title: string; rows: Row[] }> = ({ title, rows }) => (
  <section className="flex-1 min-w-[180px] min-h-0 flex flex-col rounded-md bg-[#f7f7f7] p-3">
    <div className="flex justify-between items-baseline mb-2"><b>{title}</b><b className="text-2xl tabular-nums">{ar(total(rows))}</b></div>
    <div className="min-h-0 overflow-y-auto">
      {rows.length === 0 && <p className="text-[13px] text-[#888]">لا يوجد تكرار اليوم.</p>}
      {rows.map((r) => (
        <div key={r.name} className="flex justify-between gap-3 py-1 text-[14px]"><span className="truncate">{r.name}</span><b className="tabular-nums">{ar(r.count)}</b></div>
      ))}
    </div>
  </section>
);

export const MarqumDhikr: React.FC<{ state: AppState }> = ({ state }) => {
  const a = flow(state), b = sabhah(state), c = voice();
  return (
    <div dir="rtl" className="h-full flex flex-col gap-3 bg-white text-[#222] rounded-[3px] p-4 overflow-hidden" data-zoom-skip="">
      <div className="text-center">
        <div className="text-[13px] text-[#666]">تكرار اليوم</div>
        <b className="text-5xl tabular-nums">{ar(total(a) + total(b) + total(c))}</b>
      </div>
      <div className="flex-1 min-h-0 flex flex-wrap gap-3">
        <Source title="ذكر فلو" rows={a} />
        <Source title="المسبحة العادية" rows={b} />
        <Source title="المسبحة الصوتية" rows={c} />
      </div>
    </div>
  );
};
