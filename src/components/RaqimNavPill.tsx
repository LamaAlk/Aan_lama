/**
 * Top bar — Lama's design: the page name first (green calligraphy), then the three page marks
 * with a green line under the open page, then the page's main sections.
 *   محفوظ (كانت «مكتبة»):  ذكر فلو · قرآن · مسبحة · كليم (التسميع)
 *   مرقوم:  (name and marks only)
 *   مسطور: + مذكرة · + Stickers · + صور · + نص  (Stickers built from the letters of her artwork)
 * Everything is placed in the coordinates of her artboard (7370 × 491) so it keeps her proportions.
 */
import React from 'react';
import { ActiveTab, InputsSubTab, OutputsSubTab } from '../types';
import { requestSahifaAction, SahifaBarAction } from '../utils/libraryRequest';
import nameMarqum from '../assets/brand/nav/name-marqum.svg?raw';
import nameSahifa from '../assets/brand/nav/name-sahifa.svg?raw';
import markLibrary from '../assets/brand/nav/mark-library.svg?raw';
import markMarqum from '../assets/brand/nav/mark-marqum.svg?raw';
import markSahifa from '../assets/brand/nav/mark-sahifa.svg?raw';
// (replaced by the text «ذكر فلو») import wAyahFlow from '../assets/brand/nav/w-ayahflow.svg?raw';
import wQuran from '../assets/brand/nav/w-quran.svg?raw';
import wMisbaha from '../assets/brand/nav/w-misbaha.svg?raw';
// import wDhikr from '../assets/brand/nav/w-dhikr.svg?raw';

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

const Art: React.FC<{ svg: string; className?: string }> = ({ svg, className }) => (
  <span
    aria-hidden="true"
    className={`block w-full h-full [&>svg]:w-full [&>svg]:h-full ${className || ''}`}
    dangerouslySetInnerHTML={{ __html: svg }}
  />
);

type Page = 'library' | 'marqum' | 'sahifa';

/** Aan_lama: the library is now «محفوظ» — written in the Ghafoori calligraphy until Lama's own lettering replaces it. */
const NAMES: Record<Page, { svg?: string; text?: string; box: Box; label: string }> = {
  library: { text: 'محفوظ', box: [6384, 110, 7042, 389], label: 'محفوظ' },
  marqum: { svg: nameMarqum, box: [6369, 121, 7098, 391], label: 'مرقوم' },
  sahifa: { svg: nameSahifa, box: [6327, 148, 7021, 368], label: 'مسطور' },
};

const MARKS: Array<{ id: Page; svg: string; box: Box; line: Box; label: string }> = [
  { id: 'library', svg: markLibrary, box: [5849, 148, 6025, 342], line: [5805, 463, 6072, 484], label: 'محفوظ' },
  { id: 'marqum', svg: markMarqum, box: [5482, 123, 5643, 330], line: [5420, 463, 5687, 484], label: 'مرقوم' },
  { id: 'sahifa', svg: markSahifa, box: [5117, 108, 5261, 339], line: [5075, 463, 5342, 484], label: 'مسطور' },
];

type LibraryPick = 'ayah_flow' | 'quran' | 'voice_quran' | 'misbaha' | 'voice_misbaha' | 'dhikr';
/** Library sections, right to left. Art items use her lettering; the two beta items are grey text. */
const LIBRARY_SECTIONS: Array<{
  id: LibraryPick;
  svg?: string;
  text?: string;
  note?: string;
  box: Box;
  label: string;
}> = [
  // Lama (Dec 2026): ذكر فلو · قرآن · مسبحة · كليم («كليم» = التسميع، كان «القرآن بصوتك»)
  { id: 'ayah_flow', text: 'ذكر فلو', box: [4300, 120, 4880, 370], label: 'ذكر فلو' },
  { id: 'quran', svg: wQuran, box: [3842, 166, 4131, 364], label: 'قرآن' },
  { id: 'misbaha', svg: wMisbaha, box: [3240, 181, 3580, 342], label: 'مسبحة' },
  { id: 'voice_quran', text: 'كليم', box: [2620, 120, 3060, 370], label: 'كليم — التسميع' },
];

// The add buttons moved to the sahifa's add-bar (SahifaAddBar); the top bar keeps the name and the page marks.
const SAHIFA_SECTIONS: Array<{ id: SahifaBarAction; svg: string; box: Box; label: string }> = [];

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
    activeTab === 'inputs' ? 'library' : activeTab === 'outputs' && outputsSubTab === 'stats' ? 'marqum' : 'sahifa';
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
          {name.svg ? (
            <Art svg={name.svg} />
          ) : (
            <span
              dir="rtl"
              className="flex w-full h-full items-center justify-center leading-none whitespace-nowrap"
              style={{ fontFamily: "'Raqim Ghafoori', 'KFGQPC Uthmanic Script HAFS', serif", fontSize: '3.4cqw' }}
            >
              {name.text}
            </span>
          )}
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
              <Art svg={m.svg} />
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
              (s.id === 'quran' && inputsSubTab === 'quran') || (s.id === 'misbaha' && inputsSubTab === 'misbaha');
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
                  {s.svg ? (
                    <Art svg={s.svg} />
                  ) : (
                    <>
                      <span className="font-alexandria font-bold leading-none whitespace-nowrap" style={{ fontSize: '1.62cqw' }}>
                        {s.text}
                      </span>
                      {s.note && (
                        <span className="font-alexandria font-medium leading-none whitespace-nowrap mt-[0.35cqw]" style={{ fontSize: '1.02cqw' }}>
                          {s.note}
                        </span>
                      )}
                    </>
                  )}
                </span>
              </button>
            );
          })}

        {/* the sahifa's three drop-down menus hang here (the space left of the page marks) */}
        {page === 'sahifa' && (
          <div
            id="raqim-topbar-slot"
            className="absolute flex items-center justify-start"
            style={{ left: '3.5%', top: 0, bottom: 0, width: '58%' }}
          />
        )}

        {page === 'sahifa' &&
          SAHIFA_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => requestSahifaAction(s.id)}
              aria-label={s.label}
              title={s.label}
              className={`${itemClass} text-[#5C5C5C] dark:text-[#CFC8BC]`}
              style={place(grow(s.box))}
            >
              <span className="absolute" style={inside(grow(s.box), s.box)}>
                <Art svg={s.svg} />
              </span>
            </button>
          ))}
      </nav>
    </div>
  );
};
