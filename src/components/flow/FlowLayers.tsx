/**
 * Aan_lama — Lama's layered "file" cards for آيه Flow.
 *
 * Every card is three stacked layers taken from her artwork (src/assets/flow):
 *   1   — back layer (grey gradient folder) — its tab carries the classification (آية / سورة / دعاء / ملاحظة)
 *   1.5 — black tab — carries the repetition count («X 3»)
 *   2   — content layer (white folder) — the text and the playback buttons
 * At the end of a group the cards gather into a stack: the dark folder (5) behind them,
 * and shape 6 laid on top as frosted glass (strong blur + white inner shadow from the top-left).
 *
 * The folder outlines are rebuilt from her paths for any card size, so the tab corners keep her
 * proportions instead of being stretched; the black tab is her exact path, scaled evenly.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';
import leatherGrain from '../../assets/flow/leather-grain.webp';
import surahBook from '../../assets/flow/surah-book.webp';

export type FlowKind = 'ayah' | 'ayat' | 'surah' | 'dua' | 'note';
export const FLOW_KIND_LABEL: Record<FlowKind, string> = {
  ayah: 'آية',
  ayat: 'آيات',
  surah: 'سورة',
  dua: 'دعاء',
  note: 'ملاحظة',
};

/** Folder outline: rounded top-left, a flat tab, a 45° slope down, then the body with rounded corners. */
function folderPath(
  w: number,
  h: number,
  o: { tabW: number; tabH: number; slant: number; rTab: number; rTop: number; rBottom: number }
): string {
  const { tabW, tabH, slant, rTab, rTop, rBottom } = o;
  const rt = Math.min(rTop, (h - tabH) / 2, w / 4);
  const rb = Math.min(rBottom, (h - tabH) / 2, w / 4);
  return [
    `M ${rTab} 0`,
    `L ${tabW} 0`,
    `L ${tabW + slant} ${tabH}`,
    `L ${w - rt} ${tabH}`,
    `Q ${w} ${tabH} ${w} ${tabH + rt}`,
    `L ${w} ${h - rb}`,
    `Q ${w} ${h} ${w - rb} ${h}`,
    `L ${rb} ${h}`,
    `Q 0 ${h} 0 ${h - rb}`,
    `L 0 ${rTab}`,
    `Q 0 0 ${rTab} 0`,
    'Z',
  ].join(' ');
}

/** Size of an element, kept up to date. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Layer 1 — grey gradient back (her #BDBDBD → #E8E8E8, light at the top). */
const BACK = { tabH: 22, slant: 22, rTab: 7, rTop: 16, rBottom: 12 };
/** Layer 2 — white content folder. */
const FRONT = { tabH: 20, slant: 20, rTab: 6, rTop: 14, rBottom: 14 };
/** Vertical offsets of the three layers (px). */
const BADGE_TOP = 5; // Lama: the black tab sits 5px lower
const BACK_TOP = 9;
const FRONT_TOP = 31;

/** Her black tab (1.5) — exact path in its own 211 × 258 box. */
const COUNT_TAB_D = 'M35.17 0 105.5 0 211 105.5 211 258 0 258 0 35.17C0 15.74 15.74 0 35.17 0Z';

export const FlowCountTab: React.FC<{
  count: number | string;
  active?: boolean;
  onClick?: () => void;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ count, active, onClick, title, className = '', style }) => {
  const gid = React.useId().replace(/:/g, '');
  return (
    <button
      type="button"
      dir="ltr"
      onClick={onClick}
      title={title}
      aria-label={title || `التكرار ${count}`}
      data-rep-popover="true"
      className={`absolute w-[40px] h-[49px] cursor-pointer ${className}`}
      style={style}
    >
      <svg viewBox="0 0 211 258" className="absolute inset-0 w-full h-full" style={{ transform: 'scaleX(-1)' }} aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor={active ? '#2E4E8A' : '#262626'} />
            <stop offset="0.68" stopColor={active ? '#2E4E8A' : '#262626'} />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
        </defs>
        <path d={COUNT_TAB_D} fill={`url(#${gid})`} />
      </svg>
      <span className="absolute top-[4px] right-[5px] text-white text-[10px] font-sans font-bold tabular-nums leading-none whitespace-nowrap">
        {typeof count === 'number' ? `X ${count}` : count}
      </span>
    </button>
  );
};

