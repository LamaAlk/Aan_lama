import { useContentFont, fittedTextHeight } from '../utils/contentTypography';
import { DeskPageGrip } from './DeskPageGrip';
import { BOOK_SECTION_PAGES, BOOK_WRITING_SPREADS } from '../utils/deskBookPages';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import mainCowhide from '../assets/covers/main-cowhide.webp';
import { PlansStrap } from './PlansStrap';
import { RibbonsPanel } from './RibbonsPanel';
import { NotebookCoverItems } from './NotebookCoverItems';
import {
  RIBBONS_PANEL_EVENT,
  NOTEBOOK_RIBBON_EVENT,
  NotebookRibbonAction,
  NotebookRibbons,
  RIBBON_COLORS,
  nextSectionName,
} from './NotebookRibbons';
import { plateFontPx, plateTemplateById } from '../utils/plateTemplates';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import {
  AppState,
  CalendarStylePreferences,
  GoalCategory,
  NotebookCoverType,
  NotebookPagePhoto,
  NotebookPageSticker,
  NotebookPlateShape,
  NotebookSpread,
  ProjectNotebookData,
  ProjectPlan,
  ProjectTask,
} from '../types';
import { A5_PAGE_RATIO } from '../types';
import { NOTEBOOK_FRAME_DEFAULT, useParts } from '../utils/partsStore';
import { useScreenFrame } from '../utils/screenFrame';
import {
  getAtelierCoverInlineStyle,
  getCustomBackgroundImageStyle,
  getStitchedLeatherTextureUrl,
} from '../utils/atelierTextures';
import { getPenKind, resetPenTravel, strokeSegment } from '../utils/penKind';
import { SvgDigits } from '../utils/radialCalligraphySvg';
import { LayeredShadowPhysics, TactileSurfaceId } from '../utils/tactilePbrEngine';
import { SeamlessAlphaPbrLayer } from './AlphaOverlayControl';

export type NotebookActiveTool = 'type' | 'draw' | 'eraser';
export type NotebookPageSide = 'right' | 'left';

interface ProjectNotebookViewProps {
  project: ProjectPlan | null;
  staggeredProjects?: ProjectPlan[];
  selectedDateStr: string;
  selectedDateFormatted: string;
  isDark: boolean;
  activeTool: NotebookActiveTool;
  activeSide: NotebookPageSide;
  isClosedCover: boolean;
  hoverClosed?: boolean;
  soundOn: boolean;
  textDir: 'rtl' | 'ltr';
  desktopPositioned?: boolean;
  projectedBook?: boolean;
  deskPagination?: {
    page: number;
    count: number;
    side: NotebookPageSide;
    plansSpread: number;
    onTurn: (direction: -1 | 1) => void;
    onJump: () => void;
    onOpenSaved?: () => void;
  };

  notebookLowered?: boolean;
  pbrPhysics?: LayeredShadowPhysics;
  uncompressed4kTextures?: Partial<Record<TactileSurfaceId, { url: string; name: string }>>;
  pbrCoverUrl?: string;
  bgPbrCoverUrl?: string;
  coverPbrPairActive?: boolean;
  pbrTextureResolution?: 1500 | 2048;
  alphaOverlays?: CalendarStylePreferences['alphaOverlays'];
  lightAngleDeg?: number;
  roughnessIntensity?: number;
  onSelectSide: (side: NotebookPageSide) => void;
  onSetClosedCover: (closed: boolean) => void;
  onSelectProject?: (projectId: string) => void;
  onUpdateProjectNotebook: (projectId: string, notebook: ProjectNotebookData) => void;
  onOpenNewBookModal?: () => void;
  appState?: AppState;
  onUpdateAppState?: (updater: (prev: AppState) => AppState) => void;
  isPlansOpen?: boolean;
  /** The «الخطط» strap opens the plans manager page. */
  onOpenPlansManager?: () => void;
  onSetPlansOpen?: (open: boolean) => void;
  plansSubTab?: 'tasks_projects' | 'time_city';
  onChangePlansSubTab?: (tab: 'tasks_projects' | 'time_city') => void;
  syncedHourDec?: number;
  calPrefs?: CalendarStylePreferences;
  onUpdateCalPrefs?: (patch: Partial<CalendarStylePreferences>) => void;
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArabicDigits(val: number | string): string {
  return String(val).replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
}

function formatMarginHourAscii(hourNum: number): string {
  const h = ((Math.floor(hourNum) % 24) + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}

export const BUILTIN_ATELIER_STAMPS: { id: string; title: string; dataUrl: string }[] = [
  {
    id: 'stamp_wax',
    title: 'ختم شمعي',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#872818"/><circle cx="50" cy="50" r="34" fill="none" stroke="#F4EFE6" stroke-width="2" stroke-dasharray="4 3"/><text x="50" y="57" text-anchor="middle" fill="#F4EFE6" font-size="22" font-family="serif">آن</text></svg>`
      ),
  },
  {
    id: 'stamp_leaf',
    title: 'غصن زيتون',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M22 78 C40 58, 56 40, 78 20" stroke="#2F5D3A" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="42" cy="48" rx="11" ry="5" transform="rotate(-35 42 48)" fill="#5E8271"/><ellipse cx="58" cy="36" rx="10" ry="4.5" transform="rotate(-35 58 36)" fill="#5E8271"/><ellipse cx="52" cy="60" rx="11" ry="5" transform="rotate(25 52 60)" fill="#4A7058"/><ellipse cx="66" cy="48" rx="9.5" ry="4.5" transform="rotate(25 66 48)" fill="#4A7058"/></svg>`
      ),
  },
  {
    id: 'stamp_star',
    title: 'نجمة ذهبية',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><polygon points="50,10 61,38 90,38 66,56 75,85 50,67 25,85 34,56 10,38 39,38" fill="#D4AF5A" stroke="#7C5832" stroke-width="2"/></svg>`
      ),
  },
  {
    id: 'stamp_tape',
    title: 'شريط وشي',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 42"><polygon points="4,4 116,4 112,21 116,38 4,38 8,21" fill="#E8DCCB" stroke="#9E7549" stroke-width="1.5"/><line x1="12" y1="21" x2="108" y2="21" stroke="#9E7549" stroke-dasharray="5 4" stroke-width="1.2"/></svg>`
      ),
  },
];

export function createDefaultNotebookForProject(
  project: ProjectPlan,
  dateStr: string
): ProjectNotebookData {
  const coverByColor: Record<string, NotebookCoverType> = {
    cream: 'cowhide',
    lavender: 'damask',
    blush: 'blush_hide',
    mint: 'linen',
    blue: 'dark_leather',
  };
  const cover = coverByColor[project.colorTheme || 'cream'] || 'cowhide';
  const hoursMeta = project.dailyHours ? `${project.dailyHours} ساعات يومياً` : 'من الفكرة إلى الأثر';
  return {
    cover,
    coverCustomImageUrl: mainCowhide,
    coverImageFit: 'cover',
    coverImageScalePct: 100,
    paperStyle: 'ruled',
    deskBg: 'taupe',
    coverTitle: project.name,
    coverSubtitle: hoursMeta,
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
    inkColorHex: '#2C241D',
    fontCss: "'Amiri', serif",
    fontSizePx: 15,
    spreads: [
      {
        id: `sp_${project.id}_1`,
        dateStr,
        title: `${project.name} — اليوم 1`,
        rightHtml: '',
        leftHtml: '',
        leftPhotos: [],
        rightPhotos: [],
        leftStickers: [],
        rightStickers: [],
        hashtags: ['#توثيق', `#${project.name.trim().split(/\s+/)[0] || 'مشروع'}`],
        stickies: [],
        bookmarked: true,
      },
    ],
    timelineEntriesByDate: {},
  };
}

export function playPaperRustleSound(enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const bufferSize = Math.floor(ctx.sampleRate * 0.2);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.22;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, ctx.currentTime);
    filter.Q.setValueAtTime(1.1, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    noise.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay restriction
  }
}

