/**
 * Top bar — Lama's design (Dec 2026), all words in her own lettering. It starts at the far right:
 * the «آن» circle, 20 px, then the pages (the open page's name and the three page marks, a green line under
 * the open one), then a second, smaller frosted layer holding the open page's sections
 * (محفوظ: ذكر فلو · القرآن · السبحة · كليم), 15 px apart, every word the same height.
 */
import React from 'react';
import { Smartphone } from 'lucide-react';
import { canPreviewPhone, enterPhonePreview } from '../ui/phonePreview';
import { ActiveTab, InputsSubTab, OutputsSubTab } from '../types';
// Lama (Dec 2026): her own lettering for every word of the bar
import nameMahfouz from '../assets/brand/nav/name-mahfouz.png';
import nameMarqum from '../assets/brand/nav/name-marqum.png';
import markMahfouz from '../assets/brand/nav/mark-mahfouz.png';
import markMarqum from '../assets/brand/nav/mark-marqum.png';
import markSoon from '../assets/brand/nav/mark-soon.png';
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

const MARKS: Array<{ id: Page; src: string; ratio: number; label: string }> = [
  { id: 'library', src: markMahfouz, ratio: 81 / 96, label: 'محفوظ' },
  { id: 'marqum', src: markMarqum, ratio: 55 / 96, label: 'مرقوم' },
  { id: 'soon', src: markSoon, ratio: 121 / 96, label: 'قريباً' },
];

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
            <Art src={m.src} ratio={m.ratio} h={MARK_H} />
            {page === m.id && (
              <span aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[2px] rounded-[1px] bg-[#13501B] dark:bg-[#8FC79D]" />
            )}
          </button>
        ))}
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
                <Art src={s.src} ratio={s.ratio} h={s.tall ? Math.round(WORD_H * 1.55) : WORD_H} />
              </button>
            );
          })}
          {/* no lettering of hers for these words yet: the app's own font */}
          <button
            type="button"
            onClick={() => onSelectLibrarySection?.('books')}
            aria-pressed={inputsSubTab === 'books'}
            className={`${btn} h-[30px] whitespace-nowrap text-[14px] font-bold ${inputsSubTab === 'books' ? 'underline underline-offset-4' : ''}`}
          >
            الكتب والدفاتر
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
