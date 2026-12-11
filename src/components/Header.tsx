import React from 'react';
import {
  Award,
  Bookmark,
  Database,
  Eye,
  FileCode2,
  FolderGit2,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AppState } from '../types';

export type ViewPerspective = 'lama' | 'new_user';

interface HeaderProps {
  state: AppState;
  isImmersive: boolean;
  hasLamaData?: boolean;
  perspective: ViewPerspective;
  onChangePerspective: (next: ViewPerspective) => void;
  onOpenOwnerSync: () => void;
  onPrepareForGitHub: () => void;
  onExportAsHtml: () => void;
  onOpenSyncModal: () => void;
  onOpenProfileModal: () => void;
  onJumpToBookmark: () => void;
  onNavigateInputs: () => void;
  onToggleTheme: () => void;
  onOpenManualEntry?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  state,
  isImmersive,
  hasLamaData = false,
  perspective,
  onChangePerspective,
  onOpenOwnerSync,
  onPrepareForGitHub,
  onExportAsHtml,
  onOpenSyncModal,
  onOpenProfileModal,
  onJumpToBookmark,
  onNavigateInputs,
  onToggleTheme,
  onOpenManualEntry,
}) => {
  if (isImmersive) return null;

  const hasBookmark = !!state.savedBookmark;
  const isDarkMode = state.theme === 'dark';
  const showPerspectiveSwitcher = hasLamaData;

  return (
    <header className="sm:hidden shrink-0 bg-[#FAF7F0]/92 dark:bg-[#241E19]/92 border-b border-[#C7B9A8]/60 dark:border-[#3E332A] backdrop-blur-xl px-3 py-2 z-30 transition-colors">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateInputs}
              data-tip="آن — الرئيسية"
              aria-label="آن — الرئيسية"
              className="w-7 h-7 rounded-lg bg-[#7C5832] text-[#FAF7F0] dark:bg-[#D4AF5A] dark:text-[#191512] flex items-center justify-center text-xs font-bold font-alexandria cursor-pointer hover:opacity-85 transition-opacity shrink-0"
            >
              ر
            </button>
            <span className="text-xs font-bold tracking-tight text-[#2C241D] dark:text-[#F4EFE6] font-alexandria whitespace-nowrap shrink-0">
              آن
            </span>
          </div>

          {showPerspectiveSwitcher && (
            <div
              className="inline-flex items-center p-0.5 rounded-full bg-[#EFE8D8] dark:bg-[#302821] gap-0.5"
              role="group"
              aria-label="تبديل المنظور بين ملف لمى والمستخدم الجديد"
            >
              <button
                type="button"
                onClick={() => onChangePerspective('lama')}
                data-tip="ملف لمى"
                aria-label="ملف لمى"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  perspective === 'lama'
                    ? 'bg-[#7C5832] text-[#FAF7F0] shadow-xs'
                    : 'text-[#6E5F50] dark:text-[#B8AA99] hover:text-[#2C241D]'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangePerspective('new_user')}
                data-tip="منظور المستخدم الجديد"
                aria-label="منظور المستخدم الجديد"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  perspective === 'new_user'
                    ? 'bg-[#DCE2E6] dark:bg-[#2F3940] text-[#2F3D4C] dark:text-[#E2E8ED] shadow-xs'
                    : 'text-[#6E5F50] dark:text-[#B8AA99] hover:text-[#2C241D]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          <button
            type="button"
            onClick={onOpenOwnerSync}
            data-tip="إدارة البيانات والنسخ المحلي"
            aria-label="إدارة البيانات والنسخ المحلي"
            className="w-7 h-7 rounded-full bg-[#DFE7D6] dark:bg-[#293429] text-[#2F4536] dark:text-[#D7E6D1] hover:opacity-85 flex items-center justify-center cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onPrepareForGitHub}
            data-tip="Prepare for GitHub"
            aria-label="Prepare for GitHub"
            className="w-7 h-7 rounded-full bg-[#DCE2E6] dark:bg-[#272F35] text-[#2F3D4C] dark:text-[#D5E1EA] hover:opacity-85 flex items-center justify-center cursor-pointer"
          >
            <FolderGit2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onExportAsHtml}
            data-tip="Export as HTML"
            aria-label="Export as HTML"
            className="w-7 h-7 rounded-full bg-[#EADEC9] dark:bg-[#302821] text-[#5B4530] dark:text-[#EADEC9] hover:opacity-85 flex items-center justify-center cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
          </button>

          {onOpenManualEntry && (
            <button
              onClick={onOpenManualEntry}
              data-tip="قراءة يدوية"
              aria-label="قراءة يدوية"
              className="md:hidden w-7 h-7 rounded-full bg-[#DFE7D6] dark:bg-[#293429] text-[#2F4536] dark:text-[#D7E6D1] flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}

          {hasBookmark && (
            <button
              onClick={onJumpToBookmark}
              data-tip={`علامة المصحف (ص ${state.savedBookmark})`}
              aria-label={`علامة المصحف (ص ${state.savedBookmark})`}
              className="w-7 h-7 rounded-full bg-[#EADEC9] dark:bg-[#302821] text-[#7C5832] dark:text-[#D4AF5A] hover:opacity-85 flex items-center justify-center transition-opacity cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 fill-current" />
            </button>
          )}

          <button
            onClick={onOpenProfileModal}
            data-tip={state.userName || 'البروفايل'}
            aria-label={state.userName || 'البروفايل'}
            className="w-7 h-7 rounded-full bg-[#EFE8D8] dark:bg-[#302821] text-[#2C241D] dark:text-[#EADEC9] hover:opacity-85 flex items-center justify-center transition-opacity cursor-pointer"
          >
            <UserIcon className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleTheme}
            data-tip={isDarkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
            aria-label={isDarkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
            className="w-7 h-7 rounded-full bg-[#EFE8D8] dark:bg-[#302821] text-[#2C241D] dark:text-[#D4AF5A] hover:opacity-85 flex items-center justify-center transition-opacity cursor-pointer"
          >
            {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={onOpenSyncModal}
            data-tip="الإعدادات"
            aria-label="الإعدادات"
            className="md:hidden w-7 h-7 rounded-full bg-[#EFE8D8] dark:bg-[#302821] text-[#2C241D] dark:text-[#EADEC9] hover:opacity-85 flex items-center justify-center transition-opacity cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
