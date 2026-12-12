/**
 * Top bar — Lama's design (all words in her own lettering): the page name first, then the three page marks
 * with a green line under the open page, then the page's main sections.
 *   محفوظ (كانت «مكتبة»):  ذكر فلو · قرآن · مسبحة · كليم (التسميع)
 *   مرقوم:  (name and marks only)
 * Everything is placed in the coordinates of her artboard (7370 × 491) so it keeps her proportions.
 */
import React from 'react';
import { ActiveTab, InputsSubTab, OutputsSubTab } from '../types';
// Lama (Dec 2026): her own lettering for every word of the bar
import nameMahfouz from '../assets/brand/nav/name-mahfouz.png';
import nameMarqum from '../assets/brand/nav/name-marqum.png';
import nameMastour from '../assets/brand/nav/name-mastour.png';
import markMahfouz from '../assets/brand/nav/mark-mahfouz.png';
import markMarqum from '../assets/brand/nav/mark-marqum.png';
import markMastour from '../assets/brand/nav/mark-mastour.png';
import wDhikrFlow from '../assets/brand/nav/w-dhikrflow.png';
import wQuran from '../assets/brand/nav/w-quran.png';
import wMisbaha from '../assets/brand/nav/w-misbaha.png';
import wKalim from '../assets/brand/nav/w-kalim.png';

const ART_W = 7370;
const ART_H = 491;
/** Bar height on screen (px); the width follows her proportions. */
const BAR_H = 38;

type Box = [number, number, number, number];
const place = ([x0, y0, x1, y1]: Box): React.CSSProperties => ({
  left: `${(x0 / ART_W) * 100}%`,
  top: `${(y0 / ART_H) * 100}%`,
  width: `${((x1 - x0) / ART_W) * 100}%`,
  height: `${((y1 - y0) / ART_H) * 100}%`,
});
/** A larger, easier tap area around a piece of art. */
const grow = ([x0, y0, x1, y1]: Box, by = 70): Box => [x0 - by, Math.max(0, y0 - by), x1 + by, Math.min(ART_H, y1 + by)];

/** Where `inner` sits inside `outer`, in percent of `outer`. */
const inside = (outer: Box, inner: Box): React.CSSProperties => {
  const w = outer[2] - outer[0];
  const h = outer[3] - outer[1];
  return {
    left: `${((inner[0] - outer[0]) / w) * 100}%`,
    top: `${((inner[1] - outer[1]) / h) * 100}%`,
    width: `${((inner[2] - inner[0]) / w) * 100}%`,
    height: `${((inner[3] - inner[1]) / h) * 100}%`,
  };
};

