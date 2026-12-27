/** رف السور: كتبها بشكل الأجزاء، مائلة ميلة خفيفة يبان معها الكعب، والنقر يفتح السورة في المصحف. */
import React from 'react';
import spine from '../../assets/juz/spine.webp';
import { JUZ_ART, JuzFace, TILT } from './JuzShelf';
import './flow-arrive.css';

const SURAHS: [number, string][] = [[2, 'البقرة'], [1, 'الفاتحة'], [113, 'الفلق'], [114, 'الناس'], [112, 'الإخلاص']];
/** لفة الكتاب: ٠ كعب و١ واجهة */
const P = 0.75, C = 1 - P;
const GAP = 5, SIDE = 16;

export function SurahShelf({ left, width, bottom, height, onOpen }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
  /** طول الكتاب مثل الأجزاء */
  height: number;
  onOpen: (surah: number) => void;
}) {
  // يصغر الطول إذا لم تتسع الخمسة لعرض الرف
  const per = JUZ_ART * P + (91 / 1008) * C;
  const h = Math.min(height, (width - SIDE * 2 - GAP * (SURAHS.length - 1)) / (per * SURAHS.length));
  const faceW = h * JUZ_ART, spineW = h * (91 / 1008), thin = spineW * C, step = thin + faceW * P + GAP;
  return (
    <div className="absolute" style={{ left, width, top: bottom - h, height: h }}>
      {SURAHS.map(([n, name], i) => (
        <div key={n} className="absolute top-0 h-full" style={{ right: SIDE + i * step, width: spineW }}>
          <button type="button" aria-label={`سورة ${name}`} onClick={() => onOpen(n)} className="aan-bk block w-full h-full cursor-pointer" style={{ '--d': `${0.09 + i * 0.05}s` } as React.CSSProperties}>
            <span aria-hidden="true" className="absolute right-0 bottom-0 h-[2px]" style={{ zIndex: -1, width: thin + faceW * P, boxShadow: '0 2px 2px rgba(0,0,0,.4), 0 4px 6px rgba(0,0,0,.36)' }} />
            <span aria-hidden="true" className="absolute right-0" style={{ width: faceW, height: spineW, bottom: '100%', transformOrigin: '100% 100%', transform: `matrix(${P}, ${C * TILT}, ${-C}, ${P * TILT}, ${-thin}, 0)`,
              background: 'linear-gradient(270deg,rgba(0,0,0,0) 10%,rgba(40,34,26,.3)),repeating-linear-gradient(180deg,#faf8f2 0 1.6px,#cfcabd 1.6px 2.4px)' }} />
            <span className="absolute right-0 top-0 h-full overflow-hidden rounded-b-[2px]" style={{ width: faceW, transformOrigin: '100% 100%', transform: `matrix(${P}, ${C * TILT}, 0, 1, ${-thin}, 0)` }}>
              <JuzFace name={`سورة\n${name}`} w={faceW} />
            </span>
            <span aria-hidden="true" className="absolute right-0 top-0 w-full h-full" style={{ transformOrigin: '100% 100%', transform: `matrix(${C}, ${-P * TILT}, 0, 1, 0, ${-spineW * P * TILT})` }}>
              <img src={spine} alt="" draggable={false} className="absolute inset-0 w-full h-full max-w-none" />
              <span className="absolute inset-0" style={{ background: 'linear-gradient(90deg,rgba(0,0,0,.3),rgba(0,0,0,.05) 26%,rgba(0,0,0,0) 55%,rgba(0,0,0,.18))' }} />
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
