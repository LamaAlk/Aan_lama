import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Move,
  Sticker,
  Upload,
  X,
} from 'lucide-react';
import type {
  DailyTimeBlock,
  DayQuickNote,
  PlacedSticker,
  SahifaState,
  SahifaViewMode,
} from '../types/sahifa';
import {
  PRESET_STICKERS,
  addDaysIso,
  formatSahifaDate,
  getTodayIso,
  isoToDate,
} from '../data/sahifaData';
import { SahifaCalendarViews } from './SahifaCalendarViews';

interface SahifaCalendarSheetProps {
  isOpen: boolean;
  state: SahifaState;
  viewMode: Exclude<SahifaViewMode, 'books'>;
  viewYear: number;
  viewMonth: number;
  selectedDate: string;
  onClose: () => void;
  onChangeViewMode: (mode: Exclude<SahifaViewMode, 'books'>) => void;
  onChangeMonth: (year: number, month: number) => void;
  onSelectDate: (iso: string) => void;
  onOpenBookAtDay: (bookId: string, dayIndex: number) => void;
  onMoveBookStartDate: (bookId: string, newStartDate: string) => void;
  onPlaceSticker: (key: string, label: string, monthKey: string, customUrl?: string) => string;
  onAddCustomSticker: (label: string, imageUrl: string) => void;
  onUpdateSticker: (stickerId: string, patch: Partial<PlacedSticker>) => void;
  onDeleteSticker: (stickerId: string) => void;
  onUpdateDayNote: (dateIso: string, patch: Partial<DayQuickNote>) => void;
  onToggleBlockComplete: (dateIso: string, blockId: string) => void;
  onAddDailyBlock: (dateIso: string, block: Omit<DailyTimeBlock, 'id'>) => void;
  onDeleteDailyBlock: (dateIso: string, blockId: string) => void;
}

const MODE_TABS: {
  id: Exclude<SahifaViewMode, 'books'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'monthly', label: 'الشهري', icon: Calendar },
  { id: 'weekly', label: 'الأسبوعي', icon: CalendarRange },
  { id: 'daily', label: 'اليومي', icon: Clock },
  { id: 'yearly', label: 'السنوي', icon: CalendarDays },
];

