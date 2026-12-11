import { useRef } from 'react';
import { useContentFont, fittedTextHeight } from '../utils/contentTypography';
import type { CalendarStylePreferences } from '../types';
import { DeskPageGrip } from './DeskPageGrip';
import type { DailyTimelineEntry, ProjectPlan } from '../types';
import { PlansStrap } from './PlansStrap';

export type DeskBinderSection = 'cover' | 'plans' | 'daily' | 'pages';

export function DeskBinderPage({ section, onSection, plans, activePlan, onPlan, date, onStepDay, onNotebookPlans, onOpenPages, events, formatHour, typography }: {
  typography?: Pick<CalendarStylePreferences,'contentFontCss'|'contentFontSizePx'|'contentLineHeightPx'|'contentTextOffsetPx'>;
  section: DeskBinderSection;
  onSection: (section: DeskBinderSection) => void;
  plans: ProjectPlan[];
  activePlan: string;
  onPlan: (id: string) => void;
  date: string;
  onNotebookPlans: () => void;
  onOpenPages: () => void;
  onStepDay: (offset: -1 | 1) => void;
  events: readonly DailyTimelineEntry[];
  formatHour: (event: DailyTimelineEntry) => string;
}) {
  const family=typography?.contentFontCss||'Amiri, serif';
  const size=useContentFont(family,fittedTextHeight(typography?.contentFontSizePx??15,typography?.contentLineHeightPx??28));
  const swipe=useRef<{x:number;y:number}|null>(null);
  return (
    <section data-desk-projected="binder" dir="rtl" aria-label="دفتر المكتب الأساسي"
      className="absolute flex h-[29rem] w-[21rem] flex-col p-4 text-lg text-[#392f25]"
      style={{ backgroundColor: 'transparent' }}>
      {/* The one «الخطط» strap — the same leather as on the open pages — tucked under the sheets: only its head shows above the page. */}
      <div className="desk-binder-strap">
        <PlansStrap active={false} closed={true} colorHex="#9e1530" onPull={onNotebookPlans} />
      </div>
      <div data-desk-turn-sheet className="relative flex min-h-0 flex-1 flex-col" style={{touchAction:'pan-y'}} onPointerDown={e=>{if(!(e.target as HTMLElement).closest('button,input,textarea,a'))swipe.current={x:e.clientX,y:e.clientY}}} onPointerUp={e=>{const start=swipe.current;swipe.current=null;if(!start||start.x-e.clientX<35||Math.abs(e.clientY-start.y)>Math.abs(e.clientX-start.x)*.65)return;onOpenPages()}} onPointerCancel={()=>{swipe.current=null}}> 
        {section === 'cover' ? (
          <DeskPageGrip direction="left" className="mt-auto self-center rounded bg-[#292218]/90 px-4 py-2 text-lg font-semibold text-[#fff2d8]" onTurn={onOpenPages}>
            فتح دفتر المكتب
          </DeskPageGrip>
        ) : <>
          <div className="mb-2 flex shrink-0 flex-wrap gap-1 pb-1">
            <button type="button" className="rounded px-2 py-1 aria-pressed:underline"
              aria-pressed={section === 'plans'} onClick={() => onSection('plans')}>الخطط</button>
            <button type="button" className="rounded px-2 py-1 aria-pressed:bg-[#e4d1ae]"
              aria-pressed={section === 'daily'} onClick={() => onSection('daily')}>الأحداث اليومية</button>
            <DeskPageGrip direction="left" onTurn={onOpenPages} className="rounded px-2 py-1">فتح الصفحات</DeskPageGrip>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-auto overscroll-contain raqim-notebook-content" style={{fontFamily:family,fontSize:size,lineHeight:`${typography?.contentLineHeightPx??28}px`,position:"relative",top:-(typography?.contentTextOffsetPx??0)}}>
            {section === 'plans' && (plans.length ? plans.map(plan => (
              <button type="button" key={plan.id} aria-pressed={plan.id === activePlan} onClick={() => onPlan(plan.id)}
                className="block w-full rounded px-2.5 py-2 text-right aria-pressed:bg-[#e4d1ae]">
                <span className="block font-semibold">{plan.name}</span>
                <span className="block text-sm">{plan.tasks.filter(task => task.isDone).length} / {plan.tasks.length} مهام مكتملة</span>
              </button>
            )) : <p>ما فيه خطط مضافة.</p>)}
            {section === 'daily' && <>
              <div className="flex items-center justify-between gap-2">
                <button type="button" aria-label="اليوم السابق" className="rounded px-2" onClick={() => onStepDay(-1)}>›</button>
                <h3 className="text-center font-semibold" aria-live="polite">{date}</h3>
                <button type="button" aria-label="اليوم التالي" className="rounded px-2" onClick={() => onStepDay(1)}>‹</button>
              </div>
              {events.length ? [...events].sort((a, b) => a.hourNum - b.hourNum || (a.startMinute ?? 0) - (b.startMinute ?? 0)).map(event => (
                <article key={event.id} className="rounded px-2.5 py-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h4 className="font-semibold">{event.title}</h4>
                    <time>{formatHour(event)}</time>
                  </div>
                  {event.note && <p className="whitespace-pre-wrap break-words">{event.note}</p>}
                  {event.imageDataUrl && <img src={event.imageDataUrl} alt="" className="mt-1 max-h-32 rounded object-contain" />}
                </article>
              )) : <p>ما فيه أحداث مسجلة لهذا اليوم في الخطة المحددة.</p>}
            </>}
          </div>
        </>}
      </div>
    </section>
  );
}
