/**
 * ذكر فلو: مكتبة بسيطة بالأبيض والرمادي تملأ الشاشة، والدفاتر الرسمية واقفة متساوية ووجوهها إلى الأمام.
 * بالطول (الجوال): أربعة رفوف على الشاشة كلها. بالعرض (الايباد والكمبيوتر): مساحة خالية يُفتح فيها الدفتر،
 * وعن يمينه المكتبة بخمسة رفوف.
 */
import React, { useRef, useState } from 'react';
import { BOOK_RATIO, DEFAULT_COVER, inkOn } from './FlowLayers';
import { COVER_RELIEF, LEATHERS } from './FlowLeather';
import { JuzShelf } from './JuzShelf';
import leatherGrain from '../../assets/flow/leather-grain.webp';
import type { Shelf, ShelfBook } from './FlowShelf';

/** موضع المكتبة في العرض الواسع */
const BOARD = { iw: 1536, ih: 1024, x0: 1096, x1: 1512, y0: 116, y1: 894 };
const WALL = '#f5f5f4', SHELF = '#d6d6d4', SHELF_LIGHT = '#e9e9e7';
const FRAME = 8, BOARD_H = 7;

/** عنوان الغلاف على ثلاثة أسطر على الأكثر */
function wrap(name: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const last = lines.length - 1;
    if (last >= 0 && `${lines[last]} ${word}`.length <= max) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  const out = lines.slice(0, 3).map((l) => (l.length > max ? `${l.slice(0, max - 1)}…` : l));
  if (lines.length > 3) out[2] = `${out[2].replace(/…$/, '').slice(0, max - 1)}…`;
  return out;
}

