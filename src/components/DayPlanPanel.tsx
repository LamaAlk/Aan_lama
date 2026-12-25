/**
 * مرقوم — «خطة اليوم»: a side panel with today's timeline (six hours in view, a line that walks with the clock).
 *  - Tasks are blocks from–to: drag one to move it (on another task: they swap places), drag its lower edge to
 *    change its end, tap it to edit.
 *  - Add a quick task, or drag anything from محفوظ (a ذكر فلو file, the Quran, a surah) onto the timeline.
 *  - What the app can measure measures itself (a ذكر فلو file, a surah, the Quran); a quick task is marked
 *    «أنجزتها»; what the app can't measure she rates herself, with notes.
 * Lama's rules for مرقوم: no frames, shades of grey only.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronUp, Clock, Plus, Trash2, X } from 'lucide-react';
import type { AppState, DayTask, DayTaskSource } from '../types';
import { SURAHS_META } from '../utils/quranData';
import { localDateString, surahEndPage } from '../utils/quranLog';
import { nodeProgressToday, todayKey } from '../utils/flowProgress';

const WINDOW_MIN = 6 * 60;
const SNAP = 5;
const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const hhmm = (m: number) => {
  const h = Math.floor(m / 60) % 24, mm = m % 60;
  return `${toAr(((h + 11) % 12) + 1)}:${toAr(mm).padStart(2, '٠')}` + (h < 12 ? ' ص' : ' م');
};
const toInput = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromInput = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const snap = (m: number) => Math.max(0, Math.min(24 * 60, Math.round(m / SNAP) * SNAP));
const uid = () => 'dt_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36);

type Measure = { pct?: number; label: string; measurable: boolean };

export function DayPlanPanel({ state, onUpdateState }: {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}) {
  const day = todayKey();
  const tasks = useMemo(() => [...(state.dayPlans?.[day] || [])].sort((a, b) => a.from - b.from), [state.dayPlans, day]);
  const [now, setNow] = useState(nowMin);
  useEffect(() => { const t = window.setInterval(() => setNow(nowMin()), 30_000); return () => window.clearInterval(t); }, []);
  // the six hours in view start an hour before now; ▲▼ move it by an hour
  const [start, setStart] = useState(() => Math.max(0, Math.min(18 * 60, Math.floor(nowMin() / 60) * 60 - 60)));
  const [editing, setEditing] = useState<string | null>(null);
  const [surahQ, setSurahQ] = useState('');
  const track = useRef<HTMLDivElement | null>(null);

  const save = (next: DayTask[]) => onUpdateState((prev) => ({ ...prev, dayPlans: { ...(prev.dayPlans || {}), [day]: next } }));
  const patch = (id: string, p: Partial<DayTask>) => save(tasks.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const nextFree = (len: number) => {
    let at = snap(Math.max(now, start));
    for (const t of tasks) if (t.from < at + len && t.to > at) at = t.to;
    return at;
  };
  const add = (title: string, source?: DayTaskSource, at?: number, len = 30) => {
    const from = at ?? nextFree(len);
    const t: DayTask = { id: uid(), title, from, to: Math.min(24 * 60, from + len), ...(source ? { source } : {}) };
    save([...tasks, t]);
    return t.id;
  };

  // ── measuring: what the app knows of each task ──
  const pagesReadToday = useMemo(() => {
    const today = localDateString();
    return Object.entries(state.logs || {}).filter(([, l]) => l.timestamp && localDateString(new Date(l.timestamp)) === today).map(([p]) => Number(p));
  }, [state.logs]);
  const measure = (t: DayTask): Measure => {
    const s = t.source;
    if (s?.type === 'flow') {
      const p = nodeProgressToday(state.ayahFlow?.nodes.find((n) => n.id === s.nodeId));
      return { pct: p, label: `ذكر فلو · ${toAr(Math.round(p * 100))}٪`, measurable: true };
    }
    if (s?.type === 'surah') {
      const meta = SURAHS_META.find((m) => m.number === s.surah)!;
      const from = meta.startPage, to = surahEndPage(meta.number);
      const read = pagesReadToday.filter((p) => p >= from && p <= to).length;
      const p = read / (to - from + 1);
      return { pct: Math.min(1, p), label: `${toAr(read)} من ${toAr(to - from + 1)} صفحة`, measurable: true };
    }
    if (s?.type === 'quran') return { label: `${toAr(pagesReadToday.length)} صفحة اليوم`, measurable: true, pct: pagesReadToday.length ? 1 : 0 };
    if (s) return { pct: t.rating != null ? t.rating / 100 : undefined, label: t.rating != null ? `تقييمك ${toAr(t.rating)}٪` : 'قيّمي إنجازك', measurable: false };
    return { pct: t.done ? 1 : t.rating != null ? t.rating / 100 : 0, label: t.done ? 'أنجزتها' : t.rating != null ? `تقييمك ${toAr(t.rating)}٪` : '', measurable: false };
  };

  // ── geometry ──
  const [h, setH] = useState(480);
  useEffect(() => {
    const el = track.current; if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight || 480)); ro.observe(el); return () => ro.disconnect();
  }, []);
  const ppm = h / WINDOW_MIN;
  const yOf = (m: number) => (m - start) * ppm;
  const minAtY = (clientY: number) => { const r = track.current!.getBoundingClientRect(); return start + (clientY - r.top) / ppm; };

  // ── dragging tasks (move / resize) and sources (from محفوظ) ──
  const [ghost, setGhost] = useState<{ id: string; from: number; to: number } | null>(null);
  const dragTask = (e: React.PointerEvent, t: DayTask, mode: 'move' | 'end') => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const y0 = e.clientY; let moved = false; const len = t.to - t.from;
    let g = { id: t.id, from: t.from, to: t.to };
    const mv = (ev: PointerEvent) => {
      const dm = (ev.clientY - y0) / ppm;
      if (!moved && Math.abs(ev.clientY - y0) < 4) return;
      moved = true;
      g = mode === 'move' ? { id: t.id, from: snap(t.from + dm), to: snap(t.from + dm) + len } : { id: t.id, from: t.from, to: Math.max(t.from + SNAP, snap(t.to + dm)) };
      setGhost(g);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      setGhost(null);
      if (!moved) { setEditing((cur) => (cur === t.id ? null : t.id)); return; }
      // dropped onto another task: the two swap places (quick reordering)
      const other = mode === 'move' ? tasks.find((o) => o.id !== t.id && g.from < o.to && g.to > o.from && Math.abs((o.from + o.to) / 2 - (g.from + g.to) / 2) < (o.to - o.from) / 2) : undefined;
      if (other) {
        const oLen = other.to - other.from;
        save(tasks.map((x) => x.id === t.id ? { ...x, from: other.from, to: other.from + len } : x.id === other.id ? { ...x, from: t.from, to: t.from + oLen } : x));
      } else save(tasks.map((x) => (x.id === t.id ? { ...x, from: g.from, to: g.to } : x)));
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const [dropAt, setDropAt] = useState<number | null>(null);
  const dragSource = (e: React.PointerEvent, title: string, source: DayTaskSource) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY; let moved = false; let at: number | null = null;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      moved = true;
      const r = track.current!.getBoundingClientRect();
      at = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom ? snap(minAtY(ev.clientY)) : null;
      setDropAt(at);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      setDropAt(null);
      if (!moved) add(title, source);
      else if (at != null) add(title, source, at);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };

  const hours = Array.from({ length: 7 }, (_, i) => start + i * 60);
  const flowFiles = (state.ayahFlow?.nodes || []).filter((n) => n.items.length);
  const surahHits = surahQ.trim() ? SURAHS_META.filter((m) => m.name.includes(surahQ.trim().replace(/^سورة\s*/, ''))).slice(0, 6) : [];
  const editTask = tasks.find((t) => t.id === editing);
  const chip = 'shrink-0 rounded-full bg-[#E4E4E4] dark:bg-[#303030] px-2.5 py-1 text-[11px] cursor-grab active:cursor-grabbing touch-none select-none hover:bg-[#D6D6D6]';

  return (
    <aside dir="rtl" aria-label="خطة اليوم"
      className="relative w-[340px] shrink-0 h-full flex flex-col gap-2 pt-11 pb-3 pr-3 pl-1 text-[#2B2B2B] dark:text-[#E4E4E4] select-none" style={{ filter: 'grayscale(1)' }}>
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-bold flex-1">خطة اليوم</h3>
        <button type="button" onClick={() => setStart((s) => Math.max(0, s - 60))} aria-label="ساعة أبكر" className="w-7 h-7 grid place-items-center rounded-full hover:bg-[#E4E4E4] dark:hover:bg-[#303030] cursor-pointer"><ChevronUp size={14} /></button>
        <button type="button" onClick={() => setStart(Math.max(0, Math.min(18 * 60, Math.floor(now / 60) * 60 - 60)))} className="h-7 px-2 rounded-full text-[11px] hover:bg-[#E4E4E4] dark:hover:bg-[#303030] cursor-pointer"><Clock size={12} className="inline ml-1" />الآن</button>
        <button type="button" onClick={() => setStart((s) => Math.min(18 * 60, s + 60))} aria-label="ساعة أبعد" className="w-7 h-7 grid place-items-center rounded-full hover:bg-[#E4E4E4] dark:hover:bg-[#303030] cursor-pointer"><ChevronDown size={14} /></button>
        <button type="button" onClick={() => setEditing(add('مهمة جديدة'))} aria-label="إضافة مهمة" title="مهمة سريعة"
          className="w-7 h-7 grid place-items-center rounded-full bg-[#2B2B2B] text-white dark:bg-[#E4E4E4] dark:text-[#1A1A1A] cursor-pointer"><Plus size={14} /></button>
      </div>

      {/* the timeline: six hours */}
      <div ref={track} className="relative flex-1 min-h-[260px] rounded-[18px] bg-[#F1F1F1] dark:bg-[#232323] overflow-hidden">
        {hours.map((m) => (
          <div key={m} className="absolute inset-x-0 flex items-center gap-1 pointer-events-none" style={{ top: yOf(m) }}>
            <span className="w-12 shrink-0 text-[10px] text-[#8A8A8A] pr-2 -translate-y-1/2">{hhmm(m)}</span>
            <span className="flex-1 h-px bg-[#DCDCDC] dark:bg-[#333]" />
          </div>
        ))}
        {now >= start && now <= start + WINDOW_MIN && (
          <div className="absolute inset-x-0 z-20 flex items-center pointer-events-none" style={{ top: yOf(now) }} aria-label={`الآن ${hhmm(now)}`}>
            <span className="w-12 shrink-0 text-[10px] font-bold pr-2 -translate-y-1/2">{hhmm(now)}</span>
            <span className="w-2 h-2 rounded-full bg-[#1A1A1A] dark:bg-white -mr-1" />
            <span className="flex-1 h-[2px] bg-[#1A1A1A] dark:bg-white" />
          </div>
        )}
        {dropAt != null && <div className="absolute right-12 left-2 z-10 h-[3px] rounded-full bg-[#555]" style={{ top: yOf(dropAt) }} />}
        {tasks.map((t) => {
          const g = ghost?.id === t.id ? ghost : t;
          const top = yOf(g.from), height = Math.max(24, (g.to - g.from) * ppm);
          if (top + height < 0 || top > h) return null;
          const m = measure(t);
          const past = t.to <= now;
          return (
            <div key={t.id} onPointerDown={(e) => dragTask(e, t, 'move')}
              className={`absolute right-12 left-2 z-10 rounded-[12px] px-2.5 py-1 overflow-hidden cursor-grab active:cursor-grabbing touch-none transition-shadow ${
                ghost?.id === t.id ? 'shadow-[0_14px_30px_-12px_rgba(0,0,0,0.45)]' : 'shadow-[0_4px_12px_-8px_rgba(0,0,0,0.35)]'
              } ${editing === t.id ? 'bg-[#FFFFFF] dark:bg-[#383838]' : 'bg-[#FAFAFA] dark:bg-[#2E2E2E]'} ${past && (m.pct ?? 0) < 1 ? 'opacity-70' : ''}`}
              style={{ top, height }}>
              {m.pct != null && <div className="absolute inset-y-0 right-0 bg-[#DADADA] dark:bg-[#404040] pointer-events-none" style={{ width: `${Math.round(m.pct * 100)}%` }} />}
              <div className="relative flex items-start gap-1.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-bold leading-5 truncate">{t.title}</div>
                  {height > 36 && <div className="text-[10px] text-[#6A6A6A] dark:text-[#AAA] truncate">{hhmm(g.from)} – {hhmm(g.to)}{m.label && ` · ${m.label}`}</div>}
                </div>
                {!t.source && (
                  <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => patch(t.id, { done: !t.done })} aria-pressed={!!t.done}
                    title={t.done ? 'تم الإنجاز — الضغط للتراجع' : 'تم الإنجاز'}
                    className={`shrink-0 w-5 h-5 mt-0.5 grid place-items-center rounded-full cursor-pointer ${t.done ? 'bg-[#2B2B2B] text-white dark:bg-[#E4E4E4] dark:text-[#1A1A1A]' : 'bg-[#E4E4E4] dark:bg-[#404040] text-[#8A8A8A]'}`}>
                    <Check size={11} />
                  </button>
                )}
              </div>
              <div onPointerDown={(e) => dragTask(e, t, 'end')} aria-label="تغيير وقت النهاية" title="السحب لتغيير النهاية"
                className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" />
            </div>
          );
        })}
        {tasks.length === 0 && <p className="absolute inset-x-12 top-1/3 text-center text-[11px] text-[#8A8A8A] pointer-events-none">السحب إلى هنا من محفوظ بالأسفل، أو إضافة مهمة بـ«+»</p>}
      </div>

      {/* editing one task */}
      {editTask && (
        <div className="rounded-[16px] bg-[#FFFFFF] dark:bg-[#2A2A2A] p-2.5 space-y-2 shadow-[0_10px_28px_-16px_rgba(0,0,0,0.4)]">
          <div className="flex items-center gap-1.5">
            <input value={editTask.title} onChange={(e) => patch(editTask.id, { title: e.target.value })} aria-label="عنوان المهمة"
              className="flex-1 min-w-0 rounded-full bg-[#F1F1F1] dark:bg-[#333] px-3 py-1 text-xs focus:outline-none" />
            <button type="button" onClick={() => { save(tasks.filter((t) => t.id !== editTask.id)); setEditing(null); }} aria-label="حذف المهمة" className="w-7 h-7 grid place-items-center rounded-full text-[#8A8A8A] hover:bg-[#F1F1F1] dark:hover:bg-[#333] cursor-pointer"><Trash2 size={13} /></button>
            <button type="button" onClick={() => setEditing(null)} aria-label="إغلاق" className="w-7 h-7 grid place-items-center rounded-full text-[#8A8A8A] hover:bg-[#F1F1F1] dark:hover:bg-[#333] cursor-pointer"><X size={13} /></button>
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <span>من</span>
            <input type="time" value={toInput(editTask.from)} onChange={(e) => { const f = fromInput(e.target.value); patch(editTask.id, { from: f, to: Math.max(f + SNAP, editTask.to) }); }} className="rounded-full bg-[#F1F1F1] dark:bg-[#333] px-2 py-0.5" />
            <span>إلى</span>
            <input type="time" value={toInput(editTask.to)} onChange={(e) => patch(editTask.id, { to: Math.max(editTask.from + SNAP, fromInput(e.target.value)) })} className="rounded-full bg-[#F1F1F1] dark:bg-[#333] px-2 py-0.5" />
          </div>
          {!measure(editTask).measurable && (
            <>
              <label className="flex items-center gap-2 text-[11px]">
                <span className="shrink-0">تقييم إنجازك</span>
                <input type="range" min={0} max={100} step={5} value={editTask.rating ?? 0} onChange={(e) => patch(editTask.id, { rating: Number(e.target.value) })} className="flex-1 accent-[#2B2B2B]" />
                <span className="w-9 text-left tabular-nums">{toAr(editTask.rating ?? 0)}٪</span>
              </label>
              <textarea value={editTask.note || ''} onChange={(e) => patch(editTask.id, { note: e.target.value })} rows={2} placeholder="ملاحظاتك على الإنجاز"
                className="w-full rounded-[12px] bg-[#F1F1F1] dark:bg-[#333] px-3 py-1.5 text-[11px] focus:outline-none" />
            </>
          )}
        </div>
      )}

      {/* محفوظ: drag onto the timeline (or tap to add at the next free time) */}
      <div className="rounded-[16px] bg-[#F1F1F1] dark:bg-[#232323] p-2 space-y-1.5">
        <div className="text-[11px] font-bold text-[#5A5A5A] dark:text-[#ABABAB]">من محفوظ — السحب إلى الخط الزمني</div>
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          <span onPointerDown={(e) => dragSource(e, 'قراءة القرآن', { type: 'quran' })} className={chip}><BookOpen size={11} className="inline ml-1" />القرآن</span>
          {flowFiles.map((n) => (
            <span key={n.id} onPointerDown={(e) => dragSource(e, n.title || 'ملف ذكر فلو', { type: 'flow', nodeId: n.id })} className={chip}>{n.title || 'ملف ذكر فلو'}</span>
          ))}
        </div>
        <input value={surahQ} onChange={(e) => setSurahQ(e.target.value)} placeholder="سورة… (كتابة الاسم)" aria-label="بحث عن سورة"
          className="w-full rounded-full bg-[#FFFFFF] dark:bg-[#2E2E2E] px-3 py-1 text-[11px] focus:outline-none" />
        {surahHits.length > 0 && (
          <div className="flex gap-1 overflow-x-auto">
            {surahHits.map((m) => <span key={m.number} onPointerDown={(e) => dragSource(e, 'سورة ' + m.name, { type: 'surah', surah: m.number })} className={chip}>سورة {m.name}</span>)}
          </div>
        )}
      </div>
    </aside>
  );
}
