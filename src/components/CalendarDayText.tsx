import type { DailyTimelineEntry } from '../types';

export type CalendarNotebookEvent = DailyTimelineEntry & {
  projectId: string;
  projectName: string;
};

export function CalendarDayText({ date, entries, formatHour, onStepDay }: {
  date: string;
  entries: readonly CalendarNotebookEvent[];
  formatHour: (event: DailyTimelineEntry) => string;
  onStepDay?: (offset: -1 | 1) => void;
}) {
  const sorted = [...entries].sort((a, b) => a.hourNum - b.hourNum || (a.startMinute ?? 0) - (b.startMinute ?? 0));
  return (
    <section dir="rtl" aria-label="مواعيد اليوم على التقويم" className="mb-3 rounded-lg border border-[#a38e73]/40 p-3 text-[15px]">
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#a38e73]/30 pb-2">
        <h3 aria-live="polite" className="m-0 text-[17px] font-bold">{date}</h3>
        {onStepDay && <div className="flex gap-1.5">
          <button type="button" aria-label="اليوم السابق في التقويم" className="rounded border border-[#a38e73]/55 px-2.5 py-0.5" onClick={() => onStepDay(-1)}>›</button>
          <button type="button" aria-label="اليوم التالي في التقويم" className="rounded border border-[#a38e73]/55 px-2.5 py-0.5" onClick={() => onStepDay(1)}>‹</button>
        </div>}
      </div>
      {sorted.length ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {sorted.map(event => (
            <li key={`${event.projectId}:${event.id}`} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-md bg-[#b99b6f]/15 px-2.5 py-2">
              <time dir="ltr" className="font-semibold tabular-nums">{formatHour(event)}</time>
              <div className="raqim-workspace-text min-w-0 break-words">
                <h4 className="m-0 font-semibold">{event.title}</h4>
                <p className="m-0 text-[12px] opacity-80">{event.projectName}</p>
                {event.note && <p className="mb-0 mt-0.5 whitespace-pre-wrap">{event.note}</p>}
                {event.imageDataUrl && <img src={event.imageDataUrl} className="mt-1.5 max-h-28 max-w-full rounded object-contain" alt={`مرفق ${event.title}`} />}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="m-0 opacity-80">ما فيه مواعيد مسجّلة لهذا اليوم.</p>}
    </section>
  );
}
