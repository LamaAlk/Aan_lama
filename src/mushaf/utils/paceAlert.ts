/** تنبيه التسارع والتباطؤ الواضحين، بالمايك كل ٢٥ كلمة، وبغيره عند مغادرة الصفحة. */
import { useEffect, useRef, useState } from 'react';
import type { Pace } from './readAloud';

export type PaceShift = 'fast' | 'slow';

/** زمن أقل من المعتاد بـ٣٠٪ تسارع، وأكثر منه بـ٤٠٪ تباطؤ. */
export function shiftOf(now: number, usual: number): PaceShift | null {
  if (!(now > 0) || !(usual > 0)) return null;
  const ratio = now / usual;
  return ratio <= 0.7 ? 'fast' : ratio >= 1.4 ? 'slow' : null;
}

const MIC_WINDOW = 25;
/** التقليب السريع للتصفح ليس قراءة */
const MIN_VISIT_SECONDS = 20;

export function usePaceAlert(pace: Pace, page: number, dwell: Record<number, number>) {
  const [alert, setAlert] = useState<PaceShift | null>(null);
  const micFrom = useRef(pace);
  const visit = useRef({ page, start: dwell[page] ?? 0, micWords: pace.words });

  useEffect(() => {
    const from = micFrom.current;
    if (pace.words < from.words) { micFrom.current = pace; return; }
    const words = pace.words - from.words;
    if (words < MIC_WINDOW) return;
    micFrom.current = pace;
    if (from.words >= MIC_WINDOW) setAlert(shiftOf((pace.ms - from.ms) / words, from.ms / from.words));
  }, [pace]);

  useEffect(() => {
    const prev = visit.current;
    if (prev.page === page) return;
    visit.current = { page, start: dwell[page] ?? 0, micWords: pace.words };
    const spent = (dwell[prev.page] ?? 0) - prev.start;
    const others = Object.entries(dwell).filter(([p, s]) => Number(p) !== prev.page && s >= MIN_VISIT_SECONDS).map(([, s]) => s);
    if (spent < MIN_VISIT_SECONDS || pace.words > prev.micWords || others.length < 2) return;
    setAlert(shiftOf(spent, others.reduce((a, b) => a + b, 0) / others.length));
  }, [page, dwell, pace.words]);

  useEffect(() => {
    if (!alert) return;
    const t = window.setTimeout(() => setAlert(null), 2000);
    return () => window.clearTimeout(t);
  }, [alert]);

  return alert;
}
