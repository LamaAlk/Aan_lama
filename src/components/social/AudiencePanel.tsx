/** «الجمهور» في بروفايل لمى وحدها: فتح الرابط، المشتركون بالكود وبالجيميل، يومًا بيوم، ومن أين جاء الزوار. بلا إطارات. */
import React, { useCallback, useEffect, useState } from 'react';
import { loadAdminStats, type AdminStats, type AudienceCounts } from '../../cloud/cloud';

const COLS: Array<[keyof AudienceCounts, string]> = [['opens', 'فتح الرابط'], ['code', 'مشترك بالكود'], ['gmail', 'مشترك بالجيميل']];
const dayName = (d: string) => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(`${d}T12:00:00`));
const GRID = 'grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-1 text-center';

export const AudiencePanel: React.FC = () => {
  const [data, setData] = useState<AdminStats | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    loadAdminStats().then(setData).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return (
    <div className="text-center text-xs text-[#777] py-6 space-y-2">
      <p>تعذر جلب الأرقام.</p>
      <button type="button" onClick={load} className="h-9 px-4 rounded-lg bg-[#F3F3F3] dark:bg-[#24211D] cursor-pointer">إعادة المحاولة</button>
    </div>
  );
  if (!data) return <p className="text-center text-xs text-[#777] py-6">…</p>;

  const today = data.days[0];
  return (
    <div className="space-y-2 text-xs">
      <div className="grid grid-cols-3 gap-1.5 text-center">
        {COLS.map(([k, label]) => (
          <div key={k} className="rounded-lg bg-[#F3F3F3] dark:bg-[#24211D] py-2">
            <p className="text-2xl font-bold">{today[k]}</p>
            <p className="text-[10.5px] font-semibold">{label}</p>
            <p className="text-[10px] text-[#777]">اليوم · الإجمالي {data.totals[k]}</p>
          </div>
        ))}
      </div>
      <div>
        <div className={`${GRID} text-[10px] text-[#777] py-1`}><span>اليوم</span><span>الرابط</span><span>بالكود</span><span>بالجيميل</span></div>
        <div className="max-h-44 overflow-y-auto">
          {data.days.map((d, i) => (
            <div key={d.day} className={`${GRID} py-1 rounded ${i % 2 ? '' : 'bg-[#F7F7F7] dark:bg-[#211F1C]'}`}>
              <span>{dayName(d.day)}</span><span>{d.opens}</span><span>{d.code}</span><span>{d.gmail}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="font-bold py-1">من أين فُتح الرابط</p>
        {!data.sources.length && <p className="text-[#777]">لا توجد زيارات مسجلة بعد.</p>}
        <div className="max-h-32 overflow-y-auto">
          {data.sources.map((s) => (
            <div key={s.source} className="flex items-center justify-between gap-2 py-1">
              <span dir="ltr" className="truncate">{s.source === 'direct' ? 'مباشر / غير معروف' : s.source === 'other' ? 'مواقع أخرى' : s.source}</span>
              <span className="shrink-0 text-[#777]">{s.opens} · آخرها {dayName(s.last)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
