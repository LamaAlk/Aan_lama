/**
 * فتح دفتر ذكر فلو مجسمًا: الدفتر المغلق بسمكه مائل في الفضاء، ثم يدور غلافه حول الكعب (يمينًا)،
 * وتلحقه ورقات تنثني وهي تنقلب، ويستقيم الدفتر حتى يطابق الدفتر المفتوح تمامًا.
 */
import React, { useEffect } from 'react';
import { BinderRings } from './FlowBinder';
import { FlowNotebookCover, NOTEBOOK_W, coverBackground, smoothBackground } from './FlowLayers';

export const OPEN_MS = 1700;
const STRIPS = 6, LEAVES = 3;
const hidden: React.CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };

/** ورقة من شرائح متداخلة من الكعب إلى الطرف، فتنثني أثناء قلبها */
function Strip({ i, w, front, back }: { i: number; w: number; front: React.ReactNode; back: React.ReactNode }) {
  const s = w / STRIPS;
  return (
    <div className={i ? 'aan-o-bend absolute top-0 h-full' : 'absolute top-0 h-full'}
      style={{ width: s, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', ...(i ? { right: '100%' } : { right: 0 }) }}>
      {[false, true].map((rear) => (
        <div key={String(rear)} className="absolute inset-y-0 overflow-hidden" style={{ ...hidden, left: -0.5, right: -0.5, transform: rear ? 'rotateY(180deg)' : 'translateZ(.3px)' }}>
          <div className="absolute top-0 h-full" style={{ width: w, left: (rear ? -i * s : -(w - (i + 1) * s)) + 0.5 }}>{rear ? back : front}</div>
          <div className="aan-o-shade absolute inset-0 bg-black" />
        </div>
      ))}
      {i < STRIPS - 1 && <Strip i={i + 1} w={w} front={front} back={back} />}
    </div>
  );
}

/** جلد مرن: شرائح متداخلة من الكعب إلى الطرف، ينحني طرفها وهو يتأخر عن الحركة */
function Leather({ i, w, color }: { i: number; w: number; color: string }) {
  const s = w / STRIPS, end = i === STRIPS - 1;
  return (
    <div className={i ? 'aan-o-curl absolute top-0 h-full' : 'absolute top-0 h-full'}
      style={{ width: s, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', ...(i ? { right: '100%' } : { right: 0 }) }}>
      <div className="absolute inset-y-0" style={{ left: -0.6, right: -0.6, borderRadius: end ? '10px 0 0 10px' : 0, ...smoothBackground(color) }} />
      {!end && <Leather i={i + 1} w={w} color={color} />}
    </div>
  );
}

export function FlowOpening({ w, h, spread, color, title, count, thick, left, right, onDone, flap }: {
  w: number;
  h: number;
  spread: boolean;
  color: string;
  title: string;
  count: number;
  /** سماكة رصّة الورق الحقيقية */
  thick: number;
  /** الورقة التي تحت الغلاف */
  left: React.ReactNode;
  /** الورقة المقابلة، على آخر ورقة تنقلب (في الفتحة فقط) */
  right: React.ReactNode;
  onDone: () => void;
  /** عرض طيّة الجلد المطوية فوق الغلاف، أو صفر */
  flap: number;
}) {
  // ضمانة: لا يبقى الدفتر مخفيًا لو لم يصل حدث نهاية الحركة
  useEffect(() => {
    const t = window.setTimeout(onDone, OPEN_MS + 250);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const T = Math.max(4, Math.round(thick * 1.6)), u = w / 15;
  const edges = (dir: number) => `repeating-linear-gradient(${dir}deg,#f6f2e9 0 1.5px,#b9b3a6 1.5px 2.5px)`;
  const blank = <div className="flow-sheet absolute inset-0" />;
  const spineX = w;
  return (
    <div aria-hidden="true" className="aan-o pointer-events-none absolute top-0 left-0 z-30" dir="ltr"
      style={{ width: w * (spread ? 2 : 1), height: h, perspective: w * 7, '--ms': `${OPEN_MS}ms`, '--from': `${spread ? w / 2 : 0}px` } as React.CSSProperties}>
      <div className="aan-o-book absolute inset-0" style={{ transformStyle: 'preserve-3d', transformOrigin: `${spread ? w : w / 2}px 50%` }}
        onAnimationEnd={(e) => { if (e.target === e.currentTarget) onDone(); }}>
        {/* ظل الدفتر على ما تحته */}
        <div className="absolute" style={{ left: 0, width: w, top: 0, height: h, transform: `translateZ(${-T - 2}px)`, borderRadius: 12, boxShadow: '0 26px 44px rgba(0,0,0,.5)' }} />
        {/* الغلاف الخلفي، وحواف الورق بسمكها: اليسار والأسفل والأعلى */}
        <div className="aan-o-board absolute" style={{ left: -9, width: w + 9, top: -8, height: h + 20, borderRadius: '10px 4px 4px 10px', boxShadow: '0 18px 34px rgba(0,0,0,.45)', '--T': `${-T}px`, ...smoothBackground(color) } as React.CSSProperties} />
        <div className="aan-o-side absolute top-0" style={{ left: 0, width: T, height: h, transformOrigin: '0 50%', transform: 'rotateY(90deg)', background: edges(90) }} />
        <div className="aan-o-side absolute left-0" style={{ width: w, height: T, top: h - T, transformOrigin: '50% 100%', transform: 'rotateX(-90deg)', background: edges(180) }} />
        {/* كعب الدفتر */}
        <div className="aan-o-side absolute top-0" style={{ left: spineX - T, width: T, height: h, transformOrigin: '100% 50%', transform: 'rotateY(-90deg)', ...coverBackground(color, 90) }} />
        {/* الورقة التي تحت الغلاف، وعليها ظل ما يُرفع عنها */}
        <div className="flow-sheet absolute top-0 left-0" style={{ width: w, height: h }}>
          {left}
          <div className="aan-o-cast absolute inset-0" style={{ background: 'linear-gradient(270deg,rgba(0,0,0,.55),rgba(0,0,0,.12) 55%,transparent)' }} />
        </div>

        {/* الورقات التي تلحق الغلاف؛ آخرها يحمل الورقة المقابلة */}
        {Array.from({ length: LEAVES }, (_, n) => (
          <div key={n} className="aan-o-flip absolute top-0 left-0" style={{ width: w, height: h, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', animationDelay: `${OPEN_MS * (0.36 + n * 0.05)}ms`, '--z0': `${(LEAVES - n) * 0.8}px`, '--z1': `${(n + 2) * 0.8}px` } as React.CSSProperties}>
            <Strip i={0} w={w} front={blank} back={n === LEAVES - 1 && spread ? <div className="flow-sheet flow-sheet-r absolute inset-0">{right}</div> : blank} />
          </div>
        ))}

        {/* الغلاف: وجهه غلاف الدفتر، وباطنه جلد عليه ورقة */}
        <div className="aan-o-flip aan-o-cover absolute top-0 left-0" style={{ width: w, height: h, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', animationDelay: `${OPEN_MS * 0.29}ms`, '--z0': `${(LEAVES + 1) * 0.8}px`, '--z1': '.8px' } as React.CSSProperties}>
          <div className="absolute inset-0" style={hidden}>
            <div style={{ width: NOTEBOOK_W, transform: `scale(${w / NOTEBOOK_W})`, transformOrigin: '0 0' }}>
              <FlowNotebookCover color={color} count={count} title={title} />
            </div>
            <div className="aan-o-shade absolute inset-0 bg-black rounded-lg" />
          </div>
          <div className="absolute inset-0" style={{ ...hidden, transform: 'rotateY(180deg)' }}>
            <div className="absolute" style={{ left: 0, right: -9, top: -8, bottom: -12, borderRadius: '4px 10px 10px 4px', boxShadow: '0 18px 34px rgba(0,0,0,.45)', ...coverBackground(color) }} />
            <div className="flow-sheet flow-sheet-r absolute inset-0" />
            <div className="aan-o-shade absolute inset-0 bg-black" />
          </div>
        </div>

        {flap > 0 && (
          <div className="aan-o-flap absolute" style={{ left: -flap, width: flap, top: -30, height: h + 40, transformOrigin: '100% 50%', transformStyle: 'preserve-3d' }}>
            <Leather i={0} w={flap} color={color} />
          </div>
        )}

        <div className="aan-o-rings absolute inset-0" style={{ transform: `translateZ(${(LEAVES + 3) * 0.8}px)` }}>
          <BinderRings w={w} from={spineX - u * 0.95} to={spineX + u * (spread ? 0.95 : 1.45)} />
        </div>
      </div>
    </div>
  );
}
