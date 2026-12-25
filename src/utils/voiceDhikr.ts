import { todayKey } from './flowProgress';

/** عدد المسبحة الصوتية لليوم على هذا الجهاز؛ تقرؤه لوحة الذكر في محفوظ */
const KEY = 'mushaf_dhikr_daily_v1';

export function voiceToday(): number {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    const now = new Date();
    const old = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    return d && (d.date === todayKey() || d.date === old) ? Number(d.tasbihTotal) || 0 : 0;
  } catch {
    return 0;
  }
}

export function addVoiceDhikr(delta: number): number {
  const total = Math.max(0, voiceToday() + delta);
  try { localStorage.setItem(KEY, JSON.stringify({ date: todayKey(), tasbihTotal: total })); } catch { /* private window */ }
  return total;
}
