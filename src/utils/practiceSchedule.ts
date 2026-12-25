/** موعد تمرين كليم: يُحفظ في حالة التطبيق، ويظهر في تقويم مرقوم وفي تنبيهات البروفايل فقط. */
export interface PracticeSchedule {
  /** بداية أول تمرين بتوقيت الجهاز: YYYY-MM-DDTHH:mm */
  at: string;
  repeat: 'once' | 'daily' | 'weekly';
  passage: string;
  createdAt: number;
  /** آخر موعد فُتح تنبيهه */
  seenAt?: number;
}

const stepDays = (s: PracticeSchedule) => (s.repeat === 'daily' ? 1 : s.repeat === 'weekly' ? 7 : 0);
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/** هل في هذا اليوم تمرين؟ */
export function practiceOn(s: PracticeSchedule | null | undefined, key: string): boolean {
  if (!s?.at) return false;
  const gap = daysFrom(s.at.slice(0, 10), key), step = stepDays(s);
  return gap === 0 || (step > 0 && gap > 0 && gap % step === 0);
}

/** دقائق البداية من أول اليوم */
export const practiceMinute = (s: PracticeSchedule) => Number(s.at.slice(11, 13)) * 60 + Number(s.at.slice(14, 16));

/** آخر موعد حلّ ولم يُفتح تنبيهه، أو null */
export function duePractice(s: PracticeSchedule | null | undefined, now = Date.now()): number | null {
  if (!s?.at) return null;
  const limit = daysFrom(s.at.slice(0, 10), dayKey(new Date(now)));
  for (let back = 0; back <= 7 && back <= Math.max(limit, 0) + 1; back++) {
    const d = new Date(now);
    d.setDate(d.getDate() - back);
    const key = dayKey(d);
    if (!practiceOn(s, key)) continue;
    const t = new Date(`${key}T${s.at.slice(11, 16)}`).getTime();
    if (t > now) continue;
    return t > Math.max(s.createdAt, s.seenAt || 0) ? t : null;
  }
  return null;
}
