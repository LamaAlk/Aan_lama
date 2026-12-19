import React, { useMemo, useRef, useState } from 'react';
import {
  Book,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysIso,
  COVER_MATERIALS,
  formatSahifaDate,
  isoToDate,
  PAPER_PATTERNS,
  PLAN_ACCENT_COLORS,
} from '../data/sahifaData';
import type {
  BookPageEntry,
  CoverMaterial,
  PaperPattern,
  PlanAccentColor,
  SahifaBook,
} from '../types/sahifa';

interface NotebookSpreadModalProps {
  book: SahifaBook | null;
  initialDayIndex: number;
  onClose: () => void;
  onUpdateBook: (bookId: string, patch: Partial<SahifaBook>) => void;
  onUpdatePage: (
    bookId: string,
    dayIndex: number,
    updater: (entry: BookPageEntry) => BookPageEntry
  ) => void;
}

export const NotebookSpreadModal: React.FC<NotebookSpreadModalProps> = ({
  book,
  initialDayIndex,
  onClose,
  onUpdateBook,
  onUpdatePage,
}) => {
  const [dayIndex, setDayIndex] = useState(Math.max(1, initialDayIndex));
  const [closedCover, setClosedCover] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (book) {
      setDayIndex(Math.max(1, Math.min(book.durationDays, initialDayIndex)));
      setClosedCover(false);
      setSettingsOpen(false);
    }
  }, [book?.id, initialDayIndex]);

  const currentDateIso = useMemo(() => {
    if (!book) return '';
    return addDaysIso(book.startDate, dayIndex - 1);
  }, [book, dayIndex]);

  const currentDateMeta = useMemo(() => {
    if (!currentDateIso) return null;
    return formatSahifaDate(isoToDate(currentDateIso));
  }, [currentDateIso]);

  if (!book) return null;

  const cover = COVER_MATERIALS[book.coverMaterial] || COVER_MATERIALS.fawn;
  const paper = PAPER_PATTERNS[book.paperPattern] || PAPER_PATTERNS.ruled;
  const accent = PLAN_ACCENT_COLORS[book.accentColor] || PLAN_ACCENT_COLORS.emerald;

  const pageEntry: BookPageEntry = book.pages[dayIndex] || {
    dayIndex,
    dateIso: currentDateIso,
    note: '',
    completedTaskIds: [],
  };

  const toggleTask = (taskId: string) => {
    onUpdatePage(book.id, dayIndex, (entry) => {
      const exists = entry.completedTaskIds.includes(taskId);
      return {
        ...entry,
        dateIso: currentDateIso,
        completedTaskIds: exists
          ? entry.completedTaskIds.filter((id) => id !== taskId)
          : [...entry.completedTaskIds, taskId],
      };
    });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    onUpdateBook(book.id, {
      tasks: [...book.tasks, { id: `tk_${Date.now()}`, title, taskType: 'task' }],
    });
    setNewTaskTitle('');
  };

  const handleDeleteTask = (taskId: string) => {
    onUpdateBook(book.id, {
      tasks: book.tasks.filter((t) => t.id !== taskId),
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdatePage(book.id, dayIndex, (entry) => ({
          ...entry,
          dateIso: currentDateIso,
          photoDataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/50 backdrop-blur-[3px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={book.name}
        className="relative z-10 w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-[#F6F2EA] dark:bg-[#161512] border border-[#E2D9C8] dark:border-[#2C2924] shadow-2xl overflow-hidden"
      >
        {/* Top Book Bar */}
        <header className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#FCFBF7] dark:bg-[#1B1A17] border-b border-[#E7E1D3] dark:border-[#2A2722] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`w-3.5 h-8 rounded-sm shrink-0 ${cover.bg} border ${cover.border}`} />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#1D1B18] dark:text-[#F2EFE8] truncate">
                {book.name}
              </h2>
              <p className="text-xs text-[#70695E] dark:text-[#9D9589] truncate">
                {book.subtitle || `${book.dailyHours} ساعات يومياً · ${book.durationDays} يوماً`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setClosedCover((c) => !c)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5DEC9] dark:border-[#2E2B25] bg-white dark:bg-[#141310] text-xs font-medium text-[#1D1B18] dark:text-[#F2EFE8] flex items-center gap-1.5 hover:border-[#1E5631] cursor-pointer whitespace-nowrap"
            >
              {closedCover ? <BookOpen className="w-3.5 h-3.5" /> : <Book className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{closedCover ? 'فتح الصفحات' : 'عرض الغلاف'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((s) => !s)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                settingsOpen
                  ? 'bg-[#1E5631] text-white border-[#1E5631] dark:bg-[#52A677] dark:text-[#111512]'
                  : 'border-[#E5DEC9] dark:border-[#2E2B25] bg-white dark:bg-[#141310] text-[#1D1B18] dark:text-[#F2EFE8]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">إعدادات الدفتر</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق الدفتر"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#70695E] hover:bg-[#EFECE4] dark:hover:bg-[#26241F] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Inline Book Settings Strip */}
        {settingsOpen && (
          <div className="shrink-0 px-5 py-4 bg-[#EFECE4]/80 dark:bg-[#1F1E1A] border-b border-[#E2D9C8] dark:border-[#2C2924] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-[#70695E] dark:text-[#9D9589] mb-1.5">خامة الغلاف</label>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(COVER_MATERIALS) as CoverMaterial[]).map((mat) => (
                  <button
                    key={mat}
                    type="button"
                    onClick={() => onUpdateBook(book.id, { coverMaterial: mat })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      book.coverMaterial === mat
                        ? 'border-[#1E5631] dark:border-[#66B383] bg-white dark:bg-[#141310] font-bold'
                        : 'border-transparent bg-white/60 dark:bg-[#141310]/60'
                    }`}
                  >
                    {COVER_MATERIALS[mat].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[#70695E] dark:text-[#9D9589] mb-1.5">نمط الورق</label>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(PAPER_PATTERNS) as PaperPattern[]).map((pat) => (
                  <button
                    key={pat}
                    type="button"
                    onClick={() => onUpdateBook(book.id, { paperPattern: pat })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      book.paperPattern === pat
                        ? 'border-[#1E5631] dark:border-[#66B383] bg-white dark:bg-[#141310] font-bold'
                        : 'border-transparent bg-white/60 dark:bg-[#141310]/60'
                    }`}
                  >
                    {PAPER_PATTERNS[pat].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[#70695E] dark:text-[#9D9589] mb-1.5">لون الخطة في التقويم</label>
              <div className="flex flex-wrap items-center gap-2">
                {(Object.keys(PLAN_ACCENT_COLORS) as PlanAccentColor[]).map((col) => (
                  <button
                    key={col}
                    type="button"
                    title={PLAN_ACCENT_COLORS[col].label}
                    onClick={() => onUpdateBook(book.id, { accentColor: col })}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      PLAN_ACCENT_COLORS[col].dot
                    } ${book.accentColor === col ? 'ring-2 ring-offset-2 ring-[#1D1B18] dark:ring-white scale-110' : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Body: Either Closed Book Cover Preview OR Two-Page Open Spread */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          {closedCover ? (
            <div className="py-6 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setClosedCover(false)}
                className={`relative w-full max-w-sm aspect-[3/4] rounded-l-3xl rounded-r-md shadow-xl border flex overflow-hidden text-right transition-transform hover:scale-[1.01] cursor-pointer ${cover.bg} ${cover.border} ${cover.text}`}
              >
                <div className={`w-7 shrink-0 h-full ${cover.spine} border-l border-black/15`} />
                <div className="flex-1 p-8 flex flex-col justify-between">
                  <div className="text-xs opacity-75">
                    {book.durationDays} يوماً · {book.dailyHours} ساعات يومياً
                  </div>
                  <div className="space-y-3 border-y border-current/20 py-6">
                    <h3 className="font-serif-ar text-3xl font-bold leading-snug">{book.name}</h3>
                    {book.subtitle && <p className="text-sm opacity-85">{book.subtitle}</p>}
                  </div>
                  <div className="flex items-center justify-between text-xs opacity-80">
                    <span>{book.hashtags.join(' ')}</span>
                    <span className="font-display font-semibold">اضغط لفتح الدفتر</span>
                  </div>
                </div>
              </button>
            </div>
          ) : (
            /* Open Two-Page Spread */
            <div className="grid grid-cols-1 lg:grid-cols-2 rounded-2xl overflow-hidden border border-[#DFD6C5] dark:border-[#2C2924] shadow-md bg-[#FCFBF7] dark:bg-[#191815]">
              {/* Right Page: Day Header + Tasks Checklist */}
              <div
                className={`p-5 sm:p-7 border-b lg:border-b-0 lg:border-l border-[#E4DCCB] dark:border-[#2C2924] flex flex-col justify-between ${paper.className}`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2 pb-3.5 mb-5 border-b border-[#E5DEC9] dark:border-[#2C2924]">
                    <div>
                      <span className={`text-xs font-display font-bold ${accent.text}`}>
                        اليوم {dayIndex} من {book.durationDays}
                      </span>
                      {currentDateMeta && (
                        <div className="text-xs text-[#70695E] dark:text-[#9D9589] mt-0.5">
                          {currentDateMeta.weekday} · {currentDateMeta.hijri} · {currentDateMeta.gregorian}
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#70695E] dark:text-[#9D9589]">
                      {pageEntry.completedTaskIds.length}/{book.tasks.length} منجز
                    </span>
                  </div>

                  <h3 className="font-display text-sm font-bold text-[#1D1B18] dark:text-[#F2EFE8] mb-3">
                    أهداف ومهام هذا اليوم
                  </h3>

                  <div className="space-y-2">
                    {book.tasks.map((task) => {
                      const done = pageEntry.completedTaskIds.includes(task.id);
                      return (
                        <div
                          key={task.id}
                          className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-white/80 dark:bg-[#1F1E1A]/80 border border-[#EAE4D6] dark:border-[#2C2924]"
                        >
                          <button
                            type="button"
                            onClick={() => toggleTask(task.id)}
                            className="flex-1 flex items-center gap-3 text-right min-w-0 cursor-pointer"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                done
                                  ? 'bg-[#1E5631] dark:bg-[#52A677] border-[#1E5631] dark:border-[#52A677] text-white dark:text-[#111512]'
                                  : 'border-[#C7BFA9] dark:border-[#423E36]'
                              }`}
                            >
                              {done && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </span>
                            <span
                              className={`text-sm truncate ${
                                done
                                  ? 'line-through text-[#8E867B]'
                                  : 'text-[#1D1B18] dark:text-[#F2EFE8]'
                              }`}
                            >
                              {task.title}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task.id)}
                            aria-label="حذف المهمة"
                            className="p-1 text-[#9A9184] hover:text-[#B24034] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick inline add task */}
                  <form onSubmit={handleAddTask} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="+ إضافة مهمة للدفتر..."
                      className="flex-1 h-9 px-3 rounded-xl bg-white/80 dark:bg-[#141310] border border-[#E2DDD2] dark:border-[#2E2B25] text-xs focus:outline-none focus:border-[#1E5631]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </form>
                </div>

                {book.hashtags.length > 0 && (
                  <div className="mt-6 pt-3 border-t border-[#E5DEC9] dark:border-[#2C2924] text-xs text-[#7A7368] dark:text-[#9D9589]">
                    {book.hashtags.join(' · ')}
                  </div>
                )}
              </div>

              {/* Left Page: Tactile Journaling & Photo Attachment */}
              <div className={`p-5 sm:p-7 flex flex-col justify-between min-h-[380px] ${paper.className}`}>
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-[#E5DEC9] dark:border-[#2C2924]">
                    <h3 className="font-display text-sm font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
                      توثيق اليوم وملاحظاته
                    </h3>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="text-xs font-medium text-[#1E5631] dark:text-[#8AD1A8] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>إرفاق صورة</span>
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />
                  </div>

                  <textarea
                    rows={8}
                    value={pageEntry.note}
                    onChange={(e) =>
                      onUpdatePage(book.id, dayIndex, (entry) => ({
                        ...entry,
                        dateIso: currentDateIso,
                        note: e.target.value,
                      }))
                    }
                    placeholder="اكتب توثيقك اليومي، خواطرك، أو خلاصة إنجازك على هذه الصفحة..."
                    className="w-full flex-1 bg-transparent resize-none text-sm sm:text-base leading-[32px] text-[#1D1B18] dark:text-[#F2EFE8] placeholder:text-[#9A9184] focus:outline-none"
                  />

                  {pageEntry.photoDataUrl && (
                    <div className="relative mt-4 rounded-2xl overflow-hidden border border-[#E5DEC9] dark:border-[#2E2B25] max-h-48">
                      <img
                        src={pageEntry.photoDataUrl}
                        alt="صورة مرفقة بتوثيق اليوم"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePage(book.id, dayIndex, (entry) => ({
                            ...entry,
                            photoDataUrl: undefined,
                          }))
                        }
                        aria-label="إزالة الصورة"
                        className="absolute top-2 left-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[#E5DEC9] dark:border-[#2C2924] flex items-center justify-between text-[11px] text-[#8E867B]">
                  <span>ورق {paper.label}</span>
                  <span>الحفظ تلقائي</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Page Flip Navigation */}
        <footer className="shrink-0 px-4 sm:px-6 py-3 bg-[#FCFBF7] dark:bg-[#1B1A17] border-t border-[#E7E1D3] dark:border-[#2A2722] flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={dayIndex <= 1}
            onClick={() => setDayIndex((d) => Math.max(1, d - 1))}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E5DEC9] dark:border-[#2E2B25] text-xs font-medium flex items-center gap-1.5 disabled:opacity-35 hover:border-[#1E5631] cursor-pointer whitespace-nowrap"
          >
            <ChevronRight className="w-4 h-4" />
            <span>اليوم السابق</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-[#70695E] dark:text-[#9D9589]">
            <span>الانتقال إلى يوم</span>
            <select
              value={dayIndex}
              onChange={(e) => setDayIndex(Number(e.target.value))}
              className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#141310] border border-[#E5DEC9] dark:border-[#2E2B25] font-mono tabular-nums text-xs text-[#1D1B18] dark:text-[#F2EFE8]"
            >
              {Array.from({ length: book.durationDays }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  اليوم {d}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={dayIndex >= book.durationDays}
            onClick={() => setDayIndex((d) => Math.min(book.durationDays, d + 1))}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-35 hover:opacity-92 cursor-pointer whitespace-nowrap"
          >
            <span>اليوم التالي</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </footer>
      </div>
    </div>
  );
};
