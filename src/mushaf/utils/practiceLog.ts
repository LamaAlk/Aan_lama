/** سجل التمرين في كل أقسام كليم على هذا الجهاز: لكل يوم وقسم عدد الجلسات ومدتها. منه تقرير المتابعة. */
import { useEffect } from 'react';

export type PracticeKind = 'memory' | 'visual' | 'echo' | 'full' | 'partial' | 'full-visual' | 'partial-visual';
type Entry = { n: number; s: number; last: number };
type Log = Record<string, Partial<Record<PracticeKind, Entry>>>;

const KEY = 'kaleem_practice_v1';
/** يصدر عند إضافة تقرير تلاوة أو وقت تمرين */
export const PRACTICE_EVENT = 'kaleem-practice';
const DAYS = 60, GAP = 10 * 60000;
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const read = (): Log => {
  try {
    const log = JSON.parse(localStorage.getItem(KEY) || '{}');
    return log && typeof log === 'object' ? log : {};
  } catch { return {}; }
};

export function logPractice(kind: PracticeKind, seconds: number): void {
  if (!(seconds > 0)) return;
  const log = read(), now = Date.now(), day = (log[dayOf(now)] ??= {});
  const e = (day[kind] ??= { n: 0, s: 0, last: 0 });
  // انقطاع عشر دقائق يبدأ جلسة جديدة
  if (now - e.last > GAP) e.n += 1;
  e.s = Math.round((e.s + seconds) * 10) / 10;
  e.last = now;
  Object.keys(log).sort().slice(0, -DAYS).forEach((k) => delete log[k]);
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* private window */ }
  window.dispatchEvent(new Event(PRACTICE_EVENT));
}

/** بداية المدة: آخر `days` يومًا مع اليوم */
export const periodStart = (days: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days + 1); return d.getTime(); };

export function practiceTotals(days: number): Partial<Record<PracticeKind, { n: number; s: number }>> {
  const from = dayOf(periodStart(days)), out: Partial<Record<PracticeKind, { n: number; s: number }>> = {};
  for (const [day, kinds] of Object.entries(read())) {
    if (day < from) continue;
    for (const [k, e] of Object.entries(kinds) as Array<[PracticeKind, Entry]>) {
      const t = (out[k] ??= { n: 0, s: 0 });
      t.n += e.n;
      t.s += e.s;
    }
  }
  return out;
}

/** يحسب الوقت ما دام التمرين يعمل */
export function usePracticeClock(kind: PracticeKind, running: boolean): void {
  useEffect(() => {
    if (!running) return;
    let from = Date.now();
    const tick = () => { const now = Date.now(); logPractice(kind, Math.min(30, (now - from) / 1000)); from = now; };
    const id = window.setInterval(tick, 5000);
    return () => { window.clearInterval(id); tick(); };
  }, [kind, running]);
}
