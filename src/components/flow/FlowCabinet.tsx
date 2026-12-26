/**
 * ذكر فلو على الجوال: خزانة خشبية بخمسة رفوف تملأ الشاشة، والدفاتر مرسومة بمنظور الصورة نفسها.
 * العين أعلى الخزانة وفي منتصفها: كلما نزل الرف ظهر من أعلى الدفتر أكثر،
 * وكلما بعد الدفتر عن الوسط ظهر جانبه المواجه للوسط.
 */
import React from 'react';
import { Plus, X } from 'lucide-react';
import { FlowVase, type Vase } from './FlowVase';
import { DEFAULT_COVER, inkOn } from './FlowLayers';
import type { Shelf, ShelfBook } from './FlowShelf';
import cabinet from '../../assets/flow/cabinet.webp';

/** قياسات الصورة (٨٥٢×١٨٤٦): سقف كل خانة، وحافة سطح رفها، وعمق السطح الظاهر */
const IW = 852, IH = 1846, EYE = -270;
const ROWS = [
  { top: 207, front: 434, depth: 17 },
  { top: 456, front: 725, depth: 26 },
  { top: 746, front: 1006, depth: 32 },
  { top: 1027, front: 1300, depth: 38 },
  { top: 1320, front: 1597, depth: 38 },
];
const LEFT = 20, RIGHT = 832;
/** موضع الكعب وظهر الدفتر من عمق الرف، ومقدار انضمام العمق نحو الوسط */
const F0 = 0.14, F1 = 0.9, CONVERGE = 0.056;

