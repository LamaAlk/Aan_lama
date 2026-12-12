import React, { useEffect, useState } from 'react';
import { AyahItem, SurahMeta } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { ArrowUpLeft, Bookmark, BookmarkCheck, Trash2, X } from 'lucide-react';

export type BookmarkKind = 'ayah' | 'surah' | 'page';

export interface MushafBookmark {
  id: string;
  kind: BookmarkKind;
  pageNumber: number;
  surahNumber: number;
  surahName: string;
  ayahNumber?: number;
  ayahText?: string;
  createdAt: number;
}

interface BookmarkPopoverProps {
  isOpen: boolean;
  pageNumber: number;
  surah: SurahMeta;
  pageAyahs: AyahItem[];
  bookmarks: MushafBookmark[];
  onAddBookmark: (bookmark: Omit<MushafBookmark, 'id' | 'createdAt'>) => void;
  onDeleteBookmark: (id: string) => void;
  onJumpToBookmark: (bookmark: MushafBookmark) => void;
  onClose: () => void;
}

export const BookmarkPopover: React.FC<BookmarkPopoverProps> = ({
  isOpen,
  pageNumber,
  surah,
  pageAyahs,
  bookmarks,
  onAddBookmark,
  onDeleteBookmark,
  onJumpToBookmark,
  onClose,
}) => {
  const [kind, setKind] = useState<BookmarkKind>('ayah');
  const [selectedAyahKey, setSelectedAyahKey] = useState<string>('');

  useEffect(() => {
    if (pageAyahs.length > 0) {
      const first = pageAyahs[0];
      setSelectedAyahKey(`${first.surahNumber}:${first.numberInSurah}`);
    } else {
      setSelectedAyahKey('');
    }
  }, [pageNumber, pageAyahs]);

  if (!isOpen) return null;

  const selectedAyah =
    pageAyahs.find((a) => `${a.surahNumber}:${a.numberInSurah}` === selectedAyahKey) ??
    pageAyahs[0];

  const handleSave = () => {
    if (kind === 'page') {
      onAddBookmark({
        kind: 'page',
        pageNumber,
        surahNumber: surah.number,
        surahName: surah.name,
      });
    } else if (kind === 'surah') {
      onAddBookmark({
        kind: 'surah',
        pageNumber: surah.startPage,
        surahNumber: surah.number,
        surahName: surah.name,
      });
    } else if (kind === 'ayah' && selectedAyah) {
      onAddBookmark({
        kind: 'ayah',
        pageNumber,
        surahNumber: selectedAyah.surahNumber,
        surahName: selectedAyah.surahName,
        ayahNumber: selectedAyah.numberInSurah,
        ayahText: selectedAyah.text,
      });
    }
  };

  const kindLabel = (k: BookmarkKind) =>
    k === 'ayah' ? 'آية' : k === 'surah' ? 'رأس سورة' : 'صفحة';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-3 bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="علامات التحديد والوقف"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] bg-[#FCF9F2] mono:bg-white dark:bg-[#1B1916] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2E2922]">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#14532D] mono:text-black dark:text-[#4ADE80]" />
            <h2 className="text-sm font-semibold">علامة الوقف والتحديد</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة العلامات"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#7A6F5D] mono:text-neutral-500 hover:bg-[#EFE8DA] mono:hover:bg-neutral-100 dark:hover:bg-[#27231D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Kind Selector: Ayah / Surah Header / Page */}
        <div className="p-4 space-y-3.5 border-b border-[#E6DEC9] mono:border-neutral-200 dark:border-[#2E2922]">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EFE8DA] mono:bg-neutral-100 dark:bg-[#24201B]">
            {(
              [
                { id: 'ayah', label: 'بالآية' },
                { id: 'surah', label: 'رأس السورة' },
                { id: 'page', label: 'بالصفحة' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKind(tab.id)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  kind === tab.id
                    ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                    : 'text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Contextual Details for Selected Bookmark Kind */}
          {kind === 'ayah' && (
            <div className="space-y-1.5">
              <label
                htmlFor="bookmark-ayah-select"
                className="block text-[11px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]"
              >
                اختر الآية المراد وضع علامة عليها:
              </label>
              <select
                id="bookmark-ayah-select"
                value={selectedAyahKey}
                onChange={(e) => setSelectedAyahKey(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#363028] bg-white dark:bg-[#141210] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30"
              >
                {pageAyahs.map((a) => (
                  <option
                    key={`${a.surahNumber}:${a.numberInSurah}`}
                    value={`${a.surahNumber}:${a.numberInSurah}`}
                  >
                    {a.surahName} — آية {toArabicDigits(a.numberInSurah)} (
                    {a.text.slice(0, 32)}...)
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === 'surah' && (
            <p className="text-xs text-[#5E5547] mono:text-neutral-600 dark:text-[#B5AC9C] leading-relaxed">
              تثبيت علامة على رأس{' '}
              <span className="font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">
                {surah.name}
              </span>{' '}
              (تبدأ من صفحة {toArabicDigits(surah.startPage)}).
            </p>
          )}

          {kind === 'page' && (
            <p className="text-xs text-[#5E5547] mono:text-neutral-600 dark:text-[#B5AC9C] leading-relaxed">
              تثبيت علامة على{' '}
              <span className="font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">
                صفحة {toArabicDigits(pageNumber)}
              </span>{' '}
              ({surah.name}).
            </p>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="w-full h-10 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black mono:hover:bg-neutral-800 dark:bg-[#2E7D4F] dark:hover:bg-[#36925C] text-[#FCF9F2] mono:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>حفظ العلامة ({kindLabel(kind)})</span>
          </button>
        </div>

        {/* Saved Bookmarks List */}
        <div className="max-h-60 overflow-y-auto divide-y divide-[#EDE6D8] mono:divide-neutral-200 dark:divide-[#28241E]">
          {bookmarks.length === 0 ? (
            <p className="py-6 px-4 text-center text-xs text-[#8A7F6E] mono:text-neutral-400 dark:text-[#8E8475]">
              لا توجد علامات محفوظة بعد
            </p>
          ) : (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#F4EEE2]/70 mono:hover:bg-neutral-50 dark:hover:bg-[#23201B]"
              >
                <button
                  type="button"
                  onClick={() => {
                    onJumpToBookmark(bm);
                    onClose();
                  }}
                  className="flex-1 text-right flex items-center justify-between gap-2 min-w-0 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] truncate">
                      {bm.kind === 'ayah'
                        ? `${bm.surahName} · آية ${toArabicDigits(bm.ayahNumber ?? 1)}`
                        : bm.kind === 'surah'
                        ? `رأس ${bm.surahName}`
                        : `صفحة ${toArabicDigits(bm.pageNumber)}`}
                    </p>
                    <p className="text-[10.5px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                      {kindLabel(bm.kind)} · {bm.surahName} · ص {toArabicDigits(bm.pageNumber)}
                    </p>
                  </div>
                  <ArrowUpLeft className="w-3.5 h-3.5 text-[#14532D] mono:text-black dark:text-[#4ADE80] shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteBookmark(bm.id)}
                  aria-label="حذف العلامة"
                  className="w-7 h-7 flex items-center justify-center rounded text-[#9A3412] mono:text-neutral-500 hover:bg-[#EFE8DA] mono:hover:bg-neutral-200 dark:text-[#F87171] dark:hover:bg-[#2C2620] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