/** Her book (the surah cover) with the surah's name written on it. */
export const SurahBookCover: React.FC<{ name: string; onClick?: () => void; className?: string }> = ({
  name,
  onClick,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    title={`فتح سورة ${name} في المصحف`}
    className={`relative shrink-0 w-[62px] h-[85px] cursor-pointer ${className}`}
  >
    <img src={surahBook} alt="" draggable={false} className="absolute inset-0 w-full h-full object-contain select-none" />
    <span className="absolute inset-0 pl-[8%] flex flex-col items-center justify-center text-white font-quran leading-[1.35] text-center">
      <span className="text-[10px]">سورة</span>
      <span className="text-[12px] px-1">{name}</span>
    </span>
  </button>
);

/** أبعاد الدفتر موحدة 5:4 (العرض إلى الارتفاع)، للغلاف وللأوراق */
export const BOOK_RATIO = 5 / 4;

/** The dark folder (5) behind a gathered group. */
const GROUP_FOLDER = { tabH: 26, slant: 26, rTab: 10, rTop: 16, rBottom: 14 };

export interface GatheredCard {
  kind: FlowKind;
  count: number;
  surahName?: string;
}

/**
 * The gathered group: the dark folder, the cards' tops stacked on it, and shape 6 laid on top
 * as frosted glass. `children` goes on the glass (the group's name and buttons).
 */
export const FlowGatheredStack: React.FC<{
  cards: GatheredCard[];
  isDark?: boolean;
  active?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  className?: string;
  /** written on the dark folder's own tab, the edge that stays in view when files are stacked */
  edgeName?: React.ReactNode;
  /** a click on the file itself (not on its buttons) */
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  /** the open file: its papers stay lifted out of the glass */
  raised?: boolean;
  children: React.ReactNode;
}> = ({ cards, isDark, active, raised, onPointerDown, onClick, edgeName, className = 'cursor-grab active:cursor-grabbing', children }) => {
  const [ref, size] = useSize<HTMLDivElement>();
  // Lama: the black tab counts the cards (not their repetitions); the tabs under it count the Quran cards and the duas
  const quran = cards.filter((c) => c.kind === 'ayah' || c.kind === 'ayat' || c.kind === 'surah').length;
  const duas = cards.filter((c) => c.kind === 'dua').length;
  const notes = cards.filter((c) => c.kind === 'note').length;
  const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  const layers = [
    quran ? `قرآن ${toAr(quran)}` : '',
    duas ? `أدعية ${toAr(duas)}` : '',
    notes ? `ملاحظات ${toAr(notes)}` : '',
  ].filter(Boolean);
  const shown = layers.length ? layers : [''];
  const W = size.w;
  const H = Math.round(W / BOOK_RATIO);
  const coverH = Math.max(0, H - 78);
  const folderTabW = edgeName ? Math.round(W * 0.66) : Math.max(110, Math.round(W * 0.265));
  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onClick={onClick}
      className={`aan-folder relative w-full select-none ${raised ? 'is-open' : ''} ${className}`}
      style={{ aspectRatio: BOOK_RATIO }}
    >
      {/* 5 — dark folder at the back */}
      {W > 0 && (
        <svg className="pointer-events-none absolute left-0 top-[14px]" style={{ transform: 'scaleX(-1)' }} width={W} height={H - 14} viewBox={`0 0 ${W} ${H - 14}`} aria-hidden="true">
          <path d={folderPath(W, H - 14, { ...GROUP_FOLDER, tabW: folderTabW })} fill="#171717" />
        </svg>
      )}
      {edgeName && (
        <span className="absolute z-[1] top-[14px] flex items-center font-alexandria font-semibold text-[15px] text-white" style={{ height: GROUP_FOLDER.tabH, right: 60, width: W * 0.66 - 70 }}>
          <span className="truncate w-full">{edgeName}</span>
        </span>
      )}
      {/* group repetition total on its own black tab */}
      <FlowCountTab count={toAr(cards.length)} title={`عدد البطاقات: ${cards.length}`} className="z-[1] pointer-events-none" style={{ top: 0, right: 10 }} />

      {/* the cards' tops, gathered */}
      {W > 0 &&
        shown.map((c, i) => {
          const top = 40 + i * 13;
          const w = W - 16 - (shown.length - 1 - i) * 10;
          const left = (W - w) / 2;
          const h = H - top - 6;
          const tabW = Math.max(96, Math.round(w * 0.3));
          return (
            <div key={i} className="aan-paper pointer-events-none absolute" style={{ top, left, width: w, height: h, zIndex: 2 + i, '--lift': `${-5 - i * 5}px`, '--tilt': `${i % 2 ? 1.1 : -0.9}deg` } as React.CSSProperties}>
              <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0" style={{ transform: 'scaleX(-1)' }} aria-hidden="true">
                <path
                  d={folderPath(w, h, { ...BACK, tabW })}
                  fill={i === shown.length - 1 ? (isDark ? '#2A2723' : '#FFFFFF') : isDark ? '#46423B' : '#D9D9D9'}
                  stroke={isDark ? '#1D1B18' : '#BDBDBD'}
                  strokeWidth={0.75}
                />
              </svg>
              <span className="absolute right-[12px] top-0 h-[22px] flex items-center font-alexandria text-[10px] font-semibold text-[#2B2B2B] dark:text-[#EDE7DB]">
                {c}
              </span>
            </div>
          );
        })}
      {/* 6 — غلاف كتاب جلدي: الكعب يمينًا بأضلاعه لأنه كتاب عربي، وتحته حواف الورق */}
      {W > 0 && (
        <div className="pointer-events-none absolute z-[7] inset-x-0 bottom-0" style={{ height: coverH + PAGES_H }} aria-hidden="true">
          <div className="absolute" style={{ left: 8, right: 10, bottom: 6, height: PAGES_H + 6, borderRadius: '10px 4px 4px 10px', background: 'repeating-linear-gradient(180deg,#efebe2 0 1.5px,#b9b3a6 1.5px 2.5px)' }} />
          <div className="absolute inset-x-0 top-0" style={{ height: coverH, borderRadius: '9px 12px 12px 9px', backgroundColor: '#1c1c1c', backgroundImage: `linear-gradient(170deg,rgba(255,255,255,.13),rgba(255,255,255,0) 42%,rgba(0,0,0,.35)),url(${leatherGrain})`, backgroundSize: 'auto,60px', backgroundBlendMode: 'normal,soft-light', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.2), 0 2px 3px rgba(0,0,0,.45)' }}>
            <div className="absolute inset-y-0 right-0" style={{ width: SPINE_W, borderRadius: '0 12px 12px 0', background: 'linear-gradient(90deg,rgba(0,0,0,.75) 0 2px,rgba(255,255,255,.12) 3px,rgba(255,255,255,.05) 24%,rgba(255,255,255,.17) 55%,rgba(0,0,0,.5))' }} />
            {[0.22, 0.5, 0.78].map((y) => (
              <div key={y} className="absolute right-0" style={{ width: SPINE_W - 3, top: coverH * y - 3, height: 7, borderRadius: 4, background: 'linear-gradient(180deg,#575757,#2a2a2a 45%,#070707)' }} />
            ))}
          </div>
        </div>
      )}
      <div
        className={`aan-folder-front absolute z-[8] left-0 flex flex-col items-center justify-center px-4 ${active ? 'is-active' : ''}`}
        style={{ height: coverH, bottom: PAGES_H, right: SPINE_W }}
      >
        {children}
      </div>
    </div>
  );
};

/** غلاف الملف: عرض كعبه، وما يظهر تحته من حواف الورق */
const SPINE_W = 40, PAGES_H = 16;

/** Phone: how tall a gathered file's drawing is, and how much of each one shows above the next. */
export const GATHERED_H = 360 / BOOK_RATIO;
export const PACKED_STEP = 96;
/** Stacked by scrolling: the edge (with the name) each file keeps in view behind the next. */
export const PACKED_EDGE = 50;
export const PACKED_TOP = 112;
/** The shadow that separates a file from the one behind it. */
export const PACKED_SHADOW = 'drop-shadow(0 -5px 9px rgba(22,21,19,0.24))';

/**
 * Phone: a closed file packed behind the next one. It is the very same drawing as the open file
 * (same shapes, same size — never redrawn or squeezed); only the next file covers its lower part,
 * so its name sits on the strip of glass that stays in view. A tap opens it.
 */
export const FlowPackedFile: React.FC<{
  name: string;
  cards: GatheredCard[];
  isDark?: boolean;
  playing?: boolean;
  onOpen: () => void;
}> = ({ name, cards, isDark, playing, onOpen }) => {
  const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      aria-expanded={false}
      title={`فتح ملف ${name}`}
      className="relative w-full"
      style={{ filter: PACKED_SHADOW }}
    >
      <FlowGatheredStack cards={cards} isDark={isDark} active={playing} edgeName={name} className="cursor-pointer">
        <span className="absolute top-0 right-4 flex items-center font-alexandria text-[#EDE7DB]" style={{ height: 40, fontSize: 13 }}>{toAr(cards.length)} بطاقة</span>
      </FlowGatheredStack>
    </div>
  );
};
