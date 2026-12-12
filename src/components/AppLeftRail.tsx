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
  Type,
  UserRound,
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
import { Flag, MonitorSmartphone } from 'lucide-react';
import { InstallGuide } from './InstallGuide';
import { installGuideSeen, installPlatform } from '../utils/installApp';
import aanLogo from '../assets/brand/aan-logo.png';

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
  onUpdateState?: (updater: (prev: AppState) => AppState) => void;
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
  onUpdateState,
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
  const [showSettingsMenu, setShowSettingsMenu] = useState<boolean>(false);
  const [showProfileMenu, setShowProfileMenu] = useState<boolean>(false);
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
  const isMarqumActive = activeTab === 'outputs' && outputsSubTab === 'stats';
  const isSahifaActive = activeTab === 'outputs' && outputsSubTab === 'calendar';
  const sahifaView = state.sahifaViewType ?? '2d';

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
      {session.isAdmin && <UiEditBar />}
      <InstallGuide open={showInstallHint} onClose={() => setShowInstallHint(false)} />
      
      {/* Lama (Dec 2026): her logo heads the page */}
      <img src={aanLogo} alt="آن" className="relative z-10 w-8 h-8 rounded-lg shrink-0 mb-1.5" draggable={false} />
      <span aria-hidden="true" className="relative z-10 w-6 h-px bg-white/25 mb-1.5 shrink-0" />

      <div className="relative z-10 flex flex-col items-center gap-0.5 w-full shrink-0">
        {/* 1. Account: the picture opens a menu — الحساب · التنبيهات · إعدادات التطبيق · خط المحتوى */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowProfileMenu((v) => !v)}
            data-tip={accountTip}
            data-tip-pos="right"
            aria-label={`الحساب: ${accountTip}`}
            aria-haspopup="menu"
            aria-expanded={showProfileMenu}
            className="relative w-7 h-7 rounded-full bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center text-[12px] font-bold font-alexandria cursor-pointer hover:opacity-90 transition-opacity shrink-0"
          >
            {signedIn ? initial : '؟'}
            {signedIn && session.unreadCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[13px] h-[13px] px-[3px] rounded-full bg-[#B42318] text-white text-[8px] font-bold leading-[13px] text-center">
                {session.unreadCount > 9 ? '9+' : session.unreadCount}
              </span>
            )}
          </button>
          {showProfileMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowProfileMenu(false)} aria-hidden="true" />
              <div dir="rtl" role="menu"
                className="raqim-popup-glass absolute top-0 left-[calc(100%+10px)] z-50 w-52 rounded-xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-1.5 text-[#1A1917] dark:text-[#F3EFE7]">
                <MenuItem icon={<UserRound className="w-3.5 h-3.5" />} label="الحساب" onClick={() => { setShowProfileMenu(false); onOpenProfileModal(); }} />
                {signedIn && (
                  <MenuItem icon={<Bell className="w-3.5 h-3.5" />} label={session.unreadCount ? `التنبيهات (${session.unreadCount} جديد)` : 'التنبيهات'}
                    onClick={() => { setShowProfileMenu(false); onOpenNotifications(); }} />
                )}
                {signedIn && (
                  <MenuItem icon={<FlagGlyph className="w-3.5 h-3.5" />} label="المجتمع (القاعات والأعلام)" onClick={() => { setShowProfileMenu(false); onOpenHalls(); }} />
                )}
                <MenuItem icon={<SlidersHorizontal className="w-3.5 h-3.5" />} label="إعدادات التطبيق" onClick={() => { setShowProfileMenu(false); setShowSettingsMenu(true); }} />
                <MenuItem icon={<Type className="w-3.5 h-3.5" />} label="خط المحتوى" onClick={() => { setShowProfileMenu(false); onOpenSettings(); }} />
              </div>
            </>
          )}
        </div>
        {signedIn && userCode && (
          <span
            dir="ltr"
            className="text-[7px] font-mono font-bold tracking-tight text-[#5E584F] dark:text-[#A59D90] leading-none pt-0.5 max-w-full truncate"
          >
            {userCode}
          </span>
        )}


        {/* 2. App settings: opened from the profile menu; the choices open beside the rail */}
        <div className="relative">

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
                  icon={<Flag className="w-3.5 h-3.5" />}
                  label="وضع تحرير الأدوات"
                  onClick={() => {
                    setUiEdit(true);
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


        {/* مسطور: TYPE OF VIEW */}
        {isSahifaActive && (
          <div role="group" aria-label="نوع العرض" className="flex flex-col items-center gap-0.5 py-0.5 px-0.5 mt-0.5 rounded-md bg-[#EFECE5]/75 dark:bg-[#24211D]/85">
            {(['2d', '3d'] as const).map((v) => (
              <button key={v} type="button" onClick={() => onUpdateState?.((prev) => ({ ...prev, sahifaViewType: v }))}
                data-tip={v === '2d' ? 'عرض ثنائي الأبعاد' : 'عرض ثلاثي الأبعاد'} data-tip-pos="right"
                aria-label={v === '2d' ? 'عرض 2D' : 'عرض 3D'} aria-pressed={sahifaView === v}
                className={`w-6 h-5 rounded text-[9px] font-bold font-sans cursor-pointer ${sahifaView === v ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]' : 'text-[#5A5550] dark:text-[#A69E91] hover:bg-[#E5E1D8] dark:hover:bg-[#2C2A26]'}`}>
                {v.toUpperCase()}
              </button>
            ))}
          </div>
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
