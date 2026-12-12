import React, { useState } from 'react';
import { AyahSelectionRange } from './MushafPage';
import { getSurahByNumber, toArabicDigits } from '../data/surahs';
import { BookmarkPlus, Check, Copy, Minus, Plus, X } from 'lucide-react';

interface AyahRangePopoverProps {
  selection: AyahSelectionRange;
  onChangeEndAyah: (newEndAyah: number) => void;
  onCopyRange: () => Promise<void>;
  onSaveFavorite: () => Promise<void>;
  onClose: () => void;
}

export const AyahRangePopover: React.FC<AyahRangePopoverProps> = ({
  selection,
  onChangeEndAyah,
  onCopyRange,
  onSaveFavorite,
  onClose,
}) => {
  const [busyAction, setBusyAction] = useState<'copy' | 'fav' | null>(null);
  const [doneAction, setDoneAction] = useState<'copy' | 'fav' | null>(null);

  const surah = getSurahByNumber(selection.surahNumber);
  const maxAyah = surah.ayahCount;
  const count = selection.toAyah - selection.fromAyah + 1;

  const handleStep = (delta: number) => {
    const next = Math.max(selection.fromAyah, Math.min(maxAyah, selection.toAyah + delta));
    onChangeEndAyah(next);
  };

  const handleCopy = async () => {
    setBusyAction('copy');
    try {
      await onCopyRange();
      setDoneAction('copy');
      setTimeout(() => onClose(), 650);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFavorite = async () => {
    setBusyAction('fav');
    try {
      await onSaveFavorite();
      setDoneAction('fav');
      setTimeout(() => onClose(), 650);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="تحديد مدى الآيات"
      className="fixed inset-x-3 bottom-20 sm:inset-x-auto sm:bottom-20 sm:left-1/2 sm:-translate-x-1/2 z-50 w-auto sm:w-[370px] bg-[#FCF9F2] dark:bg-[#1E1C18] border border-[#D8CEBC] dark:border-[#3A342B] rounded-xl shadow-[0_18px_50px_-14px_rgba(28,25,23,0.32)] dark:shadow-[0_20px_60px_-12px_rgba(0,0,0,0.75)] p-4 text-[#1C1917] dark:text-[#F2ECE0]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6DEC9] dark:border-[#2F2A22]">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#14532D] dark:text-[#4ADE80]">
            تحديد الآية الحالية إلى ( {toArabicDigits(selection.toAyah)} )
          </p>
          <p className="text-[11px] text-[#7A6F5D] dark:text-[#9E9484] mt-0.5 tabular-nums">
            {selection.surahName} · من آية {toArabicDigits(selection.fromAyah)} إلى{' '}
            {toArabicDigits(selection.toAyah)} ({toArabicDigits(count)}{' '}
            {count === 1 ? 'آية' : count === 2 ? 'آيتين' : count <= 10 ? 'آيات' : 'آية'})
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة التحديد"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-[#7A6F5D] hover:text-[#1C1917] hover:bg-[#EFE9DC] dark:text-[#9E9484] dark:hover:text-[#F2ECE0] dark:hover:bg-[#2A2620] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Range Picker ("إلى الآية ؟") */}
      <div className="py-3.5 flex items-center justify-between gap-3">
        <label
          htmlFor="ayah-end-input"
          className="text-xs font-medium text-[#3D372E] dark:text-[#DFD7C8] whitespace-nowrap"
        >
          المدى من آية {toArabicDigits(selection.fromAyah)} إلى:
        </label>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={selection.toAyah <= selection.fromAyah}
            aria-label="إنقاص رقم الآية"
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#DCD2BF] dark:border-[#3A342B] bg-[#F5F0E4] dark:bg-[#26231D] text-[#1C1917] dark:text-[#F2ECE0] disabled:opacity-35 hover:bg-[#ECE5D5] dark:hover:bg-[#312C24] transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <input
            id="ayah-end-input"
            type="number"
            min={selection.fromAyah}
            max={maxAyah}
            value={selection.toAyah}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              if (!Number.isNaN(parsed)) {
                onChangeEndAyah(Math.max(selection.fromAyah, Math.min(maxAyah, parsed)));
              }
            }}
            className="w-16 h-9 text-center text-sm font-semibold tabular-nums rounded-lg border border-[#DCD2BF] dark:border-[#3A342B] bg-white dark:bg-[#161411] text-[#1C1917] dark:text-[#F2ECE0] focus:outline-none focus:ring-2 focus:ring-[#14532D]/40"
          />

          <button
            type="button"
            onClick={() => handleStep(1)}
            disabled={selection.toAyah >= maxAyah}
            aria-label="زيادة رقم الآية"
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#DCD2BF] dark:border-[#3A342B] bg-[#F5F0E4] dark:bg-[#26231D] text-[#1C1917] dark:text-[#F2ECE0] disabled:opacity-35 hover:bg-[#ECE5D5] dark:hover:bg-[#312C24] transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick range shortcuts */}
      <div className="flex items-center gap-2 pb-3.5 text-[11px] text-[#7A6F5D] dark:text-[#9E9484]">
        <span>تحديد سريع:</span>
        {[0, 2, 4, maxAyah - selection.fromAyah].map((offset, idx) => {
          const target = Math.min(maxAyah, selection.fromAyah + offset);
          const label =
            offset === 0
              ? 'الآية فقط'
              : idx === 3
              ? 'نهاية السورة'
              : `+${toArabicDigits(offset + 1)} آيات`;
          const isActive = selection.toAyah === target;
          return (
            <button
              key={`${label}-${target}`}
              type="button"
              onClick={() => onChangeEndAyah(target)}
              className={`px-2 py-1 rounded text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#14532D] text-[#FCF9F2] dark:bg-[#4ADE80] dark:text-[#111713] font-medium'
                  : 'bg-[#F0E9DC] dark:bg-[#28241E] text-[#4E463B] dark:text-[#C9C0B0] hover:bg-[#E6DEC9] dark:hover:bg-[#332E26]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Primary Actions: Copy or Move to Favorites */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleCopy}
          disabled={busyAction !== null}
          className="h-11 px-4 rounded-lg border border-[#D4C9B5] dark:border-[#3D372E] bg-[#F4EEE2] dark:bg-[#26231D] hover:bg-[#EAE2D2] dark:hover:bg-[#302B24] text-[#1C1917] dark:text-[#F2ECE0] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {doneAction === 'copy' ? (
            <>
              <Check className="w-4 h-4 text-[#14532D] dark:text-[#4ADE80]" />
              <span>تم النسخ</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>{busyAction === 'copy' ? 'جارٍ النسخ...' : 'نسخ النص'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleFavorite}
          disabled={busyAction !== null}
          className="h-11 px-4 rounded-lg bg-[#14532D] hover:bg-[#104424] dark:bg-[#2E7D4F] dark:hover:bg-[#36925C] text-[#FCF9F2] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {doneAction === 'fav' ? (
            <>
              <Check className="w-4 h-4" />
              <span>أُضيفت للمفضلة</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-4 h-4" />
              <span>{busyAction === 'fav' ? 'جارٍ الحفظ...' : 'نقل إلى المفضلة'}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
