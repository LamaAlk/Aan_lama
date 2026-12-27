/** رف السور تحت رف الأجزاء: كتابها المرسوم وعليه اسم السورة، والنقر يفتحها في المصحف. */
import React from 'react';
import { SurahBookCover } from './FlowLayers';

const SURAHS: [number, string][] = [[2, 'البقرة'], [1, 'الفاتحة'], [113, 'الفلق'], [114, 'الناس'], [112, 'الإخلاص']];
/** مقاس زر الكتاب في SurahBookCover، وما تحت رسمة الكتاب من فراغ شفاف */
const W = 62, H = 85, FOOT = 2;
const GAP = 8, SIDE = 16;

export function SurahShelf({ left, width, bottom, height, onOpen }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** أقصى طول للكتاب */
  height: number;
  onOpen: (surah: number) => void;
}) {
  const scale = Math.min(height / H, (width - SIDE * 2 - GAP * (SURAHS.length - 1)) / (W * SURAHS.length));
  return (
    <div dir="rtl" className="absolute flex items-end justify-start" style={{ left: left + SIDE, width: width - SIDE * 2, top: bottom - H * scale + FOOT * scale, height: H * scale, gap: GAP }}>
      {SURAHS.map(([n, name]) => (
        <div key={n} className="shrink-0" style={{ width: W * scale, height: H * scale }}>
          <div style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: '100% 0' }}>
            <SurahBookCover name={name} onClick={() => onOpen(n)} />
          </div>
        </div>
      ))}
    </div>
  );
}
