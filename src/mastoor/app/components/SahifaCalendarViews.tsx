import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysIso,
  buildDefaultDailyBlocks,
  diffDaysIso,
  formatHourAr,
  formatSahifaDate,
  getTodayIso,
  isoToDate,
  PAPER_PATTERNS,
  PLAN_ACCENT_COLORS,
} from '../data/sahifaData';
import type {
  DailyTimeBlock,
  DayQuickNote,
  PlacedSticker,
  SahifaBook,
  SahifaState,
  SahifaViewMode,
} from '../types/sahifa';
import { StickerLayer } from './StickerLayer';

const WEEKDAYS_FULL = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEKDAYS_SHORT = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];

interface SahifaCalendarViewsProps {
  state: SahifaState;
  viewMode: Exclude<SahifaViewMode, 'books'>;
  viewYear: number;
  viewMonth: number; // 0..11
  selectedDate: string;
  stickerEditMode: boolean;
  selectedStickerId: string | null;
  onSelectDate: (iso: string) => void;
  onChangeMonth: (year: number, month: number) => void;
  onChangeViewMode: (mode: SahifaViewMode) => void;
  onOpenBookAtDay: (bookId: string, dayIndex: number) => void;
  onMoveBookStartDate: (bookId: string, newStartDate: string) => void;
  onSelectSticker: (id: string | null) => void;
  onUpdateSticker: (id: string, patch: Partial<PlacedSticker>) => void;
  onDeleteSticker: (id: string) => void;
  onUpdateDayNote: (dateIso: string, patch: Partial<DayQuickNote>) => void;
  onToggleBlockComplete: (dateIso: string, blockId: string) => void;
  onAddDailyBlock: (dateIso: string, block: Omit<DailyTimeBlock, 'id'>) => void;
  onDeleteDailyBlock: (dateIso: string, blockId: string) => void;
}

function getBooksForDate(books: SahifaBook[], dateIso: string): { book: SahifaBook; dayIndex: number }[] {
  const results: { book: SahifaBook; dayIndex: number }[] = [];
  for (const book of books) {
    if (!book.activeOnCalendar) continue;
    const diff = diffDaysIso(book.startDate, dateIso);
    if (diff >= 0 && diff < book.durationDays) {
      results.push({ book, dayIndex: diff + 1 });
    }
  }
  return results;
}

