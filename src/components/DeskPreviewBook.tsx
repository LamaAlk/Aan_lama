import { useContentFont, fittedTextHeight } from '../utils/contentTypography';
import { DeskPageGrip } from './DeskPageGrip';
import type { DeskBook, CalendarStylePreferences } from '../types';
import { BOOK_PAGE_COUNT, BOOK_SECTION_PAGES } from '../utils/deskBookPages';

export function DeskPreviewBook({ book, planning, onSection, update, close, typography, standalone=false }: {
  standalone?:boolean;
  book: DeskBook;
  planning: boolean;
  onSection: (plans: boolean) => void;
  update?: (book: DeskBook) => void;
  close: () => void;
  typography?: Pick<CalendarStylePreferences,'contentFontCss'|'contentFontSizePx'|'contentLineHeightPx'|'contentTextOffsetPx'>;
}) {
  const measured=useContentFont(typography?.contentFontCss||'Amiri, serif',fittedTextHeight(typography?.contentFontSizePx??15,typography?.contentLineHeightPx??28));
  const pattern = planning ? 'grid' : book.paperPattern ?? 'lines';
  const spacing = Math.max(8, Math.min(80, book.paperSpacing ?? typography?.contentLineHeightPx ?? 28));
  const ink = book.paperInk && /^#[0-9a-f]{6}$/i.test(book.paperInk) ? book.paperInk : '#b5a99a';
  const marks = pattern === 'dots' ? '<circle cx="2" cy="2" r="0.8" fill="' + ink + '"/>' :
    pattern === 'grid' ? '<path d="M0 0H' + spacing + 'M0 0V' + spacing + '" stroke="' + ink + '" stroke-width="0.65"/>' :
    pattern === 'lines' ? '<path d="M0 ' + (spacing-1) + 'H' + spacing + '" stroke="' + ink + '" stroke-width="0.65"/>' : '';
  const ruling = marks ? 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + spacing + '" height="' + spacing + '">' + marks + '</svg>') + '")' : 'none';
  const first = planning ? BOOK_SECTION_PAGES : 0;
  const end = planning ? BOOK_PAGE_COUNT : BOOK_SECTION_PAGES;
  const stored = planning ? book.planningSpread ?? 0 : book.spread ?? 0;
  const index = Math.min(end - 2, first + Math.max(0,stored) * 2);
  const go = (page: number) => {
    const next=Math.max(first,Math.min(end-1,page))-first;
    update?.({...book,[planning?'planningSpread':'spread']:Math.floor(next/2),[planning?'planningPageHalf':'pageHalf']:0});
  };

  return (
    <section data-desk-projected={standalone?undefined:"side-book"} data-desk-object={standalone?undefined:book.id} dir="rtl" aria-label={book.title || 'دفتر جانبي'}
      className={"absolute flex flex-col gap-2 p-2 text-[16px] text-[#3d2d25] "+(standalone?"inset-0":"h-[340px] w-[510px]")}>
      <div className="flex items-center justify-between gap-2 rounded bg-[#f8efdf]/95 px-2 py-1">
        <strong>{book.title || 'دفتر المكتب'}</strong>
        <button type="button" aria-pressed={!planning} onClick={() => onSection(false)}>الصفحات</button>
        {!planning && <select aria-label="تنسيق الورق" value={book.paperPattern ?? 'lines'} disabled={!update} onChange={event => update?.({...book,paperPattern:event.currentTarget.value as DeskBook['paperPattern']})}>
          <option value="plain">سادة</option><option value="lines">سطور</option><option value="dots">نقاط</option><option value="grid">مربعات</option>
        </select>}
        <button type="button" onClick={close}>إغلاق</button>
      </div>
      <div data-desk-turn-sheet className="relative flex min-h-0 flex-1 flex-col gap-2">
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
          {[index,index+1].filter(page=>page<end).map(page => (
            <label key={page} className="relative flex min-h-0 flex-col p-1.5" style={{gridColumn:page%2?2:1,backgroundColor:book.paperColor || "#fbf5e7"}}>
              <textarea aria-label={`صفحة ${page + 1}`} readOnly={!update} value={book.pages[page] ?? ''}
                style={{fontFamily:typography?.contentFontCss||'Amiri, serif',fontSize:measured,lineHeight:`${typography?.contentLineHeightPx??28}px`,position:'relative',top:-(typography?.contentTextOffsetPx??0),backgroundColor:'transparent',backgroundImage:ruling,backgroundRepeat:'repeat'}}
                className="desk-book-sheet min-h-0 flex-1 resize-none px-1.5"
                onChange={event => {
                  const pages = Array.from({ length: Math.max(BOOK_PAGE_COUNT, book.pages.length) }, (_, i) => book.pages[i] ?? '');
                  pages[page] = event.currentTarget.value;
                  update?.({ ...book, pages });
                }} />
              <span className="text-center text-xs">{page + 1}</span>
              <DeskPageGrip direction={page%2?'right':'left'} className={'desk-sheet-corner '+(page%2?'desk-sheet-corner-left':'desk-sheet-corner-right')} label={page%2?'إرجاع الورقة':'تقليب الورقة من الزاوية اليمنى السفلية'} disabled={!update||(page%2?index<=first:index+2>=end)} onTurn={()=>go(index+(page%2?-2:2))}>{page%2?'↷':'↶'}</DeskPageGrip>
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between rounded bg-[#f8efdf]/95 px-2 py-1">
          <DeskPageGrip direction="right" disabled={index <= first || !update} onTurn={() => go(index - 2)}>السابق</DeskPageGrip>
          <span>{index+1}–{index+2} / {BOOK_PAGE_COUNT}</span>
          <DeskPageGrip direction="left" disabled={index + 2 >= end || !update} onTurn={() => go(index + 2)}>التالي</DeskPageGrip>
        </div>
      </div>
    </section>
  );
}
