/**
 * ذكر فلو: الدفاتر واقفة على رف بكعوبها، والمختار يُسحب منه ويلتف فيظهر غلافه.
 * النقر على كعب يختاره، وعلى الغلاف المختار يفتحه؛ والتنقل أيضًا بالأسهم والسحب والعجلة.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BOOK_RATIO, NOTEBOOK_W, DEFAULT_COVER, coverBackground, inkOn } from './FlowLayers';

const COLORS = ['#1c1c1c', '#5a1a22', '#1f3a5f', '#24503c', '#8a5a2b', '#b9848c', '#6b6478', '#d8ccb4'];
const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const GAP = 6;

export interface ShelfBook {
  id: string;
  name: string;
  color?: string;
}

export function FlowShelf({ books, selectedId, onSelect, onOpen, onColor, renderCover, bookProps }: {
  books: ShelfBook[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  onColor: (id: string, color: string) => void;
  renderCover: (id: string) => React.ReactNode;
  bookProps?: (id: string) => React.HTMLAttributes<HTMLDivElement>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const at = Math.max(0, books.findIndex((b) => b.id === selectedId));
  const go = (to: number) => { const b = books[Math.max(0, Math.min(books.length - 1, to))]; if (b) onSelect(b.id); };
  // ٢٤٠: الشريطان العلوي والسفلي والألوان والعداد
  const h = Math.round(Math.max(200, Math.min(NOTEBOOK_W / BOOK_RATIO, area.h - 240, (area.w - 96) / BOOK_RATIO)));
  const w = Math.round(h * BOOK_RATIO);
  const t = Math.round(h * 0.13);

  const swipe = useRef<{ x: number; at: number } | null>(null);
  const swiped = useRef(false);
  const wheel = useRef(0);
  const selected = books[at];

  return (
    <div
      ref={root}
      tabIndex={0}
      aria-label="رف الدفاتر"
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('input')) return;
        if (e.key === 'ArrowLeft') go(at + 1);
        if (e.key === 'ArrowRight') go(at - 1);
        if (e.key === 'Enter' && e.target === e.currentTarget && selected) onOpen(selected.id);
      }}
      onWheel={(e) => {
        wheel.current += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY;
        if (Math.abs(wheel.current) >= 80) { go(at + Math.sign(wheel.current)); wheel.current = 0; }
      }}
      className="relative w-full h-full flex flex-col items-center justify-center gap-4 overflow-hidden focus:outline-none"
    >
      {area.h > 0 && (
        <>
          <div
            className="relative w-full shrink-0"
            style={{ height: h + 40, touchAction: 'pan-y' }}
            onPointerDown={(e) => { swiped.current = false; swipe.current = (e.target as HTMLElement).closest('button,input') ? null : { x: e.clientX, at }; }}
            onPointerMove={(e) => {
              const s = swipe.current;
              if (!s) return;
              const dx = e.clientX - s.x;
              if (Math.abs(dx) < 12) return;
              swiped.current = true;
              // عربي: السحب إلى اليمين يأتي بالتالي
              go(s.at + Math.round(dx / (t + GAP)));
            }}
            onPointerUp={() => { swipe.current = null; }}
            onPointerLeave={() => { swipe.current = null; }}
            onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.stopPropagation(); } }}
          >
            {/* لوح الرف */}
            <div aria-hidden="true" className="absolute inset-x-0 bg-gradient-to-b from-[#d9d2c3] to-[#b7ae9b] dark:from-[#3a352d] dark:to-[#26231e]" style={{ top: h + 16, height: 14, boxShadow: '0 12px 18px -8px rgba(30,24,14,.35)' }} />
            {books.map((book, i) => {
              const out = i === at;
              const color = book.color || DEFAULT_COVER;
              // من اليمين إلى اليسار: الأعلى رقمًا يقف يسارًا
              const x = -(i - at) * (t + GAP) - Math.sign(i - at) * ((w - t) / 2 + GAP);
              if (Math.abs(x) > area.w / 2 + w) return null;
              return (
                <div
                  key={book.id}
                  {...bookProps?.(book.id)}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button,input')) return;
                    if (out) onOpen(book.id); else onSelect(book.id);
                  }}
                  className="absolute top-4 cursor-pointer select-none transition-transform duration-500 ease-out motion-reduce:transition-none"
                  style={{ left: '50%', marginLeft: -(out ? w : t) / 2, width: out ? w : t, height: h, transform: `translateX(${x}px)`, perspective: 1800, zIndex: out ? 2 : 1 }}
                >
                  <div
                    className="relative w-full h-full transition-transform duration-700 ease-out motion-reduce:transition-none"
                    style={{ transformStyle: 'preserve-3d', transform: out ? `translateZ(${-t / 2}px) rotateY(90deg)` : `translateZ(${-w / 2}px) rotateY(0deg)` }}
                  >
                    {/* الكعب */}
                    <div
                      role="button"
                      tabIndex={out ? -1 : 0}
                      aria-label={`دفتر ${book.name}`}
                      aria-hidden={out}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onSelect(book.id); } }}
                      className="absolute top-0 h-full flex items-center justify-center overflow-hidden font-alexandria font-bold"
                      style={{ width: t, left: '50%', marginLeft: -t / 2, transform: `translateZ(${w / 2}px)`, backfaceVisibility: 'hidden', borderRadius: 5, color: inkOn(color), ...coverBackground(color, 90) }}
                    >
                      {['7%', '13%', '85%', '91%'].map((top) => (
                        <span key={top} aria-hidden="true" className="absolute inset-x-0" style={{ top, height: 5, background: 'linear-gradient(180deg,rgba(255,255,255,.28),rgba(0,0,0,.45))' }} />
                      ))}
                      <span className="truncate" style={{ writingMode: 'vertical-rl', maxHeight: '66%', fontSize: Math.max(13, Math.round(t * 0.34)) }}>{book.name}</span>
                    </div>
                    {/* الغلاف */}
                    <div
                      className="absolute top-0 h-full"
                      ref={(el) => { el?.toggleAttribute('inert', !out); }} // الغلاف المطوي لا يُركَّز عليه
                      style={{ width: w, left: '50%', marginLeft: -w / 2, transform: `rotateY(-90deg) translateZ(${t / 2}px)`, backfaceVisibility: 'hidden', filter: 'drop-shadow(0 18px 18px rgba(20,16,10,.35))' }}
                    >
                      {renderCover(book.id)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selected && (
            <div dir="rtl" className="relative flex flex-col items-center gap-2 font-alexandria text-[#4A4742] dark:text-[#CFC8BA]">
              <div className="flex items-center gap-2" style={{ fontSize: 13 }}>
                <button type="button" aria-label="الدفتر السابق" disabled={at === 0} onClick={() => go(at - 1)} className="w-11 h-9 grid place-items-center cursor-pointer disabled:opacity-25"><ChevronRight size={20} /></button>
                <span className="min-w-[60px] text-center tabular-nums">{toAr(at + 1)} / {toAr(books.length)}</span>
                <button type="button" aria-label="الدفتر التالي" disabled={at >= books.length - 1} onClick={() => go(at + 1)} className="w-11 h-9 grid place-items-center cursor-pointer disabled:opacity-25"><ChevronLeft size={20} /></button>
              </div>
              <div role="group" aria-label="لون الدفتر" className="flex items-center gap-2 flex-wrap justify-center px-3">
                {COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`لون ${c}`} aria-pressed={(selected.color || DEFAULT_COVER) === c} onClick={() => onColor(selected.id, c)}
                    className="w-6 h-6 rounded-full cursor-pointer aria-pressed:scale-125 transition-transform" style={{ backgroundColor: c }} />
                ))}
                <label title="لون آخر" className="relative w-6 h-6 rounded-full cursor-pointer overflow-hidden" style={{ background: 'conic-gradient(#e5484d,#f5a524,#46a758,#0090ff,#8e4ec6,#e5484d)' }}>
                  <input type="color" aria-label="لون آخر" value={selected.color || DEFAULT_COVER} onChange={(e) => onColor(selected.id, e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
