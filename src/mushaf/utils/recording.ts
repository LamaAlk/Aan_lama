import { useEffect, useRef, useState } from 'react';

/** Lama: a reading recording she starts and stops herself, then adds to any plan. */
export interface Recording {
  seconds: number;
  words: number;
  pages: number[];
  /** the page she was on, so «رجوع» returns there */
  page: number;
}

interface Stored {
  current: Recording;
  /** the recording as it was at the last stop */
  saved: Recording | null;
  /** totals of the recordings added to each plan */
  byPlan: Record<string, { seconds: number; words: number; pages: number }>;
}

const KEY = 'mushaf_recording_v1';
const READ_SECONDS = 10;
const empty = (page: number): Recording => ({ seconds: 0, words: 0, pages: [], page });

function load(): Stored {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p?.current && p.byPlan) return p;
  } catch {
    // ignore
  }
  return { current: empty(1), saved: null, byPlan: {} };
}

export function useRecording(page: number, sessionWords: number, isReading: boolean) {
  const [state, setState] = useState<Stored>(load);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  // time, and the pages stayed on long enough to count
  useEffect(() => {
    if (!running || !isReading) return;
    let onPage = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      onPage += 1;
      const read = onPage >= READ_SECONDS;
      setState((s) => {
        const c = s.current;
        const pages = read && !c.pages.includes(page) ? [...c.pages, page] : c.pages;
        return { ...s, current: { ...c, seconds: c.seconds + 1, pages, page } };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, isReading, page]);

  const lastWords = useRef(sessionWords);
  useEffect(() => {
    const delta = sessionWords - lastWords.current;
    lastWords.current = sessionWords;
    if (running && delta > 0) {
      setState((s) => ({ ...s, current: { ...s.current, words: s.current.words + delta } }));
    }
  }, [sessionWords, running]);

  return {
    current: state.current,
    byPlan: state.byPlan,
    running,
    start: () => {
      setState((s) => ({ ...s, current: { ...s.current, page } }));
      setRunning(true);
    },
    stop: () => {
      if (!running) return;
      setRunning(false);
      setState((s) => ({ ...s, saved: s.current }));
    },
    /** Back to the last stopped recording; returns its page, or null when there is none. */
    restore: (): number | null => {
      if (!state.saved) return null;
      setRunning(false);
      setState((s) => (s.saved ? { ...s, current: s.saved } : s));
      return state.saved.page;
    },
    reset: () => {
      setRunning(false);
      setState((s) => ({ ...s, current: empty(page), saved: null }));
    },
    /** Add the recording to a plan, then start from zero so it is never added twice. */
    addTo: (planId: string) => {
      setRunning(false);
      setState((s) => {
        const t = s.byPlan[planId] ?? { seconds: 0, words: 0, pages: 0 };
        const c = s.current;
        return {
          current: empty(page),
          saved: null,
          byPlan: { ...s.byPlan, [planId]: { seconds: t.seconds + c.seconds, words: t.words + c.words, pages: t.pages + c.pages.length } },
        };
      });
    },
  };
}
