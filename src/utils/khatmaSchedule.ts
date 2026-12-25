/* جدول ختمة ليلي متقطع: كل جلسة جزء تقريبًا، ٤٨ دقيقة كحد أقصى، بين المغرب والفجر. */
import type { AppState, DayTask } from '../types';
import { localDateString } from './quranLog';

export const PART_STARTS = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
const MAX_MIN = 48;
/** بدايات الجلسات بالدقائق من منتصف الليل: 12:05 – 4:25 ص، ثم 6:05 – 10:55 م (بينها راحة، ومكان للعشاء). */
const SLOTS = [5, 70, 135, 200, 265, 1085, 1175, 1245, 1310, 1375];
const ID = 'dt_khatma_';

/** جلسات ما بعد الصفحة الحالية، تنتهي قبل بداية يوم deadline (YYYY-MM-DD). */
export function khatmaPlan(page: number, deadline: string, now = new Date()): Record<string, DayTask[]> {
  const slots: Array<[string, number]> = [];
  for (const d = new Date(now); localDateString(d) < deadline; d.setDate(d.getDate() + 1)) {
    const key = localDateString(d);
    SLOTS.forEach((at) => { if (key !== localDateString(now) || at > now.getHours() * 60 + now.getMinutes()) slots.push([key, at]); });
  }
  let chunks: Array<[number, number]> = PART_STARTS.map((s, i): [number, number] => [Math.max(s, page + 1), (PART_STARTS[i + 1] ?? 605) - 1]).filter(([a, b]) => a <= b);
  if (chunks.length > slots.length) {
    // الأجزاء أكثر من الجلسات: توزع الصفحات بالتساوي
    const left = 604 - page;
    chunks = slots.map((_, i): [number, number] => [page + 1 + Math.floor((left * i) / slots.length), page + Math.floor((left * (i + 1)) / slots.length)]);
  }
  const plan: Record<string, DayTask[]> = {};
  chunks.forEach(([a, b], i) => {
    const [key, at] = slots[i];
    const part = PART_STARTS.filter((s) => s <= a).length;
    (plan[key] ||= []).push({ id: `${ID}${a}`, title: `${PART_STARTS.includes(a) ? 'الجزء' : 'تتمة الجزء'} ${part} · ص ${a}–${b}`, from: at, to: at + MAX_MIN, toPage: b, source: { type: 'quran' } });
  });
  return plan;
}

/** يضع الجدول في خطط الأيام مكان أي جدول ختمة سابق، ويبقي بقية مهامها. */
export function withKhatmaPlan(prev: AppState, deadline: string): AppState {
  const days: Record<string, DayTask[]> = {};
  Object.entries(prev.dayPlans || {}).forEach(([k, l]) => { const rest = l.filter((t) => !t.id.startsWith(ID)); if (rest.length) days[k] = rest; });
  Object.entries(khatmaPlan(prev.page || 0, deadline)).forEach(([k, l]) => { days[k] = [...(days[k] || []), ...l]; });
  return { ...prev, dayPlans: days };
}

/** يصفّر القراءة والذكر المسجلين وخطط الأيام، ويبقي الملفات والأدعية والإعدادات. */
export function withoutReadings(prev: AppState): AppState {
  return {
    ...prev, page: 1, logs: {}, sessions: [], dayPlans: {}, libraryDhikrCounts: {}, savedBookmark: undefined,
    misbahas: (prev.misbahas || []).map((m) => ({ ...m, count: 0, tree: 0 })),
    projects: (prev.projects || []).map((p) => ({ ...p, tasks: p.tasks.map((t) => ({ ...t, completedCount: 0, isDone: false })) })),
  };
}
