/** رف السور: كتبها بأغلفة الأجزاء واقفة مستقيمة بوجهها، والنقر يفتحها بحركة فتح الجزء ثم المصحف. */
import React from 'react';
import { JUZ_ART, JUZ_EVENT, JuzFace } from './JuzShelf';
import './flow-arrive.css';

const SURAHS = [['البقرة', 2], ['الفاتحة', 1], ['الفلق', 604], ['الناس', 604], ['الإخلاص', 604]] as const;
const GAP = 8, SIDE = 16;

export function SurahShelf({ left, width, bottom, height }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** أقصى طول للكتاب */
  height: number;
}) {
  // يصغر الطول إذا لم تتسع الخمسة لعرض الرف
  const h = Math.min(height, (width - SIDE * 2 - GAP * (SURAHS.length - 1)) / (JUZ_ART * SURAHS.length));
  return (
    <div dir="rtl" className="absolute flex justify-start" style={{ left: left + SIDE, width: width - SIDE * 2, top: bottom - h, height: h, gap: GAP }}>
      {SURAHS.map(([name, page], i) => (
        <button key={name} type="button" aria-label={`سورة ${name}`} className="aan-bk relative shrink-0 overflow-hidden rounded-[2px] cursor-pointer"
          onClick={() => window.dispatchEvent(new CustomEvent(JUZ_EVENT, { detail: { page, name: `سورة\n${name}` } }))}
          style={{ width: h * JUZ_ART, height: h, boxShadow: '0 2px 5px rgba(0,0,0,.35)', '--d': `${0.09 + i * 0.05}s` } as React.CSSProperties}>
          <JuzFace name={`سورة\n${name}`} w={h * JUZ_ART} />
        </button>
      ))}
    </div>
  );
}
