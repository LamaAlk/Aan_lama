/**
 * ذكر فلو: كل ملف دفتر سستة طولي (مقاس A5) بغلاف بيج، عنوانه على الغلاف.
 * الكعب يمينًا لأنه دفتر عربي، وتظهر حواف الورق أسفله ويساره.
 */
import React from 'react';
import leatherGrain from '../../assets/flow/leather-grain.webp';
import surahBook from '../../assets/flow/surah-book.webp';

export type FlowKind = 'ayah' | 'ayat' | 'surah' | 'dua' | 'note';
export const FLOW_KIND_LABEL: Record<FlowKind, string> = {
  ayah: 'آية',
  ayat: 'آيات',
  surah: 'سورة',
  dua: 'دعاء',
  note: 'ملاحظة',
};

/** Her book (the surah cover) with the surah's name written on it. */
export const SurahBookCover: React.FC<{ name: string; onClick?: () => void; className?: string }> = ({
  name,
  onClick,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    title={`فتح سورة ${name} في المصحف`}
    className={`relative shrink-0 w-[62px] h-[85px] cursor-pointer ${className}`}
  >
    <img src={surahBook} alt="" draggable={false} className="absolute inset-0 w-full h-full object-contain select-none" />
    <span className="absolute inset-0 pl-[8%] flex flex-col items-center justify-center text-white font-quran leading-[1.35] text-center">
      <span className="text-[10px]">سورة</span>
      <span className="text-[12px] px-1">{name}</span>
    </span>
  </button>
);

/** مقاس الدفتر A5 (العرض إلى الارتفاع)، للغلاف وللأوراق */
export const BOOK_RATIO = 148 / 210;
/** عرض الدفتر المغلق */
export const NOTEBOOK_W = 300;

/** غلاف الملف: عرض كعبه، وسمك حواف الورق */
const SPINE_W = 34, PAGES = 10;

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const DEFAULT_COVER = '#efe6d4';
/** جلد الغلاف بلونه؛ الضوء والحبيبات فوق اللون */
export const coverBackground = (color: string, angle = 170): React.CSSProperties => ({
  backgroundColor: color,
  backgroundImage: `linear-gradient(${angle}deg,rgba(255,255,255,.13),rgba(255,255,255,0) 42%,rgba(0,0,0,.35)),url(${leatherGrain})`,
  backgroundSize: 'auto,60px',
  backgroundBlendMode: 'normal,soft-light',
});
/** لون الكتابة على الغلاف: داكن على الألوان الفاتحة */
export const inkOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#1c1a16' : '#f3efe7';
};

/** الدفتر المغلق. `children` أزراره فوق الغلاف. */
export const FlowNotebookCover: React.FC<{
  title: React.ReactNode;
  count: number;
  color?: string;
  children?: React.ReactNode;
}> = ({ title, count, color = DEFAULT_COVER, children }) => (
  <div
    className="relative mx-auto w-full select-none"
    style={{ aspectRatio: BOOK_RATIO, maxWidth: NOTEBOOK_W, '--ink': inkOn(color) } as React.CSSProperties}
  >
    <div aria-hidden="true" className="absolute" style={{ left: 3, right: 10, top: PAGES, bottom: 0, borderRadius: '8px 4px 4px 8px', background: 'repeating-linear-gradient(180deg,#efebe2 0 1.5px,#b9b3a6 1.5px 2.5px)' }} />
    <div aria-hidden="true" className="absolute" style={{ left: PAGES, right: 0, top: 0, bottom: PAGES, borderRadius: '8px 12px 12px 8px', ...coverBackground(color), boxShadow: 'inset 0 1px 0 rgba(255,255,255,.2), 0 2px 4px rgba(0,0,0,.45)' }}>
      {/* كعب السستة من برا: أملس يغطي الحلقات */}
      <div className="absolute inset-y-0 right-0" style={{ width: SPINE_W, borderRadius: '0 12px 12px 0', background: 'linear-gradient(90deg,rgba(0,0,0,.28) 0 1px,rgba(255,255,255,.3) 2px,rgba(255,255,255,0) 45%,rgba(0,0,0,.2))' }} />
      {/* مسامير الزوايا */}
      {[{ left: 7, top: 7 }, { left: 7, bottom: 7 }, { right: SPINE_W + 4, top: 7 }, { right: SPINE_W + 4, bottom: 7 }].map((at, i) => (
        <span key={i} className="absolute rounded-full" style={{ ...at, width: 7, height: 7, background: 'radial-gradient(circle at 35% 30%,#fff,#cfcac2 45%,#7c756b)', boxShadow: '0 1px 2px rgba(0,0,0,.4)' }} />
      ))}
    </div>
    {/* الخيط المخطط ولوحة الاسم كما في السستة */}
    <svg aria-hidden="true" className="absolute pointer-events-none" viewBox="0 0 182 220" preserveAspectRatio="none" style={{ left: PAGES, right: 0, top: 0, width: `calc(100% - ${PAGES}px)`, height: `calc(100% - ${PAGES}px)` }}>
      <line x1="170" y1="35" x2="9" y2="106" stroke="#f4e2bd" strokeWidth="2.6" />
      <line x1="170" y1="35" x2="9" y2="106" stroke="#b4321f" strokeWidth="2.6" strokeDasharray="4 4" />
      {[[170, 35], [9, 106]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.4" fill="none" stroke="#a9a298" strokeWidth="2.2" />)}
    </svg>
    <div aria-hidden="true" className="absolute flex items-center justify-center font-alexandria font-semibold pointer-events-none" style={{ left: '30%', width: '33%', top: '79%', height: '8%', background: '#f4e2bd', color: '#5a2210', border: '2px solid #7a2f17', fontSize: 16 }}>لمى</div>
    <div className="aan-notebook-front absolute flex flex-col items-center px-4" style={{ left: PAGES, right: SPINE_W, top: 0, bottom: PAGES }}>
      <div className="absolute inset-x-4 flex flex-col items-center gap-2 text-center font-alexandria" style={{ top: '50%', color: 'var(--ink)' }}>
        <div className="w-full font-bold" style={{ fontSize: 24 }}>{title}</div>
        <span className="opacity-60" style={{ fontSize: 12 }}>{toAr(count)} بطاقة</span>
      </div>
      <div className="mt-auto mb-12 w-full relative flex justify-center">{children}</div>
    </div>
  </div>
);
