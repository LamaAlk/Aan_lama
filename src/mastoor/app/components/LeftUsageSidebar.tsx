import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpRight,
  BookCopy,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Eraser,
  FileText,
  FoldHorizontal,
  FolderKanban,
  FolderOpen,
  GripVertical,
  ImagePlus,
  Link2,
  Loader2,
  Magnet,
  MousePointer2,
  MoveHorizontal,
  PenTool,
  Plus,
  RotateCcw,
  Scissors,
  Shield,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Workflow,
  X,
} from 'lucide-react';
import type {
  BoardBrushType,
  CoverMaterial,
  JournalLayoutType,
  JournalLeatherSkin,
  JournalSizeCode,
  PlanAccentColor,
  RenderQualityPreset,
  SahifaBook,
  StudioEphemeraHostType,
  WallBoardCard,
  WallCardColor,
  WallCardKind,
} from '../types/sahifa';
import type { EphemeraAssetDef } from '../data/ephemeraCatalog';
import { EPHEMERA_CATALOG } from '../data/ephemeraCatalog';
import {
  BOOK_PRESET_TEMPLATES,
  MAX_DESK_BOOKS,
  WALL_CARD_PALETTE,
  type BookPresetTemplate,
} from '../data/sahifaData';
import {
  BOARD_STICKER_PRESETS,
  drawBoardStickerOnCanvas,
} from '../scene/boardBrushRenderer';

export type UsagePrimarySection = 'base' | 'edit';
export type UsageBaseSubTab = 'paper' | 'folder' | 'binder' | 'notebook' | 'note';
export type UsageEditSubTab = 'brush' | 'text' | 'clippings';
export type Board2DTool = 'select' | 'draw' | 'eraser' | 'connect';

export interface BoardEditorToolState {
  tool: Board2DTool;
  brush: BoardBrushType;
  inkColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  horizontalScrollEnabled: boolean;
}

export const BOARD_INK_SWATCHES = [
  { hex: '#1C1917', label: 'فحم' },
  { hex: '#8B1E3F', label: 'عنابي' },
  { hex: '#3D5A3E', label: 'زيتوني' },
  { hex: '#B8862D', label: 'مغرة ذهبية' },
  { hex: '#284B70', label: 'كحلي' },
  { hex: '#C66B4F', label: 'طيني' },
  { hex: '#7D4E96', label: 'خزامى' },
  { hex: '#F3EFE6', label: 'أبيض طباشيري' },
] as const;

export const BOARD_PEN_BRUSHES: {
  id: BoardBrushType;
  label: string;
  defaultWidth: number;
  defaultOpacity: number;
}[] = [
  { id: 'ink', label: 'قلم حبر', defaultWidth: 3.8, defaultOpacity: 0.96 },
  { id: 'calligraphy', label: 'قلم خط', defaultWidth: 5.2, defaultOpacity: 0.96 },
  { id: 'pencil', label: 'قلم رصاص', defaultWidth: 3.2, defaultOpacity: 0.78 },
  { id: 'marker', label: 'فلوماستر', defaultWidth: 5.8, defaultOpacity: 0.9 },
  { id: 'highlighter', label: 'تحديد مضيء', defaultWidth: 8.5, defaultOpacity: 0.34 },
  { id: 'watercolor', label: 'فرشاة ناعمة', defaultWidth: 7.4, defaultOpacity: 0.65 },
];

const CARD_COLORS: WallCardColor[] = ['cream', 'sand', 'sage', 'blush', 'lavender', 'sky'];

const PLACEMENT_TARGETS: { id: StudioEphemeraHostType; label: string }[] = [
  { id: 'board', label: 'السبورة' },
  { id: 'book_cover', label: 'غلاف' },
  { id: 'book_page', label: 'ورقة' },
  { id: 'desk', label: 'الطاولة' },
];

const LAYOUT_OPTIONS: { id: JournalLayoutType; label: string }[] = [
  { id: 'trifold_wrap', label: 'تغليف بلسان طويل' },
  { id: 'band_wrap', label: 'غلاف بحبل مطاطي' },
  { id: 'tab_buckle', label: 'لسان إغلاق جانبي' },
];

const SIZE_OPTIONS: JournalSizeCode[] = ['A5', 'A6', 'A7', 'M5'];

const SKIN_OPTIONS: {
  id: JournalLeatherSkin;
  label: string;
  swatch: string;
  coverMat: CoverMaterial;
  accent: PlanAccentColor;
}[] = [
  { id: 'croc_oxblood', label: 'تمساح عنابي', swatch: '#581820', coverMat: 'rose', accent: 'plum' },
  { id: 'espresso_supple', label: 'إسبريسو ناعم', swatch: '#3C251C', coverMat: 'leather', accent: 'amber' },
  { id: 'hornback_cognac', label: 'كونياك بارز', swatch: '#7A4223', coverMat: 'fawn', accent: 'terracotta' },
  { id: 'croc_forest', label: 'تمساح زمردي', swatch: '#1F4533', coverMat: 'damask', accent: 'emerald' },
  { id: 'obsidian_wrinkled', label: 'أسود مطفي', swatch: '#282624', coverMat: 'obsidian', accent: 'slate' },
  { id: 'pony_cowhide', label: 'فرو بقري', swatch: '#7B4E2D', coverMat: 'leather', accent: 'amber' },
  { id: 'pony_zebra', label: 'فرو زيبرا', swatch: '#D6CFC0', coverMat: 'obsidian', accent: 'slate' },
  { id: 'pony_dalmatian', label: 'فرو منقط', swatch: '#EFEAE0', coverMat: 'linen', accent: 'terracotta' },
  { id: 'croc_cowhide_split', label: 'تمساح + فرو', swatch: '#4B281B', coverMat: 'leather', accent: 'amber' },
  { id: 'espresso_ribbon_charms', label: 'إسبريسو بتعليقات', swatch: '#261A16', coverMat: 'obsidian', accent: 'amber' },
  { id: 'croc_burgundy_pearls', label: 'قرمزي بلؤلؤ', swatch: '#6A1224', coverMat: 'rose', accent: 'plum' },
  { id: 'traveler_distressed_pen', label: 'رحّالة معتّق + قلم', swatch: '#462C20', coverMat: 'leather', accent: 'amber' },
  { id: 'wrap_flap_laced_pen', label: 'غلاف ملتف + قلم ذهبي', swatch: '#5B3E2E', coverMat: 'leather', accent: 'amber' },
  { id: 'deckle_grimoire_strap', label: 'ورق معتّق يدوي', swatch: '#523728', coverMat: 'leather', accent: 'terracotta' },
  { id: 'crisscross_buffalo_wrap', label: 'جاموس بخياطة X', swatch: '#6B4229', coverMat: 'fawn', accent: 'terracotta' },
];

function getBookSwatch(book: SahifaBook): string {
  if (book.leatherSkin) {
    const found = SKIN_OPTIONS.find((s) => s.id === book.leatherSkin);
    if (found) return found.swatch;
  }
  switch (book.coverMaterial) {
    case 'damask':
      return '#1F4533';
    case 'rose':
      return '#581820';
    case 'obsidian':
      return '#282624';
    case 'fawn':
      return '#7A4223';
    case 'linen':
      return '#C6B79F';
    default:
      return '#4B281B';
  }
}

/** Architectural Rectangle Glyph («شكل مستطيل كناية عن الأوراق والدفاتر») */
function PaperRectangleGlyph({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="5"
        y="3"
        width="14"
        height="18"
        rx="1.8"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <line x1="8.2" y1="8.2" x2="15.8" y2="8.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
      <line x1="8.2" y1="12" x2="15.8" y2="12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
      <line x1="8.2" y1="15.8" x2="13.2" y2="15.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.45" />
    </svg>
  );
}

