/**
 * Top bar — Lama's design (Dec 2026), all words in her own lettering. It starts at the far right:
 * the «آن» circle, 20 px, then the pages (the open page's name and the three page marks, a green line under
 * the open one), then a second, smaller frosted layer holding the open page's sections
 * (محفوظ: ذكر فلو · القرآن · السبحة · كليم), 15 px apart, every word the same height.
 */
import markSurah from '../assets/brand/nav/mark-surah.png';
import React from 'react';
import { Smartphone } from 'lucide-react';
import { canPreviewPhone, enterPhonePreview } from '../ui/phonePreview';
import { ActiveTab, InputsSubTab, OutputsSubTab } from '../types';
// Lama (Dec 2026): her own lettering for every word of the bar
import nameMahfouz from '../assets/brand/nav/name-mahfouz.png';
import nameMarqum from '../assets/brand/nav/name-marqum.png';
import wDhikrFlow from '../assets/brand/nav/w-dhikrflow.png';
import wQuran from '../assets/brand/nav/w-quran.png';
import wMisbaha from '../assets/brand/nav/w-misbaha.png';
import wKalim from '../assets/brand/nav/w-kalim.png';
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

/** Lama (Dec 2026): القرآن is her surah ornament with ١ inside; السبحة and المكتبة are icons. */
function SectionIcon({ id }: { id: 'quran' | 'misbaha' | 'books' }) {
  if (id === 'quran') {
    const mask = `url(${markSurah}) center / contain no-repeat`;
    return (
      <span className="relative inline-flex items-center justify-center w-[23px] h-[30px]">
        <span aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: 'currentColor', WebkitMask: mask, mask }} />
        <span aria-hidden="true" className="relative text-[13px] font-bold leading-none">١</span>
      </span>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {id === 'misbaha' ? (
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
const LIBRARY_SECTIONS: Array<{ id: LibraryPick; src: string; ratio: number; tall?: boolean; label: string }> = [
  // «ذكر» sits on «Flow»: drawn taller so «ذكر» itself matches the other words
  { id: 'ayah_flow', src: wDhikrFlow, ratio: 184 / 96, tall: true, label: 'ذكر فلو' },
  { id: 'quran', src: wQuran, ratio: 199 / 96, label: 'القرآن' },
  { id: 'misbaha', src: wMisbaha, ratio: 279 / 96, label: 'السبحة' },
  { id: 'voice_quran', src: wKalim, ratio: 286 / 96, label: 'كليم — التسميع' },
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
      <span role="heading" aria-level={1} aria-label={name.label} className="ms-5 text-[#4D553F] dark:text-[#A9B88F]">
        {name.src ? <Art src={name.src} ratio={name.ratio!} h={WORD_H} /> : <span className="text-[15px] font-bold">{name.label}</span>}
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
                {s.id === 'quran' || s.id === 'misbaha' ? (
                  <SectionIcon id={s.id} />
                ) : (
                  <Art src={s.src} ratio={s.ratio} h={s.tall ? Math.round(WORD_H * 1.55) : WORD_H} />
                )}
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
