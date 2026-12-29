/**
 * ذكر فلو: مكتبة بسيطة بالأبيض والرمادي تملأ الشاشة، والدفاتر الرسمية واقفة متساوية ووجوهها إلى الأمام.
 * بالطول (الجوال): أربعة رفوف على الشاشة كلها. بالعرض (الايباد والكمبيوتر): مساحة خالية يُفتح فيها الدفتر،
 * وعن يمينه المكتبة بخمسة رفوف.
 */
import React, { useEffect, useRef, useState } from 'react';
import { BOOK_RATIO, DEFAULT_COVER, inkOn } from './FlowLayers';
import { COVER_RELIEF, LEATHERS } from './FlowLeather';
import { JUZ_ART, JuzShelf, TILT } from './JuzShelf';
import { fitSize, useLeatherText } from './LeatherText';
import { SurahShelf, type QuranFav } from './SurahShelf';
import { BookDown, BookPlus } from 'lucide-react';
import leatherGrain from '../../assets/flow/leather-grain.webp';
import { EXTERNAL_SHELF, type Shelf, type ShelfBook } from './FlowShelf';
import './flow-arrive.css';

/** موضع المكتبة في العرض الواسع */
const BOARD = { iw: 1536, ih: 1024, x0: 1096, x1: 1512, y0: 116, y1: 894 };
const WALL = '#f5f5f4';
/** تدور أوجه الكتاب حول ركنه الأمامي */
const ORIGIN: React.CSSProperties = { transformOrigin: '0 0' };
const FRAME = 8, BOARD_H = 7;
/** سماكة حافة اللوح */
const LIP = 9;

/** أزرار الإضافة على الرفوف، ومفضلات القرآن التي تقف على رفه */
export interface ShelfAdd { onAdd: () => void; onAddCode: () => void; onAddQuran: () => void; favs: QuranFav[] }
/** مساحة سطر فوق كتب الرف: زر «إضافة من القرآن»، وعنوان «كتب من مصدر خارجي» */
const HEAD = 28;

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

