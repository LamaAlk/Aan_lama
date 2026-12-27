/** رف الأجزاء الثلاثين: أغلفتها برسمة لمى، تُسحب جانبيًا، ويُفتح الجزء بحركة فتح الدفتر ثم ينتقل إلى المصحف */
import React, { useRef } from 'react';
import front from '../../assets/juz/front.webp';
import spine from '../../assets/juz/spine.webp';

/** ما له اسم مشهور يُكتب باسمه، والباقي برقمه كتابةً */
const ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر', 'السادس عشر', 'السابع عشر', 'الثامن عشر', 'التاسع عشر', 'العشرون',
  'الحادي والعشرون', 'الثاني والعشرون', 'الثالث والعشرون', 'الرابع والعشرون', 'الخامس والعشرون'];
export const JUZ_NAMES = [...ORDINALS.map((n) => `الجزء ${n}`), 'جزء الأحقاف', 'جزء الذاريات', 'جزء قد سمع', 'جزء تبارك', 'جزء عمّ'];
/** نسبة عرض رسمة الغلاف إلى طولها */
export const JUZ_ART = 670 / 969;
/** يطلب فتح جزء؛ يسمعه JuzArrival */
export const JUZ_EVENT = 'aan:juz-open';

/** وجه الغلاف: الرسمة كما هي، والاسم داخل القوس */
export function JuzFace({ i, w }: { i: number; w: number }) {
  return (
    <div className="absolute inset-0 bg-white">
      <img src={front} alt="" draggable={false} className="absolute inset-0 w-full h-full" />
      <div dir="rtl" className="absolute inset-x-[10%] top-[46%] text-center text-black font-quran" style={{ lineHeight: 1.7 }}>
        <div style={{ fontSize: Math.max(10, w * 0.125) }}>{JUZ_NAMES[i]}</div>
      </div>
    </div>
  );
}

export function JuzShelf({ left, width, bottom, height }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** طول الكتاب */
  height: number;
}) {
  const drag = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  const spineW = Math.round(height * (91 / 1008)), faceW = Math.round(height * JUZ_ART);
  return (
    <>
      <div dir="rtl" role="list" aria-label="أجزاء القرآن" className="absolute flex items-end gap-[10px] overflow-x-auto overscroll-x-contain px-2 pb-px [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ left, width, top: bottom - height - 6, height: height + 8, touchAction: 'pan-x' }}
        onPointerDown={(e) => { drag.current = e.pointerType === 'mouse' ? { x: e.clientX, at: e.currentTarget.scrollLeft, moved: false } : null; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.buttons) return;
          if (Math.abs(e.clientX - d.x) > 6) d.moved = true;
          if (d.moved) e.currentTarget.scrollLeft = d.at - (e.clientX - d.x);
        }}
        onClickCapture={(e) => { if (drag.current?.moved) { e.stopPropagation(); drag.current = null; } }}>
        {JUZ_NAMES.map((name, i) => (
          <button key={i} type="button" role="listitem" aria-label={name} onClick={() => window.dispatchEvent(new CustomEvent(JUZ_EVENT, { detail: i }))}
            className="relative shrink-0 flex cursor-pointer" dir="ltr" style={{ width: faceW + spineW, height, boxShadow: '0 3px 5px rgba(0,0,0,.28)' }}>
            <span className="relative block h-full" style={{ width: faceW }}><JuzFace i={i} w={faceW} /></span>
            <img src={spine} alt="" draggable={false} className="h-full" style={{ width: spineW }} />
          </button>
        ))}
      </div>
    </>
  );
}
