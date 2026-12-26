/**
 * ذكر فلو: خزانة رفوف، لكل رف اسمه، والدفاتر متراصة فيه بكعوبها.
 * النقر على كعب يسحب الدفتر ويلفه فيظهر غلافه، والنقر على الغلاف يفتحه.
 * تُخصَّص ألوان الدفاتر ولون الخزانة.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { FlowVase, type Vase } from './FlowVase';
import { FlowCabinet } from './FlowCabinet';
import { BOOK_RATIO, NOTEBOOK_W, DEFAULT_COVER, coverBackground, inkOn } from './FlowLayers';

export interface Shelf {
  id: string;
  name: string;
}
export interface ShelfBook {
  id: string;
  name: string;
  count: number;
  color?: string;
  shelfId?: string;
}

export const DEFAULT_SHELVES: Shelf[] = [{ id: 's1', name: 'رف ١' }, { id: 's2', name: 'رف ٢' }, { id: 's3', name: 'رف ٣' }];
const CASE_COLOR = '#d9d2c3';
const BOOK_COLORS = ['#1c1c1c', '#5a1a22', '#1f3a5f', '#24503c', '#8a5a2b', '#b9848c', '#6b6478', '#d8ccb4'];
const CASE_COLORS = ['#d9d2c3', '#e7b9c6', '#b9cdb9', '#b7c6da', '#8a6a4d', '#efece5', '#2f2b27'];
/** اختلاف ثابت في أطوال الدفاتر كما على الرف */
const tall = (id: string) => 0.86 + ([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 8) * 0.02;

/** زاوية التفاف الكتاب على الرف: المؤشر عليه يظهر غلافه، ويلتفت جاراه إليه */
const TURN = [62, 38, 26], REST = 18;

/** كتاب واقف على الرف مجسمًا: الكعب للأمام، والغلاف عن يساره لأنه كتاب عربي */
const StandingBook: React.FC<{ book: ShelfBook; h: number; near: number; onPick: () => void; onNear: (on: boolean) => void; hidden: boolean; extra?: React.HTMLAttributes<HTMLElement> }> = ({ book, h, near, onPick, onNear, hidden, extra }) => {
  const color = book.color || DEFAULT_COVER, ink = inkOn(color);
  const t = Math.round(Math.min(46, 24 + book.count * 0.8)), cw = Math.round(h * BOOK_RATIO);
  const deg = TURN[near] ?? REST, a = (deg * Math.PI) / 180;
  const edge = Math.round(cw * Math.sin(a)), width = edge + Math.round(t * Math.cos(a));
  const move = 'transform .45s cubic-bezier(.2,.8,.3,1), left .45s cubic-bezier(.2,.8,.3,1)';
  return (
    <button type="button" {...extra} aria-label={`دفتر ${book.name}`} title={book.name} onClick={onPick}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') onNear(true); }} onPointerLeave={() => onNear(false)} onFocus={() => onNear(true)} onBlur={() => onNear(false)}
      className={`relative shrink-0 cursor-pointer font-alexandria font-bold focus:outline-none ${hidden ? 'invisible' : ''}`}
      style={{ width, height: h, perspective: 900, perspectiveOrigin: '50% -35%', color: ink, transition: 'width .45s cubic-bezier(.2,.8,.3,1)' }}>
      <span aria-hidden="true" className="absolute top-0 h-full flex flex-col items-center justify-center text-center px-2 overflow-hidden motion-reduce:!transition-none"
        style={{ width: cw, left: edge - cw, transformOrigin: '100% 50%', transform: `rotateY(${deg - 90}deg)`, transition: move, borderRadius: '5px 0 0 3px', ...coverBackground(color, 120) }}>
        <span className="line-clamp-3" style={{ fontSize: 13, lineHeight: 1.4 }}>{book.name}</span>
      </span>
      <span className="absolute top-0 h-full flex items-center justify-center overflow-hidden motion-reduce:!transition-none"
        style={{ width: t, left: edge, transformOrigin: '0 50%', transform: `rotateY(${deg}deg)`, transition: move, borderRadius: '0 3px 1px 0', ...coverBackground(color, 90) }}>
        {['8%', '88%'].map((top) => (
          <span key={top} aria-hidden="true" className="absolute inset-x-0" style={{ top, height: 4, background: 'linear-gradient(180deg,rgba(255,255,255,.3),rgba(0,0,0,.45))' }} />
        ))}
        <span className="truncate" style={{ writingMode: 'vertical-rl', maxHeight: '72%', fontSize: 12 }}>{book.name}</span>
      </span>
      {/* أعلى الكتاب: حواف الورق بين الغلافين */}
      <span aria-hidden="true" className="absolute top-0 motion-reduce:!transition-none"
        style={{ width: t, height: cw - 3, left: edge, transformOrigin: '0 0', transform: `rotateY(${deg}deg) rotateX(-90deg)`, transition: move, background: `linear-gradient(90deg,${color} 0 2px,transparent 2px calc(100% - 2px),${color} calc(100% - 2px)),repeating-linear-gradient(90deg,#f3efe6 0 2px,#cfc8b9 2px 3px)` }} />
    </button>
  );
};

function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-center flex-wrap gap-2">
      {colors.map((c) => (
        <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value === c} onClick={() => onPick(c)}
          className="w-6 h-6 rounded-full cursor-pointer aria-pressed:scale-125 transition-transform" style={{ backgroundColor: c, boxShadow: '0 1px 3px rgba(0,0,0,.3)' }} />
      ))}
      <label title="لون آخر" className="relative w-6 h-6 rounded-full cursor-pointer overflow-hidden" style={{ background: 'conic-gradient(#e5484d,#f5a524,#46a758,#0090ff,#8e4ec6,#e5484d)' }}>
        <input type="color" aria-label={`${label}: لون آخر`} value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
      </label>
    </div>
  );
}

