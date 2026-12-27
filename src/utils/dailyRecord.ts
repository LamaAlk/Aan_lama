import type { SessionRecord } from '../types';
import { todayKey } from './flowProgress';

/**
 * سجل يومي واحد لكل ذكر أو بطاقة: يجمع ما عُدّ في يومه فتقرؤه لوحة الإحصاءات.
 * delta موجب للعد، وسالب للتراجع؛ وإذا رجع إلى الصفر يُحذف السجل.
 */
export function recordDaily(sessions: SessionRecord[], key: string, title: string, delta: number, details?: string): SessionRecord[] {
  if (!delta) return sessions;
  const day = todayKey(), id = `day_${key}_${day}`, now = Date.now();
  const old = sessions.find((s) => s.id === id);
  const count = Math.max(0, (old?.count || 0) + delta);
  const rest = sessions.filter((s) => s.id !== id);
  if (!count) return rest;
  // المدة: تُجمع الفواصل القصيرة بين العدّات فقط، لا الوقت كله بين أول اليوم وآخره
  const gap = old ? Math.round((now - old.endTime) / 1000) : 1;
  return [{
    id, type: 'dhikr', title, details, date: day, count, endPoint: count,
    startTime: old?.startTime ?? now, endTime: now,
    durationSeconds: (old?.durationSeconds || 0) + (gap > 0 && gap < 60 ? gap : 1),
  }, ...rest];
}