export function FlowCabinet({ w, h, books, shelves, home, hiddenId, page, onPage, onPick, onHold, bookProps, onOpenPage }: {
  w: number;
  h: number;
  books: ShelfBook[];
  shelves: Shelf[];
  home: (b: ShelfBook) => string | undefined;
  hiddenId: string | null;
  page: number;
  onPage: (page: number) => void;
  onPick: (id: string) => void;
  /** ضغط مطول أو زر الفأرة الأيمن */
  onHold: (id: string) => void;
  bookProps?: (id: string) => React.HTMLAttributes<HTMLElement>;
  /** به يظهر رف الأجزاء في الرف الثاني */
  onOpenPage?: (page: number) => void;
}) {
  const timer = useRef(0), held = useRef(false);
  const letGo = () => window.clearTimeout(timer.current);
  const wide = w > h;
  /** سحب رف الدفاتر جانبيًا إذا لم تتسع لها الشاشة بطول الرف */
  const [scroll, setScroll] = useState<Record<number, number>>({});
  const drag = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  const sx = w / BOARD.iw, sy = h / BOARD.ih;
  // على الجوال تبدأ الرفوف تحت الشريط العلوي وتنتهي فوق السفلي، والخلفية ممتدة خلفهما
  const box = wide
    ? { x: BOARD.x0 * sx, y: BOARD.y0 * sy, w: (BOARD.x1 - BOARD.x0) * sx, h: (BOARD.y1 - BOARD.y0) * sy, top: BOARD.y0 * sy + FRAME, bottom: BOARD.y1 * sy - FRAME }
    : { x: 0, y: 0, w, h, top: 66, bottom: h - 76 };
  const count = wide ? 5 : 4;
  const pitch = (box.bottom - box.top) / count;
  // الرف الثاني للأجزاء الثلاثين، ورفوف الدفاتر من حوله
  const juz = onOpenPage ? 1 : -1;
  const pages = Math.max(1, Math.ceil((shelves.length + (onOpenPage ? 1 : 0)) / count));
  const at = Math.min(page, pages - 1);
  const left = box.x + FRAME, right = box.x + box.w - FRAME;

  const rows = Array.from({ length: count }, (_, row) => {
    const slot = at * count + row;
    const shelf = slot === juz ? undefined : shelves[juz >= 0 && slot > juz ? slot - 1 : slot];
    const yb = box.top + pitch * (row + 1) - BOARD_H - 14; // سطح الرف، وتحته اللوح
    const room = pitch - BOARD_H - 22;
    const here = shelf ? books.filter((b) => home(b) === shelf.id) : [];
    // الدفتر بطول الرف كله، وما زاد عن العرض يُسحب
    const gap = 10, H = room, t = H * BOOK_RATIO;
    let x = right - 8;
    const placed = here.map((book) => {
      const x1 = x, x0 = x1 - t;
      x = x0 - gap;
      return { book, x0, x1, H };
    });
    const over = Math.max(0, left + 8 - (x + gap));
    return { row, yb, placed, over };
  });

  return (
    <div dir="rtl" className="aan-cabinet fixed inset-0 select-none" style={{ background: wide ? '#ececeb' : WALL }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 font-tajawal font-bold">
        <defs>
          <pattern id="cab-pages" width="4" height="2.5" patternUnits="userSpaceOnUse">
            <rect width="4" height="2.5" fill="#efebe2" />
            <rect y="1.5" width="4" height="1" fill="#b9b3a6" />
          </pattern>
          <pattern id="cab-leather" width="60" height="60" patternUnits="userSpaceOnUse">
            <image href={leatherGrain} width="60" height="60" opacity=".18" />
          </pattern>
          {Object.entries(LEATHERS).map(([hex, l]) => (
            <pattern key={hex} id={`cab-skin-${hex.slice(1)}`} width="1" height="1" patternContentUnits="objectBoundingBox">
              <image href={l.img} width="1" height="1" preserveAspectRatio="none" />
              <image href={COVER_RELIEF.slice(4, -1)} opacity={l.light ? 0.6 : 1} width="1" height="1" preserveAspectRatio="none" />
            </pattern>
          ))}
          <linearGradient id="cab-light" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".13" />
            <stop offset=".42" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".32" />
          </linearGradient>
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
        {rows.map(({ row, yb, placed, over }) => {
          const off = Math.min(over, scroll[row] || 0);
          const under = yb + BOARD_H;
          return (
            <g key={row}>
              <g transform={`translate(${off} 0)`} style={{ touchAction: over ? 'none' : undefined }}
                onPointerDown={(e) => { drag.current = { x: e.clientX, at: off, moved: false }; }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (!d || !over || !e.buttons || Math.abs(e.clientX - d.x) <= 6) return;
                  d.moved = true; letGo();
                  setScroll((all) => ({ ...all, [row]: Math.max(0, Math.min(over, d.at + e.clientX - d.x)) }));
                }}>
              {placed.map(({ book, x0, x1, H }) => {
                if (book.id === hiddenId) return null;
                const color = book.color || DEFAULT_COVER, ink = inkOn(color), t = x1 - x0, yt = yb - H;
                // سمك الورق يظهر يسارًا وأعلى، والكعب شريط يمينًا، والعنوان وسط الغلاف
                const d = Math.max(2, t * 0.06), spine = t * 0.13, fw = t - d, cx = x0 + d + (fw - spine) / 2;
                const size = Math.max(7, Math.min(15, t * 0.15));
                const lines = wrap(book.name, Math.max(4, Math.floor((fw - spine - 4) / (size * 0.5))));
                const extra = bookProps?.(book.id) as React.SVGProps<SVGGElement> | undefined;
                return (
                  <g key={book.id} {...extra} role="button" tabIndex={0} aria-label={`دفتر ${book.name}`} className="cursor-pointer focus:outline-none"
                    onPointerDown={() => { held.current = false; letGo(); timer.current = window.setTimeout(() => { held.current = true; onHold(book.id); }, 500); }}
                    onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo}
                    onContextMenu={(e) => { e.preventDefault(); letGo(); held.current = true; onHold(book.id); }}
                    onClick={() => { if (!held.current && !drag.current?.moved) onPick(book.id); held.current = false; }} style={{ WebkitTouchCallout: 'none', userSelect: 'none' }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(book.id); } }}>
                    <title>{book.name}</title>
                    <rect x={x0 + 1} y={yb - 4} width={t} height="6" rx="3" fill="#000" opacity=".16" />
                    <rect x={x0} y={yt} width={fw} height={H - d} rx="3" fill={color} />
                    <rect x={x0 + 1} y={yt + 1} width={fw - 1} height={H - d - 1} fill="url(#cab-pages)" />
                    <rect x={x0 + d} y={yt + d} width={fw} height={H - d} rx="4" fill={color} />
                    <rect x={x0 + d} y={yt + d} width={fw} height={H - d} rx="4" fill={LEATHERS[color] ? `url(#cab-skin-${color.slice(1)})` : 'url(#cab-leather)'} />
                    <rect x={x0 + d} y={yt + d} width={fw} height={H - d} rx="4" fill="url(#cab-light)" />
                    <rect x={x0 + t - spine} y={yt + d} width={spine} height={H - d} rx="3" fill="url(#cab-round)" />
                    <rect x={x0 + t - spine} y={yt + d} width="1" height={H - d} fill="#000" opacity=".3" />
                    {lines.map((line, i) => (
                      <text key={i} x={cx} y={yt + H * 0.45 + (i - (lines.length - 1) / 2) * size * 1.5} fill={ink} fontSize={size} textAnchor="middle" dominantBaseline="central">{line}</text>
                    ))}
                  </g>
                );
              })}
              </g>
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

      {onOpenPage && at === 0 && (() => {
        const room = pitch - BOARD_H - 22;
        const height = Math.round(room);
        return <JuzShelf left={left} width={right - left} bottom={box.top + pitch * 2 - BOARD_H - 14} height={height} screenW={w} onOpenPage={onOpenPage} />;
      })()}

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
