/**
 * فتح دفتر ذكر فلو مجسمًا: الدفتر المغلق بسمكه مائل في الفضاء، ثم يدور غلافه حول الكعب (يمينًا)،
 * وتلحقه ورقات تنثني وهي تنقلب، ويستقيم الدفتر حتى يطابق الدفتر المفتوح تمامًا.
 */
import { LeatherText } from './LeatherText';
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BinderRings } from './FlowBinder';
import { CoverRelief, FLAP, NOTEBOOK_W, coverBackground, flapBackground, inkOn, press, smoothBackground } from './FlowLayers';
import { LeatherSheet, coverMotion, flapMotion } from './FlowLeather';

export const OPEN_MS = 2000;
const STRIPS = 6, LEAVES = 3;
const hidden: React.CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };

/** ورقة من شرائح متداخلة من الكعب إلى الطرف، فتنثني أثناء قلبها */
export function Strip({ i, w, front, back, n = STRIPS }: { i: number; w: number; front: React.ReactNode; back: React.ReactNode; /** عدد الشرائح */ n?: number }) {
  const s = w / n;
  return (
    <div className={i ? 'aan-o-bend absolute top-0 h-full' : 'absolute top-0 h-full'}
      style={{ width: s, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', ...(i ? { right: '100%' } : { right: 0 }) }}>
      {[false, true].map((rear) => (
        <div key={String(rear)} className="absolute inset-y-0 overflow-hidden" style={{ ...hidden, left: -0.5, right: -0.5, transform: rear ? 'rotateY(180deg)' : 'translateZ(.3px)' }}>
          <div className="absolute top-0 h-full" style={{ width: w, left: (rear ? -i * s : -(w - (i + 1) * s)) + 0.5 }}>{rear ? back : front}</div>
          <div className="aan-o-shade absolute inset-0 bg-black" />
        </div>
      ))}
      {i < n - 1 && <Strip i={i + 1} w={w} front={front} back={back} n={n} />}
    </div>
  );
}

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** وجه الغلاف: جلد وكعب، والعنوان مضغوط فيه بنفس مواضع الدفتر على الرف */
function CoverFace({ w, h, top, color, title, count }: { w: number; h: number; top: number; color: string; title: string; count: number }) {
  const k = w / NOTEBOOK_W;
  return (
    <div className="absolute inset-0" style={{ ...coverBackground(color), color: inkOn(color) }}>
      <CoverRelief color={color} />
      <div className={`${press(color)} absolute text-right aan-cover-name`} dir="rtl" style={{ left: `${FLAP * 100 + 3}%`, right: '21%', top: top + h * 0.34 }}>
        <div className="font-bold" style={{ fontSize: 28 * k, lineHeight: 1.3 }}><LeatherText text={title} size={28 * k} width={w * 0.42} color={color} light={inkOn(color) !== '#f3efe7'} /></div>
        <div className="opacity-60" style={{ fontSize: 12 * k, marginTop: 6 * k }}>{toAr(count)} بطاقة</div>
      </div>
      <div className={`${press(color)} absolute text-right aan-cover-name opacity-50`} style={{ left: `${FLAP * 100 + 5}%`, top: top + h * 0.87, fontSize: 13 * k }}>لمى</div>
    </div>
  );
}

export function FlowOpening({ w, h, spread, color, title, count, thick, left, right, onDone, flap, onFlap, side, closing, face, plain, ms = OPEN_MS, lip = 29, foot = 10 }: {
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
  /** ما على باطن اللسان، ينفتح معه */
  onFlap?: React.ReactNode;
  /** ما يخرج من طرف الورق: ألسنة الأقسام */
  side?: React.ReactNode;
  /** الإغلاق: نفس حركة الفتح تمشي للخلف، من آخرها أو من حيث وصلت */
  closing?: boolean;
  /** وجه غلاف بديل (أجزاء القرآن) */
  face?: React.ReactNode;
  /** بلا حلقات التجليد */
  plain?: boolean;
  /** مدة الفتح */
  ms?: number;
  /** ارتفاع الجلد فوق الورق حين يكون له لسان */
  lip?: number;
  /** ارتفاع الجلد تحت الورق حين يكون له لسان */
  foot?: number;
}) {
  // ضمانة: لا يبقى الدفتر مخفيًا لو لم يصل حدث نهاية الحركة
  useEffect(() => {
    if (closing) return;
    const t = window.setTimeout(onDone, ms + 250);
    return () => window.clearTimeout(t);
  }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps

  const root = useRef<HTMLDivElement>(null), wasOpening = useRef(!closing);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !closing) return;
    const book = el.querySelector('.aan-o-book')?.getAnimations()[0];
    const from = wasOpening.current ? Math.min(OPEN_MS, Number(book?.currentTime ?? OPEN_MS)) : OPEN_MS;
    // كل الحركات على خط زمني واحد، فتُعاد كلها من اللحظة نفسها للخلف (ومعها انسحاب الدفتر على الجوال)
    [...el.getAnimations({ subtree: true }), ...(el.closest('.aan-open-slide')?.getAnimations() ?? [])].forEach((a) => { a.playbackRate = -1; a.currentTime = from; });
    const out = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.min(260, from), delay: Math.max(0, from - 260), fill: 'both' });
    const t = window.setTimeout(onDone, from);
    return () => { window.clearTimeout(t); out.cancel(); };
  }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps

  const T = Math.max(4, Math.round(thick * 1.6)), u = w / 15;
  const edges = (dir: number) => `repeating-linear-gradient(${dir}deg,#f6f2e9 0 1.5px,#b9b3a6 1.5px 2.5px)`;
  const blank = <div className="flow-sheet absolute inset-0" />;
  const spineX = w;
  // الغلاف واللسان والظهر قطعة جلد واحدة بارتفاع واحد. out: بروزها عن الورق
  const out = 9, top = flap ? -lip : -8, tall = h + (flap ? lip + foot : 20), piece = flap + w * (spread ? 2 : 1) + (spread ? out : 0);
  /** الظهر يدخل تحت جذر اللسان فلا يبان بينهما خط */
  const tuck = flap ? 4 : 0;
  const cover = useMemo(() => coverMotion(w + out), [w]);
  const reach = T + (LEAVES + 1) * 0.8 + 6, tongue = useMemo(() => flapMotion(flap - out, reach), [flap, reach]);
  const edge = `color-mix(in srgb, ${color} 72%, #000)`;
  return (
    <div ref={root} aria-hidden="true" className="aan-o pointer-events-none absolute top-0 left-0 z-30" dir="ltr"
      style={{ width: w * (spread ? 2 : 1), height: h, perspective: w * 7, '--ms': `${ms}ms`, '--from': `${spread ? w / 2 : 0}px` } as React.CSSProperties}>
      <div className="aan-o-book absolute inset-0" style={{ transformStyle: 'preserve-3d', transformOrigin: `${spread ? w : w / 2}px 50%` }}
        onAnimationEnd={(e) => { if (e.target === e.currentTarget && !closing) onDone(); }}>
        {/* ظل الدفتر على ما تحته، يتحول إلى ظل الدفتر المفتوح كاملًا */}
        <div className="lt-rest absolute" style={{ left: -(flap || out), width: piece + (flap ? 0 : out), top, height: tall, transform: `translateZ(${-T - 2}px)`, borderRadius: 10, boxShadow: flap ? '0 18px 34px rgba(0,0,0,.45), 0 3px 8px rgba(0,0,0,.35)' : '0 18px 34px rgba(0,0,0,.55), 0 3px 8px rgba(0,0,0,.45)' }} />
        <div className="lt-cast absolute" style={{ left: 0, width: w, top: 0, height: h, transform: `translateZ(${-T - 2}px)`, borderRadius: 12, boxShadow: '0 26px 44px rgba(0,0,0,.5), 0 18px 34px rgba(0,0,0,.45)' }} />
        {/* الغلاف الخلفي، وحواف الورق بسمكها: اليسار والأسفل والأعلى */}
        <div className="aan-o-board absolute" style={{ left: -out - tuck, width: w + out + tuck + 2, top, height: tall, overflow: 'hidden', borderRadius: flap ? '0 4px 4px 0' : '10px 4px 4px 10px', '--T': `${-T}px` } as React.CSSProperties}>
          <div className="absolute inset-y-0" style={{ left: -(flap ? flap - out - tuck : 0), width: piece, ...smoothBackground(color) }}>{onFlap}</div>
        </div>
        <div className="aan-o-side absolute top-0" style={{ left: 0, width: T, height: h, transformOrigin: '0 50%', transform: 'rotateY(90deg)', background: edges(90) }} />
        <div className="aan-o-side absolute left-0" style={{ width: w, height: T, top: h - T, transformOrigin: '50% 100%', transform: 'rotateX(-90deg)', background: edges(180) }} />
        {/* كعب الدفتر */}
        <div className="aan-o-side absolute" style={{ left: spineX - T, width: T, top, height: tall, transformOrigin: '100% 50%', transform: 'rotateY(-90deg)', ...coverBackground(color) }} />
        {side}
        {/* الورقة التي تحت الغلاف، وعليها ظل ما يُرفع عنها */}
        <div className="flow-sheet absolute top-0 left-0" style={{ width: w, height: h }}>
          {left}
          <div className="aan-o-cast absolute inset-0" style={{ background: 'linear-gradient(270deg,rgba(0,0,0,.55),rgba(0,0,0,.12) 55%,transparent)' }} />
        </div>

        {/* الورقات التي تلحق الغلاف؛ آخرها يحمل الورقة المقابلة */}
        {Array.from({ length: LEAVES }, (_, n) => (
          <div key={n} className="aan-o-flip absolute top-0 left-0" style={{ width: w, height: h, transformStyle: 'preserve-3d', transformOrigin: '100% 50%', animationDelay: `${ms * (0.36 + n * 0.05)}ms`, '--z0': `${(LEAVES - n) * 0.8}px`, '--z1': `${(n + 2) * 0.8}px` } as React.CSSProperties}>
            <Strip i={0} w={w} front={blank} back={n === LEAVES - 1 && spread ? <div className="flow-sheet flow-sheet-r absolute inset-0">{right}</div> : blank} />
          </div>
        ))}

        {/* الغلاف: جلد ينثني عند الكعب ويلحق طرفه، وباطنه عليه ورقة */}
        <div className="lt-root absolute" style={{ left: -out, top, transformStyle: 'preserve-3d', '--z0': `${(LEAVES + 1) * 0.8 + 1}px` } as React.CSSProperties}>
          <LeatherSheet motion={cover} h={tall} ms={ms} edge={edge}
            front={face ?? <CoverFace w={w} h={h} top={-top} color={color} title={title} count={count} />}
            back={(
              <div className="absolute inset-0 overflow-hidden">
                {/* الباطن قطعة واحدة على عرض الدفتر كله، وهذا نصفها الأيمن */}
                <div className="absolute inset-y-0" style={{ left: spread ? -(flap + w) : 0, width: spread ? piece : w + out, ...smoothBackground(color) }} />
                <div className="flow-sheet flow-sheet-r absolute left-0" style={{ top: -top, width: w, height: h }} />
              </div>
            )} />
        </div>

        {/* اللسان: ملفوف حول سماكة الدفتر، ينفك ويستلقي على امتداد الغلاف الخلفي */}
        {flap > 0 && (
          <>
            <div className="lt-ground absolute" style={{ left: -flap, width: flap - out + 20, top, height: tall, transform: `translateZ(${-T - 1}px) translateY(14px)` }} />
            {/* ظل طرف اللسان على وجه الغلاف قبل أن يرتفع */}
            <div className="lt-under absolute" style={{ left: -out, width: flap - out - Math.min((flap - out) * 0.5, (Math.PI / 2) * reach) + 14, top: top + 4, height: tall - 8, transform: `translateZ(${(LEAVES + 1) * 0.8 + 2.4}px)` }} />
            <div className="aan-o-board absolute" style={{ left: -flap, top, transformStyle: 'preserve-3d', '--T': `${-T}px` } as React.CSSProperties}>
              <LeatherSheet motion={tongue} h={tall} ms={ms} edge={edge}
                front={<div className="absolute left-0 inset-y-0" style={{ width: piece, ...smoothBackground(color) }}>{onFlap}</div>}
                back={<div className="absolute inset-0" style={flapBackground(color)} />} />
            </div>
          </>
        )}

        <div className="aan-o-rings absolute inset-0" style={{ transform: `translateZ(${(LEAVES + 3) * 0.8}px)` }}>
          {!plain && <BinderRings w={w} from={spineX - u * 0.95} to={spineX + u * (spread ? 0.95 : 1.45)} />}
        </div>
      </div>
    </div>
  );
}
