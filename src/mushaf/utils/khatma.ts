import { useEffect, useState } from 'react';
import { TOTAL_MUSHAF_PAGES } from '../data/surahs';

/** from the start: page 1 → 604. from the end: page 604 → 1 */
export type KhatmaDirection = 'start' | 'end';

export interface Khatma {
  number: number;
  direction: KhatmaDirection;
  /** pages recorded so far; always one unbroken run from the chosen end */
  done: number;
  createdAt: number;
  finishedAt: number | null;
}

const KEY = 'mushaf_khatma_v1';
/** a page counts after it has been on screen this long, so flipping through records nothing */
const READ_SECONDS = 10;

export const nextKhatmaPage = (k: Khatma) =>
  k.direction === 'start' ? k.done + 1 : TOTAL_MUSHAF_PAGES - k.done;

function load(): Khatma[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useKhatma(rightPage: number, leftPage: number | null, isReading: boolean) {
  const [list, setList] = useState<Khatma[]>(load);
  const current = list.length > 0 ? list[list.length - 1] : null;
  const next = current && current.finishedAt === null ? nextKhatmaPage(current) : null;
  const isOnNext = next !== null && (next === rightPage || next === leftPage);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }, [list]);

  useEffect(() => {
    if (!isReading || !isOnNext) return;
    let seconds = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (++seconds < READ_SECONDS) return;
      clearInterval(timer);
      setList((prev) => {
        const last = prev[prev.length - 1];
        if (!last || last.finishedAt !== null) return prev;
        let done = last.done;
        // in two-page view both pages may be next in line, one after the other
        for (let i = 0; i < 2 && done < TOTAL_MUSHAF_PAGES; i++) {
          const expected = nextKhatmaPage({ ...last, done });
          if (expected !== rightPage && expected !== leftPage) break;
          done++;
        }
        const finishedAt = done >= TOTAL_MUSHAF_PAGES ? Date.now() : null;
        return [...prev.slice(0, -1), { ...last, done, finishedAt }];
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isReading, isOnNext, next, rightPage, leftPage]);

  return {
    current,
    start: (direction: KhatmaDirection) =>
      setList((prev) => [
        ...prev,
        { number: prev.length + 1, direction, done: 0, createdAt: Date.now(), finishedAt: null },
      ]),
    cancel: () => setList((prev) => prev.slice(0, -1)),
  };
}