export const SahifaCalendarViews: React.FC<SahifaCalendarViewsProps> = ({
  state,
  viewMode,
  viewYear,
  viewMonth,
  selectedDate,
  stickerEditMode,
  selectedStickerId,
  onSelectDate,
  onChangeMonth,
  onChangeViewMode,
  onOpenBookAtDay,
  onMoveBookStartDate,
  onSelectSticker,
  onUpdateSticker,
  onDeleteSticker,
  onUpdateDayNote,
  onToggleBlockComplete,
  onAddDailyBlock,
  onDeleteDailyBlock,
}) => {
  const todayIso = getTodayIso();
  const [dragOverIso, setDragOverIso] = useState<string | null>(null);
  const [showAddBlock, setShowAddBlock] = useState(false);
  const [blockTitle, setBlockTitle] = useState('');
  const [blockHour, setBlockHour] = useState('16');
  const [blockDuration, setBlockDuration] = useState('1');
  const [blockKind, setBlockKind] = useState<DailyTimeBlock['kind']>('available');

  const paperClass = PAPER_PATTERNS[state.preferences.calendarPaper]?.className || '';
  const monthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const monthStickers = useMemo(
    () =>
      state.preferences.showStickers
        ? state.stickers.filter((s) => s.monthKey === monthKey || s.monthKey === 'global')
        : [],
    [monthKey, state.preferences.showStickers, state.stickers]
  );

  // Build Monthly Grid
  const monthCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startOffset = first.getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: { iso: string | null; dayNum: number | null; hijriDay?: string }[] = [];
    for (let i = 0; i < startOffset; i++) cells.push({ iso: null, dayNum: null });
    for (let d = 1; d <= totalDays; d++) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      const iso = `${viewYear}-${mStr}-${dStr}`;
      let hijriDay = '';
      try {
        hijriDay = new Date(viewYear, viewMonth, d).toLocaleDateString('ar-SA-u-ca-islamic-umalqura', {
          day: 'numeric',
        });
      } catch {
        hijriDay = '';
      }
      cells.push({ iso, dayNum: d, hijriDay });
    }
    return cells;
  }, [viewMonth, viewYear]);

  // Build Weekly Spread (7 days starting Sunday of selectedDate's week)
  const weekDays = useMemo(() => {
    const dt = isoToDate(selectedDate);
    const sundayOffset = -dt.getDay();
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysIso(selectedDate, sundayOffset + i);
      const info = formatSahifaDate(isoToDate(iso));
      return { ...info, dayNum: Number(iso.slice(8)) };
    });
  }, [selectedDate]);

  // Build Yearly 12 Months
  const yearMonths = useMemo(() => {
    return Array.from({ length: 12 }, (_, mIdx) => {
      const first = new Date(viewYear, mIdx, 1);
      const daysCount = new Date(viewYear, mIdx + 1, 0).getDate();
      const label = first.toLocaleDateString('ar-SA', { month: 'long' });
      const days = Array.from({ length: daysCount }, (_, i) => {
        const d = i + 1;
        const iso = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const activeBooks = getBooksForDate(state.books, iso);
        return { d, iso, activeBooks };
      });
      return {
        monthIndex: mIdx,
        label,
        firstWeekday: first.getDay(),
        days,
        isCurrentMonth: viewYear === new Date().getFullYear() && mIdx === new Date().getMonth(),
      };
    });
  }, [state.books, viewYear]);

  // Daily blocks for selectedDate
  const dailyBlocks = useMemo(() => {
    const raw =
      state.dailyBlocks[selectedDate] || buildDefaultDailyBlocks(state.preferences.city);
    return state.preferences.showPrayerBlocks ? raw : raw.filter((b) => b.kind !== 'prayer');
  }, [selectedDate, state.dailyBlocks, state.preferences.city, state.preferences.showPrayerBlocks]);

  const selectedDayInfo = useMemo(() => formatSahifaDate(isoToDate(selectedDate)), [selectedDate]);
  const selectedDayNote = state.dayNotes[selectedDate] || {
    dateIso: selectedDate,
    text: '',
    completedBlocks: [],
    tahsinMorning: false,
    tahsinEvening: false,
  };
  const selectedDayBooks = useMemo(
    () => getBooksForDate(state.books, selectedDate),
    [selectedDate, state.books]
  );

  const handleAddBlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    onAddDailyBlock(selectedDate, {
      title: blockTitle.trim(),
      startHour: Math.max(0, Math.min(23.5, Number(blockHour) || 12)),
      durationHours: Math.max(0.5, Math.min(8, Number(blockDuration) || 1)),
      kind: blockKind,
    });
    setBlockTitle('');
    setShowAddBlock(false);
  };

  /* =================== MONTHLY PAPER SPREAD =================== */
  if (viewMode === 'monthly') {
    return (
      <div
        className={`relative rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] shadow-xs overflow-hidden ${paperClass}`}
      >
        {/* Interactive Sticker Layer */}
        <StickerLayer
          stickers={monthStickers}
          editMode={stickerEditMode}
          selectedId={selectedStickerId}
          onSelect={onSelectSticker}
          onUpdate={onUpdateSticker}
          onDelete={onDeleteSticker}
        />

        <div className="relative z-10 p-3 sm:p-5">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pb-2.5 mb-2 border-b border-[#E5DEC9] dark:border-[#2B2822] text-center">
            {WEEKDAYS_FULL.map((day, idx) => (
              <div
                key={day}
                className="font-display text-[11px] sm:text-xs font-semibold text-[#6E675C] dark:text-[#A39B8F]"
              >
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{WEEKDAYS_SHORT[idx]}</span>
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {monthCells.map((cell, idx) => {
              if (!cell.iso || cell.dayNum === null) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[82px] sm:min-h-[112px] rounded-xl bg-transparent"
                  />
                );
              }

              const dayBooks = getBooksForDate(state.books, cell.iso);
              const note = state.dayNotes[cell.iso];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const isDragTarget = dragOverIso === cell.iso;

              return (
                <div
                  key={cell.iso}
                  onClick={() => onSelectDate(cell.iso!)}
                  onDoubleClick={() => {
                    onSelectDate(cell.iso!);
                    onChangeViewMode('daily');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIso !== cell.iso) setDragOverIso(cell.iso);
                  }}
                  onDragLeave={() => {
                    if (dragOverIso === cell.iso) setDragOverIso(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverIso(null);
                    const draggedBookId = e.dataTransfer.getData('text/sahifa-book-id');
                    if (draggedBookId && cell.iso) {
                      onMoveBookStartDate(draggedBookId, cell.iso);
                    }
                  }}
                  className={`min-h-[86px] sm:min-h-[116px] p-1.5 sm:p-2 rounded-xl border transition-colors flex flex-col justify-between cursor-pointer ${
                    isDragTarget
                      ? 'border-[#1E5631] dark:border-[#66B383] bg-[#1E5631]/10 dark:bg-[#66B383]/15'
                      : isSelected
                      ? 'border-[#1E5631] dark:border-[#66B383] bg-white/95 dark:bg-[#22201B]'
                      : isToday
                      ? 'border-[#C5A572] dark:border-[#C5A572]/70 bg-[#FBF7EC]/90 dark:bg-[#211E17]'
                      : 'border-[#EAE4D6]/85 dark:border-[#282520] bg-white/60 dark:bg-[#1C1B18]/65 hover:border-[#CFC5B4] dark:hover:border-[#3A362E]'
                  }`}
                >
                  {/* Day Number + Hijri */}
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-mono text-xs sm:text-sm tabular-nums leading-none ${
                        isToday
                          ? 'font-bold text-[#1E5631] dark:text-[#8AD1A8]'
                          : isSelected
                          ? 'font-bold text-[#1D1B18] dark:text-white'
                          : 'font-medium text-[#4D473F] dark:text-[#C5BEB2]'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {cell.hijriDay && (
                      <span className="text-[10px] text-[#9A9184] dark:text-[#787065] leading-none hidden sm:inline">
                        {cell.hijriDay} هـ
                      </span>
                    )}
                  </div>

                  {/* Active Book Schedule Strips (Draggable to move start date, clickable to open Notebook!) */}
                  <div className="mt-1.5 space-y-1 flex-1 overflow-hidden">
                    {dayBooks.slice(0, 3).map(({ book, dayIndex }) => {
                      const palette = PLAN_ACCENT_COLORS[book.accentColor] || PLAN_ACCENT_COLORS.emerald;
                      const isStart = dayIndex === 1;
                      const pageEntry = book.pages[dayIndex];
                      const hasLogged =
                        pageEntry &&
                        (pageEntry.note.trim().length > 0 || pageEntry.completedTaskIds.length > 0);

                      return (
                        <button
                          key={book.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/sahifa-book-id', book.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDate(cell.iso!);
                            onOpenBookAtDay(book.id, dayIndex);
                          }}
                          title={`${book.name} — اليوم ${dayIndex} (انقر لفتح الدفتر أو اسحب لنقل بداية الخطة)`}
                          className={`w-full text-right px-1.5 py-0.5 rounded-md text-[10px] sm:text-[11px] font-display font-medium truncate flex items-center justify-between gap-1 transition-opacity hover:opacity-90 cursor-pointer ${
                            isStart ? palette.bar : palette.soft
                          }`}
                        >
                          <span className="truncate">{book.name}</span>
                          {hasLogged && <Check className="w-2.5 h-2.5 shrink-0" />}
                        </button>
                      );
                    })}
                    {dayBooks.length > 3 && (
                      <div className="text-[10px] text-[#8E867B] px-1">+{dayBooks.length - 3} أخرى</div>
                    )}
                  </div>

                  {/* Subtle note indicator */}
                  {note?.text?.trim() && (
                    <div className="mt-1 text-[10px] text-[#7A7368] dark:text-[#9D9589] truncate">
                      {note.text}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  /* =================== WEEKLY SPREAD =================== */
  if (viewMode === 'weekly') {
    return (
      <div
        className={`rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] p-4 sm:p-6 ${paperClass}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayBooks = getBooksForDate(state.books, day.iso);
            const note = state.dayNotes[day.iso];
            const isToday = day.iso === todayIso;
            const isSelected = day.iso === selectedDate;

            return (
              <div
                key={day.iso}
                onClick={() => onSelectDate(day.iso)}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between min-h-[260px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#1E5631] dark:border-[#66B383] bg-white dark:bg-[#211F1B]'
                    : isToday
                    ? 'border-[#C5A572] bg-[#FBF7EC] dark:bg-[#201D16]'
                    : 'border-[#EAE4D6] dark:border-[#2A2722] bg-white/75 dark:bg-[#1C1B18]/80 hover:border-[#CFC5B4]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between pb-2.5 mb-3 border-b border-[#ECE7DC] dark:border-[#2A2722]">
                    <span className="font-display text-xs font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                      {day.weekday}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#1E5631] dark:text-[#8AD1A8]">
                      {day.dayNum}
                    </span>
                  </div>

                  {/* Plans on this day */}
                  <div className="space-y-2">
                    {dayBooks.length === 0 ? (
                      <p className="text-[11px] text-[#9A9184] py-2">يوم حر للتأمل</p>
                    ) : (
                      dayBooks.map(({ book, dayIndex }) => {
                        const palette = PLAN_ACCENT_COLORS[book.accentColor] || PLAN_ACCENT_COLORS.emerald;
                        const entry = book.pages[dayIndex];
                        const doneCount = entry?.completedTaskIds.length || 0;
                        return (
                          <button
                            key={book.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenBookAtDay(book.id, dayIndex);
                            }}
                            className={`w-full p-2 rounded-xl text-right transition-opacity hover:opacity-90 cursor-pointer ${palette.soft}`}
                          >
                            <div className="font-display text-xs font-semibold truncate">{book.name}</div>
                            <div className="text-[10px] opacity-80 mt-0.5 tabular-nums">
                              اليوم {dayIndex} · {doneCount}/{book.tasks.length} مهام
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Inline Quick Note per Week Day */}
                <div className="mt-4 pt-3 border-t border-[#ECE7DC] dark:border-[#2A2722]">
                  <textarea
                    rows={2}
                    value={note?.text || ''}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateDayNote(day.iso, { text: e.target.value })}
                    placeholder="ملاحظة سريعة..."
                    className="w-full resize-none bg-transparent text-xs text-[#4D473F] dark:text-[#D5CEC2] placeholder:text-[#A59C8F] focus:outline-none leading-relaxed"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* =================== DAILY TIME-BLOCK SPREAD =================== */
  if (viewMode === 'daily') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Timeline Schedule (7 cols) */}
        <section
          className={`xl:col-span-7 rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] p-5 sm:p-6 ${paperClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-[#E5DEC9] dark:border-[#2B2822]">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                الجدول الزمني · {selectedDayInfo.weekday}
              </h2>
              <p className="text-xs text-[#70695E] dark:text-[#9D9589] mt-0.5">
                {selectedDayInfo.hijri} · {selectedDayInfo.gregorian} · مواقيت {state.preferences.city}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddBlock((v) => !v)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {showAddBlock ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddBlock ? 'إغلاق' : 'إضافة فترة'}</span>
            </button>
          </div>

          {showAddBlock && (
            <form
              onSubmit={handleAddBlockSubmit}
              className="mb-5 p-4 rounded-2xl bg-white dark:bg-[#151411] border border-[#E5DEC9] dark:border-[#2E2B25] space-y-3"
            >
              <input
                type="text"
                required
                value={blockTitle}
                onChange={(e) => setBlockTitle(e.target.value)}
                placeholder="اسم الفترة (مثال: جلسة مراجعة أو ورد القرآن)"
                className="w-full h-10 px-3 rounded-xl bg-[#F7F5F0] dark:bg-[#1D1C18] border border-[#E2DDD2] dark:border-[#302D27] text-sm focus:outline-none focus:border-[#1E5631]"
              />
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#70695E] mb-1">الساعة (0-23)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={23.5}
                    value={blockHour}
                    onChange={(e) => setBlockHour(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#1D1C18] border border-[#E2DDD2] dark:border-[#302D27] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#70695E] mb-1">المدة (ساعات)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={8}
                    value={blockDuration}
                    onChange={(e) => setBlockDuration(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#1D1C18] border border-[#E2DDD2] dark:border-[#302D27] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#70695E] mb-1">النوع</label>
                  <select
                    value={blockKind}
                    onChange={(e) => setBlockKind(e.target.value as DailyTimeBlock['kind'])}
                    className="w-full h-9 px-2 rounded-lg bg-[#F7F5F0] dark:bg-[#1D1C18] border border-[#E2DDD2] dark:border-[#302D27] text-xs"
                  >
                    <option value="available">فترة متاحة</option>
                    <option value="plan">إنجاز خطة</option>
                    <option value="busy">مشغول</option>
                    <option value="prayer">عبادة / صلاة</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-semibold cursor-pointer"
              >
                حفظ في الجدول اليومي
              </button>
            </form>
          )}

          {/* Time Blocks List */}
          <div className="space-y-2.5">
            {dailyBlocks.map((blk) => {
              const isDone = selectedDayNote.completedBlocks.includes(blk.id);
              const kindLabel =
                blk.kind === 'prayer'
                  ? 'صلاة وذكر'
                  : blk.kind === 'busy'
                  ? 'فترة مشغول'
                  : blk.kind === 'plan'
                  ? 'إنجاز خطة'
                  : 'فترة متاحة';

              const surfaceClass =
                blk.kind === 'prayer'
                  ? 'bg-[#1E5631]/8 dark:bg-[#52A677]/12 border-[#1E5631]/20 dark:border-[#52A677]/25'
                  : blk.kind === 'busy'
                  ? 'bg-[#EFECE4]/90 dark:bg-[#23211C] border-[#E0D9CA] dark:border-[#322F28]'
                  : 'bg-white/90 dark:bg-[#1D1C18] border-[#E5DEC9] dark:border-[#2E2B25]';

              return (
                <div
                  key={blk.id}
                  className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${surfaceClass}`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleBlockComplete(selectedDate, blk.id)}
                    className="flex-1 flex items-center gap-3 text-right min-w-0 cursor-pointer"
                  >
                    <span
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        isDone
                          ? 'bg-[#1E5631] dark:bg-[#52A677] border-[#1E5631] dark:border-[#52A677] text-white dark:text-[#111512]'
                          : 'border-[#C7BFA9] dark:border-[#423E36]'
                      }`}
                    >
                      {isDone && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`font-display text-sm font-semibold truncate ${
                          isDone ? 'line-through opacity-55' : 'text-[#1D1B18] dark:text-[#F2EFE8]'
                        }`}
                      >
                        {blk.title}
                      </div>
                      <div className="text-xs text-[#70695E] dark:text-[#9D9589] flex items-center gap-1.5 mt-0.5 tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>{formatHourAr(blk.startHour)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{Math.round(blk.durationHours * 60)} د</span>
                        <span aria-hidden="true">·</span>
                        <span>{kindLabel}</span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteDailyBlock(selectedDate, blk.id)}
                    aria-label="حذف الفترة"
                    className="p-1.5 rounded-lg text-[#9A9184] hover:text-[#B24034] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Side: Active Books Today + Quick Reflection & Tahsin (5 cols) */}
        <div className="xl:col-span-5 space-y-5">
          <section className="rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] p-5">
            <h3 className="font-display text-sm font-bold text-[#1D1B18] dark:text-[#F2EFE8] pb-3 border-b border-[#ECE7DC] dark:border-[#26241F]">
              دفاتر وخطط هذا اليوم
            </h3>
            {selectedDayBooks.length === 0 ? (
              <p className="text-xs text-[#7A7368] py-6 text-center">
                لا توجد دفاتر نشطة تغطي هذا اليوم.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE7DC] dark:divide-[#26241F] mt-1">
                {selectedDayBooks.map(({ book, dayIndex }) => {
                  const palette = PLAN_ACCENT_COLORS[book.accentColor] || PLAN_ACCENT_COLORS.emerald;
                  const entry = book.pages[dayIndex];
                  const completed = entry?.completedTaskIds.length || 0;
                  return (
                    <div key={book.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-display text-sm font-semibold text-[#1D1B18] dark:text-[#F2EFE8] truncate">
                          {book.name}
                        </div>
                        <div className="text-xs text-[#70695E] dark:text-[#9D9589] mt-0.5 tabular-nums">
                          اليوم {dayIndex} من {book.durationDays} · أُنجز {completed}/{book.tasks.length}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenBookAtDay(book.id, dayIndex)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${palette.soft}`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>فتح الدفتر</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                تحصين الأذكار وتدوين اليوم
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateDayNote(selectedDate, { tahsinMorning: !selectedDayNote.tahsinMorning })
                }
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  selectedDayNote.tahsinMorning
                    ? 'bg-[#1E5631] text-white border-[#1E5631] dark:bg-[#52A677] dark:text-[#111512]'
                    : 'bg-white dark:bg-[#141310] border-[#E5DEC9] dark:border-[#2E2B25] text-[#5C564C] dark:text-[#B5AEA2]'
                }`}
              >
                {selectedDayNote.tahsinMorning && <Check className="w-3.5 h-3.5" />}
                <span>أذكار الصباح</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateDayNote(selectedDate, { tahsinEvening: !selectedDayNote.tahsinEvening })
                }
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  selectedDayNote.tahsinEvening
                    ? 'bg-[#1E5631] text-white border-[#1E5631] dark:bg-[#52A677] dark:text-[#111512]'
                    : 'bg-white dark:bg-[#141310] border-[#E5DEC9] dark:border-[#2E2B25] text-[#5C564C] dark:text-[#B5AEA2]'
                }`}
              >
                {selectedDayNote.tahsinEvening && <Check className="w-3.5 h-3.5" />}
                <span>أذكار المساء</span>
              </button>
            </div>

            <textarea
              rows={5}
              value={selectedDayNote.text}
              onChange={(e) => onUpdateDayNote(selectedDate, { text: e.target.value })}
              placeholder="دوّن خلاصة يومك، خاطرة، أو أهم إنجاز هنا..."
              className="w-full p-3.5 rounded-2xl bg-white dark:bg-[#141310] border border-[#E5DEC9] dark:border-[#2E2B25] text-sm leading-relaxed text-[#1D1B18] dark:text-[#F2EFE8] placeholder:text-[#9A9184] focus:outline-none focus:border-[#1E5631]"
            />
          </section>
        </div>
      </div>
    );
  }

  /* =================== YEARLY 12-MONTH OVERVIEW =================== */
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {yearMonths.map((m) => (
        <section
          key={m.monthIndex}
          className={`rounded-2xl bg-[#FCFBF7] dark:bg-[#191815] border p-4 flex flex-col justify-between transition-colors ${
            m.isCurrentMonth
              ? 'border-[#1E5631] dark:border-[#66B383]'
              : 'border-[#E5DEC9] dark:border-[#2A2823]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onChangeMonth(viewYear, m.monthIndex);
              onChangeViewMode('monthly');
            }}
            className="w-full flex items-center justify-between pb-2 mb-2.5 border-b border-[#ECE7DC] dark:border-[#26241F] text-right hover:opacity-80 cursor-pointer"
          >
            <span className="font-display text-sm font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
              {m.label}
            </span>
            <span className="font-mono text-xs tabular-nums text-[#8E867B]">{viewYear}</span>
          </button>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-display text-[#8E867B] mb-1.5">
            {WEEKDAYS_SHORT.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: m.firstWeekday }).map((_, i) => (
              <div key={`b-${i}`} className="aspect-square" />
            ))}
            {m.days.map((day) => {
              const hasPlan = day.activeBooks.length > 0;
              const isToday = day.iso === todayIso;
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => {
                    onChangeMonth(viewYear, m.monthIndex);
                    onSelectDate(day.iso);
                    onChangeViewMode('daily');
                  }}
                  className={`aspect-square rounded-md flex items-center justify-center font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                    isToday
                      ? 'bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] font-bold'
                      : hasPlan
                      ? 'bg-[#1E5631]/14 dark:bg-[#52A677]/20 text-[#1E5631] dark:text-[#96DDB2] font-semibold'
                      : 'text-[#5C564C] dark:text-[#A39B8F] hover:bg-[#EFECE4] dark:hover:bg-[#26241F]'
                  }`}
                >
                  {day.d}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
