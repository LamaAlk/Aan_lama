/**
 * ذكر فلو: كل ملف دفتر سستة طولي (مقاس A5) بغلاف بيج، عنوانه على الغلاف.
 * الكعب يمينًا لأنه دفتر عربي، وتظهر حواف الورق أسفله ويساره.
 */
import React from 'react';
import leatherGrain from '../../assets/flow/leather-grain.webp';
import { LEATHERS, LEATHER_BLACK, LEATHER_BROWN, LEATHER_WHITE, COVER_RELIEF, leatherFlap, leatherInside, leatherOutside } from './FlowLeather';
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
/** ما يغطيه اللسان المطوي من وجه الغلاف */
export const FLAP = 0.34;

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const DEFAULT_COVER = '#3a3a3d';
/** أغلفة الدفاتر: الجلد الأسود والبني والأبيض، ثم درجات الرمادي */
export const BOOK_COLORS = [LEATHER_BLACK, LEATHER_BROWN, LEATHER_WHITE, '#e4e4e2', '#bdbdbd', '#8e8e91', '#636367', DEFAULT_COVER, '#222224'];
/** اللون المحفوظ إن كان منها، وإلا رمادي رسمي ثابت لكل دفتر */
export const greyOf = (color: string | undefined, id: string) =>
  color && BOOK_COLORS.includes(color) ? color : ['#222224', DEFAULT_COVER, '#636367', '#8e8e91'][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4];
/** جلد الغلاف بلونه؛ الضوء والحبيبات فوق اللون */
export const coverBackground = (color: string, angle = 170): React.CSSProperties => leatherOutside(color) ?? ({
  backgroundColor: color,
  backgroundImage: `linear-gradient(${angle}deg,rgba(255,255,255,.13),rgba(255,255,255,0) 42%,rgba(0,0,0,.35)),url(${leatherGrain})`,
  backgroundSize: 'auto,60px',
  backgroundBlendMode: 'normal,soft-light',
});
/** اللسان من برا */
export const flapBackground = (color: string): React.CSSProperties => leatherFlap(color) ?? coverBackground(color);
/** كتابة مضغوطة، وظلها على الجلد الفاتح أخف */
export const press = (color: string) => (LEATHERS[color]?.light ? 'lt-press lt-press-light' : 'lt-press');
/** مجسم الغلاف فوق الخامة */
export const CoverRelief = ({ color }: { color: string }) => <div aria-hidden="true" className="absolute inset-0" style={{ borderRadius: 'inherit', opacity: LEATHERS[color]?.light ? 0.6 : 1, backgroundImage: COVER_RELIEF, backgroundSize: '100% 100%' }} />;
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
    <div aria-hidden="true" className="absolute" style={{ left: 5, right: 8, top: PAGES, bottom: 0, borderRadius: '8px 4px 4px 8px', background: 'repeating-linear-gradient(180deg,#efebe2 0 1.5px,#b9b3a6 1.5px 2.5px)', boxShadow: '0 12px 20px -6px rgba(0,0,0,.5)' }} />
    <div aria-hidden="true" className="absolute" style={{ left: 0, right: 0, top: 0, bottom: PAGES, borderRadius: '9px 11px 11px 9px', ...coverBackground(color), boxShadow: '0 3px 5px rgba(0,0,0,.5)' }}>
      <CoverRelief color={color} />
      {/* اللسان ملفوف من الظهر على الوجه */}
      <div className="lt-tongue absolute inset-y-0 left-0" style={{ width: `${FLAP * 100}%`, ...flapBackground(color) }} />
    </div>
    <div className={`${press(color)} absolute text-right font-tajawal [&_button]:text-right`} dir="rtl" style={{ left: `${FLAP * 100 + 3}%`, right: '21%', top: '36%', color: 'var(--ink)' }}>
      <div className="font-bold" style={{ fontSize: 24, lineHeight: 1.4 }}>{title}</div>
      <div className="opacity-60" style={{ fontSize: 12, marginTop: 6 }}>{toAr(count)} بطاقة</div>
    </div>
    <div aria-hidden="true" className={`${press(color)} absolute text-right font-tajawal pointer-events-none opacity-50`} style={{ left: `${FLAP * 100 + 5}%`, bottom: '9%', color: 'var(--ink)', fontSize: 13 }}>لمى</div>
    <div className="aan-notebook-front absolute flex flex-col items-center px-4 pointer-events-none [&>*]:pointer-events-auto" style={{ left: PAGES, right: SPINE_W, top: 0, bottom: PAGES }}>
      <div className="mt-auto mb-[100px] w-full flex justify-center">{children}</div>
    </div>
  </div>
);
