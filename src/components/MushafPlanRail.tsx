/**
 * Aan_lama — the strip on the right of the Mushaf: «أدرج خطة».
 * A plan has a name and its tasks (e.g. «أقرأ سورة البقرة» = a run of pages). Under it two rings:
 *  1. done vs not done — the share of finished tasks and their count;
 *  2. time — the average time a page takes (from the pages already read), and the plan's time read
 *     against the time still left (unread pages × that average), all in one ring.
 * The rings are graded green. A task counts as done when ticked, or once every one of its pages was read.
 */
import React, { useMemo, useState } from 'react';
import { ChevronDown, Plus, Trash2, Check, X } from 'lucide-react';
import type { AppState, MushafPlan, MushafPlanTask } from '../types';
import { SURAHS_META } from '../utils/quranData';
import { surahEndPage } from '../utils/quranLog';

const AR = '٠١٢٣٤٥٦٧٨٩';
const toAr = (n: number | string) => String(n).replace(/\d/g, (d) => AR[Number(d)]);
const uid = () => Math.random().toString(36).slice(2, 9);

/** «٣ د ١٢ ث» / «٢ س ١٥ د» */
function dur(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return toAr(h) + ' س ' + toAr(m) + ' د';
  if (m) return toAr(m) + ' د' + (r ? ' ' + toAr(r) + ' ث' : '');
  return toAr(r) + ' ث';
}

/** A ring in graded green: `value` of 1 filled. */
function Ring({ value, id, children, size = 132 }: { value: number; id: string; children: React.ReactNode; size?: number }) {
  const r = 52, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#C9E8B9" />
            <stop offset=".55" stopColor="#5FAE6E" />
            <stop offset="1" stopColor="#1E6B3A" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={'url(#' + id + ')'} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: 'stroke-dashoffset .5s ease' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">{children}</div>
    </div>
  );
}