/** Mini stroke-character SVG preview for each pen brush */
function BrushStrokeGlyph({ brush, active }: { brush: BoardBrushType; active: boolean }) {
  if (brush === 'calligraphy') {
    return (
      <svg viewBox="0 0 28 16" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M3 12.5 C8 4, 15 13, 24.5 4.2" stroke="currentColor" strokeWidth="3.2" strokeLinecap="butt" />
        <path
          d="M3 12.5 C8 4, 15 13, 24.5 4.2"
          stroke={active ? '#0B0B0C' : 'currentColor'}
          strokeOpacity={active ? 0.25 : 0.4}
          strokeWidth="0.9"
          transform="translate(1.2,-1.1)"
        />
      </svg>
    );
  }
  if (brush === 'pencil') {
    return (
      <svg viewBox="0 0 28 16" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M3 11.5 Q10 4.5, 16 10 T25 5.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeDasharray="3.2 1.2 1.8 1" opacity="0.88" />
      </svg>
    );
  }
  if (brush === 'marker') {
    return (
      <svg viewBox="0 0 28 16" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M3.5 11.5 L12 5.5 L18 10.5 L24.5 5" stroke="currentColor" strokeWidth="4.2" strokeLinecap="square" strokeLinejoin="bevel" />
      </svg>
    );
  }
  if (brush === 'highlighter') {
    return (
      <svg viewBox="0 0 28 16" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M3 9 H25" stroke="currentColor" strokeWidth="7.5" strokeLinecap="butt" opacity="0.38" />
        <path d="M5 9 H23" stroke="currentColor" strokeWidth="1.2" opacity="0.85" />
      </svg>
    );
  }
  if (brush === 'watercolor') {
    return (
      <svg viewBox="0 0 28 16" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M3.5 10.5 C9 4, 17 12, 24.5 5.5" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity="0.24" />
        <path d="M3.5 10.5 C9 4, 17 12, 24.5 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 16" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
      <path d="M3 11.5 C9 4.5, 16 12, 25 4.8" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/** Live mini canvas sticker preview */
function StickerThumb({ stickerKey, size = 34 }: { stickerKey: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawBoardStickerOnCanvas(ctx, stickerKey, size * 0.5, size * 0.5, size * 0.44);
  }, [stickerKey, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: `${size}px`, height: `${size}px` }}
      className="block pointer-events-none select-none"
    />
  );
}

interface LeftUsageSidebarProps {
  openSection: UsagePrimarySection | null;
  onSetOpenSection: (sec: UsagePrimarySection | null) => void;
  isNoir: boolean;
  isEvening: boolean;
  isBoardFrontEdit: boolean;
  renderQuality: RenderQualityPreset;
  activeBoardPage: number;
  pageStrokesCount: number;
  boardEditor: BoardEditorToolState;
  onUpdateBoardEditor: (patch: Partial<BoardEditorToolState>) => void;
  selectedBoardCard: WallBoardCard | null;
  onUpdateBoardCard: (cardId: string, patch: Partial<WallBoardCard>) => void;
  onDeleteBoardCard: (cardId: string) => void;
  onAddBoardCard: (kind: WallCardKind, opts?: Partial<Omit<WallBoardCard, 'id'>>) => void;
  onClearBoardStrokes: () => void;
  onExitBoard2D: () => void;
  onEnterBoard2D: () => void;
  onUndo: () => void;
  // Base items (Books, Folio, Binder, Waraq Flow, Ephemera)
  deskBooks: SahifaBook[];
  libraryBooks: SahifaBook[];
  activeBookId: string;
  folioOpen: boolean;
  binderFolded: boolean;
  sheetStatus: { sheet: number; total: number; label: string };
  ephemeraTargetHost: StudioEphemeraHostType;
  magneticSnapEnabled: boolean;
  catalogPreviews: Record<string, string>;
  detectedScreenCounts: Record<string, number>;
  exportingId: string | null;
  deskBookDragActive: boolean;
  deskDragOverReturnZone: boolean;
  panelDropRef: React.RefObject<HTMLDivElement | null>;
  railButtonRef: React.RefObject<HTMLButtonElement | null>;
  onSelectEphemeraTargetHost: (host: StudioEphemeraHostType) => void;
  onToggleMagneticSnap: () => void;
  onSelectRenderQuality: (mode: RenderQualityPreset) => void;
  onPlaceBookOnDesk: (bookId: string) => void;
  onReturnBookToLibrary: (bookId: string) => void;
  onStartLibraryBookDrag: (book: SahifaBook, e: React.PointerEvent) => void;
  onCreateBook: (input: {
    name: string;
    layout: JournalLayoutType;
    size: JournalSizeCode;
    skin: JournalLeatherSkin;
    coverMat: CoverMaterial;
    accent: PlanAccentColor;
  }) => void;
  onExportBook: (book: SahifaBook) => void;
  onExportBinder: () => void;
  onFlipPage: (dir: 1 | -1) => void;
  onToggleBinderFold: () => void;
  onToggleFolioOpen: () => void;
  onOpenFolio2D: () => void;
  onOpenWaraqFlow: () => void;
  onQuickAddEphemera: (asset: EphemeraAssetDef) => void;
  onStartEphemeraDrag: (asset: EphemeraAssetDef, e: React.PointerEvent) => void;
}

export const LeftUsageSidebar: React.FC<LeftUsageSidebarProps> = ({
  openSection,
  onSetOpenSection,
  isNoir,
  isEvening,
  isBoardFrontEdit,
  renderQuality,
  activeBoardPage,
  pageStrokesCount,
  boardEditor,
  onUpdateBoardEditor,
  selectedBoardCard,
  onUpdateBoardCard,
  onDeleteBoardCard,
  onAddBoardCard,
  onClearBoardStrokes,
  onExitBoard2D,
  onEnterBoard2D,
  onUndo,
  deskBooks,
  libraryBooks,
  activeBookId,
  folioOpen,
  binderFolded,
  sheetStatus,
  ephemeraTargetHost,
  magneticSnapEnabled,
  catalogPreviews,
  detectedScreenCounts,
  exportingId,
  deskBookDragActive,
  deskDragOverReturnZone,
  panelDropRef,
  railButtonRef,
  onSelectEphemeraTargetHost,
  onToggleMagneticSnap,
  onSelectRenderQuality,
  onPlaceBookOnDesk,
  onReturnBookToLibrary,
  onStartLibraryBookDrag,
  onCreateBook,
  onExportBook,
  onExportBinder,
  onFlipPage,
  onToggleBinderFold,
  onToggleFolioOpen,
  onOpenFolio2D,
  onOpenWaraqFlow,
  onQuickAddEphemera,
  onStartEphemeraDrag,
}) => {
  const [baseTab, setBaseTab] = useState<UsageBaseSubTab>('paper');
  const [editTab, setEditTab] = useState<UsageEditSubTab>('brush');
  const [panelOpen, setPanelOpen] = useState<boolean>(false);
  const [bookSubMode, setBookSubMode] = useState<'shelf' | 'craft'>('shelf');
  const [clippingsSub, setClippingsSub] = useState<'stickers' | 'photos' | 'paper'>('stickers');

  // Auto-open board editing settings immediately when entering 2D Board Front View
  useEffect(() => {
    if (isBoardFrontEdit) {
      setEditTab('brush');
      setPanelOpen(true);
    }
  }, [isBoardFrontEdit]);

  // Close drawer cleanly whenever rail returns to resting 50/50 split
  useEffect(() => {
    if (openSection === null) {
      setPanelOpen(false);
    }
  }, [openSection]);

  // Create Book craft form & Ready-Made Templates state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(BOOK_PRESET_TEMPLATES[0].id);
  const [newBookName, setNewBookName] = useState('');
  const [newBookLayout, setNewBookLayout] = useState<JournalLayoutType>('band_wrap');
  const [newBookSize, setNewBookSize] = useState<JournalSizeCode>('A6');
  const [newBookSkin, setNewBookSkin] = useState<JournalLeatherSkin>('traveler_distressed_pen');

  const handleSelectBookTemplate = (tpl: BookPresetTemplate) => {
    setSelectedTemplateId(tpl.id);
    setNewBookName(tpl.name);
    setNewBookLayout(tpl.layout);
    setNewBookSize(tpl.size);
    setNewBookSkin(tpl.skin);
  };

  const handleQuickAddTemplate = (tpl: BookPresetTemplate) => {
    onCreateBook({
      name: tpl.name,
      layout: tpl.layout,
      size: tpl.size,
      skin: tpl.skin,
      coverMat: tpl.coverMat,
      accent: tpl.accent,
    });
    setBookSubMode('shelf');
  };

  // Quick Note & Text composer states
  const [noteColor, setNoteColor] = useState<WallCardColor>('cream');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const [textHeading, setTextHeading] = useState('');
  const [textContent, setTextContent] = useState('');
  const [textAlign, setTextAlign] = useState<'right' | 'center' | 'left'>('right');
  const [textSize, setTextSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [textStyle, setTextStyle] = useState<'display' | 'editorial' | 'bold'>('display');
  const [textCardColor, setTextCardColor] = useState<WallCardColor>('cream');

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const deskIsFull = deskBooks.length >= MAX_DESK_BOOKS;

  const railShell = isNoir
    ? 'bg-[#0B0B0C]/96 text-[#DCD7C9] border-[#2A2C30] rounded-[6px]'
    : isEvening
      ? 'bg-[#14110E]/96 text-[#F4EFE8] border-[#312921] rounded-xl'
      : 'bg-[#1B1714]/96 text-[#F6F1E9] border-[#3C332A] rounded-xl';
  const panelShell = isNoir
    ? 'bg-[#0E0E11]/98 text-[#DCD7C9] border-[#2A2C30] rounded-[6px]'
    : isEvening
      ? 'bg-[#15120F]/98 text-[#F4EFE8] border-[#352D25] rounded-2xl'
      : 'bg-[#1C1714]/98 text-[#F6F1E9] border-[#42382F] rounded-2xl';
  const btnRadius = isNoir ? 'rounded-[3px]' : 'rounded-xl';
  const segRadius = isNoir ? 'rounded-[2px]' : 'rounded-lg';
  const activeBtn = isNoir
    ? 'bg-[#E56320] text-[#0B0B0C] border-[#F07838] font-semibold'
    : 'bg-[#C9A356] text-[#1A140B] border-[#DFC07D] font-semibold';
  const idleBtn = isNoir
    ? 'bg-[#16171B] text-[#D8D1C4] border-[#2A2C32] hover:bg-[#212228] hover:text-[#FFF8EE]'
    : 'bg-[#26201B] text-[#EAE1D4] border-[#3A3128] hover:bg-[#322923] hover:text-[#FFF8EE]';
  const railIdleBtn = isNoir
    ? 'text-[#C8C3B6] hover:bg-[#191A1E] hover:text-[#F4EFE4] border-transparent'
    : 'text-[#DFD5C7] hover:bg-[#2A231E] hover:text-[#FAF5EC] border-transparent';
  const segmentTrack = isNoir
    ? 'bg-[#080809] border-[#25272B]'
    : 'bg-[#120F0D] border-[#2F2720]';
  const dividerClass = isNoir ? 'bg-[#2E3036]' : 'bg-[#F5E6CE]/20';
  const accentText = isNoir ? 'text-[#E56320]' : 'text-[#D9B468]';
  const mutedText = isNoir ? 'text-[#848990]' : 'text-[#A69785]';

  const BASE_RAIL_ITEMS: {
    id: UsageBaseSubTab;
    label: string;
    fullTitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'paper', label: 'ورق', fullTitle: 'ورقة (إضافة وتنسيق ورق)', icon: FileText },
    { id: 'folder', label: 'ملف أوراق', fullTitle: 'ملف أوراق (حاوية أوراق)', icon: FolderOpen },
    { id: 'binder', label: 'مجلد ملفات', fullTitle: 'مجلد ملفات (حاوية ملفات)', icon: FolderKanban },
    { id: 'notebook', label: 'دفتر', fullTitle: 'دفتر (إضافة وتنسيق الدفاتر)', icon: BookCopy },
    { id: 'note', label: 'ملاحظات', fullTitle: 'ملاحظات سريعة ولاصقة', icon: StickyNote },
  ];

  const EDIT_RAIL_ITEMS: {
    id: UsageEditSubTab;
    label: string;
    fullTitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'brush', label: 'القلم والفرشة', fullTitle: 'القلم والفرشة وإعدادات التحرير', icon: PenTool },
    { id: 'text', label: 'النص', fullTitle: 'إضافة وتنسيق النص', icon: Type },
    { id: 'clippings', label: 'قصاصات وزينة', fullTitle: 'القصاصات والملصقات والزينة', icon: Scissors },
  ];

  const activeBaseMeta = BASE_RAIL_ITEMS.find((i) => i.id === baseTab) || BASE_RAIL_ITEMS[0];
  const activeEditMeta = EDIT_RAIL_ITEMS.find((i) => i.id === editTab) || EDIT_RAIL_ITEMS[0];

  const handlePhotoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAddBoardCard('photo', {
          title: file.name.replace(/\.[^.]+$/, '') || 'صورة',
          body: '',
          imageDataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCraftBookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const skinInfo = SKIN_OPTIONS.find((s) => s.id === newBookSkin) || SKIN_OPTIONS[0];
    onCreateBook({
      name: newBookName.trim() || `دفتر ${newBookSize}`,
      layout: newBookLayout,
      size: newBookSize,
      skin: newBookSkin,
      coverMat: skinInfo.coverMat,
      accent: skinInfo.accent,
    });
    setNewBookName('');
    setBookSubMode('shelf');
  };

  const handleSubmitTextCard = (e: React.FormEvent) => {
    e.preventDefault();
    const title = textHeading.trim() || (textStyle === 'bold' ? 'عنوان رئيسي' : 'نص جديد');
    const body = textContent.trim();
    onAddBoardCard(textStyle === 'bold' && !body ? 'tag' : 'note', {
      title,
      body,
      color: textCardColor,
      textAlign,
      textSize,
      textStyle,
    });
    setTextHeading('');
    setTextContent('');
  };

  const handleSubmitQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    onAddBoardCard('note', {
      title: noteTitle.trim() || 'ملاحظة سريعة',
      body: noteBody.trim() || 'انقر مرتين للتعديل',
      color: noteColor,
    });
    setNoteTitle('');
    setNoteBody('');
  };

  const renderEphemeraGrid = (category: 'paper' | 'notes' | 'stickers' | 'photos') => {
    const list = EPHEMERA_CATALOG.filter((a) => a.category === category);
    return (
      <div className="grid grid-cols-2 gap-1.5">
        {list.map((asset) => {
          const thumb = catalogPreviews[asset.id];
          const screens = detectedScreenCounts[asset.id] ?? asset.expectedScreens;
          return (
            <div
              key={asset.id}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                onStartEphemeraDrag(asset, e);
              }}
              className={`border p-1.5 flex flex-col gap-1 cursor-grab active:cursor-grabbing transition-colors ${btnRadius} ${
                isNoir
                  ? 'border-[#2B2D33] bg-[#15161A] hover:border-[#E56320]/65'
                  : 'border-[#3E352D] bg-[#26201B] hover:border-[#C9A356]/65'
              }`}
            >
              <div className="relative w-full aspect-[4/3] rounded-md bg-[#110F0D] border border-white/10 overflow-hidden flex items-center justify-center p-1">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={asset.label}
                    draggable={false}
                    className="max-w-full max-h-full object-contain pointer-events-none select-none"
                  />
                ) : null}
                {screens > 0 && (
                  <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/80 text-[8.5px] font-bold text-[#F5D68E]">
                    {screens === 1 ? '١ شاشة' : `${screens} شاشات`}
                  </span>
                )}
              </div>
              <div className="text-[10.5px] font-display font-bold truncate">{asset.label}</div>
              <button
                type="button"
                onClick={() => onQuickAddEphemera(asset)}
                className={`h-6 w-full text-[10px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${activeBtn}`}
              >
                <Plus className="w-3 h-3" />
                <span>إضافة</span>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside
      dir="ltr"
      aria-label="أدوات الاستخدام والتحرير"
      className="pointer-events-none fixed left-[15px] top-[15px] bottom-[15px] z-40 flex items-stretch gap-2.5 max-w-[calc(100vw-30px)]"
    >
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoPicked}
      />

      {/* FULL-HEIGHT VERTICAL RECTANGLE RAIL (100vh - 30px: 15px top & 15px bottom margin)
          Exact 50/50 vertical split by a centered horizontal line: Rectangle (top) · Pen (bottom), with Undo cleanly at the very top */}
      <div
        className={`pointer-events-auto relative w-[54px] h-full border shadow-[0_20px_48px_-14px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden shrink-0 ${railShell} ${
          deskBookDragActive && deskDragOverReturnZone
            ? isNoir
              ? 'border-[#E56320] ring-1 ring-[#E56320]'
              : 'border-[#C9A356] ring-2 ring-[#C9A356]'
            : ''
        }`}
      >
        {/* Top Undo Control («وفوق علامة تراجع») — floating inside top cap so the center dividing line stays dead-center 50/50 */}
        <button
          type="button"
          onClick={onUndo}
          title="تراجع (Ctrl+Z)"
          aria-label="تراجع"
          className={`absolute top-1.5 left-1/2 -translate-x-1/2 z-10 w-9 h-9 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${railIdleBtn}`}
        >
          <Undo2 className={`w-[17px] h-[17px] ${accentText}`} />
        </button>

        {/* MAIN SPLIT BODY: RESTING (exact 50/50 Rectangle / Pen) OR IN-RAIL EXPANDED ICONS */}
        {openSection === null ? (
          <div className="flex-1 flex flex-col">
            {/* UPPER 50% HALF: Rectangle Icon («في الأعلى مستطيل») */}
            <button
              ref={railButtonRef}
              type="button"
              onClick={() => {
                onSetOpenSection('base');
                setPanelOpen(false);
              }}
              title="البيز الأساس — اضغط لإظهار أيقونات الورق والملفات والدفتر والملاحظات"
              aria-label="الأوراق والملفات والدفاتر"
              className={`flex-1 w-full pt-8 flex items-center justify-center cursor-pointer transition-colors ${
                deskBookDragActive && deskDragOverReturnZone ? activeBtn : railIdleBtn
              }`}
            >
              <PaperRectangleGlyph className="w-6 h-6" />
            </button>

            {/* EXACT CENTER HORIZONTAL LINE («يتوسطه خط») */}
            <span className={`w-full h-px shrink-0 ${dividerClass}`} />

            {/* LOWER 50% HALF: Pen Icon («في الأسفل قلم») */}
            <button
              type="button"
              onClick={() => {
                onSetOpenSection('edit');
                setPanelOpen(isBoardFrontEdit);
              }}
              title="أدوات التحرير — اضغط لإظهار القلم والفرشة والنص والقصاصات"
              aria-label="أدوات التحرير"
              className={`flex-1 w-full flex items-center justify-center cursor-pointer transition-colors ${railIdleBtn}`}
            >
              <PenTool className="w-[21px] h-[21px]" />
            </button>
          </div>
        ) : openSection === 'base' ? (
          /* RECTANGLE CLICKED: 5 Base Icons appear RIGHT ON THE RAIL (ورق · ملف أوراق · مجلد ملفات · دفتر · ملاحظات) */
          <div className="flex-1 flex flex-col pt-12">
            <span className={`w-full h-px shrink-0 ${dividerClass}`} />
            <div className="flex-1 flex flex-col items-center justify-between py-2.5 px-1.5 gap-1.5">
              {/* Click Rectangle Header again to return cleanly to the 50/50 split */}
              <button
                ref={railButtonRef}
                type="button"
                onClick={() => {
                  setPanelOpen(false);
                  onSetOpenSection(null);
                }}
                title="العودة للشريط الرئيسي"
                aria-label="العودة للشريط الرئيسي"
                className={`w-10 h-8 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                  isNoir
                    ? 'bg-[#1A1614] border-[#E56320]/45 text-[#E56320]'
                    : 'bg-[#28211A] border-[#C9A356]/45 text-[#D9B468]'
                }`}
              >
                <PaperRectangleGlyph className="w-4 h-4" />
              </button>

              {/* THE 5 BASE ICONS DIRECTLY ON THE RAIL */}
              <div className="flex-1 flex flex-col items-center justify-center gap-2 w-full">
                {BASE_RAIL_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = panelOpen && baseTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (panelOpen && baseTab === item.id) {
                          setPanelOpen(false);
                        } else {
                          setBaseTab(item.id);
                          setPanelOpen(true);
                        }
                      }}
                      title={item.fullTitle}
                      aria-label={item.label}
                      className={`w-10 h-11 border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${btnRadius} ${
                        isActive ? activeBtn : railIdleBtn
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span className="text-[8.5px] font-display leading-none truncate max-w-[38px]">
                        {item.label.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Horizontal Divider + Bottom Pen Switch */}
            <span className={`w-full h-px shrink-0 ${dividerClass}`} />
            <button
              type="button"
              onClick={() => {
                onSetOpenSection('edit');
                setPanelOpen(isBoardFrontEdit);
              }}
              title="التبديل إلى أدوات التحرير (القلم)"
              aria-label="أدوات التحرير"
              className={`h-14 w-full flex items-center justify-center cursor-pointer transition-colors shrink-0 ${railIdleBtn}`}
            >
              <PenTool className="w-[19px] h-[19px]" />
            </button>
          </div>
        ) : (
          /* PEN CLICKED: 3 Editing Icons appear RIGHT ON THE RAIL (القلم والفرشة · النص · القصاصات والزينة) */
          <div className="flex-1 flex flex-col pt-12">
            <span className={`w-full h-px shrink-0 ${dividerClass}`} />
            {/* Top Rectangle Switch */}
            <button
              ref={railButtonRef}
              type="button"
              onClick={() => {
                onSetOpenSection('base');
                setPanelOpen(false);
              }}
              title="التبديل إلى البيز الأساس (الأوراق والملفات والدفاتر)"
              aria-label="الأوراق والملفات والدفاتر"
              className={`h-14 w-full flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                deskBookDragActive && deskDragOverReturnZone ? activeBtn : railIdleBtn
              }`}
            >
              <PaperRectangleGlyph className="w-[20px] h-[20px]" />
            </button>

            <span className={`w-full h-px shrink-0 ${dividerClass}`} />

            <div className="flex-1 flex flex-col items-center justify-between py-2 px-1.5 gap-1">
              {/* Click Pen Header again to return to 50/50 split */}
              <button
                type="button"
                onClick={() => {
                  setPanelOpen(false);
                  onSetOpenSection(null);
                }}
                title="العودة للشريط الرئيسي"
                aria-label="العودة للشريط الرئيسي"
                className={`w-10 h-8 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                  isNoir
                    ? 'bg-[#1A1614] border-[#E56320]/45 text-[#E56320]'
                    : 'bg-[#28211A] border-[#C9A356]/45 text-[#D9B468]'
                }`}
              >
                <PenTool className="w-4 h-4" />
              </button>

              {/* THE 3 EDITING ICONS DIRECTLY ON THE RAIL */}
              <div className="flex-1 flex flex-col items-center justify-center gap-2.5 w-full">
                {EDIT_RAIL_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = panelOpen && editTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (panelOpen && editTab === item.id) {
                          setPanelOpen(false);
                        } else {
                          setEditTab(item.id);
                          setPanelOpen(true);
                        }
                      }}
                      title={item.fullTitle}
                      aria-label={item.label}
                      className={`w-10 h-12 border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${btnRadius} ${
                        isActive ? activeBtn : railIdleBtn
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span className="text-[8.5px] font-display leading-none truncate max-w-[38px]">
                        {item.id === 'brush' ? 'فرشة' : item.id === 'text' ? 'نص' : 'زينة'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* EXPANDABLE TOOL PANEL (opens smoothly right beside the rail when an icon on the rail is clicked) */}
      <AnimatePresence mode="wait">
        {openSection && panelOpen && (
          <motion.div
            key={`${openSection}-${openSection === 'base' ? baseTab : editTab}`}
            ref={panelDropRef}
            dir="rtl"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className={`pointer-events-auto self-start w-[min(274px,calc(100vw-5.6rem))] max-h-full border shadow-[0_22px_52px_-14px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden ${panelShell} ${
              deskBookDragActive && deskDragOverReturnZone
                ? isNoir
                  ? 'ring-1 ring-[#E56320] border-[#E56320]'
                  : 'ring-2 ring-[#C9A356] border-[#C9A356]'
                : ''
            }`}
          >
            {/* Panel Header reflecting the active rail icon */}
            <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {openSection === 'base' ? (
                  <activeBaseMeta.icon className={`w-4 h-4 shrink-0 ${accentText}`} />
                ) : (
                  <activeEditMeta.icon className={`w-4 h-4 shrink-0 ${accentText}`} />
                )}
                <span className="text-xs font-display font-bold truncate">
                  {openSection === 'base' ? activeBaseMeta.label : activeEditMeta.label}
                </span>
                {isBoardFrontEdit && (
                  <span className={`text-[10px] font-mono ${mutedText}`}>9:6</span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {isBoardFrontEdit && (
                  <button
                    type="button"
                    onClick={onExitBoard2D}
                    title="العودة للمشهد ثلاثي الأبعاد"
                    className={`h-6 px-2 border text-[10px] font-display font-semibold flex items-center gap-1 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                  >
                    <span>3D</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  title="إغلاق اللوحة مع إبقاء الأيقونات على الشريط"
                  className={`w-6 h-6 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Active 3D Desk Book Return Drop Banner */}
            {deskBookDragActive && (
              <div
                className={`px-3 py-2 text-[11px] font-display font-bold flex items-center justify-center gap-1.5 shrink-0 ${
                  deskDragOverReturnZone ? activeBtn : 'bg-[#C9A356]/20 text-[#F5E6CE]'
                }`}
              >
                <CornerUpLeft className="w-3.5 h-3.5" />
                <span>أفلت الكتاب هنا لإرجاعه من الطاولة</span>
              </div>
            )}

            {/* =================================================================
                SECTION 1: BASE («البيز الأساس: إضافة وتنسيق»)
                ورقة · ملف أوراق (حاوية أوراق) · مجلد ملفات (حاوية ملفات) · دفتر · ملاحظة
            ================================================================= */}
            {openSection === 'base' ? (
              <>
                {/* Format & Placement Quick Strip («تنسيق وموضع الإضافة») */}
                <div className="px-2.5 py-2 border-b border-white/10 flex flex-col gap-1.5 shrink-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`text-[10px] font-display font-semibold ${mutedText}`}>
                      تنسيق وموضع الإضافة
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={onToggleMagneticSnap}
                        title="المحاذاة المغناطيسية"
                        className={`h-5 px-1.5 border text-[9.5px] font-display flex items-center gap-1 cursor-pointer transition-colors ${segRadius} ${
                          magneticSnapEnabled ? activeBtn : idleBtn
                        }`}
                      >
                        <Magnet className="w-2.5 h-2.5" />
                        <span>مغناطيسي</span>
                      </button>
                      {renderQuality !== 'edit' && (
                        <button
                          type="button"
                          onClick={() => onSelectRenderQuality('edit')}
                          title="تفعيل دقة التعديل للسحب والترتيب السريع"
                          className={`h-5 px-1.5 border text-[9.5px] font-display cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                        >
                          ترتيب
                        </button>
                      )}
                    </div>
                  </div>
                  <div className={`grid grid-cols-4 gap-0.5 p-0.5 border ${segRadius} ${segmentTrack}`}>
                    {PLACEMENT_TARGETS.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => onSelectEphemeraTargetHost(pt.id)}
                        className={`h-6 text-[10px] font-display cursor-pointer transition-colors truncate ${segRadius} ${
                          ephemeraTargetHost === pt.id ? activeBtn : railIdleBtn
                        }`}
                      >
                        {pt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Base Tab Body */}
                <div
                  className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2.5"
                  style={{ scrollbarWidth: 'thin' }}
                >
                  {/* 1) ورقة */}
                  {baseTab === 'paper' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAddBoardCard('paper')}
                        className={`h-9 px-3 border text-xs font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${activeBtn}`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>إضافة ورقة مسطرة على اللوح</span>
                      </button>
                      <div className="flex items-center justify-between pt-0.5">
                        <span className={`text-[10.5px] font-display font-semibold ${accentText}`}>
                          أوراق ثلاثية الأبعاد (اسحب لأي سطح)
                        </span>
                      </div>
                      {renderEphemeraGrid('paper')}
                    </>
                  )}

                  {/* 2) ملف أوراق (حاوية أوراق) */}
                  {baseTab === 'folder' && (
                    <>
                      <div className={`p-2.5 border flex flex-col gap-1.5 ${btnRadius} ${segmentTrack}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-[11px] font-display font-bold ${accentText}`}>
                            ملف الأوراق (حاوية أوراق)
                          </span>
                          <span className={`text-[10px] ${mutedText}`}>
                            {folioOpen ? 'مفتوح' : 'مغلق'}
                          </span>
                        </div>
                        <p className={`text-[10px] leading-relaxed ${mutedText}`}>
                          حاوية أوراق مقسمة لأقسام وأوراق مسطّرة قابلة للتحرير والترتيب.
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={onOpenFolio2D}
                            className={`h-8 px-2 border text-[11px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${activeBtn}`}
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>فتح أمامي 2D</span>
                          </button>
                          <button
                            type="button"
                            onClick={onToggleFolioOpen}
                            className={`h-8 px-2 border text-[11px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{folioOpen ? 'إغلاق 3D' : 'فتح 3D'}</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAddBoardCard('folder')}
                        className={`h-9 px-3 border text-xs font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${idleBtn}`}
                      >
                        <FolderOpen className={`w-3.5 h-3.5 ${accentText}`} />
                        <span>إضافة ملف أوراق على اللوح</span>
                      </button>

                      <button
                        type="button"
                        onClick={onOpenWaraqFlow}
                        className={`h-9 px-3 border text-xs font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${idleBtn}`}
                      >
                        <Workflow className={`w-3.5 h-3.5 ${accentText}`} />
                        <span>ربط أقسام الملف في «ورق فلو»</span>
                      </button>
                    </>
                  )}

                  {/* 3) مجلد ملفات (حاوية ملفات) */}
                  {baseTab === 'binder' && (
                    <>
                      <div className={`p-2.5 border flex flex-col gap-2 ${btnRadius} ${segmentTrack}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-[11px] font-display font-bold ${accentText}`}>
                            مجلد الملفات (حاوية ملفات)
                          </span>
                          <span className={`text-[10px] font-mono tabular-nums ${mutedText}`}>
                            {sheetStatus.sheet}/{sheetStatus.total}
                          </span>
                        </div>
                        <p className={`text-[10px] leading-relaxed ${mutedText}`}>
                          حاوية المشاريع الكبرى التي تجمع الملفات والدفاتر وتربطها بالمهام والأحداث.
                        </p>

                        {/* Page flip quick strip */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onFlipPage(1)}
                            className={`h-7 border text-[11px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                          >
                            <ChevronRight className={`w-3.5 h-3.5 ${accentText}`} />
                            <span>الورقة التالية</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onFlipPage(-1)}
                            className={`h-7 border text-[11px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                          >
                            <span>السابقة</span>
                            <ChevronLeft className={`w-3.5 h-3.5 ${accentText}`} />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={onToggleBinderFold}
                            className={`h-8 px-2 border text-[11px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                          >
                            <FoldHorizontal className={`w-3.5 h-3.5 ${accentText}`} />
                            <span>{binderFolded ? 'فتح المجلد' : 'طي المجلد'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={onExportBinder}
                            disabled={exportingId === 'binder'}
                            className={`h-8 px-2 border text-[11px] font-display flex items-center justify-center gap-1 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                          >
                            {exportingId === 'binder' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ArrowDownToLine className={`w-3.5 h-3.5 ${accentText}`} />
                            )}
                            <span>تصدير</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={onOpenWaraqFlow}
                        className={`h-9 px-3 border text-xs font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${activeBtn}`}
                      >
                        <Workflow className="w-3.5 h-3.5" />
                        <span>فتح مجلد المشاريع «ورق فلو»</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddBoardCard('leather')}
                        className={`h-9 px-3 border text-xs font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${idleBtn}`}
                      >
                        <Shield className={`w-3.5 h-3.5 ${accentText}`} />
                        <span>إضافة غلاف مجلد جلد على اللوح</span>
                      </button>
                    </>
                  )}

                  {/* 4) دفتر */}
                  {baseTab === 'notebook' && (
                    <>
                      <div className={`grid grid-cols-2 gap-1 p-0.5 border ${segRadius} ${segmentTrack}`}>
                        <button
                          type="button"
                          onClick={() => setBookSubMode('shelf')}
                          className={`h-7 text-[11px] font-display cursor-pointer transition-colors ${segRadius} ${
                            bookSubMode === 'shelf' ? activeBtn : railIdleBtn
                          }`}
                        >
                          الدفاتر ({deskBooks.length}/{MAX_DESK_BOOKS})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBookSubMode('craft')}
                          className={`h-7 text-[11px] font-display cursor-pointer transition-colors ${segRadius} ${
                            bookSubMode === 'craft' ? activeBtn : railIdleBtn
                          }`}
                        >
                          + صناعة دفتر
                        </button>
                      </div>

                      {bookSubMode === 'shelf' ? (
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => onAddBoardCard('notebook')}
                            className={`h-8 px-2.5 border text-[11px] font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${segRadius} ${idleBtn}`}
                          >
                            <BookOpen className={`w-3.5 h-3.5 ${accentText}`} />
                            <span>إضافة بطاقة دفتر على اللوح</span>
                          </button>

                          {/* Active Desk Books */}
                          <div className="flex flex-col gap-1">
                            <span className={`text-[10px] font-display font-semibold ${accentText}`}>
                              على الطاولة ({deskBooks.length}/{MAX_DESK_BOOKS})
                            </span>
                            {deskBooks.map((book) => (
                              <div
                                key={book.id}
                                className={`p-1.5 border flex items-center justify-between gap-1.5 ${segRadius} ${
                                  book.id === activeBookId
                                    ? isNoir
                                      ? 'border-[#E56320]/70 bg-[#1B1512]'
                                      : 'border-[#C9A356]/70 bg-[#2B231A]'
                                    : idleBtn
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-3 h-5 rounded-[2px] border border-white/25 shrink-0"
                                    style={{ backgroundColor: getBookSwatch(book) }}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-display font-bold truncate">
                                      {book.name}
                                    </div>
                                    <div className={`text-[9px] truncate ${mutedText}`}>
                                      {book.journalSize || 'A6'}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onExportBook(book)}
                                    disabled={exportingId === book.id}
                                    title="تصدير ZIP"
                                    className={`w-6 h-6 border flex items-center justify-center cursor-pointer ${segRadius} ${idleBtn}`}
                                  >
                                    {exportingId === book.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <ArrowDownToLine className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onReturnBookToLibrary(book.id)}
                                    title="إرجاع للرف"
                                    className={`h-6 px-1.5 border text-[9.5px] font-display cursor-pointer ${segRadius} ${idleBtn}`}
                                  >
                                    إرجاع
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Library Books (Draggable onto desk!) */}
                          <div className="flex flex-col gap-1">
                            <span className={`text-[10px] font-display font-semibold ${mutedText}`}>
                              المكتبة (اسحب للطاولة أو اضغط وضع)
                            </span>
                            {libraryBooks.map((book) => (
                              <div
                                key={book.id}
                                onPointerDown={(e) => {
                                  if ((e.target as HTMLElement).closest('button')) return;
                                  onStartLibraryBookDrag(book, e);
                                }}
                                className={`p-1.5 border flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing ${segRadius} ${idleBtn}`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <GripVertical className="w-3 h-3 opacity-50 shrink-0" />
                                  <span
                                    className="w-3 h-5 rounded-[2px] border border-white/25 shrink-0"
                                    style={{ backgroundColor: getBookSwatch(book) }}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-display font-semibold truncate">
                                      {book.name}
                                    </div>
                                    <div className={`text-[9px] truncate ${mutedText}`}>
                                      {book.journalSize || 'A6'}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={deskIsFull}
                                  onClick={() => onPlaceBookOnDesk(book.id)}
                                  className={`h-6 px-2 text-[9.5px] font-display shrink-0 ${segRadius} ${
                                    deskIsFull
                                      ? 'opacity-40 cursor-not-allowed border border-white/10'
                                      : `cursor-pointer ${activeBtn}`
                                  }`}
                                >
                                  وضع
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5">
                          {/* Ready-Made Templates Gallery (ALL crafted models saved as 1-click presets!) */}
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <span className={`text-[10.5px] font-display font-bold ${accentText}`}>
                                أنماط جاهزة ({BOOK_PRESET_TEMPLATES.length})
                              </span>
                              <span className={`text-[9.5px] ${mutedText}`}>اضغط للتخصيص أو إضافة فورية</span>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {BOOK_PRESET_TEMPLATES.map((tpl) => {
                                const isSelected = selectedTemplateId === tpl.id && newBookSkin === tpl.skin;
                                return (
                                  <div
                                    key={tpl.id}
                                    onClick={() => handleSelectBookTemplate(tpl)}
                                    className={`p-1.5 border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${segRadius} ${
                                      isSelected
                                        ? isNoir
                                          ? 'border-[#E56320] bg-[#1E1612]'
                                          : 'border-[#C9A356] bg-[#2D241B]'
                                        : idleBtn
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      {/* Mini Tactile Leather Journal Swatch Preview */}
                                      <span
                                        className="relative w-6 h-8 rounded-[3px] border border-white/25 shrink-0 overflow-hidden shadow-inner"
                                        style={{ backgroundColor: tpl.swatch }}
                                      >
                                        <span
                                          className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px]"
                                          style={{ backgroundColor: tpl.trimSwatch }}
                                        />
                                        <span className="absolute inset-y-0 right-0 w-[3px] bg-black/28" />
                                      </span>
                                      <div className="min-w-0 flex flex-col gap-0.5">
                                        <div className="flex items-center gap-1 min-w-0">
                                          <span className="text-[10.5px] font-display font-bold truncate">
                                            {tpl.name}
                                          </span>
                                        </div>
                                        <div className={`text-[9px] leading-tight line-clamp-1 ${mutedText}`}>
                                          {tpl.tagline}
                                        </div>
                                        <div className="flex items-center gap-1">
                                          <span className={`text-[8.5px] font-mono opacity-80 ${mutedText}`}>
                                            {tpl.size}
                                          </span>
                                          <span className={`text-[8.5px] font-display ${accentText}`}>
                                            · {tpl.badge}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleQuickAddTemplate(tpl);
                                      }}
                                      title={`إضافة نمط ${tpl.name} مباشرة`}
                                      className={`h-6 px-2 text-[9.5px] font-display flex items-center gap-0.5 shrink-0 cursor-pointer ${segRadius} ${activeBtn}`}
                                    >
                                      <Plus className="w-2.5 h-2.5" />
                                      <span>إضافة</span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Optional Customizer synced with whichever Ready-Made Template is picked */}
                          <form
                            onSubmit={handleCraftBookSubmit}
                            className={`p-2 border flex flex-col gap-2 ${btnRadius} ${segmentTrack}`}
                          >
                            <span className={`text-[10px] font-display font-bold ${accentText}`}>
                              تخصيص النمط المحدد
                            </span>
                            <input
                              type="text"
                              value={newBookName}
                              onChange={(e) => setNewBookName(e.target.value)}
                              placeholder="اسم الدفتر الجديد..."
                              className={`h-8 px-2.5 border text-xs font-display bg-black/25 focus:outline-none ${segRadius} border-white/15`}
                            />
                            <div className="flex flex-col gap-1">
                              <span className={`text-[10px] ${mutedText}`}>التصميم</span>
                              {LAYOUT_OPTIONS.map((lay) => (
                                <button
                                  key={lay.id}
                                  type="button"
                                  onClick={() => setNewBookLayout(lay.id)}
                                  className={`h-7 px-2 border text-[10.5px] font-display text-right cursor-pointer ${segRadius} ${
                                    newBookLayout === lay.id ? activeBtn : idleBtn
                                  }`}
                                >
                                  {lay.label}
                                </button>
                              ))}
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className={`text-[10px] ${mutedText}`}>المقاس</span>
                              <div className="grid grid-cols-4 gap-1">
                                {SIZE_OPTIONS.map((sz) => (
                                  <button
                                    key={sz}
                                    type="button"
                                    onClick={() => setNewBookSize(sz)}
                                    className={`h-7 border text-[10.5px] font-mono font-bold cursor-pointer ${segRadius} ${
                                      newBookSize === sz ? activeBtn : idleBtn
                                    }`}
                                  >
                                    {sz}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className={`text-[10px] ${mutedText}`}>خامة الجلد / الفرو</span>
                              <div className="grid grid-cols-2 gap-1">
                                {SKIN_OPTIONS.map((sk) => (
                                  <button
                                    key={sk.id}
                                    type="button"
                                    onClick={() => setNewBookSkin(sk.id)}
                                    className={`h-7 px-1.5 border text-[10px] font-display flex items-center gap-1.5 cursor-pointer ${segRadius} ${
                                      newBookSkin === sk.id ? activeBtn : idleBtn
                                    }`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                                      style={{ backgroundColor: sk.swatch }}
                                    />
                                    <span className="truncate">{sk.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                            <button
                              type="submit"
                              className={`h-8 mt-1 border text-xs font-display cursor-pointer ${btnRadius} ${activeBtn}`}
                            >
                              {deskIsFull ? 'حفظ الدفتر بالمكتبة' : 'صناعة ووضع على الطاولة'}
                            </button>
                          </form>
                        </div>
                      )}
                    </>
                  )}

                  {/* 5) ملاحظة */}
                  {baseTab === 'note' && (
                    <>
                      <form
                        onSubmit={handleSubmitQuickNote}
                        className={`p-2 border flex flex-col gap-1.5 ${btnRadius} ${segmentTrack}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[10.5px] font-display font-bold ${accentText}`}>
                            ملاحظة سريعة للوح
                          </span>
                          <div className="flex items-center gap-1">
                            {CARD_COLORS.map((colKey) => {
                              const sw = WALL_CARD_PALETTE[colKey];
                              return (
                                <button
                                  key={colKey}
                                  type="button"
                                  onClick={() => setNoteColor(colKey)}
                                  title={sw.label}
                                  className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                                    noteColor === colKey ? 'scale-120 border-white ring-1 ring-white/60' : 'border-black/30'
                                  }`}
                                  style={{ backgroundColor: sw.bg }}
                                />
                              );
                            })}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          placeholder="عنوان الملاحظة..."
                          className={`h-7 px-2 border text-[11px] font-display bg-black/25 focus:outline-none ${segRadius} border-white/15`}
                        />
                        <textarea
                          rows={2}
                          value={noteBody}
                          onChange={(e) => setNoteBody(e.target.value)}
                          placeholder="اكتب ملاحظتك هنا..."
                          className={`p-2 border text-[11px] font-display bg-black/25 resize-none focus:outline-none ${segRadius} border-white/15`}
                        />
                        <button
                          type="submit"
                          className={`h-7 border text-[11px] font-display cursor-pointer ${segRadius} ${activeBtn}`}
                        >
                          تثبيت الملاحظة على اللوح
                        </button>
                      </form>

                      <span className={`text-[10.5px] font-display font-semibold ${accentText}`}>
                        ملاحظات لاصقة ثلاثية الأبعاد
                      </span>
                      {renderEphemeraGrid('notes')}
                    </>
                  )}
                </div>
              </>
            ) : (
              /* =================================================================
                 SECTION 2: EDITING TOOLS («أدوات التحرير»)
                 1) القلم والفرشة وأنواعهم وإعدادات تحريرهم
                 2) النص
                 3) القصاصات والزينة
              ================================================================= */
              <>
                <div
                  className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2.5"
                  style={{ scrollbarWidth: 'thin' }}
                >
                  {/* 1) القلم والفرشة وأنواعهم وإعدادات تحريرهم */}
                  {editTab === 'brush' && (
                    <>
                      {!isBoardFrontEdit && (
                        <button
                          type="button"
                          onClick={onEnterBoard2D}
                          className={`h-8 px-2.5 border text-[11px] font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${segRadius} ${activeBtn}`}
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>فتح المنظور الأمامي للوح للرسم</span>
                        </button>
                      )}

                      {/* Quick Mode Strip */}
                      <div className="grid grid-cols-4 gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateBoardEditor({ tool: 'select' })}
                          title="تحديد وتحريك العناصر"
                          className={`h-8 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                            boardEditor.tool === 'select' ? activeBtn : idleBtn
                          }`}
                        >
                          <MousePointer2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBoardEditor({
                              tool: boardEditor.tool === 'connect' ? 'select' : 'connect',
                            })
                          }
                          title="ربط عنصرين بخيط"
                          className={`h-8 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                            boardEditor.tool === 'connect' ? activeBtn : idleBtn
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateBoardEditor({ tool: 'eraser' })}
                          title="ممحاة الحبر"
                          className={`h-8 border flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                            boardEditor.tool === 'eraser' ? activeBtn : idleBtn
                          }`}
                        >
                          <Eraser className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={pageStrokesCount === 0}
                          onClick={onClearBoardStrokes}
                          title={`مسح حبر لوحة ${activeBoardPage}`}
                          className={`h-8 border flex items-center justify-center transition-colors ${segRadius} ${
                            pageStrokesCount === 0 ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                          } ${idleBtn}`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* 6 Pen & Brush Types */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className={`text-[10.5px] font-display font-bold ${accentText}`}>
                            أنواع القلم والفرشة
                          </span>
                          <span className={`text-[10px] ${mutedText}`}>
                            {BOARD_PEN_BRUSHES.find((b) => b.id === boardEditor.brush)?.label}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {BOARD_PEN_BRUSHES.map((b) => {
                            const active = boardEditor.tool === 'draw' && boardEditor.brush === b.id;
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() =>
                                  onUpdateBoardEditor({
                                    tool: 'draw',
                                    brush: b.id,
                                    strokeWidth: b.defaultWidth,
                                    strokeOpacity: b.defaultOpacity,
                                  })
                                }
                                className={`px-2 py-1.5 border flex flex-col items-start gap-1 cursor-pointer transition-colors ${segRadius} ${
                                  active ? activeBtn : idleBtn
                                }`}
                              >
                                <BrushStrokeGlyph brush={b.id} active={active} />
                                <span className="text-[11px] font-display leading-none whitespace-nowrap">
                                  {b.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Brush Editing Settings: Thickness + Opacity + Color */}
                      <div className={`p-2 border flex flex-col gap-2 ${btnRadius} ${segmentTrack}`}>
                        <span className={`text-[10.5px] font-display font-bold ${accentText}`}>
                          إعدادات تحرير الفرشة
                        </span>

                        {/* Thickness Slider */}
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className={mutedText}>سُمك الخط</span>
                            <span className="font-mono tabular-nums">
                              {boardEditor.strokeWidth.toFixed(1)}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1.2}
                            max={14}
                            step={0.4}
                            value={boardEditor.strokeWidth}
                            onChange={(e) =>
                              onUpdateBoardEditor({
                                tool: 'draw',
                                strokeWidth: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[#C9A356] cursor-pointer"
                          />
                        </div>

                        {/* Opacity Slider */}
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className={mutedText}>الشفافية</span>
                            <span className="font-mono tabular-nums">
                              {Math.round(boardEditor.strokeOpacity * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.15}
                            max={1}
                            step={0.05}
                            value={boardEditor.strokeOpacity}
                            onChange={(e) =>
                              onUpdateBoardEditor({
                                tool: 'draw',
                                strokeOpacity: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[#C9A356] cursor-pointer"
                          />
                        </div>

                        {/* Ink Color Swatches + Custom Picker */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {BOARD_INK_SWATCHES.map((sw) => {
                            const selected = boardEditor.inkColor.toLowerCase() === sw.hex.toLowerCase();
                            return (
                              <button
                                key={sw.hex}
                                type="button"
                                title={sw.label}
                                onClick={() =>
                                  onUpdateBoardEditor({ tool: 'draw', inkColor: sw.hex })
                                }
                                className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                                  selected
                                    ? 'scale-115 ring-2 ring-[#E56320] border-white'
                                    : 'border-white/25 hover:scale-105'
                                }`}
                                style={{ backgroundColor: sw.hex }}
                              />
                            );
                          })}
                          <label
                            title="لون مخصص"
                            className="w-5 h-5 rounded-full border border-dashed border-white/50 flex items-center justify-center text-[10px] cursor-pointer overflow-hidden"
                          >
                            <input
                              type="color"
                              value={boardEditor.inkColor}
                              onChange={(e) =>
                                onUpdateBoardEditor({ tool: 'draw', inkColor: e.target.value })
                              }
                              className="w-8 h-8 cursor-pointer opacity-0 absolute"
                            />
                            <span>+</span>
                          </label>
                        </div>
                      </div>

                      {/* Opt-in Horizontal Scroll Setting for Board Front View */}
                      {isBoardFrontEdit && (
                        <button
                          type="button"
                          aria-pressed={boardEditor.horizontalScrollEnabled}
                          onClick={() =>
                            onUpdateBoardEditor({
                              horizontalScrollEnabled: !boardEditor.horizontalScrollEnabled,
                            })
                          }
                          className={`h-8 px-2.5 border text-[11px] font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${segRadius} ${
                            boardEditor.horizontalScrollEnabled ? activeBtn : idleBtn
                          }`}
                        >
                          <MoveHorizontal className="w-3.5 h-3.5" />
                          <span>التمرير الجانبي للوح</span>
                        </button>
                      )}
                    </>
                  )}

                  {/* 2) النص */}
                  {editTab === 'text' && (
                    <>
                      <form
                        onSubmit={handleSubmitTextCard}
                        className={`p-2.5 border flex flex-col gap-2 ${btnRadius} ${segmentTrack}`}
                      >
                        <span className={`text-[10.5px] font-display font-bold ${accentText}`}>
                          إضافة وتنسيق نص
                        </span>

                        <input
                          type="text"
                          value={textHeading}
                          onChange={(e) => setTextHeading(e.target.value)}
                          placeholder="العنوان أو النص الرئيسي..."
                          className={`h-8 px-2.5 border text-xs font-display bg-black/25 focus:outline-none ${segRadius} border-white/15`}
                        />

                        <textarea
                          rows={2}
                          value={textContent}
                          onChange={(e) => setTextContent(e.target.value)}
                          placeholder="تفاصيل إضافية (اختياري)..."
                          className={`p-2 border text-[11px] font-display bg-black/25 resize-none focus:outline-none ${segRadius} border-white/15`}
                        />

                        {/* Text Style */}
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'display', label: 'واضح' },
                              { id: 'editorial', label: 'نسخ أدبي' },
                              { id: 'bold', label: 'عنوان بارز' },
                            ] as const
                          ).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setTextStyle(st.id)}
                              className={`h-7 border text-[10px] font-display cursor-pointer ${segRadius} ${
                                textStyle === st.id ? activeBtn : idleBtn
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>

                        {/* Font Size + Alignment */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="grid grid-cols-3 gap-1 flex-1">
                            {(
                              [
                                { id: 'sm', label: 'ص' },
                                { id: 'md', label: 'م' },
                                { id: 'lg', label: 'ك' },
                              ] as const
                            ).map((sz) => (
                              <button
                                key={sz.id}
                                type="button"
                                onClick={() => setTextSize(sz.id)}
                                className={`h-7 border text-[10.5px] font-display font-bold cursor-pointer ${segRadius} ${
                                  textSize === sz.id ? activeBtn : idleBtn
                                }`}
                              >
                                {sz.label}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-1 flex-1">
                            {(
                              [
                                { id: 'right', icon: AlignRight },
                                { id: 'center', icon: AlignCenter },
                                { id: 'left', icon: AlignLeft },
                              ] as const
                            ).map((al) => {
                              const Icon = al.icon;
                              return (
                                <button
                                  key={al.id}
                                  type="button"
                                  onClick={() => setTextAlign(al.id)}
                                  className={`h-7 border flex items-center justify-center cursor-pointer ${segRadius} ${
                                    textAlign === al.id ? activeBtn : idleBtn
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Card Palette */}
                        <div className="flex items-center justify-between pt-0.5">
                          <span className={`text-[10px] ${mutedText}`}>لون البطاقة</span>
                          <div className="flex items-center gap-1.5">
                            {CARD_COLORS.map((colKey) => {
                              const sw = WALL_CARD_PALETTE[colKey];
                              return (
                                <button
                                  key={colKey}
                                  type="button"
                                  onClick={() => setTextCardColor(colKey)}
                                  title={sw.label}
                                  className={`w-4 h-4 rounded-full border cursor-pointer ${
                                    textCardColor === colKey
                                      ? 'scale-115 border-white ring-1 ring-white/60'
                                      : 'border-black/30'
                                  }`}
                                  style={{ backgroundColor: sw.bg }}
                                />
                              );
                            })}
                          </div>
                        </div>

                        <button
                          type="submit"
                          className={`h-8 border text-xs font-display cursor-pointer ${btnRadius} ${activeBtn}`}
                        >
                          إضافة النص إلى اللوح
                        </button>
                      </form>

                      {/* Live Formatting for Selected Board Card */}
                      {selectedBoardCard && (
                        <div className={`p-2.5 border flex flex-col gap-2 ${btnRadius} ${segmentTrack}`}>
                          <div className="flex items-center justify-between">
                            <span className={`text-[10.5px] font-display font-bold ${accentText}`}>
                              تعديل العنصر المحدد
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteBoardCard(selectedBoardCard.id)}
                              className="text-red-400 hover:text-red-300 flex items-center gap-1 text-[10px] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>حذف</span>
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { id: 'sm', label: 'صغير' },
                                { id: 'md', label: 'متوسط' },
                                { id: 'lg', label: 'كبير' },
                              ] as const
                            ).map((sz) => (
                              <button
                                key={sz.id}
                                type="button"
                                onClick={() =>
                                  onUpdateBoardCard(selectedBoardCard.id, { textSize: sz.id })
                                }
                                className={`h-7 border text-[10px] font-display cursor-pointer ${segRadius} ${
                                  (selectedBoardCard.textSize || 'md') === sz.id ? activeBtn : idleBtn
                                }`}
                              >
                                {sz.label}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { id: 'right', icon: AlignRight },
                                { id: 'center', icon: AlignCenter },
                                { id: 'left', icon: AlignLeft },
                              ] as const
                            ).map((al) => {
                              const Icon = al.icon;
                              return (
                                <button
                                  key={al.id}
                                  type="button"
                                  onClick={() =>
                                    onUpdateBoardCard(selectedBoardCard.id, { textAlign: al.id })
                                  }
                                  className={`h-7 border flex items-center justify-center cursor-pointer ${segRadius} ${
                                    (selectedBoardCard.textAlign || 'right') === al.id
                                      ? activeBtn
                                      : idleBtn
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* 3) القصاصات والزينة */}
                  {editTab === 'clippings' && (
                    <>
                      {/* Upload Real Photo to Board */}
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className={`h-8 px-3 border text-xs font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${activeBtn}`}
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>إدراج صورة على اللوح</span>
                      </button>

                      {/* 8 Handcrafted Board Stickers */}
                      <div className={`p-2 border flex flex-col gap-1.5 ${btnRadius} ${segmentTrack}`}>
                        <span className={`text-[10.5px] font-display font-bold flex items-center gap-1 ${accentText}`}>
                          <Sparkles className="w-3 h-3" />
                          <span>ستكرات اللوح الجداري</span>
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {BOARD_STICKER_PRESETS.map((st) => (
                            <button
                              key={st.key}
                              type="button"
                              title={st.label}
                              onClick={() =>
                                onAddBoardCard('sticker', {
                                  stickerKey: st.key,
                                  title: st.label,
                                  body: '',
                                })
                              }
                              className={`p-1 border flex items-center justify-center cursor-pointer transition-transform hover:scale-105 ${segRadius} ${idleBtn}`}
                            >
                              <StickerThumb stickerKey={st.key} size={32} />
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 3D Clippings & Decorations Catalog */}
                      <div className={`grid grid-cols-3 gap-1 p-0.5 border ${segRadius} ${segmentTrack}`}>
                        {(
                          [
                            { id: 'stickers', label: 'ستكر 3D' },
                            { id: 'photos', label: 'إطارات صور' },
                            { id: 'paper', label: 'قصاصات' },
                          ] as const
                        ).map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setClippingsSub(sub.id)}
                            className={`h-6 text-[10px] font-display cursor-pointer ${segRadius} ${
                              clippingsSub === sub.id ? activeBtn : railIdleBtn
                            }`}
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>

                      {renderEphemeraGrid(clippingsSub)}
                    </>
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
};
