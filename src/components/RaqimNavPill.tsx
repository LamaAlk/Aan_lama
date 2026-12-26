/**
 * Top bar — Lama's design (Dec 2026), all words in her own lettering. It starts at the far right:
 * the «آن» circle, 20 px, then the pages (the open page's name and the three page marks, a green line under
 * the open one), then a second, smaller frosted layer holding the open page's sections
 * (محفوظ: ذكر فلو · القرآن · السبحة · كليم · المكتبة), 15 px apart, all of them icons.
 */
import { MARQUM_TABS, setMarqumTab, useMarqumTab } from '../utils/marqumTab';
import quranBook from '../assets/brand/nav/quran-book.png';
import React from 'react';
import { Smartphone } from 'lucide-react';
import { canPreviewPhone, enterPhonePreview } from '../ui/phonePreview';
import { ActiveTab, InputsSubTab, OutputsSubTab } from '../types';
// Lama (Dec 2026): her own lettering for every word of the bar
import nameMahfouz from '../assets/brand/nav/name-mahfouz.png';
import nameMarqum from '../assets/brand/nav/name-marqum.png';
import aanCircle from '../assets/brand/aan-circle.png';

/** Her lettering, drawn in the current text colour (so the open item and dark mode still tint it). */
const Art: React.FC<{ src: string; ratio: number; h: number }> = ({ src, ratio, h }) => (
  <span
    aria-hidden="true"
    className="block shrink-0 bg-current"
    style={{
      width: Math.round(ratio * h),
      height: h,
      WebkitMaskImage: `url(${src})`,
      maskImage: `url(${src})`,
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
    }}
  />
);

type Page = 'library' | 'marqum' | 'soon';

/** Every word at one height; the ratio is each trimmed image's width ÷ height. */
const WORD_H = 18;
/** مساحة اسم الصفحة واحدة لكل الصفحات (بعرض أطول اسم)، فلا تتحرك الأيقونات بجانبه */
const NAME_W = Math.round((348 / 96) * WORD_H);
const MARK_H = 16;

/** A page with no lettering is named in the app's own font. */
const NAMES: Record<Page, { src?: string; ratio?: number; label: string }> = {
  library: { src: nameMahfouz, ratio: 348 / 96, label: 'محفوظ' },
  marqum: { src: nameMarqum, ratio: 269 / 96, label: 'مرقوم' },
  soon: { label: 'قريباً' },
};

/** Her own drawing (Dec 2026) of the three page marks, all on one 840×300 sheet; x and w are each mark's part of it. */
const MARKS: Array<{ id: Page; x: number; w: number; label: string; bars: React.ReactNode }> = [
  { id: 'library', x: 580, w: 224, label: 'محفوظ', bars: <><rect x="580" y="50" width="40" height="200" rx="8" /><rect x="645" y="50" width="40" height="200" rx="8" /><rect x="710" y="50" width="40" height="200" rx="8" transform="rotate(-16 710 50)" /></> },
  { id: 'marqum', x: 335, w: 170, label: 'مرقوم', bars: <><rect x="335" y="50" width="40" height="200" rx="8" /><rect x="400" y="95" width="40" height="155" rx="8" /><rect x="465" y="140" width="40" height="110" rx="8" /></> },
  { id: 'soon', x: 60, w: 200, label: 'قريباً', bars: <><rect x="60" y="55" width="200" height="40" rx="8" /><rect x="60" y="130" width="200" height="40" rx="8" /><rect x="60" y="205" width="200" height="40" rx="8" /></> },
];

/** Lama (Dec 2026): القرآن is the closed mushaf she sent; the others are line icons —
 *  ذكر فلو is her stacked files with their name tabs, كليم a microphone with the voice on both sides. */
export function SectionIcon({ id }: { id: 'ayah_flow' | 'quran' | 'misbaha' | 'voice_quran' | 'books' }) {
  if (id === 'quran') {
    const mask = `url(${quranBook}) center / contain no-repeat`;
    return <span aria-hidden="true" className="block" style={{ width: 21, height: 28, backgroundColor: 'currentColor', WebkitMask: mask, mask }} />;
  }
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {id === 'ayah_flow' ? (
        <path d="M3.5 20.5V13h8.2l2.3-2.6h6.5v10.1zM5 9.6h5.6L12.9 7H19M6.6 6.2h3.2L12 3.7h5.4" />
      ) : id === 'voice_quran' ? (
        <path d="M12 3a3 3 0 0 1 3 3v5.5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7V21M2.5 7.5v4M21.5 7.5v4" />
      ) : id === 'misbaha' ? (
        <>
          {[[12, 2.8], [16.2, 4.4], [18.4, 8.2], [17.6, 12.4], [14.4, 15], [9.6, 15], [6.4, 12.4], [5.6, 8.2], [7.8, 4.4]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="currentColor" stroke="none" />
          ))}
          <path d="M12 16v3m0 0-2 3m2-3 2 3m-2-3v3" />
        </>
      ) : (
        <path d="M4 4h4v16H4zM10 4h4v16h-4zM15.5 5.2l3.8-1 3 15.4-3.8 1zM4 8h4M10 8h4" />
      )}
    </svg>
  );
}

type LibraryPick = 'ayah_flow' | 'quran' | 'voice_quran' | 'misbaha' | 'voice_misbaha' | 'dhikr' | 'books';
const LIBRARY_SECTIONS: Array<{ id: 'ayah_flow' | 'quran' | 'misbaha' | 'voice_quran'; label: string }> = [
  { id: 'ayah_flow', label: 'ذكر فلو' },
  { id: 'quran', label: 'القرآن' },
  { id: 'misbaha', label: 'السبحة' },
  { id: 'voice_quran', label: 'كليم — التسميع' },
];

