/**
 * ذكر فلو: مكتبة ليلية تملأ الشاشة، رفوف خشب مرئية من الأمام وتحت كل رف خيط إنارة، والدفاتر واقفة نحيفة جدًا.
 * بالطول (الجوال): أربعة رفوف على الشاشة كلها. بالعرض (الايباد والكمبيوتر): لوح خشب كالطاولة يُفتح عليه الدفتر،
 * وعن يمينه المكتبة بخمسة رفوف.
 */
import React from 'react';
import { DEFAULT_COVER, inkOn } from './FlowLayers';
import type { Shelf, ShelfBook } from './FlowShelf';
import board from '../../assets/flow/board.webp';

/** موضع المكتبة على صورة اللوح (تغطي الخزانة المرسومة فيها) */
const BOARD = { iw: 1536, ih: 1024, x0: 1096, x1: 1512, y0: 116, y1: 894 };
const WALL = '#41211f', WOOD = '#83452a', WOOD_LIGHT = '#a2603c';
const FRAME = 8, BOARD_H = 11;

const seed = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);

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
    const yb = box.top + pitch * (row + 1) - BOARD_H - 14; // سطح الرف، وتحته اللوح ثم الإنارة
    const room = pitch - BOARD_H - 22;
    const here = shelf ? books.filter((b) => home(b) === shelf.id) : [];
    const thick = here.map((b) => 19 + Math.min(7, Math.floor(b.count / 3)));
    const fit = Math.min(1, (right - left - 16) / (thick.reduce((a, t) => a + t + 1, 0) || 1));
    let x = right - 8;
    const placed = here.map((book, i) => {
      const t = thick[i] * fit, H = room * (0.76 + (seed(book.id) % 7) * 0.03);
      const x1 = x, x0 = x1 - t;
      x = x0 - 1;
      // آخر دفتر في الرف يميل على جاره
      return { book, x0, x1, H, lean: here.length > 2 && i === here.length - 1 ? -8 : 0 };
    });
    return { row, yb, placed };
  });

  const bulbs = Math.max(3, Math.floor((right - left) / 38));

  return (
    <div dir="rtl" className="aan-cabinet fixed inset-0 select-none" style={wide ? { backgroundImage: `url(${board})`, backgroundSize: '100% 100%' } : { background: WALL }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 font-alexandria font-bold">
        <defs>
          <linearGradient id="cab-round" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity=".32" />
            <stop offset=".3" stopColor="#fff" stopOpacity=".14" />
            <stop offset=".7" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".34" />
          </linearGradient>
          <radialGradient id="cab-glow">
            <stop offset="0" stopColor="#ffd98a" stopOpacity=".75" />
            <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} fill={WALL} />
        {rows.map(({ row, yb, placed }) => {
          const under = yb + BOARD_H, step = (right - left) / bulbs;
          return (
            <g key={row}>
              {placed.map(({ book, x0, x1, H, lean }) => {
                if (book.id === hiddenId) return null;
                const color = book.color || DEFAULT_COVER, ink = inkOn(color), t = x1 - x0, yt = yb - H;
                const size = Math.max(7, Math.min(11.5, t * 0.46));
                const max = Math.max(3, Math.floor((H * 0.74) / (size * 0.52)));
                const name = book.name.length > max ? `${book.name.slice(0, max - 1)}…` : book.name;
                const extra = bookProps?.(book.id) as React.SVGProps<SVGGElement> | undefined;
                return (
                  <g key={book.id} {...extra} role="button" tabIndex={0} aria-label={`دفتر ${book.name}`} className="cursor-pointer focus:outline-none"
                    transform={lean ? `rotate(${-lean} ${x1} ${yb})` : undefined}
                    onClick={() => onPick(book.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(book.id); } }}>
                    <title>{book.name}</title>
                    <rect x={x0} y={yt} width={t} height={H} rx="1.5" fill={color} />
                    <rect x={x0} y={yt} width={t} height={H} rx="1.5" fill="url(#cab-round)" />
                    {[0.07, 0.91].map((p) => <rect key={p} x={x0} y={yt + H * p} width={t} height="1.5" fill={ink} opacity=".35" />)}
                    <text x={(x0 + x1) / 2} y={yt + H / 2} fill={ink} fontSize={size} textAnchor="middle" dominantBaseline="central"
                      transform={`rotate(-90 ${(x0 + x1) / 2} ${yt + H / 2})`}>{name}</text>
                  </g>
                );
              })}
              {/* لوح الرف */}
              <rect x={box.x} y={yb} width={box.w} height={BOARD_H} fill={WOOD} />
              <rect x={box.x} y={yb} width={box.w} height="2" fill={WOOD_LIGHT} />
              <rect x={box.x} y={under} width={box.w} height="5" fill="#000" opacity=".3" />
              {/* خيط الإنارة */}
              <path d={`M${left} ${under + 3}${Array.from({ length: bulbs }, (_, i) => `Q${left + step * (i + 0.5)} ${under + 12} ${left + step * (i + 1)} ${under + 3}`).join('')}`} fill="none" stroke="#c9a46a" strokeOpacity=".45" />
              {Array.from({ length: bulbs }, (_, i) => (
                <g key={i} pointerEvents="none">
                  <circle cx={left + step * (i + 0.5)} cy={under + 9} r="10" fill="url(#cab-glow)" />
                  <circle cx={left + step * (i + 0.5)} cy={under + 9} r="2.2" fill="#ffe7ab" />
                </g>
              ))}
            </g>
          );
        })}
        {/* إطار المكتبة الخشبي */}
        <rect x={box.x + FRAME / 2} y={box.y + FRAME / 2} width={box.w - FRAME} height={box.h - FRAME} rx="4" fill="none" stroke={WOOD} strokeWidth={FRAME} />
      </svg>

      {pages > 1 && (
        <div className="absolute flex items-center justify-center gap-4" style={{ top: box.bottom - 10, left: box.x, width: box.w }}>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" aria-label={`خزانة ${i + 1}`} aria-pressed={i === at} onClick={() => onPage(i)} className="w-3 h-3 rounded-full bg-[#F1E4D3] opacity-35 aria-pressed:opacity-100 cursor-pointer" />
          ))}
        </div>
      )}
    </div>
  );
}
