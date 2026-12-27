/** رف القرآن: السور الخمس ثم المفضلات المضافة، بأغلفة الأجزاء وارتفاعها، تُسحب جانبيًا. النقر يفتحها بحركة فتح الجزء ثم المصحف. */
import React, { useEffect, useRef } from 'react';
import { JUZ_ART, JUZ_EVENT, JuzFace } from './JuzShelf';
import { SURAHS_META, fetchVersePageNumber, getApproximateVersePage } from '../../utils/quranData';
import './flow-arrive.css';

/** سورة كاملة، أو آية منها */
export interface QuranFav { surah: number; ayah?: number }
/** ثابتة على الرف */
export const PINNED_SURAHS = [2, 1, 113, 114, 112];
const GAP = 8, SIDE = 16;
const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export function SurahShelf({ left, width, bottom, height, favs }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** ارتفاع الكتاب، مثل الأجزاء مع ورقها */
  height: number;
  favs: QuranFav[];
}) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef({ x: 0, at: 0, on: false, moved: false });
  const books = [...PINNED_SURAHS.map((surah): QuranFav => ({ surah })), ...favs.filter((f) => f.ayah || !PINNED_SURAHS.includes(f.surah))];
  // المضاف الجديد في آخر الصف: يتمرر الصف إليه
  const before = useRef(books.length);
  useEffect(() => {
    if (books.length > before.current) row.current?.scrollTo({ left: -row.current.scrollWidth, behavior: 'smooth' });
    before.current = books.length;
  }, [books.length]);
  const open = async ({ surah, ayah }: QuranFav, name: string) => {
    const start = SURAHS_META.find((s) => s.number === surah)?.startPage ?? 1;
    const page = ayah ? await fetchVersePageNumber(surah, ayah).catch(() => getApproximateVersePage(surah, ayah)) : start;
    window.dispatchEvent(new CustomEvent(JUZ_EVENT, { detail: { page, name } }));
  };
  const w = height * JUZ_ART;
  return (
    <div ref={row} dir="rtl" role="group" aria-label="سور ومفضلات القرآن" className="absolute flex overflow-x-auto overflow-y-hidden overscroll-contain"
      style={{ left, width, top: bottom - height - 4, height: height + 14, paddingTop: 4, gap: GAP, scrollbarWidth: 'none', touchAction: 'pan-x' }}
      onPointerDown={(e) => { drag.current = { x: e.clientX, at: row.current!.scrollLeft, on: e.pointerType === 'mouse', moved: false }; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d.on) return;
        if (!(e.buttons & 1)) { d.on = false; return; }
        if (Math.abs(e.clientX - d.x) > 5) d.moved = true;
        if (d.moved) row.current!.scrollLeft = d.at - (e.clientX - d.x);
      }}
      onClickCapture={(e) => { if (drag.current.moved) { e.stopPropagation(); e.preventDefault(); drag.current.moved = false; } }}
      onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) row.current!.scrollLeft -= e.deltaY; }}>
      <span aria-hidden="true" className="shrink-0" style={{ width: SIDE - GAP }} />
      {books.map((b, i) => {
        const surah = SURAHS_META.find((s) => s.number === b.surah)?.name ?? '';
        const name = b.ayah ? `${surah}\nآية ${toAr(b.ayah)}` : `سورة\n${surah}`;
        return (
          <button key={`${b.surah}:${b.ayah ?? ''}`} type="button" aria-label={name.replace('\n', ' ')} className="aan-bk relative shrink-0 overflow-hidden rounded-[2px] cursor-pointer"
            onClick={() => void open(b, name)}
            style={{ width: w, height, boxShadow: '0 2px 5px rgba(0,0,0,.35)', '--d': `${0.09 + Math.min(i, 6) * 0.05}s` } as React.CSSProperties}>
            <JuzFace name={name} w={w} />
          </button>
        );
      })}
      <span aria-hidden="true" className="shrink-0" style={{ width: SIDE - GAP }} />
    </div>
  );
}
