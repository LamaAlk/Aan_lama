/**
 * القفز إلى قسم أو ورقة بعيدة: تنقلب الأوراق التي بينهما متلاحقة، بعددها الفعلي (وفوق العشر تُختصر إلى عشر).
 * الرجوع نفس الحركة معكوسة. transform وopacity فقط.
 */
import React, { useLayoutEffect, useRef } from 'react';
import { Strip } from './FlowOpening';

const LEAF_MS = 640, MOST = 10;
/** كم ورقة تظهر، وكم بين ورقة وأختها، والمدة كلها */
export const riffleTime = (leaves: number) => {
  const n = Math.min(MOST, leaves), gap = n > 1 ? Math.min(130, 900 / (n - 1)) : 0;
  return { n, gap, total: LEAF_MS + (n - 1) * gap };
};

export const FlowRiffle: React.FC<{
  w: number;
  spread: boolean;
  /** عدد الأوراق بين الموضعين */
  leaves: number;
  /** رجوع: تُعرض الحركة من آخرها */
  back: boolean;
  /** بترتيب التقدم: الورقة اليسرى تحت آخر ورقة، ووجه أول ورقة، وظهر آخر ورقة، والورقة اليمنى قبل البدء (الأخيرتان في الفتحة) */
  base: React.ReactNode;
  first: React.ReactNode;
  last: React.ReactNode;
  right: React.ReactNode;
  /** اسم ما في الورقة العابرة، f من ٠ إلى ١ بين الموضعين */
  label: (f: number) => string;
}> = ({ w, spread, leaves, back, base, first, last, right, label }) => {
  const root = useRef<HTMLDivElement>(null), { n, gap, total } = riffleTime(leaves);
  useLayoutEffect(() => {
    if (back) root.current?.getAnimations({ subtree: true }).forEach((a) => { a.playbackRate = -1; a.currentTime = total; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const passing = (f: number, r = false) => <div className={`flow-sheet ${r ? 'flow-sheet-r' : ''} absolute inset-0 grid place-items-center text-center px-8 text-[#1B1A18] dark:text-[#F3EFE7]`} style={{ fontSize: 15 }}>{label(f)}</div>;
  return (
    <div ref={root} aria-hidden="true" className="aan-riffle absolute inset-0 pointer-events-none" style={{ zIndex: 10, perspective: w * 7, perspectiveOrigin: `${w}px 50%`, '--ms': `${LEAF_MS * 2}ms` } as React.CSSProperties}>
      <div className="absolute inset-y-0 left-0" style={{ width: w }}>{base}</div>
      {spread && <div className="absolute inset-y-0 right-0" style={{ width: w }}>{right}</div>}
      <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="aan-o-flip absolute inset-y-0 left-0" style={{ width: w, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', animationDelay: `${i * gap}ms`, '--z0': `${(n - i) * 0.6}px`, '--z1': `${(i + 1) * 0.6}px` } as React.CSSProperties}>
            <Strip i={0} n={4} w={w} front={i ? passing(i / n) : first} back={!spread ? <div className="flow-sheet flow-sheet-r absolute inset-0" /> : i === n - 1 ? last : passing((i + 0.5) / n, true)} />
          </div>
        ))}
      </div>
    </div>
  );
};
