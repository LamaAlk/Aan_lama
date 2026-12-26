/**
 * ذكر فلو: كل ملف دفتر رسمي طولي (مقاس A5) بغلاف جلدي أسود، عنوانه على الغلاف.
 * الكعب يمينًا بأضلاعه لأنه دفتر عربي، وتظهر حواف الورق أسفله ويساره.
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

/** الدفتر المغلق. `children` أزراره فوق الغلاف. */
export const FlowNotebookCover: React.FC<{
  title: React.ReactNode;
  count: number;
  /** في الدفاتر المتراصة يُكتب العنوان في أعلى الغلاف حيث يبقى ظاهرًا */
  packed?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  /** a click on the notebook itself (not on its buttons) */
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  className?: string;
  children?: React.ReactNode;
}> = ({ title, count, packed, onPointerDown, onClick, className = 'cursor-grab active:cursor-grabbing', children }) => (
  <div
    onPointerDown={onPointerDown}
    onClick={onClick}
    className={`relative mx-auto w-full select-none ${className}`}
    style={{ aspectRatio: BOOK_RATIO, maxWidth: NOTEBOOK_W }}
  >
    <div aria-hidden="true" className="absolute" style={{ left: 3, right: 10, top: PAGES, bottom: 0, borderRadius: '8px 4px 4px 8px', background: 'repeating-linear-gradient(180deg,#efebe2 0 1.5px,#b9b3a6 1.5px 2.5px)' }} />
    <div aria-hidden="true" className="absolute" style={{ left: PAGES, right: 0, top: 0, bottom: PAGES, borderRadius: '8px 12px 12px 8px', backgroundColor: '#1c1c1c', backgroundImage: `linear-gradient(170deg,rgba(255,255,255,.13),rgba(255,255,255,0) 42%,rgba(0,0,0,.35)),url(${leatherGrain})`, backgroundSize: 'auto,60px', backgroundBlendMode: 'normal,soft-light', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.2), 0 2px 4px rgba(0,0,0,.45)' }}>
      <div className="absolute inset-y-0 right-0" style={{ width: SPINE_W, borderRadius: '0 12px 12px 0', background: 'linear-gradient(90deg,rgba(0,0,0,.75) 0 2px,rgba(255,255,255,.12) 3px,rgba(255,255,255,.05) 24%,rgba(255,255,255,.17) 55%,rgba(0,0,0,.5))' }} />
      {['16%', '38%', '62%', '84%'].map((top) => (
        <div key={top} className="absolute right-0" style={{ width: SPINE_W - 3, top, height: 7, borderRadius: 4, background: 'linear-gradient(180deg,#575757,#2a2a2a 45%,#070707)' }} />
      ))}
    </div>
    <div className="aan-notebook-front absolute flex flex-col items-center px-4" style={{ left: PAGES, right: SPINE_W, top: 0, bottom: PAGES }}>
      <div className="absolute inset-x-4 flex flex-col items-center gap-2 text-center font-alexandria text-[#EDE7DB]" style={{ top: packed ? 12 : '27%' }}>
        <div className="w-full font-bold" style={{ fontSize: packed ? 16 : 24 }}>{title}</div>
        {!packed && <span className="opacity-60" style={{ fontSize: 12 }}>{toAr(count)} بطاقة</span>}
      </div>
      <div className="mt-auto mb-12 w-full flex justify-center">{children}</div>
    </div>
  </div>
);

/** Phone: how tall a closed notebook is, and how much of each one shows above the next. */
export const GATHERED_H = NOTEBOOK_W / BOOK_RATIO;
export const PACKED_STEP = 96;
/** Stacked by scrolling: the edge (with the name) each notebook keeps in view behind the next. */
export const PACKED_EDGE = 50;
export const PACKED_TOP = 112;
/** The shadow that separates a notebook from the one behind it. */
export const PACKED_SHADOW = 'drop-shadow(0 -5px 9px rgba(22,21,19,0.24))';

/**
 * Phone: a closed notebook packed behind the next one; only the next one covers its lower part,
 * so its name sits on the strip that stays in view. A tap opens it.
 */
export const FlowPackedFile: React.FC<{
  name: string;
  count: number;
  onOpen: () => void;
}> = ({ name, count, onOpen }) => (
  <div
    role="button"
    tabIndex={0}
    onClick={onOpen}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen();
      }
    }}
    aria-expanded={false}
    title={`فتح دفتر ${name}`}
    className="relative w-full"
    style={{ filter: PACKED_SHADOW }}
  >
    <FlowNotebookCover title={<span className="block truncate">{name}</span>} count={count} packed className="cursor-pointer" />
  </div>
);