export const ProjectNotebookView: React.FC<ProjectNotebookViewProps> = ({
  project,
  staggeredProjects = [],
  selectedDateStr,
  isDark,
  activeTool,
  activeSide,
  isClosedCover,
  hoverClosed = false,
  soundOn,
  textDir,
  desktopPositioned = false,
  projectedBook = false,
  deskPagination,
  notebookLowered = false,
  pbrPhysics,
  uncompressed4kTextures,
  pbrCoverUrl,
  bgPbrCoverUrl,
  coverPbrPairActive = false,
  pbrTextureResolution = 1500,
  alphaOverlays,
  lightAngleDeg = 45,
  roughnessIntensity = 100,
  onSelectSide,
  onSetClosedCover,
  onSelectProject,
  onUpdateProjectNotebook,
  onOpenNewBookModal,
  appState,
  onUpdateAppState,
  isPlansOpen = false,
  onOpenPlansManager,
  onSetPlansOpen,
  syncedHourDec,
  calPrefs,
  onUpdateCalPrefs,
}) => {
  // Size and place: the screen minus the notebook's margins (% of the screen), keeping the page shape inside.
  // The open spread is two pages wide, so its width ÷ height is 2 ÷ (page height ÷ page width).
  const pageRatio = calPrefs?.notebookPageRatio ?? A5_PAGE_RATIO;
  const nbParts = useParts();
  const [nbFrame, nbFrameRef] = useScreenFrame(
    nbParts.frames?.notebook ?? NOTEBOOK_FRAME_DEFAULT,
    desktopPositioned,
    undefined,
    2 / pageRatio,
  );
  const [flipState, setFlipState] = useState<'open' | 'close' | null>(null);
  const [plansPageIdx, setPlansPageIdx] = useState<number>(0);
  const [plansFlipDir, setPlansFlipDir] = useState<'next' | 'prev' | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [planFormMode, setPlanFormMode] = useState<'add' | 'edit' | null>(null);
  const [draftPlanName, setDraftPlanName] = useState<string>('');
  const [draftPlanDays, setDraftPlanDays] = useState<number>(30);
  const [draftPlanCategory, setDraftPlanCategory] = useState<GoalCategory>('khatma');
  const [draftPlanTasksText, setDraftPlanTasksText] = useState<string>('');

  const PLANS_PER_SPREAD = 4;
  const allPlans: ProjectPlan[] = appState?.projects || [];
  const totalPlansSpreads = projectedBook ? BOOK_WRITING_SPREADS : Math.max(1, Math.ceil(allPlans.length / PLANS_PER_SPREAD));
  const safePlansPageIdx = Math.max(0, Math.min(totalPlansSpreads - 1, deskPagination?.plansSpread ?? plansPageIdx));
  const visiblePlans = useMemo(
    () =>
      allPlans.slice(
        safePlansPageIdx * PLANS_PER_SPREAD,
        safePlansPageIdx * PLANS_PER_SPREAD + PLANS_PER_SPREAD
      ),
    [allPlans, safePlansPageIdx]
  );

  useEffect(() => {
    if (plansPageIdx >= totalPlansSpreads) {
      setPlansPageIdx(Math.max(0, totalPlansSpreads - 1));
    }
  }, [plansPageIdx, totalPlansSpreads]);

  const activeSelectedPlan =
    allPlans.find((p) => p.id === selectedPlanId) || visiblePlans[0] || allPlans[0] || null;

  const triggerPlansFlip = useCallback(
    (dir: 'next' | 'prev') => {
      if (dir === 'next') {
        if (safePlansPageIdx >= totalPlansSpreads - 1) return;
        playPaperRustleSound(soundOn);
        setPlansFlipDir('next');
        setPlansPageIdx((cur) => Math.min(totalPlansSpreads - 1, cur + 1));
        window.setTimeout(() => {
          setPlansFlipDir((cur) => (cur === 'next' ? null : cur));
        }, 540);
        return;
      }

      // dir === 'prev': the previous Plans spread. Flipping never leaves the plans for the regular
      // notebook pages — only the plans strap does that.
      if (safePlansPageIdx > 0) {
        playPaperRustleSound(soundOn);
        setPlansFlipDir('prev');
        setPlansPageIdx((cur) => Math.max(0, cur - 1));
        window.setTimeout(() => {
          setPlansFlipDir((cur) => (cur === 'prev' ? null : cur));
        }, 540);
      }
    },
    [safePlansPageIdx, totalPlansSpreads, soundOn]
  );

  const openAddPlanInline = () => {
    setPlanFormMode('add');
    setDraftPlanName('');
    setDraftPlanDays(30);
    setDraftPlanCategory('khatma');
    setDraftPlanTasksText('');
  };

  const openEditPlanInline = () => {
    if (!activeSelectedPlan) return;
    setSelectedPlanId(activeSelectedPlan.id);
    setPlanFormMode('edit');
    setDraftPlanName(activeSelectedPlan.name);
    setDraftPlanDays(activeSelectedPlan.durationDays || 30);
    setDraftPlanCategory(activeSelectedPlan.projectCategory || 'khatma');
    setDraftPlanTasksText(activeSelectedPlan.tasks.map((t) => t.title).join('، '));
  };

  const handleDeleteSelectedPlan = () => {
    if (!activeSelectedPlan || !onUpdateAppState) return;
    const removeId = activeSelectedPlan.id;
    onUpdateAppState((prev) => ({
      ...prev,
      projects: (prev.projects || []).filter((p) => p.id !== removeId),
    }));
    setSelectedPlanId(null);
    if (planFormMode === 'edit') setPlanFormMode(null);
  };

  const handleSubmitPlanInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateAppState) return;
    const cleanName = draftPlanName.trim();
    if (!cleanName) return;
    const cleanDays = Math.max(1, Math.min(3650, Number(draftPlanDays) || 1));
    const parsedTaskTitles = draftPlanTasksText
      .split(/[,،\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (planFormMode === 'add') {
      const newProjId = `proj_${Date.now()}`;
      const newTasks: ProjectTask[] = parsedTaskTitles.map((title, idx) => ({
        id: `pt_${Date.now()}_${idx}`,
        projectId: newProjId,
        title,
        taskType: draftPlanCategory === 'khatma' ? 'khatma' : draftPlanCategory === 'fortification' ? 'surah_ayah' : 'text',
        dailyTarget: 1,
        totalProjectTarget: cleanDays,
        completedCount: 0,
        isDone: false,
      }));
      const colorByCategory: Record<GoalCategory, ProjectPlan['colorTheme']> = {
        khatma: 'mint',
        fortification: 'lavender',
        daily_dhikr: 'blue',
      };
      const newPlan: ProjectPlan = {
        id: newProjId,
        name: cleanName,
        projectCategory: draftPlanCategory,
        recurrence: 'daily',
        durationDays: cleanDays,
        dailyHours: 1.5,
        isComplete: false,
        isActivated: true,
        colorTheme: colorByCategory[draftPlanCategory],
        tasks: newTasks,
      };
      const nextCount = allPlans.length + 1;
      const targetSpread = Math.max(0, Math.ceil(nextCount / PLANS_PER_SPREAD) - 1);
      onUpdateAppState((prev) => ({
        ...prev,
        projects: [...(prev.projects || []), newPlan],
      }));
      setSelectedPlanId(newProjId);
      setPlansPageIdx(targetSpread);
      setPlanFormMode(null);
      return;
    }

    if (planFormMode === 'edit' && activeSelectedPlan) {
      const targetId = activeSelectedPlan.id;
      const existingTasks = activeSelectedPlan.tasks || [];
      const updatedTasks: ProjectTask[] = parsedTaskTitles.map((title, idx) => {
        const match = existingTasks[idx];
        if (match) {
          return { ...match, title, totalProjectTarget: cleanDays };
        }
        return {
          id: `pt_${Date.now()}_${idx}`,
          projectId: targetId,
          title,
          taskType: draftPlanCategory === 'khatma' ? 'khatma' : draftPlanCategory === 'fortification' ? 'surah_ayah' : 'text',
          dailyTarget: 1,
          totalProjectTarget: cleanDays,
          completedCount: 0,
          isDone: false,
        };
      });
      onUpdateAppState((prev) => ({
        ...prev,
        projects: (prev.projects || []).map((p) =>
          p.id === targetId
            ? {
                ...p,
                name: cleanName,
                durationDays: cleanDays,
                projectCategory: draftPlanCategory,
                tasks: updatedTasks,
              }
            : p
        ),
      }));
      setPlanFormMode(null);
    }
  };

  const handleTogglePlanTaskDone = (planId: string, taskId: string) => {
    if (!onUpdateAppState) return;
    onUpdateAppState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((p) => {
        if (p.id !== planId) return p;
        const nextTasks = p.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                isDone: !t.isDone,
                completedCount: !t.isDone ? Math.max(t.completedCount, t.totalProjectTarget || 1) : 0,
              }
            : t
        );
        return {
          ...p,
          tasks: nextTasks,
          isComplete: nextTasks.length > 0 && nextTasks.every((t) => t.isDone),
        };
      }),
    }));
  };

  const getPlanTaskGroupsLabel = (plan: ProjectPlan): string => {
    const groups: string[] = [];
    const catLabel =
      plan.projectCategory === 'khatma'
        ? 'ختمة'
        : plan.projectCategory === 'fortification'
        ? 'تحصين'
        : plan.projectCategory === 'daily_dhikr'
        ? 'ذكر يومي'
        : null;
    if (catLabel) groups.push(catLabel);
    plan.tasks.forEach((t) => {
      const g =
        t.taskType === 'khatma'
          ? 'ختمة'
          : t.taskType === 'surah_ayah'
          ? 'آيات وسور'
          : 'أذكار';
      if (!groups.includes(g)) groups.push(g);
    });
    return groups.length > 0 ? groups.join(' · ') : 'عامة';
  };

  const effectiveHourDec = useMemo(() => {
    if (typeof syncedHourDec === 'number' && Number.isFinite(syncedHourDec)) {
      return ((syncedHourDec % 24) + 24) % 24;
    }
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }, [syncedHourDec]);

  const rightEditorRef = useRef<HTMLDivElement | null>(null);
  const leftEditorRef = useRef<HTMLDivElement | null>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{ side: NotebookPageSide; drawing: boolean; lastX: number; lastY: number } | null>(
    null
  );

  const notebook: ProjectNotebookData | null = project
    ? project.notebook && project.notebook.spreads?.length > 0
      ? project.notebook
      : createDefaultNotebookForProject(project, selectedDateStr)
    : null;

  const spreads = notebook?.spreads || [];
  const rawActiveIdx = notebook?.activeSpreadIndex ?? 0;
  const activeSpreadIdx = Math.max(0, Math.min(Math.max(0, spreads.length - 1), rawActiveIdx));
  const currentSpread: NotebookSpread | undefined = spreads[activeSpreadIdx];

  const leatherSpineTex = useMemo(() => getStitchedLeatherTextureUrl(), []);

  const triggerFlipAnimation = useCallback((dir: 'open' | 'close') => {
    setFlipState(dir);
    window.setTimeout(() => {
      setFlipState((cur) => (cur === dir ? null : cur));
    }, 520);
  }, []);

  const prevSpreadIdxRef = useRef<number>(activeSpreadIdx);
  useEffect(() => {
    if (prevSpreadIdxRef.current !== activeSpreadIdx) {
      triggerFlipAnimation(activeSpreadIdx > prevSpreadIdxRef.current ? 'open' : 'close');
      prevSpreadIdxRef.current = activeSpreadIdx;
    }
  }, [activeSpreadIdx, triggerFlipAnimation]);

  const commitNotebook = useCallback(
    (updater: (cur: ProjectNotebookData) => ProjectNotebookData) => {
      if (!project || !notebook) return;
      const next = updater(notebook);
      onUpdateProjectNotebook(project.id, next);
    },
    [project, notebook, onUpdateProjectNotebook]
  );

  // ── Ribbons («إضافة شريط»): mark this page, or start a section here ──
  const [ribbonToName, setRibbonToName] = useState<string | null>(null);
  const ribbonActionRef = useRef<(a: NotebookRibbonAction) => void>(() => {});
  ribbonActionRef.current = (action) => {
    if (!notebook || !currentSpread) return;
    const list = notebook.bookmarks || [];
    const here = list.filter((b) => b.spreadId === currentSpread.id);
    if (action === 'remove') {
      if (!here.length) return;
      playPaperRustleSound(soundOn);
      commitNotebook((cur) => ({ ...cur, bookmarks: (cur.bookmarks || []).filter((b) => b.spreadId !== currentSpread.id) }));
      return;
    }
    const same = here.find((b) => b.kind === action);
    if (same) {
      // already marked: a section just opens its name
      if (action === 'section') setRibbonToName(same.id);
      return;
    }
    const id = `rb_${Date.now().toString(36)}`;
    const color = RIBBON_COLORS[list.length % RIBBON_COLORS.length];
    playPaperRustleSound(soundOn);
    commitNotebook((cur) => ({
      ...cur,
      bookmarks: [
        ...(cur.bookmarks || []),
        {
          id,
          spreadId: currentSpread.id,
          kind: action,
          color,
          ...(action === 'section' ? { label: nextSectionName(cur.bookmarks || []) } : {}),
        },
      ],
    }));
    if (action === 'section') setRibbonToName(id);
  };
  // the straps manager («الأشرطة», from the materials dial)
  const [ribbonsPanelAt, setRibbonsPanelAt] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setRibbonsPanelAt((e as CustomEvent<{ left: number; top: number }>).detail);
    window.addEventListener(RIBBONS_PANEL_EVENT, on);
    return () => window.removeEventListener(RIBBONS_PANEL_EVENT, on);
  }, []);
  const jumpToSpread = (i: number) => {
    deskPagination?.onJump();
    if (isClosedCover) onSetClosedCover(false); // from the cover: open the book there
    if (isPlansOpen) onSetPlansOpen?.(false);
    if (i === activeSpreadIdx) return;
    playPaperRustleSound(soundOn);
    commitNotebook((cur) => ({ ...cur, activeSpreadIndex: i }));
  };

  useEffect(() => {
    const on = (e: Event) => ribbonActionRef.current((e as CustomEvent<NotebookRibbonAction>).detail);
    window.addEventListener(NOTEBOOK_RIBBON_EVENT, on);
    return () => window.removeEventListener(NOTEBOOK_RIBBON_EVENT, on);
  }, []);

  const loadedSpreadKey = `${project?.id || 'none'}_${currentSpread?.id || 'none'}`;
  useEffect(() => {
    if (!currentSpread) return;
    if (rightEditorRef.current && rightEditorRef.current.innerHTML !== (currentSpread.rightHtml || '')) {
      rightEditorRef.current.innerHTML = currentSpread.rightHtml || '';
    }
    if (leftEditorRef.current && leftEditorRef.current.innerHTML !== (currentSpread.leftHtml || '')) {
      leftEditorRef.current.innerHTML = currentSpread.leftHtml || '';
    }
    const drawSide = (canvas: HTMLCanvasElement | null, dataUrl?: string) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (dataUrl) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        img.src = dataUrl;
      }
    };
    drawSide(rightCanvasRef.current, currentSpread.rightDrawing);
    drawSide(leftCanvasRef.current, currentSpread.leftDrawing);
  }, [loadedSpreadKey, isPlansOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateActiveSpread = useCallback(
    (patch: Partial<NotebookSpread>) => {
      commitNotebook((cur) => ({
        ...cur,
        spreads: cur.spreads.map((sp, i) => (i === activeSpreadIdx ? { ...sp, ...patch } : sp)),
      }));
    },
    [commitNotebook, activeSpreadIdx]
  );

  const inkColor = notebook?.inkColorHex || '#2C241D';
  const fontCss = calPrefs?.contentFontCss || notebook?.fontCss || "'Amiri', serif";
  const fontSizePx = useContentFont(fontCss,fittedTextHeight(calPrefs?.contentFontSizePx || notebook?.fontSizePx || 15,calPrefs?.contentLineHeightPx??28));
  const contentLineHeight = calPrefs?.contentLineHeightPx ?? 28;
  const contentTop = -(calPrefs?.contentTextOffsetPx ?? 0);

  const handleEditorBlurOrInput = (side: NotebookPageSide, html: string) => {
    const hashtagsFound = Array.from(
      new Set(
        (html.replace(/<[^>]+>/g, ' ').match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.trim())
      )
    );
    const existingTags = currentSpread?.hashtags || [];
    const mergedTags = Array.from(new Set([...existingTags, ...hashtagsFound]));
    if (side === 'right') {
      updateActiveSpread({ rightHtml: html, hashtags: mergedTags });
    } else {
      updateActiveSpread({ leftHtml: html, hashtags: mergedTags });
    }
  };

  const handleCanvasPointerDown = (side: NotebookPageSide, e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'type') return;
    const canvas = side === 'right' ? rightCanvasRef.current : leftCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    canvas.setPointerCapture(e.pointerId);
    resetPenTravel();
    drawingRef.current = { side, drawing: true, lastX: x, lastY: y };
  };

  const handleCanvasPointerMove = (side: NotebookPageSide, e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = drawingRef.current;
    if (!st || !st.drawing || st.side !== side || activeTool === 'type') return;
    const canvas = side === 'right' ? rightCanvasRef.current : leftCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;

    ctx.save();
    if (activeTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.lastX, st.lastY);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      strokeSegment(ctx, getPenKind(), isDark && inkColor === '#2C241D' ? '#F4EFE6' : inkColor, st.lastX, st.lastY, x, y);
    }
    ctx.restore();

    st.lastX = x;
    st.lastY = y;
  };

  const handleCanvasPointerUp = (side: NotebookPageSide) => {
    const st = drawingRef.current;
    if (!st || !st.drawing || st.side !== side) return;
    drawingRef.current = null;
    const canvas = side === 'right' ? rightCanvasRef.current : leftCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    if (side === 'right') {
      updateActiveSpread({ rightDrawing: dataUrl });
    } else {
      updateActiveSpread({ leftDrawing: dataUrl });
    }
  };

  const handleRemovePhoto = (side: NotebookPageSide, photoId: string) => {
    if (side === 'right') {
      updateActiveSpread({
        rightPhotos: (currentSpread?.rightPhotos || []).filter((p: NotebookPagePhoto) => p.id !== photoId),
      });
    } else {
      updateActiveSpread({
        leftPhotos: (currentSpread?.leftPhotos || []).filter((p: NotebookPagePhoto) => p.id !== photoId),
      });
    }
  };

  const handleRemovePageSticker = (side: NotebookPageSide, stickerId: string) => {
    if (side === 'right') {
      updateActiveSpread({
        rightStickers: (currentSpread?.rightStickers || []).filter(
          (s: NotebookPageSticker) => s.id !== stickerId
        ),
      });
    } else {
      updateActiveSpread({
        leftStickers: (currentSpread?.leftStickers || []).filter(
          (s: NotebookPageSticker) => s.id !== stickerId
        ),
      });
    }
  };

  if (!project || !notebook || !currentSpread) {
    return (
      <section className="notebook-popout-layer calendar-backdrop-panel rounded-2xl p-6 text-center space-y-3 mx-auto max-w-xl">
        <div
          style={getAtelierCoverInlineStyle('cowhide')}
          className="w-16 h-20 mx-auto rounded-lg cover-cowhide shadow-md flex items-center justify-center"
        >
          <div className="cover-label-plate px-2 py-1 rounded-sm text-[9px] font-bold text-[#2C241D]">
            آن
          </div>
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-bold font-alexandria text-[#2C241D] dark:text-[#F4EFE6]">
            استوديو الدفاتر والمشاريع
          </h3>
          <p className="text-xs text-[#6E5F50] dark:text-[#B8AA99] max-w-md mx-auto">
            كل مشروع في آن هو كتاب ومذكرات توثّق فيه رحلتك اليومية بالصور والستيكرات والهاشتاقات
          </p>
        </div>
        {onOpenNewBookModal && (
          <button
            type="button"
            onClick={onOpenNewBookModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] text-xs font-alexandria font-bold cursor-pointer hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إنشاء كتاب مشروع جديد</span>
          </button>
        )}
      </section>
    );
  }

  const coverClass = 'cover-flat';
  const paperClass = 'paper-flat';
  const coverScalePct = notebook.patternScalePct ?? 100;
  const coverInlineTex: React.CSSProperties | undefined = undefined; // one flat definition lives in index.css (.cover-flat)
  const paperCustomBgStyle = null;
  const frameWidth = notebook.frameWidthPx ?? 8;
  const sideGlow = notebook.sideGlowPct ?? 35;
  const shadowSoftness = notebook.shadowSoftnessPx ?? 26;
  const shadowSpread = notebook.shadowSpreadPx ?? 6;
  const plateStyle = notebook.plateStyle || 'classic_lined';
  const plateOffsetPct = notebook.plateOffsetPct ?? 50;
  const plateCentered = notebook.plateCentered ?? true;
  const paperTintHex = notebook.paperTintHex || '#FAF7F0';

  // Side Notebook Binding / Spine (التجليدة الجانبية للدفتر)
  const spineHidden = Boolean(notebook.spineHidden);
  const spineWidthPx = Math.max(10, Math.min(44, notebook.spineWidthPx ?? 22));
  const spineStitchStyle = notebook.spineStitchStyle || 'dashed';
  const spineStitchHex = notebook.spineStitchHex || 'rgba(230, 201, 162, 0.42)';
  const spineCustomBgStyle = notebook.spineImageUrl
    ? getCustomBackgroundImageStyle(
        notebook.spineImageUrl,
        notebook.spineImageScalePct ?? 100,
        notebook.spineImageFit || 'cover'
      )
    : null;

  // Cover Bookplate Card (بطاقة الغلاف)
  const plateHidden = Boolean(notebook.plateHidden);
  // the retired fur-envelope designs (tpl-env-*) fall back to the plain card
  const plateShape: NotebookPlateShape = (() => {
    const sh = (notebook.plateShape || (plateStyle === 'cream_tilted' ? 'tilted' : 'classic')) as string;
    return (sh.startsWith('tpl-env') ? 'classic' : sh) as NotebookPlateShape;
  })();
  const plateCustomBgStyle = notebook.plateCustomImageUrl
    ? getCustomBackgroundImageStyle(
        notebook.plateCustomImageUrl,
        notebook.plateImageScalePct ?? 100,
        notebook.plateImageFit || 'cover'
      )
    : null;
  const plateShapeOuterStyle: React.CSSProperties =
    plateShape === 'rounded'
      ? { borderRadius: '14px' }
      : plateShape === 'arch'
      ? { borderRadius: '72px 72px 8px 8px' }
      : plateShape === 'oval'
      ? { borderRadius: '9999px' }
      : plateShape === 'chamfer'
      ? {
          borderRadius: '0px',
          clipPath:
            'polygon(11px 0%, calc(100% - 11px) 0%, 100% 11px, 100% calc(100% - 11px), calc(100% - 11px) 100%, 11px 100%, 0% calc(100% - 11px), 0% 11px)',
        }
      : plateShape === 'tilted'
      ? { borderRadius: '4px' }
      : { borderRadius: '2px' };
  const plateShapeInnerRadius =
    plateShape === 'rounded'
      ? '10px'
      : plateShape === 'arch'
      ? '66px 66px 5px 5px'
      : plateShape === 'oval'
      ? '9999px'
      : plateShape === 'chamfer'
      ? '0px'
      : '1px';
  const plateBaseTransform = plateCentered
    ? 'translateY(-50%)'
    : 'translateY(-50%) translateX(14px)';
  const plateFullTransform =
    plateShape === 'tilted' ? `${plateBaseTransform} rotate(-2.2deg)` : plateBaseTransform;

  const hasCoverTextureMap = Boolean(alphaOverlays?.cover?.imageUrl);
  const hasPaperTextureMap = Boolean(alphaOverlays?.paper?.imageUrl);

  const rimEdge = Math.max(4, Math.min(9, Math.round(frameWidth * 0.62)));
  const bookShadowFilterLeft =
    pbrPhysics?.notebookFilterLeft ||
    `drop-shadow(-${Math.round(shadowSoftness * 0.52)}px ${Math.round(shadowSoftness * 0.62)}px ${Math.round(shadowSoftness * 0.95)}px rgba(32, 22, 13, 0.28)) drop-shadow(-3px ${Math.max(3, Math.round(shadowSpread * 0.65))}px ${Math.max(6, shadowSpread + 2)}px rgba(28, 19, 11, 0.2))`;
  const bookShadowFilterRight =
    pbrPhysics?.notebookFilterRight ||
    `drop-shadow(${Math.round(shadowSoftness * 0.16)}px ${Math.round(shadowSoftness * 0.62)}px ${Math.round(shadowSoftness * 0.95)}px rgba(32, 22, 13, 0.25)) drop-shadow(2px ${Math.max(3, Math.round(shadowSpread * 0.65))}px ${Math.max(6, shadowSpread + 2)}px rgba(28, 19, 11, 0.18))`;
  const bookShadowFilterCover =
    pbrPhysics?.notebookFilterClosed ||
    `drop-shadow(-${Math.round(shadowSoftness * 0.55)}px ${Math.round(shadowSoftness * 0.62)}px ${shadowSoftness}px rgba(32, 22, 14, 0.3)) drop-shadow(-3px ${Math.max(3, Math.round(shadowSpread * 0.55))}px ${Math.max(5, shadowSpread)}px rgba(32, 22, 14, 0.18))`;
  const raw4kCoverUrl = uncompressed4kTextures?.cover?.url;
  const raw4kNotebookUrl: string | undefined = undefined;

  const sideGlowShadow =
    sideGlow > 0
      ? `inset 0 0 ${Math.round(12 + sideGlow * 0.32)}px rgba(28, 18, 10, ${(
          0.1 +
          (sideGlow / 100) * 0.32
        ).toFixed(2)}), inset 0 1px 4px rgba(255,255,255,0.22)`
      : undefined;

  // Companion background closed book sitting slightly behind and to the left of the main book
  const bgProject = staggeredProjects[0] || null;
  // It is the same notebook, seen from behind as it moves to show its cover: it wears exactly the
  // notebook's own materials (whatever is applied to the notebook shows on it too).
  const bgLook: typeof bgProject = null;
  const bgCover: NotebookCoverType = bgLook?.notebook?.cover || notebook.cover;
  const bgCoverTint = bgLook ? bgLook.notebook?.coverTintHex : notebook.coverTintHex;
  const bgCoverScalePct = bgLook?.notebook?.patternScalePct ?? notebook.patternScalePct ?? 100;
  const resolvedBgPbrUrl = pbrCoverUrl; // the same notebook: its own cover picture
  const bgCoverStyle: React.CSSProperties | undefined = undefined;

  const renderDeskPageGrips = (side: NotebookPageSide) => {
    if (!deskPagination || isClosedCover) return null;
    const { page, count, onTurn } = deskPagination;
    return (
      <>
        {side==='right'?<DeskPageGrip direction="left" className="desk-sheet-corner desk-sheet-corner-right" label="اسحبي الزاوية اليمنى السفلية لتقليب الورقة" disabled={page+1>=count} onTurn={()=>onTurn(1)}>↶</DeskPageGrip>:<DeskPageGrip direction="right" className="desk-sheet-corner desk-sheet-corner-left" label="إرجاع الورقة السابقة" disabled={page<=1} onTurn={()=>onTurn(-1)}>↷</DeskPageGrip>}
        {side==='right'&&<div className="desk-notebook-turn"><span aria-live="polite">{toArabicDigits(page)}–{toArabicDigits(Math.min(page+1,count))} / {toArabicDigits(count)}</span>{deskPagination.onOpenSaved&&<button type="button" onClick={deskPagination.onOpenSaved}>الصفحات المحفوظة</button>}</div>}
      </>
    );
  };

  const renderPageSheet = (side: NotebookPageSide) => {
    const isActive = activeSide === side;
    const photos = side === 'right' ? currentSpread.rightPhotos || [] : currentSpread.leftPhotos || [];
    const pageStickers =
      side === 'right' ? currentSpread.rightStickers || [] : currentSpread.leftStickers || [];
    const stickies = (currentSpread.stickies || []).filter((st) => st.side === side);

    // Synchronize the 4-hour open spread window with live current time (Right: +0h..+2h, Left: +2h..+4h)
    const liveBlockStart = Math.floor(effectiveHourDec / 4) * 4;
    const spreadStartHour = (liveBlockStart + activeSpreadIdx * 4) % 24;
    const pageStartHour = (spreadStartHour + (side === 'right' ? 0 : 2)) % 24;
    const topHourSvg = formatMarginHourAscii(pageStartHour);
    const midHourSvg = formatMarginHourAscii(pageStartHour + 1);
    const pageNumVal = activeSpreadIdx * 2 + (side === 'right' ? 1 : 2);

    // Check if the live synchronized current time falls on this page's 2-hour window
    const deltaFromPageStart = ((effectiveHourDec - pageStartHour) + 24) % 24;
    const showSyncedRedTimeLine = deltaFromPageStart >= 0 && deltaFromPageStart < 2;
    const syncedLineTopPct = (deltaFromPageStart / 2) * 100;

    const finalHalf=projectedBook && side==='left' && (BOOK_SECTION_PAGES%2!==0) && (isPlansOpen ? safePlansPageIdx===BOOK_WRITING_SPREADS-1 : pageNumVal===BOOK_SECTION_PAGES+1 && !currentSpread.leftHtml && !currentSpread.leftDrawing && !photos.length && !pageStickers.length && !stickies.length);
    if(finalHalf) return !isPlansOpen && activeSpreadIdx+1<spreads.length
      ? <button type="button" className="m-auto rounded bg-[#f5e6ce] p-2 text-[#352b25]" onClick={()=>jumpToSpread(activeSpreadIdx+1)}>الصفحات المحفوظة</button>
      : null;

    if (isPlansOpen) {
      const paddedRows: (ProjectPlan | null)[] = Array.from(
        { length: PLANS_PER_SPREAD },
        (_, idx) => visiblePlans[idx] || null
      );
      const outlineBorder = 'border-[#8B6F47]/45 dark:border-[#C5A572]/35';
      const inkCls = 'text-[#2C241D] dark:text-[#F4EFE6]';
      const mutedInkCls = 'text-[#6E5F50] dark:text-[#B8AA99]';
      const canFlipNext = safePlansPageIdx < totalPlansSpreads - 1;
      const canFlipPrev = safePlansPageIdx > 0;

      return (
        <div data-part="notebook-paper"
          dir="rtl"
          data-nb-page={side}
          data-desk-turn-sheet={projectedBook ? '' : undefined}
          onClick={(e) => e.stopPropagation()}
          style={{ backgroundColor: 'var(--part-notebook-paper)' }}
          className={`relative min-h-[260px] sm:min-h-0 sm:h-full px-3 sm:px-4 pt-2.5 pb-3 flex flex-col justify-between transition-all overflow-hidden text-[12px] ${inkCls} ${paperClass} ${
            side === 'right' ? 'page-stack-right' : 'page-stack-left'
          }`}
        >
          {(raw4kNotebookUrl || paperCustomBgStyle) && (
            <div
              aria-hidden="true"
              style={{
                ...(raw4kNotebookUrl
                  ? {
                      backgroundImage: `url("${raw4kNotebookUrl}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center center',
                      opacity: 0.72,
                    }
                  : {
                      ...paperCustomBgStyle,
                      opacity: notebook.paperImageOpacity ?? 0.45,
                    }),
              }}
              className="pointer-events-none absolute inset-0 z-0"
            />
          )}
          <SeamlessAlphaPbrLayer
            config={undefined}
            lightAngleDeg={lightAngleDeg}
            roughnessIntensity={roughnessIntensity}
            isDark={isDark}
            maxResolution={pbrTextureResolution}
            zIndexClass="z-[1]"
          />
          

          {/* Top Bar: Strictly Add (+), Delete (-), and Edit on Right Page; Matching Spacer on Left Page */}
          <div className="relative z-10 h-7 mb-1.5 flex items-center justify-between gap-2 shrink-0">
            {side === 'right' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openAddPlanInline}
                  title="إضافة خطة"
                  aria-label="إضافة"
                  className={`h-6 w-6 rounded-none border ${outlineBorder} bg-transparent flex items-center justify-center cursor-pointer hover:border-[#2C241D] dark:hover:border-[#F4EFE6] transition-colors`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!activeSelectedPlan}
                  onClick={handleDeleteSelectedPlan}
                  title="حذف الخطة المحددة"
                  aria-label="حذف"
                  className={`h-6 w-6 rounded-none border ${outlineBorder} bg-transparent flex items-center justify-center cursor-pointer hover:border-[#A91E1E] hover:text-[#A91E1E] disabled:opacity-35 disabled:cursor-not-allowed transition-colors`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!activeSelectedPlan}
                  onClick={openEditPlanInline}
                  title="تعديل الخطة المحددة"
                  aria-label="تعديل"
                  className={`h-6 px-2 rounded-none border ${outlineBorder} bg-transparent inline-flex items-center gap-1 text-[12px] leading-none cursor-pointer hover:border-[#2C241D] dark:hover:border-[#F4EFE6] disabled:opacity-35 disabled:cursor-not-allowed transition-colors`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>تعديل</span>
                </button>
              </div>
            ) : (
              <div className={`text-[12px] font-mono tabular-nums ${mutedInkCls} select-none`}>
                {toArabicDigits(safePlansPageIdx + 1)} / {toArabicDigits(totalPlansSpreads)}
              </div>
            )}
          </div>

          {/* Inline Add / Edit Outline-Only Transparent Form on Right Page */}
          {side === 'right' && planFormMode && (
            <form
              onSubmit={handleSubmitPlanInline}
              style={{fontFamily:fontCss}} className={`raqim-plan-content relative z-20 mb-2 p-2 border ${outlineBorder} bg-transparent space-y-1.5 text-[12px] shrink-0`}
            >
              <div className="grid grid-cols-12 gap-1.5">
                <input
                  type="text"
                  required
                  value={draftPlanName}
                  onChange={(e) => setDraftPlanName(e.target.value)}
                  placeholder="اسم الخطة..."
                  className={`col-span-8 px-2 py-1 border ${outlineBorder} bg-transparent text-[12px] focus:outline-none`}
                />
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={draftPlanDays}
                  onChange={(e) => setDraftPlanDays(Math.max(1, Number(e.target.value) || 1))}
                  placeholder="الأيام"
                  className={`col-span-4 px-1.5 py-1 border ${outlineBorder} bg-transparent text-[12px] font-mono tabular-nums text-center focus:outline-none`}
                />
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                <select
                  value={draftPlanCategory}
                  onChange={(e) => setDraftPlanCategory(e.target.value as GoalCategory)}
                  className={`col-span-4 px-1.5 py-1 border ${outlineBorder} bg-transparent text-[12px] focus:outline-none`}
                >
                  <option value="khatma">ختمة</option>
                  <option value="fortification">تحصين</option>
                  <option value="daily_dhikr">ذكر يومي</option>
                </select>
                <input
                  type="text"
                  value={draftPlanTasksText}
                  onChange={(e) => setDraftPlanTasksText(e.target.value)}
                  placeholder="المهام (مفصولة بفاصلة)..."
                  className={`col-span-8 px-2 py-1 border ${outlineBorder} bg-transparent text-[12px] focus:outline-none`}
                />
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setPlanFormMode(null)}
                  className={`px-2 py-0.5 border ${outlineBorder} bg-transparent text-[12px] cursor-pointer`}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-0.5 border border-[#2C241D] dark:border-[#F4EFE6] bg-transparent font-bold text-[12px] cursor-pointer"
                >
                  حفظ
                </button>
              </div>
            </form>
          )}

          {/* Two-Page Split Outline-Only Transparent Table (12px font size) */}
          <div className="raqim-plan-content relative z-10 flex-1 min-h-0 overflow-y-auto flex flex-col" style={{fontFamily:fontCss,fontSize:fontSizePx,lineHeight:`${contentLineHeight}px`}}>
            {side === 'right' ? (
              <table
                className={`w-full ${
                  planFormMode ? '' : 'h-full'
                } border-collapse bg-transparent text-[12px] table-fixed`}
              >
                <thead>
                  <tr className="bg-transparent">
                    <th
                      className={`w-[52%] border ${outlineBorder} bg-transparent px-2 py-1.5 text-right font-alexandria font-bold text-[12px]`}
                    >
                      اسم الخطة
                    </th>
                    <th
                      className={`w-[24%] border ${outlineBorder} bg-transparent px-1.5 py-1.5 text-center font-alexandria font-bold text-[12px]`}
                    >
                      المدة
                    </th>
                    <th
                      className={`w-[24%] border ${outlineBorder} bg-transparent px-1.5 py-1.5 text-center font-alexandria font-bold text-[12px]`}
                    >
                      المهام
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paddedRows.map((plan, rowIdx) => {
                    const isRowSelected = Boolean(
                      plan && activeSelectedPlan && plan.id === activeSelectedPlan.id
                    );
                    return (
                      <tr
                        key={plan ? plan.id : `empty_r_${rowIdx}`}
                        onClick={() => plan && setSelectedPlanId(plan.id)}
                        className={`bg-transparent ${plan ? 'cursor-pointer' : ''}`}
                      >
                        <td
                          className={`border ${
                            isRowSelected
                              ? 'border-[#2C241D] dark:border-[#F4EFE6] font-bold'
                              : outlineBorder
                          } bg-transparent px-2 py-1.5 text-[12px] whitespace-normal break-words leading-snug align-middle`}
                        >
                          {plan ? plan.name : ''}
                        </td>
                        <td
                          className={`border ${
                            isRowSelected
                              ? 'border-[#2C241D] dark:border-[#F4EFE6]'
                              : outlineBorder
                          } bg-transparent px-1.5 py-1.5 text-center text-[12px] font-mono tabular-nums whitespace-nowrap align-middle`}
                        >
                          {plan ? `${toArabicDigits(plan.durationDays)} ي` : ''}
                        </td>
                        <td
                          className={`border ${
                            isRowSelected
                              ? 'border-[#2C241D] dark:border-[#F4EFE6]'
                              : outlineBorder
                          } bg-transparent px-1.5 py-1.5 text-center text-[12px] font-mono tabular-nums align-middle`}
                        >
                          {plan ? toArabicDigits(plan.tasks.length) : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full h-full border-collapse bg-transparent text-[12px] table-fixed">
                <thead>
                  <tr className="bg-transparent">
                    <th
                      className={`w-[58%] border ${outlineBorder} bg-transparent px-2 py-1.5 text-right font-alexandria font-bold text-[12px]`}
                    >
                      شريط المهام المرتبطة
                    </th>
                    <th
                      className={`w-[42%] border ${outlineBorder} bg-transparent px-2 py-1.5 text-right font-alexandria font-bold text-[12px]`}
                    >
                      مجموعات المهام
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paddedRows.map((plan, rowIdx) => {
                    const isRowSelected = Boolean(
                      plan && activeSelectedPlan && plan.id === activeSelectedPlan.id
                    );
                    const totalTasks = plan ? plan.tasks.length : 0;
                    const doneTasks = plan ? plan.tasks.filter((t) => t.isDone).length : 0;
                    return (
                      <tr
                        key={plan ? plan.id : `empty_l_${rowIdx}`}
                        onClick={() => plan && setSelectedPlanId(plan.id)}
                        className={`bg-transparent ${plan ? 'cursor-pointer' : ''}`}
                      >
                        <td
                          className={`border ${
                            isRowSelected
                              ? 'border-[#2C241D] dark:border-[#F4EFE6]'
                              : outlineBorder
                          } bg-transparent px-2 py-1.5 text-[12px] align-middle`}
                        >
                          {plan ? (
                            <div className="space-y-1">
                              {/* Outline-Only Segmented Associated Tasks Bar */}
                              <div
                                className={`w-full h-3.5 border ${outlineBorder} bg-transparent flex overflow-hidden`}
                                title={`${doneTasks} / ${totalTasks}`}
                              >
                                {totalTasks > 0 ? (
                                  plan.tasks.map((task, tIdx) => (
                                    <button
                                      key={task.id}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleTogglePlanTaskDone(plan.id, task.id);
                                      }}
                                      title={`${task.title}${task.isDone ? ' ✓' : ''}`}
                                      className={`flex-1 h-full transition-opacity cursor-pointer ${
                                        tIdx > 0 ? `border-r ${outlineBorder}` : ''
                                      } ${
                                        task.isDone
                                          ? 'bg-[#2C241D]/70 dark:bg-[#F4EFE6]/75'
                                          : 'bg-transparent hover:bg-[#8B6F47]/15'
                                      }`}
                                    />
                                  ))
                                ) : (
                                  <div className="w-full h-full bg-transparent" />
                                )}
                              </div>
                              <div className="flex items-center justify-between text-[12px] leading-none font-mono tabular-nums opacity-75">
                                <span>
                                  {toArabicDigits(doneTasks)}/{toArabicDigits(totalTasks)}
                                </span>
                              </div>
                            </div>
                          ) : null}
                        </td>
                        <td
                          className={`border ${
                            isRowSelected
                              ? 'border-[#2C241D] dark:border-[#F4EFE6]'
                              : outlineBorder
                          } bg-transparent px-2 py-1.5 text-[12px] leading-snug align-middle whitespace-normal break-words`}
                        >
                          {plan ? <span>{getPlanTaskGroupsLabel(plan)}</span> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {renderDeskPageGrips(side)}
          {!deskPagination && <div className="relative z-10 pt-1.5 flex items-center justify-between shrink-0 text-[12px]">
            {side === 'right' ? (
              <>
                <button
                  type="button"
                  disabled={!canFlipPrev}
                  onClick={() => triggerPlansFlip('prev')}
                  className={`inline-flex items-center gap-0.5 bg-transparent border-0 p-0 text-[12px] cursor-pointer transition-opacity ${
                    canFlipPrev ? 'opacity-85 hover:opacity-100' : 'opacity-25 cursor-default'
                  }`}
                  title={safePlansPageIdx > 0 ? 'الصفحة السابقة' : 'العودة للصفحة السابقة في الدفتر'}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span>السابق</span>
                </button>
                <span dir="ltr" className={`font-mono tabular-nums text-[12px] ${mutedInkCls}`}>
                  {toArabicDigits(safePlansPageIdx * 2 + 1 + (projectedBook ? BOOK_SECTION_PAGES : 0))}
                </span>
              </>
            ) : (
              <>
                <span dir="ltr" className={`font-mono tabular-nums text-[12px] ${mutedInkCls}`}>
                  {toArabicDigits(safePlansPageIdx * 2 + 2 + (projectedBook ? BOOK_SECTION_PAGES : 0))}
                </span>
                <button
                  type="button"
                  disabled={!canFlipNext}
                  onClick={() => triggerPlansFlip('next')}
                  className={`inline-flex items-center gap-0.5 bg-transparent border-0 p-0 text-[12px] cursor-pointer transition-opacity ${
                    canFlipNext ? 'opacity-85 hover:opacity-100' : 'opacity-25 cursor-default'
                  }`}
                  title="قلب الصفحة من اليسار لليمين لعرض خطط أخرى"
                >
                  <span>التالي</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>}

          {/* Realistic Cylindrical Specular Studio Highlight & Gutter Shadow */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-[14] ${
              side === 'right' ? 'book-page-highlight-right' : 'book-page-highlight-left'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-[15] ${
              side === 'right' ? 'book-page-shadow-right' : 'book-page-shadow-left'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 bottom-0 w-px z-[16] bg-[#1E130A]/35 dark:bg-black/60 ${
              side === 'right' ? 'left-0' : 'right-0'
            }`}
          />
        </div>
      );
    }

    return (
      <div data-part="notebook-paper"
        data-desk-turn-sheet={projectedBook ? '' : undefined}
        onClick={() => onSelectSide(side)}
        style={{ backgroundColor: 'var(--part-notebook-paper)' }}
        className={`relative min-h-[260px] sm:min-h-0 sm:h-full pt-3 pb-4 pr-2 sm:pr-3 pl-7 sm:pl-10 md:pl-12 flex flex-col justify-between transition-all cursor-text overflow-hidden ${paperClass} ${
          side === 'right' ? 'page-stack-right' : 'page-stack-left'
        } ${isActive ? 'ring-1 ring-[#8B6F47]/30 dark:ring-[#C5A572]/35' : ''}`}
      >
        {(raw4kNotebookUrl || paperCustomBgStyle) && (
          <div
            aria-hidden="true"
            style={{
              ...(raw4kNotebookUrl
                ? {
                    backgroundImage: `url("${raw4kNotebookUrl}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center center',
                    opacity: 0.72,
                  }
                : {
                    ...paperCustomBgStyle,
                    opacity: notebook.paperImageOpacity ?? 0.45,
                  }),
            }}
            className="pointer-events-none absolute inset-0 z-0"
          />
        )}

        <SeamlessAlphaPbrLayer
          config={undefined}
          lightAngleDeg={lightAngleDeg}
          roughnessIntensity={roughnessIntensity}
          isDark={isDark}
          maxResolution={pbrTextureResolution}
          zIndexClass="z-[1]"
        />
        

        {/* Delicate Vertical Margin Line on the Left of the Page separating Hour Marks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-[26px] sm:left-[36px] md:left-[44px] w-px bg-[#BA766C]/35 dark:bg-[#BA766C]/25 z-[2]"
        />

        {/* Subtle Mid-Page Hour Boundary Guide (separating Hour 1 and Hour 2 on this page) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#9E7549]/15 dark:border-[#C5A572]/15 z-[2]"
        />

        {/* Arabic-Indic Calligraphic SVG Hour Stamps in Left Margin Column */}
        <div
          aria-hidden="true"
          dir="ltr"
          className="pointer-events-none absolute left-0.5 sm:left-1.5 top-[6px] w-[24px] sm:w-[32px] md:w-[36px] flex items-center justify-center text-[8.5px] sm:text-[10px] font-bold text-[#3C3026] dark:text-[#E8DCCB] select-none z-[4]"
        >
          <SvgDigits value={topHourSvg} scaleMultiplier={1.08} />
        </div>
        <div
          aria-hidden="true"
          dir="ltr"
          className="pointer-events-none absolute left-0.5 sm:left-1.5 top-[50%] mt-0.5 w-[24px] sm:w-[32px] md:w-[36px] flex items-center justify-center text-[8.5px] sm:text-[10px] font-bold text-[#3C3026] dark:text-[#E8DCCB] select-none z-[4]"
        >
          <SvgDigits value={midHourSvg} scaleMultiplier={1.08} />
        </div>

        {/* Synchronized Horizontal Red Current-Time Line (matches side timeline board 1:1) */}
        {showSyncedRedTimeLine && (
          <div
            aria-hidden="true"
            style={{ top: `${syncedLineTopPct}%` }}
            className="notebook-red-time-line"
          />
        )}

        {/* Rich Text Editable Layer */}
        <div className="relative flex-1 min-h-[200px] sm:min-h-0 sm:overflow-y-auto pt-1 z-[10]">
          <div
            ref={side === 'right' ? rightEditorRef : leftEditorRef}
            contentEditable={activeTool === 'type'}
            suppressContentEditableWarning
            dir={textDir}
            onInput={(e) => handleEditorBlurOrInput(side, e.currentTarget.innerHTML)}
            onBlur={(e) => handleEditorBlurOrInput(side, e.currentTarget.innerHTML)}
            style={{
              fontFamily: fontCss,
              fontSize: `${fontSizePx}px`,
              color: isDark && inkColor === '#2C241D' ? '#F4EFE6' : inkColor,
              lineHeight: `${contentLineHeight}px`,
              top: `${contentTop}px`,
            }}
            data-placeholder=""
            className={`raqim-notebook-content relative z-10 w-full min-h-[180px] sm:min-h-full focus:outline-none ${
              activeTool !== 'type' ? 'pointer-events-none select-none' : ''
            }`}
          />

          {/* Embedded Photos inside Page */}
          {photos.length > 0 && (
            <div className="relative z-10 grid grid-cols-2 gap-2 mt-3 pt-2 border-t border-[#9E7549]/15">
              {photos.map((ph) => (
                <figure
                  key={ph.id}
                  className="group relative bg-[#FAF7F0] dark:bg-[#1E1914] p-1.5 rounded-lg border border-[#C7B9A8]/60 dark:border-[#3E332A] shadow-sm"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemovePhoto(side, ph.id);
                    }}
                    className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#872818] text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer shadow"
                    title="حذف الصورة"
                  >
                    <X className="w-3 h-3" />
                  </button>
                  <img
                    src={ph.dataUrl}
                    alt={ph.caption || ''}
                    className="w-full h-22 object-cover rounded"
                  />
                  {ph.caption && (
                    <figcaption className="mt-1 text-[9px] text-center text-[#6E5F50] dark:text-[#B8AA99] truncate">
                      {ph.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}

          {/* Embedded Page Stickers */}
          {pageStickers.map((stk) => (
            <div
              key={stk.id}
              style={{
                left: `${stk.xPct}%`,
                top: `${stk.yPct}%`,
                width: `${stk.widthPx}px`,
                transform: `rotate(${stk.rotationDeg || 0}deg)`,
              }}
              className="group absolute z-12 select-none"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemovePageSticker(side, stk.id);
                }}
                className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-[#872818] text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer z-20"
                title="إزالة الملصق"
              >
                <X className="w-2.5 h-2.5" />
              </button>
              <img
                src={stk.imageDataUrl}
                alt={stk.title || ''}
                className="w-full h-auto object-contain drop-shadow-sm pointer-events-none"
              />
            </div>
          ))}

          {/* Sticky Notes */}
          {stickies.map((note) => (
            <div
              key={note.id}
              style={{ left: `${note.x}px`, top: `${note.y}px` }}
              onClick={(e) => e.stopPropagation()}
              className={`atelier-sticky-note atelier-sticky-${note.color} transition-opacity duration-700 ${
                flipState ? 'opacity-25' : 'opacity-100'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  updateActiveSpread({
                    stickies: (currentSpread.stickies || []).filter((x) => x.id !== note.id),
                  })
                }
                className="float-left text-[#6E3427] opacity-60 hover:opacity-100 cursor-pointer"
                title="حذف الملاحظة"
              >
                <X className="w-3 h-3" />
              </button>
              <textarea
                value={note.text}
                style={{fontFamily:fontCss,fontSize:fontSizePx,lineHeight:`${contentLineHeight}px`,position:'relative',top:contentTop}}
                onChange={(e) =>
                  updateActiveSpread({
                    stickies: (currentSpread.stickies || []).map((x) =>
                      x.id === note.id ? { ...x, text: e.target.value } : x
                    ),
                  })
                }
                rows={3}
                placeholder={note.color === 'plain' ? 'اكتبي هنا…' : undefined}
                className="w-full bg-transparent text-[10.5px] leading-snug text-[#2C241D] focus:outline-none resize-none"
              />
            </div>
          ))}

          {/* Freehand Canvas Layer */}
          <canvas
            ref={side === 'right' ? rightCanvasRef : leftCanvasRef}
            width={420}
            height={380}
            onPointerDown={(e) => handleCanvasPointerDown(side, e)}
            onPointerMove={(e) => handleCanvasPointerMove(side, e)}
            onPointerUp={() => handleCanvasPointerUp(side)}
            className={`absolute inset-0 w-full h-full z-11 transition-opacity duration-700 ${
              flipState ? 'opacity-25' : 'opacity-100'
            } ${activeTool === 'type' ? 'pointer-events-none' : 'cursor-crosshair touch-none'}`}
          />
        </div>

        {renderDeskPageGrips(side)}

        {/* Minimal Page Corner Number */}
        <span
          dir="ltr"
          className={`pointer-events-none absolute bottom-2 text-[9.5px] font-bold text-[#7A6B5C] dark:text-[#A99A88] select-none inline-flex items-center z-[12] ${
            side === 'right' ? 'right-3' : 'left-3'
          }`}
        >
          {projectedBook && pageNumVal > BOOK_SECTION_PAGES ? <span>صفحة محفوظة</span> : <SvgDigits value={pageNumVal} scaleMultiplier={1.08} />}
        </span>

        {/* Realistic Cylindrical Specular Studio Highlight across the Page Arch */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[14] ${
            side === 'right' ? 'book-page-highlight-right' : 'book-page-highlight-left'
          }`}
        />

        {/* Realistic Deep Curved Gutter & Edge Ambient Occlusion Shadow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[15] ${
            side === 'right' ? 'book-page-shadow-right' : 'book-page-shadow-left'
          }`}
        />

        {/* Razor-thin Center Binding Seam Crease */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 bottom-0 w-px z-[16] bg-[#1E130A]/35 dark:bg-black/60 ${
            side === 'right' ? 'left-0' : 'right-0'
          }`}
        />
      </div>
    );
  };

  // The book's box comes from its margins (nbFrame); --nb-h carries its height to what hangs off it (strap, charm).
  const nbH = typeof nbFrame?.height === 'string' ? nbFrame.height : undefined;
  const dropStyle = {
    ...nbFrame,
    '--book-drop-y': notebookLowered ? '25vh' : '0px',
    '--nb-ratio': String(pageRatio),
    ...(nbH ? { '--nb-h': nbH } : {}),
  } as React.CSSProperties;
  // The companion book behind it: one page wide, peeking out a little above and to the left of the open book.
  const backStyle: React.CSSProperties | undefined = nbFrame
    ? (() => {
        const L = parseFloat(String(nbFrame.left));
        const T = parseFloat(String(nbFrame.top));
        const W = parseFloat(String(nbFrame.width));
        const H = parseFloat(String(nbFrame.height));
        return { position: 'absolute', left: `${L - 60}px`, top: `${T - 24}px`, bottom: 'auto', width: `${W / 2}px`, height: `${H}px` };
      })()
    : undefined;

  return (
    <>
      {/* Background Stacked Closed Book (الغلاف الخلفي: 20vw × 50vh behind left edge, ~40px peek) */}
      {!projectedBook && <button
        type="button"
        onClick={() => {
          if (bgProject && onSelectProject) {
            playPaperRustleSound(soundOn);
            onSelectProject(bgProject.id);
          } else if (onOpenNewBookModal) {
            onOpenNewBookModal();
          }
        }}
        data-tip={bgProject ? `فتح كتاب: ${bgProject.name}` : 'إنشاء كتاب إضافي'}
        aria-label={bgProject ? `فتح كتاب ${bgProject.name}` : 'كتاب مرافق'}
        style={{
          ...(raw4kCoverUrl && !coverPbrPairActive
            ? {
                backgroundImage: `url("${raw4kCoverUrl}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center center',
              }
            : bgCoverStyle),
          ...(pbrPhysics ? { boxShadow: pbrPhysics.coverShadow } : undefined),
          ['--nb-ratio' as string]: String(pageRatio),
          ...backStyle,
          rotate: "-20deg",
          transformOrigin: "center center",
          overflow: "visible",
        }}
        className={`hidden sm:block rounded-l-[7px] rounded-r-[3px] cover-${bgCover} closed-book-page-edge overflow-hidden cursor-pointer hover:-translate-y-1 transition-transform ${
          hoverClosed ? 'pointer-events-none' : 'pointer-events-auto'
        } ${
          desktopPositioned
            ? isClosedCover
              ? 'desk-back-cover-closed'
              : 'desk-back-cover-open'
            : 'absolute left-0 top-0 z-0 w-[268px] sm:w-[300px] h-[345px] sm:h-[395px]'
        }`}
      >
        {!projectedBook && !coverPbrPairActive && (
          <SeamlessAlphaPbrLayer
            config={alphaOverlays?.cover}
            lightAngleDeg={lightAngleDeg}
            roughnessIntensity={roughnessIntensity}
            isDark={isDark}
            maxResolution={pbrTextureResolution}
            zIndexClass="z-[9]"
          />
        )}
        
        {/* Right Stitched Leather Spine (RTL Companion Book — Binding on Right, Opening Edge on Left) */}
        {!spineHidden && (
          <>
            <div data-part="notebook-binding"
              style={{
                width: `${Math.max(10, Math.min(44, bgLook?.notebook?.spineWidthPx ?? spineWidthPx))}px`,
                ...(true
                  ? {
                      backgroundColor: 'var(--part-notebook-binding)',
                      backgroundImage: 'none',
                    }
                  : leatherSpineTex
                  ? { backgroundImage: `url("${leatherSpineTex}")`, backgroundSize: '140px 140px' }
                  : undefined),
                ...(spineCustomBgStyle || undefined),
                borderLeft:
                  spineStitchStyle === 'none'
                    ? 'none'
                    : `1px ${spineStitchStyle} ${spineStitchHex}`,
              }}
              className="stitched-leather-spine absolute top-0 bottom-0 right-0 overflow-hidden"
            >
              <SeamlessAlphaPbrLayer
                config={alphaOverlays?.spine}
                lightAngleDeg={lightAngleDeg}
                roughnessIntensity={roughnessIntensity}
                isDark={isDark}
                maxResolution={pbrTextureResolution}
                zIndexClass="z-[2]"
              />
            </div>
            {/* Realistic Vertical Bookbinding Hinge Crease (immediately left of the right-side leather spine) */}
            <div
              aria-hidden="true"
              style={{
                right: `${Math.max(10, Math.min(44, bgLook?.notebook?.spineWidthPx ?? spineWidthPx))}px`,
              }}
              className="closed-cover-hinge-groove absolute top-0 bottom-0 w-[7px] pointer-events-none z-10"
            />
          </>
        )}
        {/* Directional Studio Light Sheen across Cover */}
        <div
          aria-hidden="true"
          className="closed-cover-studio-sheen absolute inset-0 pointer-events-none z-10"
        />
        {(notebook?.coverItems?.length ?? 0) > 0 && <NotebookCoverItems items={notebook?.coverItems || []} />}
        {bgCoverTint && (
          <div
            style={{ backgroundColor: 'transparent', opacity: 0 }}
            className="absolute inset-0 pointer-events-none"
          />
        )}
      </button>}

      {/* Foreground Active Studio Book (3D .book-scene > .notebook: Open 40vw × 50vh | Closed folds right page -180° over left) */}
      <div
        ref={nbFrameRef}
        data-desk-projected="notebook"
        data-desk-page-side={deskPagination?.side}
        data-physical-book={projectedBook ? (isPlansOpen ? 'plans' : 'writing') : undefined}
        style={dropStyle}
        className={`book-scene mt-8 sm:mt-0 ${
          desktopPositioned
            ? isClosedCover
              ? 'desk-closed-book'
              : 'desk-open-book'
            : 'relative z-10 w-full flex justify-center sm:justify-start'
        }`}
      >
        <div
          dir="ltr"
          className={`notebook w-full max-w-[540px] sm:max-w-none h-[365px] sm:h-full relative ${
            isClosedCover ? 'is-closed' : ''
          }`}
        >
          {/* «الخطط»: the one strap, lying in the middle of the book (its old tab shapes are gone) */}
          {onSetPlansOpen && (
            <PlansStrap
              active={isPlansOpen && !isClosedCover}
              closed={isClosedCover}
              disabled={hoverClosed}
              charm={calPrefs?.plansRibbonCharm ?? 'tag'}
              charmImageUrl={calPrefs?.plansRibbonCharmImageUrl}
              heightShare={0.57 * (Math.max(60, Math.min(160, calPrefs?.plansRibbonScalePct ?? 100)) / 100)}
              bandImageUrl={calPrefs?.plansStrapBandImageUrl}
              offsetPx={calPrefs?.plansStrapOffsetPx}
              yPx={calPrefs?.plansStrapYPx}
              colorHex={projectedBook ? '#9e1530' : calPrefs?.plansStrapColorHex}
              glossPct={calPrefs?.plansStrapGlossPct}
              depthPct={calPrefs?.plansStrapDepthPct}
              onPull={() => {
                playPaperRustleSound(soundOn);
                if (onOpenPlansManager) {
                  onOpenPlansManager();
                  return;
                }
                if (isClosedCover) {
                  onSetClosedCover(false);
                  onSetPlansOpen(true);
                } else {
                  onSetPlansOpen(!isPlansOpen);
                }
              }}
            />
          )}

          {/* Photos and writing she laid on the closed cover */}
          {isClosedCover && !hoverClosed && (notebook?.coverItems?.length ?? 0) > 0 && (
            <NotebookCoverItems items={notebook?.coverItems || []} />
          )}

          {/* Ribbons hanging out of the bottom of the open book (pages and sections) */}
          {!isPlansOpen && !hoverClosed && (notebook?.bookmarks?.length ?? 0) > 0 && (
            <NotebookRibbons
              lightAngleDeg={lightAngleDeg}
              onCover={isClosedCover}
              bookmarks={notebook?.bookmarks || []}
              spreadIds={spreads.map((sp) => sp.id)}
              activeSpreadId={currentSpread?.id}
              renameId={ribbonToName}
              onRenamed={() => setRibbonToName(null)}
              onJump={jumpToSpread}
              onChange={(next) => commitNotebook((cur) => ({ ...cur, bookmarks: next }))}
            />
          )}
          {ribbonsPanelAt && notebook && (
            <RibbonsPanel
              anchor={ribbonsPanelAt}
              onClose={() => setRibbonsPanelAt(null)}
              bookmarks={notebook.bookmarks || []}
              spreadIds={spreads.map((sp) => sp.id)}
              activeSpreadIdx={activeSpreadIdx}
              onChange={(next) => commitNotebook((cur) => ({ ...cur, bookmarks: next }))}
              coverItems={notebook.coverItems || []}
              onCoverItems={(next) => commitNotebook((cur) => ({ ...cur, coverItems: next }))}
              pageRatio={calPrefs?.notebookPageRatio ?? A5_PAGE_RATIO}
              onJump={jumpToSpread}
              calPrefs={calPrefs}
              onUpdateCalPrefs={onUpdateCalPrefs}
            />
          )}

          {/* LEFT HALF: Hardcover Rim + Multi-Layer Paper Stack + Arched Left Page (03:00 / 04:00) */}
          <div
            dir="rtl"
            style={{
              filter: bookShadowFilterLeft,
              paddingTop: `${rimEdge}px`,
              paddingBottom: `${rimEdge + 2}px`,
              paddingLeft: `${rimEdge + 2}px`,
              paddingRight: '0px',
              boxShadow: sideGlowShadow,
              ...(raw4kCoverUrl && !coverPbrPairActive
                ? {
                    backgroundImage: `url("${raw4kCoverUrl}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center center',
                  }
                : coverInlineTex),
            }}
            className={`book-board-left relative z-[2] w-1/2 h-full ${coverClass} overflow-hidden flex flex-col ${
              isClosedCover ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {!projectedBook && !coverPbrPairActive && (
              <SeamlessAlphaPbrLayer
                config={alphaOverlays?.cover}
                lightAngleDeg={lightAngleDeg}
                roughnessIntensity={roughnessIntensity}
                isDark={isDark}
                maxResolution={pbrTextureResolution}
                zIndexClass="z-[2]"
              />
            )}
            
            {notebook.coverTintHex && (
              <div
                style={{ backgroundColor: 'transparent', opacity: 0 }}
                className="absolute inset-0 pointer-events-none"
              />
            )}

            {/* Recessed Center Spine Cradle peeking softly at the top & bottom V-notches behind the arched page */}
            <div
              aria-hidden="true"
              className="book-spine-valley-cradle pointer-events-none absolute top-0 bottom-0 right-0 w-[14px] z-[2]"
            />

            {/* Stacked Paper Block (Outer Left Page Thickness + Curved Bottom Edge) */}
            <div className="book-paper-block-left relative z-10 flex-1 min-h-0 flex flex-col">
              {/* Subtle Curved Bottom Page-Stack Striations */}
              <div
                aria-hidden="true"
                className="book-bottom-pages-edge-left pointer-events-none absolute left-[10px] right-0 bottom-0 h-[5px] z-[1]"
              />
              {/* Stepped Under-Sheet Arch peeking softly behind top sheet */}
              <div
                aria-hidden="true"
                className="book-underleaf-left pointer-events-none absolute top-[2px] bottom-[2px] left-[6px] right-0 z-[2]"
              />
              {/* Top Arched Interactive Page Sheet */}
              <div className="relative z-[5] flex-1 min-h-0 flex flex-col">
                {renderPageSheet('left')}
              </div>
            </div>
          </div>

          {/* RIGHT HALF (.right-page): Hinges around left center (-180deg when closed) */}
          <div
            onClick={() => {
              if (isClosedCover && !hoverClosed) {
                playPaperRustleSound(soundOn);
                onSetClosedCover(false);
              }
            }}
            className={`right-page relative w-1/2 h-full ${
              isClosedCover && hoverClosed ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {/* Inner Face (.right-page-inner): Hardcover Rim + Multi-Layer Paper Stack + Arched Right Page (01:00 / 02:00) */}
            <div
              dir="rtl"
              style={{
                filter: bookShadowFilterRight,
                paddingTop: `${rimEdge}px`,
                paddingBottom: `${rimEdge + 2}px`,
                paddingRight: `${rimEdge + 2}px`,
                paddingLeft: '0px',
                boxShadow: sideGlowShadow,
                ...(raw4kCoverUrl && !coverPbrPairActive
                  ? {
                      backgroundImage: `url("${raw4kCoverUrl}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center center',
                    }
                  : coverInlineTex),
              }}
              className={`book-board-right right-page-inner absolute inset-0 ${coverClass} overflow-hidden flex flex-col`}
            >
              {!projectedBook && !coverPbrPairActive && (
                <SeamlessAlphaPbrLayer
                  config={alphaOverlays?.cover}
                  lightAngleDeg={lightAngleDeg}
                  roughnessIntensity={roughnessIntensity}
                  isDark={isDark}
                  maxResolution={pbrTextureResolution}
                  zIndexClass="z-[2]"
                />
              )}
              
              {notebook.coverTintHex && (
                <div
                  style={{ backgroundColor: 'transparent', opacity: 0 }}
                  className="absolute inset-0 pointer-events-none"
                />
              )}

              {currentSpread.bookmarked && (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    updateActiveSpread({ bookmarked: false });
                  }}
                  title="شريط مرجعي"
                  className="bookmark-ribbon"
                />
              )}

              {/* Recessed Center Spine Cradle peeking softly at the top & bottom V-notches behind the arched page */}
              <div
                aria-hidden="true"
                className="book-spine-valley-cradle pointer-events-none absolute top-0 bottom-0 left-0 w-[14px] z-[2]"
              />

              {/* Stacked Paper Block (Outer Right Page Thickness + Curved Bottom Edge) */}
              <div className="book-paper-block-right relative z-10 flex-1 min-h-0 flex flex-col">
                {/* Subtle Curved Bottom Page-Stack Striations */}
                <div
                  aria-hidden="true"
                  className="book-bottom-pages-edge-right pointer-events-none absolute right-[10px] left-0 bottom-0 h-[5px] z-[1]"
                />
                {/* Stepped Under-Sheet Arch peeking softly behind top sheet */}
                <div
                  aria-hidden="true"
                  className="book-underleaf-right pointer-events-none absolute top-[2px] bottom-[2px] right-[6px] left-0 z-[2]"
                />
                {/* Top Arched Interactive Page Sheet */}
                <div className="relative z-[5] flex-1 min-h-0 flex flex-col">
                  {renderPageSheet('right')}
                </div>
              </div>

              {/* Subtle Turning Page Leaf Overlay when switching spreads */}
              {flipState && !isClosedCover && (
                <div
                  aria-hidden="true"
                  className={`hidden sm:block pointer-events-none absolute top-[6px] bottom-[10px] right-[14px] left-[2px] z-30 page-stack-right paper-ruled border-l border-[#C7B9A8] shadow-2xl ${
                    flipState === 'open' ? 'atelier-flip-leaf-open' : 'atelier-flip-leaf-close'
                  }`}
                >
                  <div className="absolute top-0 bottom-0 left-[38px] w-px bg-[#BA766C]/35" />
                </div>
              )}
            </div>

            {/* Outer Front Cover (.front-cover): Pre-rotated 180deg, folds upright on top when closed */}
            <div
              dir="rtl"
              style={{
                filter: bookShadowFilterCover,
                ...(raw4kCoverUrl && !coverPbrPairActive
                  ? {
                      backgroundImage: `url("${raw4kCoverUrl}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center center',
                    }
                  : coverInlineTex),
                ...(pbrPhysics ? { boxShadow: pbrPhysics.coverShadow } : undefined),
              }}
              className={`front-cover absolute inset-0 rounded-l-[7px] rounded-r-[3px] ${coverClass} closed-book-page-edge overflow-hidden flex flex-col items-center ${
                isClosedCover && !hoverClosed
                  ? 'cursor-pointer pointer-events-auto'
                  : 'pointer-events-none'
              }`}
            >
              {!projectedBook && !coverPbrPairActive && (
                <SeamlessAlphaPbrLayer
                  config={alphaOverlays?.cover}
                  lightAngleDeg={lightAngleDeg}
                  roughnessIntensity={roughnessIntensity}
                  isDark={isDark}
                  maxResolution={pbrTextureResolution}
                  zIndexClass="z-[9]"
                />
              )}
              
              {/* Right Stitched Side Binding / Leather Spine (RTL Orientation: Spine on Right, Opening Edge on Left) */}
              {!spineHidden && (
                <>
                  <div data-part="notebook-binding"
                    style={{
                      width: `${spineWidthPx}px`,
                      ...(true
                        ? {
                            backgroundColor: 'var(--part-notebook-binding)',
                            backgroundImage: 'none',
                          }
                        : leatherSpineTex
                        ? { backgroundImage: `url("${leatherSpineTex}")`, backgroundSize: '140px 140px' }
                        : undefined),
                      ...(spineCustomBgStyle || undefined),
                      borderLeft:
                        spineStitchStyle === 'none'
                          ? 'none'
                          : `1px ${spineStitchStyle} ${spineStitchHex}`,
                    }}
                    className="stitched-leather-spine absolute top-0 bottom-0 right-0 z-10 overflow-hidden"
                  >
                    <SeamlessAlphaPbrLayer
                      config={alphaOverlays?.spine}
                      lightAngleDeg={lightAngleDeg}
                      roughnessIntensity={roughnessIntensity}
                      isDark={isDark}
                      maxResolution={pbrTextureResolution}
                      zIndexClass="z-[2]"
                    />
                  </div>
                  {/* Realistic Vertical Bookbinding Hinge Crease (left of right-side leather spine) */}
                  <div
                    aria-hidden="true"
                    style={{ right: `${spineWidthPx}px` }}
                    className="closed-cover-hinge-groove absolute top-0 bottom-0 w-[7px] pointer-events-none z-10"
                  />
                </>
              )}
              {/* Crisp Left Fore-Edge Opening Rim Highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-0 w-[3px] z-10 bg-gradient-to-r from-[#FFF8EC]/35 via-[#EFE8DB]/15 to-transparent"
              />
              {/* Directional Studio Light Sheen across Cover */}
              <div
                aria-hidden="true"
                className="closed-cover-studio-sheen absolute inset-0 pointer-events-none z-10"
              />

              {notebook.coverTintHex && (
                <div
                  style={{ backgroundColor: 'transparent', opacity: 0 }}
                  className="absolute inset-0 pointer-events-none"
                />
              )}
              <div
                style={{ boxShadow: sideGlowShadow }}
                className="absolute inset-0 pointer-events-none rounded-l-[7px] rounded-r-[3px]"
              />

              {/* Ready name card (picture template) */}
              {!plateHidden && plateTemplateById(plateShape) && (() => {
                const tpl = plateTemplateById(plateShape)!;
                const [tt, tr, tb, tl] = tpl.text;
                return (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      top: `${plateOffsetPct}%`,
                      transform: plateBaseTransform,
                      width: tpl.width,
                      aspectRatio: `${tpl.ratio}`,
                      backgroundImage: `url(${tpl.url})`,
                    }}
                    className="cover-label-template absolute z-20 mr-4 bg-no-repeat bg-[length:100%_100%]"
                  >
                    <div
                      className="absolute flex items-center justify-center"
                      style={{
                        top: `${tt}%`,
                        right: `${tr}%`,
                        bottom: `${tb}%`,
                        left: `${tl}%`,
                        // the name follows the paper's tilt
                        transform: tpl.angle ? `rotate(${tpl.angle}deg)` : undefined,
                      }}
                    >
                      <input
                        type="text"
                        value={notebook.coverTitle ?? project.name}
                        onChange={(e) => commitNotebook((cur) => ({ ...cur, coverTitle: e.target.value }))}
                        aria-label="اسم الدفتر"
                        style={{
                          color: notebook.plateTextHex || tpl.ink,
                          // the name's size follows the size of the paper
                          fontSize: `${(plateFontPx(tpl, tpl.width, notebook.coverTitle ?? project.name) * (notebook.plateFontScalePct ?? 100)) / 100}px`,
                          fontFamily: notebook.plateFontCss || undefined,
                        }}
                        className="w-full text-center bg-transparent font-alexandria font-bold leading-tight focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Cover Bookplate Card (بطاقة الغلاف: صورة، شكل، لون، ملمس) */}
              {!plateHidden && !plateTemplateById(plateShape) && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    top: `${plateOffsetPct}%`,
                    transform: plateFullTransform,
                    ...plateShapeOuterStyle,
                    ...(notebook.plateBgHex ? { background: notebook.plateBgHex } : undefined),
                    ...(notebook.plateBorderHex
                      ? {
                          borderColor: notebook.plateBorderHex,
                          boxShadow: `0 4px 12px rgba(24,16,8,0.22), inset 0 0 0 2px ${notebook.plateBorderHex}33`,
                        }
                      : undefined),
                  }}
                  className={`cover-label-plate plate-${plateStyle} absolute z-20 w-[136px] sm:w-[152px] p-1 text-center mr-4 overflow-hidden`}
                >
                  {plateCustomBgStyle && (
                    <div
                      aria-hidden="true"
                      style={plateCustomBgStyle}
                      className="pointer-events-none absolute inset-0 z-0"
                    />
                  )}
                  <SeamlessAlphaPbrLayer
                    config={alphaOverlays?.cover_plate}
                    lightAngleDeg={lightAngleDeg}
                    roughnessIntensity={roughnessIntensity}
                    isDark={isDark}
                    maxResolution={pbrTextureResolution}
                    zIndexClass="z-[1]"
                  />
                  <div
                    style={{
                      borderRadius: plateShapeInnerRadius,
                      ...(notebook.plateBorderHex
                        ? { borderColor: `${notebook.plateBorderHex}99` }
                        : undefined),
                    }}
                    className={`cover-label-plate-inner relative z-[2] px-2.5 py-2.5 space-y-1 ${
                      plateShape === 'arch' ? 'pt-4' : ''
                    } ${plateShape === 'oval' ? 'px-4 py-3' : ''}`}
                  >
                    <input
                      type="text"
                      value={notebook.coverTitle ?? project.name}
                      onChange={(e) =>
                        commitNotebook((cur) => ({ ...cur, coverTitle: e.target.value }))
                      }
                      style={{
                        ...(notebook.plateTextHex ? { color: notebook.plateTextHex } : undefined),
                        fontFamily: notebook.plateFontCss || undefined,
                        fontSize: notebook.plateFontScalePct ? `${(12 * notebook.plateFontScalePct) / 100}px` : undefined,
                      }}
                      className={`w-full text-center bg-transparent font-alexandria font-bold text-xs focus:outline-none ${
                        !notebook.plateTextHex
                          ? plateStyle === 'dark_wide'
                            ? 'text-[#FAF7F0]'
                            : 'text-[#2C241D]'
                          : ''
                      }`}
                    />
                    <div
                      style={notebook.plateTextHex ? { color: notebook.plateTextHex } : undefined}
                      className="text-[9px] opacity-55 select-none leading-none"
                    >
                      ❦
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Physical 3D RTL Page-Flip Leaf (flips Left -> Right for next, Right -> Left when returning to previous page) */}
          {!isClosedCover && plansFlipDir && (
            <div data-part="notebook-paper"
              aria-hidden="true"
              style={{
                top: `${rimEdge}px`,
                bottom: `${rimEdge + 4}px`,
                backgroundColor: 'var(--part-notebook-paper)',
                ...(plansFlipDir === 'next'
                  ? { left: `${rimEdge + 4}px`, width: `calc(50% - ${rimEdge + 4}px)` }
                  : { right: `${rimEdge + 4}px`, width: `calc(50% - ${rimEdge + 4}px)` }),
              }}
              className={`hidden sm:block pointer-events-none absolute z-30 ${paperClass} border border-[#9E7549]/40 ${
                plansFlipDir === 'next' ? 'atelier-flip-leaf-rtl-next' : 'atelier-flip-leaf-rtl-prev'
              }`}
            />
          )}
        </div>
      </div>
    </>
  );
};
