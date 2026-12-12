import React, { useEffect, useState } from 'react';
import { ReadingGoal, SurahMeta } from '../types/quran';
import {
  formatClockArabic,
  formatDurationArabic,
  getPrimarySurahForPage,
  toArabicDigits,
  TOTAL_MUSHAF_PAGES,
} from '../data/surahs';
import { CheckCircle2, Clock, Play, Plus, Target, Trash2, X } from 'lucide-react';

interface GoalModalProps {
  isOpen: boolean;
  mode: 'create' | 'append';
  targetGoal: ReadingGoal | null;
  currentPage: number;
  currentSurah: SurahMeta;
  avgSecondsPerPage: number;
  onCreateGoal: (params: {
    title: string;
    startPage: number;
    endPage: number;
    estimatedSeconds: number;
    startImmediately: boolean;
  }) => void;
  onAppendToGoal: (
    goalId: string,
    params: {
      startPage: number;
      endPage: number;
      estimatedSeconds: number;
      recordCurrentPage?: number;
      startImmediately?: boolean;
    }
  ) => void;
  onDeleteGoal: (goalId: string) => void;
  onClose: () => void;
}

function formatArabicTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const GoalModal: React.FC<GoalModalProps> = ({
  isOpen,
  mode,
  targetGoal,
  currentPage,
  currentSurah,
  avgSecondsPerPage,
  onCreateGoal,
  onAppendToGoal,
  onDeleteGoal,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [startPage, setStartPage] = useState<number>(currentPage);
  const [endPage, setEndPage] = useState<number>(
    Math.min(TOTAL_MUSHAF_PAGES, Math.max(currentPage, currentSurah.endPage))
  );

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'append' && targetGoal) {
      setTitle(targetGoal.title);
      setStartPage(targetGoal.startPage);
      setEndPage(targetGoal.endPage);
    } else {
      setTitle('');
      setStartPage(currentPage);
      const defaultEnd =
        currentSurah.endPage >= currentPage
          ? currentSurah.endPage
          : Math.min(TOTAL_MUSHAF_PAGES, currentPage + 4);
      setEndPage(defaultEnd);
    }
  }, [isOpen, mode, targetGoal, currentPage, currentSurah.endPage]);

  if (!isOpen) return null;

  const safeStart = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, startPage));
  const safeEnd = Math.max(safeStart, Math.min(TOTAL_MUSHAF_PAGES, endPage));
  const totalPages = safeEnd - safeStart + 1;
  const deducedSeconds = totalPages * Math.max(15, avgSecondsPerPage);

  const startSurah = getPrimarySurahForPage(safeStart);
  const endSurah = getPrimarySurahForPage(safeEnd);

  const suggestedTitle =
    startSurah.number === endSurah.number
      ? `${startSurah.name} (ص ${toArabicDigits(safeStart)}–${toArabicDigits(safeEnd)})`
      : `من ${startSurah.name} إلى ${endSurah.name}`;

  const handleSaveNew = (startImmediately: boolean) => {
    onCreateGoal({
      title: title.trim() || suggestedTitle,
      startPage: safeStart,
      endPage: safeEnd,
      estimatedSeconds: deducedSeconds,
      startImmediately,
    });
    onClose();
  };

  const handleAppend = (options: { recordCurrentPage?: number; startImmediately?: boolean }) => {
    if (!targetGoal) return;
    const nextStart = options.recordCurrentPage
      ? Math.min(safeStart, options.recordCurrentPage)
      : safeStart;
    const nextEnd = options.recordCurrentPage
      ? Math.max(safeEnd, options.recordCurrentPage)
      : safeEnd;
    const nextPages = nextEnd - nextStart + 1;
    onAppendToGoal(targetGoal.id, {
      startPage: nextStart,
      endPage: nextEnd,
      estimatedSeconds: nextPages * Math.max(15, avgSecondsPerPage),
      recordCurrentPage: options.recordCurrentPage,
      startImmediately: options.startImmediately,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1917]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'create' ? 'إضافة هدف قراءة جديد' : 'إضافة إلى هدف سابق'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[#DFD6C5] mono:border-neutral-300 dark:border-[#342F27] bg-[#FCF9F2] mono:bg-white dark:bg-[#1B1915] shadow-[0_24px_60px_-16px_rgba(28,25,23,0.35)] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E7DFCF] mono:border-neutral-200 dark:border-[#2C2720] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Target className="w-4 h-4 text-[#14532D] mono:text-black dark:text-[#4ADE80] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] truncate">
                {mode === 'create' ? 'هدف قراءة جديد' : `إضافة إلى: ${targetGoal?.title ?? ''}`}
              </h2>
              <p className="text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                تُسجّل عناصر الهدف عند إضافتها وعند البدء بها
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7A6F5D] hover:bg-[#EFE8D8] mono:hover:bg-neutral-100 dark:hover:bg-[#26221C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 max-h-[75dvh] overflow-y-auto">
          {mode === 'create' && (
            <div>
              <label
                htmlFor="goal-title-input"
                className="block text-[11px] font-medium text-[#6E6352] mono:text-neutral-600 dark:text-[#9E9484] mb-1.5"
              >
                اسم الهدف (اختياري)
              </label>
              <input
                id="goal-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={suggestedTitle}
                className="w-full h-9 px-3 rounded-lg border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#3A342B] bg-white dark:bg-[#14120F] text-xs text-[#1C1917] mono:text-black dark:text-[#F2ECE0] placeholder:text-[#9C917E] focus:outline-none focus:border-[#14532D] mono:focus:border-black"
              />
            </div>
          )}

          {/* Start & End Page Pickers */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-2.5 rounded-lg border border-[#E5DEC9] mono:border-neutral-200 dark:border-[#2E2922] bg-[#F7F2E7]/70 mono:bg-neutral-50 dark:bg-[#151310]">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="goal-start-page"
                  className="text-[11px] font-semibold text-[#3D372E] mono:text-neutral-800 dark:text-[#E2DACB]"
                >
                  البداية (صفحة)
                </label>
                <button
                  type="button"
                  onClick={() => setStartPage(currentPage)}
                  className="text-[10px] text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline cursor-pointer"
                >
                  الحالية ({toArabicDigits(currentPage)})
                </button>
              </div>
              <input
                id="goal-start-page"
                type="number"
                min={1}
                max={TOTAL_MUSHAF_PAGES}
                value={startPage}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!Number.isNaN(v)) {
                    const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, v));
                    setStartPage(clamped);
                    if (clamped > endPage) setEndPage(clamped);
                  }
                }}
                className="w-full h-9 px-2.5 rounded-md border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#3A342B] bg-white dark:bg-[#1B1915] text-sm font-bold text-center text-[#1C1917] mono:text-black dark:text-[#F2ECE0] tabular-nums focus:outline-none focus:border-[#14532D]"
              />
              <p className="mt-1 text-[10px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] truncate text-center">
                {startSurah.name} · جزء {toArabicDigits(startSurah.juz)}
              </p>
            </div>

            <div className="p-2.5 rounded-lg border border-[#E5DEC9] mono:border-neutral-200 dark:border-[#2E2922] bg-[#F7F2E7]/70 mono:bg-neutral-50 dark:bg-[#151310]">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="goal-end-page"
                  className="text-[11px] font-semibold text-[#3D372E] mono:text-neutral-800 dark:text-[#E2DACB]"
                >
                  النهاية (صفحة)
                </label>
                <button
                  type="button"
                  onClick={() => setEndPage(Math.max(safeStart, currentSurah.endPage))}
                  className="text-[10px] text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline cursor-pointer"
                >
                  نهاية السورة
                </button>
              </div>
              <input
                id="goal-end-page"
                type="number"
                min={safeStart}
                max={TOTAL_MUSHAF_PAGES}
                value={endPage}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!Number.isNaN(v)) {
                    setEndPage(Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, v)));
                  }
                }}
                className="w-full h-9 px-2.5 rounded-md border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#3A342B] bg-white dark:bg-[#1B1915] text-sm font-bold text-center text-[#1C1917] mono:text-black dark:text-[#F2ECE0] tabular-nums focus:outline-none focus:border-[#14532D]"
              />
              <p className="mt-1 text-[10px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] truncate text-center">
                {endSurah.name} · جزء {toArabicDigits(endSurah.juz)}
              </p>
            </div>
          </div>

          {/* Auto-Deduced Duration Preview */}
          <div className="p-3 rounded-lg border border-[#14532D]/25 mono:border-neutral-300 dark:border-[#4ADE80]/25 bg-[#14532D]/[0.05] mono:bg-neutral-100/80 dark:bg-[#4ADE80]/[0.06] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#14532D]/12 mono:bg-black/10 dark:bg-[#4ADE80]/15 flex items-center justify-center text-[#14532D] mono:text-black dark:text-[#4ADE80] shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">
                  المدة المستنتجة تلقائياً
                </p>
                <p className="text-[10px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                  {toArabicDigits(totalPages)} صفحة × معدل {formatClockArabic(avgSecondsPerPage)} / صفحة
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-[#14532D] mono:text-black dark:text-[#4ADE80] tabular-nums shrink-0">
              {formatDurationArabic(deducedSeconds)}
            </span>
          </div>

          {/* Recorded Goal Elements Log (in append / view mode) */}
          {mode === 'append' && targetGoal && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-[#3D372E] mono:text-neutral-800 dark:text-[#E2DACB]">
                  عناصر الهدف المسجّلة ({toArabicDigits(targetGoal.entries.length)})
                </h3>
                <button
                  type="button"
                  onClick={() => handleAppend({ recordCurrentPage: currentPage })}
                  className="text-[11px] font-medium text-[#14532D] mono:text-black dark:text-[#4ADE80] inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>تسجيل الصفحة الحالية (ص {toArabicDigits(currentPage)})</span>
                </button>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-lg border border-[#E5DEC9] mono:border-neutral-200 dark:border-[#2E2922] divide-y divide-[#EDE6D7] mono:divide-neutral-200 dark:divide-[#27231D] bg-white/60 dark:bg-[#14120F]">
                {targetGoal.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[#2E2922] mono:text-neutral-900 dark:text-[#E2DACB] truncate">
                      <CheckCircle2 className="w-3 h-3 text-[#14532D] mono:text-black dark:text-[#4ADE80] shrink-0" />
                      <span className="truncate">{entry.label}</span>
                    </span>
                    <span className="text-[10px] text-[#8A7F6E] mono:text-neutral-500 dark:text-[#8E8475] tabular-nums shrink-0">
                      {formatArabicTime(entry.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {mode === 'create' ? (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSaveNew(true)}
                className="flex-1 h-10 px-4 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black mono:hover:bg-neutral-800 dark:bg-[#2E7D4F] dark:hover:bg-[#36925C] text-[#FCF9F2] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>إضافة والبدء الآن</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveNew(false)}
                className="h-10 px-4 rounded-lg border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] bg-[#F5EFE2] hover:bg-[#ECE4D3] mono:bg-white mono:hover:bg-neutral-100 dark:bg-[#24211C] dark:hover:bg-[#2E2A23] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>حفظ فقط</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleAppend({ startImmediately: true })}
                className="flex-1 h-10 px-4 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black mono:hover:bg-neutral-800 dark:bg-[#2E7D4F] dark:hover:bg-[#36925C] text-[#FCF9F2] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{targetGoal?.startedAt ? 'تحديث ومتابعة الهدف' : 'تحديث والبدء الآن'}</span>
              </button>
              {targetGoal && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteGoal(targetGoal.id);
                    onClose();
                  }}
                  title="حذف الهدف"
                  aria-label="حذف الهدف"
                  className="w-10 h-10 rounded-lg border border-[#E5D3CE] dark:border-[#3D2724] text-[#991B1B] dark:text-[#F87171] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#7F1D1D]/25 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