const seed = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
const pts = (...p: number[][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function FlowCabinet({ w, h, books, shelves, home, hiddenId, page, onPage, onPick, onShelves, onAdd, newShelf, vases, onVase, bookProps }: {
  w: number;
  h: number;
  books: ShelfBook[];
  shelves: Shelf[];
  home: (b: ShelfBook) => string | undefined;
  hiddenId: string | null;
  page: number;
  onPage: (page: number) => void;
  onPick: (id: string) => void;
  onShelves: (shelves: Shelf[]) => void;
  onAdd: (shelfId: string) => void;
  newShelf: () => void;
  vases: Vase[];
  onVase?: (vase: Vase) => void;
  bookProps?: (id: string) => React.HTMLAttributes<HTMLElement>;
}) {
  const sx = w / IW, sy = h / IH, cx = w / 2, eye = EYE * sy;
  const pages = Math.max(1, Math.ceil(shelves.length / ROWS.length));
  const at = Math.min(page, pages - 1);

  const rows = ROWS.map((r, row) => {
    const index = at * ROWS.length + row;
    const shelf = shelves[index];
    const D = r.depth * sy, yb = r.front * sy - D * F0, ceil = r.top * sy;
    const room = yb - ceil;
    const mine = shelf ? vases.filter((_, i) => i % shelves.length === index) : [];
    const vaseW = 52;
    const here = shelf ? books.filter((b) => home(b) === shelf.id) : [];
    const thick = here.map((b) => Math.min(46, 26 + b.count * 0.8));
    const space = (RIGHT - LEFT) * sx - 20 - mine.length * vaseW;
    const fit = Math.min(1, space / (thick.reduce((a, t) => a + t + 2, 0) || 1));
    let x = RIGHT * sx - 10;
    const placed = here.map((book, i) => {
      const t = thick[i] * fit, H = room * (0.7 + (seed(book.id) % 6) * 0.022);
      const x1 = x, x0 = x1 - t;
      x = x0 - 2;
      return { book, x0, x1, H };
    });
    return { row, shelf, index, D, yb, ceil, room, mine, vaseW, placed };
  });

  return (
    <div dir="rtl" className="absolute inset-0 select-none" style={{ backgroundImage: `url(${cabinet})`, backgroundSize: '100% 100%' }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 font-alexandria font-bold">
        <defs>
          <linearGradient id="cab-round" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity=".5" />
            <stop offset=".3" stopColor="#fff" stopOpacity=".16" />
            <stop offset=".65" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".55" />
          </linearGradient>
          <linearGradient id="cab-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity=".45" />
            <stop offset=".4" stopColor="#000" stopOpacity=".05" />
            <stop offset="1" stopColor="#000" stopOpacity=".12" />
          </linearGradient>
        </defs>
        {rows.map(({ row, D, yb, placed }) => (
          <g key={row}>
            {/* الأبعد عن الوسط يُرسم أولًا ليحجب الأقرب جانبه */}
            {[...placed].sort((a, b) => Math.abs(b.x0 + b.x1 - w) - Math.abs(a.x0 + a.x1 - w)).map(({ book, x0, x1, H }) => {
              if (book.id === hiddenId) return null;
              const color = book.color || DEFAULT_COVER, ink = inkOn(color), t = x1 - x0;
              const yt = yb - H, back = D * (F1 - F0), s = 1 - CONVERGE * (F1 - F0);
              const bx0 = cx + (x0 - cx) * s, bx1 = cx + (x1 - cx) * s;
              const byb = yb - back, byt = yt - (back * (yt - eye)) / (yb - eye);
              const side = x0 > cx ? [x0, bx0] : x1 < cx ? [x1, bx1] : null;
              const top = pts([x0, yt], [x1, yt], [bx1, byt], [bx0, byt]);
              const size = Math.max(8, Math.min(12, t * 0.42));
              const max = Math.max(3, Math.floor((H * 0.68) / (size * 0.52)));
              const name = book.name.length > max ? `${book.name.slice(0, max - 1)}…` : book.name;
              const extra = bookProps?.(book.id) as React.SVGProps<SVGGElement> | undefined;
              return (
                <g key={book.id} {...extra} role="button" tabIndex={0} aria-label={`دفتر ${book.name}`} className="cursor-pointer focus:outline-none"
                  onClick={() => onPick(book.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(book.id); } }}>
                  <title>{book.name}</title>
                  {/* ظل القاعدة على سطح الرف */}
                  <polygon points={pts([x0 - 3, yb + 2], [x1 + 3, yb + 2], [bx1 + 3, byb], [bx0 - 3, byb])} fill="#000" opacity=".38" />
                  {side && (
                    <>
                      <polygon points={pts([side[0], yt], [side[0], yb], [side[1], byb], [side[1], byt])} fill={color} />
                      <polygon points={pts([side[0], yt], [side[0], yb], [side[1], byb], [side[1], byt])} fill="#000" opacity=".42" />
                    </>
                  )}
                  {/* أعلى الدفتر: ورق بين غلافين */}
                  <polygon points={top} fill={color} />
                  <polygon points={pts([x0 + 2, yt - 0.6], [x1 - 2, yt - 0.6], [bx1 - 2, byt + 1], [bx0 + 2, byt + 1])} fill="#d9d1bf" />
                  <rect x={x0} y={yt} width={t} height={H} rx="2" fill={color} />
                  <rect x={x0} y={yt} width={t} height={H} rx="2" fill="url(#cab-round)" />
                  {[0.09, 0.87].map((p) => (
                    <g key={p}>
                      <rect x={x0} y={yt + H * p} width={t} height="2.5" fill="#fff" opacity=".22" />
                      <rect x={x0} y={yt + H * p + 2.5} width={t} height="1.5" fill="#000" opacity=".4" />
                    </g>
                  ))}
                  <text x={(x0 + x1) / 2} y={yt + H / 2} fill={ink} fontSize={size} textAnchor="middle" dominantBaseline="central"
                    transform={`rotate(-90 ${(x0 + x1) / 2} ${yt + H / 2})`}>{name}</text>
                  <rect x={x0} y={yt} width={t} height={H} rx="2" fill="url(#cab-shade)" />
                </g>
              );
            })}
          </g>
        ))}
      </svg>

      {rows.map(({ row, shelf, index, D, ceil, room, mine, vaseW }) => (
        <React.Fragment key={shelf?.id ?? `empty-${row}`}>
          {shelf ? (
            <>
              <div className="absolute flex items-center gap-1 text-[#F1E4D3] font-alexandria" style={{ top: ceil + 1, right: 22 * sx, left: 22 * sx, height: 18, textShadow: '0 1px 2px #000' }}>
                <input aria-label="اسم الرف" value={shelf.name} onChange={(e) => onShelves(shelves.map((s) => (s.id === shelf.id ? { ...s, name: e.target.value } : s)))}
                  className="w-24 bg-transparent font-bold focus:outline-none" style={{ fontSize: 10 }} />
                <span className="flex-1" />
                {shelves.length > 1 && !books.some((b) => home(b) === shelf.id) && (
                  <button type="button" aria-label={`إزالة ${shelf.name}`} title="إزالة الرف" onClick={() => onShelves(shelves.filter((s) => s.id !== shelf.id))} className="w-7 h-5 grid place-items-center cursor-pointer"><X size={11} /></button>
                )}
                <button type="button" aria-label={`دفتر جديد في ${shelf.name}`} title="دفتر جديد" onClick={() => onAdd(shelf.id)} className="w-7 h-5 grid place-items-center cursor-pointer"><Plus size={13} /></button>
              </div>
              {/* الفازات عند الطرف الآخر من الرف، في منتصف عمقه */}
              <div className="absolute flex items-end" style={{ left: 26 * sx, top: (ROWS[row].front * sy - D * 0.5) - room * 0.82, height: room * 0.82 }}>
                {mine.map((v) => (
                  <div key={v.name} style={{ width: vaseW, display: 'flex', justifyContent: 'center', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.55))' }}>
                    <FlowVase vase={v} index={vases.indexOf(v)} h={room * 0.82} onOpen={() => onVase?.(v)} />
                  </div>
                ))}
              </div>
            </>
          ) : index === shelves.length ? (
            <button type="button" onClick={newShelf} className="absolute left-1/2 -translate-x-1/2 text-[#F1E4D3]/70 font-alexandria font-bold cursor-pointer" style={{ top: ceil + room / 2 - 10, fontSize: 11 }}>رف جديد</button>
          ) : null}
        </React.Fragment>
      ))}

      {(pages > 1 || shelves.length === ROWS.length) && (
        <div className="absolute inset-x-0 flex items-center justify-center gap-4 text-[#F1E4D3] font-alexandria font-bold" style={{ top: 1640 * sy, fontSize: 12 }}>
          {Array.from({ length: pages }, (_, i) => pages > 1 && (
            <button key={i} type="button" aria-label={`خزانة ${i + 1}`} aria-pressed={i === at} onClick={() => onPage(i)} className="w-3 h-3 rounded-full bg-[#F1E4D3] opacity-35 aria-pressed:opacity-100 cursor-pointer" />
          ))}
          <button type="button" onClick={newShelf} className="cursor-pointer">رف جديد</button>
        </div>
      )}
    </div>
  );
}