/** الدفتر المسحوب من الرف: يلتف من كعبه إلى غلافه */
function Pulled({ book, width, children }: { book: ShelfBook; width: number; children: React.ReactNode }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setOut(true)));
    return () => cancelAnimationFrame(f);
  }, []);
  const h = Math.round(width / BOOK_RATIO), t = Math.round(h * 0.11);
  const color = book.color || DEFAULT_COVER;
  return (
    <div style={{ width, height: h, perspective: 1800 }}>
      <div className="relative w-full h-full transition-transform duration-700 ease-out motion-reduce:transition-none"
        style={{ transformStyle: 'preserve-3d', transform: out ? `translateZ(${-t / 2}px) rotateY(90deg)` : `translateZ(${-width / 2}px) rotateY(0deg)` }}>
        <div aria-hidden="true" className="absolute top-0 h-full flex items-center justify-center overflow-hidden font-alexandria font-bold"
          style={{ width: t, left: '50%', marginLeft: -t / 2, transform: `translateZ(${width / 2}px)`, backfaceVisibility: 'hidden', borderRadius: 5, color: inkOn(color), ...coverBackground(color, 90) }}>
          <span className="truncate" style={{ writingMode: 'vertical-rl', maxHeight: '70%' }}>{book.name}</span>
        </div>
        <div className="absolute inset-0" style={{ transform: `rotateY(-90deg) translateZ(${t / 2}px)`, backfaceVisibility: 'hidden' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function FlowShelf({ books, shelves, caseColor = CASE_COLOR, selectedId, onSelect, onOpen, onColor, onCaseColor, onShelves, onMove, onAdd, renderCover, bookProps, vases = [], onVase }: {
  /** فازات الورد، تتوزع على الرفوف */
  vases?: Vase[];
  onVase?: (vase: Vase) => void;
  books: ShelfBook[];
  shelves: Shelf[];
  caseColor?: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onColor: (id: string, color: string) => void;
  onCaseColor: (color: string) => void;
  onShelves: (shelves: Shelf[]) => void;
  onMove: (bookId: string, shelfId: string) => void;
  onAdd: (shelfId: string) => void;
  renderCover: (id: string) => React.ReactNode;
  bookProps?: (id: string) => React.HTMLAttributes<HTMLElement>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [painting, setPainting] = useState(false);
  const [page, setPage] = useState(0);
  const [nearId, setNearId] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!selectedId) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onSelect(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [selectedId, onSelect]);

  // الرفوف تملأ الشاشة (بعد الشريطين العلوي والسفلي ورأس الخزانة)، ولا تقل عن حد يُقرأ
  const rowH = Math.round(Math.max(124, Math.min(200, (area.h - 168) / Math.max(3, shelves.length) - 8)));
  const bookH = rowH - 60;
  const home = (b: ShelfBook) => (shelves.some((s) => s.id === b.shelfId) ? b.shelfId : shelves[0]?.id);
  const pulled = books.find((b) => b.id === selectedId);
  const pulledW = Math.round(Math.max(170, Math.min(NOTEBOOK_W, area.w - 40, (area.h - 250) * BOOK_RATIO)));
  const ink = inkOn(caseColor);
  const phone = area.w > 0 && area.w < 600;
  const nextName = () => `رف ${String(shelves.length + 1).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])}`;

  return (
    <div ref={root} dir="rtl" className="relative w-full h-full overflow-hidden">
      {phone ? (
        <FlowCabinet w={area.w} h={area.h} books={books} shelves={shelves} home={home} hiddenId={selectedId} page={page} onPage={setPage}
          onPick={onSelect} onShelves={onShelves} onAdd={onAdd} newShelf={() => { onShelves([...shelves, { id: `s_${Date.now()}`, name: nextName() }]); setPage(Math.floor(shelves.length / 5)); }}
          vases={vases} onVase={onVase} bookProps={bookProps} />
      ) : (
      <div className="h-full overflow-y-auto px-3 pt-16 pb-20">
        <div className="mx-auto w-full max-w-[760px] flex flex-col gap-2">
          <div className="flex items-center justify-start px-1 gap-3 font-alexandria text-[12px] text-[#4A4742] dark:text-[#CFC8BA]">
            {painting && <Swatches label="لون الخزانة" colors={CASE_COLORS} value={caseColor} onPick={onCaseColor} />}
            <button type="button" aria-expanded={painting} onClick={() => setPainting((p) => !p)} className="cursor-pointer">لون الخزانة</button>
            <button type="button" onClick={() => onShelves([...shelves, { id: `s_${Date.now()}`, name: nextName() }])} className="cursor-pointer">رف جديد</button>
          </div>

          {shelves.map((shelf, row) => {
            const here = books.filter((b) => home(b) === shelf.id);
            return (
              <section key={shelf.id} aria-label={shelf.name} className="relative flex flex-col rounded-lg overflow-hidden" style={{ height: rowH, backgroundColor: caseColor, boxShadow: 'inset 0 8px 14px -8px rgba(30,20,10,.3)' }}>
                <div className="h-8 shrink-0 flex items-center gap-2 px-3 font-alexandria" style={{ color: ink }}>
                  <input aria-label="اسم الرف" value={shelf.name} onChange={(e) => onShelves(shelves.map((s) => (s.id === shelf.id ? { ...s, name: e.target.value } : s)))}
                    className="min-w-0 flex-1 bg-transparent text-[13px] font-bold focus:outline-none" />
                  <button type="button" aria-label={`دفتر جديد في ${shelf.name}`} title="دفتر جديد" onClick={() => onAdd(shelf.id)} className="w-7 h-7 grid place-items-center cursor-pointer"><Plus size={15} /></button>
                  {here.length === 0 && shelves.length > 1 && (
                    <button type="button" aria-label={`إزالة ${shelf.name}`} title="إزالة الرف" onClick={() => onShelves(shelves.filter((s) => s.id !== shelf.id))} className="w-7 h-7 grid place-items-center cursor-pointer"><X size={14} /></button>
                  )}
                </div>
                {/* سطح الرف كما يُرى من أعلى قليلًا */}
                <div aria-hidden="true" className="absolute inset-x-0 bottom-3 h-7" style={{ clipPath: 'polygon(14px 0, calc(100% - 14px) 0, 100% 100%, 0 100%)', background: `linear-gradient(180deg, color-mix(in srgb, ${caseColor} 66%, #000), color-mix(in srgb, ${caseColor} 92%, #000))` }} />
                <div className="relative flex-1 min-h-0 flex items-end gap-[5px] px-3 pb-1.5 overflow-x-auto overflow-y-hidden" style={{ scrollbarWidth: 'none' }}>
                  {here.map((book, i) => {
                    const at = here.findIndex((b) => b.id === nearId);
                    return (
                      <StandingBook key={book.id} book={book} h={Math.round(bookH * tall(book.id))} near={at < 0 ? 9 : Math.abs(at - i)} hidden={book.id === selectedId}
                        onPick={() => onSelect(book.id)} onNear={(on) => setNearId((cur) => (on ? book.id : cur === book.id ? null : cur))} extra={bookProps?.(book.id)} />
                    );
                  })}
                  <div className="ms-auto shrink-0 flex items-end ps-2">
                    {vases.map((v, i) => (i % shelves.length === row ? <FlowVase key={v.name} vase={v} index={i} h={bookH} onOpen={() => onVase?.(v)} /> : null))}
                  </div>
                </div>
                <div aria-hidden="true" className="h-3 shrink-0" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${caseColor} 80%, #000), color-mix(in srgb, ${caseColor} 62%, #000))` }} />
              </section>
            );
          })}
        </div>
      </div>
      )}

      {pulled && area.h > 0 && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 px-3 bg-[#F5F3EC]/95 dark:bg-[#141311]/95"
          onClick={(e) => { if (e.target === e.currentTarget) onSelect(null); }}>
          <div key={pulled.id} className="cursor-pointer" onClick={(e) => { if (!(e.target as HTMLElement).closest('button,input')) onOpen(pulled.id); }}>
            <Pulled book={pulled} width={pulledW}>{renderCover(pulled.id)}</Pulled>
          </div>
          <Swatches label="لون الدفتر" colors={BOOK_COLORS} value={pulled.color || DEFAULT_COVER} onPick={(c) => onColor(pulled.id, c)} />
          <div className="flex items-center gap-4 font-alexandria text-[13px] text-[#4A4742] dark:text-[#CFC8BA]">
            <label className="flex items-center gap-1">
              الرف
              <select value={home(pulled)} onChange={(e) => onMove(pulled.id, e.target.value)} className="bg-transparent font-bold cursor-pointer">
                {shelves.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => onSelect(null)} className="cursor-pointer">إرجاع إلى الرف</button>
          </div>
        </div>
      )}
    </div>
  );
}
