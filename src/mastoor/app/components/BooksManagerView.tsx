import React, { useState } from 'react';
import { BookOpen, Eye, EyeOff, Plus, Trash2, X } from 'lucide-react';
import {
  COVER_MATERIALS,
  getTodayIso,
  PAPER_PATTERNS,
  PLAN_ACCENT_COLORS,
} from '../data/sahifaData';
import type {
  CoverMaterial,
  PaperPattern,
  PlanAccentColor,
  SahifaBook,
  BookPageEntry,
} from '../types/sahifa';

interface BooksManagerViewProps {
  books: SahifaBook[];
  onOpenBook: (bookId: string, dayIndex?: number) => void;
  onToggleCalendar: (bookId: string, active: boolean) => void;
  onDeleteBook: (bookId: string) => void;
  onOpenCreateModal: () => void;
}

export const BooksManagerView: React.FC<BooksManagerViewProps> = ({
  books,
  onOpenBook,
  onToggleCalendar,
  onDeleteBook,
  onOpenCreateModal,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
            رف الدفاتر والمشاريع
          </h2>
          <p className="text-xs sm:text-sm text-[#70695E] dark:text-[#9D9589] mt-0.5">
            لكل مشروع غلافه وورقه وجدوله اليومي وتوثيقه الخاص على الصحيفة.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreateModal}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-display font-semibold flex items-center gap-1.5 hover:opacity-92 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إنشاء دفتر / مشروع جديد</span>
        </button>
      </div>

      {books.length === 0 ? (
        <div className="rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] py-16 px-6 text-center space-y-4">
          <p className="text-sm text-[#70695E] dark:text-[#9D9589]">
            لا توجد دفاتر على الرف بعد. ابدأ بإنشاء أول دفتر لخطتك أو مشروعك.
          </p>
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء أول دفتر</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {books.map((book) => {
            const cover = COVER_MATERIALS[book.coverMaterial] || COVER_MATERIALS.fawn;
            const paper = PAPER_PATTERNS[book.paperPattern] || PAPER_PATTERNS.ruled;
            const accent = PLAN_ACCENT_COLORS[book.accentColor] || PLAN_ACCENT_COLORS.emerald;
            const documentedDays = (Object.values(book.pages) as BookPageEntry[]).filter(
              (p) => p.note.trim().length > 0 || p.completedTaskIds.length > 0
            ).length;
            const pct = Math.min(100, Math.round((documentedDays / Math.max(1, book.durationDays)) * 100));

            return (
              <article
                key={book.id}
                className="rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] overflow-hidden flex flex-col justify-between transition-colors hover:border-[#C5A572]"
              >
                {/* Tactile Book Cover Header */}
                <button
                  type="button"
                  onClick={() => onOpenBook(book.id, 1)}
                  className={`w-full text-right flex overflow-hidden cursor-pointer ${cover.bg} ${cover.text}`}
                >
                  <div className={`w-4 shrink-0 ${cover.spine} border-l border-black/15`} />
                  <div className="flex-1 p-5 space-y-1.5">
                    <div className="text-[11px] opacity-80">
                      غلاف {cover.label} · ورق {paper.label}
                    </div>
                    <h3 className="font-serif-ar text-xl font-bold leading-snug">{book.name}</h3>
                    {book.subtitle && <p className="text-xs opacity-85 line-clamp-1">{book.subtitle}</p>}
                  </div>
                </button>

                {/* Book Metadata & Actions */}
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between text-xs text-[#70695E] dark:text-[#9D9589] tabular-nums">
                    <span>البداية: {book.startDate}</span>
                    <span>
                      {book.durationDays} يوماً · {book.dailyHours} س/يوم
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-[#70695E] dark:text-[#9D9589]">الأيام الموثّقة</span>
                      <span className={`font-mono tabular-nums font-semibold ${accent.text}`}>
                        {documentedDays} / {book.durationDays} ({pct}٪)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EAE4D6] dark:bg-[#282520] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${accent.dot}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {book.hashtags.length > 0 && (
                    <div className="text-xs text-[#8E867B] truncate">{book.hashtags.join(' · ')}</div>
                  )}

                  <div className="pt-3 border-t border-[#ECE7DC] dark:border-[#26241F] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenBook(book.id, 1)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-xs font-semibold flex items-center gap-1.5 hover:opacity-92 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>فتح الدفتر</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleCalendar(book.id, !book.activeOnCalendar)}
                        title={book.activeOnCalendar ? 'إخفاء من التقويم' : 'إظهار في التقويم'}
                        className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1 cursor-pointer ${
                          book.activeOnCalendar
                            ? 'border-[#1E5631]/30 text-[#1E5631] dark:text-[#8AD1A8]'
                            : 'border-[#E5DEC9] dark:border-[#2E2B25] text-[#8E867B]'
                        }`}
                      >
                        {book.activeOnCalendar ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{book.activeOnCalendar ? 'بالتقويم' : 'مخفي'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBook(book.id)}
                        aria-label="حذف الدفتر"
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#9A9184] hover:text-[#B24034] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface CreateBookModalProps {
  isOpen: boolean;
  defaultStartDate?: string;
  onClose: () => void;
  onCreate: (bookInput: Omit<SahifaBook, 'id' | 'pages'>) => void;
}

export const CreateBookModal: React.FC<CreateBookModalProps> = ({
  isOpen,
  defaultStartDate,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate || getTodayIso());
  const [durationDays, setDurationDays] = useState('14');
  const [dailyHours, setDailyHours] = useState('2');
  const [recurrence, setRecurrence] = useState<'daily' | 'weekly'>('daily');
  const [coverMaterial, setCoverMaterial] = useState<CoverMaterial>('fawn');
  const [paperPattern, setPaperPattern] = useState<PaperPattern>('ruled');
  const [accentColor, setAccentColor] = useState<PlanAccentColor>('emerald');
  const [hashtagsRaw, setHashtagsRaw] = useState('#توثيق #مشروع');
  const [tasks, setTasks] = useState<string[]>(['توثيق وإنجاز يومي']);

  React.useEffect(() => {
    if (isOpen) {
      setStartDate(defaultStartDate || getTodayIso());
    }
  }, [defaultStartDate, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedTags = Array.from(
      new Set(
        hashtagsRaw
          .split(/[\s,،]+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => (t.startsWith('#') ? t : `#${t}`))
      )
    );
    const cleanedTasks = tasks
      .map((t) => t.trim())
      .filter(Boolean)
      .map((title, idx) => ({
        id: `tk_${Date.now()}_${idx}`,
        title,
        taskType: 'task' as const,
      }));

    onCreate({
      name: name.trim(),
      subtitle: subtitle.trim(),
      startDate,
      durationDays: Math.max(1, Math.min(365, Number(durationDays) || 14)),
      dailyHours: Math.max(0.5, Math.min(16, Number(dailyHours) || 2)),
      recurrence,
      coverMaterial,
      paperPattern,
      accentColor,
      hashtags: parsedTags,
      activeOnCalendar: true,
      tasks: cleanedTasks.length > 0 ? cleanedTasks : [{ id: `tk_${Date.now()}`, title: 'توثيق وإنجاز يومي', taskType: 'task' }],
    });

    setName('');
    setSubtitle('');
    setTasks(['توثيق وإنجاز يومي']);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="إنشاء كتاب أو مشروع جديد"
        className="relative z-10 w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FCFBF7] dark:bg-[#191815] border border-[#E5DEC9] dark:border-[#2C2924] shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#ECE7DC] dark:border-[#26241F] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#1D1B18] dark:text-[#F2EFE8]">
              إنشاء كتاب / مشروع جديد
            </h2>
            <p className="text-xs text-[#70695E] dark:text-[#9D9589] mt-0.5">
              خصص غلافك، ورقك، مدة الخطة، والمهام اليومية.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#70695E] hover:bg-[#EFECE4] dark:hover:bg-[#26241F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2] mb-1">
                اسم المشروع / الكتاب
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: مشروع تصميم الهوية"
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-sm focus:outline-none focus:border-[#1E5631]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2] mb-1">
                وصف مختصر (اختياري)
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="من الفكرة إلى الأثر"
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-sm focus:outline-none focus:border-[#1E5631]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#70695E] mb-1">البداية</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[#70695E] mb-1">المدة (أيام)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[#70695E] mb-1">ساعات يومياً</label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={16}
                value={dailyHours}
                onChange={(e) => setDailyHours(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[#70695E] mb-1">التكرار</label>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as 'daily' | 'weekly')}
                className="w-full h-10 px-2.5 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-xs"
              >
                <option value="daily">يومي</option>
                <option value="weekly">أسبوعي</option>
              </select>
            </div>
          </div>

          {/* Cover Material Picker */}
          <div>
            <label className="block text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2] mb-2">
              خامة الغلاف
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {(Object.keys(COVER_MATERIALS) as CoverMaterial[]).map((mat) => {
                const c = COVER_MATERIALS[mat];
                return (
                  <button
                    key={mat}
                    type="button"
                    onClick={() => setCoverMaterial(mat)}
                    className={`py-2.5 px-2 rounded-xl text-xs font-medium border transition-transform cursor-pointer ${c.bg} ${c.text} ${
                      coverMaterial === mat ? 'ring-2 ring-[#1E5631] dark:ring-[#66B383] ring-offset-2' : c.border
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paper Pattern Picker */}
          <div>
            <label className="block text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2] mb-2">
              نمط الورق
            </label>
            <div className="grid grid-cols-5 gap-2">
              {(Object.keys(PAPER_PATTERNS) as PaperPattern[]).map((pat) => (
                <button
                  key={pat}
                  type="button"
                  onClick={() => setPaperPattern(pat)}
                  className={`py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    paperPattern === pat
                      ? 'bg-[#1E5631] text-white border-[#1E5631] dark:bg-[#52A677] dark:text-[#111512]'
                      : 'bg-white dark:bg-[#131210] border-[#E2DDD2] dark:border-[#2E2B25]'
                  }`}
                >
                  {PAPER_PATTERNS[pat].label}
                </button>
              ))}
            </div>
          </div>

          {/* Accent Color & Hashtags */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2] mb-2">
                لون علامة الخطة في التقويم
              </label>
              <div className="flex items-center gap-2.5">
                {(Object.keys(PLAN_ACCENT_COLORS) as PlanAccentColor[]).map((col) => (
                  <button
                    key={col}
                    type="button"
                    title={PLAN_ACCENT_COLORS[col].label}
                    onClick={() => setAccentColor(col)}
                    className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                      PLAN_ACCENT_COLORS[col].dot
                    } ${accentColor === col ? 'ring-2 ring-offset-2 ring-[#1D1B18] dark:ring-white scale-110' : ''}`}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2] mb-1">
                هاشتاقات مبدئية
              </label>
              <input
                type="text"
                value={hashtagsRaw}
                onChange={(e) => setHashtagsRaw(e.target.value)}
                placeholder="#توثيق #مشروع"
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-xs focus:outline-none focus:border-[#1E5631]"
              />
            </div>
          </div>

          {/* Tasks */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#5C564C] dark:text-[#B5AEA2]">
                أهداف ومهام الكتاب اليومية
              </label>
              <button
                type="button"
                onClick={() => setTasks((prev) => [...prev, ''])}
                className="text-xs font-medium text-[#1E5631] dark:text-[#8AD1A8] hover:underline cursor-pointer"
              >
                + إضافة مهمة
              </button>
            </div>
            <div className="space-y-2">
              {tasks.map((t, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    value={t}
                    onChange={(e) =>
                      setTasks((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                    }
                    placeholder={`مهمة ${idx + 1}`}
                    className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-[#131210] border border-[#E2DDD2] dark:border-[#2E2B25] text-xs focus:outline-none focus:border-[#1E5631]"
                  />
                  {tasks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTasks((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-[#9A9184] hover:text-[#B24034] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#1E5631] dark:bg-[#52A677] text-white dark:text-[#111512] text-sm font-display font-semibold hover:opacity-92 transition-opacity cursor-pointer"
          >
            فتح الدفتر وتفعيله في الصحيفة
          </button>
        </form>
      </div>
    </div>
  );
};
