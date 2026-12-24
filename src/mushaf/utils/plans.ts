import { useEffect, useState } from 'react';

/** A daily reading goal: the same pages, every day, for a number of days. */
export interface DailyPlan {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
  days: number;
  createdAt: number;
  /** pages read per day, keyed by the local date */
  log: Record<string, number[]>;
}

const KEY = 'mushaf_daily_plans_v1';
const READ_SECONDS = 10;

export const dayKey = (time = Date.now()) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
/** 1 on the day the plan was made */
export const dayOfPlan = (p: DailyPlan) =>
  Math.round((new Date().setHours(0, 0, 0, 0) - new Date(p.createdAt).setHours(0, 0, 0, 0)) / 86400000) + 1;
export const planPageCount = (p: DailyPlan) => p.endPage - p.startPage + 1;
export const completedDays = (p: DailyPlan) =>
  Object.values(p.log).filter((pages) => pages.length >= planPageCount(p)).length;
export const nextPlanPage = (p: DailyPlan): number | null => {
  const read = p.log[dayKey()] ?? [];
  for (let page = p.startPage; page <= p.endPage; page++) if (!read.includes(page)) return page;
  return null;
};

function load(): DailyPlan[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useDailyPlans(rightPage: number, leftPage: number | null, isReading: boolean) {
  const [plans, setPlans] = useState<DailyPlan[]>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(plans));
    } catch {
      // ignore
    }
  }, [plans]);

  const hasPlans = plans.length > 0;
  useEffect(() => {
    if (!isReading || !hasPlans) return;
    let seconds = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (++seconds !== READ_SECONDS) return;
      clearInterval(timer);
      const today = dayKey();
      const visible = leftPage === null ? [rightPage] : [rightPage, leftPage];
      setPlans((prev) =>
        prev.map((p) => {
          if (dayOfPlan(p) > p.days) return p;
          const read = p.log[today] ?? [];
          const fresh = visible.filter((n) => n >= p.startPage && n <= p.endPage && !read.includes(n));
          return fresh.length === 0 ? p : { ...p, log: { ...p.log, [today]: [...read, ...fresh] } };
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [isReading, hasPlans, rightPage, leftPage]);

  return {
    plans,
    add: (plan: Pick<DailyPlan, 'title' | 'startPage' | 'endPage' | 'days'>) =>
      setPlans((prev) => [...prev, { ...plan, id: `plan-${Date.now()}`, createdAt: Date.now(), log: {} }]),
    remove: (id: string) => setPlans((prev) => prev.filter((p) => p.id !== id)),
    /** pages from a recording she added to this plan */
    addPages: (id: string, pages: number[]) =>
      setPlans((prev) =>
        prev.map((p) => {
          if (p.id !== id || dayOfPlan(p) > p.days) return p;
          const read = p.log[dayKey()] ?? [];
          const fresh = pages.filter((n) => n >= p.startPage && n <= p.endPage && !read.includes(n));
          return fresh.length === 0 ? p : { ...p, log: { ...p.log, [dayKey()]: [...read, ...fresh] } };
        })
      ),
  };
}
