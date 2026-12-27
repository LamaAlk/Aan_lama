/**
 * ذكر فلو: كل ملف دفتر سستة طولي (مقاس A5) بغلاف بيج، عنوانه على الغلاف.
 * الكعب يمينًا لأنه دفتر عربي، وتظهر حواف الورق أسفله ويساره.
 */
import React from 'react';
import leatherGrain from '../../assets/flow/leather-grain.webp';
import { LEATHERS, LEATHER_BLACK, LEATHER_BROWN, leatherInside, leatherOutside } from './FlowLeather';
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

export const DEFAULT_COVER = '#3a3a3d';
/** أغلفة الدفاتر: الجلد الأسود والبني، ثم درجات الأبيض والرمادي */
export const BOOK_COLORS = [LEATHER_BLACK, LEATHER_BROWN, '#fbfbfa', '#e4e4e2', '#bdbdbd', '#8e8e91', '#636367', DEFAULT_COVER, '#222224'];
/** اللون المحفوظ إن كان منها، وإلا رمادي رسمي ثابت لكل دفتر */
export const greyOf = (color: string | undefined, id: string) =>
  color && BOOK_COLORS.includes(color) ? color : ['#222224', DEFAULT_COVER, '#636367', '#8e8e91'][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4];
/** جلد الغلاف بلونه؛ الضوء والحبيبات فوق اللون */
export const coverBackground = (color: string, angle = 170): React.CSSProperties => leatherOutside(color, angle) ?? ({
  backgroundColor: color,
  backgroundImage: `linear-gradient(${angle}deg,rgba(255,255,255,.13),rgba(255,255,255,0) 42%,rgba(0,0,0,.35)),url(${leatherGrain})`,
  backgroundSize: 'auto,60px',
  backgroundBlendMode: 'normal,soft-light',
});
/** خلفية الدفتر المفتوح: جلد أملس بلا حبيبات */
export const smoothBackground = (color: string): React.CSSProperties => leatherInside(color) ?? ({
  backgroundColor: color,
  backgroundImage: 'linear-gradient(170deg,rgba(255,255,255,.13),rgba(255,255,255,0) 42%,rgba(0,0,0,.35))',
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
    </div>
    <div aria-hidden="true" className="absolute flex justify-center font-alexandria pointer-events-none opacity-50" style={{ left: PAGES, right: SPINE_W, bottom: '8%', color: 'var(--ink)', fontSize: 13 }}>لمى</div>
    <div className="aan-notebook-front absolute flex flex-col items-center px-4" style={{ left: PAGES, right: SPINE_W, top: 0, bottom: PAGES }}>
      <div className="absolute inset-x-4 flex flex-col items-center gap-2 text-center font-alexandria" style={{ top: '50%', color: 'var(--ink)' }}>
        <div className={`w-full font-bold ${LEATHERS[color] ? 'lt-press' : ''}`} style={{ fontSize: 24 }}>{title}</div>
        <span className="opacity-60" style={{ fontSize: 12 }}>{toAr(count)} بطاقة</span>
      </div>
      <div className="mt-auto mb-[100px] w-full flex justify-center">{children}</div>
    </div>
  </div>
);
