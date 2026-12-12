import React from 'react';
import { FavoritePassage } from '../types/quran';
import { toArabicDigits } from '../data/surahs';
import { ArrowUpLeft, Copy, Heart, Trash2, X } from 'lucide-react';

interface FavoritesDrawerProps {
  isOpen: boolean;
  favorites: FavoritePassage[];
  onCopyFavorite: (fav: FavoritePassage) => void;
  onJumpToFavorite: (page: number) => void;
  onDeleteFavorite: (id: string) => void;
  onClose: () => void;
}

export const FavoritesDrawer: React.FC<FavoritesDrawerProps> = ({
  isOpen,
  favorites,
  onCopyFavorite,
  onJumpToFavorite,
  onDeleteFavorite,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[#FCF9F2] mono:bg-white dark:bg-[#181613] border-r border-[#DFD6C5] mono:border-neutral-200 dark:border-[#2F2A23] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5DDD0] mono:border-neutral-200 dark:border-[#2B2620]">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-[#14532D] mono:text-black dark:text-[#4ADE80]" />
            <h2 className="font-surah text-lg font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">
              المفضلة ({toArabicDigits(favorites.length)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المفضلة"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#7A6F5D] mono:text-neutral-500 hover:bg-[#EFE8DA] mono:hover:bg-neutral-100 dark:hover:bg-[#26221D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {favorites.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2">
              <p className="text-sm font-medium text-[#3D372E] mono:text-neutral-800 dark:text-[#DFD7C8]">
                لا توجد آيات محفوظة في المفضلة بعد
              </p>
              <p className="text-xs text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] leading-relaxed">
                انقر مرتين على أي آية في المصحف لتحديد المدى المطلوب ثم اختر «نقل إلى المفضلة».
              </p>
            </div>
          ) : (
            favorites.map((fav) => (
              <div
                key={fav.id}
                className="p-4 rounded-lg border border-[#E4DCCB] mono:border-neutral-200 dark:border-[#2E2922] bg-[#F7F3EA] mono:bg-neutral-50 dark:bg-[#1F1C18] space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                  <span className="font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80]">
                    {fav.surahName} · آية {toArabicDigits(fav.fromAyah)}
                    {fav.toAyah > fav.fromAyah ? ` – ${toArabicDigits(fav.toAyah)}` : ''}
                  </span>
                  <span>صفحة {toArabicDigits(fav.pageNumber)}</span>
                </div>

                <p className="font-quran text-lg leading-loose text-[#1C1917] mono:text-black dark:text-[#EFE9DC]">
                  {fav.text}
                </p>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8E0D1] mono:border-neutral-200 dark:border-[#2D2821]">
                  <button
                    type="button"
                    onClick={() => onCopyFavorite(fav)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#4E463B] mono:text-neutral-600 dark:text-[#C9C0B0] hover:text-[#1C1917] mono:hover:text-black dark:hover:text-[#F2ECE0] transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToFavorite(fav.pageNumber);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline cursor-pointer"
                  >
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                    <span>فتح الصفحة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFavorite(fav.id)}
                    aria-label="حذف من المفضلة"
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#9A3412] mono:text-neutral-500 dark:text-[#F87171] hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
