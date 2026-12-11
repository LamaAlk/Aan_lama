import { SceneStudio } from './SceneStudio';
import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Maximize2,
  Volume2,
  VolumeX,
  Minimize2,
  BookOpen,
  Bookmark,
  CalendarDays,
  Database,
  Eye,
  Moon,
  Plus,
  Shield,
  SlidersHorizontal,
  Sun,
  Target,
  Palette,
  Type,
} from 'lucide-react';
import { ActiveTab, AppState, InputsSubTab, OutputsSubTab } from '../types';
import type { ViewPerspective } from './Header';
import type { StatsViewSection } from './StatsView';
import { useCloudSession } from '../cloud/CloudSession';
import { setUiEdit } from '../ui/uiRules';
import { UiEditBar } from './UiEditBar';
import { FlagGlyph } from './social/ui';
import { canFullscreen, isFullscreen, isInstalledApp, toggleFullscreen } from '../utils/fullscreen';
import { isAutoFullscreenOn, isClickSoundOn, playTick, setAutoFullscreenOn, setClickSoundOn } from '../utils/uiFeedback';
import { DEDICATION } from './social/WelcomeGate';
import { DeskCornerButtons } from './DeskCornerButtons';
import { Box, Flag, MonitorSmartphone, Users } from 'lucide-react';
import { SharedDocsHub, OPEN_SHARED_DOCS_EVENT } from './SharedDocsHub';
import { InstallGuide } from './InstallGuide';
import { installGuideSeen, installPlatform } from '../utils/installApp';

const BookmarkLibraryIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7.5 3.5h9a2 2 0 0 1 2 2v15.1c0 .7-.78 1.12-1.36.73L12 17.85l-5.14 3.48c-.58.39-1.36-.03-1.36-.73V5.5a2 2 0 0 1 2-2Z" />
  </svg>
);

const OpenMushafIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="3.5" y="4.5" width="11.2" height="15" rx="2.1" />
    <rect x="16.2" y="4.5" width="4.3" height="15" rx="1.6" />
  </svg>
);

const MisbahaBeadsNavIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <circle cx="12" cy="4.3" r="1.75" />
    <circle cx="15.8" cy="5.7" r="1.65" />
    <circle cx="17.8" cy="9.2" r="1.65" />
    <circle cx="16.6" cy="13.1" r="1.65" />
    <circle cx="8.2" cy="5.7" r="1.65" />
    <circle cx="6.2" cy="9.2" r="1.65" />
    <circle cx="7.4" cy="13.1" r="1.65" />
    <circle cx="12" cy="15.1" r="2.05" />
    <path d="M12 16.9 9.5 21.2h5L12 16.9Z" />
  </svg>
);

const BTN =
  'w-6 h-6 rounded-md bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572] flex items-center justify-center transition-colors cursor-pointer shrink-0';

const MenuItem: React.FC<{ icon: React.ReactNode; label: string; onClick: () => void }> = ({ icon, label, onClick }) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-alexandria text-right hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
  >
    <span className="text-[#964112] dark:text-[#C5A572] shrink-0">{icon}</span>
    <span>{label}</span>
  </button>
);

/** Tooltips for the scrolling part of the rail, drawn fixed so the scroll area can't clip them. */
const RailTooltips: React.FC<{ container: HTMLElement | null }> = ({ container }) => {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!container) return;
    const show = (e: Event) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (!el || !container.contains(el)) return;
      const r = el.getBoundingClientRect();
      setTip({ text: el.getAttribute('data-tip') || '', x: r.right + 8, y: r.top + r.height / 2 });
    };
    const hide = () => setTip(null);
    container.addEventListener('mouseover', show);
    container.addEventListener('focusin', show);
    container.addEventListener('mouseleave', hide);
    container.addEventListener('focusout', hide);
    container.addEventListener('scroll', hide);
    return () => {
      container.removeEventListener('mouseover', show);
      container.removeEventListener('focusin', show);
      container.removeEventListener('mouseleave', hide);
      container.removeEventListener('focusout', hide);
      container.removeEventListener('scroll', hide);
    };
  }, [container]);
  if (!tip || !tip.text) return null;
  return (
    <div
      role="tooltip"
      style={{ left: tip.x, top: tip.y }}
      className="fixed z-[70] -translate-y-1/2 pointer-events-none whitespace-nowrap px-2 py-1 rounded-md text-[11px] font-alexandria bg-[#1A1917] text-[#FAF9F6] dark:bg-[#FAF9F6] dark:text-[#1A1917] shadow-lg"
    >
      {tip.text}
    </div>
  );
};