interface RaqimNavPillProps {
  activeTab: ActiveTab;
  outputsSubTab: OutputsSubTab;
  inputsSubTab?: InputsSubTab;
  onSelectMarqum: () => void;
  onSelectSoon: () => void;
  onSelectLibrary: () => void;
  /** Open one of the library's sections. */
  onSelectLibrarySection?: (section: LibraryPick) => void;
  isImmersive: boolean;
}

export const RaqimNavPill: React.FC<RaqimNavPillProps> = ({
  activeTab,
  outputsSubTab,
  inputsSubTab,
  onSelectMarqum,
  onSelectSoon,
  onSelectLibrary,
  onSelectLibrarySection,
  isImmersive,
}) => {
  const marqumTab = useMarqumTab();
  if (isImmersive) return null;

  const page: Page =
    activeTab === 'inputs' ? 'library' : outputsSubTab === 'calendar' ? 'soon' : 'marqum';
  const go: Record<Page, () => void> = { library: onSelectLibrary, marqum: onSelectMarqum, soon: onSelectSoon };
  const name = NAMES[page];
  const btn =
    'relative flex items-center justify-center cursor-pointer transition-opacity hover:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13501B]/40 rounded-md';

  return (
    <nav
      dir="rtl"
      aria-label="التنقل الرئيسي"
      className="raqim-topbar frost-dark fixed top-1 right-2 z-50 h-[46px] rounded-full flex items-center ps-1 pe-2 max-w-[calc(100vw-16px)] overflow-x-auto [&>*]:shrink-0 [scrollbar-width:none]"
    >
      {/* 1. The «آن» circle */}
      <img src={aanCircle} alt="آن" className="w-[38px] h-[38px] rounded-full object-cover shrink-0" draggable={false} />

      {/* 2. 20 px, then the pages: the open page's name and the three marks */}
      {/* on a phone the three marks sit above the page's name */}
      <span className="raqim-pages flex items-center">
      <span role="heading" aria-level={1} aria-label={name.label} className="ms-5 shrink-0 flex items-center justify-center text-[#4D553F] dark:text-[#A9B88F]" style={{ width: NAME_W, height: WORD_H }}>
        {name.src ? <Art src={name.src} ratio={name.ratio!} h={WORD_H} /> : <span className="text-[15px] font-bold leading-none whitespace-nowrap">{name.label}</span>}
      </span>
      <span className="ms-4 flex items-center gap-3">
        {MARKS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={go[m.id]}
            aria-label={m.label}
            aria-current={page === m.id ? 'page' : undefined}
            title={m.label}
            className={`${btn} h-[34px] px-1 text-[#3A3A3A] dark:text-[#EAE4DA]`}
          >
            <svg viewBox={`${m.x} 38 ${m.w} 213`} height={MARK_H} width={(MARK_H * m.w) / 213} fill="currentColor" aria-hidden="true">{m.bars}</svg>
            {page === m.id && (
              <span aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[2px] rounded-[1px] bg-[#13501B] dark:bg-[#8FC79D]" />
            )}
          </button>
        ))}
      </span>
      </span>

      {/* 3. A second, smaller frosted layer with the open page's sections */}
      {page === 'library' && (
        <span className="frost-dark ms-4 h-[34px] rounded-full flex items-center gap-[15px] px-3.5">
          {LIBRARY_SECTIONS.map((s) => {
            const on =
              (s.id === 'quran' && inputsSubTab === 'quran') ||
              (s.id === 'voice_quran' && inputsSubTab === 'kaleem') ||
              (s.id === 'misbaha' && inputsSubTab === 'misbaha');
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectLibrarySection?.(s.id)}
                aria-label={s.label}
                aria-pressed={on}
                title={s.label}
                className={`${btn} h-[30px] ${on ? 'text-[#1A1917] dark:text-[#F3EFE6]' : 'text-[#5C5C5C] dark:text-[#CFC8BC]'}`}
              >
                <SectionIcon id={s.id} />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSelectLibrarySection?.('books')}
            aria-label="المكتبة"
            title="المكتبة"
            aria-pressed={inputsSubTab === 'books'}
            className={`${btn} h-[30px] ${inputsSubTab === 'books' ? 'text-[#1A1917] dark:text-[#F3EFE6]' : 'text-[#5C5C5C] dark:text-[#CFC8BC]'}`}
          >
            <SectionIcon id="books" />
          </button>
        </span>
      )}

      {/* على الجوال: أيقونتا القرآن والمسبحة لصفحتي مرقوم تحت مع الشريط */}
      {page === 'marqum' && (
        <span className="marqum-tabs frost-dark hidden max-md:flex items-center">
          {MARQUM_TABS.map(([id, label, icon]) => (
            <button key={id} type="button" aria-label={label} title={label} aria-pressed={marqumTab === id} onClick={() => setMarqumTab(id)}
              className={`${btn} h-[34px] w-[40px] ${marqumTab === id ? '!bg-[#dff5e7]' : ''}`}>
              <SectionIcon id={icon} />
            </button>
          ))}
        </span>
      )}

      {canPreviewPhone() && (
        <button
          type="button"
          onClick={enterPhonePreview}
          aria-label="وضعية الجوال"
          title="وضعية الجوال"
          className={`${btn} ms-3 h-[34px] w-[30px] text-[#3A3A3A] dark:text-[#EAE4DA]`}
        >
          <Smartphone size={18} aria-hidden="true" />
        </button>
      )}
    </nav>
  );
};
