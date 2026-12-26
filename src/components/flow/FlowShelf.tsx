/**
 * ذكر فلو: دفاتر على رفوف الخزانة. النقر على كعب يسحب الدفتر ويلفه فيظهر غلافه، والنقر على الغلاف يفتحه.
 * يُخصَّص لون كل دفتر.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Vase } from './FlowVase';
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
const BOOK_COLORS = [DEFAULT_COVER, '#fbfaf7', '#1c1c1c', '#5a1a22', '#1f3a5f', '#24503c', '#8a5a2b', '#b9848c', '#6b6478', '#d8ccb4'];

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

export function FlowShelf({ books, shelves, selectedId, onSelect, onOpen, onColor, onMove, renderCover, bookProps, vases = [], onVase, reading }: {
  /** دفتر مفتوح الآن: يختفي المسحوب من خلفه */
  reading?: boolean;
  /** فازات الورد، تتوزع على الرفوف */
  vases?: Vase[];
  onVase?: (vase: Vase) => void;
  books: ShelfBook[];
  shelves: Shelf[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onColor: (id: string, color: string) => void;
  onMove: (bookId: string, shelfId: string) => void;
  renderCover: (id: string) => React.ReactNode;
  bookProps?: (id: string) => React.HTMLAttributes<HTMLElement>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0, screenW: 0, screenH: 0 });
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => setArea({ w: el.clientWidth, h: el.clientHeight, screenW: window.innerWidth, screenH: window.innerHeight });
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

  const home = (b: ShelfBook) => (shelves.some((s) => s.id === b.shelfId) ? b.shelfId : shelves[0]?.id);
  const pulled = books.find((b) => b.id === selectedId);
  const pulledW = Math.round(Math.max(170, Math.min(NOTEBOOK_W, area.w - 40, (area.h - 250) * BOOK_RATIO)));

  return (
    <div ref={root} dir="rtl" className="relative w-full h-full overflow-hidden">
      {area.screenH > 0 && (
        <FlowCabinet w={area.screenW} h={area.screenH} books={books} shelves={shelves} home={home} hiddenId={selectedId} page={page} onPage={setPage}
          onPick={onSelect} vases={vases} onVase={onVase} bookProps={bookProps} />
      )}

      {pulled && !reading && area.h > 0 && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 px-3 landscape:md:right-[29%]"
          onClick={(e) => { if (e.target === e.currentTarget) onSelect(null); }}>
          <div key={pulled.id} className="cursor-pointer" onClick={(e) => { if (!(e.target as HTMLElement).closest('button,input')) onOpen(pulled.id); }}>
            <Pulled book={pulled} width={pulledW}>{renderCover(pulled.id)}</Pulled>
          </div>
          <Swatches label="لون الدفتر" colors={BOOK_COLORS} value={pulled.color || DEFAULT_COVER} onPick={(c) => onColor(pulled.id, c)} />
          <div className="max-md:hidden flex items-center gap-4 font-alexandria text-[13px] text-[#4A4742] dark:text-[#CFC8BA]">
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