const Divider = () => <span className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] my-0.5 shrink-0" />;

interface AppLeftRailProps {
  state: AppState;
  activeTab: ActiveTab;
  inputsSubTab: InputsSubTab;
  outputsSubTab: OutputsSubTab;
  statsSection: StatsViewSection;
  onChangeStatsSection: (sec: StatsViewSection) => void;
  onJumpToPage: (pageNum: number) => void;
  hasLamaData?: boolean;
  perspective: ViewPerspective;
  onChangePerspective: (next: ViewPerspective) => void;
  onOpenOwnerSync: () => void;
  onJumpToBookmark: () => void;
  onToggleTheme: () => void;
  onSelectInputs: (sub: InputsSubTab) => void;
  onOpenManualEntry: () => void;
  onOpenProfileModal: () => void;
  onOpenSettings: () => void;
  /** Called with the DOM node where the active page renders its own tools. */
  onSlotRef: (el: HTMLDivElement | null) => void;
  onOpenNotifications: () => void;
  onOpenHalls: () => void;
  isImmersive: boolean;
}

/**
 * The single rail of the app, on the left edge of every page.
 * Order, top to bottom:
 *   1. Account (owner info)
 *   2. App settings (theme, general settings, data/export, perspective)
 *   3. Global navigation (quick add, page sub-sections, bookmark)
 *   4. The active page's own tools (rendered into the slot by <PageRail>)
 */
