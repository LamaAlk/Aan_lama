/**
 * In the white side rail: four small round buttons, one per dial (format, add, brushes, pins)
 * to call a dial out and put it back, and the button that pushes the desk's books aside.
 */
import React from 'react';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { DIAL_TONES, DialId, setDialHidden, useDialHidden } from '../utils/dialVisibility';

const DialButton: React.FC<{ id: DialId; label: string; Icon: React.FC<{ className?: string }> }> = ({ id, label, Icon }) => {
  const hidden = useDialHidden(id);
  const tone = DIAL_TONES[id];
  return (
    <button
      type="button"
      onClick={() => setDialHidden(id, !hidden)}
      aria-pressed={!hidden}
      aria-label={hidden ? `استدعاء دائرة ${label}` : `رجّعي دائرة ${label} هنا`}
      title={hidden ? `استدعاء دائرة ${label}` : `رجّعي دائرة ${label} هنا`}
      className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-all ${
        hidden ? 'opacity-55 hover:opacity-100' : 'ring-2 ring-offset-1 ring-[#C5A572]/70 ring-offset-[#FAF9F6] dark:ring-offset-[#191816]'
      }`}
      style={{ backgroundColor: tone.disc, color: '#F3EFE6' }}
    >
      <Icon className="w-3 h-3" />
    </button>
  );
};

export const DialRailButtons: React.FC<{
  /** Whether the desk shows its far part (the board) — the pins dial belongs there. */
  atFar: boolean;
  showShelf?: boolean;
  shelved: boolean;
  onToggleShelf: () => void;
}> = ({ atFar, shelved, onToggleShelf, showShelf = true }) => (
  <div className="flex flex-col items-center gap-1 py-1" role="group" aria-label="دوائر مسطور">
    <DialButton id="elements" label="العناصر" Icon={LayoutGrid} />
    {showShelf && <><span className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] my-0.5" />
    <button
      type="button"
      onClick={onToggleShelf}
      aria-pressed={shelved}
      aria-label={shelved ? 'رجّعي الكتب' : 'إزاحة الكتب'}
      title={shelved ? 'رجّعي الكتب مكانها' : 'إزاحة الكتب'}
      className={`w-6 h-6 rounded-md border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
        shelved
          ? 'bg-[#1A1917] text-[#FAF9F6] border-transparent dark:bg-[#C5A572] dark:text-[#141311]'
          : 'bg-white dark:bg-[#24211D] border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572]'
      } ${atFar ? '' : 'opacity-80'}`}
    >
      <ArrowLeft className={`w-3 h-3 transition-transform ${shelved ? 'rotate-180' : ''}`} />
    </button></>}
  </div>
);
