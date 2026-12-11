import { DeskPageGrip } from './DeskPageGrip';
import { BOOK_PAGE_COUNT, BOOK_SECTION_PAGES, BOOK_WRITING_SPREADS, bookWritingSpreads } from '../utils/deskBookPages';
import { CalendarDayText, type CalendarNotebookEvent } from './CalendarDayText';
import { DeskBinderPage, type DeskBinderSection } from './DeskBinderPage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PatternLayer } from './PatternLayer';
import { BookOpen, Calendar, ChevronLeft, ChevronRight, Lock, Pencil, Plus, RotateCcw, RotateCw, Sticker, Trash2, Unlock, Users, X } from 'lucide-react';
import {
  AppState,
  CalendarStylePreferences,
  DailyTimelineEntry,
  CommunitySticker,
  GanttMode,
  NotebookCoverType,
  NotebookPagePhoto,
  NotebookPageSticker,
  NotebookPaperStyle,
  NotebookStickyNote,
  OutputsSubTab,
  PlanColorKey,
  ProjectNotebookData,
  ProjectPlan,
  ProjectTask,
  SavedAtelierPreset,
  SessionRecord,
  TaskEntityType,
} from '../types';
import {
  RemoteFriendRecord,
  RemoteProfileDoc,
} from '../firebase';
import { buildPrayerWindowsForCity } from '../utils/cityPrayerTimes';

type CalPrefsPatch =
  | Partial<CalendarStylePreferences>
  | ((prev: CalendarStylePreferences) => Partial<CalendarStylePreferences>);
import { darkenHex, getPlanTheme, PASTEL_FAMILY_LIST } from '../utils/palette';
import { CalendarSticker, loadCalendarStickers, saveCalendarStickers } from '../utils/stickerStorage';
import { getCustomBackgroundImageStyle } from '../utils/atelierTextures';
import { SvgDigits } from '../utils/radialCalligraphySvg';
import {
  computeLayeredShadowPhysics,
  loadCappedLocalTexture,
  TactilePbrSettings,
  TactileSurfaceId,
} from '../utils/tactilePbrEngine';
import { SeamlessAlphaPbrLayer } from './AlphaOverlayControl';
import { AtelierLeftRail, Loaded4kTextureInfo } from './AtelierLeftRail';
import { SahifaDial, DialAnchor } from './SahifaDial';
import { ElementsDial } from './ElementsDial';
import { LibraryPanel } from './DialPanels';
import { SahifaAddBar } from './SahifaAddBar';
const BookDesignerPage = React.lazy(() => import('./BookDesignerPage').then(m => ({ default: m.BookDesignerPage })));
import { MAX_NOTEBOOK_PAGES, requestRibbonsPanel } from './NotebookRibbons';
import { readyCoverById, readyTextureById, reliefNormal, requestMaterials } from '../utils/readyTextures';
import { MaterialsFolder } from './MaterialsFolder';
import { ChevronLeft as ChevronLeftIcon, ChevronRight as ChevronRightIcon } from 'lucide-react';
import { USER_LIBRARY_MAX, compressPicture } from '../utils/compressPicture';
import { DEFAULT_DESK_BOOKS } from './DeskBooks';
import { DeskBookProject, type BookScheduleItem } from './DeskBookProject';
import { DeskPan } from './DeskPan';
import { DialRailButtons } from './DialRailButtons';
import { getPenKind, setPenKind, PenKind } from '../utils/penKind';
import { SAHIFA_ACTION_EVENT, SahifaBarAction } from '../utils/libraryRequest';
import { PageRail } from './PageRail';
import { STICKERS_REPLACED_EVENT } from '../utils/stickerStorage';
import { DailyCircleView } from './DailyCircleView';
import { DailyGanttTimelineRail } from './DailyGanttTimelineRail';
import { useScreenFrame } from '../utils/screenFrame';
import { CALENDAR_FRAME_DEFAULT, TIMELINE_FRAME_DEFAULT, useParts } from '../utils/partsStore';
import {
  BUILTIN_ATELIER_STAMPS,
  createDefaultNotebookForProject,
  NotebookActiveTool,
  NotebookPageSide,
  playPaperRustleSound,
  ProjectNotebookView,
} from './ProjectNotebookView';
import { StickerStudioModal } from './StickerStudioModal';
import { PlaceLibraryStickerPayload, StickerLibraryModal } from './StickerLibraryModal';
import { PlansManagementView } from './PlansManagementView';

interface CalendarViewProps {
  state: AppState;
  onOpenArchiveModal?: () => void;
  onJumpToPage?: (page: number) => void;
  onUpdateState?: (updater: (prev: AppState) => AppState) => void;
  onNavigateOutputsTab?: (tab: OutputsSubTab) => void;
  onOpenManualEntry?: (dateStr?: string) => void;
  onOpenProfileModal?: () => void;
  remoteFriends?: RemoteFriendRecord[];
  communityProfiles?: RemoteProfileDoc[];
  libraryStickers?: CommunitySticker[];
  onAddLocalLibraryStickers?: (items: CommunitySticker[]) => void;
  communityCalendarStickers?: CalendarSticker[];
  onRefreshCommunityStickers?: () => void;
  isNewUserPreview?: boolean;
  initialGanttMode?: GanttMode;
  ganttMode?: GanttMode;
  onChangeGanttMode?: (mode: GanttMode) => void;
  /** Visiting someone else's sahifa: show these stickers and never touch this device's own. */
  visitStickers?: CalendarSticker[];
}

interface GanttBar {
  id: string;
  startPct: number;
  widthPct: number;
  fillPct?: number;
  label?: string;
  tone: 'lavender' | 'mint' | 'blue';
  page?: number;
}

interface GanttTrack {
  id: string;
  title: string;
  meta: string;
  bars: GanttBar[];
}

interface DraftPlanTask {
  tempId: string;
  title: string;
  taskType: TaskEntityType;
  dailyTarget: number;
}


const WEEKDAY_EN_SHORT = ['الأحــــــد', 'الإثنين', 'الثلاثاء', 'الأربعـــــاء', 'الخميس', 'الجمعة', 'السبت'];

const AR_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArDigits(val: number | string): string {
  return String(val).replace(/\d/g, (d) => AR_INDIC_DIGITS[Number(d)] ?? d);
}

const formatNotebookEventHour = (event: DailyTimelineEntry) => toArDigits(
  `${String(event.hourNum).padStart(2, '0')}:${String(event.startMinute ?? 0).padStart(2, '0')}`
);