/** Her lettering, drawn in the current text colour (so the open item and dark mode still tint it). */
const Art: React.FC<{ src: string }> = ({ src }) => (
  <span
    aria-hidden="true"
    className="block w-full h-full bg-current"
    style={{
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

type Page = 'library' | 'marqum' | 'sahifa';

/**
 * Lama: every word the same height. Each box is exactly her lettering's proportion (width ÷ height of the
 * trimmed image) at one shared height, so nothing is shrunk to fit a box.
 */
const WORD_TOP = 135;
const WORD_H = 220;
const MARK_TOP = 145;
const MARK_H = 200;
/** A box at the shared height that ends at `right` (artboard units), as wide as the image's proportion. */
const wordBox = (right: number, ratio: number, top = WORD_TOP, h = WORD_H): Box => [right - ratio * h, top, right, top + h];
/** Same, centred on `cx`. */
const markBox = (cx: number, ratio: number): Box => [cx - (ratio * MARK_H) / 2, MARK_TOP, cx + (ratio * MARK_H) / 2, MARK_TOP + MARK_H];

const NAMES: Record<Page, { src: string; box: Box; label: string }> = {
  library: { src: nameMahfouz, box: wordBox(7100, 348 / 96), label: 'محفوظ' },
  marqum: { src: nameMarqum, box: wordBox(7100, 269 / 96), label: 'مرقوم' },
  sahifa: { src: nameMastour, box: wordBox(7100, 327 / 96), label: 'مسطور' },
};

const MARKS: Array<{ id: Page; src: string; box: Box; line: Box; label: string }> = [
  { id: 'library', src: markMahfouz, box: markBox(5937, 81 / 96), line: [5805, 463, 6072, 484], label: 'محفوظ' },
  { id: 'marqum', src: markMarqum, box: markBox(5562, 55 / 96), line: [5420, 463, 5687, 484], label: 'مرقوم' },
  { id: 'sahifa', src: markMastour, box: markBox(5189, 121 / 96), line: [5075, 463, 5342, 484], label: 'مسطور' },
];

type LibraryPick = 'ayah_flow' | 'quran' | 'voice_quran' | 'misbaha' | 'voice_misbaha' | 'dhikr';
/** Library sections, right to left. Art items use her lettering; the two beta items are grey text. */
/** Lama: 15 px between the section words (at the bar's full size, 15 px ≈ 194 artboard units). */
const GAP_15PX = Math.round((15 / ((ART_W / ART_H) * BAR_H)) * ART_W);
const SECTION_W = [((184 / 96) * WORD_H * 1.55), (199 / 96) * WORD_H, (279 / 96) * WORD_H, (286 / 96) * WORD_H];
const SECTION_RIGHT = SECTION_W.reduce<number[]>((acc, w, i) => {
  acc.push(i === 0 ? 4880 : acc[i - 1] - SECTION_W[i - 1] - GAP_15PX);
  return acc;
}, []);

const LIBRARY_SECTIONS: Array<{ id: LibraryPick; src: string; box: Box; label: string }> = [
  // Lama (Dec 2026): ذكر فلو · القرآن · السبحة · كليم — in her lettering
  // «ذكر» sits on «Flow»: the pair is drawn taller so «ذكر» itself matches the other words
  { id: 'ayah_flow', src: wDhikrFlow, box: wordBox(SECTION_RIGHT[0], 184 / 96, WORD_TOP, WORD_H * 1.55), label: 'ذكر فلو' },
  { id: 'quran', src: wQuran, box: wordBox(SECTION_RIGHT[1], 199 / 96), label: 'القرآن' },
  { id: 'misbaha', src: wMisbaha, box: wordBox(SECTION_RIGHT[2], 279 / 96), label: 'السبحة' },
  { id: 'voice_quran', src: wKalim, box: wordBox(SECTION_RIGHT[3], 286 / 96), label: 'كليم — التسميع' },
];


interface RaqimNavPillProps {
  activeTab: ActiveTab;
  outputsSubTab: OutputsSubTab;
  inputsSubTab?: InputsSubTab;
  onSelectMarqum: () => void;
  onSelectSahifa: () => void;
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
  onSelectSahifa,
  onSelectLibrary,
  onSelectLibrarySection,
  isImmersive,
}) => {
  if (isImmersive) return null;

  const page: Page =
    activeTab === 'inputs' ? 'library' : outputsSubTab === 'calendar' ? 'sahifa' : 'marqum';
  const go: Record<Page, () => void> = { library: onSelectLibrary, marqum: onSelectMarqum, sahifa: onSelectSahifa };
  const activeMark = MARKS.find((m) => m.id === page)!;
  const name = NAMES[page];

  const itemClass =
    'absolute flex items-center justify-center cursor-pointer rounded-full transition-opacity hover:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#13501B]/40';

  return (
    <div
      dir="ltr"
      className="fixed top-1 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex justify-center"
      style={{ width: `min(${(ART_W / ART_H) * BAR_H}px, calc(100vw - 180px))` }}
    >
      <nav
        aria-label="التنقل الرئيسي"
        className="raqim-topbar frost-dark relative w-full pointer-events-auto rounded-full"
        style={{ aspectRatio: `${ART_W} / ${ART_H}`, containerType: 'inline-size' }}
      >
        {/* 1. Page name */}
        <span
          role="heading"
          aria-level={1}
          aria-label={name.label}
          className="absolute text-[#4D553F] dark:text-[#A9B88F]"
          style={place(name.box)}
        >
          <Art src={name.src} />
        </span>

        {/* 2. Page marks, with the green line under the open page */}
        {MARKS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={go[m.id]}
            aria-label={m.label}
            aria-current={page === m.id ? 'page' : undefined}
            title={m.label}
            className={`${itemClass} text-[#3A3A3A] dark:text-[#EAE4DA]`}
            style={place(grow(m.box, 60))}
          >
            <span className="absolute" style={inside(grow(m.box, 60), m.box)}>
              <Art src={m.src} />
            </span>
          </button>
        ))}
        <span
          aria-hidden="true"
          className="absolute rounded-[1px] bg-[#13501B] dark:bg-[#8FC79D] transition-[left] duration-300 ease-out"
          style={place(activeMark.line)}
        />

        {/* 3. The page's main sections */}
        {page === 'library' &&
          LIBRARY_SECTIONS.map((s) => {
            const on =
              (s.id === 'quran' && inputsSubTab === 'quran') || (s.id === 'voice_quran' && inputsSubTab === 'kaleem') || (s.id === 'misbaha' && inputsSubTab === 'misbaha');
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectLibrarySection?.(s.id)}
                aria-label={s.label}
                aria-pressed={on}
                title={s.label}
                className={`${itemClass} ${
                  on
                      ? 'text-[#1A1917] dark:text-[#F3EFE6]'
                      : 'text-[#5C5C5C] dark:text-[#CFC8BC]'
                }`}
                style={place(grow(s.box))}
              >
                <span className="absolute flex flex-col items-center justify-center" style={inside(grow(s.box), s.box)}>
                  <Art src={s.src} />
                </span>
              </button>
            );
          })}

      </nav>
    </div>
  );
};
