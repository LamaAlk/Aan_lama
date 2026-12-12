import React, { useState } from 'react';
import { getPrimarySurahForPage, toArabicDigits, TOTAL_MUSHAF_PAGES } from '../data/surahs';
import { ReadingTheme } from '../types/quran';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PageNavBarProps {
  pageNumber: number;
  secondPageNumber?: number | null;
  step?: number;
  theme: ReadingTheme;
  onJumpToPage: (page: number, direction?: 'next' | 'prev') => void;
}

export const PageNavBar: React.FC<PageNavBarProps> = ({
  pageNumber,
  secondPageNumber = null,
  step = 1,
  theme,
  onJumpToPage,
}) => {
  const [scrubPage, setScrubPage] = useState<number | null>(null);
  const [editingPageInput, setEditingPageInput] = useState<string | null>(null);

  const isDouble = secondPageNumber !== null;
  const displayPage = scrubPage ?? pageNumber;
  const previewSurah = getPrimarySurahForPage(displayPage);
  const progressPercent = ((displayPage - 1) / (TOTAL_MUSHAF_PAGES - 1)) * 100;
  const maxSelectablePage = isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES;

  const commitPageInput = () => {
    if (editingPageInput === null) return;
    const parsed = parseInt(editingPageInput, 10);
    setEditingPageInput(null);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, parsed));
      if (clamped !== pageNumber) {
        onJumpToPage(clamped, clamped > pageNumber ? 'next' : 'prev');
      }
    }
  };

  const trackFill = theme === 'mono' ? '#171717' : theme === 'dark' ? '#4ADE80' : '#14532D';
  const trackRest =
    theme === 'mono' ? 'rgba(0,0,0,0.14)' : 'rgba(160,148,128,0.28)';

  return (
    <div
      aria-label="شريط التنقل بين صفحات المصحف"
      className="h-full flex-1 min-w-0 flex items-center gap-2 sm:gap-3"
    >
      {/* Previous Page (RTL: Right arrow goes back toward page 1) */}
      <button
        type="button"
        onClick={() => pageNumber > 1 && onJumpToPage(Math.max(1, pageNumber - step), 'prev')}
        disabled={pageNumber <= 1}
        aria-label={isDouble ? 'الصفحتان السابقتان' : 'الصفحة السابقة'}
        className="w-7 h-7 flex items-center justify-center rounded-md border border-[#E0D7C6] mono:border-neutral-300 dark:border-[#2F2A23] bg-[#FCF9F2] mono:bg-white dark:bg-[#1F1C18] text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8] hover:border-[#14532D] mono:hover:border-black hover:text-[#14532D] mono:hover:text-black dark:hover:border-[#4ADE80] dark:hover:text-[#4ADE80] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {/* Flexible Scrubber Track */}
      <div className="relative flex-1 flex flex-col justify-center min-w-0">
        {/* Floating scrub preview bubble while dragging */}
        {scrubPage !== null && (
          <div className="pointer-events-none absolute -top-11 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-lg bg-[#1C1917] mono:bg-black dark:bg-[#F2ECE0] text-[#FCF9F2] dark:text-[#1C1917] text-[11px] font-medium shadow-lg whitespace-nowrap tabular-nums">
            {previewSurah.name} · صفحة {toArabicDigits(scrubPage)} · جزء{' '}
            {toArabicDigits(previewSurah.juz)}
          </div>
        )}

        <div className="flex items-center justify-between text-[10.5px] leading-none text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] mb-1.5 tabular-nums">
          <span className="font-medium text-[#2E2922] mono:text-black dark:text-[#EAE4D8] truncate">
            {previewSurah.name}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            <span>{isDouble && scrubPage === null ? 'صفحتان' : 'صفحة'}</span>
            {editingPageInput !== null ? (
              <input
                type="number"
                min={1}
                max={TOTAL_MUSHAF_PAGES}
                autoFocus
                value={editingPageInput}
                onChange={(e) => setEditingPageInput(e.target.value)}
                onBlur={commitPageInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitPageInput();
                  if (e.key === 'Escape') setEditingPageInput(null);
                }}
                className="w-11 px-1 py-0 text-center text-[11px] font-semibold rounded border border-[#14532D] mono:border-black bg-white dark:bg-[#131210] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingPageInput(String(pageNumber))}
                title="انقر لكتابة رقم الصفحة مباشرة"
                className="font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] underline decoration-[#C9BEA8] mono:decoration-neutral-400 underline-offset-2 hover:text-[#14532D] mono:hover:text-neutral-700 dark:hover:text-[#4ADE80] cursor-pointer px-0.5"
              >
                {isDouble && scrubPage === null && secondPageNumber
                  ? `${toArabicDigits(pageNumber)} – ${toArabicDigits(secondPageNumber)}`
                  : toArabicDigits(displayPage)}
              </button>
            )}
            <span>/ {toArabicDigits(TOTAL_MUSHAF_PAGES)}</span>
          </div>
        </div>

        <input
          type="range"
          aria-label="شريط التنقل المرن بين صفحات المصحف"
          min={1}
          max={TOTAL_MUSHAF_PAGES}
          value={displayPage}
          onChange={(e) => setScrubPage(Number(e.target.value))}
          onPointerUp={() => {
            if (scrubPage !== null && scrubPage !== pageNumber) {
              onJumpToPage(scrubPage, scrubPage > pageNumber ? 'next' : 'prev');
            }
            setScrubPage(null);
          }}
          onKeyUp={() => {
            if (scrubPage !== null && scrubPage !== pageNumber) {
              onJumpToPage(scrubPage, scrubPage > pageNumber ? 'next' : 'prev');
            }
            setScrubPage(null);
          }}
          style={{
            background: `linear-gradient(to left, ${trackFill} 0%, ${trackFill} ${progressPercent}%, ${trackRest} ${progressPercent}%, ${trackRest} 100%)`,
            height: '3.5px',
            borderRadius: '999px',
          }}
          className="mushaf-slider w-full"
        />
      </div>

      {/* Next Page (RTL: Left arrow advances toward page 604) */}
      <button
        type="button"
        onClick={() =>
          pageNumber < maxSelectablePage &&
          onJumpToPage(Math.min(maxSelectablePage, pageNumber + step), 'next')
        }
        disabled={pageNumber >= maxSelectablePage}
        aria-label={isDouble ? 'الصفحتان التاليتان' : 'الصفحة التالية'}
        className="w-7 h-7 flex items-center justify-center rounded-md border border-[#E0D7C6] mono:border-neutral-300 dark:border-[#2F2A23] bg-[#FCF9F2] mono:bg-white dark:bg-[#1F1C18] text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8] hover:border-[#14532D] mono:hover:border-black hover:text-[#14532D] mono:hover:text-black dark:hover:border-[#4ADE80] dark:hover:text-[#4ADE80] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