const DEFAULT_CAL_PREFS: CalendarStylePreferences = {
  fontFamily: "'Tajawal', sans-serif",
  fontSize: 12,
  textDarkness: 0.7,
  calendarWidthVw: 46,
  calendarHeightVh: 83,
  timelineWidthVw: 19,
  timelineHeightVh: 85,
  dayCellWidthPx: 52,
  dayCellHeightPx: 48,
  dayCellGapXPx: 4,
  dayCellGapYPx: 4,
  dayGroupMarginTopPx: 4,
  dayGroupMarginBottomPx: 4,
  dayGroupMarginRightPx: 0,
  dayGroupMarginLeftPx: 0,
  calendarNumberStyle: 'radial',
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToIso(isoStr: string, daysToAdd: number): string {
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + daysToAdd);
  return toIsoDate(dt);
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  state,
  onOpenArchiveModal,
  onJumpToPage,
  onUpdateState,
  onNavigateOutputsTab,
  onOpenManualEntry,
  onOpenProfileModal,
  remoteFriends = [],
  communityProfiles = [],
  libraryStickers = [],
  onAddLocalLibraryStickers,
  communityCalendarStickers = [],
  isNewUserPreview = false,
  initialGanttMode,
  ganttMode: controlledGanttMode,
  onChangeGanttMode: onChangeControlledGanttMode,
  visitStickers,
}) => {
  const now = new Date();
  const todayStr = toIsoDate(now);
  const isDark = state.theme === 'dark';

  const [internalGanttMode, setInternalGanttMode] = useState<GanttMode>(
    controlledGanttMode || initialGanttMode || 'monthly'
  );
  const ganttMode: GanttMode = controlledGanttMode ?? internalGanttMode;

  const setGanttMode = useCallback(
    (next: GanttMode | ((prev: GanttMode) => GanttMode)) => {
      const resolved = typeof next === 'function' ? next(ganttMode) : next;
      setInternalGanttMode(resolved);
      onChangeControlledGanttMode?.(resolved);
    },
    [ganttMode, onChangeControlledGanttMode]
  );

  useEffect(() => {
    if (controlledGanttMode) {
      setInternalGanttMode(controlledGanttMode);
    } else if (initialGanttMode) {
      setInternalGanttMode(initialGanttMode);
    }
  }, [controlledGanttMode, initialGanttMode]);

  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [dayModalDateStr, setDayModalDateStr] = useState<string | null>(null);
  const [viewYear, setViewYear] = useState<number>(now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(now.getMonth());

  // Drag-and-drop state from bottom plan tray to calendar grid
  const [draggedPlanId, setDraggedPlanId] = useState<string | null>(null);
  const [dragOverDateStr, setDragOverDateStr] = useState<string | null>(null);

  // Plan / Project Book Entry Gate Modal
  const [showNewPlanModal, setShowNewPlanModal] = useState<boolean>(false);
  const [planName, setPlanName] = useState<string>('');
  const [planDurationDays, setPlanDurationDays] = useState<number>(7);
  const [planDailyHours, setPlanDailyHours] = useState<number>(3);
  const [planRecurrence, setPlanRecurrence] = useState<'daily' | 'weekly'>('daily');
  const [planColorTheme, setPlanColorTheme] = useState<PlanColorKey>('cream');
  const [planCoverType, setPlanCoverType] = useState<NotebookCoverType>('fawn');
  const [planPaperStyle, setPlanPaperStyle] = useState<NotebookPaperStyle>('ruled');
  const [planHashtagsInput, setPlanHashtagsInput] = useState<string>('#توثيق #مشروع');
  const [planActivateImmediately, setPlanActivateImmediately] = useState<boolean>(true);
  const [planDraftTasks, setPlanDraftTasks] = useState<DraftPlanTask[]>([
    { tempId: 't_1', title: 'توثيق وإنجاز يومي', taskType: 'text', dailyTarget: 3 },
  ]);

  // Calendar Page Stickers State (persisted in IndexedDB so placements remain fixed across reloads & subviews)
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const calendarCanvasRef = useRef<HTMLDivElement>(null);
  const deskStageRef = useRef<HTMLDivElement>(null);
  const stickersLoadedRef = useRef<boolean>(false);
  const skipNextStickerSaveRef = useRef<boolean>(false);
  const [stickers, setStickers] = useState<CalendarSticker[]>([]);
  const [isEditingStickers, setIsEditingStickers] = useState<boolean>(false);
  const [activeStickerId, setActiveStickerId] = useState<string | null>(null);
  const [showStickerModal, setShowStickerModal] = useState<boolean>(false);
  const [showStickerLibraryModal, setShowStickerLibraryModal] = useState<boolean>(false);
  const [stickerTargetRecipientUid, setStickerTargetRecipientUid] = useState<string | undefined>(
    undefined
  );
  const [editingSticker, setEditingSticker] = useState<CalendarSticker | null>(null);
  const [notebookPlansOpen, setNotebookPlansOpen] = useState<boolean>(false);
  const [materialsFolderAt, setMaterialsFolderAt] = useState<{ left: number; top: number } | null>(null);
  /** The windows the dials open: the saved looks, and the brushes legend. */
  // Auto Full Screen: the screen is the reference, the margins (in %) decide each part's size
  const [isSm, setIsSm] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    const on = () => setIsSm(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const [libraryAt, setLibraryAt] = useState<DialAnchor | null>(null);
  const [legendAt, setLegendAt] = useState<DialAnchor | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [archive,setArchive]=useState<'calendar'|'binder'|null>(null);
  const [deskPageHalf, setDeskPageHalf] = useState<0 | 1>(0);
  const [deskPlansSpread, setDeskPlansSpread] = useState(0);
  const [binderSection, setBinderSection] = useState<DeskBinderSection>('cover');
  const [previewTimelineFolded, setPreviewTimelineFolded] = useState(true);
  // the timeline board can be folded away by the arrow on its left edge (remembered)
  const [savedTimelineFolded, setTimelineFoldedRaw] = useState<boolean>(() => {
    try {
      return localStorage.getItem('RAQIM_TIMELINE_FOLDED_V1') === '1';
    } catch {
      return false;
    }
  });
  const timelineFolded = previewOpen ? previewTimelineFolded : savedTimelineFolded;
  const setTimelineFolded = (fn: (v: boolean) => boolean) =>
    previewOpen ? setPreviewTimelineFolded(fn) : setTimelineFoldedRaw((v) => {
      const next = fn(v);
      try {
        localStorage.setItem('RAQIM_TIMELINE_FOLDED_V1', next ? '1' : '0');
      } catch {
        /* storage may be unavailable */
      }
      return next;
    });
  const [syncedHourDec, setSyncedHourDec] = useState<number>(() => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  });
  const [timelinePlaying, setTimelinePlaying] = useState<boolean>(false);
  const [timelineSpeedMult, setTimelineSpeedMult] = useState<number>(1);
  const [localCalPrefs, setLocalCalPrefs] = useState<CalendarStylePreferences>(DEFAULT_CAL_PREFS);

  // Keep the visible clock current without timers in hidden tabs.
  useEffect(() => {
    let timer: number | undefined;
    const tick = () => {
      if (timelinePlaying) {
        setSyncedHourDec((prev) => (prev + 0.03 * timelineSpeedMult) % 24);
      } else {
        const d = new Date();
        setSyncedHourDec(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600);
      }
    };
    const stop = () => { if (timer !== undefined) window.clearInterval(timer); timer = undefined; };
    const syncVisibility = () => {
      stop();
      if (document.hidden) return;
      if (!timelinePlaying) tick();
      timer = window.setInterval(tick, timelinePlaying ? 120 : 10000);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => { stop(); document.removeEventListener('visibilitychange', syncVisibility); };
  }, [timelinePlaying, timelineSpeedMult]);

  const rawStoredCalPrefs = onUpdateState ? state.calendarPreferences || {} : localCalPrefs;
  const normalizedStoredCalPrefs: Partial<CalendarStylePreferences> = { ...rawStoredCalPrefs };
  if (
    normalizedStoredCalPrefs.calendarWidthVw === 35 &&
    normalizedStoredCalPrefs.calendarHeightVh === 55
  ) {
    normalizedStoredCalPrefs.calendarWidthVw = 46;
    normalizedStoredCalPrefs.calendarHeightVh = 83;
  }
  if (!normalizedStoredCalPrefs.timelineWidthVw || normalizedStoredCalPrefs.timelineWidthVw === 12) {
    normalizedStoredCalPrefs.timelineWidthVw = 19;
  }
  if (!normalizedStoredCalPrefs.timelineHeightVh || normalizedStoredCalPrefs.timelineHeightVh === 82) {
    normalizedStoredCalPrefs.timelineHeightVh = 85;
  }

  const calPrefs: CalendarStylePreferences = {
    ...DEFAULT_CAL_PREFS,
    ...normalizedStoredCalPrefs,
  };
  // the studio's store is the one definition of each element's space; the older saved values are the fallback
  const parts = useParts();
  const [calFrame, calFrameRef] = useScreenFrame(parts.frames?.calendar ?? CALENDAR_FRAME_DEFAULT, isSm && ganttMode !== 'plan');
  const [tlFrame, tlFrameRef] = useScreenFrame(parts.frames?.timeline ?? TIMELINE_FRAME_DEFAULT, isSm);
  const calDarkness = Math.max(0.15, Math.min(0.95, calPrefs.textDarkness ?? 0.7));
  const calScale = Math.max(0.75, Math.min(1.65, (calPrefs.fontSize || 12) / 12));
  const dk = (hex: string) => darkenHex(hex, calDarkness);

  /** A patch, or a function of the LATEST prefs (use it for nested maps such as alphaOverlays, so two quick
   *  edits on different surfaces don't overwrite each other with a stale copy). */
  const updateCalPrefs = (patch: CalPrefsPatch) => {
    const resolve = (cur: CalendarStylePreferences) => (typeof patch === 'function' ? patch(cur) : patch);
    setLocalCalPrefs((prev) => ({ ...prev, ...resolve(prev) }));
    if (onUpdateState) {
      onUpdateState((prev) => {
        const cur = { ...DEFAULT_CAL_PREFS, ...(prev.calendarPreferences || {}) } as CalendarStylePreferences;
        return { ...prev, calendarPreferences: { ...cur, ...resolve(cur) } };
      });
    }
  };

  useEffect(() => {
    const dataUrl = calPrefs.customFontDataUrl;
    const styleId = 'raqim-custom-font-style';
    let el = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!dataUrl) {
      if (el) el.textContent = '';
      return;
    }
    const match = (calPrefs.contentFontCss || calPrefs.fontFamily || '').match(/^['"]?([^'",]+)['"]?/);
    const familyName =
      calPrefs.customContentFontFamily || (match?.[1]?.trim().startsWith('RaqimCustom_') ? match[1].trim() : 'RaqimCustomUploaded');
    if (!el) {
      el = document.createElement('style');
      el.id = styleId;
      document.head.appendChild(el);
    }
    el.textContent = `@font-face { font-family: '${familyName.replace(/'/g, '')}'; src: url('${dataUrl}'); font-display: swap; }`;
  }, [calPrefs.customFontDataUrl, calPrefs.customContentFontFamily, calPrefs.contentFontCss, calPrefs.fontFamily, calPrefs.customFontName]);

  const stickerDragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    origXPct: number;
    origYPx: number;
    origWidthPx: number;
  } | null>(null);

  useEffect(() => {
    if (visitStickers) {
      stickersLoadedRef.current = false;
      setStickers(visitStickers);
      return;
    }
    let active = true;
    const reload = () =>
      loadCalendarStickers().then((loaded) => {
        if (!active) return;
        skipNextStickerSaveRef.current = true;
        stickersLoadedRef.current = true;
        setStickers(loaded);
      });
    void reload();
    // Stickers replaced from outside (signing in, accepting a gift): reload them.
    window.addEventListener(STICKERS_REPLACED_EVENT, reload);
    return () => {
      active = false;
      window.removeEventListener(STICKERS_REPLACED_EVENT, reload);
    };
  }, [visitStickers]);

  useEffect(() => {
    if (!stickersLoadedRef.current || isNewUserPreview || visitStickers) return;
    if (skipNextStickerSaveRef.current) {
      // Just loaded from storage: nothing changed, don't write it back.
      skipNextStickerSaveRef.current = false;
      return;
    }
    saveCalendarStickers(stickers);
  }, [stickers, isNewUserPreview, visitStickers]);

  const ganttTabLabelMap: Record<GanttMode, string> = {
    monthly: 'مسطور الشهر',
    weekly: 'مسطور الأسبوع',
    daily: 'مسطور اليوم',
    yearly: 'مسطور السنة',
    plan: 'عرض حسب الخطة',
    plans_tool: 'أداة إدارة الخطط',
  };

  const visibleStickers = useMemo(() => {
    if (isNewUserPreview) return [];
    const localFree = stickers.filter(
      (st) => (!st.dateStr || st.dateStr === 'all') && (st.scope === 'all' || st.scope === ganttMode)
    );
    const remoteFree = communityCalendarStickers.filter(
      (cst) =>
        (!cst.dateStr || cst.dateStr === 'all') &&
        !stickers.some((l) => l.remoteId && l.remoteId === cst.remoteId)
    );
    return [...localFree, ...remoteFree];
  }, [stickers, communityCalendarStickers, ganttMode, isNewUserPreview]);

  // Combine local day-pinned stickers + community stickers placed on user's calendar
  const dayStickersMap = useMemo(() => {
    const map = new Map<string, CalendarSticker[]>();
    if (isNewUserPreview) return map;
    const pushSticker = (st: CalendarSticker) => {
      if (!st.dateStr || st.dateStr === 'all') return;
      const arr = map.get(st.dateStr) || [];
      arr.push(st);
      map.set(st.dateStr, arr);
    };
    stickers.forEach(pushSticker);
    communityCalendarStickers.forEach((cst) => {
      if (!stickers.some((l) => l.remoteId && l.remoteId === cst.remoteId)) {
        pushSticker(cst);
      }
    });
    return map;
  }, [stickers, communityCalendarStickers, isNewUserPreview]);

  const handlePlaceLibrarySticker = async (payload: PlaceLibraryStickerPayload) => {
    const scrollTop = scrollRootRef.current?.scrollTop || 0;
    const activeContainer =
      ganttMode === 'monthly' ? deskStageRef.current : calendarCanvasRef.current;
    const newId = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const localPlaced: CalendarSticker = {
      id: newId,
      imageDataUrl: payload.imageDataUrl,
      cutoutDataUrl: payload.imageDataUrl,
      originalDataUrl: payload.imageDataUrl,
      hasFrame: false,
      frameShape: 'contour',
      frameWidth: 0,
      frameColor: '#FFFFFF',
      xPct: 40,
      yPx: Math.min(
        Math.max(36, (activeContainer?.scrollHeight || 420) - 96),
        Math.max(24, Math.round((ganttMode === 'monthly' ? 80 : scrollTop + 120)))
      ),
      widthPx: 96,
      rotationDeg: 0,
      scope: payload.scope,
      locked: false,
      createdAt: Date.now(),
      dateStr: payload.dateStr,
      category: payload.category,
      libraryStickerId: payload.libraryStickerId,
      authorName: state.userName || 'أنا',
      isCommunityPlaced: false,
    };
    setStickers((prev) => [...prev, localPlaced]);
    if (payload.dateStr === 'all') {
      setActiveStickerId(newId);
      setIsEditingStickers(true);
    }
  };

  const handleSaveSticker = (
    payload: Omit<CalendarSticker, 'id' | 'xPct' | 'yPx' | 'rotationDeg' | 'locked' | 'createdAt'> & {
      editingId?: string;
    }
  ) => {
    if (payload.editingId) {
      setStickers((prev) =>
        prev.map((st) =>
          st.id === payload.editingId
            ? {
                ...st,
                imageDataUrl: payload.imageDataUrl,
                cutoutDataUrl: payload.cutoutDataUrl,
                originalDataUrl: payload.originalDataUrl,
                hasFrame: payload.hasFrame,
                frameShape: payload.frameShape,
                frameWidth: payload.frameWidth,
                frameColor: payload.frameColor,
                widthPx: payload.widthPx,
                scope: payload.scope,
              }
            : st
        )
      );
      setActiveStickerId(payload.editingId);
      return;
    }

    const scrollTop = scrollRootRef.current?.scrollTop || 0;
    const maxCanvasY = Math.max(48, (calendarCanvasRef.current?.scrollHeight || 1200) - 96);
    const newId = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newSticker: CalendarSticker = {
      id: newId,
      imageDataUrl: payload.imageDataUrl,
      cutoutDataUrl: payload.cutoutDataUrl,
      originalDataUrl: payload.originalDataUrl,
      hasFrame: payload.hasFrame,
      frameShape: payload.frameShape,
      frameWidth: payload.frameWidth,
      frameColor: payload.frameColor,
      xPct: 42,
      yPx: Math.min(maxCanvasY, Math.max(24, Math.round(scrollTop + 120))),
      widthPx: payload.widthPx,
      rotationDeg: 0,
      scope: payload.scope,
      locked: false,
      createdAt: Date.now(),
    };
    setStickers((prev) => [...prev, newSticker]);
    setActiveStickerId(newId);
    setIsEditingStickers(true);
  };

  const handleSaveMultipleStickers = (
    items: Omit<CalendarSticker, 'id' | 'xPct' | 'yPx' | 'rotationDeg' | 'locked' | 'createdAt'>[]
  ) => {
    const scrollTop = scrollRootRef.current?.scrollTop || 0;
    const maxCanvasY = Math.max(48, (calendarCanvasRef.current?.scrollHeight || 1200) - 96);
    const baseTime = Date.now();
    const created: CalendarSticker[] = items.map((item, idx) => ({
      ...item,
      id: `stk_${baseTime}_${idx}`,
      xPct: Math.min(82, 16 + (idx % 4) * 18),
      yPx: Math.min(maxCanvasY, Math.max(24, Math.round(scrollTop + 90 + Math.floor(idx / 4) * 130))),
      rotationDeg: 0,
      locked: false,
      createdAt: baseTime + idx,
    }));
    setStickers((prev) => [...prev, ...created]);
    if (created[0]) setActiveStickerId(created[0].id);
    setIsEditingStickers(true);
  };

  const projects: ProjectPlan[] = state.projects || [];
  const sessions = state.sessions || [];

  const activeProjects = useMemo(
    () => projects.filter((p) => p.isActivated !== false && !!p.startDate),
    [projects]
  );

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    projects[0]?.id || 'proj_khatma_10'
  );
  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0];

  const timeConfig = state.timeConfig || {
    city: 'الرياض',
    prayerWindows: buildPrayerWindowsForCity('الرياض'),
    busySlots: [
      { id: 'busy_1', label: 'العمل الصباحي', from: '08:30', to: '12:00' },
      { id: 'busy_2', label: 'العمل المسائي', from: '13:00', to: '15:00' },
      { id: 'busy_3', label: 'النوم', from: '23:00', to: '04:30' },
    ],
    availableSlots: [
      { id: 'avail_1', label: 'الفجر', from: '05:15', to: '06:30' },
      { id: 'avail_2', label: 'العصر', from: '15:40', to: '16:40' },
      { id: 'avail_3', label: 'المساء', from: '21:15', to: '22:15' },
    ],
  };

  const currentDecimalHour = now.getHours() + now.getMinutes() / 60;
  const nowPct = (currentDecimalHour / 24) * 100;


  const sessionsByDate = useMemo(() => {
    const map = new Map<string, SessionRecord[]>();
    sessions.forEach((s) => {
      if (!s.date) return;
      const arr = map.get(s.date) || [];
      arr.push(s);
      map.set(s.date, arr);
    });
    return map;
  }, [sessions]);

  const monthLabel = useMemo(() => {
    const dt = new Date(viewYear, viewMonth, 1);
    return dt.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  }, [viewYear, viewMonth]);

  const monthOnlyLabel = useMemo(() => {
    const dt = new Date(viewYear, viewMonth, 1);
    return dt.toLocaleDateString('ar-EG', { month: 'long' });
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const activatePlanOnDate = (planId: string, startDateStr: string) => {
    if (!onUpdateState) return;
    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((proj) => {
        if (proj.id !== planId) return proj;
        const safeDur = Math.max(1, proj.durationDays || 1);
        const endDateStr = addDaysToIso(startDateStr, safeDur - 1);
        return {
          ...proj,
          isActivated: true,
          startDate: startDateStr,
          endDate: endDateStr,
        };
      }),
    }));
    setSelectedDateStr(startDateStr);
    setDraggedPlanId(null);
    setDragOverDateStr(null);
  };

  const [notebookActiveTool, setNotebookActiveTool] = useState<NotebookActiveTool>('type');
  const [notebookActiveSide, setNotebookActiveSide] = useState<NotebookPageSide>('right');
  const [notebookIsClosed, setNotebookIsClosed] = useState<boolean>(false);
  // Unified 3D workspace on every screen; retain standalone functional views.
  const camOn = ganttMode !== 'plans_tool' && ganttMode !== 'plan' && !visitStickers;
  const live3D = camOn;
  const [calendarHovered, setCalendarHovered] = useState<boolean>(false);
  const [notebookSoundOn, setNotebookSoundOn] = useState<boolean>(true);
  const [notebookTextDir, setNotebookTextDir] = useState<'rtl' | 'ltr'>('rtl');
  const [penKind, setPenKindState] = useState<PenKind>(() => getPenKind());
  const nbPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const nbStickerInputRef = useRef<HTMLInputElement | null>(null);

  // Studio Desk Interactive Positioning (تحريك التقويم، سحب التقويم يساراً، إنزال الدفتر)
  // a temporary nudge of the calendar (reset by «استعادة الموضع»), in % of the screen so it keeps proportion
  const [calendarOffset, setCalendarOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [calendarShiftLeft, setCalendarShiftLeft] = useState<boolean>(false);
  const [notebookLowered, setNotebookLowered] = useState<boolean>(false);
  const [dailyDrawerOpen, setDailyDrawerOpen] = useState<boolean>(false);
  const [dailyOffMin, setDailyOffMin] = useState<number>(0);
  const [plansToolSubTab, setPlansToolSubTab] = useState<'tasks_projects' | 'time_city'>(
    'tasks_projects'
  );

  // Hyper-Realistic Tactile PBR Engine (2048x2048 WebGL Normal/Bump Maps + Z-Index Shadow Physics + 4K Loader)
  const [uncompressed4kTextures, setUncompressed4kTextures] = useState<
    Partial<Record<TactileSurfaceId, Loaded4kTextureInfo>>
  >({});
  const uncompressed4kRef = useRef(uncompressed4kTextures);
  uncompressed4kRef.current = uncompressed4kTextures;

  useEffect(() => {
    return () => {
      (Object.values(uncompressed4kRef.current) as Array<Loaded4kTextureInfo | undefined>).forEach(
        (entry) => {
          if (entry?.url) {
            try {
              URL.revokeObjectURL(entry.url);
            } catch {
              // ignore
            }
          }
        }
      );
    };
  }, []);

  const pbrTextureResolution: 1500 | 2048 =
    calPrefs.pbrTextureResolution === 2048 ? 2048 : 1500;

  const handleLoad4kTexture = async (surface: TactileSurfaceId, file: File) => {
    try {
      const loaded = await loadCappedLocalTexture(file, pbrTextureResolution);
      setUncompressed4kTextures((prev) => {
        const oldUrl = prev[surface]?.url;
        if (oldUrl && oldUrl !== loaded.url) {
          try {
            URL.revokeObjectURL(oldUrl);
          } catch {
            // ignore
          }
        }
        return { ...prev, [surface]: loaded };
      });
    } catch {
      // ignore invalid file
    }
  };

  const handleClear4kTexture = (surface: TactileSurfaceId) => {
    setUncompressed4kTextures((prev) => {
      const oldUrl = prev[surface]?.url;
      if (oldUrl) {
        try {
          URL.revokeObjectURL(oldUrl);
        } catch {
          // ignore
        }
      }
      const next = { ...prev };
      delete next[surface];
      return next;
    });
  };

  const pbrSettings: TactilePbrSettings = useMemo(
    () => ({
      grainIntensity: calPrefs.pbrGrainIntensity ?? 100,
      lightAngleDeg: calPrefs.pbrLightAngleDeg ?? 45,
      shadowDepth: calPrefs.pbrShadowDepth ?? 100,
      resolution: pbrTextureResolution,
    }),
    [
      calPrefs.pbrGrainIntensity,
      calPrefs.pbrLightAngleDeg,
      calPrefs.pbrShadowDepth,
      pbrTextureResolution,
    ]
  );

  const pbrPhysics = useMemo(
    () => computeLayeredShadowPhysics(pbrSettings, isDark),
    [pbrSettings, isDark]
  );

  // Sync instant 60fps CSS lighting & shadow physics custom properties
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.style.setProperty('--pbr-shadow-rail', pbrPhysics.sideRailShadow);
    root.style.setProperty('--pbr-page-light-left', `${pbrPhysics.pageLightShiftPctLeft}%`);
    root.style.setProperty('--pbr-page-light-right', `${pbrPhysics.pageLightShiftPctRight}%`);
  }, [pbrPhysics]);

  // Dual-Engine (Three.js + Babylon.js) Physically Based Leather, Fuzz & Fur Cover Textures
  // Supports both procedural presets AND Two-Image PBR pairs (Image 1 = Color, Image 2 = Light/Shadow Normal/Alpha)
  const [pbrCoverUrls, setPbrCoverUrls] = useState<{
    active?: string;
    bg?: string;
    timelineFrame?: string;
    customPairActive?: boolean;
  }>({});
  const activeProjectRef = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const activeCoverType: NotebookCoverType = activeProjectRef?.notebook?.cover || 'cowhide';
  const activeCoverColorImg =
    uncompressed4kTextures.cover?.url || activeProjectRef?.notebook?.coverCustomImageUrl;
  const bundledPreviewCover = activeCoverType === 'fawn' ? 'deer'
    : activeCoverType === 'cowhide' ? 'main-cowhide' : activeCoverType === 'zebra' ? 'zebra' : undefined;
  const nb = activeProjectRef?.notebook;
  const customCoverRelief =
    nb?.coverCustomImageUrl && !uncompressed4kTextures.cover?.url && nb.coverReliefKey === nb.coverCustomImageUrl.length
      ? reliefNormal(nb.coverReliefId)
      : undefined;
  const previewCover = {
    colorUrl: activeCoverColorImg || readyCoverById(bundledPreviewCover)?.url,
    // «طبقة التضاريس»: the ready cover's normal map, so light falls on each hair
    normalUrl: activeCoverColorImg ? customCoverRelief : reliefNormal(readyCoverById(bundledPreviewCover)?.relief),
  };
  const activeCoverLightMapImg = calPrefs.alphaOverlays?.cover?.imageUrl;
  const activeCoverLightMapIntensity = calPrefs.alphaOverlays?.cover?.intensity ?? 95;
  const companionCoverType: NotebookCoverType =
    projects.find((p) => p.id !== activeProjectRef?.id)?.notebook?.cover || activeCoverType;
  const pbrFuzzIntensity = calPrefs.pbrFuzzIntensity ?? 100;
  const pbrCoverEngine = calPrefs.pbrCoverEngine ?? 'hybrid';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (live3D) return;
    let cancelled = false;
    const run = async () => {
      if (cancelled) return;
      const { synthesizeCustomPairPbrTexture, synthesizePbrCoverTexture, loadBabylon } = await import('../utils/leatherFurPbrEngines');
      if (pbrCoverEngine !== 'threejs') await loadBabylon();
      if (cancelled) return;

      // If BOTH Image 1 (Color) AND Image 2 (Light & Shadow / Normal Map) are provided for the cover,
      // composite them natively inside Three.js / Babylon.js PBRMaterial at 1500px / 2K!
      let customPairUrl: string | null = null;
      if (activeCoverColorImg && activeCoverLightMapImg) {
        customPairUrl = await synthesizeCustomPairPbrTexture({
          colorImageUrl: activeCoverColorImg,
          lightShadowImageUrl: activeCoverLightMapImg,
          coverHint: activeCoverType,
          lightAngleDeg: pbrSettings.lightAngleDeg,
          grainIntensity: pbrSettings.grainIntensity,
          fuzzIntensity: pbrFuzzIntensity,
          lightShadowIntensity: activeCoverLightMapIntensity,
          isDark,
          engineMode: pbrCoverEngine,
          maxResolution: pbrTextureResolution,
        });
      }
      if (cancelled) return;

      const activeRes = customPairUrl
        ? { url: customPairUrl }
        : synthesizePbrCoverTexture({
            cover: activeCoverType,
            lightAngleDeg: pbrSettings.lightAngleDeg,
            grainIntensity: pbrSettings.grainIntensity,
            fuzzIntensity: pbrFuzzIntensity,
            isDark,
            engineMode: pbrCoverEngine,
          });
      const bgRes =
        companionCoverType === activeCoverType
          ? activeRes
          : synthesizePbrCoverTexture({
              cover: companionCoverType,
              lightAngleDeg: pbrSettings.lightAngleDeg,
              grainIntensity: pbrSettings.grainIntensity,
              fuzzIntensity: pbrFuzzIntensity,
              isDark,
              engineMode: pbrCoverEngine,
            });
      const frameRes =
        !customPairUrl && activeCoverType === 'dark_leather'
          ? activeRes
          : synthesizePbrCoverTexture({
              cover: 'dark_leather',
              lightAngleDeg: pbrSettings.lightAngleDeg,
              grainIntensity: pbrSettings.grainIntensity,
              fuzzIntensity: pbrFuzzIntensity,
              isDark,
              engineMode: pbrCoverEngine,
            });
      if (!cancelled) {
        setPbrCoverUrls({
          active: activeRes.url || undefined,
          bg: bgRes.url || undefined,
          timelineFrame: frameRes.url || undefined,
          customPairActive: Boolean(customPairUrl),
        });
      }
    };
    const timer = window.setTimeout(() => {
      void run().catch(error => { if (!cancelled) console.warn('Legacy paper texture generation:', error); });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeCoverType,
    activeCoverColorImg,
    activeCoverLightMapImg,
    activeCoverLightMapIntensity,
    companionCoverType,
    pbrSettings.lightAngleDeg,
    pbrSettings.grainIntensity,
    pbrFuzzIntensity,
    pbrCoverEngine,
    pbrTextureResolution,
    isDark,
    live3D,
    timelineFolded,
  ]);

  const calendarDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const handleCalendarDragStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    calendarDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: calendarOffset.x,
      origY: calendarOffset.y,
    };
  };

  const handleCalendarDragMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = calendarDragRef.current;
    if (!st) return;
    setCalendarOffset({
      x: Math.max(-11.5, Math.min(11.5, st.origX + ((e.clientX - st.startX) / window.innerWidth) * 100)),
      y: Math.max(-6.5, Math.min(16.5, st.origY + ((e.clientY - st.startY) / window.innerHeight) * 100)),
    });
  };

  const handleCalendarDragEnd = () => {
    calendarDragRef.current = null;
  };

  const studioShowcaseProject: ProjectPlan = useMemo(
    () => ({
      id: 'studio_showcase_design',
      name: 'استوديو التصميم',
      description: 'من الفكرة إلى الأثر',
      recurrence: 'daily',
      durationDays: 7,
      dailyHours: 3,
      isComplete: false,
      isActivated: true,
      startDate: selectedDateStr,
      endDate: addDaysToIso(selectedDateStr, 6),
      colorTheme: 'cream',
      tasks: [],
      notebook: {
        cover: 'cowhide',
        paperStyle: 'ruled',
        deskBg: 'taupe',
        coverTitle: 'استوديو التصميم',
        coverSubtitle: 'من الفكرة إلى الأثر',
        activeSpreadIndex: 0,
        defaultStartHour: 1,
        patternScalePct: 100,
        frameWidthPx: 8,
        sideGlowPct: 35,
        shadowSoftnessPx: 26,
        shadowSpreadPx: 6,
        plateStyle: 'classic_lined',
        plateOffsetPct: 50,
        plateCentered: true,
        paperTintHex: '#FAF7F0',
        spreads: [
          {
            id: 'sp_studio_showcase_1',
            dateStr: selectedDateStr,
            title: 'استوديو التصميم — اليوم ١',
            rightHtml: '',
            leftHtml: '',
            leftPhotos: [],
            rightPhotos: [],
            leftStickers: [],
            rightStickers: [],
            hashtags: ['#توثيق', '#تصميم'],
            stickies: [],
            bookmarked: false,
          },
        ],
        timelineEntriesByDate: {},
      },
    }),
    [selectedDateStr]
  );

  const effectiveProject = selectedProject || studioShowcaseProject;
  const [selectedDeskBook, setSelectedDeskBook] = useState<string | null>(null);
  const bookProject = projects.find(project => project.id === state.deskBookProjectIds?.[selectedDeskBook ?? '']);
  const deskBookTitle = (state.deskBooks ?? DEFAULT_DESK_BOOKS).find(book => book.id === selectedDeskBook)?.title;
  const notebookCalendarItems = useMemo(() => {
    const indexed = new Map<string, CalendarNotebookEvent[]>();
    for (const project of projects) {
      for (const [date, entries] of Object.entries(project.notebook?.timelineEntriesByDate ?? {})) {
        if (!entries.length) continue;
        indexed.set(date, [...(indexed.get(date) ?? []), ...entries.map(entry => ({
          ...entry, projectId: project.id, projectName: project.name,
        }))]);
      }
    }
    return indexed;
  }, [projects]);

  const selectCalendarDate = (date: string) => {
    setSelectedDateStr(date);
    if (previewOpen) {
      const [year, month] = date.split('-').map(Number);
      setViewYear(year);
      setViewMonth(month - 1);
      setBinderSection('daily');
    }
  };

  const linkDeskBook = (projectId: string, name: string, deadline: string) => {
    if (!selectedDeskBook || !onUpdateState) return;
    const id = projectId || `proj_${crypto.randomUUID()}`;
    const bookId = selectedDeskBook;
    onUpdateState(prev => {
      const list = prev.projects ?? [];
      const project = list.find(item => item.id === projectId);
      if (projectId && !project) return prev;
      const startDate = project?.startDate ?? selectedDateStr;
      if (deadline && deadline < startDate) return prev;
      const durationDays = deadline
        ? Math.round((Date.parse(deadline) - Date.parse(startDate)) / 86400000) + 1
        : project?.durationDays ?? 1;
      const linked: ProjectPlan = {
        ...(project ?? { id, name, recurrence: 'daily', tasks: [], isComplete: false }),
        durationDays,
        ...(deadline ? { startDate, endDate: deadline, isActivated: true } : {}),
      };
      return {
        ...prev,
        deskBookProjectIds: { ...prev.deskBookProjectIds, [bookId]: id },
        projects: project ? list.map(item => item.id === id ? linked : item) : [...list, linked],
      };
    });
    setSelectedProjectId(id);
  };

  const addDeskBookItem = ({ kind, title, date, time }: BookScheduleItem) => {
    if (!selectedDeskBook || !bookProject || !onUpdateState) return;
    const bookId = selectedDeskBook;
    const projectId = bookProject.id;
    const id = crypto.randomUUID();
    const [hourNum, startMinute] = time.split(':').map(Number);
    const projectTaskId = kind === 'task' ? `task_${id}` : undefined;
    onUpdateState(prev => ({
      ...prev,
      projects: (prev.projects ?? []).map(project => {
        if (project.id !== projectId) return project;
        const notebook = project.notebook ?? createDefaultNotebookForProject(project, date);
        const byDate = notebook.timelineEntriesByDate ?? {};
        const entries = [...(byDate[date] ?? []), {
          id: `tl_${id}`, deskBookId: bookId, projectTaskId, title, hourNum, startMinute,
          hourLabel: time.replace(/\d/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]),
          durationHours: Math.min(1, (1440 - hourNum * 60 - startMinute) / 60),
          visibility: 'only_me' as const,
        }];
        const tasks = projectTaskId ? [...project.tasks, {
          id: projectTaskId, projectId, title, taskType: 'text' as const, dueDate: date,
          dailyTarget: 1, totalProjectTarget: 1, completedCount: 0, isDone: false,
        }] : project.tasks;
        return { ...project, tasks, notebook: { ...notebook, timelineEntriesByDate: { ...byDate, [date]: entries } } };
      }),
    }));
    setSelectedProjectId(projectId);
    setSelectedDateStr(date);
    const [year, month] = date.split('-').map(Number);
    setViewYear(year);
    setViewMonth(month - 1);
  };

  const openBookSection = (plans: boolean) => {
    setDeskPageHalf(0);
    setNotebookIsClosed(false);
    setNotebookPlansOpen(plans);
    setBinderSection('pages');
  };

  const handleUpdateProjectNotebook = (projectId: string, notebook: ProjectNotebookData) => {
    if (!onUpdateState) return;
    onUpdateState((prev) => {
      const exists = (prev.projects || []).some((proj) => proj.id === projectId);
      if (!exists && projectId === studioShowcaseProject.id) {
        return {
          ...prev,
          projects: [{ ...studioShowcaseProject, notebook }, ...(prev.projects || [])],
        };
      }
      return {
        ...prev,
        projects: (prev.projects || []).map((proj) =>
          proj.id === projectId ? { ...proj, notebook } : proj
        ),
      };
    });
    if (projectId === studioShowcaseProject.id && !selectedProject) {
      setSelectedProjectId(studioShowcaseProject.id);
    }
  };

  const activeNotebook: ProjectNotebookData = useMemo(() => {
    if (effectiveProject.notebook && effectiveProject.notebook.spreads?.length > 0) {
      return effectiveProject.notebook;
    }
    return createDefaultNotebookForProject(effectiveProject, selectedDateStr);
  }, [effectiveProject, selectedDateStr]);

  const deskNotebook = useMemo(() => previewOpen ? {
    ...activeNotebook,
    spreads: bookWritingSpreads(activeNotebook, effectiveProject.id),
  } : activeNotebook, [previewOpen, activeNotebook, effectiveProject.id]);
  const deskProject = useMemo(() => previewOpen ? { ...effectiveProject, notebook: deskNotebook } : effectiveProject,
    [previewOpen, effectiveProject, deskNotebook]);

  /** Patch the notebook of the project open NOW, on top of its latest saved copy (not this render's copy):
   *  two quick edits, or one that lands after a picture finishes loading, must not undo each other. */
  const handlePatchActiveNotebook = (patch: Partial<ProjectNotebookData>) => {
    if (!onUpdateState) return;
    const projectId = effectiveProject.id;
    const notebookOf = (proj: ProjectPlan) =>
      proj.notebook && proj.notebook.spreads?.length > 0 ? proj.notebook : createDefaultNotebookForProject(proj, selectedDateStr);
    onUpdateState((prev) => {
      const list = prev.projects || [];
      const proj = list.find((p) => p.id === projectId);
      if (!proj) {
        if (projectId !== studioShowcaseProject.id) return prev;
        return { ...prev, projects: [{ ...studioShowcaseProject, notebook: { ...notebookOf(studioShowcaseProject), ...patch } }, ...list] };
      }
      return { ...prev, projects: list.map((p) => (p.id === projectId ? { ...p, notebook: { ...notebookOf(p), ...patch } } : p)) };
    });
    if (projectId === studioShowcaseProject.id && !selectedProject) setSelectedProjectId(studioShowcaseProject.id);
  };

  const handleApplyAtelierPreset = (preset: SavedAtelierPreset) => {
    const kind = preset.kind || 'full';
    if (kind === 'stickers') {
      // the saved stickers are laid on the open spread (new copies, the page's writing untouched)
      const nb = activeNotebook;
      const idx = nb.activeSpreadIndex ?? 0;
      const fresh = (list: NotebookPageSticker[] = []) =>
        list.map((st, i) => ({ ...st, id: `${st.id}_${Date.now().toString(36)}${i}` }));
      const spreads = (nb.spreads || []).map((sp, i) =>
        i === idx
          ? {
              ...sp,
              leftStickers: [...(sp.leftStickers || []), ...fresh(preset.stickers?.left)],
              rightStickers: [...(sp.rightStickers || []), ...fresh(preset.stickers?.right)],
            }
          : sp
      );
      handlePatchActiveNotebook({ spreads });
      return;
    }
    if (kind === 'notebook' || kind === 'page') {
      // only that part's look; everything else stays as it is
      const target = kind === 'page' ? 'paper' : 'cover';
      const layers = preset.calPrefs as Partial<CalendarStylePreferences>;
      const alpha = { ...(calPrefs.alphaOverlays || {}) } as Record<string, unknown>;
      const pats = { ...(calPrefs.patternOverlays || {}) } as Record<string, 'lines' | 'dots' | 'grid'>;
      delete alpha[target];
      delete pats[target];
      const la = (layers.alphaOverlays as Record<string, unknown> | undefined)?.[target];
      const lp = layers.patternOverlays?.[target];
      if (la) alpha[target] = la;
      if (lp) pats[target] = lp;
      updateCalPrefs({ alphaOverlays: alpha as CalendarStylePreferences['alphaOverlays'], patternOverlays: pats });
      if (preset.notebookStyle) handlePatchActiveNotebook(preset.notebookStyle);
      return;
    }
    const preservedPresets = calPrefs.savedAtelierPresets || [];
    updateCalPrefs({
      ...DEFAULT_CAL_PREFS,
      ...preset.calPrefs,
      savedAtelierPresets: preservedPresets,
    });
    if (preset.notebookStyle) {
      handlePatchActiveNotebook(preset.notebookStyle);
    }
  };

  const handleApplyCoverToAllBooks = (patch: Partial<ProjectNotebookData>) => {
    if (!onUpdateState) return;
    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((proj) => {
        const baseNb =
          proj.notebook && proj.notebook.spreads?.length > 0
            ? proj.notebook
            : createDefaultNotebookForProject(proj, selectedDateStr);
        return { ...proj, notebook: { ...baseNb, ...patch } };
      }),
    }));
  };

  const handleAddPhotoToNotebook = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const spreads = activeNotebook.spreads || [];
      const idx = Math.max(
        0,
        Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0)
      );
      const newPhoto: NotebookPagePhoto = {
        id: `nph_${Date.now()}`,
        dataUrl,
        caption: selectedDateFormatted,
      };
      const nextSpreads = spreads.map((sp, i) => {
        if (i !== idx) return sp;
        return notebookActiveSide === 'right'
          ? { ...sp, rightPhotos: [...(sp.rightPhotos || []), newPhoto] }
          : { ...sp, leftPhotos: [...(sp.leftPhotos || []), newPhoto] };
      });
      handlePatchActiveNotebook({ spreads: nextSpreads });
      playPaperRustleSound(notebookSoundOn);
    };
    reader.readAsDataURL(file);
  };

  const handleAddStickerToNotebook = (imageDataUrl: string, title?: string) => {
    const spreads = activeNotebook.spreads || [];
    const idx = Math.max(
      0,
      Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0)
    );
    const curSp = spreads[idx];
    const existingCount =
      notebookActiveSide === 'right'
        ? curSp?.rightStickers?.length || 0
        : curSp?.leftStickers?.length || 0;
    const newStk: NotebookPageSticker = {
      id: `nstk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      imageDataUrl,
      title,
      xPct: Math.min(72, 16 + (existingCount % 3) * 22),
      yPct: Math.min(72, 14 + Math.floor(existingCount / 3) * 24),
      widthPx: 66,
      rotationDeg: existingCount % 2 === 0 ? -4 : 5,
    };
    const nextSpreads = spreads.map((sp, i) => {
      if (i !== idx) return sp;
      return notebookActiveSide === 'right'
        ? { ...sp, rightStickers: [...(sp.rightStickers || []), newStk] }
        : { ...sp, leftStickers: [...(sp.leftStickers || []), newStk] };
    });
    handlePatchActiveNotebook({ spreads: nextSpreads });
    playPaperRustleSound(notebookSoundOn);
  };

  const handleAddStickyNoteToNotebook = () => {
    const spreads = activeNotebook.spreads || [];
    const idx = Math.max(
      0,
      Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0)
    );
    const curStickies = spreads[idx]?.stickies || [];
    const colors: NotebookStickyNote['color'][] = ['yellow', 'pink', 'mint', 'blue'];
    const newNote: NotebookStickyNote = {
      id: `note_${Date.now()}`,
      side: notebookActiveSide,
      text: 'ملاحظة سريعة...',
      color: colors[curStickies.length % colors.length],
      x: 18 + (curStickies.length % 3) * 18,
      y: 22 + (curStickies.length % 2) * 32,
    };
    const nextSpreads = spreads.map((sp, i) =>
      i === idx ? { ...sp, stickies: [...(sp.stickies || []), newNote] } : sp
    );
    handlePatchActiveNotebook({ spreads: nextSpreads });
    playPaperRustleSound(notebookSoundOn);
  };

  /** Open the notebook if it is closed (a dial button that works on a page needs it open). */
  const openNotebookNow = () => {
    if (notebookIsClosed) setNotebookIsClosed(false);
  };

  /** «نص»: an empty text box, from nothing, at a random place on the open page. */
  const addPlainTextBox = (at?: { x: number; y: number }) => {
    openNotebookNow();
    // dropped on an open page: the box lands exactly there
    const pageEl = at ? (document.elementsFromPoint(at.x, at.y).find((el) => el.hasAttribute('data-nb-page')) as HTMLElement | undefined) : undefined;
    const pr = pageEl?.getBoundingClientRect();
    const spreads = activeNotebook.spreads || [];
    const idx = Math.max(0, Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0));
    const box: NotebookStickyNote = {
      id: `note_${Date.now()}`,
      side: pageEl ? (pageEl.getAttribute('data-nb-page') === 'left' ? 'left' : 'right') : notebookActiveSide,
      text: '',
      color: 'plain',
      x: pr && at ? Math.max(4, Math.round(at.x - pr.left - 40)) : 24 + Math.round(Math.random() * 200),
      y: pr && at ? Math.max(4, Math.round(at.y - pr.top - 12)) : 24 + Math.round(Math.random() * 230),
    };
    handlePatchActiveNotebook({
      spreads: spreads.map((sp, i) => (i === idx ? { ...sp, stickies: [...(sp.stickies || []), box] } : sp)),
    });
  };

  /** A brush number was pressed: take that brush and start drawing; pressing the one in hand stops. */
  const pickBrush = (k: PenKind) => {
    openNotebookNow();
    if (notebookActiveTool === 'draw' && penKind === k) {
      setNotebookActiveTool('type');
      return;
    }
    setPenKind(k);
    setPenKindState(k);
    setNotebookActiveTool('draw');
  };

  // The top bar's sahifa sections: + مذكرة, + Stickers, + صور, + نص
  const sahifaBarRef = useRef<(a: SahifaBarAction) => void>(() => {});
  sahifaBarRef.current = (a) => {
    if (a !== 'stickers' && notebookIsClosed) setNotebookIsClosed(false);
    if (a === 'note') handleAddStickyNoteToNotebook();
    else if (a === 'images') nbPhotoInputRef.current?.click();
    else {
      setStickerTargetRecipientUid(undefined);
      setShowStickerLibraryModal(true);
    }
  };
  useEffect(() => {
    const onAction = (e: Event) => sahifaBarRef.current((e as CustomEvent<SahifaBarAction>).detail);
    window.addEventListener(SAHIFA_ACTION_EVENT, onAction);
    return () => window.removeEventListener(SAHIFA_ACTION_EVENT, onAction);
  }, []);

  const handleToggleBookmarkInNotebook = () => {
    const spreads = activeNotebook.spreads || [];
    const idx = Math.max(
      0,
      Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0)
    );
    const nextSpreads = spreads.map((sp, i) =>
      i === idx ? { ...sp, bookmarked: !sp.bookmarked } : sp
    );
    handlePatchActiveNotebook({ spreads: nextSpreads });
  };

  const handleSwitchSpreadInNotebook = (nextIdx: number) => {
    const spreads = deskNotebook.spreads || [];
    const safeIdx = Math.max(0, Math.min(Math.max(0, spreads.length - 1), nextIdx));
    playPaperRustleSound(notebookSoundOn);
    handlePatchActiveNotebook({ ...(previewOpen && spreads.length > activeNotebook.spreads.length ? { spreads } : {}), activeSpreadIndex: safeIdx });
  };

  const writingSpread = deskNotebook.activeSpreadIndex ?? 0;
  const savedPage = writingSpread * 2 + 1;
  const readingSavedPages = !notebookPlansOpen && savedPage > BOOK_SECTION_PAGES;
  const deskPage = notebookPlansOpen
    ? BOOK_SECTION_PAGES + deskPlansSpread * 2 + 1
    : savedPage;
  const deskPageCount = readingSavedPages ? deskNotebook.spreads.length * 2 : BOOK_PAGE_COUNT;
  const lastWritingSpread = deskNotebook.spreads[BOOK_WRITING_SPREADS - 1];
  const hasSavedLeftPage = Boolean(lastWritingSpread && (
    lastWritingSpread.leftHtml || lastWritingSpread.leftDrawing || lastWritingSpread.leftPhotos?.length ||
    lastWritingSpread.leftStickers?.length || lastWritingSpread.stickies?.some(note => note.side === 'left')
  ));
  const savedStart = hasSavedLeftPage ? BOOK_SECTION_PAGES + 1 : BOOK_SECTION_PAGES + 2;
  const showSavedPages = !readingSavedPages && deskPage + 1 === BOOK_SECTION_PAGES &&
    (hasSavedLeftPage || deskNotebook.spreads.length > BOOK_WRITING_SPREADS);

  const setDeskWritingPage = (page: number) => {
    const spread = Math.floor((page - 1) / 2);
    setDeskPageHalf(page % 2 === 0 ? 1 : 0);
    if (spread !== writingSpread) handleSwitchSpreadInNotebook(spread);
    else playPaperRustleSound(notebookSoundOn);
  };

  const turnDeskPage = (direction: -1 | 1) => {
    const next = deskPage + direction * 2;
    if (next < 1 || next > deskPageCount) return;
    if (readingSavedPages) {
      setDeskWritingPage(next < savedStart ? BOOK_SECTION_PAGES - 1 : next);
      return;
    }
    const plans = next > BOOK_SECTION_PAGES;
    setNotebookPlansOpen(plans);
    if (!plans) {
      setDeskWritingPage(next);
      return;
    }
    const sectionIndex = next - BOOK_SECTION_PAGES - 1;
    setDeskPlansSpread(Math.floor(sectionIndex / 2));
    setDeskPageHalf(sectionIndex % 2 === 0 ? 0 : 1);
    playPaperRustleSound(notebookSoundOn);
  };

  const handleAddNewSpreadInNotebook = () => {
    const spreads = activeNotebook.spreads || [];
    if (previewOpen) {
      if ((deskNotebook.activeSpreadIndex ?? 0) < BOOK_WRITING_SPREADS - 1) handleSwitchSpreadInNotebook((deskNotebook.activeSpreadIndex ?? 0) + 1);
      return;
    }
    if ((spreads.length + 1) * 2 > MAX_NOTEBOOK_PAGES) {
      window.alert(`الدفتر الواحد ما يتجاوز ${MAX_NOTEBOOK_PAGES} صفحة. ابدئي دفتر جديد.`);
      return;
    }
    const nextNumber = spreads.length + 1;
    const newSpread = {
      id: `sp_${effectiveProject.id}_${Date.now()}`,
      dateStr: selectedDateStr,
      title: `${effectiveProject.name} — اليوم ${nextNumber}`,
      rightHtml: '',
      leftHtml: '',
      leftPhotos: [],
      rightPhotos: [],
      leftStickers: [],
      rightStickers: [],
      hashtags: ['#توثيق'],
      stickies: [],
      bookmarked: false,
    };
    const nextSpreads = [...spreads, newSpread];
    playPaperRustleSound(notebookSoundOn);
    handlePatchActiveNotebook({
      spreads: nextSpreads,
      activeSpreadIndex: nextSpreads.length - 1,
    });
  };

  const handleAddHashtagInNotebook = (rawTag: string) => {
    const trimmed = rawTag.trim();
    if (!trimmed) return;
    const tag = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    const spreads = activeNotebook.spreads || [];
    const idx = Math.max(
      0,
      Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0)
    );
    const curTags = spreads[idx]?.hashtags || [];
    if (curTags.includes(tag)) return;
    const nextSpreads = spreads.map((sp, i) =>
      i === idx ? { ...sp, hashtags: [...curTags, tag] } : sp
    );
    handlePatchActiveNotebook({ spreads: nextSpreads });
  };

  const handleRemoveHashtagInNotebook = (tag: string) => {
    const spreads = activeNotebook.spreads || [];
    const idx = Math.max(
      0,
      Math.min(Math.max(0, spreads.length - 1), activeNotebook.activeSpreadIndex ?? 0)
    );
    const nextSpreads = spreads.map((sp, i) =>
      i === idx ? { ...sp, hashtags: (sp.hashtags || []).filter((t) => t !== tag) } : sp
    );
    handlePatchActiveNotebook({ spreads: nextSpreads });
  };

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim() || !onUpdateState) return;

    const projectId = `proj_${Date.now()}`;
    const safeDuration = Math.max(1, Math.min(365, planDurationDays || 1));
    const safeDailyHours = Math.max(1, Math.min(16, planDailyHours || 3));
    const parsedTags: string[] = Array.from(
      new Set<string>(
        planHashtagsInput
          .split(/[\s,،]+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => (t.startsWith('#') ? t : `#${t}`))
      )
    );

    const tasks: ProjectTask[] = planDraftTasks.map((dt, idx) => {
      const daily = Math.max(1, dt.dailyTarget || 1);
      return {
        id: `${projectId}_t${idx + 1}`,
        projectId,
        title: dt.title.trim() || `مهمة ${idx + 1}`,
        taskType: dt.taskType,
        dailyTarget: daily,
        totalProjectTarget: daily * safeDuration,
        completedCount: 0,
        isDone: false,
      };
    });

    const startDate = planActivateImmediately ? selectedDateStr : undefined;
    const endDate = startDate ? addDaysToIso(startDate, safeDuration - 1) : undefined;

    const newProject: ProjectPlan = {
      id: projectId,
      name: planName.trim(),
      description: `${safeDailyHours} ساعات يومياً · ${safeDuration} أيام`,
      recurrence: planRecurrence,
      durationDays: safeDuration,
      dailyHours: safeDailyHours,
      startDate,
      endDate,
      isComplete: false,
      isActivated: planActivateImmediately,
      colorTheme: planColorTheme,
      tasks,
      notebook: {
        cover: planCoverType,
        paperStyle: planPaperStyle,
        deskBg: 'taupe',
        coverTitle: planName.trim(),
        coverSubtitle: `${safeDailyHours} ساعات يومياً · ${safeDuration} أيام`,
        activeSpreadIndex: 0,
        defaultStartHour: 9,
        spreads: [
          {
            id: `sp_${projectId}_1`,
            dateStr: selectedDateStr,
            title: `${planName.trim()} — اليوم 1`,
            rightHtml: '',
            leftHtml: '',
            leftPhotos: [],
            rightPhotos: [],
            leftStickers: [],
            rightStickers: [],
            hashtags: parsedTags.length > 0 ? parsedTags : ['#توثيق'],
            stickies: [],
            bookmarked: true,
          },
        ],
        timelineEntriesByDate: {},
      },
    };

    onUpdateState((prev) => ({
      ...prev,
      projects: [newProject, ...(prev.projects || [])],
    }));

    setSelectedProjectId(projectId);
    setPlanName('');
    setPlanDurationDays(7);
    setPlanDailyHours(3);
    setPlanDraftTasks([
      { tempId: `t_${Date.now()}`, title: 'توثيق وإنجاز يومي', taskType: 'text', dailyTarget: 3 },
    ]);
    setShowNewPlanModal(false);
  };

  const calendarGridDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthLastDate = new Date(viewYear, viewMonth, 0).getDate();

    const buildCell = (d: Date, inCurrentMonth: boolean) => {
      const ds = toIsoDate(d);
      const daySess = sessionsByDate.get(ds) || [];
      const plansOnDay = activeProjects.filter((p) => {
        if (!p.startDate) return false;
        const end = p.endDate || addDaysToIso(p.startDate, Math.max(1, p.durationDays) - 1);
        return ds >= p.startDate && ds <= end;
      });
      return {
        dateStr: ds,
        dayNum: d.getDate(),
        inCurrentMonth,
        isToday: ds === todayStr,
        sessions: daySess,
        plans: plansOnDay,
        hasAdhkar: daySess.some((s) => s.type === 'wird'),
        totalMinutes: Math.round(
          daySess.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / 60
        ),
      };
    };

    const cells: ReturnType<typeof buildCell>[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      cells.push(buildCell(new Date(viewYear, viewMonth - 1, prevMonthLastDate - i), false));
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(buildCell(new Date(viewYear, viewMonth, day), true));
    }

    const targetCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < targetCells) {
      cells.push(buildCell(new Date(viewYear, viewMonth + 1, nextDay++), false));
    }

    return cells;
  }, [viewYear, viewMonth, sessionsByDate, activeProjects, todayStr]);

  const yearlyMonths = useMemo(() => {
    return Array.from({ length: 12 }, (_, mIdx) => {
      const monthStr = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}`;
      const dt = new Date(viewYear, mIdx, 1);
      const firstWeekday = dt.getDay();
      const label = dt.toLocaleDateString('ar-EG', { month: 'long' });
      const daysInM = new Date(viewYear, mIdx + 1, 0).getDate();
      const activeDaySet = new Set<string>();
      let sessionCount = 0;
      let totalMins = 0;
      sessions.forEach((s) => {
        if (s.date && s.date.startsWith(monthStr)) {
          activeDaySet.add(s.date);
          sessionCount += 1;
          totalMins += Math.round((s.durationSeconds || 0) / 60);
        }
      });
      const monthStart = `${monthStr}-01`;
      const monthEnd = `${monthStr}-${String(daysInM).padStart(2, '0')}`;
      const monthPlans = activeProjects.filter((p) => {
        if (!p.startDate) return false;
        const end = p.endDate || addDaysToIso(p.startDate, Math.max(1, p.durationDays) - 1);
        return p.startDate <= monthEnd && end >= monthStart;
      });
      const days = Array.from({ length: daysInM }, (_, dIdx) => {
        const dayNum = dIdx + 1;
        const dateStr = `${monthStr}-${String(dayNum).padStart(2, '0')}`;
        const hasPlan = monthPlans.some((p) => {
          if (!p.startDate) return false;
          const end = p.endDate || addDaysToIso(p.startDate, Math.max(1, p.durationDays) - 1);
          return dateStr >= p.startDate && dateStr <= end;
        });
        return {
          dayNum,
          dateStr,
          isToday: dateStr === todayStr,
          isSelected: dateStr === selectedDateStr,
          hasActivity: activeDaySet.has(dateStr),
          hasPlan,
        };
      });
      return {
        monthIndex: mIdx,
        firstWeekday,
        label,
        daysInM,
        days,
        activeDays: activeDaySet.size,
        sessionCount,
        totalMins,
        plansCount: monthPlans.length,
        isCurrentMonth: todayStr.startsWith(monthStr),
      };
    });
  }, [viewYear, sessions, activeProjects, todayStr, selectedDateStr]);

  const selectedDaySessions = useMemo(() => {
    return (sessionsByDate.get(selectedDateStr) || [])
      .slice()
      .sort((a, b) => a.startTime - b.startTime);
  }, [sessionsByDate, selectedDateStr]);

  const selectedDayPlans = useMemo(() => {
    return activeProjects.filter((p) => {
      if (!p.startDate) return false;
      const end = p.endDate || addDaysToIso(p.startDate, Math.max(1, p.durationDays) - 1);
      return selectedDateStr >= p.startDate && selectedDateStr <= end;
    });
  }, [activeProjects, selectedDateStr]);

  const selectedDateFormatted = useMemo(() => {
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }, [selectedDateStr]);

  const weeklyData = useMemo(() => {
    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return {
        dateStr: toIsoDate(d),
        label: d.toLocaleDateString('ar-SA', { weekday: 'short' }),
        dayNum: d.getDate(),
      };
    });

    const tracks: GanttTrack[] = [];
    activeProjects.forEach((p) => {
      const bars: GanttBar[] = [];
      let activeDays = 0;
      weekDays.forEach((wd, idx) => {
        const daySessions = sessions.filter((s) => s.date === wd.dateStr && s.planRefId === p.id);
        if (daySessions.length > 0) activeDays += 1;
        bars.push({
          id: `${p.id}_${wd.dateStr}`,
          startPct: (idx / 7) * 100 + 1.2,
          widthPct: 100 / 7 - 2.4,
          fillPct: daySessions.length > 0 ? 100 : 25,
          label: daySessions.length > 0 ? `${daySessions.length}` : undefined,
          tone: 'mint',
          page: daySessions[0]?.page,
        });
      });

      tracks.push({
        id: `wk_${p.id}`,
        title: p.name,
        meta: `${activeDays}/7 ي`,
        bars,
      });
    });

    const categories: { id: string; title: string; types: string[]; tone: GanttBar['tone'] }[] = [
      { id: 'cat_quran', title: 'تلاوة القرآن', types: ['quran'], tone: 'mint' },
      { id: 'cat_wird', title: 'الأوراد والأذكار', types: ['wird'], tone: 'lavender' },
      { id: 'cat_dhikr', title: 'المسبحة والذكر', types: ['misbaha', 'dhikr'], tone: 'blue' },
    ];

    categories.forEach((cat) => {
      const bars: GanttBar[] = [];
      let totalMins = 0;
      weekDays.forEach((wd, idx) => {
        const matched = sessions.filter(
          (s) => s.date === wd.dateStr && cat.types.includes(s.type)
        );
        const mins = Math.round(
          matched.reduce((sum, s) => sum + (s.durationSeconds || 0), 0) / 60
        );
        totalMins += mins;
        if (mins > 0) {
          bars.push({
            id: `${cat.id}_${wd.dateStr}`,
            startPct: (idx / 7) * 100 + 1.2,
            widthPct: 100 / 7 - 2.4,
            fillPct: Math.min(100, Math.max(30, Math.round((mins / 30) * 100))),
            label: `${mins}د`,
            tone: cat.tone,
            page: matched[0]?.page,
          });
        }
      });

      tracks.push({
        id: cat.id,
        title: cat.title,
        meta: `${totalMins} د`,
        bars,
      });
    });

    return { weekDays, tracks };
  }, [activeProjects, sessions]);

  const planData = useMemo(() => {
    if (!selectedProject) return { days: [], tracks: [] };
    const n = Math.max(1, selectedProject.durationDays);
    const startDt = new Date(selectedProject.startDate || todayStr);
    const days = Array.from({ length: n }, (_, i) => {
      const d = new Date(startDt);
      d.setDate(startDt.getDate() + i);
      const ds = toIsoDate(d);
      return {
        index: i + 1,
        dateStr: ds,
        isToday: ds === todayStr,
      };
    });

    const tracks: GanttTrack[] = selectedProject.tasks.map((task) => {
      const totalTarget = Math.max(1, task.totalProjectTarget || task.dailyTarget * n);
      const achievedRatio = Math.min(1, task.completedCount / totalTarget);
      const achievedDays = Math.round(achievedRatio * n);
      const pct = Math.round(achievedRatio * 100);

      return {
        id: task.id,
        title: task.title,
        meta: `${pct}%`,
        bars: [
          {
            id: `${task.id}_span`,
            startPct: 0,
            widthPct: 100,
            fillPct: Math.max(0, (achievedDays / n) * 100),
            label: `${task.completedCount} / ${totalTarget}`,
            tone: 'lavender',
          },
        ],
      };
    });

    return { days, tracks };
  }, [selectedProject, todayStr]);

  const getBarColors = (tone: GanttBar['tone']) => {
    if (tone === 'lavender') {
      return { track: '#EFE8DC', fill: '#D6C9B8', text: dk('#D6C9B8') };
    }
    if (tone === 'mint') {
      return { track: '#EAEFE4', fill: '#CBD7BE', text: dk('#CBD7BE') };
    }
    return { track: '#E8ECEE', fill: '#C9D2D8', text: dk('#C9D2D8') };
  };

  const renderGanttGrid = (
    columns: { key: string; label: string; highlight?: boolean }[],
    tracks: GanttTrack[],
    showNowLine = false
  ) => {
    const minColsWidthPx = columns.length > 12 ? columns.length * 28 : 0;
    return (
    <div dir="rtl" className="bg-transparent rounded-xl py-1 overflow-x-auto w-full">
      <div className="w-full" style={minColsWidthPx ? { minWidth: `${minColsWidthPx + 130}px` } : undefined}>
        <div className="w-full min-w-0">
          <div className="flex bg-[#EFE8D8]/70 dark:bg-[#302821]/75 rounded-xl mb-1.5 min-w-0">
            <div
              style={{ color: dk('#EFE8D8') }}
              className="w-28 sm:w-36 shrink-0 px-2 py-1.5 text-[11px] font-alexandria font-semibold dark:text-[#C9BDAD] truncate"
            >
              المسار
            </div>
            <div className="flex-1 min-w-0 flex">
              {columns.map((col) => (
                <div
                  key={col.key}
                  style={
                    col.highlight
                      ? { backgroundColor: '#EADEC9', color: dk('#EADEC9') }
                      : { color: dk('#EFE8D8') }
                  }
                  className={`flex-1 min-w-0 py-1.5 text-center text-[10px] sm:text-xs font-mono tabular-nums rounded-lg truncate ${
                    col.highlight ? 'font-bold' : 'dark:text-[#C9BDAD]'
                  }`}
                >
                  {col.label}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 relative">
            {tracks.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-70">لا توجد بيانات</div>
            ) : (
              tracks.map((track) => (
                <div
                  key={track.id}
                  style={!isDark ? { backgroundColor: '#F3EEE4', color: dk('#F3EEE4') } : undefined}
                  className="flex items-center min-h-[38px] rounded-xl dark:bg-[#2A231D] px-1 min-w-0"
                >
                  <div className="w-28 sm:w-36 shrink-0 px-1.5 py-1 flex items-center justify-between gap-1 min-w-0">
                    <span className="text-[11px] font-medium truncate">{track.title}</span>
                    <span className="text-[9.5px] font-mono tabular-nums opacity-80 shrink-0">
                      {track.meta}
                    </span>
                  </div>

                  <div className="flex-1 relative h-7 flex items-center">
                    {showNowLine && (
                      <div
                        style={{ right: `${nowPct}%`, backgroundColor: '#872818' }}
                        className="absolute top-0 bottom-0 w-0.5 z-20 pointer-events-none"
                      />
                    )}

                    {track.bars.map((bar) => {
                      const c = getBarColors(bar.tone);
                      return (
                        <div
                          key={bar.id}
                          onClick={() => {
                            if (bar.page && onJumpToPage) onJumpToPage(bar.page);
                          }}
                          style={{
                            right: `${Math.max(0, Math.min(99, bar.startPct))}%`,
                            width: `${Math.max(1.5, Math.min(100 - bar.startPct, bar.widthPct))}%`,
                            backgroundColor: c.track,
                          }}
                          title={bar.label}
                          className={`absolute h-5 rounded-md overflow-hidden flex items-center z-10 ${
                            bar.page ? 'cursor-pointer hover:opacity-85' : ''
                          }`}
                        >
                          <div
                            style={{ width: `${bar.fillPct ?? 100}%`, backgroundColor: c.fill }}
                            className="h-full transition-all"
                          />
                          {bar.label && (
                            <span
                              style={{ color: c.text }}
                              className="absolute inset-0 px-1.5 flex items-center justify-center text-[10px] font-alexandria font-bold truncate"
                            >
                              {bar.label}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
    );
  };


  // Every event square uses warm Atelier tones + adjustable text darkness relative to background
  const getSessionEventColors = (s: SessionRecord, idx: number): { bg: string; color: string } => {
    if (s.type === 'quran') return { bg: '#DFE7D6', color: dk('#DFE7D6') };
    if (s.type === 'wird') return { bg: '#E6DDD0', color: dk('#E6DDD0') };
    if (s.type === 'misbaha' || s.type === 'dhikr') {
      return idx % 2 === 0
        ? { bg: '#DCE2E6', color: dk('#DCE2E6') }
        : { bg: '#EADEC9', color: dk('#EADEC9') };
    }
    return { bg: '#EAD7CF', color: dk('#EAD7CF') };
  };

  const darkModeTextColor = `rgba(244, 239, 230, ${Math.max(0.32, Math.min(1, calDarkness + 0.18)).toFixed(2)})`;

  // Year / month / day switch, shown on the calendar card itself (same small text as before).
  const calendarScaleSwitch = (
    <div
      role="group"
      aria-label="سنة / شهر / يوم"
      onPointerDown={(e) => e.stopPropagation()}
      className="flex items-center gap-2 select-none"
    >
      {(
        [
          { id: 'yearly', label: 'سنة' },
          { id: 'monthly', label: 'شهر' },
          { id: 'daily', label: 'يوم' },
        ] as const
      ).map((item) => {
        const isActive = ganttMode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setGanttMode(item.id)}
            aria-pressed={isActive}
            style={!isDark && calPrefs.calendarTextHex ? { color: calPrefs.calendarTextHex } : undefined}
            className={`bg-transparent border-0 p-0.5 text-[11px] font-alexandria leading-none transition-opacity cursor-pointer ${
              isActive
                ? 'font-bold text-[#964112] dark:text-[#C5A572] underline underline-offset-4 decoration-[1.5px]'
                : 'font-medium text-[#7D6A54] dark:text-[#A59D90] opacity-70 hover:opacity-100'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );

  /** On the 3D desk the calendar lies open upward: the top page carries the month, the bottom page the day.
   *  The month grid is shared by the flat calendar and that top page. */
  const splitDesk = previewOpen && archive !== 'calendar' && (ganttMode === 'monthly' || ganttMode === 'daily');
  const stageMode = splitDesk ? 'daily' : ganttMode;
  const renderMonthGrid = () => {
                    const gapX = calPrefs.dayCellGapXPx ?? calPrefs.dayCellGapPx ?? 4;
                    const gapY = calPrefs.dayCellGapYPx ?? calPrefs.dayCellGapPx ?? 4;
                    const marginTop = calPrefs.dayGroupMarginTopPx ?? 4;
                    const marginBottom = calPrefs.dayGroupMarginBottomPx ?? 4;
                    const marginRight = calPrefs.dayGroupMarginRightPx ?? 0;
                    const marginLeft = calPrefs.dayGroupMarginLeftPx ?? 0;
                    const numStyle = calPrefs.calendarNumberStyle || 'radial';

                    return (
                      <div
                        className="flex flex-col flex-1 min-h-0 overflow-hidden"
                        title="مرّر لأعلى لإظهار الأيام التي يغطيها الدفتر"
                      >
                        <div
                          style={{
                            paddingTop: `${marginTop}px`,
                            paddingBottom: `${marginBottom}px`,
                            paddingRight: `${marginRight}px`,
                            paddingLeft: `${marginLeft}px`,
                          }}
                          className="flex flex-1 min-h-0 w-full min-w-0"
                        >
                          <div
                            style={{
                              width: '100%',
                              
                            }}
                            className="flex flex-col flex-1 min-h-0 min-w-0"
                          >
                            {/* Weekday Headers: SUN MON TUE WED THU FRI SAT */}
                            <div
                              style={{
                                columnGap: `${gapX}px`,
                                gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                              }}
                              className="grid mb-1 shrink-0 w-full"
                            >
                              {WEEKDAY_EN_SHORT.map((dayCode) => (
                                <div
                                  key={dayCode}
                                  style={
                                    !isDark
                                      ? { color: calPrefs.calendarTextHex || '#7D6A54' }
                                      : undefined
                                  }
                                  className="flex min-w-0 items-center justify-center overflow-visible py-1 opacity-90"
                                >
                                  <svg viewBox="0 0 180 64" width="100%" height="20" style={{overflow:"visible",display:"block"}} role="img" aria-label={dayCode}><text x="90" y="34" textAnchor="middle" dominantBaseline="central" direction="rtl" fill="currentColor" fontFamily="Free Palestine, Raqim Ghafoori, Amiri, serif" fontSize="31">{dayCode}</text></svg>
                                </div>
                              ))}
                            </div>

                            {/* Monthly Day Cells Grid — Fluid bounded columns (zero horizontal overflow) */}
                            <div
                              style={{
                                columnGap: `${gapX}px`,
                                rowGap: `${gapY}px`,
                                gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                                gridAutoRows: "minmax(0, 1fr)",
                              }}
                              className="grid flex-1 min-h-0 w-full"
                            >
                              {calendarGridDays.map((cell) => {
                                const isSelected = cell.dateStr === selectedDateStr;
                                const isDropHovered = dragOverDateStr === cell.dateStr;
                                const draggedPlan = draggedPlanId
                                  ? projects.find((p) => p.id === draggedPlanId)
                                  : null;
                                const draggedTheme = draggedPlan
                                  ? getPlanTheme(draggedPlan.colorTheme, calDarkness)
                                  : null;

                                const cellBg =
                                  isDropHovered && draggedTheme
                                    ? draggedTheme.muted
                                    : 'transparent';

                                const cellTextColor = isDark
                                  ? '#F4EFE6'
                                  : calPrefs.calendarTextHex || '#6E5F4C';
                                const accentColor = calPrefs.calendarAccentHex || '#7B6955';
                                const rawDayStr = calPrefs.calendarNumberPadded
                                  ? String(cell.dayNum).padStart(2, '0')
                                  : String(cell.dayNum);
                                const dayNumText = cell.inCurrentMonth ? toArDigits(rawDayStr) : '';

                                return (
                                  <div
                                    key={cell.dateStr}
                                    dir="rtl"
                                    data-calendar-date={cell.dateStr}
                                    aria-current={isSelected ? 'date' : undefined}
                                    tabIndex={previewOpen ? 0 : undefined}
                                    aria-label={previewOpen ? toArDigits(cell.dateStr) : undefined}
                                    onClick={() => selectCalendarDate(cell.dateStr)}
                                    onKeyDown={event => {
                                      if (previewOpen && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                                        event.preventDefault();
                                        selectCalendarDate(cell.dateStr);
                                      }
                                    }}
                                    onDoubleClick={() => {
                                      selectCalendarDate(cell.dateStr);
                                      setDayModalDateStr(cell.dateStr);
                                    }}
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      if (dragOverDateStr !== cell.dateStr) {
                                        setDragOverDateStr(cell.dateStr);
                                      }
                                    }}
                                    onDragLeave={() => {
                                      if (dragOverDateStr === cell.dateStr) {
                                        setDragOverDateStr(null);
                                      }
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      const droppedId =
                                        e.dataTransfer.getData('text/plain') || draggedPlanId;
                                      if (droppedId) {
                                        activatePlanOnDate(droppedId, cell.dateStr);
                                      }
                                      setDragOverDateStr(null);
                                    }}
                                    style={{
                                      backgroundColor: cellBg,
                                      color: cellTextColor,
                                      borderColor: isSelected
                                        ? accentColor
                                        : isDark
                                        ? '#3D3228'
                                        : '#CBC3B8',
                                      borderWidth: isSelected ? '1.5px' : '1px',
                                    }}
                                    className={`group rounded-[2px] border p-1 flex flex-col justify-between transition-all cursor-pointer overflow-hidden ${
                                      isDropHovered ? 'scale-[1.02]' : ''
                                    } ${!cell.inCurrentMonth ? 'opacity-40' : ''}`}
                                  >
                                    <div dir="ltr" className="flex items-start justify-between gap-1">
                                      {numStyle === 'radial' ? (
                                        <span
                                          style={{
                                            ...(cell.isToday
                                              ? { backgroundColor: accentColor, color: '#FAF7F0' }
                                              : {
                                                  color: isDark
                                                    ? '#EADBC8'
                                                    : calPrefs.calendarTextHex || '#3C3026',
                                                }),
                                            fontSize: `${Math.round(13 * calScale)}px`,
                                          }}
                                          className={`inline-flex items-center leading-none select-none ${
                                            cell.isToday ? 'px-1 py-0.5 rounded-[2px]' : 'px-0.5'
                                          }`}
                                        >
                                          {cell.inCurrentMonth ? (
                                            <SvgDigits value={rawDayStr} scaleMultiplier={1.08} />
                                          ) : null}
                                        </span>
                                      ) : (
                                        <span
                                          style={
                                            cell.isToday
                                              ? { backgroundColor: accentColor, color: '#FAF7F0' }
                                              : numStyle === 'daily'
                                              ? {
                                                  color: isDark
                                                    ? '#EADBC8'
                                                    : calPrefs.calendarTextHex || '#3C3026',
                                                }
                                              : { color: cellTextColor }
                                          }
                                          className={`text-[11px] font-bold leading-none tabular-nums select-none ${
                                            cell.isToday ? 'px-1 py-0.5 rounded-[2px]' : 'px-0.5'
                                          }`}
                                        >
                                          {dayNumText}
                                        </span>
                                      )}

                              <div className="flex items-center gap-0.5">
                                {(dayStickersMap.get(cell.dateStr) || [])
                                  .slice(0, 2)
                                  .map((dst) => (
                                    <img
                                      key={dst.id}
                                      src={dst.imageDataUrl}
                                      alt=""
                                      className="w-3.5 h-3.5 object-contain"
                                      title={undefined}
                                    />
                                  ))}
                                {cell.hasAdhkar && (
                                  <span
                                    title="تحصين الأذكار"
                                    style={{ backgroundColor: '#2F5D3A' }}
                                    className="w-1.5 h-1.5 rounded-full"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectCalendarDate(cell.dateStr);
                                    setDayModalDateStr(cell.dateStr);
                                  }}
                                  title="تفاصيل اليوم"
                                  style={{
                                    backgroundColor: '#FAF7F0',
                                    color: dk('#FAF7F0'),
                                  }}
                                  className="w-3.5 h-3.5 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                                >
                                  <BookOpen className="w-2 h-2" />
                                </button>
                              </div>
                            </div>

                            {isDropHovered && draggedPlan && draggedTheme && (
                              <div
                                style={{
                                  backgroundColor: draggedTheme.chip,
                                  color: draggedTheme.chipText70,
                                }}
                                className="my-0.5 px-1 py-0.5 rounded text-[9px] font-alexandria font-bold truncate text-center"
                              >
                                تفعيل {draggedPlan.durationDays} ي
                              </div>
                            )}

                            <div className="space-y-0.5 mt-0.5 min-h-0 overflow-hidden">
                              {(notebookCalendarItems.get(cell.dateStr) ?? []).slice(0, 1).map(item => (
                                <button key={item.id} type="button" className="raqim-workspace-text block max-w-full truncate rounded bg-[#e1d7c1] px-1 text-[9px] text-[#413525]"
                                  title={item.title} onClick={e => {
                                    e.stopPropagation();
                                    setSelectedProjectId(item.projectId);
                                    selectCalendarDate(cell.dateStr);
                                    setGanttMode('daily');
                                  }}>{item.title}</button>
                              ))}
                              {cell.plans.slice(0, 1).map((plan) => {
                                const pTheme = getPlanTheme(plan.colorTheme, calDarkness);
                                const miniCover = plan.notebook?.cover || 'cowhide';
                                return (
                                  <div
                                    key={plan.id}
                                    draggable
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedProjectId(plan.id);
                                      selectCalendarDate(cell.dateStr);
                                    }}
                                    onDragStart={(e) => {
                                      setDraggedPlanId(plan.id);
                                      e.dataTransfer.setData('text/plain', plan.id);
                                    }}
                                    onDragEnd={() => {
                                      setDraggedPlanId(null);
                                      setDragOverDateStr(null);
                                    }}
                                    style={{
                                      backgroundColor: pTheme.muted,
                                      color: pTheme.text70,
                                    }}
                                    className="raqim-workspace-text px-1 py-0.5 rounded text-[9px] font-bold truncate cursor-grab active:cursor-grabbing flex items-center gap-1"
                                    title={`${plan.name} (انقر لفتح الكتاب أو اسحب لنقل البداية)`}
                                  >
                                    <span
                                      className={`w-1.5 h-2 rounded-[1px] shrink-0 cover-${miniCover}`}
                                    />
                                    <span className="truncate">{plan.name}</span>
                                  </div>
                                );
                              })}

                              {cell.sessions
                                .slice(0, Math.max(0, 1 - cell.plans.length))
                                .map((s, sIdx) => {
                                  const evColors = getSessionEventColors(s, sIdx);
                                  return (
                                    <div
                                      key={s.id}
                                      style={{
                                        backgroundColor: evColors.bg,
                                        color: evColors.color,
                                      }}
                                      className="raqim-workspace-text px-1 py-0.5 rounded text-[9px] font-medium truncate"
                                      title={s.title}
                                    >
                                      {s.title}
                                    </div>
                                  );
                                })}
                            </div>
                          </div>
                        );
                      })}
                            </div>
                          </div>
                        </div>
                        
                      </div>
                    );
  };

  return (
    <div
      ref={scrollRootRef}
      style={
        {
          color: isDark ? darkModeTextColor : calPrefs.calendarTextHex || dk('#F4EFE6'),
          '--workspace-font': calPrefs.contentFontCss || calPrefs.fontFamily,
          '--cal-font-scale': String(calScale),
        } as React.CSSProperties
      }
      className="calendar-typo-scope flex-1 h-full overflow-y-auto sm:overflow-hidden overflow-x-hidden px-3 sm:pr-3 sm:pl-3 py-[20px] w-full flex flex-col"
    >
      <div ref={calendarCanvasRef} className="relative flex-1 min-h-0 flex flex-col">
        {/* Hidden File Inputs for Left Atelier Rail (zero top bar) */}
        <input
          ref={nbPhotoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleAddPhotoToNotebook(f);
            e.target.value = '';
          }}
        />
        <input
          ref={nbStickerInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => {
              if (r.result) handleAddStickerToNotebook(String(r.result), f.name);
            };
            r.readAsDataURL(f);
            e.target.value = '';
          }}
        />

      {/* Main 3-Part Workspace (dir="rtl") — exact viewport height minus 20px top & 20px bottom margins, zero page scroll */}
      <div className="relative flex flex-col sm:flex-row gap-2.5 items-stretch w-full sm:h-[calc(100vh-40px)] max-w-full min-w-0 overflow-x-clip overflow-y-visible">
        {/* 1. RIGHT RAIL: Daily Timeline Panel (strict calc(100vh - 40px) height with 20px top & bottom margins) */}
        <div
          ref={tlFrameRef}
          style={
            {
              '--tl-w': `clamp(205px, ${calPrefs.timelineWidthVw ?? 18}vw, 310px)`,
              transform: `translateX(${calPrefs.timelineOffsetX ?? 0}px)`,
              ...tlFrame,
              ...(tlFrame && timelineFolded ? { width: 14 } : undefined),
              ...(previewOpen ? { left: 'auto', right: 0, top: 72, bottom: 76, height: 'auto', transform: 'none', width: timelineFolded ? 18 : 'min(300px, 30vw)' } : undefined),
            } as React.CSSProperties
          }
          className={`relative sm:absolute sm:right-0 sm:top-0 sm:h-full sm:z-30 w-full shrink-0 transition-[transform,width] duration-300 ease-out ${
            timelineFolded ? 'sm:w-[14px]' : 'sm:w-[var(--tl-w,235px)]'
          }`}
        >
          {/* The arrow in the middle of the board's left edge: folds the timeline board away and back */}
          <button
            type="button"
            onClick={() => setTimelineFolded((v) => !v)}
            aria-label={timelineFolded ? 'إظهار اللوح الزمني' : 'طي اللوح الزمني'}
            aria-expanded={!timelineFolded}
            title={timelineFolded ? 'إظهار اللوح الزمني' : 'طي اللوح الزمني'}
            className={`hidden sm:flex absolute ${previewOpen && timelineFolded ? 'top-0 left-0' : 'top-1/2 -translate-y-1/2 -left-[11px]'} z-[45] w-[22px] h-12 rounded-full bg-[#141311]/85 hover:bg-[#141311] text-[#F3EFE6] items-center justify-center shadow-[0_6px_14px_-6px_rgba(0,0,0,0.5)] cursor-pointer`}
          >
            {timelineFolded ? <ChevronLeftIcon className="w-3.5 h-3.5" /> : <ChevronRightIcon className="w-3.5 h-3.5" />}
          </button>
          <div
            // the board holds to the bottom of the screen (with the page's bottom margin), in full screen or not
            className={`h-full sm:flex sm:flex-col sm:justify-end transition-opacity duration-200 ${timelineFolded ? 'sm:opacity-0 sm:pointer-events-none sm:invisible' : ''}`}
            aria-hidden={timelineFolded || undefined}
          >
          {(!timelineFolded || !isSm) && <DailyGanttTimelineRail
            project={effectiveProject}
            projects={projects}
            selectedDateStr={selectedDateStr}
            selectedDateFormatted={selectedDateFormatted}
            daySessions={selectedDaySessions}
            timeConfig={timeConfig}
            isDark={isDark}
            calPrefs={calPrefs}
            pbrPhysics={pbrPhysics}
            raw4kTextureUrl={uncompressed4kTextures.timeline?.url}
            pbrFrameCoverUrl={pbrCoverUrls.timelineFrame}
            lightAngleDeg={pbrSettings.lightAngleDeg}
            syncedHourDec={syncedHourDec}
            isPlaying={timelinePlaying}
            speedMult={timelineSpeedMult}
            onTogglePlay={() => setTimelinePlaying((v) => !v)}
            onToggleSpeed={() => setTimelineSpeedMult((s) => (s === 1 ? 8 : 1))}
            onSnapToNow={() => {
              setTimelinePlaying(false);
              const d = new Date();
              setSyncedHourDec(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600);
            }}
            onSelectProject={(pid) => setSelectedProjectId(pid)}
            onUpdateProjectNotebook={handleUpdateProjectNotebook}
            onOpenManualEntry={onOpenManualEntry}
          />}
          </div>
        </div>

        {/* 2. CENTER-LEFT STAGE: Studio Desk Board extended flush to the left edge */}
        <div className="relative flex-1 min-w-0 flex flex-col sm:block">
          <div
            data-material-surface="workspace"
            className={`w-full rounded-xl p-2.5 min-h-[540px] sm:min-h-0 relative ${
              camOn ? 'min-h-[540px] h-[calc(100dvh-40px)] p-0 sm:fixed sm:inset-0 sm:z-0 sm:h-screen sm:rounded-none sm:p-0' : 'sm:rounded-xl sm:p-4 sm:h-[calc(100vh-40px)]'
            } ${
              ganttMode === 'plans_tool' ? 'overflow-y-auto sm:overflow-hidden' : 'overflow-hidden'
            } ${
              isDark
                ? 'bg-[#141311] border border-[#2C2A26] sm:border-l-0'
                : 'bg-[#f5f1e7] sm:border-l-0'
            }`}
          >

          {/* Drag the empty desk sideways to reach its other part (the three desk books) */}
          <DeskPan
            previewCover={previewCover}
            previewSection={binderSection}
            onPreviewChange={open => {
              setPreviewOpen(open);
              setCalendarHovered(false);
              if (open) {
                setBinderSection('plans');
                setPreviewTimelineFolded(true);
                if (ganttMode === 'plan' || ganttMode === 'plans_tool') setGanttMode('monthly');
              }
            }}
            previewContent={{
              typography: {contentFontCss:calPrefs.contentFontCss,contentFontSizePx:calPrefs.contentFontSizePx,contentLineHeightPx:calPrefs.contentLineHeightPx,contentTextOffsetPx:calPrefs.contentTextOffsetPx},
              renderedSpread: binderSection === 'pages',
              notebook: { page: deskPage, count: deskPageCount, closed: binderSection === 'cover' },
              onNotebookClosed: closed => {
                setNotebookIsClosed(closed);
                setBinderSection(closed ? 'cover' : 'plans');
              },
              onBinderOpen: () => setBinderSection(section => section === 'cover' || section === 'pages' ? 'plans' : section),
              onNotebookPlans: () => openBookSection(true),
              onNotebookPages: () => openBookSection(false),
              books: state.deskBooks?.length ? state.deskBooks : DEFAULT_DESK_BOOKS,
              onPage: turnDeskPage,
              onBookChange: onUpdateState ? book => onUpdateState(previous => ({
                ...previous,
                deskBooks: (previous.deskBooks?.length ? previous.deskBooks : DEFAULT_DESK_BOOKS)
                  .map(item => item.id === book.id ? book : item),
              })) : undefined,
            }}
            onBookOptions={onUpdateState ? setSelectedDeskBook : undefined}
            enabled={camOn}
            archive={archive}
            onCloseArchive={()=>setArchive(null)}
          >

          {ganttMode !== 'plans_tool' && (
            <>
              {/* Layer 1 — Fixed Calendar Card (Daily / Weekly / Monthly / Yearly / Plan all share this exact spot & unified cardstock background) */}
              {splitDesk && (
                <div
                  data-desk-projected="calendar-top"
                  data-desk-dark-paper={isDark ? 'true' : undefined}
                  data-material-surface="calendar_paper"
                  dir="ltr"
                  aria-label="تقويم الشهر"
                  className="calendar-backdrop-panel desk-calendar-top absolute rounded-[4px] p-2.5 sm:p-3.5 flex flex-col overflow-hidden"
                >
                  <div className="flex items-baseline gap-2 mb-1.5 shrink-0" dir="rtl">
                    <h2 style={!isDark ? { color: calPrefs.calendarTextHex || '#7D6A54' } : undefined}
                      className="text-base sm:text-lg font-alexandria font-bold text-[#7D6A54] dark:text-[#EAD8BC]">{monthOnlyLabel}</h2>
                    <span style={!isDark ? { color: calPrefs.calendarTextHex || '#7D6A54', fontSize: '12px' } : { fontSize: '12px' }}
                      className="inline-flex items-center leading-none">
                      {(calPrefs.calendarNumberStyle || 'radial') === 'radial' ? <SvgDigits value={viewYear} scaleMultiplier={1.05} /> : <span className="font-mono">{toArDigits(viewYear)}</span>}
                    </span>
                  </div>
                  {renderMonthGrid()}
                </div>
              )}
              <div
                ref={(n) => {
                  (deskStageRef as React.MutableRefObject<HTMLDivElement | null>).current = n;
                  calFrameRef(n);
                }}
                data-desk-projected="calendar"
                data-desk-dark-paper={isDark ? 'true' : undefined}
                data-desk-project-plan={ganttMode === 'plan' ? 'true' : undefined}
                data-material-surface="calendar_paper"
                dir="ltr"
                onMouseEnter={() => { if (!previewOpen) setCalendarHovered(true); }}
                onMouseLeave={() => setCalendarHovered(false)}
                style={
                  {
                    '--cal-x': `${calendarOffset.x + (calendarShiftLeft ? -3.5 : 0)}vw`,
                    '--cal-y': `${calendarOffset.y}vh`,
                    ...calFrame,
                    boxShadow: pbrPhysics.calendarShadow,
                  } as React.CSSProperties
                }
                className={`${
                  ganttMode === 'plan'
                    ? 'sm:absolute sm:top-3 sm:bottom-3 sm:right-3 sm:left-12 sm:z-20'
                    : 'desk-calendar-stage z-10'
                } calendar-backdrop-panel rounded-[4px] p-2.5 sm:p-3.5 relative flex flex-col overflow-hidden transition-transform duration-200`}
              >
                {/* Monthly Stickers Anchored Inside Calendar Stage (Strictly Behind Open Book z-20) */}
                {visibleStickers.map((st) => {
                  const isSel = isEditingStickers && activeStickerId === st.id;
                  const isPinned = Boolean(st.locked);
                  return (
                    <div
                      key={st.id}
                      style={{
                        left: `${Math.max(0, Math.min(92, st.xPct))}%`,
                        top: `${Math.max(0, st.yPx)}px`,
                        width: `${st.widthPx}px`,
                        transform: `rotate(${st.rotationDeg}deg)`,
                      }}
                      onPointerDown={(e) => {
                        if (!isEditingStickers || isPinned) return;
                        e.stopPropagation();
                        setActiveStickerId(st.id);
                        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                        stickerDragRef.current = {
                          id: st.id,
                          mode: 'move',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origXPct: st.xPct,
                          origYPx: st.yPx,
                          origWidthPx: st.widthPx,
                        };
                      }}
                      onPointerMove={(e) => {
                        const drag = stickerDragRef.current;
                        const stageEl = deskStageRef.current;
                        if (!drag || drag.id !== st.id || isPinned || !stageEl) return;
                        const stageRect = stageEl.getBoundingClientRect();
                        const stageW = Math.max(200, stageRect.width);
                        const maxYPx = Math.max(80, Math.round(stageEl.clientHeight - 36));
                        if (drag.mode === 'move') {
                          const dxPct = ((e.clientX - drag.startClientX) / stageW) * 100;
                          const dyPx = e.clientY - drag.startClientY;
                          const nextXPct = Math.max(0, Math.min(92, +(drag.origXPct + dxPct).toFixed(2)));
                          const nextYPx = Math.max(0, Math.min(maxYPx, Math.round(drag.origYPx + dyPx)));
                          setStickers((prev) =>
                            prev.map((item) =>
                              item.id === st.id ? { ...item, xPct: nextXPct, yPx: nextYPx } : item
                            )
                          );
                        } else {
                          const delta = e.clientX - drag.startClientX;
                          const nextW = Math.max(40, Math.min(280, Math.round(drag.origWidthPx + delta)));
                          setStickers((prev) =>
                            prev.map((item) => (item.id === st.id ? { ...item, widthPx: nextW } : item))
                          );
                        }
                      }}
                      onPointerUp={() => {
                        stickerDragRef.current = null;
                      }}
                      className={`absolute z-20 select-none ${
                        isEditingStickers
                          ? isPinned
                            ? 'pointer-events-auto cursor-default'
                            : 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                          : 'pointer-events-none'
                      }`}
                    >
                      {isEditingStickers && (
                        <div
                          onPointerDown={(e) => e.stopPropagation()}
                          className="absolute -top-7 right-0 flex items-center gap-0.5 bg-[#FFFFFF]/95 dark:bg-[#1D1C24]/95 rounded-lg px-1 py-0.5 shadow-md z-30"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSticker(st);
                              setShowStickerModal(true);
                            }}
                            className="w-5 h-5 rounded flex items-center justify-center hover:bg-[#EEEEF0] dark:hover:bg-[#282631] cursor-pointer"
                            title="تعديل الصورة والإطار"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                          {!isPinned && (
                            <button
                              type="button"
                              onClick={() =>
                                setStickers((prev) =>
                                  prev.map((item) =>
                                    item.id === st.id
                                      ? { ...item, rotationDeg: (item.rotationDeg + 15) % 360 }
                                      : item
                                  )
                                )
                              }
                              className="w-5 h-5 rounded flex items-center justify-center hover:bg-[#EEEEF0] dark:hover:bg-[#282631] cursor-pointer"
                              title="تدوير"
                            >
                              <RotateCw className="w-2.5 h-2.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              stickerDragRef.current = null;
                              setStickers((prev) =>
                                prev.map((item) =>
                                  item.id === st.id ? { ...item, locked: !item.locked } : item
                                )
                              );
                              setActiveStickerId(st.id);
                            }}
                            className={`h-5 px-1.5 rounded flex items-center gap-0.5 cursor-pointer text-[9px] font-alexandria ${
                              isPinned
                                ? 'bg-[#E4EFEA] text-[#283B33] font-bold'
                                : 'hover:bg-[#E4EFEA] text-[#49494A] dark:text-[#C9C3D8]'
                            }`}
                            title={isPinned ? 'إلغاء تقييد الستكر' : 'تقييد الستكر'}
                          >
                            {isPinned ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setStickers((prev) => prev.filter((item) => item.id !== st.id))}
                            className="w-5 h-5 rounded flex items-center justify-center hover:bg-[#F6ECEE] text-[#8E4C57] cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      )}
                      <div
                        style={{
                          ...(st.hasFrame && st.frameShape !== 'contour'
                            ? {
                                borderStyle: 'solid',
                                borderWidth: `${st.frameWidth}px`,
                                borderColor: st.frameColor,
                                borderRadius: st.frameShape === 'circle' ? '9999px' : '16px',
                                overflow: 'hidden',
                              }
                            : {}),
                          ...(isEditingStickers
                            ? {
                                boxShadow: isPinned
                                  ? '0 0 0 1.5px rgba(51, 168, 103, 0.7)'
                                  : isSel
                                  ? '0 0 0 2px rgba(105, 95, 145, 0.85)'
                                  : '0 0 0 1px rgba(150, 140, 180, 0.45)',
                              }
                            : {}),
                        }}
                        className="w-full"
                      >
                        <img
                          src={st.imageDataUrl}
                          alt=""
                          draggable={false}
                          className={`w-full h-auto block ${
                            st.hasFrame && st.frameShape === 'circle'
                              ? 'aspect-square object-cover'
                              : 'object-contain'
                          }`}
                        />
                      </div>
                      {isEditingStickers && !isPinned && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setActiveStickerId(st.id);
                            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                            stickerDragRef.current = {
                              id: st.id,
                              mode: 'resize',
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origXPct: st.xPct,
                              origYPx: st.yPx,
                              origWidthPx: st.widthPx,
                            };
                          }}
                          style={{ backgroundColor: '#E6E2F0', color: dk('#E6E2F0') }}
                          className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full shadow flex items-center justify-center cursor-nwse-resize text-[9px] font-bold"
                          title="سحب لتغيير الحجم"
                        >
                          ↔
                        </div>
                      )}
                    </div>
                  );
                })}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                >
                {/* ورق التقويم: لون واحد من الكلاس فقط، بلا خامات ولا طبقات */}
                </div>

                <div data-desk-calendar-content data-desk-turn-sheet={previewOpen ? '' : undefined} className="relative z-10 flex flex-col flex-1 min-h-0">
                  {/* Daily mode has no title row: the year / month / day switch sits alone at the top */}
                  {stageMode === 'daily' && (
                    <div className="flex justify-end mb-1.5 shrink-0">{calendarScaleSwitch}</div>
                  )}
                  {/* Calendar Card Title (Hidden in Daily mode so only Year, Month, and Day appear) */}
                  {stageMode !== 'daily' && (
                    <div
                      onPointerDown={handleCalendarDragStart}
                      onPointerMove={handleCalendarDragMove}
                      onPointerUp={handleCalendarDragEnd}
                      onPointerCancel={handleCalendarDragEnd}
                      title="اسحب لتحريك التقويم على المكتب"
                      className="flex items-center justify-between gap-2 mb-1.5 shrink-0 cursor-grab active:cursor-grabbing select-none touch-none"
                    >
                      <div className="flex items-baseline gap-2">
                        <h2
                          style={
                            !isDark
                              ? { color: calPrefs.calendarTextHex || '#7D6A54' }
                              : undefined
                          }
                          className="text-base sm:text-lg font-alexandria font-bold text-[#7D6A54] dark:text-[#EAD8BC]"
                        >
                          {ganttMode === 'yearly'
                            ? 'التقويم السنوي'
                            : ganttMode === 'weekly'
                            ? 'التقويم الأسبوعي'
                            : ganttMode === 'plan'
                            ? selectedProject?.name || 'عرض الخطة'
                            : monthOnlyLabel}
                        </h2>
                        <span
                          style={
                            !isDark
                              ? { color: calPrefs.calendarTextHex || '#7D6A54', fontSize: '12px' }
                              : { fontSize: '12px' }
                          }
                          className="inline-flex items-center leading-none"
                        >
                          {(calPrefs.calendarNumberStyle || 'radial') === 'radial' ? (
                            <SvgDigits value={viewYear} scaleMultiplier={1.05} />
                          ) : (
                            <span className="font-mono">{toArDigits(viewYear)}</span>
                          )}
                        </span>
                      </div>
                      {calendarScaleSwitch}
                    </div>
                  )}

                  {/* Independent Day Squares Group (Monthly Mode) */}
                  {stageMode === 'monthly' && renderMonthGrid()}

                  {/* Daily Mode inside the exact same fixed calendar stage with one unified background */}
                  {stageMode === 'daily' && (
                    <div dir="rtl" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
                      {previewOpen && (
                        <div className="mx-auto max-w-[42rem] px-2" style={{ color: calPrefs.calendarTextHex || undefined }}>
                          <CalendarDayText date={selectedDateFormatted}
                            entries={notebookCalendarItems.get(selectedDateStr) ?? []}
                            formatHour={formatNotebookEventHour}
                            onStepDay={offset => selectCalendarDate(addDaysToIso(selectedDateStr, offset))} />
                        </div>
                      )}
                      <DailyCircleView
                        selectedDateStr={selectedDateStr}
                        selectedDateFormatted={selectedDateFormatted}
                        sessions={sessions}
                        projects={projects}
                        activeProjects={activeProjects}
                        independentTasks={state.independentTasks || []}
                        timeConfig={timeConfig}
                        currentDecimalHour={currentDecimalHour}
                        isToday={selectedDateStr === todayStr}
                        isDarkTheme={isDark}
                        externalDrawerOpen={dailyDrawerOpen}
                        externalOffMin={dailyOffMin}
                        onChangeExternalOffMin={setDailyOffMin}
                        onJumpToPage={onJumpToPage}
                        onOpenManualEntry={onOpenManualEntry}
                        onOpenCitySettings={
                          onNavigateOutputsTab ? () => onNavigateOutputsTab('goals') : undefined
                        }
                        onHeaderPointerDown={handleCalendarDragStart}
                        onHeaderPointerMove={handleCalendarDragMove}
                        onHeaderPointerUp={handleCalendarDragEnd}
                        onHeaderPointerCancel={handleCalendarDragEnd}
                      />
                    </div>
                  )}

                  {/* Weekly Mode inside the exact same fixed calendar stage */}
                  {ganttMode === 'weekly' && (
                    <div dir="rtl" className="flex-1 min-h-0 overflow-y-auto">
                      {renderGanttGrid(
                        weeklyData.weekDays.map((wd) => ({
                          key: wd.dateStr,
                          label: `${wd.label} ${wd.dayNum}`,
                          highlight: wd.dateStr === todayStr,
                        })),
                        weeklyData.tracks
                      )}
                    </div>
                  )}

                  {/* Plan Mode — displays the entire Plan card cleanly without overlap */}
                  {ganttMode === 'plan' && (
                    <div dir="rtl" className="flex-1 min-h-0 overflow-y-auto space-y-3">
                      {projects.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-[#C7B9A8]/45 dark:border-[#3E332A]/70">
                          {projects.map((p) => {
                            const isAct = p.id === selectedProject?.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelectedProjectId(p.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-alexandria transition-colors cursor-pointer border ${
                                  isAct
                                    ? 'bg-[#1A1917] text-[#FAF9F6] border-[#1A1917] dark:bg-[#C5A572] dark:text-[#141311] dark:border-[#C5A572] font-bold'
                                    : 'bg-transparent border-[#C7B9A8]/65 dark:border-[#3E332A] hover:border-[#7C5832]'
                                }`}
                              >
                                {p.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {selectedProject ? (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                            <div className="flex flex-wrap items-center gap-2 opacity-80 font-alexandria">
                              <span>{selectedProject.recurrence === 'daily' ? 'يومي' : 'أسبوعي'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{selectedProject.durationDays} يوم</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{selectedProject.tasks.length} مهام</span>
                              {selectedProject.startDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {selectedProject.startDate}
                                    {selectedProject.endDate ? ` ← ${selectedProject.endDate}` : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          {renderGanttGrid(
                            planData.days.map((d) => ({
                              key: d.dateStr,
                              label: `${d.index}`,
                              highlight: d.isToday,
                            })),
                            planData.tracks
                          )}
                        </div>
                      ) : (
                        <div className="rounded-xl p-6 text-center text-xs opacity-70">
                          لا توجد خطط
                        </div>
                      )}
                    </div>
                  )}

                  {/* Yearly Mode: Sharp-Edged Square Grid (0px border-radius) Containing Individual Square Day Cells */}
                  {ganttMode === 'yearly' && (
                    <div dir="rtl" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-0.5">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {yearlyMonths.map((m) => (
                          <div
                            key={m.monthIndex}
                            className={`rounded-none aspect-square p-2 border bg-transparent flex flex-col justify-between gap-1 ${
                              m.isCurrentMonth
                                ? 'border-[#7C5832] dark:border-[#C5A572]'
                                : 'border-[#C7B9A8]/75 dark:border-[#3E332A]'
                            }`}
                          >
                            {/* Month Header */}
                            <button
                              type="button"
                              onClick={() => {
                                setViewMonth(m.monthIndex);
                                setGanttMode('monthly');
                              }}
                              className="w-full flex items-center justify-between gap-1 text-right cursor-pointer hover:opacity-80 pb-1 border-b border-[#C7B9A8]/45 dark:border-[#3E332A]/70 shrink-0"
                            >
                              <span className="text-[10.5px] font-alexandria font-bold truncate">
                                {m.label}
                              </span>
                              <span className="text-[8.5px] font-mono tabular-nums opacity-70 shrink-0">
                                {toArDigits(viewYear)}
                              </span>
                            </button>

                            {/* 7-Column Weekday Micro Strip */}
                            <div className="grid grid-cols-7 gap-[2px] text-center text-[7.5px] font-alexandria opacity-55 select-none shrink-0">
                              {['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map((wd) => (
                                <span key={wd}>{wd}</span>
                              ))}
                            </div>

                            {/* Individual Sharp-Edged Square Day Cells (0px border-radius) */}
                            <div className="grid grid-cols-7 gap-[2px] flex-1 content-start">
                              {Array.from({ length: m.firstWeekday }).map((_, blankIdx) => (
                                <div
                                  key={`b_${m.monthIndex}_${blankIdx}`}
                                  aria-hidden="true"
                                  className="aspect-square rounded-none"
                                />
                              ))}
                              {m.days.map((d) => (
                                <button
                                  key={d.dateStr}
                                  type="button"
                                  onClick={() => {
                                    setViewMonth(m.monthIndex);
                                    selectCalendarDate(d.dateStr);
                                    setGanttMode('monthly');
                                  }}
                                  title={`${d.dayNum} ${m.label} ${viewYear}`}
                                  className={`aspect-square rounded-none border flex items-center justify-center text-[8px] font-mono tabular-nums leading-none transition-colors cursor-pointer bg-transparent ${
                                    d.isToday
                                      ? 'border-[#964112] dark:border-[#D4AF5A] text-[#964112] dark:text-[#D4AF5A] font-bold'
                                      : d.isSelected
                                      ? 'border-[#1A1917] dark:border-[#F3EFE6] font-bold'
                                      : d.hasActivity || d.hasPlan
                                      ? 'border-[#8B6F47]/80 dark:border-[#C5A572]/70 font-semibold'
                                      : 'border-[#C7B9A8]/55 dark:border-[#3E332A]/75 hover:border-[#7C5832]/80'
                                  }`}
                                >
                                  {toArDigits(d.dayNum)}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {previewOpen && !splitDesk && (ganttMode === 'monthly' || ganttMode === 'daily') && (
                    <DeskPageGrip direction={ganttMode === 'monthly' ? 'up' : 'down'}
                      className={`desk-calendar-turn ${ganttMode === 'monthly' ? 'bottom-0' : 'top-0'}`}
                      label={ganttMode === 'monthly' ? 'اسحب لأعلى لفتح تقويم اليوم' : 'اسحب لأسفل للعودة إلى الشهر'}
                      onTurn={() => setGanttMode(ganttMode === 'monthly' ? 'daily' : 'monthly')}>
                      {ganttMode === 'monthly' ? '↑ تقويم اليوم' : '↓ تقويم الشهر'}
                    </DeskPageGrip>
                  )}
                </div>
              </div>

              {/* Open Book & Back Cover mounted across Daily / Weekly / Monthly / Yearly (hidden in full Plan card view so nothing overlaps) */}
              {ganttMode !== 'plan' && live3D && binderSection === 'pages' && (
                <ProjectNotebookView
                  projectedBook={previewOpen}
                  deskPagination={previewOpen ? {
                    page: deskPage, count: deskPageCount, side: deskPageHalf === 0 ? 'right' : 'left',
                    plansSpread: deskPlansSpread, onTurn: turnDeskPage,
                    onJump: () => setDeskPageHalf(0),
                    onOpenSaved: showSavedPages ? () => setDeskWritingPage(savedStart) : undefined,
                  } : undefined}
                  project={deskProject}
                  staggeredProjects={projects.filter((p) => p.id !== effectiveProject.id)}
                  selectedDateStr={selectedDateStr}
                  selectedDateFormatted={selectedDateFormatted}
                  isDark={isDark}
                  activeTool={notebookActiveTool}
                  activeSide={notebookActiveSide}
                  isClosedCover={notebookIsClosed || calendarHovered}
                  hoverClosed={calendarHovered && !notebookIsClosed}
                  soundOn={notebookSoundOn}
                  textDir={notebookTextDir}
                  desktopPositioned
                  notebookLowered={notebookLowered}
                  pbrPhysics={pbrPhysics}
                  uncompressed4kTextures={uncompressed4kTextures}
                  pbrCoverUrl={pbrCoverUrls.active}
                  bgPbrCoverUrl={pbrCoverUrls.bg}
                  coverPbrPairActive={Boolean(pbrCoverUrls.customPairActive)}
                  pbrTextureResolution={pbrTextureResolution}
                  alphaOverlays={calPrefs.alphaOverlays}
                  lightAngleDeg={pbrSettings.lightAngleDeg}
                  roughnessIntensity={pbrSettings.grainIntensity}
                  onSelectSide={setNotebookActiveSide}
                  onSetClosedCover={setNotebookIsClosed}
                  onSelectProject={(pid) => setSelectedProjectId(pid)}
                  onUpdateProjectNotebook={handleUpdateProjectNotebook}
                  onOpenNewBookModal={() => setShowNewPlanModal(true)}
                  appState={state}
                  onUpdateAppState={onUpdateState || (() => {})}
                  isPlansOpen={notebookPlansOpen}
                  onSetPlansOpen={open => {
                    if (previewOpen) setDeskPageHalf(0);
                    setNotebookPlansOpen(open);
                  }}
                  plansSubTab={plansToolSubTab}
                  onChangePlansSubTab={setPlansToolSubTab}
                  syncedHourDec={syncedHourDec}
                  calPrefs={calPrefs}
                  onUpdateCalPrefs={updateCalPrefs}
                />
              )}
            </>
          )}
          {previewOpen && binderSection !== 'pages' && (
            <DeskBinderPage
              typography={calPrefs}
              section={binderSection}
              onSection={setBinderSection}
              onNotebookPlans={() => openBookSection(true)}
              onOpenPages={() => openBookSection(false)}
              plans={projects.length ? projects : [effectiveProject]}
              activePlan={effectiveProject.id}
              onPlan={setSelectedProjectId}
              date={selectedDateFormatted}
              onStepDay={offset => selectCalendarDate(addDaysToIso(selectedDateStr, offset))}
              events={activeNotebook.timelineEntriesByDate?.[selectedDateStr] ?? []}
              formatHour={formatNotebookEventHour}
            />
          )}
          </DeskPan>
          {/* The sahifa's round dials — they stay put while the desk slides, and shrink to small
              round buttons in the corner while the far part of the desk (the books) is shown */}
          {ganttMode !== 'plans_tool' && ganttMode !== 'plan' && !visitStickers && (
            <>
            {materialsFolderAt && (
              <MaterialsFolder
                anchor={materialsFolderAt}
                onClose={() => setMaterialsFolderAt(null)}
                userCovers={calPrefs.userCoverLibrary}
                onAddUserCover={(f) =>
                  void compressPicture(f).then((url) =>
                    updateCalPrefs({
                      userCoverLibrary: [{ id: `u_${Date.now().toString(36)}`, url }, ...(calPrefs.userCoverLibrary || [])].slice(
                        0,
                        USER_LIBRARY_MAX
                      ),
                    })
                  )
                }
              />
            )}
            {!visitStickers && (
              <SahifaAddBar
                renderAdditions={close => <React.Suspense fallback={<div className="fixed inset-0 z-[90] grid place-items-center bg-[#ece6dc] text-sm">جارٍ فتح تصميم الكتب…</div>}><BookDesignerPage onClose={close} /></React.Suspense>}
                topView
                onAgenda={() => setShowNewPlanModal(true)}
                onEvent={() => window.dispatchEvent(new CustomEvent('raqim:add-task'))}
                onBookmark={(anchor) => requestRibbonsPanel(anchor)}
                onText={(at) => addPlainTextBox(at)}
                onNote={() => sahifaBarRef.current('note')}
                onImage={() => sahifaBarRef.current('images')}
                onSticker={() => sahifaBarRef.current('stickers')}
                activeBrush={notebookActiveTool === 'draw' && !notebookIsClosed ? penKind : null}
                erasing={notebookActiveTool === 'eraser' && !notebookIsClosed}
                onPickBrush={pickBrush}
                onEraser={() => {
                  openNotebookNow();
                  setNotebookActiveTool(notebookActiveTool === 'eraser' ? 'type' : 'eraser');
                }}
              />
            )}
            {libraryAt && (
              <LibraryPanel anchor={libraryAt} onClose={() => setLibraryAt(null)} looks={calPrefs.savedAtelierPresets || []} />
            )}
            {/* the element dial: every part of the sahifa that wears a material, one icon each —
                it opens while the mouse is over it and each icon opens that element's editor */}
            <div className="hidden sm:block absolute top-[60px] left-[56px] z-[35]">
              <ElementsDial
                onPick={{
                  threads: (anchor) => requestMaterials({ action: 'panel', focus: 'thread', anchor }),
                  cover: (anchor) => requestMaterials({ action: 'panel', focus: 'cover', anchor }),
                  paper: (anchor) => requestMaterials({ action: 'panel', focus: 'paper', anchor }),
                  ribbon: (anchor) => requestMaterials({ action: 'panel', focus: 'ribbon', anchor }),
                  calendar: (anchor) => requestMaterials({ action: 'panel', focus: 'calendar', anchor }),
                  pad: (anchor) => requestMaterials({ action: 'panel', focus: 'pad', anchor }),
                  table: (anchor) => requestMaterials({ action: 'panel', focus: 'table', anchor }),
                  board: (anchor) => requestMaterials({ action: 'panel', focus: 'board', anchor }),
                  stickers: (anchor) => requestMaterials({ action: 'panel', focus: 'sticker', anchor }),
                  pin: (anchor) => requestMaterials({ action: 'panel', focus: 'pin', anchor }),
                  wall: (anchor) => requestMaterials({ action: 'panel', focus: 'wall', anchor }),
                }}
              />
            </div>
            </>
          )}

          {ganttMode === 'plans_tool' && (
            <div dir="rtl" className="relative z-10 h-full w-full rounded-2xl overflow-hidden flex flex-col">
              <PlansManagementView
                state={state}
                onUpdateState={onUpdateState || (() => {})}
                controlledSubTab={plansToolSubTab}
                onChangeControlledSubTab={setPlansToolSubTab}
              />
            </div>
          )}
          </div>

          {/* 3. FAR-LEFT SAHIFAH EDITING TOOLBAR (exact viewport height minus 20px top & 20px bottom margins) */}
          <PageRail label="أدوات مسطور" className="py-1.5">
            <DialRailButtons
              atFar={false}
              showShelf={false}
              shelved={!!state.deskBooksShelved}
              onToggleShelf={() => onUpdateState?.((prev) => ({ ...prev, deskBooksShelved: !prev.deskBooksShelved }))}
            />
            <AtelierLeftRail
          live3D={live3D}
          projects={projects}
          selectedProject={effectiveProject}
          notebook={activeNotebook}
          calPrefs={calPrefs}
          selectedDateFormatted={selectedDateFormatted}
          monthLabel={monthLabel}
          ganttMode={ganttMode}
          isDark={isDark}
          activeTool={notebookActiveTool}
          activeSide={notebookActiveSide}
          isClosedCover={notebookIsClosed}
          notebookLowered={notebookLowered}
          calendarShiftLeft={calendarShiftLeft}
          isEditingStickers={isEditingStickers}
          calendarStickersCount={stickers.length}
          cityLabel={timeConfig.city}
          soundOn={notebookSoundOn}
          textDir={notebookTextDir}
          isBookmarked={Boolean(
            activeNotebook?.spreads?.[
              Math.max(
                0,
                Math.min(
                  Math.max(0, (activeNotebook?.spreads?.length || 1) - 1),
                  activeNotebook?.activeSpreadIndex ?? 0
                )
              )
            ]?.bookmarked
          )}
          libraryStickers={libraryStickers}
          builtinStamps={BUILTIN_ATELIER_STAMPS}
          onChangeGanttMode={setGanttMode}
          onPrevMonth={() =>
            ganttMode === 'yearly' ? setViewYear((y) => y - 1) : handlePrevMonth()
          }
          onNextMonth={() =>
            ganttMode === 'yearly' ? setViewYear((y) => y + 1) : handleNextMonth()
          }
          onJumpToday={() => {
            const d = new Date();
            setViewYear(d.getFullYear());
            setViewMonth(d.getMonth());
            setSelectedDateStr(todayStr);
          }}
          dailyDrawerOpen={dailyDrawerOpen}
          onToggleDailyDrawer={() => setDailyDrawerOpen((v) => !v)}
          dailyOffMin={dailyOffMin}
          onChangeDailyOffMin={setDailyOffMin}
          plansToolSubTab={plansToolSubTab}
          onChangePlansToolSubTab={setPlansToolSubTab}
          onToggleNotebookLowered={() => setNotebookLowered((v) => !v)}
          onToggleCalendarShiftLeft={() => setCalendarShiftLeft((v) => !v)}
          onResetDeskPositions={() => {
            setCalendarOffset({ x: 0, y: 0 });
            setCalendarShiftLeft(false);
            setNotebookLowered(false);
          }}
          onSelectSide={setNotebookActiveSide}
          onSwitchSpread={handleSwitchSpreadInNotebook}
          onAddNewSpread={handleAddNewSpreadInNotebook}
          onAddHashtag={handleAddHashtagInNotebook}
          onRemoveHashtag={handleRemoveHashtagInNotebook}
          onSelectProject={(pid) => setSelectedProjectId(pid)}
          onUpdateNotebook={handlePatchActiveNotebook}
          onApplyCoverToAllBooks={handleApplyCoverToAllBooks}
          onApplyAtelierPreset={handleApplyAtelierPreset}
          onUpdateCalPrefs={updateCalPrefs}
          onResetCalPrefs={() =>
            updateCalPrefs({
              ...DEFAULT_CAL_PREFS,
              savedAtelierPresets: calPrefs.savedAtelierPresets,
            })
          }
          onChangeTool={setNotebookActiveTool}
          onToggleClosedCover={() => {
            playPaperRustleSound(notebookSoundOn);
            setNotebookIsClosed((v) => !v);
          }}
          onToggleSound={() => setNotebookSoundOn((v) => !v)}
          onToggleTextDir={() =>
            setNotebookTextDir((d) => (d === 'rtl' ? 'ltr' : 'rtl'))
          }
          onTriggerAddPhoto={() => nbPhotoInputRef.current?.click()}
          onAddSticker={handleAddStickerToNotebook}
          onTriggerStickerUpload={() => nbStickerInputRef.current?.click()}
          onAddStickyNote={handleAddStickyNoteToNotebook}
          onToggleBookmark={handleToggleBookmarkInNotebook}
          onOpenNewBookModal={() => setShowNewPlanModal(true)}
          onOpenFreeStickerModal={() => {
            setEditingSticker(null);
            setShowStickerModal(true);
          }}
          onOpenCalendarStickerLibrary={() => {
            setStickerTargetRecipientUid(undefined);
            setShowStickerLibraryModal(true);
          }}
          onToggleEditCalendarStickers={() => {
            setIsEditingStickers((v) => !v);
            setActiveStickerId(null);
          }}
          onOpenArchiveModal={onOpenArchiveModal}
          onOpenManualEntry={
            onOpenManualEntry ? () => onOpenManualEntry(selectedDateStr) : undefined
          }
          onOpenCitySettings={
            onNavigateOutputsTab ? () => onNavigateOutputsTab('goals') : undefined
          }
          onNavigateOutputsTab={onNavigateOutputsTab}
          pbrPhysics={pbrPhysics}
          uncompressed4kTextures={uncompressed4kTextures}
          onLoad4kTexture={handleLoad4kTexture}
          onClear4kTexture={handleClear4kTexture}
            />
          </PageRail>
        </div>
      </div>

      {/* PERSISTENT PAGE-ANCHORED STICKERS OVERLAY ON NON-MONTHLY VIEWS */}
      {ganttMode !== 'monthly' && visibleStickers.map((st) => {
        const isSel = isEditingStickers && activeStickerId === st.id;
        const isPinned = Boolean(st.locked);
        return (
          <div
            key={st.id}
            style={{
              left: `${Math.max(0, Math.min(94, st.xPct))}%`,
              top: `${Math.max(0, st.yPx)}px`,
              width: `${st.widthPx}px`,
              transform: `rotate(${st.rotationDeg}deg)`,
            }}
            onPointerDown={(e) => {
              if (!isEditingStickers || isPinned) return;
              e.stopPropagation();
              setActiveStickerId(st.id);
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              stickerDragRef.current = {
                id: st.id,
                mode: 'move',
                startClientX: e.clientX,
                startClientY: e.clientY,
                origXPct: st.xPct,
                origYPx: st.yPx,
                origWidthPx: st.widthPx,
              };
            }}
            onPointerMove={(e) => {
              const drag = stickerDragRef.current;
              if (!drag || drag.id !== st.id || isPinned || !calendarCanvasRef.current) return;
              const canvasEl = calendarCanvasRef.current;
              const canvasRect = canvasEl.getBoundingClientRect();
              const canvasW = Math.max(240, canvasRect.width);
              const maxYPx = Math.max(120, Math.round(canvasEl.scrollHeight - 40));
              if (drag.mode === 'move') {
                const dxPct = ((e.clientX - drag.startClientX) / canvasW) * 100;
                const dyPx = e.clientY - drag.startClientY;
                const nextXPct = Math.max(0, Math.min(94, +(drag.origXPct + dxPct).toFixed(2)));
                const nextYPx = Math.max(0, Math.min(maxYPx, Math.round(drag.origYPx + dyPx)));
                setStickers((prev) =>
                  prev.map((item) =>
                    item.id === st.id ? { ...item, xPct: nextXPct, yPx: nextYPx } : item
                  )
                );
              } else {
                const delta = e.clientX - drag.startClientX;
                const nextW = Math.max(48, Math.min(360, Math.round(drag.origWidthPx + delta)));
                setStickers((prev) =>
                  prev.map((item) => (item.id === st.id ? { ...item, widthPx: nextW } : item))
                );
              }
            }}
            onPointerUp={() => {
              stickerDragRef.current = null;
            }}
            className={`absolute z-20 select-none ${
              isEditingStickers
                ? isPinned
                  ? 'pointer-events-auto cursor-default'
                  : 'pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                : 'pointer-events-none'
            }`}
          >
            {/* Floating Mini Controls When Editing Stickers */}
            {isEditingStickers && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute -top-7 right-0 flex items-center gap-0.5 bg-[#FFFFFF]/95 dark:bg-[#1D1C24]/95 rounded-lg px-1 py-0.5 shadow-md z-30"
              >
                <button
                  type="button"
                  onClick={() => {
                    setEditingSticker(st);
                    setShowStickerModal(true);
                  }}
                  className="w-5 h-5 rounded flex items-center justify-center hover:bg-[#EEEEF0] dark:hover:bg-[#282631] cursor-pointer"
                  title="تعديل الصورة والإطار"
                >
                  <Pencil className="w-2.5 h-2.5" />
                </button>
                {!isPinned && (
                  <button
                    type="button"
                    onClick={() =>
                      setStickers((prev) =>
                        prev.map((item) =>
                          item.id === st.id
                            ? { ...item, rotationDeg: (item.rotationDeg + 15) % 360 }
                            : item
                        )
                      )
                    }
                    className="w-5 h-5 rounded flex items-center justify-center hover:bg-[#EEEEF0] dark:hover:bg-[#282631] cursor-pointer"
                    title="تدوير"
                  >
                    <RotateCw className="w-2.5 h-2.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stickerDragRef.current = null;
                    setStickers((prev) =>
                      prev.map((item) =>
                        item.id === st.id ? { ...item, locked: !item.locked } : item
                      )
                    );
                    setActiveStickerId(st.id);
                  }}
                  className={`h-5 px-1.5 rounded flex items-center gap-0.5 cursor-pointer text-[9px] font-alexandria ${
                    isPinned
                      ? 'bg-[#E4EFEA] text-[#283B33] font-bold'
                      : 'hover:bg-[#E4EFEA] text-[#49494A] dark:text-[#C9C3D8]'
                  }`}
                  title={isPinned ? 'إلغاء تقييد الستكر' : 'تقييد الستكر'}
                >
                  {isPinned ? (
                    <>
                      <Lock className="w-2.5 h-2.5" />
                      <span>مقيد</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-2.5 h-2.5" />
                      <span>تقييد</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setStickers((prev) => prev.filter((item) => item.id !== st.id))}
                  className="w-5 h-5 rounded flex items-center justify-center hover:bg-[#F6ECEE] text-[#8E4C57] cursor-pointer"
                  title="حذف"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              </div>
            )}

            {/* Sticker Image (with optional rounded/circle frame or baked contour outline) */}
            <div
              style={{
                ...(st.hasFrame && st.frameShape !== 'contour'
                  ? {
                      borderStyle: 'solid',
                      borderWidth: `${st.frameWidth}px`,
                      borderColor: st.frameColor,
                      borderRadius: st.frameShape === 'circle' ? '9999px' : '16px',
                      overflow: 'hidden',
                    }
                  : {}),
                ...(isEditingStickers
                  ? {
                      boxShadow: isPinned
                        ? '0 0 0 1.5px rgba(51, 168, 103, 0.7)'
                        : isSel
                        ? '0 0 0 2px rgba(105, 95, 145, 0.85)'
                        : '0 0 0 1px rgba(150, 140, 180, 0.45)',
                    }
                  : {}),
              }}
              className="w-full"
            >
              <img
                src={st.imageDataUrl}
                alt=""
                draggable={false}
                className={`w-full h-auto block ${
                  st.hasFrame && st.frameShape === 'circle'
                    ? 'aspect-square object-cover'
                    : 'object-contain'
                }`}
              />
            </div>

            {/* Bottom-Left Resize Grip in Edit Mode (disabled when pinned) */}
            {isEditingStickers && !isPinned && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setActiveStickerId(st.id);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  stickerDragRef.current = {
                    id: st.id,
                    mode: 'resize',
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origXPct: st.xPct,
                    origYPx: st.yPx,
                    origWidthPx: st.widthPx,
                  };
                }}
                style={{ backgroundColor: '#E6E2F0', color: dk('#E6E2F0') }}
                className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full shadow flex items-center justify-center cursor-nwse-resize text-[9px] font-bold"
                title="سحب لتغيير الحجم"
              >
                ↔
              </div>
            )}
          </div>
        );
      })}
      </div>

      <StickerStudioModal
        isOpen={showStickerModal}
        isDark={isDark}
        currentTabLabel={ganttTabLabelMap[ganttMode]}
        currentScope={ganttMode}
        editingSticker={editingSticker}
        onClose={() => {
          setShowStickerModal(false);
          setEditingSticker(null);
        }}
        onSaveSticker={handleSaveSticker}
        onSaveMultipleStickers={handleSaveMultipleStickers}
      />

      {/* PLAN / PROJECT BOOK ENTRY GATE MODAL */}
      {showNewPlanModal && (
        <div
          className="fixed inset-0 z-50 bg-[#191512]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowNewPlanModal(false)}
        >
          <div
            style={!isDark ? { color: dk('#FAF7F0') } : undefined}
            className="w-full max-w-lg bg-[#FAF7F0] dark:bg-[#241E19] border border-[#C7B9A8]/60 dark:border-[#3E332A] rounded-2xl p-4 shadow-2xl space-y-2.5 max-h-[90vh] overflow-y-auto dark:text-[#F4EFE6]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold font-alexandria">إنشاء كتاب / مشروع جديد</h2>
                <p className="text-xs opacity-75">
                  كل مشروع له غلافه وورقه وجدوله اليومي وتوثيقه بالصور والستيكرات والهاشتاقات
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewPlanModal(false)}
                className="w-6 h-6 rounded-full bg-[#EFE8D8] dark:bg-[#302821] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="space-y-2.5">
              <div>
                <label className="text-xs font-semibold opacity-80 block mb-1">
                  اسم المشروع / الكتاب
                </label>
                <input
                  type="text"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="مثال: مشروع عن بعد مع البلديات"
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#EFE8D8] dark:bg-[#302821] text-xs focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-semibold opacity-80 block mb-1">
                    المدة (أيام)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={planDurationDays}
                    onChange={(e) => setPlanDurationDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#EFE8D8] dark:bg-[#302821] text-xs font-mono font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold opacity-80 block mb-1">
                    ساعات يومياً
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    required
                    value={planDailyHours}
                    onChange={(e) => setPlanDailyHours(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#EFE8D8] dark:bg-[#302821] text-xs font-mono font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold opacity-80 block mb-1">
                    التكرار
                  </label>
                  <select
                    value={planRecurrence}
                    onChange={(e) => setPlanRecurrence(e.target.value as 'daily' | 'weekly')}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#EFE8D8] dark:bg-[#302821] text-xs focus:outline-none"
                  >
                    <option value="daily">يومي</option>
                    <option value="weekly">أسبوعي</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-1">
                {[3, 7, 10, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPlanDurationDays(d)}
                    style={
                      planDurationDays === d
                        ? { backgroundColor: '#EADEC9', color: dk('#EADEC9') }
                        : undefined
                    }
                    className={`flex-1 py-1 rounded-lg text-xs font-mono cursor-pointer ${
                      planDurationDays === d ? 'font-bold' : 'bg-[#EFE8D8] dark:bg-[#302821]'
                    }`}
                  >
                    {d} ي
                  </button>
                ))}
              </div>

              {/* Book Cover & Paper Style Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold opacity-80 block mb-1">خامة الغلاف</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'fawn', label: 'غزال' },
                        { id: 'cowhide', label: 'بقري' },
                        { id: 'dark_leather', label: 'داكن' },
                        { id: 'damask', label: 'دمشقي' },
                        { id: 'blush_hide', label: 'وردي' },
                        { id: 'linen', label: 'كتان' },
                      ] as { id: NotebookCoverType; label: string }[]
                    ).map((cv) => (
                      <button
                        key={cv.id}
                        type="button"
                        onClick={() => setPlanCoverType(cv.id)}
                        className={`p-1 rounded-xl flex flex-col items-center gap-0.5 cursor-pointer border ${
                          planCoverType === cv.id
                            ? 'border-[#7C5832] bg-[#EFE8D8] dark:bg-[#302821] font-bold'
                            : 'border-transparent bg-[#F3EEE4] dark:bg-[#2A231D]'
                        }`}
                      >
                        <span className={`w-full h-4 rounded cover-${cv.id}`} />
                        <span className="text-[9.5px]">{cv.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold opacity-80 block mb-1">نمط الورق</label>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'ruled', label: 'مسطّر' },
                        { id: 'blank', label: 'سادة' },
                        { id: 'grid', label: 'مربع' },
                        { id: 'dotted', label: 'منقّط' },
                        { id: 'parchment', label: 'رقّ' },
                      ] as { id: NotebookPaperStyle; label: string }[]
                    ).map((pp) => (
                      <button
                        key={pp.id}
                        type="button"
                        onClick={() => setPlanPaperStyle(pp.id)}
                        className={`p-1 rounded-xl flex flex-col items-center gap-1 cursor-pointer border ${
                          planPaperStyle === pp.id
                            ? 'border-[#7C5832] font-bold'
                            : 'border-transparent opacity-80'
                        }`}
                      >
                        <span className={`w-full h-5 rounded border border-[#C7B9A8] paper-${pp.id}`} />
                        <span className="text-[9px] truncate">{pp.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold opacity-80 block mb-1">
                  هاشتاقات مبدئية
                </label>
                <input
                  type="text"
                  value={planHashtagsInput}
                  onChange={(e) => setPlanHashtagsInput(e.target.value)}
                  placeholder="#البلديات #عمل_عن_بعد"
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#EFE8D8] dark:bg-[#302821] text-xs focus:outline-none"
                />
              </div>

              {/* Pastel Swatch Selector */}
              <div>
                <label className="text-xs font-semibold opacity-80 block mb-1">
                  لون علامة الخطة في التقويم
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {PASTEL_FAMILY_LIST.map((fam) => {
                    const selected = planColorTheme === fam.id;
                    return (
                      <button
                        key={fam.id}
                        type="button"
                        onClick={() => setPlanColorTheme(fam.id)}
                        style={{ backgroundColor: fam.muted, color: fam.text70 }}
                        className={`p-1.5 rounded-xl flex flex-col items-center gap-0.5 cursor-pointer transition-transform ${
                          selected ? 'scale-105 font-bold ring-2 ring-[#7C5832]/40' : 'opacity-85 hover:opacity-100'
                        }`}
                        title={fam.label}
                      >
                        <span className="text-[10px] font-alexandria font-bold truncate w-full text-center">
                          {fam.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={planActivateImmediately}
                  onChange={(e) => setPlanActivateImmediately(e.target.checked)}
                  className="accent-[#7C5832]"
                />
                <span>تفعيل المشروع مباشرة من تاريخ {selectedDateStr}</span>
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold opacity-80">أهداف ومهام الكتاب</label>
                  <button
                    type="button"
                    onClick={() =>
                      setPlanDraftTasks((prev) => [
                        ...prev,
                        {
                          tempId: `t_${Date.now()}`,
                          title: '',
                          taskType: 'text',
                          dailyTarget: 1,
                        },
                      ])
                    }
                    className="text-xs font-semibold cursor-pointer hover:underline"
                  >
                    + إضافة مهمة
                  </button>
                </div>

                {planDraftTasks.map((t) => (
                  <div
                    key={t.tempId}
                    className="grid grid-cols-12 gap-1 items-center bg-[#EFE8D8] dark:bg-[#302821] p-1.5 rounded-xl"
                  >
                    <input
                      type="text"
                      required
                      placeholder="اسم المهمة"
                      value={t.title}
                      onChange={(e) =>
                        setPlanDraftTasks((prev) =>
                          prev.map((x) => (x.tempId === t.tempId ? { ...x, title: e.target.value } : x))
                        )
                      }
                      className="col-span-6 px-2 py-1 rounded-lg bg-[#FAF7F0] dark:bg-[#241E19] text-xs focus:outline-none"
                    />
                    <select
                      value={t.taskType}
                      onChange={(e) =>
                        setPlanDraftTasks((prev) =>
                          prev.map((x) =>
                            x.tempId === t.tempId
                              ? { ...x, taskType: e.target.value as TaskEntityType }
                              : x
                          )
                        )
                      }
                      className="col-span-3 px-1.5 py-1 rounded-lg bg-[#FAF7F0] dark:bg-[#241E19] text-xs focus:outline-none"
                    >
                      <option value="text">مهمة</option>
                      <option value="khatma">ختمة</option>
                      <option value="surah_ayah">سورة</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={t.dailyTarget}
                      onChange={(e) =>
                        setPlanDraftTasks((prev) =>
                          prev.map((x) =>
                            x.tempId === t.tempId
                              ? { ...x, dailyTarget: Math.max(1, Number(e.target.value) || 1) }
                              : x
                          )
                        )
                      }
                      className="col-span-2 px-1.5 py-1 rounded-lg bg-[#FAF7F0] dark:bg-[#241E19] text-xs font-mono text-center focus:outline-none"
                    />
                    {planDraftTasks.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPlanDraftTasks((prev) => prev.filter((x) => x.tempId !== t.tempId))
                        }
                        className="col-span-1 flex justify-center opacity-70 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="w-full h-9 rounded-xl bg-[#7C5832] text-[#FAF7F0] font-alexandria font-bold text-xs cursor-pointer hover:opacity-95 transition-opacity"
              >
                فتح كتاب المشروع في مسطور
              </button>
            </form>
          </div>
        </div>
      )}

      {/* DAY DETAILS & COMMUNITY MODAL */}
      {selectedDeskBook && <React.Fragment key={selectedDeskBook + ':' + (bookProject?.id ?? '')}><DeskBookProject
        title={deskBookTitle || bookProject?.name || 'إعدادات الكتاب'}
        date={selectedDateStr}
        project={bookProject}
        projects={projects}
        link={linkDeskBook}
        add={addDeskBookItem}
        close={() => setSelectedDeskBook(null)}
        showProject={() => {
          if (!bookProject) return;
          setSelectedProjectId(bookProject.id);
          setGanttMode('daily');
          setSelectedDeskBook(null);
        }}
      /></React.Fragment>}
      {dayModalDateStr && (
        <div
          className="fixed inset-0 z-50 bg-[#191512]/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
          onClick={() => setDayModalDateStr(null)}
        >
          <div
            style={!isDark ? { color: dk('#FAF7F0') } : undefined}
            className="w-full max-w-lg bg-[#FAF7F0] dark:bg-[#241E19] border border-[#C7B9A8]/60 dark:border-[#3E332A] rounded-2xl p-4 sm:p-5 shadow-2xl max-h-[88vh] overflow-y-auto space-y-3.5 dark:text-[#F4EFE6]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold font-alexandria">{selectedDateFormatted}</h3>
                <p className="text-[11px] opacity-75 font-mono" dir="ltr">
                  {dayModalDateStr}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDayModalDateStr(null)}
                className="w-7 h-7 rounded-full bg-[#EFE8D8] dark:bg-[#302821] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {notebookCalendarItems.has(dayModalDateStr) && (
              <ul className="space-y-1 text-xs">
                {notebookCalendarItems.get(dayModalDateStr)?.map(item => (
                  <li key={item.id}>
                    <button type="button" className="underline" onClick={() => {
                      setSelectedProjectId(item.projectId);
                      selectCalendarDate(dayModalDateStr);
                      if (!previewOpen) setGanttMode('daily');
                      setDayModalDateStr(null);
                    }}>{item.title}</button>
                  </li>
                ))}
              </ul>
            )}
            {/* Quick Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              {onOpenManualEntry && (
                <button
                  type="button"
                  onClick={() => {
                    const ds = dayModalDateStr;
                    setDayModalDateStr(null);
                    onOpenManualEntry(ds);
                  }}
                  style={{ backgroundColor: '#DFE7D6', color: dk('#DFE7D6') }}
                  className="py-2 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إدخال قراءة يدوية</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setStickerTargetRecipientUid(undefined);
                  setShowStickerLibraryModal(true);
                }}
                style={{ backgroundColor: '#EADEC9', color: dk('#EADEC9') }}
                className="py-2 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
              >
                <Sticker className="w-3.5 h-3.5" />
                <span>وضع ستيكر على اليوم</span>
              </button>
            </div>

            {/* Day Stickers */}
            <div className="bg-[#EFE8D8] dark:bg-[#302821] rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-alexandria font-bold flex items-center gap-1">
                  <Sticker className="w-3.5 h-3.5" />
                  <span>ستيكرات هذا اليوم</span>
                </span>
                <span className="text-[11px] font-mono opacity-75">
                  {(dayStickersMap.get(dayModalDateStr) || []).length}
                </span>
              </div>

              {(dayStickersMap.get(dayModalDateStr) || []).length === 0 ? (
                <div className="text-xs opacity-70 text-center py-2">
                  لا توجد ستيكرات على هذا اليوم بعد — اختر من مكتبة الستيكرات
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {(dayStickersMap.get(dayModalDateStr) || []).map((st) => (
                    <div
                      key={st.id}
                      className="relative bg-[#FAF7F0] dark:bg-[#241E19] rounded-xl p-2 flex flex-col items-center gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setStickers((prev) => prev.filter((item) => item.id !== st.id));
                        }}
                        className="absolute top-1 left-1 w-4 h-4 rounded-full bg-[#F4E6E0] text-[#6E3427] flex items-center justify-center cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                      <img
                        src={st.imageDataUrl}
                        alt=""
                        className="w-12 h-12 object-contain"
                      />
                      {st.authorName && (
                        <span className="text-[9px] opacity-70 truncate w-full text-center">
                          من: {st.authorName}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Plans & Sessions on Selected Day */}
            <div className="bg-[#EFE8D8] dark:bg-[#302821] rounded-2xl p-3 space-y-2">
              <div className="text-xs font-alexandria font-bold">مخططاتي وإنجازي اليوم</div>
              {selectedDayPlans.length === 0 && selectedDaySessions.length === 0 ? (
                <div className="text-xs opacity-70 text-center py-2">
                  لا توجد خطط أو قراءات مسجلة في هذا اليوم
                </div>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {selectedDayPlans.map((plan) => {
                    const pTheme = getPlanTheme(plan.colorTheme, calDarkness);
                    return (
                      <div
                        key={`dm_${plan.id}`}
                        style={{ backgroundColor: pTheme.muted, color: pTheme.text70 }}
                        className="px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs font-alexandria font-bold"
                      >
                        <span className="truncate">{plan.name}</span>
                        <span className="font-mono text-[10px] shrink-0">
                          {plan.durationDays} ي
                        </span>
                      </div>
                    );
                  })}
                  {selectedDaySessions.map((s, idx) => {
                    const evColors = getSessionEventColors(s, idx);
                    return (
                      <div
                        key={`dms_${s.id}`}
                        style={{ backgroundColor: evColors.bg, color: evColors.color }}
                        className="px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs"
                      >
                        <span className="font-bold truncate">{s.title}</span>
                        <span className="font-mono text-[10px] shrink-0">
                          {Math.max(1, Math.round((s.durationSeconds || 60) / 60))} د
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Community Activity */}
            <div className="bg-[#EFE8D8] dark:bg-[#302821] rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-alexandria font-bold flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  <span>مجتمع آن وماذا يفعلون الآن</span>
                </span>
                {onOpenProfileModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setDayModalDateStr(null);
                      onOpenProfileModal();
                    }}
                    className="text-[10px] font-alexandria font-bold underline cursor-pointer opacity-80"
                  >
                    إدارة الخصوصية والأصدقاء
                  </button>
                )}
              </div>

              {communityProfiles.length === 0 ? (
                <div className="text-xs opacity-70 text-center py-2">
                  أضف أصدقاء عبر رمز آن لمشاهدة مخططاتهم المسموح بعرضها
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {communityProfiles.map((prof) => (
                      <div
                        key={prof.uid}
                        className="bg-[#FAF7F0] dark:bg-[#241E19] rounded-xl p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-alexandria font-bold truncate">
                              {prof.displayName}
                            </div>
                            {prof.nowStatus && (
                              <div className="text-[11px] opacity-80 truncate">
                                الآن: {prof.nowStatus}
                              </div>
                            )}
                          </div>
                          {prof.stickersPlacePrivacy !== 'only_me' && (
                            <button
                              type="button"
                              onClick={() => {
                                setStickerTargetRecipientUid(prof.uid);
                                setShowStickerLibraryModal(true);
                              }}
                              style={{ backgroundColor: '#EADEC9', color: dk('#EADEC9') }}
                              className="px-2 py-1 rounded-lg text-[10px] font-alexandria font-bold shrink-0 cursor-pointer"
                            >
                              إهداء ستيكر
                            </button>
                          )}
                        </div>

                        {prof.sharedGoals && prof.sharedGoals.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {prof.sharedGoals.slice(0, 4).map((g) => (
                              <span
                                key={g.id}
                                style={{ backgroundColor: '#DFE7D6', color: dk('#DFE7D6') }}
                                className="px-2 py-0.5 rounded-lg text-[10px] font-alexandria font-semibold"
                              >
                                {g.name} ({g.progressPct}%)
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Community Sticker Library Modal (7 categories + creator batch cutout max 10) */}
      <StickerLibraryModal
        isOpen={showStickerLibraryModal}
        onClose={() => {
          setShowStickerLibraryModal(false);
          setStickerTargetRecipientUid(undefined);
        }}
        isDark={isDark}
        libraryStickers={libraryStickers}
        onAddLocalLibraryStickers={(items) => onAddLocalLibraryStickers?.(items)}
        onPlaceSticker={handlePlaceLibrarySticker}
        currentUserName={state.userName || 'آن'}
        defaultDateStr={dayModalDateStr || selectedDateStr}
        initialRecipientUid={stickerTargetRecipientUid}
        friends={remoteFriends}
        communityProfiles={communityProfiles}
        myStickersViewPrivacy={state.profileSettings?.stickersViewPrivacy || 'friends'}
      />
    </div>
  );
};
