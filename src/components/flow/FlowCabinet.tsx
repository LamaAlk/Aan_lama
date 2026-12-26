/**
 * ذكر فلو: مكتبة بسيطة بالأبيض والرمادي تملأ الشاشة، والدفاتر الرسمية واقفة متساوية.
 * بالطول (الجوال): أربعة رفوف على الشاشة كلها. بالعرض (الايباد والكمبيوتر): مساحة خالية يُفتح فيها الدفتر،
 * وعن يمينه المكتبة بخمسة رفوف.
 */
import React from 'react';
import { DEFAULT_COVER, inkOn } from './FlowLayers';
import type { Shelf, ShelfBook } from './FlowShelf';

/** موضع المكتبة في العرض الواسع */
const BOARD = { iw: 1536, ih: 1024, x0: 1096, x1: 1512, y0: 116, y1: 894 };
const WALL = '#f5f5f4', SHELF = '#d6d6d4', SHELF_LIGHT = '#e9e9e7';
const FRAME = 8, BOARD_H = 7;

export function FlowCabinet({ w, h, books, shelves, home, hiddenId, page, onPage, onPick, bookProps }: {
  w: number;
  h: number;
  books: ShelfBook[];
  shelves: Shelf[];
  home: (b: ShelfBook) => string | undefined;
  hiddenId: string | null;
  page: number;
  onPage: (page: number) => void;
  onPick: (id: string) => void;
  bookProps?: (id: string) => React.HTMLAttributes<HTMLElement>;
}) {
  const wide = w > h;
  const sx = w / BOARD.iw, sy = h / BOARD.ih;
  // على الجوال تبدأ الرفوف تحت الشريط العلوي وتنتهي فوق السفلي، والخلفية ممتدة خلفهما
  const box = wide
    ? { x: BOARD.x0 * sx, y: BOARD.y0 * sy, w: (BOARD.x1 - BOARD.x0) * sx, h: (BOARD.y1 - BOARD.y0) * sy, top: BOARD.y0 * sy + FRAME, bottom: BOARD.y1 * sy - FRAME }
    : { x: 0, y: 0, w, h, top: 66, bottom: h - 76 };
  const count = wide ? 5 : 4;
  const pitch = (box.bottom - box.top) / count;
  const pages = Math.max(1, Math.ceil(shelves.length / count));
  const at = Math.min(page, pages - 1);
  const left = box.x + FRAME, right = box.x + box.w - FRAME;

  const rows = Array.from({ length: count }, (_, row) => {
    const shelf = shelves[at * count + row];
    const yb = box.top + pitch * (row + 1) - BOARD_H - 14; // سطح الرف، وتحته اللوح
    const room = pitch - BOARD_H - 22;
    const here = shelf ? books.filter((b) => home(b) === shelf.id) : [];
    const t = Math.min(26, (right - left - 16) / (here.length || 1) - 2), H = room * 0.86;
    let x = right - 8;
    const placed = here.map((book) => {
      const x1 = x, x0 = x1 - t;
      x = x0 - 2;
      return { book, x0, x1, H };
    });
    return { row, yb, placed };
  });

  return (
    <div dir="rtl" className="aan-cabinet fixed inset-0 select-none" style={{ background: wide ? '#ececeb' : WALL }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 font-alexandria font-bold">
        <defs>
          <linearGradient id="cab-round" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity=".14" />
            <stop offset=".3" stopColor="#fff" stopOpacity=".07" />
            <stop offset=".7" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".16" />
          </linearGradient>
          <linearGradient id="cab-edge-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity=".24" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cab-edge-bottom" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity=".24" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} fill={WALL} />
        {rows.map(({ row, yb, placed }) => {
          const under = yb + BOARD_H;
          return (
            <g key={row}>
              {placed.map(({ book, x0, x1, H }) => {
                if (book.id === hiddenId) return null;
                const color = book.color || DEFAULT_COVER, ink = inkOn(color), t = x1 - x0, yt = yb - H;
                const size = Math.max(7, Math.min(11.5, t * 0.46));
                const max = Math.max(3, Math.floor((H * 0.82) / (size * 0.48)));
                const name = book.name.length > max ? `${book.name.slice(0, max - 1)}…` : book.name;
                const extra = bookProps?.(book.id) as React.SVGProps<SVGGElement> | undefined;
                return (
                  <g key={book.id} {...extra} role="button" tabIndex={0} aria-label={`دفتر ${book.name}`} className="cursor-pointer focus:outline-none"
                    onClick={() => onPick(book.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(book.id); } }}>
                    <title>{book.name}</title>
                    <rect x={x0} y={yt} width={t} height={H} rx="1.5" fill={color} />
                    <rect x={x0} y={yt} width={t} height={H} rx="1.5" fill="url(#cab-round)" />
                    {[0.06, 0.085, 0.905, 0.93].map((p) => <rect key={p} x={x0} y={yt + H * p} width={t} height="1" fill={ink} opacity=".4" />)}
                    <text x={(x0 + x1) / 2} y={yt + H / 2} fill={ink} fontSize={size} textAnchor="middle" dominantBaseline="central"
                      transform={`rotate(-90 ${(x0 + x1) / 2} ${yt + H / 2})`}>{name}</text>
                  </g>
                );
              })}
              {/* لوح الرف */}
              <rect x={box.x} y={yb} width={box.w} height={BOARD_H} fill={SHELF} />
              <rect x={box.x} y={yb} width={box.w} height="2" fill={SHELF_LIGHT} />
              <rect x={box.x} y={under} width={box.w} height="4" fill="#000" opacity=".06" />
            </g>
          );
        })}
        {/* الطرف العلوي والسفلي أغمق، خلف الشريطين */}
        <rect x="0" y="0" width={w} height="120" fill="url(#cab-edge-top)" pointerEvents="none" />
        <rect x="0" y={h - 120} width={w} height="120" fill="url(#cab-edge-bottom)" pointerEvents="none" />
      </svg>

      {pages > 1 && (
        <div className="absolute flex items-center justify-center gap-4" style={{ top: box.bottom - 10, left: box.x, width: box.w }}>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" aria-label={`خزانة ${i + 1}`} aria-pressed={i === at} onClick={() => onPage(i)} className="w-3 h-3 rounded-full bg-[#555555] opacity-35 aria-pressed:opacity-100 cursor-pointer" />
          ))}
        </div>
      )}
    </div>
  );
}