export const SahifaCalendarSheet: React.FC<SahifaCalendarSheetProps> = ({
  isOpen,
  state,
  viewMode,
  viewYear,
  viewMonth,
  selectedDate,
  onClose,
  onChangeViewMode,
  onChangeMonth,
  onSelectDate,
  onOpenBookAtDay,
  onMoveBookStartDate,
  onPlaceSticker,
  onAddCustomSticker,
  onUpdateSticker,
  onDeleteSticker,
  onUpdateDayNote,
  onToggleBlockComplete,
  onAddDailyBlock,
  onDeleteDailyBlock,
}) => {
  const [stickerTrayOpen, setStickerTrayOpen] = useState(false);
  const [stickerEditMode, setStickerEditMode] = useState(false);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const currentMonthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const heading = useMemo(() => {
    if (viewMode === 'yearly') return `التقويم السنوي · ${viewYear}`;
    if (viewMode === 'daily') {
      const m = formatSahifaDate(isoToDate(selectedDate));
      return `${m.weekday} · ${m.gregorian}`;
    }
    if (viewMode === 'weekly') {
      const m = formatSahifaDate(isoToDate(selectedDate));
      return `أسبوع ${m.gregorian}`;
    }
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('ar-SA', {
      month: 'long',
      year: 'numeric',
    });
  }, [selectedDate, viewMode, viewMonth, viewYear]);

  const handleStep = (dir: -1 | 1) => {
    if (viewMode === 'yearly') {
      onChangeMonth(viewYear + dir, viewMonth);
    } else if (viewMode === 'monthly') {
      const d = new Date(viewYear, viewMonth + dir, 1);
      onChangeMonth(d.getFullYear(), d.getMonth());
    } else if (viewMode === 'weekly') {
      const next = addDaysIso(selectedDate, dir * 7);
      onSelectDate(next);
      const dt = isoToDate(next);
      onChangeMonth(dt.getFullYear(), dt.getMonth());
    } else {
      const next = addDaysIso(selectedDate, dir);
      onSelectDate(next);
      const dt = isoToDate(next);
      onChangeMonth(dt.getFullYear(), dt.getMonth());
    }
  };

  const handleToday = () => {
    const now = new Date();
    onChangeMonth(now.getFullYear(), now.getMonth());
    onSelectDate(getTodayIso());
  };

  const handleUploadSticker = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const label = file.name.replace(/\.[^.]+$/, '').slice(0, 16) || 'ستيكر';
        onAddCustomSticker(label, reader.result);
        const id = onPlaceSticker('custom', label, currentMonthKey, reader.result);
        onChangeViewMode('monthly');
        setStickerEditMode(true);
        setSelectedStickerId(id);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2.5 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 14 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-6xl h-[90vh] flex flex-col rounded-3xl bg-[#F4F0E8] dark:bg-[#151411] border border-[#E2DAC8] dark:border-[#2C2924] shadow-2xl overflow-hidden"
          >
            {/* Top Bar */}
            <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#FCFBF7] dark:bg-[#1B1A17] border-b border-[#E5DEC9] dark:border-[#2A2721] flex flex-wrap items-center justify-between gap-3">
              {/* Period Nav + Title */}
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label="السابق"
                    className="w-9 h-9 rounded-xl border border-[#E5DEC9] dark:border-[#2E2B25] flex items-center justify-center hover:border-[#1E5631] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToday}
                    className="h-9 px-3 rounded-xl border border-[#E5DEC9] dark:border-[#2E2B25] text-xs font-medium hover:border-[#1E5631] cursor-pointer"
                  >
                    اليوم
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label="التالي"
                    className="w-9 h-9 rounded-xl border border-[#E5DEC9] dark:border-[#2E2B25] flex items-center justify-center hover:border-[#1E5631] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                  {heading}
                </h2>
              </div>

              {/* View Mode Switcher */}
              <div className="flex items-center gap-1 bg-[#F0EAE0] dark:bg-[#131210] p-1 rounded-xl">
                {MODE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = viewMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        onChangeViewMode(tab.id);
                        if (tab.id !== 'monthly') setStickerEditMode(false);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-display font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24221D] text-[#1E5631] dark:text-[#8AD1A8] shadow-xs'
                          : 'text-[#6D665B] dark:text-[#A39B8F] hover:text-[#1D1B18]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sticker Tools + Close */}
              <div className="flex items-center gap-2">
                {viewMode === 'monthly' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStickerTrayOpen((v) => !v)}
                      className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                        stickerTrayOpen
                          ? 'bg-[#1E5631] text-white border-[#1E5631]'
                          : 'border-[#E5DEC9] dark:border-[#2E2B25] hover:border-[#1E5631]'
                      }`}
                    >
                      <Sticker className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">الستيكرات</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStickerEditMode((v) => !v);
                        setSelectedStickerId(null);
                      }}
                      className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                        stickerEditMode
                          ? 'bg-[#9A6B2F] text-white border-[#9A6B2F]'
                          : 'border-[#E5DEC9] dark:border-[#2E2B25] hover:border-[#1E5631]'
                      }`}
                    >
                      <Move className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {stickerEditMode ? 'إنهاء التحريك' : 'تحريك'}
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="العودة للمكتب ثلاثي الأبعاد"
                  className="w-9 h-9 rounded-xl border border-[#E5DEC9] dark:border-[#2E2B25] flex items-center justify-center hover:border-[#1E5631] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Optional Compact Sticker Picker Tray */}
            {stickerTrayOpen && viewMode === 'monthly' && (
              <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#FBF8F1] dark:bg-[#191815] border-b border-[#E5DEC9] dark:border-[#2A2721] flex items-center gap-3 overflow-x-auto">
                <span className="text-xs font-display font-semibold text-[#5D564C] dark:text-[#B0A89B] shrink-0">
                  أضف للصحيفة:
                </span>
                {PRESET_STICKERS.map((stk) => (
                  <button
                    key={stk.key}
                    type="button"
                    onClick={() => {
                      const id = onPlaceSticker(stk.key, stk.label, currentMonthKey);
                      setStickerEditMode(true);
                      setSelectedStickerId(id);
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#23211D] border border-[#E5DEC9] dark:border-[#322E27] hover:border-[#1E5631] flex items-center gap-1.5 text-xs cursor-pointer"
                  >
                    <span
                      className="w-6 h-6 shrink-0"
                      dangerouslySetInnerHTML={{ __html: stk.svg }}
                    />
                    <span>{stk.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="shrink-0 px-3 py-1.5 rounded-xl border border-dashed border-[#C7BEAB] dark:border-[#3D3830] text-xs flex items-center gap-1.5 hover:border-[#1E5631] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع صورة</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadSticker}
                  className="hidden"
                />
              </div>
            )}

            {/* Main Calendar Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <SahifaCalendarViews
                state={state}
                viewMode={viewMode}
                viewYear={viewYear}
                viewMonth={viewMonth}
                selectedDate={selectedDate}
                stickerEditMode={stickerEditMode}
                selectedStickerId={selectedStickerId}
                onSelectDate={onSelectDate}
                onChangeMonth={onChangeMonth}
                onChangeViewMode={(m) => {
                  if (m !== 'books') onChangeViewMode(m);
                }}
                onOpenBookAtDay={(bookId, dayIndex) => {
                  onClose();
                  onOpenBookAtDay(bookId, dayIndex);
                }}
                onMoveBookStartDate={onMoveBookStartDate}
                onSelectSticker={setSelectedStickerId}
                onUpdateSticker={onUpdateSticker}
                onDeleteSticker={onDeleteSticker}
                onUpdateDayNote={onUpdateDayNote}
                onToggleBlockComplete={onToggleBlockComplete}
                onAddDailyBlock={onAddDailyBlock}
                onDeleteDailyBlock={onDeleteDailyBlock}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
