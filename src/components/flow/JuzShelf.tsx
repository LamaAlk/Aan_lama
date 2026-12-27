/** رف الأجزاء الثلاثين: أغلفتها برسمة لمى، تُسحب جانبيًا، ويُفتح الجزء بحركة فتح الدفتر ثم ينتقل إلى المصحف */
import React, { useRef, useState } from 'react';
import front from '../../assets/juz/front.webp';
import spine from '../../assets/juz/spine.webp';
import { PART_STARTS } from '../../utils/khatmaSchedule';
import { FlowOpening } from './FlowOpening';

export const JUZ_NAMES = ['الم', 'سيقول', 'تلك الرسل', 'لن تنالوا', 'والمحصنات', 'لا يحب الله', 'وإذا سمعوا', 'ولو أننا', 'قال الملأ', 'واعلموا',
  'يعتذرون', 'وما من دابة', 'وما أبرئ', 'ربما', 'سبحان الذي', 'قال ألم', 'اقترب للناس', 'قد أفلح', 'وقال الذين', 'أمّن خلق',
  'اتل ما أوحي', 'ومن يقنت', 'وما لي', 'فمن أظلم', 'إليه يرد', 'حم', 'قال فما خطبكم', 'قد سمع الله', 'تبارك', 'عمّ'];
const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
/** نسبة عرض رسمة الغلاف إلى طولها */
const ART = 670 / 969;

/** وجه الغلاف: الرسمة كما هي، والاسم داخل القوس */
function Face({ i, w }: { i: number; w: number }) {
  return (
    <div className="absolute inset-0 bg-white">
      <img src={front} alt="" draggable={false} className="absolute inset-0 w-full h-full" />
      <div dir="rtl" className="absolute inset-x-[10%] top-[46%] text-center text-black font-quran" style={{ lineHeight: 1.7 }}>
        <div style={{ fontSize: Math.max(10, w * 0.145) }}>{JUZ_NAMES[i]}</div>
        <div className="font-tajawal" style={{ fontSize: Math.max(8, w * 0.085) }}>الجزء {toAr(i + 1)}</div>
      </div>
    </div>
  );
}

export function JuzShelf({ left, width, bottom, height, screenW, onOpenPage }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** طول الكتاب */
  height: number;
  screenW: number;
  onOpenPage: (page: number) => void;
}) {
  const [opening, setOpening] = useState<number | null>(null);
  const drag = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  const spineW = Math.round(height * (91 / 1008)), faceW = Math.round(height * ART);
  const bigW = Math.round(Math.min(280, screenW * 0.7)), bigH = Math.round(bigW / ART);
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
          <button key={i} type="button" role="listitem" aria-label={`الجزء ${toAr(i + 1)}: ${name}`} onClick={() => setOpening(i)}
            className="relative shrink-0 flex cursor-pointer" dir="ltr" style={{ width: faceW + spineW, height, boxShadow: '0 3px 5px rgba(0,0,0,.28)' }}>
            <span className="relative block h-full" style={{ width: faceW }}><Face i={i} w={faceW} /></span>
            <img src={spine} alt="" draggable={false} className="h-full" style={{ width: spineW }} />
          </button>
        ))}
      </div>
      {opening !== null && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 backdrop-blur-sm">
          <div className="relative" style={{ width: bigW, height: bigH }}>
            <FlowOpening w={bigW} h={bigH} spread={false} color="#f4f1ea" title={JUZ_NAMES[opening]} count={0} thick={8} flap={0} plain
              face={<Face i={opening} w={bigW} />} left={<div className="flow-sheet absolute inset-0" />} right={null}
              onDone={() => onOpenPage(PART_STARTS[opening])} />
          </div>
        </div>
      )}
    </>
  );
}
