import { useContentFont, fittedTextHeight } from '../utils/contentTypography';
import React, { useEffect, useRef, useState } from 'react';
import { MARGIN_LABELS, type ScreenMargins } from '../utils/screenFrame';
import { createPortal } from 'react-dom';
import { rotateImageUrl } from '../utils/rotateImage';
import { ElementStudio, type StudioAdapter } from './ElementStudio';
import { getBoardStyle, setBoardStyle } from '../utils/boardStyle';
import { getFx, setFx } from '../utils/surfaceFx';
import { CALENDAR_FRAME_DEFAULT, readParts, TIMELINE_FRAME_DEFAULT, useParts, writeLook, writeParts, type PartKey } from '../utils/partsStore';
import { USER_LIBRARY_MAX, compressPicture } from '../utils/compressPicture';
import { generateProcedural, parseProceduralId, proceduralFile } from '../utils/proceduralMaterials';
import { CharmThumb, RIBBON_CHARMS } from './RibbonCharm';
import { PLATE_TEMPLATE_GROUPS } from '../utils/plateTemplates';
import {
  MATERIALS_EVENT,
  MaterialsPanelRow,
  MaterialsRequest,
  MaterialTarget,
  READY_COVERS,
  READY_TEXTURES,
  readyCoverById,
  readyTextureById,
  readyTextureFile,
  urlToDataUrl,
} from '../utils/readyTextures';
import { Archive, ArrowDown, ArrowLeftRight, ArrowUp, Book, Bookmark, BookOpen, CalendarCheck, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Clock, Compass, Eye, EyeOff, FileText, Hash, Layers, ListChecks, MapPin, Maximize, MoveHorizontal, Palette, PanelLeft, PanelRight, PenLine, Plus, Printer, RefreshCw, Repeat, RotateCcw, RotateCw, Save, Scan, SlidersHorizontal, Sticker, Trash2, Trees, Type, Upload, Volume2, VolumeX, X } from 'lucide-react';
import {
  AlphaOverlayTargetId,
  CalendarStylePreferences,
  CommunitySticker,
  GanttMode,
  NotebookPlateShape,
  OutputsSubTab,
  PbrCoverEngineMode,
  PlansRibbonShape,
  ProjectNotebookData,
  ProjectPlan,
  SavedAtelierPreset,
} from '../types';
import { A5_PAGE_RATIO } from '../types';
import { compressBackgroundImageFile } from '../utils/atelierTextures';
import { processCustomRibbonShapeFile } from '../utils/stickerProcessor';
import {
  LayeredShadowPhysics,
  TactileSurfaceId,
} from '../utils/tactilePbrEngine';
import { DeviceFontMenu } from './DeviceFontMenu';

export interface Loaded4kTextureInfo {
  url: string;
  name: string;
  width: number;
  height: number;
  sizeMb: string;
}

export type AtelierDrawerTab = 'pages' | 'font' | 'design' | 'pbr' | 'stickers' | 'desk' | null;
export type RailFlyoutGroup = 'modes' | 'tools' | 'books' | null;
export type NotebookActiveTool = 'type' | 'draw' | 'eraser';
type SahifaBgTarget = AlphaOverlayTargetId;
type DesignCategoryTab = 'notebook' | 'calendar' | 'timeline' | 'other';

const ZebraTextureIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="1.5" y="1.5" width="21" height="21" rx="2.5" fill="#F4F2EE" stroke="currentColor" strokeWidth="1" strokeOpacity="0.25" />
    <clipPath id="zebraIconClip">
      <rect x="2" y="2" width="20" height="20" rx="2" />
    </clipPath>
    <g clipPath="url(#zebraIconClip)" fill="#1A1917">
      <path d="M1 3C5 4 7 9 12 11C16 12.5 19 16 23 20V23H19C16 18 13 15 9 13C5 11 3 8 1 6V3Z" />
      <path d="M8 1C11 4 14 7 19 9C21 10 22 11 23 13V16C20 13 17 11 14 9.5C10 7.5 8 4 5 1H8Z" />
      <path d="M15 1C18 3 20 5 23 7V10C19 7 16 4.5 12 1H15Z" />
      <path d="M1 10C4 12 7 15 10 18C12 20 13 21.5 14 23H10.5C9 20.5 7 18 4.5 16C3 14.8 2 14 1 13V10Z" />
      <path d="M1 16.5C3.5 18 5.5 20 7.5 23H4.5C3 21 2 19.8 1 19V16.5Z" />
    </g>
  </svg>
);

const DESIGN_CATEGORY_SECTIONS: Record<
  DesignCategoryTab,
  Array<{ target: SahifaBgTarget; title: string; surface4k?: TactileSurfaceId }>
> = {
  notebook: [
    { target: 'cover', title: 'غلاف المذكرة', surface4k: 'cover' },
    { target: 'paper', title: 'ورق المذكرة', surface4k: 'notebook' },
  ],
  calendar: [
    { target: 'calendar_paper', title: 'ورقة التقويم', surface4k: 'calendar' },
    { target: 'workspace', title: 'لبّاد التقويم (اللوح خلفه)', surface4k: 'workspace' },
  ],
  timeline: [
    { target: 'timeline_frame', title: 'مادة اللوح' },
    { target: 'timeline_paper', title: 'ورق اللوح', surface4k: 'timeline' },
  ],
  other: [
    { target: 'spine', title: 'التجليدة الجانبية للدفتر' },
    { target: 'cover_plate', title: 'بطاقة الغلاف' },
  ],
};

const PLATE_SHAPE_OPTIONS: Array<{ id: NotebookPlateShape; label: string }> = [
  { id: 'classic', label: 'كلاسيكي' },
  { id: 'rounded', label: 'ناعم' },
  { id: 'arch', label: 'قوس' },
  { id: 'oval', label: 'بيضاوي' },
  { id: 'chamfer', label: 'مشطوف' },
  { id: 'tilted', label: 'مائل' },
];

const PBR_SURFACE_OPTIONS: Array<{ id: TactileSurfaceId; label: string }> = [
  { id: 'cover', label: 'الغلاف (جلد/كتان)' },
  { id: 'notebook', label: 'ورق الدفتر المفتوح' },
  { id: 'calendar', label: 'ورقة التقويم' },
  { id: 'workspace', label: 'خلفية اللوح والمكتب' },
  { id: 'timeline', label: 'اللوح الزمني' },
];

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArNum(val: number | string): string {
  return String(val).replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
}

interface AtelierLeftRailProps {
  live3D?: boolean;
  projects: ProjectPlan[];
  selectedProject: ProjectPlan | null;
  notebook: ProjectNotebookData | null;
  calPrefs: CalendarStylePreferences;
  selectedDateFormatted: string;
  monthLabel: string;
  ganttMode: GanttMode;
  isDark: boolean;
  activeTool: NotebookActiveTool;
  activeSide: 'right' | 'left';
  isClosedCover: boolean;
  notebookLowered: boolean;
  calendarShiftLeft: boolean;
  isEditingStickers: boolean;
  calendarStickersCount: number;
  cityLabel: string;
  soundOn: boolean;
  textDir: 'rtl' | 'ltr';
  isBookmarked: boolean;
  libraryStickers: CommunitySticker[];
  builtinStamps: { id: string; title: string; dataUrl: string }[];
  onChangeGanttMode: (mode: GanttMode) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onToggleNotebookLowered: () => void;
  onToggleCalendarShiftLeft: () => void;
  onResetDeskPositions: () => void;
  onSelectSide: (side: 'right' | 'left') => void;
  onSwitchSpread: (index: number) => void;
  onAddNewSpread: () => void;
  onAddHashtag: (tag: string) => void;
  onRemoveHashtag: (tag: string) => void;
  onSelectProject: (projectId: string) => void;
  onUpdateNotebook: (patch: Partial<ProjectNotebookData>) => void;
  onApplyCoverToAllBooks: (patch: Partial<ProjectNotebookData>) => void;
  onApplyAtelierPreset?: (preset: SavedAtelierPreset) => void;
  /** a patch, or a function of the latest prefs (for nested maps: alphaOverlays, patternOverlays) */
  onUpdateCalPrefs: (
    patch: Partial<CalendarStylePreferences> | ((prev: CalendarStylePreferences) => Partial<CalendarStylePreferences>)
  ) => void;
  onResetCalPrefs: () => void;
  onChangeTool: (tool: NotebookActiveTool) => void;
  onToggleClosedCover: () => void;
  onToggleSound: () => void;
  onToggleTextDir: () => void;
  onTriggerAddPhoto: () => void;
  onAddSticker: (imageDataUrl: string, title?: string) => void;
  onTriggerStickerUpload: () => void;
  onAddStickyNote: () => void;
  onToggleBookmark: () => void;
  onOpenNewBookModal: () => void;
  onOpenFreeStickerModal: () => void;
  onOpenCalendarStickerLibrary: () => void;
  onToggleEditCalendarStickers: () => void;
  onOpenArchiveModal?: () => void;
  onOpenManualEntry?: () => void;
  onOpenCitySettings?: () => void;
  onNavigateOutputsTab?: (tab: OutputsSubTab) => void;
  dailyDrawerOpen?: boolean;
  onToggleDailyDrawer?: () => void;
  dailyOffMin?: number;
  onChangeDailyOffMin?: (min: number) => void;
  plansToolSubTab?: 'tasks_projects' | 'time_city';
  onChangePlansToolSubTab?: (tab: 'tasks_projects' | 'time_city') => void;
  pbrPhysics?: LayeredShadowPhysics;
  uncompressed4kTextures?: Partial<Record<TactileSurfaceId, Loaded4kTextureInfo>>;
  onLoad4kTexture?: (surface: TactileSurfaceId, file: File) => void;
  onClear4kTexture?: (surface: TactileSurfaceId) => void;
}

const NOTEBOOK_FONTS = [
  { id: 'ghafoori', label: 'غفوري', css: "'Raqim Ghafoori', serif" },
  { id: 'digi-cholak', label: 'ديجي تشولاك', css: "'Raqim Digi Cholak', sans-serif" },
  { id: 'yad', label: 'خط يدي', css: "'Raqim Yad', serif" },
  { id: 'amiri', label: 'أميري الكلاسيكي', css: "'Amiri', serif" },
  { id: 'ruqaa', label: 'رقعة يدوي', css: "'Aref Ruqaa', 'Amiri', serif" },
  { id: 'cormorant', label: 'كورمورانت فاخر', css: "'Cormorant Garamond', 'Amiri', serif" },
  { id: 'alexandria', label: 'الإسكندرية الحديث', css: "'Alexandria', sans-serif" },
  { id: 'tajawal', label: 'تجول متوازن', css: "'Tajawal', sans-serif" },
];

const INK_COLOR_SWATCHES = [
  { id: 'charcoal', label: 'حبر داكن', hex: '#1A1917' },
  { id: 'bronze', label: 'برونزي عتيق', hex: '#8B6F47' },
  { id: 'prussian', label: 'أزرق حبري', hex: '#1E3F5A' },
  { id: 'forest', label: 'أخضر غابات', hex: '#1F4E37' },
  { id: 'crimson', label: 'عنابي عتيق', hex: '#7A2319' },
];

/** One element's margins, read from and written to the parts store (the single definition of sizes). */
const PartsMarginControls: React.FC<{ frame: 'calendar' | 'timeline' }> = ({ frame }) => {
  const parts = useParts();
  const value = parts.frames?.[frame] ?? (frame === 'calendar' ? CALENDAR_FRAME_DEFAULT : TIMELINE_FRAME_DEFAULT);
  return <MarginControls value={value} onChange={(m) => writeParts({ frames: { ...readParts().frames, [frame]: m } })} />;
};

/** Margins in % of the full screen: top / bottom / right / left. Size = screen − margins (fits any screen, same proportions). */
const MarginControls: React.FC<{
  value: ScreenMargins;
  onChange: (m: ScreenMargins) => void;
}> = ({ value, onChange }) => (
  <div className="space-y-1.5">
    <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
      {MARGIN_LABELS.map(([k, label]) => (
        <div key={k} className="space-y-0.5">
          <div className="flex items-center justify-between text-[9.5px]">
            <span className="font-semibold">{label}</span>
            <span className="font-mono font-bold">{value[k]}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            step={0.5}
            value={value[k]}
            onChange={(e) => onChange({ ...value, [k]: Number(e.target.value) })}
            className="w-full accent-[#8B6F47] cursor-pointer"
          />
        </div>
      ))}
    </div>
    <div className="text-[9.5px] text-[#8B6F47] dark:text-[#C5A572] font-mono">
      العرض {Math.max(5, 100 - value.l - value.r).toFixed(1)}% × الطول {Math.max(5, 100 - value.t - value.b).toFixed(1)}%
    </div>
  </div>
);