export const MushafPlanRail: React.FC<{
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onOpenPage: (page: number) => void;
  /** Lama: the 150px margin right of the Mushaf's frame */
  compact?: boolean;
  /** «التحديد بالنقر»: how much of the page, then of the surah, the finger has passed (0 … 1) */
  reading?: { page: number; pageNumber: number; surah: number; surahName: string } | null;
}> = ({ state, onUpdateState, onOpenPage, compact, reading }) => {
  const ringSize = compact ? 112 : 118;
  const plans = state.mushafPlans || [];
  const plan = plans.find((p) => p.id === state.activeMushafPlanId) || plans[0];
  const [menu, setMenu] = useState(false);
  const [newName, setNewName] = useState('');
  const [taskSurah, setTaskSurah] = useState(2);
  const [taskText, setTaskText] = useState('');

  const setPlans = (fn: (plans: MushafPlan[]) => MushafPlan[], active?: string) =>
    onUpdateState((prev) => ({ ...prev, mushafPlans: fn(prev.mushafPlans || []), ...(active ? { activeMushafPlanId: active } : {}) }));
  const patchPlan = (fn: (p: MushafPlan) => MushafPlan) => plan && setPlans((all) => all.map((p) => (p.id === plan.id ? fn(p) : p)));

  const addPlan = () => {
    const name = newName.trim();
    if (!name) return;
    const id = 'mp_' + uid();
    setPlans((all) => [...all, { id, name, tasks: [], createdAt: Date.now() }], id);
    setNewName('');
    setMenu(false);
  };
  const addTask = () => {
    const meta = SURAHS_META.find((m) => m.number === taskSurah);
    if (!meta || !plan) return;
    const task: MushafPlanTask = { id: 't_' + uid(), title: taskText.trim() || 'أقرأ سورة ' + meta.name, fromPage: meta.startPage, toPage: surahEndPage(meta.number) };
    patchPlan((p) => ({ ...p, tasks: [...p.tasks, task] }));
    setTaskText('');
  };

  const logs: AppState['logs'] = state.logs || {};
  const stats = useMemo(() => {
    const readPages = (Object.values(logs) as Array<{ dur: number } | undefined>).filter((l): l is { dur: number } => !!l && l.dur > 0);
    const avg = readPages.length ? readPages.reduce((s, l) => s + l.dur, 0) / readPages.length : 0;
    const tasks = plan?.tasks || [];
    const pageSet = new Set<number>();
    for (const t of tasks) for (let p = t.fromPage; p <= t.toPage; p++) pageSet.add(p);
    let doneSec = 0, unread = 0;
    for (const p of pageSet) { const l = logs[p]; if (l && l.dur > 0) doneSec += l.dur; else unread++; }
    const isDone = (t: MushafPlanTask) => {
      if (t.done) return true;
      for (let p = t.fromPage; p <= t.toPage; p++) if (!(logs[p]?.dur > 0)) return false;
      return true;
    };
    const done = tasks.filter(isDone).length;
    return { avg, doneSec, leftSec: unread * avg, done, total: tasks.length, isDone, unread, pages: pageSet.size };
  }, [logs, plan]);

  return (
    <aside dir="rtl" aria-label="خطط القراءة" className={(compact ? 'w-[150px] text-[11px] bg-white dark:bg-[#151515] ' : 'w-[230px] border-s border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FAF9F6] dark:bg-[#171614] ') + 'shrink-0 h-full min-h-0 flex flex-col gap-2 p-2 text-[#1A1917] dark:text-[#F3EFE7] font-tajawal' + (compact ? '' : ' text-[12px]')}>
      {reading && (
        <div className="flex flex-col items-center gap-1 pb-1" aria-label="اكتمال القراءة">
          <Ring value={reading.page} id="rail-ring-page" size={78}>
            <span className="text-[13px] font-bold tabular-nums">{toAr(Math.round(reading.page * 100))}٪</span>
            <span className="text-[9px] opacity-70">الصفحة {toAr(reading.pageNumber)}</span>
          </Ring>
          <Ring value={reading.surah} id="rail-ring-surah" size={78}>
            <span className="text-[13px] font-bold tabular-nums">{toAr(Math.round(reading.surah * 100))}٪</span>
            <span className="text-[9px] opacity-70 truncate max-w-[60px]">{reading.surahName}</span>
          </Ring>
        </div>
      )}
      {/* the plan menu */}
      <div className="relative">
        <button type="button" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}
          className="w-full flex items-center justify-between gap-2 rounded-lg border border-[#E5E1D8] dark:border-[#34302A] px-2.5 py-1.5 bg-white dark:bg-[#1E1C19]">
          <span className="truncate font-bold">{plan ? plan.name : 'أدرج خطة'}</span>
          <ChevronDown size={14} className={menu ? 'rotate-180' : ''} />
        </button>
        {menu && (
          <div role="menu" className="absolute z-30 top-full mt-1 inset-x-0 rounded-lg border border-[#E5E1D8] dark:border-[#34302A] bg-white dark:bg-[#1E1C19] shadow-xl p-2 space-y-2">
            {plans.map((p) => (
              <div key={p.id} className="flex items-center gap-1">
                <button type="button" role="menuitem" className={'flex-1 text-right rounded px-2 py-1 hover:bg-[#EFECE5] dark:hover:bg-[#2A2620] ' + (p.id === plan?.id ? 'font-bold' : '')}
                  onClick={() => { onUpdateState((prev) => ({ ...prev, activeMushafPlanId: p.id })); setMenu(false); }}>{p.name}</button>
                <button type="button" aria-label={'حذف خطة ' + p.name} className="p-1 text-[#8A857C] hover:text-[#B93829]"
                  onClick={() => setPlans((all) => all.filter((x) => x.id !== p.id))}><Trash2 size={12} /></button>
              </div>
            ))}
            <div className="text-[11px] font-bold text-[#5F5B54] dark:text-[#B8B0A2]">أدرج خطة</div>
            <div className="flex gap-1">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addPlan(); }}
                placeholder="اكتبي اسم خطتك" className="flex-1 min-w-0 rounded border border-[#E5E1D8] dark:border-[#34302A] bg-transparent px-2 py-1" />
              <button type="button" onClick={addPlan} aria-label="إضافة الخطة" className="rounded bg-[#1E6B3A] text-white px-2"><Plus size={14} /></button>
            </div>
          </div>
        )}
      </div>

      {plan ? (
        <>
          {/* the plan's tasks */}
          <div className="min-h-0 flex-1 overflow-auto space-y-1">
            {plan.tasks.length === 0 && <p className="text-[11px] text-[#8A857C]">أضيفي مهام الخطة، مثل: أقرأ سورة البقرة.</p>}
            {plan.tasks.map((t) => {
              const done = stats.isDone(t);
              return (
                <div key={t.id} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-[#EFECE5] dark:hover:bg-[#24211D]">
                  <button type="button" role="checkbox" aria-checked={done} aria-label={t.title}
                    onClick={() => patchPlan((p) => ({ ...p, tasks: p.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) }))}
                    className={'w-4 h-4 shrink-0 rounded border flex items-center justify-center ' + (done ? 'bg-[#2F8A4C] border-[#2F8A4C] text-white' : 'border-[#BDBDBD]')}>
                    {done && <Check size={11} />}
                  </button>
                  <button type="button" className={'flex-1 text-right truncate ' + (done ? 'text-[#2F8A4C]' : '')} title={'ص ' + toAr(t.fromPage) + '–' + toAr(t.toPage)} onClick={() => onOpenPage(t.fromPage)}>{t.title}</button>
                  <button type="button" aria-label={'حذف ' + t.title} className="p-0.5 text-[#B5B0A7] hover:text-[#B93829]"
                    onClick={() => patchPlan((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== t.id) }))}><X size={11} /></button>
                </div>
              );
            })}
          </div>
          <div className="flex gap-1">
            <select value={taskSurah} onChange={(e) => setTaskSurah(Number(e.target.value))} aria-label="السورة" className="flex-1 min-w-0 rounded border border-[#E5E1D8] dark:border-[#34302A] bg-transparent px-1 py-1">
              {SURAHS_META.map((m) => <option key={m.number} value={m.number}>{toAr(m.number)}. {m.name}</option>)}
            </select>
            <button type="button" onClick={addTask} aria-label="إضافة المهمة" className="rounded bg-[#1E6B3A] text-white px-2"><Plus size={14} /></button>
          </div>
          <input value={taskText} onChange={(e) => setTaskText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTask(); }}
            placeholder="نص المهمة (اختياري)" className="rounded border border-[#E5E1D8] dark:border-[#34302A] bg-transparent px-2 py-1" />

          {/* ring 1: done vs not done */}
          <Ring id="mp-ring-done" value={stats.total ? stats.done / stats.total : 0} size={ringSize}>
            <span className="text-[20px] font-bold text-[#1E6B3A] dark:text-[#8FC79D]">{toAr(stats.total ? Math.round((stats.done / stats.total) * 100) : 0)}٪</span>
            <span className="text-[11px]">منجز {toAr(stats.done)} من {toAr(stats.total)}</span>
            <span className="text-[10px] text-[#8A857C]">باقي {toAr(stats.total - stats.done)}</span>
          </Ring>

          {/* ring 2: time */}
          <Ring id="mp-ring-time" value={stats.doneSec + stats.leftSec > 0 ? stats.doneSec / (stats.doneSec + stats.leftSec) : 0} size={ringSize}>
            <span className="text-[10px] text-[#8A857C]">متوسط الصفحة</span>
            <span className="text-[15px] font-bold text-[#1E6B3A] dark:text-[#8FC79D]">{stats.avg ? dur(stats.avg) : '—'}</span>
            <span className="text-[10px]">منجز {dur(stats.doneSec)}</span>
            <span className="text-[10px] text-[#8A857C]">باقي {stats.avg ? dur(stats.leftSec) : '—'}</span>
          </Ring>
        </>
      ) : (
        <p className="text-[11px] text-[#8A857C] leading-5">افتحي القائمة واكتبي اسم خطتك، ثم أضيفي مهامها — مثل: أقرأ سورة البقرة.</p>
      )}
    </aside>
  );
};