export const AppLeftRail: React.FC<AppLeftRailProps> = ({
  state,
  activeTab,
  inputsSubTab,
  outputsSubTab,
  statsSection,
  onChangeStatsSection,
  onJumpToPage,
  hasLamaData = false,
  perspective,
  onChangePerspective,
  onOpenOwnerSync,
  onJumpToBookmark,
  onToggleTheme,
  onSelectInputs,
  onOpenManualEntry,
  onOpenProfileModal,
  onOpenSettings,
  onSlotRef,
  onOpenNotifications,
  onOpenHalls,
  isImmersive,
}) => {
  const session = useCloudSession();
  const [docsOpen, setDocsOpen] = useState(false);
  useEffect(() => {
    const open = () => setDocsOpen(true);
    window.addEventListener(OPEN_SHARED_DOCS_EVENT, open);
    return () => window.removeEventListener(OPEN_SHARED_DOCS_EVENT, open);
  }, []);
  const [studioOpen, setStudioOpen] = useState(false); // the studio is the admin's (the dev copy is gone)
  const studioLightingRequest = 0;
  const [showSettingsMenu, setShowSettingsMenu] = useState<boolean>(false);
  const [slotEl, setSlotEl] = useState<HTMLDivElement | null>(null);
  const [fullscreenOn, setFullscreenOn] = useState<boolean>(() => isFullscreen());
  const [clickSound, setClickSound] = useState<boolean>(() => isClickSoundOn());
  const [autoFs, setAutoFs] = useState<boolean>(() => isAutoFullscreenOn());
  const [showInstallHint, setShowInstallHint] = useState<boolean>(false);
  // on a tablet or phone that hasn't installed RAQIM yet, the guide comes once by itself
  useEffect(() => {
    if (isInstalledApp() || installGuideSeen()) return;
    if (!['ipad', 'iphone', 'android'].includes(installPlatform())) return;
    const t = window.setTimeout(() => setShowInstallHint(true), 2500);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreenOn(isFullscreen());
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);
  const slotRef = useCallback(
    (el: HTMLDivElement | null) => {
      setSlotEl(el);
      onSlotRef(el);
    },
    [onSlotRef]
  );

  if (isImmersive) return null;

  const isDarkMode = state.theme === 'dark';
  const hasBookmark = !!state.savedBookmark;
  const isLibraryActive = activeTab === 'inputs';
  const isMarqumActive = activeTab === 'outputs' && outputsSubTab === 'stats';
  const activePageName = isLibraryActive ? 'محفوظ' : isMarqumActive ? 'مرقوم' : 'مسطور';

  const userName = (session.profile?.name || state.userName || '').trim();
  const userCode = (session.profile?.code || state.userCode || '').trim();
  const signedIn = Boolean(session.profile);
  const initial = userName ? Array.from(userName)[0] : '؟';
  const accountTip = signedIn
    ? `${userName} · ${userCode}`
    : session.guest
    ? 'بدون حساب — اضغط لحجز كود'
    : session.configured
    ? 'الحساب — احجز كودك أو ادخل به'
    : 'الحساب';

  const librarySubItems: Array<{ id: InputsSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'duas', label: 'المحفوظات', icon: <BookmarkLibraryIcon className="w-3 h-3" /> },
    { id: 'quran', label: 'القرآن', icon: <OpenMushafIcon className="w-3 h-3" /> },
    { id: 'misbaha', label: 'المسبحة', icon: <MisbahaBeadsNavIcon className="w-3 h-3" /> },
  ];

  const marqumSectionItems: Array<{ id: StatsViewSection; label: string; icon: React.ReactNode }> = [
    { id: 'charts', label: 'الرسوم البيانية', icon: <BarChart3 className="w-3 h-3" /> },
    { id: 'plans', label: 'تحليل الخطط', icon: <Target className="w-3 h-3" /> },
    { id: 'period', label: 'تقرير الفترة', icon: <CalendarDays className="w-3 h-3" /> },
  ];

  const subBtn = (active: boolean) =>
    `w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
      active
        ? 'bg-[#964112] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
        : 'text-[#5E584F] dark:text-[#A59D90] hover:bg-[#FFFFFF] dark:hover:bg-[#191816] hover:text-[#1A1917] dark:hover:text-[#F3EFE7]'
    }`;

  return (
    <aside
      aria-label="الشريط الجانبي"
      className="relative flex flex-col items-center w-[40px] min-w-[40px] max-w-[40px] shrink-0 py-2 px-0.5 frost-dark m-2 mr-0 rounded-[22px] z-40 select-none overflow-visible"
    >
      {docsOpen && <SharedDocsHub onClose={() => setDocsOpen(false)} />}
      {session.isAdmin && <UiEditBar />}
      <SceneStudio open={studioOpen} lightingRequest={studioLightingRequest} onClose={() => setStudioOpen(false)} />
      <InstallGuide open={showInstallHint} onClose={() => setShowInstallHint(false)} />
      
      <div className="relative z-10 flex flex-col items-center gap-0.5 w-full shrink-0">
        {/* 1. Account */}
        <button
          type="button"
          onClick={onOpenProfileModal}
          data-tip={accountTip}
          data-tip-pos="right"
          aria-label={`الحساب: ${accountTip}`}
          className="relative w-7 h-7 rounded-full bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center text-[12px] font-bold font-alexandria cursor-pointer hover:opacity-90 transition-opacity shrink-0"
        >
          {signedIn ? initial : '؟'}
        </button>
        {signedIn && userCode && (
          <span
            dir="ltr"
            className="text-[7px] font-mono font-bold tracking-tight text-[#5E584F] dark:text-[#A59D90] leading-none pt-0.5 max-w-full truncate"
          >
            {userCode}
          </span>
        )}

        {signedIn && (
          <button
            type="button"
            onClick={onOpenNotifications}
            data-tip={session.unreadCount ? `التنبيهات (${session.unreadCount} جديد)` : 'التنبيهات'}
            data-tip-pos="right"
            aria-label="التنبيهات"
            className={`${BTN} relative mt-0.5`}
          >
            <Bell className="w-3 h-3" />
            {session.unreadCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[13px] h-[13px] px-[3px] rounded-full bg-[#B42318] text-white text-[8px] font-bold leading-[13px] text-center">
                {session.unreadCount > 9 ? '9+' : session.unreadCount}
              </span>
            )}
          </button>
        )}

        <Divider />

        {/* 2. App settings (one button; the choices open beside the rail) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSettingsMenu((v) => !v)}
            data-tip="إعدادات التطبيق"
            data-tip-pos="right"
            aria-label="إعدادات التطبيق"
            aria-expanded={showSettingsMenu}
            className={`${BTN} ${showSettingsMenu ? '!bg-[#1A1917] !text-[#FAF9F6] dark:!bg-[#C5A572] dark:!text-[#141311] !border-transparent' : ''}`}
          >
            <SlidersHorizontal className="w-3 h-3" />
          </button>

          {showSettingsMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowSettingsMenu(false)} aria-hidden="true" />
              <div
                dir="rtl"
                role="menu"
                className="raqim-popup-glass absolute top-0 left-[calc(100%+10px)] z-50 w-56 rounded-xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-1.5 text-[#1A1917] dark:text-[#F3EFE7]"
              >
                <button type="button" aria-label="إغلاق الإعدادات" className="sticky top-0 z-10 ms-auto flex h-7 w-7 items-center justify-center rounded-md text-lg" onClick={()=>setShowSettingsMenu(false)}>×</button>
                <MenuItem
                  icon={<BookOpen className="w-3.5 h-3.5" />}
                  label="دليل الاستخدام"
                  onClick={() => {
                    window.dispatchEvent(new Event('raqim:open-tour'));
                    setShowSettingsMenu(false);
                  }}
                />
                <MenuItem
                  icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                  label="الإعدادات العامة والخطوط"
                  onClick={() => {
                    onOpenSettings();
                    setShowSettingsMenu(false);
                  }}
                />
                {!isInstalledApp() && (
                  <MenuItem
                    icon={fullscreenOn ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    label={fullscreenOn ? 'الخروج من ملء الشاشة' : 'ملء الشاشة (إخفاء شرائط المتصفح)'}
                    onClick={() => {
                      if (canFullscreen()) {
                        void toggleFullscreen();
                        setShowSettingsMenu(false);
                      } else {
                        setShowInstallHint(true);
                        setShowSettingsMenu(false);
                      }
                    }}
                  />
                )}
                {!isInstalledApp() && canFullscreen() && (
                  <MenuItem
                    icon={<Maximize2 className="w-3.5 h-3.5" />}
                    label={autoFs ? 'ملء الشاشة تلقائياً: مفعّل' : 'ملء الشاشة تلقائياً: متوقف'}
                    onClick={() => {
                      setAutoFullscreenOn(!autoFs);
                      setAutoFs(!autoFs);
                    }}
                  />
                )}
                <MenuItem
                  icon={clickSound ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  label={clickSound ? 'صوت الأزرار: مفعّل' : 'صوت الأزرار: متوقف'}
                  onClick={() => {
                    setClickSoundOn(!clickSound);
                    setClickSound(!clickSound);
                    if (!clickSound) playTick();
                  }}
                />
                {!isInstalledApp() && (
                  <MenuItem
                    icon={<MonitorSmartphone className="w-3.5 h-3.5" />}
                    label="تثبيت آن على الشاشة الرئيسية"
                    onClick={() => {
                      setShowInstallHint(true);
                      setShowSettingsMenu(false);
                    }}
                  />
                )}
                <MenuItem
                  icon={isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  label={isDarkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
                  onClick={onToggleTheme}
                />
                {hasLamaData && (
                  <MenuItem
                    icon={perspective === 'lama' ? <Shield className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    label={perspective === 'lama' ? 'معاينة كمستخدم جديد' : 'الرجوع لملف لمى'}
                    onClick={() => onChangePerspective(perspective === 'lama' ? 'new_user' : 'lama')}
                  />
                )}
                {session.isAdmin && (
                  <>
                <div className="h-px bg-[#E5E1D8] dark:bg-[#2C2A26] my-1" />
                <MenuItem
                  icon={<Box className="w-3.5 h-3.5" />}
                  label="تصدير المشهد لبليندر"
                  onClick={() => {
                    window.dispatchEvent(new Event('raqim:export-glb'));
                    setShowSettingsMenu(false);
                  }}
                />
                <MenuItem
                  icon={<Flag className="w-3.5 h-3.5" />}
                  label="وضع تحرير الأدوات"
                  onClick={() => {
                    setUiEdit(true);
                    setShowSettingsMenu(false);
                  }}
                />
                <MenuItem
                  icon={<Palette className="w-3.5 h-3.5" />}
                  label="ستديو"
                  onClick={() => {
                    setStudioOpen(true);
                    setShowSettingsMenu(false);
                  }}
                />
                <MenuItem
                  icon={<Database className="w-3.5 h-3.5" />}
                  label="ملف لمى والمزامنة المحلية"
                  onClick={() => {
                    onOpenOwnerSync();
                    setShowSettingsMenu(false);
                  }}
                />
                  </>
                )}
                <div className="px-2 pt-1.5 pb-0.5 text-center text-[11px] leading-relaxed text-[#7A7266] dark:text-[#9A9285]">
                  <p style={{ textAlign: 'justify' }}>{DEDICATION}</p>
                                    <p>أختكم لمى الكلبي · <span dir="ltr">lama.alkalbi@outlook.sa</span></p>
                </div>
              </div>
            </>
          )}
        </div>

        <button type="button" className={BTN} title="الملخصات والمشاركة" aria-label="الملخصات والمشاركة" data-tip="الملخصات والمشاركة — PDF ودفتر مع صديقاتك" onClick={()=>setDocsOpen(true)}><Users className="w-4 h-4"/></button>
        {session.isAdmin && <button type="button" className={BTN} title="الاستديو" aria-label="الاستديو" onClick={()=>setStudioOpen(true)}><Palette className="w-4 h-4"/></button>}
        <button type="button" className={BTN} title="خط المحتوى" aria-label="خط المحتوى" onClick={()=>{if(activePageName==='مسطور')window.dispatchEvent(new Event('raqim:content-font'));else onOpenSettings()}}><Type className="w-4 h-4"/></button>
        {/* room light: fixed (no lighting menu) */}

        <Divider />

        {/* 3. Global navigation */}

        <div className="flex flex-col items-center gap-0.5 mb-0.5">
          <DeskCornerButtons variant="rail" />
        </div>

        <button
          type="button"
          onClick={onOpenManualEntry}
          data-tip="إدخال قراءة يدوية"
          data-tip-pos="right"
          aria-label="تسجيل قراءة يدوية"
          className={BTN}
        >
          <Plus className="w-3 h-3 stroke-[2.2]" />
        </button>

        {isMarqumActive && (
          <div className="flex flex-col items-center gap-0.5 py-0.5 px-0.5 mt-0.5 rounded-md bg-[#EFECE5]/75 dark:bg-[#24211D]/85 border border-[#E5E1D8] dark:border-[#2C2A26]">
            {marqumSectionItems.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => onChangeStatsSection(sec.id)}
                data-tip={sec.label}
                data-tip-pos="right"
                aria-label={sec.label}
                aria-pressed={statsSection === sec.id}
                className={subBtn(statsSection === sec.id)}
              >
                {sec.icon}
              </button>
            ))}
            <span className="w-3.5 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] my-0.5" />
            <button
              type="button"
              onClick={() => onJumpToPage(state.page || 1)}
              data-tip={`فتح المصحف (ص ${state.page || 1})`}
              data-tip-pos="right"
              aria-label={`فتح المصحف (ص ${state.page || 1})`}
              className="w-5 h-5 rounded bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] flex items-center justify-center cursor-pointer hover:opacity-90"
            >
              <BookOpen className="w-3 h-3" />
            </button>
          </div>
        )}

        {signedIn && (
          <button
            type="button"
            onClick={onOpenHalls}
            data-tip="المجتمع (القاعات والأعلام)"
            data-tip-pos="right"
            aria-label="القاعات"
            className={`${BTN} mt-0.5 text-[#964112] dark:text-[#C5A572]`}
          >
            <FlagGlyph className="w-3 h-3" />
          </button>
        )}

        {hasBookmark && (
          <button
            type="button"
            onClick={onJumpToBookmark}
            data-tip={`علامة المصحف (ص ${state.savedBookmark})`}
            data-tip-pos="right"
            aria-label={`علامة المصحف (ص ${state.savedBookmark})`}
            className={`${BTN} mt-0.5 text-[#8B6F47] dark:text-[#C5A572]`}
          >
            <Bookmark className="w-3 h-3 fill-current" />
          </button>
        )}

        <Divider />
      </div>

      {/* 4. Active page tools (filled through <PageRail>) */}
      <div
        ref={slotRef}
        className="relative z-10 flex-1 min-h-0 w-full flex flex-col items-center overflow-y-auto overflow-x-hidden rail-scroll"
      />
      <RailTooltips container={slotEl} />
    </aside>
  );
};
