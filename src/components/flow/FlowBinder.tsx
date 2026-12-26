/**
 * سستة دفتر ذكر فلو، بمقاسات ملف «سستة لمى السادة»: ورقة ١٥×٢١سم، ست حلقات على مجموعتين
 * (بين الحلقات ٢٢ملم وبين المجموعتين ٥٤ملم)، قطر الحلقة ٢٤ملم وسلكها ٢٫٤ملم.
 */
import React from 'react';

const RINGS = [34, 56, 78, 132, 154, 176].map((mm) => (mm / 210) * 100);
const GOLD = 'linear-gradient(180deg,#fff3c4,#e2bd5c 35%,#96701f 75%,#cfa646)';

/** ثقوب الورقة على مواضع الحلقات، تنقلب مع الورقة */
export const Holes: React.FC<{ side: 'left' | 'right'; w: number }> = ({ side, w }) => {
  const u = w / 15, d = u * 0.56;
  return (
    <>
      {RINGS.map((top) => (
        <span key={top} data-hole aria-hidden="true" className="absolute rounded-full pointer-events-none"
          style={{ top: `${top}%`, [side]: u * 0.75 - d / 2, width: d, height: d, marginTop: -d / 2, background: '#3a2318', boxShadow: `0 0 0 ${u * 0.08}px rgba(90,55,30,.45)` }} />
      ))}
    </>
  );
};

/** مسطرة السستة وعمودها تحت الورق. x موضع العمود من يسار الدفتر */
export const BinderBar: React.FC<{ x: number; w: number; h: number }> = ({ x, w, h }) => {
  const u = w / 15;
  return (
    <div aria-hidden="true" className="absolute pointer-events-none" style={{ left: x - u * 1.45, width: u * 2.9, top: u * 0.1, height: h - u * 0.2, zIndex: -1, borderRadius: u * 0.14, background: '#8a6a24', boxShadow: '0 4px 10px rgba(0,0,0,.45)' }}>
      <div className="absolute rounded-full" style={{ left: u * 1.11, width: u * 0.68, top: u * 0.05, bottom: u * 0.05, background: 'linear-gradient(90deg,#96701f,#fff0b8 40%,#e2bd5c 60%,#7f5d18)' }} />
    </div>
  );
};

/** الحلقات فوق الورق، من ثقب إلى ما يقابله */
export const BinderRings: React.FC<{ from: number; to: number; w: number }> = ({ from, to, w }) => {
  const u = w / 15, t = Math.max(3, u * 0.24);
  return (
    <>
      {RINGS.map((top) => (
        <div key={top} aria-hidden="true" className="absolute pointer-events-none rounded-full"
          style={{ left: from, width: to - from, top: `${top}%`, height: t, marginTop: -t / 2, zIndex: 25, background: GOLD, boxShadow: `0 ${t * 0.7}px ${t * 0.8}px rgba(0,0,0,.35)` }} />
      ))}
    </>
  );
};