export function FlowCabinet({ w, h, books, shelves, home, hiddenId, page, onPage, onPick, onHold, bookProps, onOpenPage, add }: {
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
  add?: ShelfAdd;
}) {
  const brand = useLeatherText();
  const timer = useRef(0), held = useRef(false);
  const letGo = () => window.clearTimeout(timer.current);
  const wide = w > h;
  /** سحب رف الدفاتر جانبيًا إذا لم تتسع لها الشاشة بطول الرف */
  const [scroll, setScroll] = useState<Record<number, number>>({});
  const drag = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  /** ما استقر على الرف: لا يعيد حركة ظهوره إذا رجع من القراءة أو من السحب. الدفتر الجديد وصفحة الخزانة الجديدة يظهران بها */
  const settled = useRef(new Set<string>());
  const ids = books.map((b) => b.id).join();
  useEffect(() => {
    const t = window.setTimeout(() => ids.split(',').forEach((id) => settled.current.add(id)), 2600);
    return () => window.clearTimeout(t);
  }, [ids, page]);
  const sx = w / BOARD.iw, sy = h / BOARD.ih;
  // على الجوال تبدأ الرفوف تحت الشريط العلوي وتنتهي فوق السفلي، والخلفية ممتدة خلفهما
  const box = wide
    ? { x: BOARD.x0 * sx, y: BOARD.y0 * sy, w: (BOARD.x1 - BOARD.x0) * sx, h: (BOARD.y1 - BOARD.y0) * sy, top: BOARD.y0 * sy + FRAME, bottom: BOARD.y1 * sy - FRAME }
    : { x: 0, y: 0, w, h, top: 96, bottom: h - 74 };
  const count = wide ? 5 : 4;
  // الرف الثاني للسور والثالث للأجزاء الثلاثين، ورفوف الدفاتر من حولهما
  const slots: (Shelf | 'juz' | 'surahs')[] = shelves.filter((s) => s.id !== EXTERNAL_SHELF.id);
  if (onOpenPage) slots.splice(1, 0, 'juz');
  if (onOpenPage) slots.splice(1, 0, 'surahs');
  // بعد الأجزاء مباشرة، فيبقى على أول شاشة
  const outside = shelves.find((s) => s.id === EXTERNAL_SHELF.id);
  if (outside) slots.splice(onOpenPage ? 3 : 1, 0, outside);
  // لا صفحة خزانة لرفوف فارغة في الآخر
  const used = slots.reduce((last, s, i) => (typeof s === 'string' || books.some((b) => home(b) === s.id) ? i : last), 0);
  const pages = Math.floor(used / count) + 1;
  const at = Math.min(page, pages - 1);
  // فوق رف القرآن مساحة زره: من آخر رف إن كان فارغًا على الجوال، وإلا من الرفوف كلها
  const quranRow = add && at === 0 ? slots.indexOf('surahs') : -1;
  const outsideRow = outside && at === Math.floor(slots.indexOf(outside) / count) ? slots.indexOf(outside) % count : -1;
  const heads = [quranRow, outsideRow].filter((r) => r >= 0);
  const tail = slots[at * count + count - 1];
  const bareTail = !wide && typeof tail !== 'string' && !books.some((b) => home(b) === tail?.id);
  const pitch = (box.bottom - box.top - (bareTail ? 0 : heads.length * HEAD)) / count;
  /** سطح الرف، وتحته اللوح */
  const floorOf = (row: number) => box.top + pitch * (row + 1) + heads.filter((r) => row >= r).length * HEAD - BOARD_H - 14;
  const left = box.x + FRAME, right = box.x + box.w - FRAME;

  const rows = Array.from({ length: count }, (_, row) => {
    const slot = at * count + row;
    const entry = slots[slot];
    const shelf = typeof entry === 'string' ? undefined : entry;
    const yb = floorOf(row);
    // منظور أمامي بنقطة واحدة والعين أعلى الرفوف: كل ما نزل الرف بان من سطحه أكثر
    const depth = 7 + 3 * (yb - box.top) / (box.bottom - box.top);
    const room = pitch - BOARD_H - 22;
    const here = shelf ? books.filter((b) => home(b) === shelf.id) : [];
    // الدفتر مع سطحه العلوي بطول الرف كله، وما زاد عن العرض يُسحب
    const gap = 10, H = (room + 4) / (1 + BOOK_RATIO * 0.2 * TILT), t = H * BOOK_RATIO;
    let x = right - 8;
    const placed = here.map((book) => {
      const x1 = x, x0 = x1 - t;
      x = x0 - gap;
      return { book, x0, x1, H };
    });
    const over = Math.max(0, left + 8 - (x + gap));
    return { row, yb, depth, placed, over };
  });

  return (
    <div dir="rtl" className="aan-cabinet fixed inset-0 select-none" style={{ background: wide ? '#ececeb' : WALL }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 aan-cover-name font-bold">
        <defs>
          <pattern id="cab-leaves" width="8" height="3" patternUnits="userSpaceOnUse">
            <rect width="8" height="3" fill="#f4f0e6" />
            <rect y="1.9" width="8" height="1.1" fill="#c3bcac" />
          </pattern>
          <pattern id="cab-leather" width="60" height="60" patternUnits="userSpaceOnUse">
            <image href={leatherGrain} width="60" height="60" opacity=".18" />
          </pattern>
          {Object.entries(LEATHERS).map(([hex, l]) => (
            <pattern key={hex} id={`cab-skin-${hex.slice(1)}`} width="1" height="1" patternContentUnits="objectBoundingBox">
              <image href={l.img} width="1" height="1" preserveAspectRatio="none" />
              <image href={COVER_RELIEF.slice(4, -1)} opacity={l.light ? 0.22 : 1} width="1" height="1" preserveAspectRatio="none" />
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
          <linearGradient id="cab-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c3c3c0" />
            <stop offset=".5" stopColor="#dededb" />
            <stop offset="1" stopColor="#efefed" />
          </linearGradient>
          <linearGradient id="cab-lip" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e6e6e4" />
            <stop offset="1" stopColor="#bfbfbc" />
          </linearGradient>
          <linearGradient id="cab-under" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity=".2" />
            <stop offset=".3" stopColor="#000" stopOpacity=".08" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="cab-contact">
            <stop offset=".55" stopColor="#000" stopOpacity=".36" />
            <stop offset=".9" stopColor="#000" stopOpacity=".12" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="cab-sheen" x1="0" y1="0" x2="1" y2=".35">
            <stop offset=".15" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".2" />
            <stop offset=".85" stopColor="#fff" stopOpacity="0" />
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
        {rows.map(({ row, yb, depth, placed, over }) => {
          const off = Math.min(over, scroll[row] || 0);
          // السطح من خلف الكتب إلى أمامها: طرفه الخلفي أضيق بنسبة المنظور
          const y0 = yb - (pitch - BOARD_H - 22) * JUZ_ART * TILT * 0.95, y1 = yb + depth, under = y1 + LIP, pull = wide ? (y1 - y0) * 0.6 : 0;
          // على الجوال: آخر رف إذا خلا من الكتب بلا لوح، فتمتد الخلفية إلى الشريط السفلي
          const bare = bareTail && row === count - 1;
          return (
            <g key={row}>
              {/* الرف: سطح يستقبل الكتب، ثم حافته الأمامية، ثم ظله على الجدار تحته */}
              {!bare && <>
              <polygon points={`${box.x + pull},${y0} ${box.x + box.w - pull},${y0} ${box.x + box.w},${y1} ${box.x},${y1}`} fill="url(#cab-top)" />
              <rect x={box.x} y={under} width={box.w} height="26" fill="url(#cab-under)" />
              <rect x={box.x} y={y1} width={box.w} height={LIP} fill="url(#cab-lip)" />
              <rect x={box.x} y={y1} width={box.w} height="1" fill="#fff" />
              </>}
              <g transform={`translate(${off} 0)`} style={{ touchAction: over ? 'none' : undefined }}
                onPointerDown={(e) => { drag.current = { x: e.clientX, at: off, moved: false }; }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (!d || !over || !e.buttons || Math.abs(e.clientX - d.x) <= 6) return;
                  d.moved = true; letGo();
                  setScroll((all) => ({ ...all, [row]: Math.max(0, Math.min(over, d.at + e.clientX - d.x)) }));
                }}>
              {placed.map(({ book, x0, x1, H }, n) => {
                if (book.id === hiddenId) return null;
                const color = book.color || DEFAULT_COVER, ink = inkOn(color), t = x1 - x0, yt = yb - H;
                // واجهة أمامية مصمتة: الغلاف وحده، والكعب شريط يمينًا، والعنوان وسط الغلاف
                const spine = t * 0.13, cx = x0 + (t - spine) / 2;
                // أسماء دفاتر الرف الأول بضعف الحجم، ما دامت أطول كلمة تتسع على الغلاف
                const base = Math.max(8, Math.min(13, t * 0.09));
                const size = (at === 0 && row === 0) || row === outsideRow ? fitSize(book.name, base, base * 2, t - spine - 8) : base;
                const lines = wrap(book.name, Math.max(4, Math.floor((t - spine - 6) / (size * 0.42))));
                // الأبيض أبيض فعلًا: ضوؤه وظله خفيفان
                const shade = LEATHERS[color]?.light ? 0.25 : 1;
                const extra = bookProps?.(book.id) as React.SVGProps<SVGGElement> | undefined;
                const name = brand(book.name, size, t - spine - 8, color, ink !== '#f3efe7');
                const arrive = !settled.current.has(book.id), c = (name: string) => (arrive ? name : undefined);
                const thick = t * 0.2, skin = LEATHERS[color] ? `url(#cab-skin-${color.slice(1)})` : 'url(#cab-leather)', turn: React.CSSProperties = { transformOrigin: `${x1}px 0` };
                return (
                  <g key={book.id} {...extra} role="button" tabIndex={0} aria-label={`دفتر ${book.name}`} className="cursor-pointer focus:outline-none"
                    onPointerDown={() => { held.current = false; letGo(); timer.current = window.setTimeout(() => { held.current = true; onHold(book.id); }, 500); }}
                    onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo}
                    onContextMenu={(e) => { e.preventDefault(); letGo(); held.current = true; onHold(book.id); }}
                    onClick={() => { if (!held.current && !drag.current?.moved) onPick(book.id); held.current = false; }} style={{ WebkitTouchCallout: 'none', userSelect: 'none' }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(book.id); } }}>
                    <title>{book.name}</title>
                    <g className={c('aan-bk')} style={{ '--d': `${row * 0.09 + n * 0.08}s`, '--bt': `${thick}px` } as React.CSSProperties}>
                      {/* ظل الكتاب على سطح الرف، وأغمقه عند قاعدته */}
                      <g className={c('aan-bk-cast')} style={turn}>
                        <ellipse cx={(x0 + x1) / 2} cy={yb - 1} rx={t * 0.55} ry={depth + 2} fill="url(#cab-contact)" />
                      </g>
                      {/* السطح العلوي: دفتا الغلاف وبينهما الورق، والكعب من طرفه */}
                      <g transform={`translate(${x1} ${yt})`}><g className={c('aan-bk-top')} transform={`matrix(1 0 0 ${TILT} 0 0)`} style={ORIGIN}>
                        <rect x={-t} y={-thick} width={t} height={thick} fill={color} />
                        <rect x={-t} y={-thick} width={t} height={thick} fill={ink === '#f3efe7' ? '#fff' : '#000'} opacity={0.14 * shade} />
                        <rect x={-t + 1.5} y={-thick * 0.88} width={t - thick * 0.3} height={thick * 0.76} fill="url(#cab-leaves)" />
                        <rect x={-t} y={-thick} width={t} height={thick * 0.3} fill="#000" opacity={0.12 * shade} />
                      </g></g>
                      <g transform={`translate(${x1} ${yb})`}><g className={c('aan-bk-face')} style={ORIGIN}><g transform={`translate(${-x1} ${-yb})`}>
                        <rect x={x0} y={yb - 1} width={t} height="2.5" rx="1" fill="#000" opacity=".5" />
                        {/* الطرف العلوي بلا تدوير حتى يلتقي بالسطح */}
                        <path d={`M${x0} ${yt}H${x1}V${yb - 3}q0 3 -3 3H${x0 + 3}q-3 0 -3 -3Z`} fill={color} />
                        <rect x={x0} y={yt} width={t} height={H} rx="3" fill={skin} />
                        <rect x={x0} y={yt} width={t} height={H} rx="3" fill="url(#cab-light)" opacity={shade} />
                        <rect x={x1 - spine} y={yt} width={spine} height={H} rx="3" fill="url(#cab-round)" opacity={shade} />
                        <rect x={x1 - spine} y={yt} width="1" height={H} fill="#000" opacity={0.3 * shade} />
                        {/* الاسم بارز من الجلد، بعضه محروق وبعضه محكوك؛ وقبل وصول الخط نص عادي */}
                        {name ? <image href={name.url} x={cx - name.w / 2} y={yt + H * 0.36 - name.h / 2} width={name.w} height={name.h} />
                          : lines.map((line, i) => (
                          <text key={i} x={cx} y={yt + H * 0.36 + (i - (lines.length - 1) / 2) * size * 1.35} fill={ink} fontSize={size} textAnchor="middle" dominantBaseline="central">{line}</text>
                        ))}
                        {arrive && <rect className="aan-bk-sheen" x={x0} y={yt} width={t} height={H} rx="3" fill="url(#cab-sheen)" />}
                        {arrive && <rect className="aan-bk-dim" x={x0} y={yt} width={t} height={H} rx="3" fill="#0d0a08" />}
                      </g></g></g>
                      {/* الكعب مواجهًا في أول الظهور */}
                      {arrive && (
                        <g transform={`translate(${x1} ${yb})`}><g className="aan-bk-spine" style={ORIGIN}><g transform={`translate(${-x1} ${-yb})`}>
                          <rect x={x1 - thick} y={yt} width={thick} height={H} fill={color} />
                          <rect x={x1 - thick} y={yt} width={thick} height={H} rx="2" fill={skin} />
                          <rect x={x1 - thick} y={yt} width={thick} height={H} rx="2" fill="url(#cab-light)" opacity={shade} />
                          <rect x={x1 - thick} y={yt} width={thick} height={H} rx="2" fill="url(#cab-round)" opacity={shade} />
                        </g></g></g>
                      )}
                    </g>
                  </g>
                );
              })}
              </g>
            </g>
          );
        })}
        {/* الطرف العلوي والسفلي أغمق، خلف الشريطين */}
        <rect x="0" y="0" width={w} height="120" fill="url(#cab-edge-top)" pointerEvents="none" />
        {wide && <rect x="0" y={h - 120} width={w} height="120" fill="url(#cab-edge-bottom)" pointerEvents="none" />}
      </svg>

      {onOpenPage && at === 0 && (() => {
        const room = pitch - BOARD_H - 22;
        const row = slots.indexOf('juz');
        const height = Math.round((room + 4) / (1 + JUZ_ART * TILT)); // ومعه سطحه العلوي والكعب للأمام
        return <JuzShelf left={box.x} width={box.w} bottom={floorOf(row)} height={height} />;
      })()}

      {onOpenPage && at === Math.floor(slots.indexOf('surahs') / count) && (() => {
        const row = slots.indexOf('surahs') % count;
        return <SurahShelf left={box.x} width={box.w} bottom={floorOf(row)} height={pitch - BOARD_H - 18} favs={add?.favs ?? []} />;
      })()}

      {add && quranRow > 0 && ([
        [[['إضافة', add.onAdd, BookPlus], ['إضافة من كود', add.onAddCode, BookDown]], wide ? box.y - 30 : 64],
        [[['إضافة من القرآن', add.onAddQuran, BookPlus]], floorOf(quranRow - 1) + 10 + LIP + 3],
      ] as const).map(([buttons, top]) => (
        <div key={top} dir="ltr" className="absolute z-10 flex items-center gap-5" style={{ left: box.x + 14, top }}>
          {buttons.map(([label, onClick, Icon]) => (
            <button key={label} dir="rtl" type="button" onClick={onClick} className="h-7 flex items-center gap-1.5 cursor-pointer whitespace-nowrap font-tajawal font-bold text-[12px] text-[#1A1917]">
              <Icon className="w-[18px] h-[18px]" aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      ))}
      {outside && outsideRow >= 0 && (
        <h2 className="absolute z-10 h-7 leading-7 whitespace-nowrap font-tajawal font-bold text-[12px] text-[#1A1917]"
          style={{ right: w - (box.x + box.w) + 14, top: outsideRow ? floorOf(outsideRow - 1) + 10 + LIP + 3 : box.top - 30 }}>{outside.name}</h2>
      )}

      {pages > 1 && (
        <div className="absolute flex items-center justify-center gap-4" style={{ top: box.bottom - 10, left: box.x, width: box.w }}>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" aria-label={`خزانة ${i + 1}`} aria-pressed={i === at} onClick={() => { if (i !== at) settled.current.clear(); onPage(i); }} className="w-3 h-3 rounded-full bg-[#555555] opacity-35 aria-pressed:opacity-100 cursor-pointer" />
          ))}
        </div>
      )}
    </div>
  );
}
