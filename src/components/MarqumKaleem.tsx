/* نبذة كليم بجانب التقويم: جدول الحفظ، وكل مشروع حفظ (المقطع) ونسبة الصحيح إلى الخطأ من تقاريره المحفوظة. */
import React, { useEffect, useState } from 'react';
import type { AppState } from '../types';

/* تقارير كليم تحفظها صفحة المصحف في نفس الموقع */
const REPORTS_KEY = 'kaleem_recitation_reports_v1';
type Report = { passageLabel: string; recitedWords: number; stopCount: number; stumbleCount: number };

const load = (): Report[] => {
  try {
    const list = JSON.parse(localStorage.getItem(REPORTS_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });
const REPEAT = { once: 'مرة واحدة', daily: 'يوميًا', weekly: 'أسبوعيًا' } as const;
const GOOD = '#22b35e', BAD = '#e5484d';

/* كل مقطع مشروع حفظ؛ الأحدث أولًا */
function projects(reports: Report[]) {
  const map = new Map<string, { words: number; errors: number; times: number }>();
  reports.forEach((r) => {
    const p = map.get(r.passageLabel) || { words: 0, errors: 0, times: 0 };
    p.words += r.recitedWords || 0;
    p.errors += (r.stopCount || 0) + (r.stumbleCount || 0);
    p.times += 1;
    map.set(r.passageLabel, p);
  });
  return Array.from(map, ([name, p]) => ({ name, times: p.times, good: p.words ? Math.round((Math.max(0, p.words - p.errors) * 100) / p.words) : 0, words: p.words }));
}

export const MarqumKaleem: React.FC<{ state: AppState; big?: boolean }> = ({ state, big }) => {
  const [reports, setReports] = useState(load);
  useEffect(() => {
    const onStorage = () => setReports(load());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const schedule = state.kaleemSchedule;
  const list = projects(reports);
  const size = big ? 34 : 24;

  return (
    <div dir="rtl" className="h-full flex flex-col gap-[14px] px-[24px] py-[18px] overflow-hidden bg-[#f7f7f7] text-[#222]" style={{ fontSize: size, lineHeight: 1.4 }}>
      <b style={{ fontSize: size * 1.25 }}>جدول الحفظ</b>
      {schedule ? (
        <div>
          <div className="truncate font-bold">{schedule.passage}</div>
          <div className="text-[#666]">
            {REPEAT[schedule.repeat]} · {new Date(schedule.at).toLocaleString('ar-SA', { calendar: 'gregory', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}
          </div>
        </div>
      ) : <div className="text-[#888]">لا يوجد تمرين مجدول.</div>}

      <b className="mt-[6px]" style={{ fontSize: size * 1.25 }}>مشاريع الحفظ</b>
      {list.length === 0 && <div className="text-[#888]">لا توجد تقارير محفوظة من كليم بعد.</div>}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col gap-[14px]">
        {list.slice(0, big ? 3 : 4).map((p) => (
          <div key={p.name} className="shrink-0">
            <div className="flex justify-between gap-3"><span className="truncate font-bold">{p.name}</span><span className="shrink-0 text-[#888]">{ar(p.times)} تلاوة</span></div>
            <div className="h-[10px] rounded-full overflow-hidden my-[6px]" style={{ background: p.words ? BAD : '#e4e4e4' }}>
              <div className="h-full" style={{ width: `${p.good}%`, background: GOOD }} />
            </div>
            <div className="flex justify-between">
              <span style={{ color: '#15803d' }}>صح {ar(p.good)}٪</span>
              <span style={{ color: '#c62f34' }}>خطأ {ar(p.words ? 100 - p.good : 0)}٪</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