export const AtelierLeftRail: React.FC<AtelierLeftRailProps> = ({
  live3D = false,
  projects,
  selectedProject,
  notebook,
  calPrefs,
  selectedDateFormatted,
  monthLabel,
  ganttMode,
  isDark,
  activeTool,
  activeSide,
  isClosedCover,
  notebookLowered,
  calendarShiftLeft,
  isEditingStickers,
  calendarStickersCount,
  cityLabel,
  soundOn,
  textDir,
  isBookmarked,
  libraryStickers,
  builtinStamps,
  onChangeGanttMode,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onToggleNotebookLowered,
  onToggleCalendarShiftLeft,
  onResetDeskPositions,
  onSelectSide,
  onSwitchSpread,
  onAddNewSpread,
  onAddHashtag,
  onRemoveHashtag,
  onSelectProject,
  onUpdateNotebook,
  onApplyCoverToAllBooks,
  onApplyAtelierPreset,
  onUpdateCalPrefs,
  onResetCalPrefs,
  onChangeTool,
  onToggleClosedCover,
  onToggleSound,
  onToggleTextDir,
  onTriggerAddPhoto,
  onAddSticker,
  onTriggerStickerUpload,
  onAddStickyNote,
  onToggleBookmark,
  onOpenNewBookModal,
  onOpenFreeStickerModal,
  onOpenCalendarStickerLibrary,
  onToggleEditCalendarStickers,
  onOpenArchiveModal,
  onOpenManualEntry,
  onOpenCitySettings,
  onNavigateOutputsTab,
  dailyDrawerOpen = false,
  onToggleDailyDrawer,
  dailyOffMin = 0,
  onChangeDailyOffMin,
  plansToolSubTab = 'tasks_projects',
  onChangePlansToolSubTab,
  pbrPhysics,
  uncompressed4kTextures,
  onLoad4kTexture,
  onClear4kTexture,
}) => {
  const [activeFlyout, setActiveFlyout] = useState<RailFlyoutGroup>(null);
  const [openDrawer, setOpenDrawer] = useState<AtelierDrawerTab>(null);
  const [designCategory, setDesignCategory] = useState<DesignCategoryTab>('notebook');
  const [pbrUploadSurface, setPbrUploadSurface] = useState<TactileSurfaceId>('cover');
  const [applyToAllFlag, setApplyToAllFlag] = useState<boolean>(false);
  const [hashtagInput, setHashtagInput] = useState<string>('');
  const [uploadingBgKey, setUploadingBgKey] = useState<string | null>(null);
  const [matPanel, setMatPanel] = useState<{ focus: MaterialsPanelRow; left: number; top: number } | null>(null);
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [presetAccentHex, setPresetAccentHex] = useState<string>('#964112');
  const [presetJustSaved, setPresetJustSaved] = useState<boolean>(false);
  const [ribbonShapeBusy, setRibbonShapeBusy] = useState<boolean>(false);
  const ribbonShapeInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [charmBusy, setCharmBusy] = useState<boolean>(false);
  const charmInputRef = useRef<HTMLInputElement>(null);
  const handleUploadRibbonCharm = async (file: File | undefined) => {
    if (!file) return;
    try {
      setCharmBusy(true);
      const processed = await processCustomRibbonShapeFile(file, 44);
      onUpdateCalPrefs({ plansRibbonCharm: 'custom', plansRibbonCharmImageUrl: processed.dataUrl });
    } finally {
      setCharmBusy(false);
    }
  };

  const handleUploadCustomRibbonShape = async (file: File | undefined) => {
    if (!file) return;
    try {
      setRibbonShapeBusy(true);
      const processed = await processCustomRibbonShapeFile(file, 38);
      onUpdateCalPrefs({
        plansRibbonShape: 'custom',
        plansRibbonCustomImageUrl: processed.dataUrl,
      });
    } finally {
      setRibbonShapeBusy(false);
    }
  };

  const savedPresets: SavedAtelierPreset[] = calPrefs.savedAtelierPresets || [];

  const KIND_WORD = { full: 'دفتر كامل', notebook: 'دفتر', page: 'صفحة', stickers: 'ستيكرات' } as const;
  const NOTEBOOK_KEYS = [
    'cover', 'coverTintHex', 'patternEnabled', 'patternScalePct', 'frameWidthPx', 'sideGlowPct', 'shadowSoftnessPx',
    'shadowSpreadPx', 'plateStyle', 'plateOffsetPct', 'plateCentered', 'coverCustomImageUrl', 'coverImageScalePct',
    'coverImageFit', 'spineHidden', 'spineBgHex', 'spineWidthPx', 'spineStitchStyle', 'spineStitchHex', 'spineImageUrl',
    'spineImageScalePct', 'spineImageFit', 'plateHidden', 'plateShape', 'plateBgHex', 'plateBorderHex', 'plateTextHex', 'plateFontCss', 'plateFontScalePct',
    'plateCustomImageUrl', 'plateImageScalePct', 'plateImageFit',
  ] as const;
  const PAGE_KEYS = [
    'paperStyle', 'paperTintHex', 'inkColorHex', 'fontCss', 'fontSizePx', 'paperCustomImageUrl', 'paperImageScalePct',
    'paperImageFit', 'paperImageOpacity',
  ] as const;
  /** Save the look of a part of the notebook to the library (never its writing). */
  const saveLibraryItem = (kind: 'notebook' | 'page' | 'stickers') => {
    if (!notebook) return;
    const count = savedPresets.filter((p) => (p.kind || 'full') === kind).length + 1;
    const pick = (keys: readonly string[]) =>
      Object.fromEntries(keys.map((k) => [k, (notebook as unknown as Record<string, unknown>)[k]]).filter(([, v]) => v !== undefined));
    const target = kind === 'page' ? 'paper' : 'cover';
    const sp = notebook.spreads?.[notebook.activeSpreadIndex ?? 0];
    const preset: SavedAtelierPreset = {
      id: `preset_${Date.now()}`,
      name: `${KIND_WORD[kind]} ${toArNum(count)}`,
      createdAt: Date.now(),
      accentHex: notebook.coverTintHex || '#964112',
      kind,
      // only this part's own layers travel with it
      calPrefs: (kind === 'stickers'
        ? {}
        : {
            alphaOverlays: calPrefs.alphaOverlays?.[target] ? { [target]: calPrefs.alphaOverlays[target] } : undefined,
            patternOverlays: calPrefs.patternOverlays?.[target] ? { [target]: calPrefs.patternOverlays[target] } : undefined,
          }) as SavedAtelierPreset['calPrefs'],
      notebookStyle: kind === 'notebook' ? pick(NOTEBOOK_KEYS) : kind === 'page' ? pick(PAGE_KEYS) : {},
      ...(kind === 'stickers'
        ? { stickers: { left: sp?.leftStickers || [], right: sp?.rightStickers || [] } }
        : {}),
    };
    onUpdateCalPrefs({ savedAtelierPresets: [preset, ...savedPresets].slice(0, 30) });
    setPresetJustSaved(true);
    window.setTimeout(() => setPresetJustSaved(false), 1800);
  };

  const handleSaveCurrentAtelierPreset = () => {
    const { savedAtelierPresets: _ignored, ...cleanCalPrefs } = calPrefs;
    const nbStyle: SavedAtelierPreset['notebookStyle'] = notebook
      ? {
          cover: notebook.cover,
          paperStyle: notebook.paperStyle,
          deskBg: notebook.deskBg,
          patternEnabled: notebook.patternEnabled,
          patternScalePct: notebook.patternScalePct,
          frameWidthPx: notebook.frameWidthPx,
          coverTintHex: notebook.coverTintHex,
          sideGlowPct: notebook.sideGlowPct,
          shadowSoftnessPx: notebook.shadowSoftnessPx,
          shadowSpreadPx: notebook.shadowSpreadPx,
          plateStyle: notebook.plateStyle,
          plateOffsetPct: notebook.plateOffsetPct,
          plateCentered: notebook.plateCentered,
          paperTintHex: notebook.paperTintHex,
          inkColorHex: notebook.inkColorHex,
          fontCss: notebook.fontCss,
          fontSizePx: notebook.fontSizePx,
          coverCustomImageUrl: notebook.coverCustomImageUrl,
          coverImageScalePct: notebook.coverImageScalePct,
          coverImageFit: notebook.coverImageFit,
          paperCustomImageUrl: notebook.paperCustomImageUrl,
          paperImageScalePct: notebook.paperImageScalePct,
          paperImageFit: notebook.paperImageFit,
          paperImageOpacity: notebook.paperImageOpacity,
          spineHidden: notebook.spineHidden,
          spineBgHex: notebook.spineBgHex,
          spineWidthPx: notebook.spineWidthPx,
          spineStitchStyle: notebook.spineStitchStyle,
          spineStitchHex: notebook.spineStitchHex,
          spineImageUrl: notebook.spineImageUrl,
          spineImageScalePct: notebook.spineImageScalePct,
          spineImageFit: notebook.spineImageFit,
          plateHidden: notebook.plateHidden,
          plateShape: notebook.plateShape,
          plateBgHex: notebook.plateBgHex,
          plateBorderHex: notebook.plateBorderHex,
          plateTextHex: notebook.plateTextHex,
          plateCustomImageUrl: notebook.plateCustomImageUrl,
          plateImageScalePct: notebook.plateImageScalePct,
          plateImageFit: notebook.plateImageFit,
        }
      : {};

    const nextIndex = savedPresets.length + 1;
    const finalName = presetNameInput.trim() || `نمط ${toArNum(nextIndex)}`;
    const newPreset: SavedAtelierPreset = {
      id: `preset_${Date.now()}`,
      kind: 'full',
      name: finalName,
      createdAt: Date.now(),
      accentHex: presetAccentHex || notebook?.coverTintHex || '#964112',
      calPrefs: cleanCalPrefs,
      notebookStyle: nbStyle,
    };

    onUpdateCalPrefs({
      savedAtelierPresets: [newPreset, ...savedPresets].slice(0, 30),
    });
    setPresetNameInput('');
    setPresetJustSaved(true);
    window.setTimeout(() => setPresetJustSaved(false), 1800);
  };

  const handleDeleteAtelierPreset = (presetId: string) => {
    onUpdateCalPrefs({
      savedAtelierPresets: savedPresets.filter((p) => p.id !== presetId),
    });
  };

  useEffect(() => {
    if (!activeFlyout && !openDrawer) return;
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveFlyout(null);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [activeFlyout, openDrawer]);

  // ── The material dial on the desk talks to this editor through a window event ──
  // (the timeline board and the calendar board have no 4K surface of their own)
  const SURFACE_OF: Record<MaterialTarget, TactileSurfaceId | undefined> = {
    cover: 'cover',
    paper: 'notebook',
    workspace: 'workspace',
    table: 'workspace',
    wall: 'workspace',
    timeline_frame: undefined,
    timeline_paper: 'timeline',
    calendar_frame: undefined,
    calendar_paper: 'calendar',
  };
  const CATEGORY_OF: Record<MaterialTarget, DesignCategoryTab> = {
    cover: 'notebook',
    paper: 'notebook',
    workspace: 'calendar',
    table: 'other',
    wall: 'other',
    timeline_frame: 'timeline',
    timeline_paper: 'timeline',
    calendar_frame: 'calendar',
    calendar_paper: 'calendar',
  };
  const colorOfTarget = (t: MaterialTarget) =>
    t === 'workspace'
      ? calPrefs.workspaceBgHex || '#E6E1D9'
      : t === 'cover'
      ? notebook?.coverTintHex || '#5A3921'
      : t === 'paper'
      ? paperTintHex
      : t === 'timeline_frame'
      ? calPrefs.timelineFrameBgHex || '#2B1E16'
      : t === 'timeline_paper'
      ? calPrefs.timelinePaperBgHex || '#FFFFFF'
      : t === 'calendar_frame'
      ? calPrefs.calendarFrameBgHex || '#2B1E16'
      : calPrefs.calendarBgHex || '#FFFFFF';
  const setColorOfTarget = (t: MaterialTarget, hex: string) => {
    if (t === 'workspace') onUpdateCalPrefs({ workspaceBgHex: hex });
    else if (t === 'cover') commitCoverChange({ coverTintHex: hex });
    else if (t === 'paper') onUpdateNotebook({ paperTintHex: hex });
    else if (t === 'timeline_frame') onUpdateCalPrefs({ timelineFrameBgHex: hex });
    else if (t === 'timeline_paper') onUpdateCalPrefs({ timelinePaperBgHex: hex });
    else if (t === 'calendar_frame') onUpdateCalPrefs({ calendarFrameBgHex: hex });
    else onUpdateCalPrefs({ calendarBgHex: hex });
  };
  const pickFile = (onFile: (f: File) => void) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const f = input.files?.[0];
      if (f) onFile(f);
    };
    input.click();
  };
  const materialsRef = useRef<(r: MaterialsRequest) => void>(() => {});
  materialsRef.current = (r) => {
    if (r.action === 'save-preset') {
      if (r.kind && r.kind !== 'full') saveLibraryItem(r.kind);
      else handleSaveCurrentAtelierPreset();
      return;
    }
    if (r.action === 'apply-preset') {
      const preset = savedPresets.find((p) => p.id === r.presetId);
      if (preset && onApplyAtelierPreset) onApplyAtelierPreset(preset);
      return;
    }
    if (r.action === 'ready-cover') {
      const c = readyCoverById(r.coverId);
      if (c) void urlToDataUrl(c.url).then((d) => commitCoverChange({ coverCustomImageUrl: d, coverReliefId: c.relief, coverReliefKey: d.length }));
      return;
    }
    if (r.action === 'drop') {
      // a swatch from the materials folder, let go on a surface
      const t = r.target;
      const partForTarget: Partial<Record<MaterialTarget, PartKey>> = {
        workspace: 'table',
        wall: 'wall',
        table: 'table',
        paper: 'notebook-paper',
        calendar_paper: 'calendar-paper',
      };
      if (r.item.kind === 'pattern') {
        // a clear layer goes over whatever is there
        const id = r.item.id;
        onUpdateCalPrefs((cur) => {
          const next = { ...(cur.patternOverlays || {}) };
          if (id === 'none') delete next[t];
          else next[t] = id as 'lines' | 'dots' | 'grid';
          return { patternOverlays: next };
        });
        return;
      }
      // a picture or a texture replaces what the surface wore before
      clearSurfaceMaterials(t, { keepPattern: true });
      const gen = parseProceduralId(r.item.id);
      if (r.item.kind === 'cover' && gen) {
        // fur / nap / leather drawn by code: the picture, laid as a repeating tile, and the same
        // tile as its relief so the light plays over the strands and the grain
        const d = generateProcedural(gen.kind, gen.hex);
        const part = partForTarget[t];
        if (part) writeLook(part, { img: d, bump: d, scale: 100, sharp: 105, rough: 20 });
        if (t === 'cover') commitCoverChange({ coverCustomImageUrl: d, coverImageFit: 'repeat', coverImageScalePct: 100 });
        else {
          const cfg = getTargetBgConfig(t);
          cfg.setImage(d);
          cfg.setFit('repeat');
          cfg.setOpacity?.(1);
        }
        void proceduralFile(gen.kind, gen.hex).then((f) => handleTextureOverlayFileSelect(t, f));
        return;
      }
      if (r.item.kind === 'cover') {
        const own = (calPrefs.userCoverLibrary || []).find((x) => x.id === r.item.id);
        const c: { url: string; relief?: string } | undefined = own ? { url: own.url } : readyCoverById(r.item.id);
        if (!c) return;
        void (own ? Promise.resolve(own.url) : urlToDataUrl(c.url)).then((d) => {
          const part = partForTarget[t];
          if (part) writeLook(part, { img: d, scale: 100, sharp: 105, ...(c.relief ? { relief: c.relief, rough: 83 } : {}) });
          if (t === 'cover') commitCoverChange({ coverCustomImageUrl: d, coverReliefId: c.relief, coverReliefKey: c.relief ? d.length : undefined });
          else getTargetBgConfig(t).setImage(d);
        });
      } else {
        const tex = readyTextureById(r.item.id);
        if (!tex) return;
        const part = partForTarget[t];
        if (part) writeLook(part, { img: tex.url, bump: tex.shade, scale: 100, sharp: 105, rough: 18 });
        const surf = SURFACE_OF[t];
        if (onLoad4kTexture && surf) void readyTextureFile(tex).then((f) => onLoad4kTexture(surf, f));
        else void readyTextureFile(tex).then((f) => handleTextureOverlayFileSelect(t, f));
      }
      return;
    }
    if (r.action === 'panel') {
      setActiveFlyout(null);
      // beside the dial, level with its top, so the whole panel fits the screen without scrolling
      const a = r.anchor;
      setMatPanel({
        focus: r.focus,
        left: a?.right != null ? a.right + 10 : a?.left ?? 64,
        top: a?.dialTop ?? a?.top ?? 120,
      });
      return;
    }
    if (r.action === 'presets') {
      setActiveFlyout(null);
      setOpenDrawer('design');
      return;
    }
    const t = r.target;
    const surf = SURFACE_OF[t];
    if (r.action === 'image') pickFile((f) => void handleAddGalleryImageForTarget(t, f, surf));
    else if (r.action === 'texture') pickFile((f) => void handleTextureOverlayFileSelect(t, f));
    else if (r.action === 'ready-texture') {
      const tex = readyTextureById(r.textureId);
      if (tex && onLoad4kTexture && surf) void readyTextureFile(tex).then((f) => onLoad4kTexture(surf, f));
      else if (tex) void readyTextureFile(tex).then((f) => handleTextureOverlayFileSelect(t, f));
    } else if (r.action === 'clear') {
      getTargetBgConfig(t).setImage(undefined);
      if (onClear4kTexture && surf && uncompressed4kTextures?.[surf]) onClear4kTexture(surf);
    } else if (r.action === 'color') {
      const input = document.createElement('input');
      input.type = 'color';
      input.value = colorOfTarget(t);
      input.style.cssText = 'position:fixed;left:50%;top:40%;width:1px;height:1px;opacity:0;';
      document.body.appendChild(input);
      input.addEventListener('input', () => setColorOfTarget(t, input.value));
      input.addEventListener('change', () => input.remove());
      input.addEventListener('blur', () => window.setTimeout(() => input.remove(), 300));
      input.click();
    } else if (r.action === 'more') {
      setActiveFlyout(null);
      setDesignCategory(CATEGORY_OF[t]);
      setOpenDrawer('design');
    }
  };
  useEffect(() => {
    const on = (e: Event) => materialsRef.current((e as CustomEvent<MaterialsRequest>).detail);
    window.addEventListener(MATERIALS_EVENT, on);
    return () => window.removeEventListener(MATERIALS_EVENT, on);
  }, []);

  const toggleFlyout = (group: Exclude<RailFlyoutGroup, null>) => {
    setOpenDrawer(null);
    setActiveFlyout((cur) => (cur === group ? null : group));
  };

  const openEditorDrawer = (tab: Exclude<AtelierDrawerTab, null>) => {
    setActiveFlyout(null);
    setOpenDrawer((cur) => (cur === tab ? null : tab));
  };

  const activeFontCss = calPrefs.contentFontCss || notebook?.fontCss || calPrefs.fontFamily || "'Amiri', serif";
  const [fontDraft,setFontDraft]=useState<string|null>(null);
  const [fontStatus,setFontStatus]=useState('');
  const chosenFont=fontDraft??activeFontCss;
  const activateFont=async()=>{setFontStatus('جارٍ تحميل الخط…');try{const family=chosenFont.match(/^['"]?([^'",]+)['"]?/)?.[1]?.trim();if(family?.startsWith('RaqimCustom_')&&calPrefs.customFontDataUrl){const face=new FontFace(family,`url(${calPrefs.customFontDataUrl})`);await face.load();document.fonts.add(face);}const loaded=await document.fonts.load('16px '+chosenFont,'أبجد');if(family?.startsWith('RaqimCustom_')&&!loaded.some(f=>f.family.replace(/[\'"]/g,'')===family&&f.status==='loaded'))throw Error('font not loaded');onUpdateCalPrefs({contentFontCss:chosenFont});setFontStatus('تم تحميل الخط وتفعيله');}catch{setFontStatus('تعذر تحميل الخط؛ اختاري الملف مجددًا');}};
  const activeFontSize = calPrefs.contentFontSizePx || notebook?.fontSizePx || 15;
  const measuredFontSize = useContentFont(chosenFont,fittedTextHeight(activeFontSize,calPrefs.contentLineHeightPx??28));
  useEffect(() => { const open = () => { setActiveFlyout(null); setOpenDrawer('font'); }; window.addEventListener('raqim:content-font', open); return () => window.removeEventListener('raqim:content-font', open); }, []);
  const activeInkColor = calPrefs.calendarTextHex || notebook?.inkColorHex || '#1A1917';
  const paperTintHex = notebook?.paperTintHex || '#FAF8F3';
  const spreads = notebook?.spreads || [];
  const activeSpreadIdx = Math.max(
    0,
    Math.min(Math.max(0, spreads.length - 1), notebook?.activeSpreadIndex ?? 0)
  );
  const currentSpread = spreads[activeSpreadIdx];
  const calDarknessPct = Math.round(
    Math.max(0.15, Math.min(0.95, calPrefs.textDarkness ?? 0.7)) * 100
  );

  const commitCoverChange = (patch: Partial<ProjectNotebookData>) => {
    if (applyToAllFlag) {
      onApplyCoverToAllBooks(patch);
    } else {
      onUpdateNotebook(patch);
    }
  };

  const activeTextureRes: 1500 | 2048 = calPrefs.pbrTextureResolution === 2048 ? 2048 : 1500;

  const handleImageFileSelect = async (
    key: string,
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      setUploadingBgKey(key);
      const dataUrl = await compressBackgroundImageFile(file, activeTextureRes);
      onDone(dataUrl);
    } finally {
      setUploadingBgKey(null);
    }
  };

  const handleFontFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const cleanBase =
        file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, ' ')
          .trim() || 'CustomAtelierFont';
      const uniqueFamily = `RaqimCustom_${Date.now().toString(36)}`;
      try {
        const ff = new FontFace(uniqueFamily, `url(${dataUrl})`);
        const loaded = await ff.load();
        document.fonts.add(loaded);
      } catch {
        // fallback via style tag in CalendarView
      }
      const cssVal = `'${uniqueFamily}', 'Amiri', sans-serif`;
      onUpdateCalPrefs({
        customFontName: cleanBase,
        customFontDataUrl: dataUrl,
        customContentFontFamily: uniqueFamily,
      });
      setFontDraft(cssVal);
      setFontStatus('الخط جاهز للتفعيل');
    };
    reader.readAsDataURL(file);
  };

  const getTargetBgConfig = (target: SahifaBgTarget) => {
    switch (target) {
      case 'workspace':
        return {
          imageUrl: calPrefs.workspaceBgImageUrl,
          scalePct: calPrefs.workspaceBgImageScalePct ?? 100,
          fit: (calPrefs.workspaceBgImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: calPrefs.workspaceBgImageOpacity ?? 1,
          setImage: (url: string | undefined) => onUpdateCalPrefs({ workspaceBgImageUrl: url }),
          setScale: (val: number) => onUpdateCalPrefs({ workspaceBgImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') =>
            onUpdateCalPrefs({ workspaceBgImageFit: fit }),
          setOpacity: (val: number) => onUpdateCalPrefs({ workspaceBgImageOpacity: val }),
        };
      case 'cover':
        return {
          imageUrl: notebook?.coverCustomImageUrl,
          scalePct: notebook?.coverImageScalePct ?? 100,
          fit: (notebook?.coverImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: undefined as number | undefined,
          setImage: (url: string | undefined) => commitCoverChange({ coverCustomImageUrl: url }),
          setScale: (val: number) => commitCoverChange({ coverImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') => commitCoverChange({ coverImageFit: fit }),
          setOpacity: undefined as ((val: number) => void) | undefined,
        };
      case 'paper':
        return {
          imageUrl: notebook?.paperCustomImageUrl,
          scalePct: notebook?.paperImageScalePct ?? 100,
          fit: (notebook?.paperImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: notebook?.paperImageOpacity ?? 0.45,
          setImage: (url: string | undefined) => onUpdateNotebook({ paperCustomImageUrl: url }),
          setScale: (val: number) => onUpdateNotebook({ paperImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') => onUpdateNotebook({ paperImageFit: fit }),
          setOpacity: (val: number) => onUpdateNotebook({ paperImageOpacity: val }),
        };
      case 'timeline_paper':
        return {
          imageUrl: calPrefs.timelinePaperImageUrl,
          scalePct: calPrefs.timelinePaperImageScalePct ?? 100,
          fit: (calPrefs.timelinePaperImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: calPrefs.timelinePaperImageOpacity ?? 0.45,
          setImage: (url: string | undefined) => onUpdateCalPrefs({ timelinePaperImageUrl: url }),
          setScale: (val: number) => onUpdateCalPrefs({ timelinePaperImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') =>
            onUpdateCalPrefs({ timelinePaperImageFit: fit }),
          setOpacity: (val: number) => onUpdateCalPrefs({ timelinePaperImageOpacity: val }),
        };
      case 'timeline_frame':
        return {
          imageUrl: calPrefs.timelineFrameImageUrl,
          scalePct: calPrefs.timelineFrameImageScalePct ?? 100,
          fit: (calPrefs.timelineFrameImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: undefined as number | undefined,
          setImage: (url: string | undefined) => onUpdateCalPrefs({ timelineFrameImageUrl: url }),
          setScale: (val: number) => onUpdateCalPrefs({ timelineFrameImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') =>
            onUpdateCalPrefs({ timelineFrameImageFit: fit }),
          setOpacity: undefined as ((val: number) => void) | undefined,
        };
      case 'spine':
        return {
          imageUrl: notebook?.spineImageUrl,
          scalePct: notebook?.spineImageScalePct ?? 100,
          fit: (notebook?.spineImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: undefined as number | undefined,
          setImage: (url: string | undefined) => commitCoverChange({ spineImageUrl: url }),
          setScale: (val: number) => commitCoverChange({ spineImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') => commitCoverChange({ spineImageFit: fit }),
          setOpacity: undefined as ((val: number) => void) | undefined,
        };
      case 'cover_plate':
        return {
          imageUrl: notebook?.plateCustomImageUrl,
          scalePct: notebook?.plateImageScalePct ?? 100,
          fit: (notebook?.plateImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: undefined as number | undefined,
          setImage: (url: string | undefined) => commitCoverChange({ plateCustomImageUrl: url }),
          setScale: (val: number) => commitCoverChange({ plateImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') => commitCoverChange({ plateImageFit: fit }),
          setOpacity: undefined as ((val: number) => void) | undefined,
        };
      case 'calendar_frame':
        return {
          imageUrl: calPrefs.calendarFrameImageUrl,
          scalePct: calPrefs.calendarFrameImageScalePct ?? 100,
          fit: (calPrefs.calendarFrameImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: undefined as number | undefined,
          setImage: (url: string | undefined) => onUpdateCalPrefs({ calendarFrameImageUrl: url }),
          setScale: (val: number) => onUpdateCalPrefs({ calendarFrameImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') => onUpdateCalPrefs({ calendarFrameImageFit: fit }),
          setOpacity: undefined as ((val: number) => void) | undefined,
        };
      case 'calendar_paper':
      default:
        return {
          imageUrl: calPrefs.calendarBgImageUrl,
          scalePct: calPrefs.calendarBgImageScalePct ?? 100,
          fit: (calPrefs.calendarBgImageFit || 'cover') as 'cover' | 'contain' | 'repeat',
          opacity: calPrefs.calendarBgImageOpacity ?? 0.5,
          setImage: (url: string | undefined) => onUpdateCalPrefs({ calendarBgImageUrl: url }),
          setScale: (val: number) => onUpdateCalPrefs({ calendarBgImageScalePct: val }),
          setFit: (fit: 'cover' | 'contain' | 'repeat') =>
            onUpdateCalPrefs({ calendarBgImageFit: fit }),
          setOpacity: (val: number) => onUpdateCalPrefs({ calendarBgImageOpacity: val }),
        };
    }
  };

  const handleAddGalleryImageForTarget = async (
    target: SahifaBgTarget,
    file: File | undefined,
    surface4k?: TactileSurfaceId
  ) => {
    if (!file) return;
    const cfg = getTargetBgConfig(target);
    if (onLoad4kTexture && surface4k) {
      onLoad4kTexture(surface4k, file);
    }
    await handleImageFileSelect(`bg_${target}`, file, (dataUrl) => {
      cfg.setImage(dataUrl);
      const prevGallery = calPrefs.savedCustomBgImages || [];
      const nextGallery = [dataUrl, ...prevGallery.filter((u) => u !== dataUrl)].slice(0, 16);
      onUpdateCalPrefs({ savedCustomBgImages: nextGallery });
    });
  };

  const handleTextureOverlayFileSelect = async (
    target: SahifaBgTarget,
    file: File | undefined
  ) => {
    if (!file) return;
    try {
      setUploadingBgKey(`tex_${target}`);
      const isAlphaFormat = /png|webp|svg/i.test(file.type || file.name);
      const dataUrl = isAlphaFormat
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read texture map'));
            reader.readAsDataURL(file);
          })
        : await compressBackgroundImageFile(file, activeTextureRes);
      if (!dataUrl) return;
      // read the map AFTER the file has loaded, from the latest prefs, so other surfaces' layers survive
      onUpdateCalPrefs((cur) => {
        const prevMap = cur.alphaOverlays || {};
        const existing = prevMap[target];
        return {
          alphaOverlays: {
            ...prevMap,
            [target]: {
              imageUrl: dataUrl,
              name: file.name,
              scalePct: existing?.scalePct ?? 100,
              intensity: existing?.intensity ?? 95,
              fit: existing?.fit ?? 'cover',
            },
          },
        };
      });
    } finally {
      setUploadingBgKey(null);
    }
  };

  const updateTextureOverlayField = (
    target: SahifaBgTarget,
    patch: { scalePct?: number; fit?: 'cover' | 'contain' | 'repeat'; intensity?: number }
  ) => {
    if (!calPrefs.alphaOverlays?.[target]?.imageUrl) return;
    onUpdateCalPrefs((cur) => {
      const prevMap = cur.alphaOverlays || {};
      const existing = prevMap[target];
      if (!existing?.imageUrl) return {};
      return { alphaOverlays: { ...prevMap, [target]: { ...existing, ...patch } } };
    });
  };

  const clearTextureOverlay = (target: SahifaBgTarget) => {
    onUpdateCalPrefs((cur) => {
      const prevMap = cur.alphaOverlays || {};
      if (!prevMap[target]) return {};
      const nextMap = { ...prevMap };
      delete nextMap[target];
      return { alphaOverlays: nextMap };
    });
  };

  // ── The materials panel (opened from the materials dial on the desk) ──
  // One look at everything: notebook, timeline board and calendar board — each with its cover and its
  // paper, and for each a picture and a light-and-shadow texture with fit and size.
  const matPanelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matPanel) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (matPanelRef.current?.contains(t)) return;
      // the materials dial itself re-opens or moves the panel
      if ((t as HTMLElement).closest?.('[data-sahifa-dial]')) return;
      setMatPanel(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMatPanel(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [matPanel]);

  /** «+» in a backgrounds library: her own picture joins the library (kept light). */
  const addToUserLibrary = (f: File) =>
    void compressPicture(f).then((url) => {
      const list = calPrefs.userCoverLibrary || [];
      onUpdateCalPrefs({
        userCoverLibrary: [{ id: `u_${Date.now().toString(36)}`, url }, ...list].slice(0, USER_LIBRARY_MAX),
      });
    });

  /** Take off everything a surface wears: picture, texture, 4K picture (and its clear layer). */
  const clearSurfaceMaterials = (t: MaterialTarget | SahifaBgTarget, opts: { keepPattern?: boolean } = {}) => {
    const target = t as SahifaBgTarget;
    getTargetBgConfig(target).setImage(undefined);
    clearTextureOverlay(target);
    const surf = SURFACE_OF[t as MaterialTarget];
    if (surf && onClear4kTexture && uncompressed4kTextures?.[surf]) onClear4kTexture(surf);
    if (!opts.keepPattern) {
      onUpdateCalPrefs((cur) => {
        if (!cur.patternOverlays?.[t]) return {};
        const next = { ...(cur.patternOverlays || {}) };
        delete next[t];
        return { patternOverlays: next };
      });
    }
  };

  const PANEL_FITS = [
    { id: 'contain', label: 'احتوائي', icon: <Scan className="w-3.5 h-3.5" /> },
    { id: 'repeat', label: 'متكرر', icon: <Repeat className="w-3.5 h-3.5" /> },
    { id: 'cover', label: 'تغطية', icon: <Maximize className="w-3.5 h-3.5" /> },
  ] as const;
  type PanelFit = 'cover' | 'contain' | 'repeat';

  const panelControls = (
    fit: PanelFit,
    scale: number,
    setFit: (f: PanelFit) => void,
    setScale: (n: number) => void,
    off: boolean,
    onRotate?: (dir: 1 | -1) => void,
    /** Opacity of the picture (0..100) or strength of the texture (10..150). */
    strength?: { label: string; value: number; min: number; max: number; set: (n: number) => void }
  ) => (
    <div
      className={`flex-1 min-w-0 rounded-md bg-[#FAF9F6] dark:bg-[#23201C] px-1.5 py-0.5 space-y-0.5 transition-opacity ${
        off ? 'opacity-45 pointer-events-none' : ''
      }`}
      aria-disabled={off}
    >
      <div className={`grid gap-1 ${onRotate ? 'grid-cols-5' : 'grid-cols-3'}`}>
        {onRotate &&
          ([1, -1] as const).map((dir) => (
            <button
              key={`rot${dir}`}
              type="button"
              onClick={() => onRotate(dir)}
              title={dir === 1 ? 'تدوير الصورة لليمين' : 'تدوير الصورة لليسار'}
              aria-label={dir === 1 ? 'تدوير الصورة لليمين' : 'تدوير الصورة لليسار'}
              className="h-[18px] rounded-md flex items-center justify-center cursor-pointer bg-[#FFFFFF] dark:bg-[#191816] text-[#4A4640] dark:text-[#B8B2A6] hover:bg-[#EFECE5] dark:hover:bg-[#2C2823] [&>svg]:w-3 [&>svg]:h-3"
            >
              {dir === 1 ? <RotateCw /> : <RotateCcw />}
            </button>
          ))}
        {PANEL_FITS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFit(f.id)}
            title={f.label}
            aria-label={f.label}
            aria-pressed={fit === f.id}
            className={`h-[18px] rounded-md flex items-center justify-center cursor-pointer transition-colors [&>svg]:w-3 [&>svg]:h-3 ${
              fit === f.id
                ? 'bg-[#1A1917] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#4A4640] dark:text-[#B8B2A6] hover:bg-[#EFECE5] dark:hover:bg-[#2C2823]'
            }`}
          >
            {f.icon}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <label className="flex-1 min-w-0">
          <span className="flex items-center justify-between text-[9px] leading-tight">
            <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">{strength ? 'الحجم' : 'تصغير / تكبير الصورة'}</span>
            <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">{scale}%</span>
          </span>
          <input
            type="range"
            min={25}
            max={220}
            step={5}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
            aria-label="تصغير / تكبير الصورة"
            className="w-full h-1.5 accent-[#8B6F47] cursor-pointer"
          />
        </label>
        {strength && (
          <label className="flex-1 min-w-0">
            <span className="flex items-center justify-between text-[9px] leading-tight">
              <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">{strength.label}</span>
              <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">{Math.round(strength.value)}%</span>
            </span>
            <input
              type="range"
              min={strength.min}
              max={strength.max}
              step={5}
              value={strength.value}
              onChange={(e) => strength.set(Number(e.target.value))}
              aria-label={strength.label}
              className="w-full h-1.5 accent-[#8B6F47] cursor-pointer"
            />
          </label>
        )}
      </div>
    </div>
  );

  /** Ready colours for a surface: creams, greys and blacks, and any colour. */
  const PANEL_COLORS = ['#FBF8F1', '#F4EFE6', '#ECE3D2', '#E2D5BC', '#D6D4D0', '#B9B5AE', '#8C877F', '#57534E', '#2E2B28', '#1A1917', '#0E0D0C'];
  const panelColors = (target: MaterialTarget) => {
    const cur = colorOfTarget(target).toUpperCase();
    return (
      <span className="flex items-center gap-[3px]" role="group" aria-label="مكتبة الألوان">
        {PANEL_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setColorOfTarget(target, c)}
            aria-label={`لون ${c}`}
            aria-pressed={cur === c}
            title={c}
            className={`w-3 h-3 rounded-full border border-black/15 cursor-pointer ${cur === c ? 'ring-2 ring-[#C5A572] ring-offset-1' : ''}`}
            style={{ backgroundColor: c }}
          />
        ))}
        <label title="أي لون" className="relative w-3 h-3 rounded-full overflow-hidden cursor-pointer border border-black/15 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(cur) ? cur.toLowerCase() : '#ffffff'}
            onChange={(e) => setColorOfTarget(target, e.target.value)}
            aria-label="أي لون"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>
      </span>
    );
  };

  const panelSlot = (
    label: string,
    url: string | undefined,
    busy: boolean,
    onFile: (f: File) => void,
    onClear: () => void
  ) => (
    <div className="shrink-0 flex items-start gap-1">
      <span className="w-7 text-[10.5px] font-alexandria font-semibold text-[#1A1917] dark:text-[#EAE5DC] leading-none pt-0.5">{label}</span>
      <div className="relative group w-11 h-11 rounded-lg overflow-hidden">
        <label
          title={url ? `تغيير ال${label}` : `رفع ${label}`}
          className={`w-full h-full flex items-center justify-center cursor-pointer ${
            url ? 'bg-[#24211D]' : 'bg-[#D6D4D0] dark:bg-[#2D2A25] hover:opacity-90'
          }`}
        >
          {busy ? (
            <span className="text-[10px] font-mono font-bold text-[#FFFFFF]">...</span>
          ) : url ? (
            <img src={url} alt={label} className="w-full h-full object-cover" />
          ) : (
            <Plus className="w-5 h-5 text-[#FFFFFF]" />
          )}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onFile(f);
            }}
          />
        </label>
        {url && (
          <button
            type="button"
            onClick={onClear}
            title={`إزالة ال${label}`}
            aria-label={`إزالة ال${label}`}
            className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#1A1917]/80 text-[#FFFFFF] flex items-center justify-center cursor-pointer"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        )}
      </div>
    </div>
  );

  /** One surface (a cover or a paper): a picture row and a texture row. */
  const panelSurface = (target: SahifaBgTarget, surface4k?: TactileSurfaceId) => {
    const cfg = getTargetBgConfig(target);
    const overlay = calPrefs.alphaOverlays?.[target];
    const active4k = surface4k ? uncompressed4kTextures?.[surface4k] : undefined;
    const picture = active4k?.url || cfg.imageUrl;
    const drop4k = () => {
      if (surface4k && active4k && onClear4kTexture) onClear4kTexture(surface4k);
    };
    return (
      <div className="flex-1 min-w-0 divide-y divide-[#D9D5CD] dark:divide-[#2A2722]">
        <div className="pb-1 flex items-start gap-2">
          {panelSlot(
            'صورة',
            picture,
            uploadingBgKey === `bg_${target}`,
            (f) => {
              // a 4K picture ignores fit and size, so the panel keeps its own picture
              drop4k();
              void handleAddGalleryImageForTarget(target, f);
            },
            () => {
              cfg.setImage(undefined);
              drop4k();
            }
          )}
          {panelControls(
            cfg.fit,
            cfg.scalePct,
            cfg.setFit,
            cfg.setScale,
            !cfg.imageUrl,
            (dir) => {
              // turn the picture itself a quarter turn
              if (cfg.imageUrl) void rotateImageUrl(cfg.imageUrl, dir).then((d) => cfg.setImage(d)).catch(() => undefined);
            },
            cfg.setOpacity
              ? {
                  label: 'الشفافية',
                  value: Math.round((cfg.opacity ?? 1) * 100),
                  min: 5,
                  max: 100,
                  set: (n: number) => cfg.setOpacity?.(n / 100),
                }
              : undefined
          )}
        </div>
        <div className="pt-1 flex items-start gap-2">
          {panelSlot(
            'ملمس',
            overlay?.imageUrl,
            uploadingBgKey === `tex_${target}`,
            (f) => void handleTextureOverlayFileSelect(target, f),
            () => clearTextureOverlay(target)
          )}
          {panelControls(
            overlay?.fit || 'cover',
            overlay?.scalePct ?? 100,
            (fit) => updateTextureOverlayField(target, { fit }),
            (scalePct) => updateTextureOverlayField(target, { scalePct }),
            !overlay?.imageUrl,
            (dir) => {
              const prevMap = calPrefs.alphaOverlays || {};
              const cur = prevMap[target];
              if (!cur?.imageUrl) return;
              void rotateImageUrl(cur.imageUrl, dir)
                .then((d) =>
                  onUpdateCalPrefs((latest) => {
                    const m = latest.alphaOverlays || {};
                    return m[target] ? { alphaOverlays: { ...m, [target]: { ...m[target]!, imageUrl: d } } } : {};
                  })
                )
                .catch(() => undefined);
            },
            {
              label: 'القوة',
              value: overlay?.intensity ?? 95,
              min: 10,
              max: 150,
              set: (n: number) => updateTextureOverlayField(target, { intensity: n }),
            }
          )}
        </div>
      </div>
    );
  };

  const studioAdapter: StudioAdapter = {
    getColor: (t) => (t === 'board' ? getBoardStyle().hex || '#CFCDC8' : t === 'wall' ? getFx('wall').hex || '#B7A98A' : t === 'pad' ? getFx('pad').hex || '#8F8C86' : colorOfTarget(t)),
    setColor: (t, hex) =>
      t === 'board' ? setBoardStyle({ hex, url: undefined }) : t === 'wall' || t === 'pad' ? setFx(t, { hex, url: undefined }) : setColorOfTarget(t, hex),
    getCfg: (t) => {
      if (t === 'board') {
        const b = getBoardStyle();
        return { imageUrl: b.url, scalePct: b.scalePct };
      }
      if (t === 'wall' || t === 'pad') {
        const w = getFx(t);
        return { imageUrl: w.url, scalePct: w.scalePct };
      }
      const c = getTargetBgConfig(t as SahifaBgTarget);
      return c ? { imageUrl: c.imageUrl, scalePct: c.scalePct } : undefined;
    },
    setImage: (t, url) =>
      t === 'board' ? setBoardStyle({ url }) : t === 'wall' || t === 'pad' ? setFx(t, { url }) : getTargetBgConfig(t as SahifaBgTarget).setImage(url),
    setScale: (t, pct) =>
      t === 'board' ? setBoardStyle({ scalePct: pct }) : t === 'wall' || t === 'pad' ? setFx(t, { scalePct: pct }) : getTargetBgConfig(t as SahifaBgTarget).setScale(pct),
    upload: async (t, f) => {
      const url = await compressPicture(f);
      if (t === 'board') setBoardStyle({ url });
      else if (t === 'wall' || t === 'pad') setFx(t, { url });
      else getTargetBgConfig(t as SahifaBgTarget).setImage(url);
      return url;
    },
    setFit: (t, fit) => {
      if (t === 'board' || t === 'wall' || t === 'pad') return; // these always tile
      getTargetBgConfig(t as SahifaBgTarget).setFit(fit);
    },
    cover: {
      get: () => ({
        title: notebook?.coverTitle ?? selectedProject?.name ?? '',
        plateShape: notebook?.plateShape,
        plateHidden: notebook?.plateHidden,
        plateBgHex: notebook?.plateBgHex,
        plateBorderHex: notebook?.plateBorderHex,
        plateTextHex: notebook?.plateTextHex,
        plateFontCss: notebook?.plateFontCss,
        plateFontScalePct: notebook?.plateFontScalePct,
        spineBgHex: notebook?.spineBgHex,
        spineImageUrl: notebook?.spineImageUrl,
      }),
      set: (patch) => commitCoverChange(patch as Partial<ProjectNotebookData>),
      compress: (f) => compressPicture(f),
    },
  };

  const materialsPanel =
    matPanel && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={matPanelRef}
            dir="rtl"
            role="dialog"
            aria-label="خامات مسطور"
            className="raqim-materials-panel fixed z-[80] rounded-[22px] bg-[#FAF9F6] border border-[#D6CFC5] shadow-[0_24px_50px_rgba(26,18,11,0.28)] overflow-hidden"
            style={{
              left: Math.max(8, Math.min(matPanel.left, window.innerWidth - Math.min(1100, window.innerWidth - 16) - 8)),
              top: Math.max(8, Math.min(matPanel.top, window.innerHeight - 520)),
              width: Math.min(1100, window.innerWidth - 16),
              height: Math.min(640, window.innerHeight - 24),
            }}
          >
            <ElementStudio focus={matPanel.focus} adapter={studioAdapter} onClose={() => setMatPanel(null)} />
          </div>,
          document.body
        )
      : null;

  const groupBtnClass = (active: boolean) =>
    `w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
      active
        ? 'bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311]'
        : 'text-[#57534E] dark:text-[#B8B2A6] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
    }`;

  const flyoutItemClass = (active: boolean) =>
    `h-8 px-2 rounded-lg text-[10.5px] font-alexandria font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors border ${
      active
        ? 'bg-[#1A1917] text-[#F6F4EF] border-[#1A1917] dark:bg-[#C5A572] dark:text-[#141311] dark:border-[#C5A572]'
        : 'bg-[#FAF9F6] dark:bg-[#24211D] text-[#1A1917] dark:text-[#F3EFE6] border-[#E5E1D8] dark:border-[#2C2A26] hover:bg-[#EFECE5] dark:hover:bg-[#2C2A26]'
    }`;

  const operationModes: { id: GanttMode; label: string; icon: React.ReactNode }[] = [
    { id: 'monthly', label: 'الشهر', icon: <CalendarDays className="w-3.5 h-3.5" /> },
    { id: 'weekly', label: 'الأسبوع', icon: <CalendarRange className="w-3.5 h-3.5" /> },
    { id: 'plan', label: 'عرض الخطة', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'plans_tool', label: 'أداة الخطط', icon: <ListChecks className="w-3.5 h-3.5" /> },
  ];

  const handleCycleProject = () => {
    if (projects.length <= 1) return;
    const curIdx = projects.findIndex((p) => p.id === selectedProject?.id);
    const nextIdx = (curIdx + 1) % projects.length;
    onSelectProject(projects[nextIdx].id);
  };

  // The sahifa dial can open the notebook stickers drawer.
  useEffect(() => {
    const onOpen = () => openEditorDrawer('stickers');
    window.addEventListener('raqim:open-notebook-stickers', onOpen);
    return () => window.removeEventListener('raqim:open-notebook-stickers', onOpen);
  });

  const isEditorOpen = openDrawer !== null;

  return (
    <div
      ref={containerRef}
      className="relative w-full flex-1 min-h-0 flex flex-col items-center justify-start gap-2 z-30"
    >
      {materialsPanel}
      {/* Text, drawing, images, stickers, tasks and new notebooks now live on the round dial in the sahifa. */}
      {/* SINGLE ARCHITECTURAL EDITING TOOLBAR (fills remaining calc(100vh - 40px) height with 20px top/bottom viewport margins) */}
      <nav
        aria-label="مجموعات أدوات مسطور"
        style={pbrPhysics ? { boxShadow: pbrPhysics.sideRailShadow } : undefined}
        className="w-[32px] min-w-[32px] max-w-[32px] flex-1 min-h-0 px-0 py-3 rounded-xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-sm flex flex-col items-center justify-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => toggleFlyout('modes')}
          data-tip="قروب العرض والزمن"
          data-tip-pos="right"
          aria-label="قروب العرض والزمن"
          className={groupBtnClass(activeFlyout === 'modes')}
        >
          <CalendarDays className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => toggleFlyout('tools')}
          data-tip="قروب الكتابة والصفحات"
          data-tip-pos="right"
          aria-label="قروب الكتابة والصفحات"
          className={groupBtnClass(activeFlyout === 'tools')}
        >
          <PenLine className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => openEditorDrawer('design')}
          data-tip="تحرير مسطور — الخلفيات والخط والأبعاد"
          data-tip-pos="right"
          aria-label="تحرير مسطور"
          className={groupBtnClass(isEditorOpen)}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => toggleFlyout('books')}
          data-tip="قروب الدفتر والمكتب"
          data-tip-pos="right"
          aria-label="قروب الدفتر والمكتب"
          className={groupBtnClass(activeFlyout === 'books')}
        >
          <BookOpen className="w-3.5 h-3.5" />
        </button>
      </nav>

      {/* FLYOUT GROUP 1: قروب العرض والزمن */}
      {activeFlyout === 'modes' && (
        <div
          dir="rtl"
          className="raqim-popup-glass fixed left-[46px] top-[20px] z-50 w-[250px] max-h-[calc(100vh-40px)] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-3 space-y-2.5 text-[#1A1917] dark:text-[#F3EFE6]"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
            <span className="text-xs font-bold font-alexandria">{monthLabel}</span>
            <button
              type="button"
              onClick={() => setActiveFlyout(null)}
              data-tip="إغلاق"
              data-tip-pos="top"
              aria-label="إغلاق"
              className="w-6 h-6 rounded-md hover:bg-[#EFECE5] dark:hover:bg-[#24211D] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {operationModes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  onChangeGanttMode(mode.id);
                  setActiveFlyout(null);
                }}
                data-tip={mode.label}
                data-tip-pos="top"
                aria-label={mode.label}
                className={flyoutItemClass(ganttMode === mode.id)}
              >
                {mode.icon}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26] flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={onPrevMonth}
              data-tip="الشهر السابق"
              data-tip-pos="top"
              aria-label="الشهر السابق"
              className={`${flyoutItemClass(false)} flex-1`}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onJumpToday();
                setActiveFlyout(null);
              }}
              data-tip="الانتقال لليوم"
              data-tip-pos="top"
              aria-label="الانتقال لليوم"
              className={`${flyoutItemClass(false)} flex-1`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              data-tip="الشهر التالي"
              data-tip-pos="top"
              aria-label="الشهر التالي"
              className={`${flyoutItemClass(false)} flex-1`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            {onOpenManualEntry && (
              <button
                type="button"
                onClick={() => {
                  onOpenManualEntry();
                  setActiveFlyout(null);
                }}
                data-tip="قراءة يدوية"
                data-tip-pos="top"
                aria-label="قراءة يدوية"
                className={`${flyoutItemClass(false)} flex-1`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
            {onOpenCitySettings && (
              <button
                type="button"
                onClick={() => {
                  onOpenCitySettings();
                  setActiveFlyout(null);
                }}
                data-tip={`المدينة: ${cityLabel}`}
                data-tip-pos="top"
                aria-label={`المدينة: ${cityLabel}`}
                className={`${flyoutItemClass(false)} flex-1`}
              >
                <MapPin className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {ganttMode === 'daily' && (
            <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26] space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10.5px] font-alexandria font-bold opacity-80">
                  إعدادات القرص اليومي
                </span>
                <div className="flex items-center gap-1">
                  {onChangeDailyOffMin && (
                    <button
                      type="button"
                      onClick={() => onChangeDailyOffMin(0)}
                      className="h-6 px-2 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[10px] font-alexandria font-bold cursor-pointer"
                    >
                      الآن
                    </button>
                  )}
                  {onToggleDailyDrawer && (
                    <button
                      type="button"
                      onClick={onToggleDailyDrawer}
                      className={`h-6 px-2 rounded-md text-[10px] font-alexandria font-bold cursor-pointer ${
                        dailyDrawerOpen
                          ? 'bg-[#964112] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
                          : 'bg-[#EFECE5] dark:bg-[#24211D]'
                      }`}
                    >
                      تعديل
                    </button>
                  )}
                </div>
              </div>
              {onChangeDailyOffMin && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] opacity-75">
                    <span>تدوير القرص</span>
                    <span className="font-mono tabular-nums">{dailyOffMin} د</span>
                  </div>
                  <input
                    type="range"
                    min={-240}
                    max={240}
                    value={Math.max(-240, Math.min(240, dailyOffMin))}
                    onChange={(e) => onChangeDailyOffMin(Number(e.target.value))}
                    className="w-full accent-[#964112] cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {ganttMode === 'plans_tool' && onChangePlansToolSubTab && (
            <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26] grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChangePlansToolSubTab('tasks_projects')}
                className={flyoutItemClass(plansToolSubTab === 'tasks_projects')}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>المشاريع</span>
              </button>
              <button
                type="button"
                onClick={() => onChangePlansToolSubTab('time_city')}
                className={flyoutItemClass(plansToolSubTab === 'time_city')}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>الأوقات</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* FLYOUT GROUP 2: قروب الكتابة والصفحات */}
      {activeFlyout === 'tools' && (
        <div
          dir="rtl"
          className="raqim-popup-glass fixed left-[46px] top-[20px] z-50 w-[230px] max-h-[calc(100vh-40px)] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-3 space-y-2.5 text-[#1A1917] dark:text-[#F3EFE6]"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
            <span className="text-xs font-bold font-alexandria">أدوات الصفحة</span>
            <button
              type="button"
              onClick={() => setActiveFlyout(null)}
              data-tip="إغلاق"
              data-tip-pos="top"
              aria-label="إغلاق"
              className="w-6 h-6 rounded-md hover:bg-[#EFECE5] dark:hover:bg-[#24211D] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26] space-y-1.5">
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                onClick={() => onSelectSide('right')}
                data-tip="الصفحة اليمنى"
                data-tip-pos="top"
                aria-label="الصفحة اليمنى"
                className={flyoutItemClass(activeSide === 'right')}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSelectSide('left')}
                data-tip="الصفحة اليسرى"
                data-tip-pos="top"
                aria-label="الصفحة اليسرى"
                className={flyoutItemClass(activeSide === 'left')}
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleBookmark}
                data-tip="الشريط المرجعي"
                data-tip-pos="top"
                aria-label="الشريط المرجعي"
                className={flyoutItemClass(isBookmarked)}
              >
                <Bookmark className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openEditorDrawer('pages')}
                data-tip="الهاشتاقات"
                data-tip-pos="top"
                aria-label="الهاشتاقات"
                className={flyoutItemClass(false)}
              >
                <FileText className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                disabled={activeSpreadIdx <= 0}
                onClick={() => onSwitchSpread(activeSpreadIdx - 1)}
                data-tip="الصفحة السابقة"
                data-tip-pos="top"
                aria-label="الصفحة السابقة"
                className={`${flyoutItemClass(false)} disabled:opacity-35`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold tabular-nums px-1">
                {toArNum(activeSpreadIdx + 1)} / {toArNum(spreads.length)}
              </span>
              <button
                type="button"
                disabled={activeSpreadIdx >= spreads.length - 1}
                onClick={() => onSwitchSpread(activeSpreadIdx + 1)}
                data-tip="الصفحة التالية"
                data-tip-pos="top"
                aria-label="الصفحة التالية"
                className={`${flyoutItemClass(false)} disabled:opacity-35`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onAddNewSpread}
                data-tip="صفحة جديدة"
                data-tip-pos="top"
                aria-label="صفحة جديدة"
                className={flyoutItemClass(false)}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLYOUT GROUP 4: قروب الدفتر والمكتب */}
      {activeFlyout === 'books' && (
        <div
          dir="rtl"
          className="raqim-popup-glass fixed left-[46px] top-[20px] z-50 w-[260px] max-h-[calc(100vh-40px)] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-3 space-y-2.5 text-[#1A1917] dark:text-[#F3EFE6]"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
            <span className="text-xs font-bold font-alexandria">الدفتر والمكتب</span>
            <button
              type="button"
              onClick={() => setActiveFlyout(null)}
              data-tip="إغلاق"
              data-tip-pos="top"
              aria-label="إغلاق"
              className="w-6 h-6 rounded-md hover:bg-[#EFECE5] dark:hover:bg-[#24211D] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <select
                value={selectedProject?.id || ''}
                onChange={(e) => onSelectProject(e.target.value)}
                className="flex-1 h-8 px-2 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-alexandria font-bold focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.dailyHours || 3}س · {p.durationDays}ي)
                  </option>
                ))}
              </select>
              {projects.length > 1 && (
                <button
                  type="button"
                  onClick={handleCycleProject}
                  data-tip="تبديل للخطة التالية"
                  data-tip-pos="top"
                  aria-label="تبديل للخطة التالية"
                  className={flyoutItemClass(false)}
                >
                  <Layers className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onToggleClosedCover();
                setActiveFlyout(null);
              }}
              data-tip={isClosedCover ? 'فتح الدفتر' : 'إغلاق الغلاف'}
              data-tip-pos="top"
              aria-label={isClosedCover ? 'فتح الدفتر' : 'إغلاق الغلاف'}
              className={flyoutItemClass(isClosedCover)}
            >
              {isClosedCover ? <BookOpen className="w-3.5 h-3.5" /> : <Book className="w-3.5 h-3.5" />}
            </button>

            {!live3D && <>
            <button
              type="button"
              onClick={() => {
                onToggleNotebookLowered();
                setActiveFlyout(null);
              }}
              data-tip={notebookLowered ? 'رفع الدفتر' : 'إنزال الدفتر'}
              data-tip-pos="top"
              aria-label={notebookLowered ? 'رفع الدفتر' : 'إنزال الدفتر'}
              className={flyoutItemClass(notebookLowered)}
            >
              {notebookLowered ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onToggleCalendarShiftLeft}
              data-tip="إزاحة التقويم"
              data-tip-pos="top"
              aria-label="إزاحة التقويم"
              className={flyoutItemClass(calendarShiftLeft)}
            >
              <MoveHorizontal className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onResetDeskPositions}
              data-tip="استعادة الموضع"
              data-tip-pos="top"
              aria-label="استعادة الموضع"
              className={flyoutItemClass(false)}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            </>}




            {onNavigateOutputsTab && (
              <button
                type="button"
                onClick={() => {
                  onNavigateOutputsTab('community');
                  setActiveFlyout(null);
                }}
                data-tip="الحديقة"
                data-tip-pos="top"
                aria-label="الحديقة"
                className={flyoutItemClass(false)}
              >
                <Trees className="w-3.5 h-3.5 text-[#1F4E37] dark:text-[#4EA87E]" />
              </button>
            )}

            {onOpenArchiveModal && (
              <button
                type="button"
                onClick={() => {
                  onOpenArchiveModal();
                  setActiveFlyout(null);
                }}
                data-tip="السجل"
                data-tip-pos="top"
                aria-label="السجل"
                className={flyoutItemClass(false)}
              >
                <Archive className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSound}
              data-tip={soundOn ? 'صوت الورق: يعمل' : 'صوت الورق: صامت'}
              data-tip-pos="top"
              aria-label={soundOn ? 'كتم صوت الورق' : 'تفعيل صوت الورق'}
              className={flyoutItemClass(soundOn)}
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              data-tip="طباعة"
              data-tip-pos="top"
              aria-label="طباعة"
              className={flyoutItemClass(false)}
            >
              <Printer className="w-3.5 h-3.5" />
            </button>

          </div>

          <div className="pt-1 border-t border-[#E5E1D8] dark:border-[#2C2A26] flex items-center justify-between text-[10px] text-[#57534E] dark:text-[#B8B2A6]">
            <span>التاريخ</span>
            <span className="font-semibold">{selectedDateFormatted}</span>
          </div>
        </div>
      )}

      {/* UNIFIED CUSTOMIZATION & EDITOR DRAWER (viewport height minus 20px top & 20px bottom margins) */}
      {openDrawer && (
        <div
          dir="rtl"
          className="raqim-popup-glass fixed left-[46px] top-[20px] bottom-[20px] max-h-[calc(100vh-40px)] z-50 w-[306px] sm:w-[296px] flex flex-col overflow-hidden rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E8E4DC] dark:border-[#2C2A26] shadow-[0_14px_38px_-10px_rgba(22,21,19,0.16)] p-3 gap-3 text-[#1A1917] dark:text-[#F3EFE6]"
        >
          <button type="button" aria-label="إغلاق محرر مسطور" className="self-end rounded border px-2 text-lg" onClick={()=>setOpenDrawer(null)}>×</button>
          {/* Top 5-Tab Segmented Bar (Pinned Header) */}
          <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#F2EFE9] dark:bg-[#24211D] shrink-0">
            {(
              [
                {
                  id: 'pbr',
                  label: 'الإضاءة والملمس الفيزيائي',
                  icon: <ZebraTextureIcon className="w-5 h-5 rounded-[3px]" />,
                  isZebra: true,
                },
                {
                  id: 'design',
                  label: 'الخامات والصور',
                  icon: <Palette className="w-3.5 h-3.5" />,
                  isZebra: false,
                },
                {
                  id: 'font',
                  label: 'الخط واللون',
                  icon: <Type className="w-3.5 h-3.5" />,
                  isZebra: false,
                },
                {
                  id: 'desk',
                  label: 'الأبعاد والمقاسات',
                  icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                  isZebra: false,
                },
                {
                  id: 'stickers',
                  label: 'ملصقات',
                  icon: <Sticker className="w-3.5 h-3.5" />,
                  isZebra: false,
                },
              ] as const
            ).map((tab) => {
              const isTabActive = openDrawer === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOpenDrawer(tab.id)}
                  data-tip={tab.label}
                  data-tip-pos="top"
                  aria-label={tab.label}
                  className={`h-7 rounded-lg flex items-center justify-center cursor-pointer transition-all ${
                    tab.isZebra
                      ? isTabActive
                        ? 'ring-2 ring-[#964112] dark:ring-[#C5A572] bg-[#FFFFFF] dark:bg-[#191816]'
                        : 'hover:bg-[#E7E2D8] dark:hover:bg-[#2D2A25]'
                      : isTabActive
                      ? 'bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311]'
                      : 'text-[#57534E] dark:text-[#B8B2A6] hover:bg-[#E7E2D8]/70 dark:hover:bg-[#2D2A25]'
                  }`}
                >
                  {tab.icon}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pl-0.5">
          {/* Colored Save Full Notebook & Calendar Style Bar (حفظ نمط الدفتر) */}
          <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#23201C] border border-[#E8E2D7] dark:border-[#302C26] p-2 space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={presetAccentHex}
                onChange={(e) => setPresetAccentHex(e.target.value)}
                title="لون بطاقة النمط"
                aria-label="لون بطاقة النمط"
                className="w-6 h-6 rounded-md cursor-pointer bg-transparent border-0 p-0 shrink-0"
              />
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCurrentAtelierPreset();
                  }
                }}
                placeholder="اسم النمط (اختياري)..."
                className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[10px] font-alexandria focus:outline-none focus:border-[#964112]"
              />
              <button
                type="button"
                onClick={handleSaveCurrentAtelierPreset}
                style={{ backgroundColor: presetJustSaved ? '#1F4E37' : presetAccentHex }}
                className="h-7 px-2.5 rounded-lg text-[#FAF9F6] text-[10px] font-alexandria font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-xs hover:opacity-90 transition-all"
              >
                {presetJustSaved ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>تم الحفظ</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3 h-3" />
                    <span>حفظ نمط الدفتر</span>
                  </>
                )}
              </button>
            </div>

            {savedPresets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#EAE5DC] dark:border-[#2E2A24]">
                {savedPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="group inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-md bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[9.5px] font-alexandria"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onApplyAtelierPreset) {
                          onApplyAtelierPreset(preset);
                        } else {
                          onUpdateCalPrefs({
                            ...preset.calPrefs,
                            savedAtelierPresets: savedPresets,
                          });
                          if (preset.notebookStyle) {
                            onUpdateNotebook(preset.notebookStyle);
                          }
                        }
                      }}
                      title={`تطبيق ${preset.name} على الدفتر والتقويم`}
                      className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#964112] dark:hover:text-[#C5A572]"
                    >
                      <span
                        style={{ backgroundColor: preset.accentHex || '#964112' }}
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                      />
                      <span className="font-semibold max-w-[90px] truncate">{preset.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAtelierPreset(preset.id)}
                      aria-label={`حذف ${preset.name}`}
                      className="w-3.5 h-3.5 rounded flex items-center justify-center text-[#8C857A] hover:text-[#9A2626] cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* TAB: DESIGN (المذكرة / التقويم / اللوح الزمني / أخرى — صف صورة + صف ملمس لكل عنصر) */}
          {openDrawer === 'design' && (() => {
            const sections = DESIGN_CATEGORY_SECTIONS[designCategory];
            return (
              <div className="space-y-3.5">
                {/* 4 Category Buttons: المذكرة | التقويم | اللوح الزمني | أخرى */}
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'notebook', label: 'المذكرة' },
                      { id: 'calendar', label: 'التقويم' },
                      { id: 'timeline', label: 'اللوح الزمني' },
                      { id: 'other', label: 'أخرى' },
                    ] as const
                  ).map((cat) => {
                    const active = designCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setDesignCategory(cat.id)}
                        className={`h-8 px-1 rounded-lg text-[10.5px] font-alexandria transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-[#633D22] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311] font-bold shadow-xs'
                            : 'bg-[#FAF9F6] dark:bg-[#24211D] text-[#1A1917] dark:text-[#F3EFE6] border border-[#EAE6DE] dark:border-[#2E2A25] hover:border-[#8B6F47]/60 font-medium'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* 2 Surface Sections per Category */}
                <div className="space-y-4">
                  {sections.map((section) => {
                    const cfg = getTargetBgConfig(section.target);
                    const overlay = calPrefs.alphaOverlays?.[section.target];
                    const texFit = overlay?.fit || 'cover';
                    const texScale = overlay?.scalePct ?? 100;
                    const active4k =
                      section.surface4k &&
                      (section.target === 'cover' ||
                        section.target === 'paper' ||
                        section.target === 'calendar_paper' ||
                        section.target === 'workspace' ||
                        section.target === 'timeline_paper')
                        ? uncompressed4kTextures?.[section.surface4k]
                        : undefined;
                    const colorPreviewUrl = active4k?.url || cfg.imageUrl;
                    const sectionColorHex =
                      section.target === 'workspace'
                        ? calPrefs.workspaceBgHex || '#E6E1D9'
                        : section.target === 'cover'
                        ? notebook?.coverTintHex || '#5A3921'
                        : section.target === 'paper'
                        ? paperTintHex
                        : section.target === 'timeline_frame'
                        ? calPrefs.timelineFrameBgHex || '#2B1E16'
                        : section.target === 'timeline_paper'
                        ? calPrefs.timelinePaperBgHex || '#FFFFFF'
                        : section.target === 'spine'
                        ? notebook?.spineBgHex || '#381F12'
                        : section.target === 'cover_plate'
                        ? notebook?.plateBgHex || '#F3EFE6'
                        : calPrefs.calendarBgHex || '#FFFFFF';

                    const activePlateShape: NotebookPlateShape =
                      notebook?.plateShape ||
                      (notebook?.plateStyle === 'cream_tilted' ? 'tilted' : 'classic');
                    const spineWidthVal = notebook?.spineWidthPx ?? 22;
                    const spineStitchMode = notebook?.spineStitchStyle || 'dashed';
                    const spineStitchColor = notebook?.spineStitchHex || '#E6C9A2';
                    const plateOffsetVal = notebook?.plateOffsetPct ?? 50;

                    return (
                      <section key={section.target} className="space-y-2">
                        {/* Section Heading with crisp hairline underline */}
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#1A1917]/75 dark:border-[#C5A572]/45">
                          <h3 className="text-[12px] font-alexandria font-semibold text-[#1A1917] dark:text-[#F3EFE6]">
                            {section.title}
                          </h3>
                          <div className="flex items-center gap-1.5">
                            {section.target === 'cover' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = !applyToAllFlag;
                                  setApplyToAllFlag(next);
                                  if (next && notebook) {
                                    onApplyCoverToAllBooks({
                                      cover: notebook.cover,
                                      coverCustomImageUrl: notebook.coverCustomImageUrl,
                                      coverImageScalePct: notebook.coverImageScalePct,
                                      coverImageFit: notebook.coverImageFit,
                                      coverTintHex: notebook.coverTintHex,
                                    });
                                  }
                                }}
                                title="تطبيق الغلاف على جميع الدفاتر"
                                className={`h-5 px-1.5 rounded text-[9px] font-alexandria font-bold cursor-pointer transition-colors ${
                                  applyToAllFlag
                                    ? 'bg-[#633D22] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                                    : 'bg-[#F2EFE9] dark:bg-[#24211D] text-[#686259] dark:text-[#A69E91]'
                                }`}
                              >
                                للكل
                              </button>
                            )}
                            {section.target === 'spine' && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitCoverChange({ spineHidden: !notebook?.spineHidden })
                                }
                                title={notebook?.spineHidden ? 'إظهار التجليدة' : 'إخفاء التجليدة'}
                                className="w-5 h-5 rounded bg-[#F2EFE9] dark:bg-[#24211D] text-[#57534E] dark:text-[#B8B2A6] flex items-center justify-center cursor-pointer hover:opacity-80"
                              >
                                {notebook?.spineHidden ? (
                                  <EyeOff className="w-3 h-3" />
                                ) : (
                                  <Eye className="w-3 h-3" />
                                )}
                              </button>
                            )}
                            {section.target === 'cover_plate' && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitCoverChange({ plateHidden: !notebook?.plateHidden })
                                }
                                title={notebook?.plateHidden ? 'إظهار البطاقة' : 'إخفاء البطاقة'}
                                className="h-5 px-1.5 rounded bg-[#F2EFE9] dark:bg-[#24211D] text-[#57534E] dark:text-[#B8B2A6] text-[9px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer hover:opacity-80"
                              >
                                {notebook?.plateHidden ? (
                                  <>
                                    <EyeOff className="w-2.5 h-2.5" />
                                    <span>مخفية</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-2.5 h-2.5" />
                                    <span>إخفاء</span>
                                  </>
                                )}
                              </button>
                            )}
                            <input
                              type="color"
                              value={sectionColorHex}
                              title={`لون ${section.title}`}
                              onChange={(e) => {
                                const hex = e.target.value;
                                if (section.target === 'workspace')
                                  onUpdateCalPrefs({ workspaceBgHex: hex });
                                else if (section.target === 'cover')
                                  commitCoverChange({ coverTintHex: hex });
                                else if (section.target === 'paper')
                                  onUpdateNotebook({ paperTintHex: hex });
                                else if (section.target === 'timeline_frame')
                                  onUpdateCalPrefs({ timelineFrameBgHex: hex });
                                else if (section.target === 'timeline_paper')
                                  onUpdateCalPrefs({ timelinePaperBgHex: hex });
                                else if (section.target === 'spine')
                                  commitCoverChange({ spineBgHex: hex });
                                else if (section.target === 'cover_plate')
                                  commitCoverChange({ plateBgHex: hex });
                                else onUpdateCalPrefs({ calendarBgHex: hex });
                              }}
                              className="w-4 h-4 rounded-sm cursor-pointer bg-transparent border-0 p-0"
                            />
                          </div>
                        </div>

                        {/* Ready cover pictures (from Lama) */}
                        {section.target === 'cover' && (
                          <div className="space-y-1">
                            <span className="block text-[9.5px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                              مكتبة خلفيات الغلاف
                            </span>
                            <div className="grid grid-cols-6 gap-1">
                              {/* «+»: add her own picture to the library */}
                              <label
                                title="إضافة صورة للمكتبة"
                                aria-label="إضافة صورة لمكتبة الخلفيات"
                                className="relative aspect-[3/4] rounded-md cursor-pointer border border-dashed border-[#8B6F47]/60 flex items-center justify-center text-[#8B6F47] hover:bg-[#8B6F47]/10 overflow-hidden"
                              >
                                <Plus className="w-4 h-4" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (f) addToUserLibrary(f);
                                  }}
                                />
                              </label>
                              {(calPrefs.userCoverLibrary || []).map((c) => (
                                <div key={c.id} className="relative group aspect-[3/4]">
                                  <button
                                    type="button"
                                    onClick={() => commitCoverChange({ coverCustomImageUrl: c.url })}
                                    title="صورتك"
                                    aria-label="خلفية غلاف من صورك"
                                    className="w-full h-full rounded-md overflow-hidden cursor-pointer border border-[#E5E1D8] dark:border-[#2C2A26] hover:ring-1 hover:ring-[#8B6F47]"
                                    style={{ backgroundImage: `url(${c.url})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateCalPrefs({ userCoverLibrary: (calPrefs.userCoverLibrary || []).filter((x) => x.id !== c.id) })
                                    }
                                    aria-label="شيلي الصورة من المكتبة"
                                    title="شيلي الصورة من المكتبة"
                                    className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-black/75 text-white text-[10px] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                              {READY_COVERS.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => void urlToDataUrl(c.url).then((d) => commitCoverChange({ coverCustomImageUrl: d }))}
                                  title={c.label}
                                  aria-label={`خلفية غلاف جاهزة: ${c.label}`}
                                  className="aspect-[3/4] rounded-md overflow-hidden cursor-pointer border border-[#E5E1D8] dark:border-[#2C2A26] hover:ring-1 hover:ring-[#8B6F47]"
                                  style={{ backgroundImage: `url(${c.url})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Extra Controls for التجليدة الجانبية للدفتر */}
                        {section.target === 'spine' && (
                          <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#23201C] p-2 space-y-2 border border-[#ECE8E0] dark:border-[#2A2722]">
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[9.5px]">
                                <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">
                                  عرض التجليدة الجانبية
                                </span>
                                <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">
                                  {spineWidthVal}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={10}
                                max={44}
                                step={1}
                                value={spineWidthVal}
                                onChange={(e) =>
                                  commitCoverChange({ spineWidthPx: Number(e.target.value) })
                                }
                                className="w-full h-1.5 accent-[#8B6F47] cursor-pointer"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[9.5px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6] shrink-0">
                                الخياطة
                              </span>
                              <div className="flex items-center gap-1 flex-1">
                                {(
                                  [
                                    { id: 'dashed', label: 'متقطع' },
                                    { id: 'solid', label: 'متصل' },
                                    { id: 'none', label: 'بدون' },
                                  ] as const
                                ).map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() =>
                                      commitCoverChange({ spineStitchStyle: st.id })
                                    }
                                    className={`flex-1 h-6 rounded-md text-[9.5px] font-alexandria font-bold cursor-pointer transition-colors ${
                                      spineStitchMode === st.id
                                        ? 'bg-[#1A1917] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                                        : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#57534E] dark:text-[#B8B2A6] border border-[#E5E1D8] dark:border-[#2C2A26]'
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                ))}
                              </div>
                              <input
                                type="color"
                                value={spineStitchColor}
                                title="لون خياطة التجليدة"
                                onChange={(e) =>
                                  commitCoverChange({ spineStitchHex: e.target.value })
                                }
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                              />
                            </div>
                          </div>
                        )}

                        {/* Extra Controls for بطاقة الغلاف (الشكل، الألوان، الموضع) */}
                        {section.target === 'cover_plate' && (
                          <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#23201C] p-2 space-y-2 border border-[#ECE8E0] dark:border-[#2A2722]">
                            <div className="space-y-1">
                              <span className="text-[9.5px] font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">
                                شكل البطاقة
                              </span>
                              <div className="grid grid-cols-3 gap-1">
                                {PLATE_SHAPE_OPTIONS.map((sh) => (
                                  <button
                                    key={sh.id}
                                    type="button"
                                    onClick={() => commitCoverChange({ plateShape: sh.id })}
                                    className={`h-6 rounded-md text-[9.5px] font-alexandria font-bold cursor-pointer transition-colors ${
                                      activePlateShape === sh.id
                                        ? 'bg-[#633D22] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                                        : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#57534E] dark:text-[#B8B2A6] border border-[#E5E1D8] dark:border-[#2C2A26]'
                                    }`}
                                  >
                                    {sh.label}
                                  </button>
                                ))}
                              </div>
                              {PLATE_TEMPLATE_GROUPS.map(({ group, items }) => (
                                <div key={group} className="space-y-1 pt-1">
                                  <span className="block text-[9.5px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                                    {group === 'بطاقات' ? 'بطاقات جاهزة' : group}
                                  </span>
                                  <div className="grid grid-cols-5 gap-1">
                                    {items.map((tpl) => (
                                      <button
                                        key={tpl.id}
                                        type="button"
                                        onClick={() => commitCoverChange({ plateShape: tpl.id })}
                                        title={tpl.label}
                                        aria-label={`بطاقة جاهزة: ${tpl.label}`}
                                        aria-pressed={activePlateShape === tpl.id}
                                        className={`h-10 rounded-md cursor-pointer flex items-center justify-center p-0.5 border ${
                                          activePlateShape === tpl.id
                                            ? 'border-[#633D22] ring-1 ring-[#633D22] dark:border-[#C5A572]'
                                            : 'border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#191816]'
                                        }`}
                                      >
                                        <img src={tpl.url} alt="" className="max-w-full max-h-full object-contain" />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECE8E0] dark:border-[#2A2722]">
                              <label className="flex items-center gap-1 text-[9.5px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                                <span>الإطار</span>
                                <input
                                  type="color"
                                  value={notebook?.plateBorderHex || '#C7B9A8'}
                                  onChange={(e) =>
                                    commitCoverChange({ plateBorderHex: e.target.value })
                                  }
                                  className="w-4 h-4 rounded cursor-pointer bg-transparent border-0 p-0"
                                />
                              </label>
                              <label className="flex items-center gap-1 text-[9.5px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                                <span>النص</span>
                                <input
                                  type="color"
                                  value={notebook?.plateTextHex || '#2C241D'}
                                  onChange={(e) =>
                                    commitCoverChange({ plateTextHex: e.target.value })
                                  }
                                  className="w-4 h-4 rounded cursor-pointer bg-transparent border-0 p-0"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  commitCoverChange({
                                    plateCentered: !(notebook?.plateCentered ?? true),
                                  })
                                }
                                className={`h-5 px-2 rounded text-[9px] font-alexandria font-bold cursor-pointer ${
                                  notebook?.plateCentered ?? true
                                    ? 'bg-[#1A1917] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                                    : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#57534E] dark:text-[#B8B2A6] border border-[#E5E1D8] dark:border-[#2C2A26]'
                                }`}
                              >
                                توسيط
                              </button>
                            </div>

                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[9.5px]">
                                <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">
                                  موضع البطاقة العمودي
                                </span>
                                <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">
                                  {plateOffsetVal}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={15}
                                max={85}
                                step={1}
                                value={plateOffsetVal}
                                onChange={(e) =>
                                  commitCoverChange({ plateOffsetPct: Number(e.target.value) })
                                }
                                className="w-full h-1.5 accent-[#8B6F47] cursor-pointer"
                              />
                            </div>
                          </div>
                        )}

                        {/* Stacked Rows: Row 1 (صورة) & Row 2 (ملمس) */}
                        <div className="divide-y divide-[#ECE8E0] dark:divide-[#2A2722]">
                          {/* ROW 1: صورة (Color / Albedo Image) */}
                          <div className="py-2 flex items-center gap-2">
                            <span
                              style={{ writingMode: 'vertical-rl' }}
                              className="text-[10px] font-alexandria font-medium text-[#57534E] dark:text-[#A69E91] shrink-0 select-none leading-none"
                            >
                              صورة
                            </span>

                            {/* Square Thumbnail / Upload Slot */}
                            <div className="relative group w-14 h-14 rounded-lg shrink-0 overflow-hidden">
                              <label
                                title={
                                  colorPreviewUrl
                                    ? `تغيير صورة ${section.title}`
                                    : `رفع صورة ${section.title}`
                                }
                                className={`w-full h-full flex items-center justify-center cursor-pointer transition-opacity ${
                                  colorPreviewUrl
                                    ? 'bg-[#24211D]'
                                    : 'bg-[#D6D4D0] dark:bg-[#2D2A25] hover:opacity-90'
                                }`}
                              >
                                {uploadingBgKey === `bg_${section.target}` ? (
                                  <span className="text-[10px] font-mono font-bold text-[#FFFFFF]">
                                    ...
                                  </span>
                                ) : colorPreviewUrl ? (
                                  <img
                                    src={colorPreviewUrl}
                                    alt={`صورة ${section.title}`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Plus className="w-5 h-5 text-[#FFFFFF]" />
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    void handleAddGalleryImageForTarget(
                                      section.target,
                                      e.target.files?.[0],
                                      section.surface4k
                                    );
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {colorPreviewUrl && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    cfg.setImage(undefined);
                                    if (onClear4kTexture && active4k && section.surface4k) {
                                      onClear4kTexture(section.surface4k);
                                    }
                                  }}
                                  title="إزالة الصورة"
                                  className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#1A1917]/80 text-[#FFFFFF] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>

                            {/* Fit Buttons + Scale Slider */}
                            <div className="flex-1 min-w-0 rounded-lg bg-[#FAF9F6] dark:bg-[#23201C] p-1.5 space-y-1.5">
                              <div className="grid grid-cols-3 gap-1">
                                {(
                                  [
                                    { id: 'contain', label: 'احتوائي', icon: <Scan className="w-3.5 h-3.5" /> },
                                    { id: 'repeat', label: 'متكرر', icon: <Repeat className="w-3.5 h-3.5" /> },
                                    { id: 'cover', label: 'تغطية', icon: <Maximize className="w-3.5 h-3.5" /> },
                                  ] as const
                                ).map((f) => (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => cfg.setFit(f.id)}
                                    data-tip={f.label}
                                    data-tip-pos="top"
                                    aria-label={f.label}
                                    className={`h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                                      cfg.fit === f.id
                                        ? 'bg-[#1A1917] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                                        : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#4A4640] dark:text-[#B8B2A6] hover:bg-[#EFECE5] dark:hover:bg-[#2C2823]'
                                    }`}
                                  >
                                    {f.icon}
                                  </button>
                                ))}
                              </div>

                              <div className="space-y-0.5">
                                <div className="flex items-center justify-between text-[9px] leading-tight">
                                  <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">
                                    تصغير / تكبير الصورة
                                  </span>
                                  <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">
                                    {cfg.scalePct}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={25}
                                  max={220}
                                  step={5}
                                  value={cfg.scalePct}
                                  onChange={(e) => cfg.setScale(Number(e.target.value))}
                                  className="w-full h-1.5 accent-[#8B6F47] cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>

                          {/* ROW 2: ملمس (Light & Shadow Normal / Alpha Texture Map) */}
                          <div className="py-2 flex items-center gap-2">
                            <span
                              style={{ writingMode: 'vertical-rl' }}
                              className="text-[10px] font-alexandria font-medium text-[#57534E] dark:text-[#A69E91] shrink-0 select-none leading-none"
                            >
                              ملمس
                            </span>

                            {/* Square Thumbnail / Upload Slot */}
                            <div className="relative group w-14 h-14 rounded-lg shrink-0 overflow-hidden">
                              <label
                                title={
                                  overlay?.imageUrl
                                    ? `تغيير ملمس ${section.title}`
                                    : `رفع خريطة ملمس (نور وظل) لـ ${section.title}`
                                }
                                className={`w-full h-full flex items-center justify-center cursor-pointer transition-opacity ${
                                  overlay?.imageUrl
                                    ? 'bg-[#24211D]'
                                    : 'bg-[#D6D4D0] dark:bg-[#2D2A25] hover:opacity-90'
                                }`}
                              >
                                {uploadingBgKey === `tex_${section.target}` ? (
                                  <span className="text-[10px] font-mono font-bold text-[#FFFFFF]">
                                    ...
                                  </span>
                                ) : overlay?.imageUrl ? (
                                  <img
                                    src={overlay.imageUrl}
                                    alt={`ملمس ${section.title}`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Plus className="w-5 h-5 text-[#FFFFFF]" />
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    void handleTextureOverlayFileSelect(
                                      section.target,
                                      e.target.files?.[0]
                                    );
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {overlay?.imageUrl && (
                                <button
                                  type="button"
                                  onClick={() => clearTextureOverlay(section.target)}
                                  title="إزالة الملمس"
                                  className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#1A1917]/80 text-[#FFFFFF] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>

                            {/* Fit Buttons + Scale Slider for Texture Map */}
                            <div className="flex-1 min-w-0 rounded-lg bg-[#FAF9F6] dark:bg-[#23201C] p-1.5 space-y-1.5">
                              <div className="grid grid-cols-3 gap-1">
                                {(
                                  [
                                    { id: 'contain', label: 'احتوائي', icon: <Scan className="w-3.5 h-3.5" /> },
                                    { id: 'repeat', label: 'متكرر', icon: <Repeat className="w-3.5 h-3.5" /> },
                                    { id: 'cover', label: 'تغطية', icon: <Maximize className="w-3.5 h-3.5" /> },
                                  ] as const
                                ).map((f) => (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={() =>
                                      updateTextureOverlayField(section.target, { fit: f.id })
                                    }
                                    data-tip={f.label}
                                    data-tip-pos="top"
                                    aria-label={f.label}
                                    className={`h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                                      texFit === f.id
                                        ? 'bg-[#1A1917] text-[#FFFFFF] dark:bg-[#C5A572] dark:text-[#141311]'
                                        : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#4A4640] dark:text-[#B8B2A6] hover:bg-[#EFECE5] dark:hover:bg-[#2C2823]'
                                    }`}
                                  >
                                    {f.icon}
                                  </button>
                                ))}
                              </div>

                              <div className="space-y-0.5">
                                <div className="flex items-center justify-between text-[9px] leading-tight">
                                  <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">
                                    تصغير / تكبير الصورة
                                  </span>
                                  <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">
                                    {texScale}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={25}
                                  max={220}
                                  step={5}
                                  value={texScale}
                                  onChange={(e) =>
                                    updateTextureOverlayField(section.target, {
                                      scalePct: Number(e.target.value),
                                    })
                                  }
                                  className="w-full h-1.5 accent-[#8B6F47] cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </section>
                    );
                  })}

                  {/* Dedicated Plans Ribbon / Bookmark Tab Customizer (شريط الخطط) inside Notebook Design tab */}
                  {designCategory === 'notebook' && (() => {
                    // there is one strap now, lying in the middle of the book
                    const activeRibbonShape: PlansRibbonShape = 'gutter';
                    const ribbonScalePct = calPrefs.plansRibbonScalePct ?? 100;
                    const ribbonShowLabel = calPrefs.plansRibbonShowLabel ?? true;
                    const ribbonColorHex = calPrefs.plansRibbonColorHex || '#B32020';
                    const activeCharm = calPrefs.plansRibbonCharm ?? 'tag';

                    return (
                      <section className="space-y-2 pt-1">
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#1A1917]/75 dark:border-[#C5A572]/45">
                          <h3 className="text-[12px] font-alexandria font-semibold text-[#1A1917] dark:text-[#F3EFE6]">
                            شريط الخطط (علامة التبويب)
                          </h3>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={ribbonColorHex}
                              title="لون شريط الخطط"
                              onChange={(e) =>
                                onUpdateCalPrefs({
                                  plansRibbonColorHex: e.target.value,
                                })
                              }
                              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                            />
                            {(calPrefs.plansRibbonCustomImageUrl ||
                              calPrefs.plansRibbonShape ||
                              calPrefs.plansRibbonColorHex) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCalPrefs({
                                    plansRibbonShape: 'gutter',
                                    plansRibbonCharm: undefined,
                                    plansRibbonColorHex: undefined,
                                    plansRibbonCustomImageUrl: undefined,
                                    plansRibbonScalePct: 100,
                                    plansRibbonShowLabel: true,
                                  })
                                }
                                title="استعادة الشريط الافتراضي (بين الأوراق)"
                                className="w-5 h-5 rounded bg-[#F2EFE9] dark:bg-[#24211D] text-[#57534E] dark:text-[#B8B2A6] flex items-center justify-center cursor-pointer hover:opacity-80"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#23201C] p-2.5 space-y-2.5 border border-[#ECE8E0] dark:border-[#2A2722]">
                          {/* Decoration hung on the end of the strap */}
                          <div className="space-y-1.5 pt-1 border-t border-[#ECE8E0] dark:border-[#2A2722]">
                            <div className="text-[10px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                              زينة على طرف الشريط
                            </div>
                            <div className="grid grid-cols-7 gap-1">
                              {RIBBON_CHARMS.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => onUpdateCalPrefs({ plansRibbonCharm: c.id })}
                                  title={c.label}
                                  aria-label={`زينة: ${c.label}`}
                                  aria-pressed={activeCharm === c.id}
                                  className={`h-8 rounded-md flex items-center justify-center cursor-pointer border transition-colors ${
                                    activeCharm === c.id
                                      ? 'border-[#8B6F47] bg-[#8B6F47]/10 dark:border-[#C5A572] dark:bg-[#C5A572]/10'
                                      : 'border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#191816]'
                                  }`}
                                >
                                  <CharmThumb id={c.id} />
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  calPrefs.plansRibbonCharmImageUrl
                                    ? onUpdateCalPrefs({ plansRibbonCharm: 'custom' })
                                    : charmInputRef.current?.click()
                                }
                                onDoubleClick={() => charmInputRef.current?.click()}
                                title={calPrefs.plansRibbonCharmImageUrl ? 'زينتك (ضغطتين لتغييرها)' : 'رفع زينة من صورة'}
                                aria-label="زينة من صورتك"
                                aria-pressed={activeCharm === 'custom'}
                                className={`h-8 rounded-md flex items-center justify-center cursor-pointer border border-dashed transition-colors ${
                                  activeCharm === 'custom'
                                    ? 'border-[#8B6F47] bg-[#8B6F47]/10 dark:border-[#C5A572]'
                                    : 'border-[#C9C2B5] dark:border-[#3A352F] bg-[#FFFFFF] dark:bg-[#191816]'
                                }`}
                              >
                                {calPrefs.plansRibbonCharmImageUrl ? (
                                  <img src={calPrefs.plansRibbonCharmImageUrl} alt="" className="max-h-6 max-w-full object-contain" />
                                ) : charmBusy ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Upload className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            <input
                              ref={charmInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadRibbonCharm(f);
                                e.target.value = '';
                              }}
                            />
                          </div>

                          {/* The strap's size */}
                          <div className="space-y-0.5 pt-1 border-t border-[#ECE8E0] dark:border-[#2A2722]">
                            <div className="flex items-center justify-between text-[9px]">
                              <span className="font-alexandria font-bold text-[#1A1917] dark:text-[#EAE5DC]">حجم الشريط</span>
                              <span className="font-mono font-bold tabular-nums text-[#57534E] dark:text-[#B8B2A6]">{ribbonScalePct}%</span>
                            </div>
                            <input
                              type="range"
                              min={60}
                              max={160}
                              step={5}
                              value={ribbonScalePct}
                              onChange={(e) => onUpdateCalPrefs({ plansRibbonScalePct: Number(e.target.value) })}
                              className="w-full h-1.5 accent-[#A91E1E] cursor-pointer"
                            />
                          </div>
                        </div>
                      </section>
                    );
                  })()}
                </div>
              </div>
            );
          })()}

          {/* TAB: PBR (الإضاءة والملمس الفيزيائي — أيقونة الزيبرا) */}
          {openDrawer === 'pbr' && (() => {
            const grainIntensity = calPrefs.pbrGrainIntensity ?? 100;
            const lightAngleDeg = calPrefs.pbrLightAngleDeg ?? 45;
            const shadowDepth = calPrefs.pbrShadowDepth ?? 100;
            const coverEngine: PbrCoverEngineMode = calPrefs.pbrCoverEngine ?? 'hybrid';
            const activeLocalTex = uncompressed4kTextures?.[pbrUploadSurface];

            return (
              <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#23201C] border border-[#EAE6DE] dark:border-[#2C2A26] p-3 space-y-3">
                {/* Header: الإضاءة والملمس الفيزيائي + Reset */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold font-alexandria text-[#8B6F47] dark:text-[#C5A572]">
                    الإضاءة والملمس الفيزيائي
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCalPrefs({
                        pbrGrainIntensity: 100,
                        pbrLightAngleDeg: 45,
                        pbrShadowDepth: 100,
                        pbrFuzzIntensity: 100,
                        pbrCoverEngine: 'hybrid',
                      })
                    }
                    data-tip="استعادة الإضاءة الافتراضية (45°)"
                    data-tip-pos="top"
                    aria-label="استعادة الإضاءة الافتراضية"
                    className="w-7 h-7 rounded-lg bg-[#EFECE5] dark:bg-[#191816] flex items-center justify-center cursor-pointer hover:opacity-80"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Engine Selector: Three+Babylon | Three.js | Babylon.js */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-alexandria font-bold">محرك الجلد</span>
                    <span className="font-mono text-[9.5px] text-[#686259] dark:text-[#A69E91]">
                      {coverEngine === 'hybrid'
                        ? 'Three + Babylon'
                        : coverEngine === 'threejs'
                        ? 'Three.js'
                        : 'Babylon.js'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'hybrid', label: 'Three+Babylon' },
                        { id: 'threejs', label: 'Three.js' },
                        { id: 'babylonjs', label: 'Babylon.js' },
                      ] as const
                    ).map((eng) => (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => onUpdateCalPrefs({ pbrCoverEngine: eng.id })}
                        className={`h-7 rounded-lg text-[9.5px] font-mono font-bold cursor-pointer transition-colors ${
                          coverEngine === eng.id
                            ? 'bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311]'
                            : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#57534E] dark:text-[#B8B2A6] border border-[#E5E1D8] dark:border-[#2C2A26]'
                        }`}
                      >
                        {eng.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Slider 1: شدة الخشونة والملمس */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-alexandria font-bold">شدة الخشونة والملمس</span>
                    <span className="font-mono font-bold tabular-nums">{grainIntensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={grainIntensity}
                    onChange={(e) =>
                      onUpdateCalPrefs({ pbrGrainIntensity: Number(e.target.value) })
                    }
                    className="w-full accent-[#8B6F47] cursor-pointer"
                  />
                  <p className="text-[9px] text-[#686259] dark:text-[#A69E91] leading-snug">
                    تُستمد الخشونة تلقائياً من صورة الملمس المرفوعة لكل سطح.
                  </p>
                </div>

                {/* Slider 3: زاوية الإضاءة */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-alexandria font-bold">زاوية الإضاءة</span>
                    <span className="font-mono font-bold tabular-nums">{lightAngleDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={lightAngleDeg}
                    onChange={(e) =>
                      onUpdateCalPrefs({ pbrLightAngleDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[#8B6F47] cursor-pointer"
                  />
                </div>

                {/* Slider 4: عمق الظلال والطبقات */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-alexandria font-bold">عمق الظلال والطبقات</span>
                    <span className="font-mono font-bold tabular-nums">{shadowDepth}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    step={5}
                    value={shadowDepth}
                    onChange={(e) =>
                      onUpdateCalPrefs({ pbrShadowDepth: Number(e.target.value) })
                    }
                    className="w-full accent-[#8B6F47] cursor-pointer"
                  />
                </div>

                {/* Resolution Selector: 1500px | 2K */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26]">
                  <span className="text-[10.5px] font-alexandria font-bold">دقة الخامات</span>
                  <div className="grid grid-cols-2 gap-1 w-28">
                    {(
                      [
                        { id: 1500, label: '1500px' },
                        { id: 2048, label: '2K' },
                      ] as const
                    ).map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => onUpdateCalPrefs({ pbrTextureResolution: res.id })}
                        className={`h-6 rounded-md text-[9.5px] font-mono font-bold cursor-pointer transition-colors ${
                          activeTextureRes === res.id
                            ? 'bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311]'
                            : 'bg-[#FFFFFF] dark:bg-[#191816] text-[#57534E] dark:text-[#B8B2A6] border border-[#E5E1D8] dark:border-[#2C2A26]'
                        }`}
                      >
                        {res.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Ready-made textures (from Lama) for the chosen surface */}
                <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26] space-y-1.5">
                  <span className="block text-[10px] font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                    مكتبة الملمس الجاهزة
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {READY_TEXTURES.map((t) => {
                      const on = activeLocalTex?.name === `${t.id}.webp`;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            if (onLoad4kTexture) void readyTextureFile(t).then((f) => onLoad4kTexture(pbrUploadSurface, f));
                          }}
                          title={t.label}
                          aria-label={`ملمس جاهز: ${t.label}`}
                          aria-pressed={on}
                          className={`aspect-square rounded-md overflow-hidden cursor-pointer border ${
                            on ? 'border-[#8B6F47] ring-1 ring-[#8B6F47] dark:border-[#C5A572]' : 'border-[#E5E1D8] dark:border-[#2C2A26]'
                          }`}
                          style={{ backgroundImage: `url(${t.shade})`, backgroundSize: 'cover' }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Local Uncompressed Texture Loader (matching bottom of Image 4) */}
                <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#2C2A26] space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-alexandria font-bold text-[#57534E] dark:text-[#B8B2A6]">
                      خامة محلية بدون ضغط ({activeTextureRes === 2048 ? '2K' : '1500'})
                    </span>
                    {activeLocalTex && onClear4kTexture && (
                      <button
                        type="button"
                        onClick={() => onClear4kTexture(pbrUploadSurface)}
                        className="text-[9.5px] font-alexandria text-[#9A3A28] hover:underline cursor-pointer"
                      >
                        مسح
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={pbrUploadSurface}
                      onChange={(e) => setPbrUploadSurface(e.target.value as TactileSurfaceId)}
                      className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[10.5px] font-alexandria font-semibold focus:outline-none"
                    >
                      {PBR_SURFACE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <label className="h-8 px-2.5 rounded-lg bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] text-[10.5px] font-alexandria font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-90 shrink-0">
                      <Upload className="w-3 h-3" />
                      <span>تحميل</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file && onLoad4kTexture) {
                            onLoad4kTexture(pbrUploadSurface, file);
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {activeLocalTex && (
                    <div className="text-[9.5px] font-mono text-[#8B6F47] dark:text-[#C5A572] truncate">
                      {activeLocalTex.name} · {activeLocalTex.width}×{activeLocalTex.height}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB: FONT (تحرير الخط المفصل) */}
          {openDrawer === 'font' && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="text-[10.5px] font-bold text-[#57534E] dark:text-[#B8B2A6]">
                  خط المحتوى — الدفاتر والأوراق والنوتات
                </label>
                <select
                  value={chosenFont}
                  onChange={(e) => {setFontDraft(e.target.value);setFontStatus('');}}
                  className="w-full h-8 px-2 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-alexandria focus:outline-none"
                >
                  {calPrefs.customFontName && calPrefs.customFontDataUrl && (
                    <option value={calPrefs.customContentFontFamily ? `'${calPrefs.customContentFontFamily}', 'Amiri', sans-serif` : (calPrefs.contentFontCss || calPrefs.fontFamily)}>
                      {calPrefs.customFontName} (مرفوع)
                    </option>
                  )}
                  {!NOTEBOOK_FONTS.some(f=>f.css===chosenFont)&&!chosenFont.includes('RaqimCustom_')&&<option value={chosenFont}>{chosenFont}</option>}
                  {NOTEBOOK_FONTS.map((f) => (
                    <option key={f.id} value={f.css}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-[#57534E] dark:text-[#B8B2A6]">
                    رفع ملف خط من الجهاز
                  </span>
                  <label
                    data-tip="رفع ملف خط (TTF / WOFF)"
                    data-tip-pos="top"
                    aria-label="رفع ملف خط"
                    className="w-7 h-7 rounded-md bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept=".ttf,.otf,.woff,.woff2"
                      className="hidden"
                      onChange={(e) => {
                        void handleFontFileUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {calPrefs.customFontName && (
                  <div className="flex items-center justify-between text-[9.5px] text-[#8B6F47] dark:text-[#C5A572]">
                    <span className="truncate font-bold">{calPrefs.customFontName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCalPrefs({
                          customFontName: undefined,
                          customFontDataUrl: undefined,
                          contentFontCss: "'Amiri', serif",
                        })
                      }
                      data-tip="حذف الخط المرفوع"
                      data-tip-pos="top"
                      aria-label="حذف الخط المرفوع"
                      className="w-6 h-6 rounded flex items-center justify-center text-[#7A2319] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5E1D8] dark:border-[#2C2A26]">
                  <span className="text-[10px] font-semibold">خطوط النظام المثبتة</span>
                  <DeviceFontMenu
                    selectedFontCss={chosenFont}
                    onSelectFont={(css) => {
                      setFontDraft(css);setFontStatus('');
                    }}
                    isDark={isDark}
                    compactLabel="خطوط الجهاز"
                  />
                </div>
              </div>

              <button type="button" onClick={()=>void activateFont()} className="w-full rounded-lg bg-[#1A1917] text-white py-2 font-tajawal font-bold">تفعيل الخط في مساحة العمل</button>
              {fontStatus&&<p role="status" className="text-xs font-tajawal">{fontStatus}</p>}
              <div className="rounded-lg border p-2 space-y-2">
                {([['contentFontSizePx','ارتفاع النص (px)',15],['contentLineHeightPx','ارتفاع حاوية السطر (px)',28],['contentTextOffsetPx','إزاحة النص: + أعلى / − أسفل',0]] as const).map(([key,label,initial])=><label key={key} className="flex items-center justify-between gap-2">
                  <span>{label}</span>
                  <input type="number" step="any" min={key==='contentTextOffsetPx'?undefined:1} value={calPrefs[key]??initial} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&(key==='contentTextOffsetPx'||n>0))onUpdateCalPrefs({[key]:n})}} className="w-24 rounded border px-1"/>
                </label>)}
                <div className="text-xs">الارتفاع بعد ملاءمة الحاوية: {fittedTextHeight(activeFontSize,calPrefs.contentLineHeightPx??28)} px</div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold text-[#57534E] dark:text-[#B8B2A6]">
                    لون الخط والحبر
                  </span>
                  <input
                    type="color"
                    value={activeInkColor}
                    onChange={(e) => {
                      onUpdateNotebook({ inkColorHex: e.target.value });
                      onUpdateCalPrefs({ calendarTextHex: e.target.value });
                    }}
                    className="w-6 h-5 rounded border border-[#E5E1D8] cursor-pointer bg-transparent"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {INK_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => {
                        onUpdateNotebook({ inkColorHex: sw.hex });
                        onUpdateCalPrefs({ calendarTextHex: sw.hex });
                      }}
                      style={{ backgroundColor: sw.hex }}
                      title={sw.label}
                      className={`w-6 h-6 rounded-md cursor-pointer ${
                        activeInkColor === sw.hex
                          ? 'ring-2 ring-offset-1 ring-[#8B6F47]'
                          : 'opacity-80'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold text-[#57534E] dark:text-[#B8B2A6]">
                  اتجاه الكتابة
                </span>
                <button
                  type="button"
                  onClick={onToggleTextDir}
                  data-tip={textDir === 'rtl' ? 'عربي (يمين ← يسار)' : 'English (LTR)'}
                  data-tip-pos="top"
                  aria-label="تبديل اتجاه الكتابة"
                  className="w-7 h-7 rounded-md bg-[#EFECE5] dark:bg-[#24211D] flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-3 text-center">
                <p
                  style={{
                    fontFamily: chosenFont,
                    fontSize: `${measuredFontSize}px`,
                    lineHeight: `${calPrefs.contentLineHeightPx??28}px`,
                    position: 'relative', top: `${-(calPrefs.contentTextOffsetPx??0)}px`,
                    color: isDark && activeInkColor === '#1A1917' ? '#F3EFE6' : activeInkColor,
                  }}
                  className="raqim-content-line"
                >
                  لكل فكرة أثر، ولكل يوم مسطور.
                </p>
              </div>
            </div>
          )}

          {/* TAB: DESK (الأبعاد والتقويم واللوحة الزمنية) */}
          {openDrawer === 'desk' && (() => {
            const cellW = calPrefs.dayCellWidthPx ?? 52;
            const cellH = calPrefs.dayCellHeightPx ?? 48;
            const gapX = calPrefs.dayCellGapXPx ?? calPrefs.dayCellGapPx ?? 4;
            const gapY = calPrefs.dayCellGapYPx ?? calPrefs.dayCellGapPx ?? 4;
            const groupW = 7 * cellW + 6 * gapX;
            const groupH = 5 * cellH + 4 * gapY;

            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-1 bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-1.5 rounded-lg">
                  <button
                    type="button"
                    onClick={onPrevMonth}
                    data-tip="الشهر السابق"
                    data-tip-pos="top"
                    aria-label="الشهر السابق"
                    className="w-7 h-7 rounded-md bg-[#FFFFFF] dark:bg-[#191816] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-bold">{monthLabel}</span>
                  <button
                    type="button"
                    onClick={onJumpToday}
                    data-tip="الانتقال لليوم"
                    data-tip-pos="top"
                    aria-label="الانتقال لليوم"
                    className="w-7 h-7 rounded-md bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center cursor-pointer"
                  >
                    <CalendarCheck className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onNextMonth}
                    data-tip="الشهر التالي"
                    data-tip-pos="top"
                    aria-label="الشهر التالي"
                    className="w-7 h-7 rounded-md bg-[#FFFFFF] dark:bg-[#191816] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Notebook size — the height stays fixed, the width follows the ratio */}
                <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-[#8B6F47] dark:text-[#C5A572]">مقاس الدفتر</div>
                  <p className="text-[9.5px] leading-relaxed opacity-75">
                    الارتفاع ثابت، والعرض يتغيّر بالنسبة (العرض : الارتفاع).
                  </p>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { r: A5_PAGE_RATIO, label: 'A5', hint: 'المقاس القياسي للدفاتر (148×210 مم)' },
                        { r: 1, label: '1:1', hint: 'الارتفاع = العرض' },
                        { r: 1.5, label: '1:1.5', hint: 'الارتفاع مرة ونصف العرض' },
                        { r: 2, label: '1:2', hint: 'الارتفاع ضعف العرض' },
                      ] as const
                    ).map((o) => {
                      const on = (calPrefs.notebookPageRatio ?? A5_PAGE_RATIO) === o.r;
                      return (
                        <button
                          key={o.r}
                          type="button"
                          onClick={() => onUpdateCalPrefs({ notebookPageRatio: o.r })}
                          data-tip={o.hint}
                          data-tip-pos="top"
                          aria-label={`${o.label} — ${o.hint}`}
                          aria-pressed={on}
                          className={`h-12 rounded-md border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                            on
                              ? 'border-[#8B6F47] bg-[#8B6F47]/10 dark:border-[#C5A572] dark:bg-[#C5A572]/10'
                              : 'border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#C5A572]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="block border border-current rounded-[1px] opacity-70"
                            style={{ height: 18, width: Math.round(18 / o.r) }}
                          />
                          <span dir="ltr" className="text-[9.5px] font-mono font-bold">{o.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Timeline Dimensions */}
                <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-[#8B6F47] dark:text-[#C5A572]">
                    لوح الشريط الزمني
                  </div>

                  <PartsMarginControls frame="timeline" />

                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="font-semibold">موضع X</span>
                      <span className="font-mono font-bold">{calPrefs.timelineOffsetX ?? 0}</span>
                    </div>
                    <input
                      type="range"
                      min={-220}
                      max={220}
                      step={4}
                      value={calPrefs.timelineOffsetX ?? 0}
                      onChange={(e) => onUpdateCalPrefs({ timelineOffsetX: Number(e.target.value) })}
                      className="w-full accent-[#8B6F47] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Calendar Sheet Dimensions */}
                <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-[#8B6F47] dark:text-[#C5A572]">
                    ورق التقويم (مستقل عن الأيام)
                  </div>

                  <PartsMarginControls frame="calendar" />
                </div>

                {/* Wall gap */}
                <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-[#8B6F47] dark:text-[#C5A572]">
                    الجدار: فجوة الظل عن الطاولة
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="font-semibold">من أسفل الجدار</span>
                      <span className="font-mono font-bold">{calPrefs.wallGapVh ?? 2.5}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={0.5}
                      value={calPrefs.wallGapVh ?? 2.5}
                      onChange={(e) => onUpdateCalPrefs({ wallGapVh: Number(e.target.value) })}
                      className="w-full accent-[#8B6F47] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Day Squares Group */}
                <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-[#8B6F47] dark:text-[#C5A572]">
                      مجموعة مربعات الأيام
                    </span>
                    <span className="text-[9px] font-mono opacity-75">
                      {groupW}×{groupH}px
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between text-[9.5px]">
                        <span className="font-semibold">عرض المربع</span>
                        <span className="font-mono font-bold">{cellW}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={130}
                        step={2}
                        value={cellW}
                        onChange={(e) => onUpdateCalPrefs({ dayCellWidthPx: Number(e.target.value) })}
                        className="w-full accent-[#8B6F47] cursor-pointer"
                      />
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between text-[9.5px]">
                        <span className="font-semibold">طول المربع</span>
                        <span className="font-mono font-bold">{cellH}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={130}
                        step={2}
                        value={cellH}
                        onChange={(e) => onUpdateCalPrefs({ dayCellHeightPx: Number(e.target.value) })}
                        className="w-full accent-[#8B6F47] cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="pt-1 border-t border-[#E5E1D8] dark:border-[#2C2A26] space-y-1.5">
                    <div className="text-[10px] font-bold">البعد بين كل يوم</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px]">
                          <span>أفقي</span>
                          <span className="font-mono font-bold">{gapX}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={1}
                          value={gapX}
                          onChange={(e) => onUpdateCalPrefs({ dayCellGapXPx: Number(e.target.value) })}
                          className="w-full accent-[#8B6F47] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px]">
                          <span>عمودي</span>
                          <span className="font-mono font-bold">{gapY}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={1}
                          value={gapY}
                          onChange={(e) => onUpdateCalPrefs({ dayCellGapYPx: Number(e.target.value) })}
                          className="w-full accent-[#8B6F47] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-1 border-t border-[#E5E1D8] dark:border-[#2C2A26] space-y-1.5">
                    <div className="text-[10px] font-bold">هوامش المجموعة</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px]">
                          <span>أعلى</span>
                          <span className="font-mono font-bold">{calPrefs.dayGroupMarginTopPx ?? 4}px</span>
                        </div>
                        <input
                          type="range"
                          min={-16}
                          max={120}
                          step={2}
                          value={calPrefs.dayGroupMarginTopPx ?? 4}
                          onChange={(e) =>
                            onUpdateCalPrefs({ dayGroupMarginTopPx: Number(e.target.value) })
                          }
                          className="w-full accent-[#8B6F47] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px]">
                          <span>أسفل</span>
                          <span className="font-mono font-bold">{calPrefs.dayGroupMarginBottomPx ?? 4}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={120}
                          step={2}
                          value={calPrefs.dayGroupMarginBottomPx ?? 4}
                          onChange={(e) =>
                            onUpdateCalPrefs({ dayGroupMarginBottomPx: Number(e.target.value) })
                          }
                          className="w-full accent-[#8B6F47] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px]">
                          <span>يمين</span>
                          <span className="font-mono font-bold">{calPrefs.dayGroupMarginRightPx ?? 0}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={160}
                          step={2}
                          value={calPrefs.dayGroupMarginRightPx ?? 0}
                          onChange={(e) =>
                            onUpdateCalPrefs({ dayGroupMarginRightPx: Number(e.target.value) })
                          }
                          className="w-full accent-[#8B6F47] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[9px]">
                          <span>يسار</span>
                          <span className="font-mono font-bold">{calPrefs.dayGroupMarginLeftPx ?? 0}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={160}
                          step={2}
                          value={calPrefs.dayGroupMarginLeftPx ?? 0}
                          onChange={(e) =>
                            onUpdateCalPrefs({ dayGroupMarginLeftPx: Number(e.target.value) })
                          }
                          className="w-full accent-[#8B6F47] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Numbers Style & Darkness */}
                <div className="rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 space-y-2">
                  <div className="text-[10.5px] font-bold">أرقام داخل التقويم</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'radial', label: 'النمط الإشعاعي', icon: <Compass className="w-3.5 h-3.5" /> },
                        { id: 'daily', label: 'النمط اليومي', icon: <CalendarCheck className="w-3.5 h-3.5" /> },
                        { id: 'standard', label: 'النمط العادي', icon: <Hash className="w-3.5 h-3.5" /> },
                      ] as const
                    ).map((st) => {
                      const active = (calPrefs.calendarNumberStyle || 'radial') === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => onUpdateCalPrefs({ calendarNumberStyle: st.id })}
                          data-tip={st.label}
                          data-tip-pos="top"
                          aria-label={st.label}
                          className={`h-7 rounded-md flex items-center justify-center cursor-pointer ${
                            active
                              ? 'bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311]'
                              : 'bg-[#FFFFFF] dark:bg-[#191816] opacity-80'
                          }`}
                        >
                          {st.icon}
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex items-center justify-between text-[10px] font-semibold cursor-pointer">
                    <span>صفر بادئ للأرقام (٠١، ٠٢)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(calPrefs.calendarNumberPadded)}
                      onChange={(e) => onUpdateCalPrefs({ calendarNumberPadded: e.target.checked })}
                      className="accent-[#8B6F47] w-3.5 h-3.5"
                    />
                  </label>

                  <div className="space-y-0.5 pt-1 border-t border-[#E5E1D8] dark:border-[#2C2A26]">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold">عتامة خط مسطور</span>
                      <span className="font-mono font-bold">{calDarknessPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      step={5}
                      value={calDarknessPct}
                      onChange={(e) => onUpdateCalPrefs({ textDarkness: Number(e.target.value) / 100 })}
                      className="w-full accent-[#8B6F47] cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onResetDeskPositions}
                    data-tip="استعادة الموضع"
                    data-tip-pos="top"
                    aria-label="استعادة الموضع"
                    className="h-8 rounded-lg bg-[#EFECE5] dark:bg-[#24211D] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onResetCalPrefs}
                    data-tip="استعادة الأبعاد"
                    data-tip-pos="top"
                    aria-label="استعادة الأبعاد"
                    className="h-8 rounded-lg bg-[#EFECE5] dark:bg-[#24211D] flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* TAB: STICKERS */}
          {openDrawer === 'stickers' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-alexandria">
                  ملصقات ({activeSide === 'right' ? 'الصفحة اليمنى' : 'الصفحة اليسرى'})
                </span>
                <button
                  type="button"
                  onClick={onTriggerStickerUpload}
                  data-tip="رفع ملصق"
                  data-tip-pos="top"
                  aria-label="رفع ملصق"
                  className="w-7 h-7 rounded-md bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5 max-h-60 overflow-y-auto">
                {builtinStamps.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      onAddSticker(st.dataUrl, st.title);
                      setOpenDrawer(null);
                    }}
                    className="p-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#8B6F47] transition-colors cursor-pointer flex items-center justify-center"
                    title={st.title}
                  >
                    <img src={st.dataUrl} alt={st.title} className="w-10 h-10 object-contain" />
                  </button>
                ))}
                {libraryStickers.slice(0, 16).map((lst) => (
                  <button
                    key={lst.id}
                    type="button"
                    onClick={() => {
                      onAddSticker(lst.imageDataUrl, lst.title);
                      setOpenDrawer(null);
                    }}
                    className="p-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#8B6F47] transition-colors cursor-pointer flex items-center justify-center"
                    title={lst.title}
                  >
                    <img
                      src={lst.imageDataUrl}
                      alt={lst.title}
                      className="w-10 h-10 object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB: PAGES & HASHTAGS */}
          {openDrawer === 'pages' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-1.5 bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-1.5 rounded-lg">
                <button
                  type="button"
                  disabled={activeSpreadIdx <= 0}
                  onClick={() => onSwitchSpread(activeSpreadIdx - 1)}
                  className="w-7 h-7 rounded-md bg-[#FFFFFF] dark:bg-[#191816] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  aria-label="الصفحة السابقة"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-bold tabular-nums">
                  صفحة {toArNum(activeSpreadIdx + 1)} / {toArNum(spreads.length)}
                </span>
                <button
                  type="button"
                  disabled={activeSpreadIdx >= spreads.length - 1}
                  onClick={() => onSwitchSpread(activeSpreadIdx + 1)}
                  className="w-7 h-7 rounded-md bg-[#FFFFFF] dark:bg-[#191816] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  aria-label="الصفحة التالية"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onAddNewSpread}
                  data-tip="صفحة جديدة"
                  data-tip-pos="top"
                  aria-label="صفحة جديدة"
                  className="w-7 h-7 rounded-md bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2 pt-1 border-t border-[#E5E1D8] dark:border-[#2C2A26]">
                <div className="flex items-center gap-1 text-[11px] font-bold text-[#57534E] dark:text-[#B8B2A6]">
                  <Hash className="w-3.5 h-3.5 text-[#8B6F47] dark:text-[#C5A572]" />
                  <span>هاشتاقات الصفحة</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(currentSpread?.hashtags || []).map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[10.5px] font-alexandria font-semibold"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveHashtag(tag)}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                        aria-label={`إزالة ${tag}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!hashtagInput.trim()) return;
                    onAddHashtag(hashtagInput);
                    setHashtagInput('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={hashtagInput}
                    onChange={(e) => setHashtagInput(e.target.value)}
                    placeholder="#أضف_هاشتاق"
                    className="flex-1 h-8 px-2.5 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs focus:outline-none"
                  />
                  <button
                    type="submit"
                    data-tip="إضافة هاشتاق"
                    data-tip-pos="top"
                    aria-label="إضافة هاشتاق"
                    className="w-8 h-8 rounded-lg bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </div>
          )}
          </div>
        </div>
      )}
    </div>
  );
};
