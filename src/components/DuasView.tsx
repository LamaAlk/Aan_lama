import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BookHeart, Headphones, BookOpen, BookOpenText, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, Copy, FolderClosed, FolderOpen, GitBranch, GitBranchPlus, Volume2, Heart, ImagePlus, Layers, LayoutGrid, Loader2, Maximize2, Minus, Network, Palette, Pause, Play, Plus, Repeat, RotateCcw, Search, Shield, ShieldCheck, Shuffle, Square, Trash2, Type, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  AppState,
  AyahFlowState,
  CustomDuaItem,
  DuaStylePreferences,
  SessionRecord,
} from '../types';
import {
  DEFAULT_DUA_PREFERENCES,
  DUA_BG_SWATCHES,
  DUA_FONT_COLOR_SWATCHES,
  DUA_FONT_OPTIONS,
  DUA_FRAME_BACKGROUNDS,
  getDuaInkColors,
  getEffectiveSelectedBackgrounds,
  hexLuminance,
} from '../utils/pdfDuas';
import {
  LIBRARY_DHIKR,
  LIBRARY_VERSES,
  LibraryDhikrItem,
  LibraryVerseItem,
} from '../data/libraryData';
import { TAHSIN_1_EXCERPTS, TAHSIN_1_PROJECT } from '../utils/fortificationData';
import { darkenHex } from '../utils/palette';
import {
  SURAHS_META,
  fetchVersePageNumber,
  getApproximateVersePage,
} from '../utils/quranData';
import { compressBackgroundImageFile } from '../utils/atelierTextures';
import { soundPlayer } from '../utils/storage';
import { FramedDuaCard } from './FramedDuaCard';
import { DeviceFontMenu } from './DeviceFontMenu';
import { AlphaOverlayControl, SeamlessAlphaPbrLayer } from './AlphaOverlayControl';
import { AyahFlowCanvas, AyahFlowCanvasHandle } from './AyahFlowCanvas';
import { VerseCardsPanel } from './VerseCardsPanel';
import type { DraggedVerse } from './AyahFlowCanvas';
import { fetchVerseRun } from '../utils/quranSearch';
import { createDefaultAyahFlowState } from '../data/reciterGroups';
import { ListeningPanel } from './ListeningPanel';
import { PageRail } from './PageRail';
import { LIBRARY_SECTION_EVENT, LibrarySectionRequest, takePendingLibrarySection } from '../utils/libraryRequest';

type VersePlayMode = 'play' | 'repeat' | 'shuffle_cards' | 'rotate_reciter';

const VERSE_RECITERS = [
  { id: 'Alafasy_128kbps', name: 'مشاري العفاسي' },
  { id: 'Abdul_Basit_Murattal_192kbps', name: 'عبدالباسط عبدالصمد' },
  { id: 'Minshawy_Murattal_128kbps', name: 'محمد صديق المنشاوي' },
  { id: 'Husary_128kbps', name: 'محمود خليل الحصري' },
  { id: 'MaherAlMuaiqly128kbps', name: 'ماهر المعيقلي' },
  { id: 'Hudhaify_128kbps', name: 'علي الحذيفي' },
  { id: 'Saood_ash-Shuraym_128kbps', name: 'سعود الشريم' },
] as const;

const AR_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArabicIndicDigits(val: number | string): string {
  return String(val).replace(/\d/g, (d) => AR_INDIC[Number(d)] ?? d);
}

function normalizeAsciiDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function resolveVerseMeta(verse: LibraryVerseItem): {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
} {
  if (verse.surahNumber && verse.ayahNumber) {
    const found = SURAHS_META.find((s) => s.number === verse.surahNumber);
    return {
      surahNumber: verse.surahNumber,
      ayahNumber: verse.ayahNumber,
      surahName: verse.surahName || found?.name || '',
    };
  }
  const cleanRef = normalizeAsciiDigits(verse.surahRef || '').trim();
  const numPair = cleanRef.match(/^(\d+)\s*[:\-]\s*(\d+)/);
  if (numPair) {
    const sNum = Math.max(1, Math.min(114, Number(numPair[1]) || 1));
    const aNum = Math.max(1, Number(numPair[2]) || 1);
    const found = SURAHS_META.find((s) => s.number === sNum);
    return {
      surahNumber: sNum,
      ayahNumber: aNum,
      surahName: verse.surahName || found?.name || '',
    };
  }
  const nameAndNum = cleanRef.replace(/^سورة\s+/, '').match(/^([^\d:]+?)[\s:]+(\d+)/);
  if (nameAndNum) {
    const nameCandidate = nameAndNum[1].trim();
    const aNum = Math.max(1, Number(nameAndNum[2]) || 1);
    const found = SURAHS_META.find(
      (s) => s.name === nameCandidate || nameCandidate.includes(s.name) || s.name.includes(nameCandidate)
    );
    if (found) {
      return {
        surahNumber: found.number,
        ayahNumber: aNum,
        surahName: found.name,
      };
    }
  }
  return {
    surahNumber: 93,
    ayahNumber: 5,
    surahName: verse.surahName || verse.surahRef || 'الضحى',
  };
}

function getEveryAyahAudioUrl(surahNumber: number, ayahNumber: number, reciterFolder: string): string {
  const s = String(surahNumber).padStart(3, '0');
  const a = String(ayahNumber).padStart(3, '0');
  return `https://everyayah.com/data/${reciterFolder}/${s}${a}.mp3`;
}

const BismillahCalligraphy: React.FC = () => (
  <div className="text-center pt-0.5 select-none" dir="rtl">
    <span className="inline-block font-quran text-[14px] sm:text-[16px] leading-[1.8] text-[#161513]/90 dark:text-[#F3EFE7]/90">
      بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ
    </span>
  </div>
);

const AyahBracketOrnament: React.FC<{ side: 'right' | 'left'; className?: string }> = ({
  side,
  className = 'w-6 h-11 sm:w-7 sm:h-12 shrink-0',
}) => (
  <svg
    viewBox="0 0 36 72"
    fill="none"
    className={className}
    style={side === 'left' ? { transform: 'scaleX(-1)' } : undefined}
    aria-hidden="true"
  >
    <path
      d="M11 8 C19 16, 23 24, 21 31 C28 33, 28 39, 21 41 C23 48, 19 56, 11 64 C16 55, 18 47, 17 40 C12 38, 12 34, 17 32 C18 25, 16 17, 11 8 Z"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinejoin="round"
    />
    <circle cx="23.5" cy="36" r="4.5" stroke="currentColor" strokeWidth="1.3" />
    <circle cx="23.5" cy="36" r="1.35" fill="currentColor" />
    <path
      d="M23.5 29.5 L25 32 M23.5 42.5 L25 40 M29.5 36 L27 36 M17.5 36 L20 36"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
  </svg>
);

const AyahNumberRosette: React.FC<{ number: number }> = ({ number }) => (
  <span className="relative inline-flex items-center justify-center w-6 h-6 shrink-0">
    <svg viewBox="0 0 32 32" fill="none" className="w-full h-full" aria-hidden="true">
      <path
        d="M16 2.2 L19.2 5.4 L23.8 4.4 L25 9 L29.2 11.4 L27.6 16 L29.2 20.6 L25 23 L23.8 27.6 L19.2 26.6 L16 29.8 L12.8 26.6 L8.2 27.6 L7 23 L2.8 20.6 L4.4 16 L2.8 11.4 L7 9 L8.2 4.4 L12.8 5.4 Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="7.5" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
    </svg>
    <span className="absolute inset-0 flex items-center justify-center text-[9.5px] font-quran font-bold leading-none pt-0.5">
      {toArabicIndicDigits(number)}
    </span>
  </span>
);

const ReciterSwapIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="7.5" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M4.2 18.2c0-1.9 1.5-3.2 3.3-3.2s3.3 1.3 3.3 3.2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <circle cx="16.5" cy="6.8" r="2.2" fill="currentColor" />
    <path
      d="M13.2 12.8c0-1.9 1.5-3.2 3.3-3.2s3.3 1.3 3.3 3.2"
      fill="currentColor"
    />
    <path
      d="M7.6 7.4C8.9 5.3 11.2 4.5 13 5.2M12.2 3.8l1.2 1.6-1.9.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16.4 15.8c-1.3 2.1-3.6 2.9-5.4 2.2M11.8 19.4l-1.2-1.6 1.9-.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const DuaHandsTabIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6.5 17.5v-5.8a1.4 1.4 0 0 1 2.8 0V14M9.3 12.2V8.8a1.4 1.4 0 0 1 2.7.2v6.6M17.5 17.5v-5.8a1.4 1.4 0 0 0-2.8 0V14M14.7 12.2V8.8a1.4 1.4 0 0 0-2.7.2v6.6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M5 17.8c2.2 1.8 4.4 2.4 7 2.4s4.8-.6 7-2.4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const AyahSectionTabIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Side circular arcs of the Ayah medallion */}
    <path
      d="M6.4 8.2C4.5 10.4 4.5 13.6 6.4 15.8M17.6 8.2C19.5 10.4 19.5 13.6 17.6 15.8"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
    />
    {/* Top ornate pointed crown */}
    <path
      d="M4.5 7.7C7 7 9.6 5.2 12 2.4C14.4 5.2 17 7 19.5 7.7C18 8.7 16.7 8.9 15.5 8.1C14.3 7.5 13 7.7 12 8.6C11 7.7 9.7 7.5 8.5 8.1C7.3 8.9 6 8.7 4.5 7.7Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="5.7" r="0.95" fill="currentColor" />
    <path
      d="M8.5 6.8C9.2 6.2 9.9 5.9 10.4 5.8M15.5 6.8C14.8 6.2 14.1 5.9 13.6 5.8"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeLinecap="round"
    />
    {/* Bottom symmetric pointed crown */}
    <path
      d="M4.5 16.3C7 17 9.6 18.8 12 21.6C14.4 18.8 17 17 19.5 16.3C18 15.3 16.7 15.1 15.5 15.9C14.3 16.5 13 16.3 12 15.4C11 16.3 9.7 16.5 8.5 15.9C7.3 15.1 6 15.3 4.5 16.3Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="18.3" r="0.95" fill="currentColor" />
    <path
      d="M8.5 17.2C9.2 17.8 9.9 18.1 10.4 18.2M15.5 17.2C14.8 17.8 14.1 18.1 13.6 18.2"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeLinecap="round"
    />
    {/* Calligraphic Arabic-Indic numeral ١ centered inside */}
    <path
      d="M11.35 9.6C12.35 10.55 12.75 12.2 12.45 14.55"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

const QuranBookTabIcon = AyahSectionTabIcon;

const PencilEditIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.1 4.5 17.4 3.2a1.5 1.5 0 0 1 2.1 0l1.3 1.3a1.5 1.5 0 0 1 0 2.1l-1.3 1.3-3.4-3.4ZM15.1 5.5 18.5 8.9 9.4 18H6v-3.4l9.1-9.1Z" />
  </svg>
);

const CardsStackIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="8.5" y="3" width="11.5" height="13.8" rx="2.4" />
    <path d="M7.1 6.8h-.7A2.4 2.4 0 0 0 4 9.2v9.4A2.4 2.4 0 0 0 6.4 21h7.4a2.4 2.4 0 0 0 2.4-2.4v-.4H9.5a2.4 2.4 0 0 1-2.4-2.4V6.8Z" />
  </svg>
);

const MisbahaTabIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="4.2" r="1.45" fill="currentColor" />
    <circle cx="15.8" cy="5.2" r="1.4" fill="currentColor" />
    <circle cx="18.2" cy="8.3" r="1.4" fill="currentColor" />
    <circle cx="18.2" cy="12.2" r="1.4" fill="currentColor" />
    <circle cx="15.8" cy="15.3" r="1.4" fill="currentColor" />
    <circle cx="8.2" cy="5.2" r="1.4" fill="currentColor" />
    <circle cx="5.8" cy="8.3" r="1.4" fill="currentColor" />
    <circle cx="5.8" cy="12.2" r="1.4" fill="currentColor" />
    <circle cx="8.2" cy="15.3" r="1.4" fill="currentColor" />
    <rect x="10.7" y="15.6" width="2.6" height="3.1" rx="1.1" fill="currentColor" />
    <path d="M12 18.8v3.2M10.8 19.1l-.9 2.6M13.2 19.1l.9 2.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

type LibrarySection = 'duas' | 'dhikr' | 'verses' | 'groups' | 'ayah_flow' | 'listen';

interface DuasViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onJumpToPage?: (pageNum: number, verseKey?: string) => void;
  onOpenDhikrInMisbaha?: (title: string, goal: number) => void;
}

export const DuasView: React.FC<DuasViewProps> = ({
  state,
  onUpdateState,
  onJumpToPage,
  onOpenDhikrInMisbaha,
}) => {
  const duas: CustomDuaItem[] = state.customDuas || [];
  const prefs: DuaStylePreferences = useMemo(
    () => ({
      backgroundMode: 'alternate',
      ...DEFAULT_DUA_PREFERENCES,
      ...(state.duaPreferences || {}),
    }),
    [state.duaPreferences]
  );

  // Audio playback state for Library Tab 3 (آيات)
  const [activeAudioVerseId, setActiveAudioVerseId] = useState<string | null>(null);
  const [openingQuranVerseId, setOpeningQuranVerseId] = useState<string | null>(null);
  const [versePlayMode, setVersePlayMode] = useState<VersePlayMode>('play');
  const [isVersePlaying, setIsVersePlaying] = useState(false);
  const [reciterIndex, setReciterIndex] = useState(0);
  const verseAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const audioPlayStateRef = React.useRef<{
    activeAudioVerseId: string | null;
    versePlayMode: VersePlayMode;
    reciterIndex: number;
    filteredVerses: LibraryVerseItem[];
  }>({
    activeAudioVerseId: null,
    versePlayMode: 'play',
    reciterIndex: 0,
    filteredVerses: [],
  });

  const [librarySection, setLibrarySection] = useState<LibrarySection>(() => takePendingLibrarySection() ?? 'duas');
  // The top bar asks for a section (آيه Flow / ذكر).
  React.useEffect(() => {
    const onReq = (e: Event) => {
      takePendingLibrarySection();
      setLibrarySection((e as CustomEvent<LibrarySectionRequest>).detail);
    };
    window.addEventListener(LIBRARY_SECTION_EVENT, onReq);
    return () => window.removeEventListener(LIBRARY_SECTION_EVENT, onReq);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'explore' | 'groups' | 'grid' | 'reader'>('explore');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openCollectionIds, setOpenCollectionIds] = useState<Record<string, boolean>>({
    col_tahsin: true,
  });
  const [selectedVerseGroup, setSelectedVerseGroup] = useState<number | 'all'>('all');
  const [showFlowReciterSettings, setShowFlowReciterSettings] = useState(false);
  const [flowIsPlaying, setFlowIsPlaying] = useState(false);
  const flowCanvasRef = React.useRef<AyahFlowCanvasHandle | null>(null);
  const ayahFlowState: AyahFlowState = useMemo(
    () => state.ayahFlow || createDefaultAyahFlowState(),
    [state.ayahFlow]
  );
  const handleUpdateAyahFlow = React.useCallback(
    (updater: (prev: AyahFlowState) => AyahFlowState) => {
      onUpdateState((prev) => ({
        ...prev,
        ayahFlow: updater(prev.ayahFlow || createDefaultAyahFlowState()),
      }));
    },
    [onUpdateState]
  );
  const [readerDuaId, setReaderDuaId] = useState<string | null>(null);
  const [spreadModalItem, setSpreadModalItem] = useState<{
    dua: CustomDuaItem;
    frameKey?: 'embroidery' | 'watercolor';
    bgToken?: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddDhikrModal, setShowAddDhikrModal] = useState(false);
  const [showAddVerseModal, setShowAddVerseModal] = useState(false);
  const [showStylePopup, setShowStylePopup] = useState(false);
  const [showSearchPopover, setShowSearchPopover] = useState(false);
  const [exploreSeed, setExploreSeed] = useState<number>(() => Math.floor(Math.random() * 10000) + 1);
  const [isExplorePaused, setIsExplorePaused] = useState(false);

  const activeBgTokens = useMemo(
    () => getEffectiveSelectedBackgrounds(prefs),
    [prefs.selectedBackgrounds, prefs.backgroundMode, prefs.backgroundColor]
  );
  const [multiBgMode, setMultiBgMode] = useState<boolean>(() => activeBgTokens.length > 1);
  const bgUploadRef = React.useRef<HTMLInputElement | null>(null);

  // Add dua form
  const [newDuaMode, setNewDuaMode] = useState<'text' | 'image'>('text');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('أدعية خاصة');
  const [newText, setNewText] = useState('');
  const [newDuaImage, setNewDuaImage] = useState('');

  // Add dhikr form
  const [newDhikrMode, setNewDhikrMode] = useState<'text' | 'image'>('text');
  const [newDhikrShort, setNewDhikrShort] = useState('');
  const [newDhikrText, setNewDhikrText] = useState('');
  const [newDhikrDetail, setNewDhikrDetail] = useState('');
  const [newDhikrImage, setNewDhikrImage] = useState('');
  const [newDhikrRepeat, setNewDhikrRepeat] = useState(100);

  // Add verse form
  const [newVerseMode, setNewVerseMode] = useState<'text' | 'image'>('text');
  const [newVerseGroup, setNewVerseGroup] = useState(1);
  const [newVerseSurahNum, setNewVerseSurahNum] = useState(1);
  const [newVerseAyahNum, setNewVerseAyahNum] = useState(1);
  const [newVerseText, setNewVerseText] = useState('');
  const [newVerseRef, setNewVerseRef] = useState('');
  const [newVerseImage, setNewVerseImage] = useState('');

  const [verseToast, setVerseToast] = useState<string | null>(null);
  const verseToastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const verseTripleClickRef = React.useRef<{
    id: string;
    count: number;
    timer: ReturnType<typeof setTimeout> | null;
  }>({ id: '', count: 0, timer: null });

  const isDark = state.theme === 'dark';
  const favoriteIdSet = useMemo(
    () => new Set(state.libraryFavoriteIds || []),
    [state.libraryFavoriteIds]
  );

  React.useEffect(() => {
    if (!showStylePopup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowStylePopup(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showStylePopup]);

  // Combined Library Lists
  const allDhikrItems: LibraryDhikrItem[] = useMemo(
    () => [...LIBRARY_DHIKR, ...(state.customLibraryDhikr || [])],
    [state.customLibraryDhikr]
  );

  const allVerseItems: LibraryVerseItem[] = useMemo(
    () => [...LIBRARY_VERSES, ...(state.customLibraryVerses || [])],
    [state.customLibraryVerses]
  );

  const dhikrTargets = state.libraryDhikrTargets || {};
  const todayStr = new Date().toISOString().split('T')[0];
  const dhikrCounts =
    state.libraryDhikrDate === todayStr && state.libraryDhikrCounts
      ? state.libraryDhikrCounts
      : {};

  // Filtered Lists
  const filteredDuas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return duas.filter((d) => {
      if (onlyFavorites && !d.isFavorite) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.text.toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q)
      );
    });
  }, [duas, onlyFavorites, searchQuery]);

  const filteredDhikr = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDhikrItems.filter((item) => {
      if (onlyFavorites && !favoriteIdSet.has(item.id)) return false;
      if (!q) return true;
      return (
        item.shortTitle.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q)
      );
    });
  }, [allDhikrItems, favoriteIdSet, onlyFavorites, searchQuery]);

  const filteredVerses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allVerseItems.filter((v) => {
      if (selectedVerseGroup !== 'all' && v.groupNumber !== selectedVerseGroup) return false;
      if (onlyFavorites && !favoriteIdSet.has(v.id)) return false;
      if (!q) return true;
      return (
        v.text.toLowerCase().includes(q) ||
        v.surahRef.toLowerCase().includes(q) ||
        v.groupLabel.toLowerCase().includes(q)
      );
    });
  }, [allVerseItems, favoriteIdSet, onlyFavorites, searchQuery, selectedVerseGroup]);

  const verseGroupNumbers = useMemo(() => {
    const nums = Array.from(new Set(allVerseItems.map((v) => v.groupNumber))).sort((a, b) => a - b);
    return nums;
  }, [allVerseItems]);

  React.useEffect(() => {
    audioPlayStateRef.current = {
      activeAudioVerseId,
      versePlayMode,
      reciterIndex,
      filteredVerses,
    };
  }, [activeAudioVerseId, versePlayMode, reciterIndex, filteredVerses]);

  const stopVerseAudio = React.useCallback(() => {
    if (verseAudioRef.current) {
      verseAudioRef.current.pause();
      verseAudioRef.current.currentTime = 0;
    }
    setIsVersePlaying(false);
  }, []);

  const playVerseSource = React.useCallback((verse: LibraryVerseItem, rIdx: number, mode: VersePlayMode) => {
    const meta = resolveVerseMeta(verse);
    const reciter = VERSE_RECITERS[rIdx % VERSE_RECITERS.length];
    const url = getEveryAyahAudioUrl(meta.surahNumber, meta.ayahNumber, reciter.id);
    if (!verseAudioRef.current) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.onended = () => {
        const snap = audioPlayStateRef.current;
        const currentVerse = snap.filteredVerses.find((v) => v.id === snap.activeAudioVerseId);
        if (!currentVerse) {
          setIsVersePlaying(false);
          return;
        }
        if (snap.versePlayMode === 'repeat') {
          audio.currentTime = 0;
          audio.play().catch(() => setIsVersePlaying(false));
        } else if (snap.versePlayMode === 'rotate_reciter') {
          const nextReciter = (snap.reciterIndex + 1) % VERSE_RECITERS.length;
          setReciterIndex(nextReciter);
          const nextUrl = getEveryAyahAudioUrl(
            resolveVerseMeta(currentVerse).surahNumber,
            resolveVerseMeta(currentVerse).ayahNumber,
            VERSE_RECITERS[nextReciter].id
          );
          audio.src = nextUrl;
          audio.play().catch(() => setIsVersePlaying(false));
        } else if (snap.versePlayMode === 'shuffle_cards') {
          const pool = snap.filteredVerses;
          if (pool.length <= 1) {
            audio.currentTime = 0;
            audio.play().catch(() => setIsVersePlaying(false));
            return;
          }
          const others = pool.filter((v) => v.id !== currentVerse.id);
          const nextVerse = others[Math.floor(Math.random() * others.length)] || pool[0];
          setActiveAudioVerseId(nextVerse.id);
          const nextMeta = resolveVerseMeta(nextVerse);
          const r = VERSE_RECITERS[snap.reciterIndex % VERSE_RECITERS.length];
          audio.src = getEveryAyahAudioUrl(nextMeta.surahNumber, nextMeta.ayahNumber, r.id);
          audio.play().catch(() => setIsVersePlaying(false));
        } else {
          setIsVersePlaying(false);
        }
      };
      audio.onerror = () => {
        setIsVersePlaying(false);
      };
      verseAudioRef.current = audio;
    }

    const audio = verseAudioRef.current;
    setActiveAudioVerseId(verse.id);
    setVersePlayMode(mode);
    setReciterIndex(rIdx % VERSE_RECITERS.length);
    if (audio.src !== url) {
      audio.src = url;
    } else {
      audio.currentTime = 0;
    }
    setIsVersePlaying(true);
    audio.play().catch(() => {
      setIsVersePlaying(false);
    });
  }, []);

  const showVerseNotice = React.useCallback((msg: string) => {
    setVerseToast(msg);
    if (verseToastTimerRef.current) clearTimeout(verseToastTimerRef.current);
    verseToastTimerRef.current = setTimeout(() => setVerseToast(null), 1900);
  }, []);

  const logVerseOnceToday = React.useCallback(
    (verse: LibraryVerseItem) => {
      const todayIso = new Date().toISOString().split('T')[0];
      const alreadyLogged =
        state.dailyLoggedVersesDate === todayIso &&
        (state.dailyLoggedVerseIds || []).includes(verse.id);
      if (alreadyLogged) {
        return false;
      }

      if (state.soundEnabled !== false) {
        soundPlayer.playBeadClick();
      }
      const now = Date.now();
      const meta = resolveVerseMeta(verse);
      const newSession: SessionRecord = {
        id: `verse_lib_${now}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'wird',
        title: verse.surahRef || `${meta.surahName}: ${meta.ayahNumber}`,
        details: verse.text || verse.surahRef || 'آية قرآنية',
        count: 1,
        startTime: now,
        endTime: now + 30000,
        durationSeconds: 30,
        date: todayIso,
        entrySource: 'manual',
      };

      onUpdateState((prev) => {
        const prevLogged =
          prev.dailyLoggedVersesDate === todayIso ? prev.dailyLoggedVerseIds || [] : [];
        if (prevLogged.includes(verse.id)) {
          return prev;
        }
        return {
          ...prev,
          dailyLoggedVersesDate: todayIso,
          dailyLoggedVerseIds: [...prevLogged, verse.id],
          sessions: [newSession, ...(prev.sessions || [])],
        };
      });
      showVerseNotice('تم تسجيل قراءة الآية لليوم ✓');
      return true;
    },
    [onUpdateState, showVerseNotice, state.dailyLoggedVerseIds, state.dailyLoggedVersesDate, state.soundEnabled]
  );

  const handleVerseAudioAction = (verse: LibraryVerseItem, mode: VersePlayMode) => {
    const isSameCard = activeAudioVerseId === verse.id;
    const isSameMode = versePlayMode === mode;

    if (isSameCard && isSameMode && isVersePlaying) {
      stopVerseAudio();
      return;
    }

    logVerseOnceToday(verse);

    const nextReciter =
      mode === 'rotate_reciter'
        ? isSameCard
          ? (reciterIndex + 1) % VERSE_RECITERS.length
          : 0
        : reciterIndex;

    playVerseSource(verse, nextReciter, mode);
  };

  const handleOpenVerseInQuran = async (verse: LibraryVerseItem) => {
    if (!onJumpToPage) return;
    setOpeningQuranVerseId(verse.id);
    try {
      const meta = resolveVerseMeta(verse);
      let targetPage = verse.pageNumber;
      if (!targetPage) {
        try {
          targetPage = await fetchVersePageNumber(meta.surahNumber, meta.ayahNumber);
        } catch {
          targetPage = getApproximateVersePage(meta.surahNumber, meta.ayahNumber);
        }
      }
      if (targetPage) {
        onJumpToPage(targetPage, `${meta.surahNumber}:${meta.ayahNumber}`);
      }
    } finally {
      setOpeningQuranVerseId(null);
    }
  };

  const handleOpenSurahAyahInQuran = async (surahNumber: number, ayahNumber: number) => {
    if (!onJumpToPage) return;
    let targetPage: number;
    try {
      targetPage = await fetchVersePageNumber(surahNumber, ayahNumber);
    } catch {
      targetPage = getApproximateVersePage(surahNumber, ayahNumber);
    }
    onJumpToPage(targetPage, `${surahNumber}:${ayahNumber}`);
  };

  const handleVerseCardClick = async (
    e: React.MouseEvent<HTMLDivElement>,
    verse: LibraryVerseItem
  ) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const sel = typeof window !== 'undefined' ? window.getSelection()?.toString()?.trim() : '';
    if (sel) return;

    logVerseOnceToday(verse);

    const cur = verseTripleClickRef.current;
    if (cur.timer) clearTimeout(cur.timer);
    const nextCount = cur.id === verse.id ? Math.max(cur.count + 1, e.detail || 1) : Math.max(1, e.detail || 1);

    if (nextCount >= 3) {
      verseTripleClickRef.current = { id: '', count: 0, timer: null };
      await handleOpenVerseInQuran(verse);
      return;
    }

    const timer = setTimeout(() => {
      verseTripleClickRef.current = { id: '', count: 0, timer: null };
    }, 650);
    verseTripleClickRef.current = { id: verse.id, count: nextCount, timer };
  };

  React.useEffect(() => {
    if (librarySection !== 'verses') {
      stopVerseAudio();
    }
  }, [librarySection, stopVerseAudio]);

  React.useEffect(() => {
    return () => {
      if (verseAudioRef.current) {
        verseAudioRef.current.pause();
        verseAudioRef.current.src = '';
      }
      if (verseToastTimerRef.current) clearTimeout(verseToastTimerRef.current);
      if (verseTripleClickRef.current.timer) clearTimeout(verseTripleClickRef.current.timer);
    };
  }, []);

  // Randomized Explore Matrix for Duas
  const exploreColumns = useMemo(() => {
    const aspectVariants = [
      'aspect-[3/4.6]',
      'aspect-[3/4]',
      'aspect-[4/4.5]',
      'aspect-[3/4.25]',
    ];
    const items = filteredDuas.map((dua, i) => {
      let hash = exploreSeed * 2654435761;
      for (let c = 0; c < dua.id.length; c++) {
        hash = (hash * 31 + dua.id.charCodeAt(c) + i) >>> 0;
      }
      const bgToken = activeBgTokens[hash % Math.max(1, activeBgTokens.length)];
      const frameKey: 'embroidery' | 'watercolor' =
        bgToken === 'frame:watercolor' ? 'watercolor' : 'embroidery';
      const aspectClass = aspectVariants[(hash + i) % aspectVariants.length];
      return { dua, sortKey: hash, frameKey, bgToken, aspectClass };
    });
    items.sort((a, b) => a.sortKey - b.sortKey);

    const cols: Array<typeof items> = [[], [], [], []];
    items.forEach((item, idx) => {
      cols[idx % 4].push(item);
    });
    return cols;
  }, [filteredDuas, exploreSeed, activeBgTokens]);

  const groupedDuas = useMemo(() => {
    const map = new Map<string, CustomDuaItem[]>();
    filteredDuas.forEach((d) => {
      const cat = d.category?.trim() || 'أدعية عامة';
      const arr = map.get(cat) || [];
      arr.push(d);
      map.set(cat, arr);
    });
    return Array.from(map.entries()).map(([category, items]) => ({
      category,
      items,
    }));
  }, [filteredDuas]);

  // Curated Collections for the "مجموعات (مثل التحصين)" section
  interface LibraryCollection {
    id: string;
    title: string;
    subtitle: string;
    badge: string;
    kind: 'fortification' | 'verses' | 'dhikr' | 'duas';
    items: Array<{
      id: string;
      title: string;
      meta?: string;
      text: string;
      rawDua?: CustomDuaItem;
      rawDhikr?: LibraryDhikrItem;
      rawVerse?: LibraryVerseItem;
    }>;
  }

  const libraryCollections = useMemo<LibraryCollection[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const collections: LibraryCollection[] = [];

    // 1. مجموعة التحصين (السور + المقتطفات القرآنية + أدعية التحصين والحفظ)
    const tahsinDuas = duas.filter((d) => (d.category || '').includes('التحصين'));
    const tahsinProjects = (state.projects || []).filter(
      (p) => p.projectCategory === 'fortification'
    );
    const activeTahsinExcerpts =
      tahsinProjects.flatMap((p) => p.quranExcerpts || []).length > 0
        ? tahsinProjects.flatMap((p) => p.quranExcerpts || [])
        : TAHSIN_1_EXCERPTS;
    const uniqueExcerptsMap = new Map<string, (typeof TAHSIN_1_EXCERPTS)[number]>();
    [...TAHSIN_1_EXCERPTS, ...activeTahsinExcerpts].forEach((ex) => {
      uniqueExcerptsMap.set(ex.id, ex);
    });

    const tahsinItems: LibraryCollection['items'] = [
      ...Array.from(uniqueExcerptsMap.values()).map((ex) => ({
        id: `col_ex_${ex.id}`,
        title: `سورة ${ex.surahName} (${ex.ayahRange})`,
        meta: 'آيات التحصين',
        text: ex.ayahText,
      })),
      ...TAHSIN_1_PROJECT.tasks.map((t) => ({
        id: `col_task_${t.id}`,
        title: t.title,
        meta: t.ayahRange || 'ورد التحصين',
        text: `قراءة ${t.title} (${t.ayahRange || 'كاملة'}) — التكرار اليومي: ${t.dailyTarget}`,
      })),
      ...tahsinDuas.map((d) => ({
        id: `col_dua_${d.id}`,
        title: d.title,
        meta: 'دعاء التحصين',
        text: d.text,
        rawDua: d,
      })),
    ];

    if (tahsinItems.length > 0) {
      collections.push({
        id: 'col_tahsin',
        title: 'التحصين والحفظ',
        subtitle: 'السور والمقتطفات القرآنية للتحصين مع أدعية الحفظ والوقاية',
        badge: 'التحصين',
        kind: 'fortification',
        items: tahsinItems,
      });
    }

    // 2. مجموعة الورد والأذكار اليومية
    if (allDhikrItems.length > 0) {
      collections.push({
        id: 'col_daily_wird',
        title: 'مجموعة الورد اليومي (الأذكار)',
        subtitle: 'أذكار الاستغفار والتسبيح والتوحيد والحوقلة القابلة لتعديل التكرار',
        badge: 'ذكر',
        kind: 'dhikr',
        items: allDhikrItems.map((item) => ({
          id: `col_dh_${item.id}`,
          title: item.shortTitle,
          meta: `${dhikrTargets[item.id] ?? item.defaultRepeat} مرة`,
          text: item.text,
          rawDhikr: item,
        })),
      });
    }

    // 3. مجموعات الآيات (بصيغة التحقيق والوقوع 1..6)
    verseGroupNumbers.forEach((gNum) => {
      const groupVerses = allVerseItems.filter((v) => v.groupNumber === gNum);
      collections.push({
        id: `col_verses_${gNum}`,
        title: `آيات بصيغة التحقيق والوقوع — مجموعة ${gNum}`,
        subtitle: `${groupVerses.length} آية مختارة`,
        badge: 'آيات',
        kind: 'verses',
        items: groupVerses.map((v) => ({
          id: `col_v_${v.id}`,
          title: v.surahRef || v.groupLabel,
          meta: v.groupLabel,
          text: v.text,
          rawVerse: v,
        })),
      });
    });

    // 4. مجموعات الأدعية المصنفة
    const duaMap = new Map<string, CustomDuaItem[]>();
    duas.forEach((d) => {
      const cat = d.category?.trim() || 'أدعية عامة';
      if (cat === 'التحصين والحفظ') return; // already featured in التحصين
      const arr = duaMap.get(cat) || [];
      arr.push(d);
      duaMap.set(cat, arr);
    });
    duaMap.forEach((items, cat) => {
      collections.push({
        id: `col_duacat_${cat}`,
        title: cat,
        subtitle: `${items.length} دعاء`,
        badge: 'أدعية',
        kind: 'duas',
        items: items.map((d) => ({
          id: `col_d_${d.id}`,
          title: d.title,
          meta: d.category,
          text: d.text,
          rawDua: d,
        })),
      });
    });

    if (!q) return collections;
    return collections
      .map((col) => {
        const titleMatches =
          col.title.toLowerCase().includes(q) || col.subtitle.toLowerCase().includes(q);
        const matchingItems = col.items.filter(
          (it) =>
            it.title.toLowerCase().includes(q) ||
            it.text.toLowerCase().includes(q) ||
            (it.meta || '').toLowerCase().includes(q)
        );
        if (titleMatches) return col;
        if (matchingItems.length > 0) return { ...col, items: matchingItems };
        return null;
      })
      .filter((c): c is LibraryCollection => c !== null);
  }, [allDhikrItems, allVerseItems, dhikrTargets, duas, searchQuery, state.projects, verseGroupNumbers]);

  const allCategoryNames = useMemo(() => {
    const set = new Set<string>([
      'قضاء الحوائج',
      'تفريج الهم والكرب',
      'الرزق والتوفيق',
      'التحصين والحفظ',
      'السكينة والجبر',
      'القبول والجمال',
      'أدعية جامعة',
      'أدعية خاصة',
    ]);
    duas.forEach((d) => {
      if (d.category?.trim()) set.add(d.category.trim());
    });
    return Array.from(set);
  }, [duas]);

  const hasActiveFilter = searchQuery.trim().length > 0 || onlyFavorites;

  const isGroupOpen = (category: string) => {
    if (hasActiveFilter) return true;
    return !!openGroups[category];
  };

  const toggleGroup = (category: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const expandAllGroups = () => {
    const next: Record<string, boolean> = {};
    groupedDuas.forEach((g) => {
      next[g.category] = true;
    });
    setOpenGroups(next);
  };

  const collapseAllGroups = () => {
    setOpenGroups({});
  };

  const anyGroupOpen = groupedDuas.some((g) => isGroupOpen(g.category));

  const updatePrefs = (patch: Partial<DuaStylePreferences>) => {
    onUpdateState((prev) => ({
      ...prev,
      duaPreferences: {
        ...DEFAULT_DUA_PREFERENCES,
        ...(prev.duaPreferences || {}),
        ...patch,
      },
    }));
  };

  const applyBgTokens = (nextTokens: string[]) => {
    const unique = Array.from(new Set(nextTokens));
    if (unique.length === 0) return;
    if (unique.length === 1) {
      const only = unique[0];
      if (only === 'frame:embroidery') {
        updatePrefs({ backgroundMode: 'embroidery', selectedBackgrounds: unique });
      } else if (only === 'frame:watercolor') {
        updatePrefs({ backgroundMode: 'watercolor', selectedBackgrounds: unique });
      } else if (only.startsWith('color:')) {
        updatePrefs({
          backgroundMode: 'color',
          backgroundColor: only.slice('color:'.length),
          selectedBackgrounds: unique,
        });
      } else {
        updatePrefs({ backgroundMode: 'multi', selectedBackgrounds: unique });
      }
    } else if (
      unique.length === 2 &&
      unique.includes('frame:embroidery') &&
      unique.includes('frame:watercolor')
    ) {
      updatePrefs({ backgroundMode: 'alternate', selectedBackgrounds: unique });
    } else {
      updatePrefs({ backgroundMode: 'multi', selectedBackgrounds: unique });
    }
  };

  const handleSelectCardBackground = (token: string) => {
    if (multiBgMode) {
      const exists = activeBgTokens.includes(token);
      if (exists) {
        if (activeBgTokens.length <= 1) return;
        applyBgTokens(activeBgTokens.filter((t) => t !== token));
      } else {
        applyBgTokens([...activeBgTokens, token]);
      }
    } else {
      applyBgTokens([token]);
    }
  };

  const handleUploadCardImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawUrl) return;
        const img = new Image();
        img.onload = () => {
          const maxDim = 820;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.84);
          const token = `image:${compressed}`;
          setMultiBgMode(true);
          onUpdateState((prev) => {
            const cur = prev.duaPreferences || DEFAULT_DUA_PREFERENCES;
            const curTokens = getEffectiveSelectedBackgrounds(cur);
            const next = Array.from(new Set([...curTokens, token]));
            return {
              ...prev,
              duaPreferences: {
                ...DEFAULT_DUA_PREFERENCES,
                ...cur,
                backgroundMode: next.length > 1 ? 'multi' : cur.backgroundMode,
                selectedBackgrounds: next,
              },
            };
          });
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleReciteDua = (dua: CustomDuaItem) => {
    if (state.soundEnabled !== false) {
      soundPlayer.playBeadClick();
    }
    const now = Date.now();
    const todayIso = new Date().toISOString().split('T')[0];
    const newSession: SessionRecord = {
      id: `dua_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'wird',
      title: dua.title,
      details: 'قراءة من محفوظ',
      count: 1,
      startTime: now,
      endTime: now + 60000,
      durationSeconds: 60,
      date: todayIso,
      entrySource: 'manual',
    };
    onUpdateState((prev) => ({
      ...prev,
      customDuas: (prev.customDuas || []).map((item) =>
        item.id === dua.id
          ? { ...item, reciteCount: (item.reciteCount || 0) + 1 }
          : item
      ),
      sessions: [newSession, ...(prev.sessions || [])],
    }));
    setSpreadModalItem((cur) =>
      cur && cur.dua.id === dua.id
        ? { ...cur, dua: { ...cur.dua, reciteCount: (cur.dua.reciteCount || 0) + 1 } }
        : cur
    );
  };

  const handleToggleFavorite = (duaId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      customDuas: (prev.customDuas || []).map((item) =>
        item.id === duaId ? { ...item, isFavorite: !item.isFavorite } : item
      ),
    }));
    setSpreadModalItem((cur) =>
      cur && cur.dua.id === duaId
        ? { ...cur, dua: { ...cur.dua, isFavorite: !cur.dua.isFavorite } }
        : cur
    );
  };

  const handleToggleLibraryFavorite = (itemId: string) => {
    onUpdateState((prev) => {
      const current = prev.libraryFavoriteIds || [];
      const exists = current.includes(itemId);
      return {
        ...prev,
        libraryFavoriteIds: exists
          ? current.filter((x) => x !== itemId)
          : [itemId, ...current],
      };
    });
  };

  const handleDeleteDua = (duaId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      customDuas: (prev.customDuas || []).filter((item) => item.id !== duaId),
    }));
    if (spreadModalItem?.dua.id === duaId) {
      setSpreadModalItem(null);
    }
  };

  const handleCopyText = async (id: string, title: string, text: string) => {
    try {
      await navigator.clipboard.writeText(title ? `${title}\n\n${text}` : text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyDua = async (dua: CustomDuaItem) => {
    await handleCopyText(dua.id, dua.title, dua.text);
  };

  // Dhikr handlers (tracks count & logs SessionRecord with shortTitle so it displays in Stats charts)
  const handleIncrementDhikr = (item: LibraryDhikrItem, delta: number) => {
    const target = dhikrTargets[item.id] ?? item.defaultRepeat;
    const prevCount = dhikrCounts[item.id] || 0;
    const nextCount = prevCount + delta;

    if (state.soundEnabled !== false) {
      if (prevCount < target && nextCount >= target) {
        soundPlayer.playGoalChime();
      } else {
        soundPlayer.playBeadClick();
      }
    }

    const now = Date.now();
    const todayIso = new Date().toISOString().split('T')[0];
    const newSession: SessionRecord = {
      id: `dhikr_lib_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'dhikr',
      title: item.shortTitle,
      details: item.text,
      count: delta,
      startPoint: prevCount,
      endPoint: nextCount,
      startTime: now,
      endTime: now + Math.max(10, delta) * 1000,
      durationSeconds: Math.max(10, delta),
      date: todayIso,
      entrySource: 'manual',
    };

    onUpdateState((prev) => {
      const existingCounts =
        prev.libraryDhikrDate === todayIso && prev.libraryDhikrCounts
          ? prev.libraryDhikrCounts
          : {};
      return {
        ...prev,
        libraryDhikrDate: todayIso,
        libraryDhikrCounts: {
          ...existingCounts,
          [item.id]: (existingCounts[item.id] || 0) + delta,
        },
        sessions: [newSession, ...(prev.sessions || [])],
      };
    });
  };

  const handleResetDhikrToday = (id: string) => {
    const todayIso = new Date().toISOString().split('T')[0];
    onUpdateState((prev) => {
      const existingCounts =
        prev.libraryDhikrDate === todayIso && prev.libraryDhikrCounts
          ? prev.libraryDhikrCounts
          : {};
      return {
        ...prev,
        libraryDhikrDate: todayIso,
        libraryDhikrCounts: {
          ...existingCounts,
          [id]: 0,
        },
      };
    });
  };

  const handleReciteVerse = (v: LibraryVerseItem) => {
    logVerseOnceToday(v);
    setCopiedId(`recite_${v.id}`);
    setTimeout(() => setCopiedId((cur) => (cur === `recite_${v.id}` ? null : cur)), 1100);
  };

  const openAddForGroup = (category?: string) => {
    if (category) setNewCategory(category);
    setShowAddModal(true);
  };

  const handleModalImagePick = async (
    file: File | undefined,
    setter: (url: string) => void
  ) => {
    if (!file) return;
    try {
      const compressed = await compressBackgroundImageFile(file, 960);
      setter(compressed);
    } catch {
      // ignore failed read
    }
  };

  const handleCreateDua = (e: React.FormEvent) => {
    e.preventDefault();
    const hasText = Boolean(newText.trim());
    const hasImg = Boolean(newDuaImage);
    if (newDuaMode === 'text' && !hasText) return;
    if (newDuaMode === 'image' && !hasImg) return;
    const cat = newCategory.trim() || 'أدعية خاصة';
    const item: CustomDuaItem = {
      id: `dua_custom_${Date.now()}`,
      title: newTitle.trim() || (hasImg ? 'دعاء مصور' : 'دعاء خاص'),
      category: cat,
      text: newText.trim(),
      imageUrl: newDuaImage || undefined,
      addedBy: state.userName || 'أنا',
      addedAt: new Date().toISOString().split('T')[0],
      reciteCount: 0,
      isFavorite: false,
    };
    onUpdateState((prev) => ({
      ...prev,
      customDuas: [item, ...(prev.customDuas || [])],
    }));
    setOpenGroups((prev) => ({ ...prev, [cat]: true }));
    setNewTitle('');
    setNewText('');
    setNewDuaImage('');
    setNewDuaMode('text');
    setShowAddModal(false);
    setOnlyFavorites(false);
  };

  const handleCreateDhikr = (e: React.FormEvent) => {
    e.preventDefault();
    const hasText = Boolean(newDhikrText.trim());
    const hasImg = Boolean(newDhikrImage);
    if (newDhikrMode === 'text' && (!newDhikrShort.trim() || !hasText)) return;
    if (newDhikrMode === 'image' && !hasImg) return;
    const item: LibraryDhikrItem = {
      id: `lib_dhikr_custom_${Date.now()}`,
      shortTitle: newDhikrShort.trim() || 'ذكر مصور',
      text: newDhikrText.trim(),
      detail: newDhikrDetail.trim() || undefined,
      imageUrl: newDhikrImage || undefined,
      defaultRepeat: Math.max(1, Math.min(100000, Number(newDhikrRepeat) || 100)),
    };
    onUpdateState((prev) => ({
      ...prev,
      customLibraryDhikr: [item, ...(prev.customLibraryDhikr || [])],
    }));
    setNewDhikrShort('');
    setNewDhikrText('');
    setNewDhikrDetail('');
    setNewDhikrImage('');
    setNewDhikrMode('text');
    setNewDhikrRepeat(100);
    setShowAddDhikrModal(false);
  };

  const handleCreateVerse = (e: React.FormEvent) => {
    e.preventDefault();
    const hasText = Boolean(newVerseText.trim());
    const hasImg = Boolean(newVerseImage);
    if (newVerseMode === 'text' && !hasText) return;
    if (newVerseMode === 'image' && !hasImg) return;

    const gNum = Math.max(1, Number(newVerseGroup) || 1);
    const surahMeta = SURAHS_META.find((s) => s.number === newVerseSurahNum) || SURAHS_META[0];
    const cleanAyah = Math.max(1, Math.min(surahMeta.versesCount, Number(newVerseAyahNum) || 1));
    const approxPage = getApproximateVersePage(surahMeta.number, cleanAyah);
    const computedRef = newVerseRef.trim() || `${surahMeta.name}: ${cleanAyah}`;
    const itemId = `lib_ayah_custom_${Date.now()}`;

    const item: LibraryVerseItem = {
      id: itemId,
      groupNumber: gNum,
      groupLabel: `مجموعة ${gNum}`,
      text: newVerseText.trim(),
      imageUrl: newVerseImage || undefined,
      surahRef: computedRef,
      surahNumber: surahMeta.number,
      ayahNumber: cleanAyah,
      surahName: surahMeta.name,
      pageNumber: approxPage,
    };
    onUpdateState((prev) => ({
      ...prev,
      customLibraryVerses: [item, ...(prev.customLibraryVerses || [])],
    }));

    // Eagerly resolve exact Mushaf page number in background
    fetchVersePageNumber(surahMeta.number, cleanAyah)
      .then((exactPage) => {
        if (exactPage && exactPage !== approxPage) {
          onUpdateState((prev) => ({
            ...prev,
            customLibraryVerses: (prev.customLibraryVerses || []).map((v) =>
              v.id === itemId ? { ...v, pageNumber: exactPage } : v
            ),
          }));
        }
      })
      .catch(() => {});

    setNewVerseText('');
    setNewVerseRef('');
    setNewVerseImage('');
    setNewVerseMode('text');
    setShowAddVerseModal(false);
  };

  const activeReaderIdx = useMemo(() => {
    if (!filteredDuas.length) return 0;
    if (!readerDuaId) return 0;
    const found = filteredDuas.findIndex((d) => d.id === readerDuaId);
    return found >= 0 ? found : 0;
  }, [filteredDuas, readerDuaId]);

  const activeReaderDua = filteredDuas[activeReaderIdx];
  const hasCustomCanvasBg = Boolean(
    prefs.canvasBackgroundColor && prefs.canvasBackgroundColor !== 'auto'
  );
  const customCanvasHex = hasCustomCanvasBg
    ? prefs.canvasBackgroundColor!
    : isDark
    ? '#141311'
    : '#F6F4EF';
  const customCanvasIsDark = hasCustomCanvasBg ? hexLuminance(customCanvasHex) < 0.45 : isDark;
  const headerTextColor = hasCustomCanvasBg
    ? customCanvasIsDark
      ? '#F3EFE7'
      : darkenHex(customCanvasHex, 0.72)
    : undefined;

  const activeSectionCountLabel =
    librarySection === 'duas'
      ? `${filteredDuas.length} دعاء`
      : librarySection === 'dhikr'
      ? `${filteredDhikr.length} ورد`
      : librarySection === 'verses'
      ? `${filteredVerses.length} آية`
      : librarySection === 'ayah_flow'
      ? `${ayahFlowState.nodes.length} عقدة`
      : librarySection === 'listen'
      ? `${(state.ayahFlow?.playback.favoriteReciterIds.length ?? 0)} قارئ مفضل`
      : `${libraryCollections.length} مجموعة`;

  const libraryTabs: Array<{ id: LibrarySection; label: string; icon: React.ReactNode }> = [
    {
      id: 'duas',
      label: 'أدعية',
      icon: <DuaHandsTabIcon className="w-3.5 h-3.5 shrink-0" />,
    },
    { id: 'verses', label: 'آياتي والسور المفضلة', icon: <Heart className="w-3 h-3 shrink-0" /> },
    { id: 'groups', label: 'مجموعات', icon: <Layers className="w-3 h-3 shrink-0" /> },
    { id: 'listen', label: 'استماع — القرّاء المفضلون', icon: <Headphones className="w-3 h-3 shrink-0" /> },
  ];

  const saveQuranFavorite=async(v:DraggedVerse)=>{
    const run=await fetchVerseRun(v.surahNumber,v.ayahNumber,v.ayahEnd??v.ayahNumber);
    if(run.length!==(v.ayahEnd??v.ayahNumber)-v.ayahNumber+1)throw Error('Incomplete Quran text');
    const items:LibraryVerseItem[]=await Promise.all(run.map(async hit=>({
      id:'quran-saved-'+hit.surahNumber+':'+hit.ayahNumber,
      groupNumber:99,groupLabel:'آياتي المحفوظة',text:hit.text,surahRef:hit.surahName+': '+hit.ayahNumber,surahNumber:hit.surahNumber,ayahNumber:hit.ayahNumber,surahName:hit.surahName,
      pageNumber:await fetchVersePageNumber(hit.surahNumber,hit.ayahNumber).catch(()=>undefined)||getApproximateVersePage(hit.surahNumber,hit.ayahNumber)
    })));
    onUpdateState(prev=>{const old=prev.customLibraryVerses||[];const ids=new Set(items.map(i=>i.id));return {...prev,customLibraryVerses:[...items,...old.filter(i=>!ids.has(i.id))],libraryFavoriteIds:[...new Set([...(prev.libraryFavoriteIds||[]),...ids])]}});
  };
  const toggleSavedSurah=(number:number)=>onUpdateState(prev=>({...prev,favoriteSurahs:(prev.favoriteSurahs||[]).includes(number)?(prev.favoriteSurahs||[]).filter(n=>n!==number):[...(prev.favoriteSurahs||[]),number]}));
  const toggleSavedVerse=(id:string)=>onUpdateState(prev=>{const old=prev.libraryFavoriteIds||[];const saved=id.startsWith('quran-saved-');return {...prev,libraryFavoriteIds:old.includes(id)||saved?old.filter(x=>x!==id):[...old,id],customLibraryVerses:saved?(prev.customLibraryVerses||[]).filter(v=>v.id!==id):prev.customLibraryVerses}});
  const verseToCustomDua = (v: LibraryVerseItem): CustomDuaItem => ({
    id: v.id,
    title: v.surahRef || v.groupLabel,
    category: v.groupLabel,
    text: v.text,
    addedBy: 'محفوظ',
    addedAt: '',
    reciteCount: 0,
    isFavorite: favoriteIdSet.has(v.id),
  });

  const isDarkTheme = state.theme === 'dark';
  const pbrLightAngleDeg = state.calendarPreferences?.pbrLightAngleDeg ?? 45;
  const isAyahFlowActive = librarySection === 'ayah_flow';

  return (
    <div
      style={hasCustomCanvasBg ? { backgroundColor: customCanvasHex } : undefined}
      className="relative h-full w-full flex flex-row bg-[#F6F4EF] dark:bg-[#141311] overflow-hidden transition-colors duration-200"
    >
      {/* Seamless Alpha PBR Texture Overlay for Page/Canvas Background */}
      <SeamlessAlphaPbrLayer
        config={prefs.canvasAlphaOverlay}
        lightAngleDeg={pbrLightAngleDeg}
        isDark={isDarkTheme}
        zIndexClass="z-0"
      />

      {/* Main Content Area (Zero Top Bar) */}
      {isAyahFlowActive ? (
        <div className="relative z-10 flex-1 min-w-0 min-h-0 overflow-hidden flex flex-row">
          {/* Half: the flow */}
          <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          <AyahFlowCanvas
            ref={flowCanvasRef}
            flowState={ayahFlowState}
            onChangeFlowState={handleUpdateAyahFlow}
            libraryVerses={allVerseItems}
            isDark={isDarkTheme}
            showReciterSettings={showFlowReciterSettings}
            onToggleReciterSettings={() => setShowFlowReciterSettings((v) => !v)}
            onCloseReciterSettings={() => setShowFlowReciterSettings(false)}
            onPlaybackChange={setFlowIsPlaying}
            onOpenVerseInQuran={onJumpToPage ? handleOpenSurahAyahInQuran : undefined}
          />
          </div>
          {/* Half: verse cards, one under the other, to place on the flow */}
          <div className="relative flex-1 min-w-0 min-h-0 max-w-[50%]">
            <VerseCardsPanel
              verses={allVerseItems}
              favoriteSurahs={state.favoriteSurahs||[]}
              favoriteIds={state.libraryFavoriteIds||[]}
              onToggleSurah={toggleSavedSurah}
              onSaveVerse={saveQuranFavorite}
              onToggleSavedVerse={toggleSavedVerse}
              onAdd={(v) => flowCanvasRef.current?.addVerseToNode(v)}
              onOpenClassicView={() => {
                stopVerseAudio();
                setShowFlowReciterSettings(false);
                setLibrarySection('verses');
              }}
            />
          </div>
        </div>
      ) : (
      <div className="relative z-10 flex-1 min-w-0 min-h-0 overflow-y-auto px-3 sm:px-5 pt-11 pb-8">
        <div className="max-w-6xl mx-auto">
          {/* ========================================================= */}
          {/* TAB 1: أدعية                                               */}
          {/* ========================================================= */}
          {librarySection === 'duas' &&
            (filteredDuas.length === 0 ? (
              <div className="py-16 text-center rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-6 space-y-2">
                <p className="text-xs font-alexandria text-[#686259] dark:text-[#A69E91]">
                  {duas.length === 0
                    ? 'محفوظ فارغ حالياً — يمكنك إضافة دعاء جديد'
                    : 'لا توجد أدعية مطابقة للبحث الحالي'}
                </p>
                {duas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setOnlyFavorites(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311] text-[11px] font-alexandria font-semibold cursor-pointer"
                  >
                    عرض الكل
                  </button>
                )}
              </div>
            ) : viewMode === 'explore' ? (
              filteredDuas.length < 4 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-8">
                  {exploreColumns.flat().map(({ dua, frameKey, bgToken, aspectClass }, idx) => (
                    <FramedDuaCard
                      key={`${exploreSeed}_${dua.id}`}
                      dua={dua}
                      prefs={prefs}
                      variantIndex={idx}
                      aspectClass={aspectClass}
                      overrideBackground={bgToken}
                      displayMode="single"
                      isCopied={copiedId === dua.id}
                      isDark={isDarkTheme}
                      lightAngleDeg={pbrLightAngleDeg}
                      onRecite={handleReciteDua}
                      onCopy={handleCopyDua}
                      onToggleFavorite={handleToggleFavorite}
                      onDelete={handleDeleteDua}
                      onOpenSpread={(d, f, tok) =>
                        setSpreadModalItem({
                          dua: d,
                          frameKey: f || frameKey,
                          bgToken: tok || bgToken,
                        })
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="relative h-[calc(100vh-145px)] min-h-[440px] overflow-hidden rounded-2xl">
                  <div
                    aria-hidden="true"
                    style={
                      hasCustomCanvasBg
                        ? { background: `linear-gradient(to bottom, ${customCanvasHex}, transparent)` }
                        : undefined
                    }
                    className="pointer-events-none absolute top-0 left-0 right-0 h-6 bg-gradient-to-b from-[#F4F4F6] dark:from-[#141318] to-transparent z-10"
                  />
                  <div
                    aria-hidden="true"
                    style={
                      hasCustomCanvasBg
                        ? { background: `linear-gradient(to top, ${customCanvasHex}, transparent)` }
                        : undefined
                    }
                    className="pointer-events-none absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-[#F4F4F6] dark:from-[#141318] to-transparent z-10"
                  />

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 h-full">
                    {exploreColumns.map((rawColItems, colIdx) => {
                      const colItems = [...rawColItems];
                      if (colItems.length > 0) {
                        while (colItems.length < 3) {
                          colItems.push(...rawColItems);
                        }
                      }
                      const colDurations = [62, 78, 68, 86];
                      const colDelays = [-8, -28, -16, -42];
                      const duration = colDurations[colIdx % colDurations.length];
                      const delay = colDelays[colIdx % colDelays.length];

                      return (
                        <div key={colIdx} className="explore-col-wrap h-full overflow-hidden">
                          <div
                            className={`explore-col-track flex flex-col ${
                              isExplorePaused ? 'is-paused' : ''
                            }`}
                            style={{
                              animationDuration: `${duration}s`,
                              animationDelay: `${delay}s`,
                            }}
                          >
                            <div className="flex flex-col gap-3 pb-3">
                              {colItems.map(({ dua, frameKey, bgToken, aspectClass }, idx) => (
                                <FramedDuaCard
                                  key={`a_${exploreSeed}_${colIdx}_${idx}_${dua.id}`}
                                  dua={dua}
                                  prefs={prefs}
                                  variantIndex={colIdx + idx}
                                  aspectClass={aspectClass}
                                  overrideBackground={bgToken}
                                  displayMode="single"
                                  isCopied={copiedId === dua.id}
                                  isDark={isDarkTheme}
                                  lightAngleDeg={pbrLightAngleDeg}
                                  onRecite={handleReciteDua}
                                  onCopy={handleCopyDua}
                                  onToggleFavorite={handleToggleFavorite}
                                  onDelete={handleDeleteDua}
                                  onOpenSpread={(d, f, tok) =>
                                    setSpreadModalItem({
                                      dua: d,
                                      frameKey: f || frameKey,
                                      bgToken: tok || bgToken,
                                    })
                                  }
                                />
                              ))}
                            </div>

                            <div className="flex flex-col gap-3 pb-3">
                              {colItems.map(({ dua, frameKey, bgToken, aspectClass }, idx) => (
                                <FramedDuaCard
                                  key={`b_${exploreSeed}_${colIdx}_${idx}_${dua.id}`}
                                  dua={dua}
                                  prefs={prefs}
                                  variantIndex={colIdx + idx}
                                  aspectClass={aspectClass}
                                  overrideBackground={bgToken}
                                  displayMode="single"
                                  isCopied={copiedId === dua.id}
                                  isDark={isDarkTheme}
                                  lightAngleDeg={pbrLightAngleDeg}
                                  onRecite={handleReciteDua}
                                  onCopy={handleCopyDua}
                                  onToggleFavorite={handleToggleFavorite}
                                  onDelete={handleDeleteDua}
                                  onOpenSpread={(d, f, tok) =>
                                    setSpreadModalItem({
                                      dua: d,
                                      frameKey: f || frameKey,
                                      bgToken: tok || bgToken,
                                    })
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            ) : viewMode === 'groups' ? (
              <div className="space-y-3 pb-8">
                {groupedDuas.map(({ category, items }) => {
                  const isOpen = isGroupOpen(category);

                  return (
                    <section key={category} className="space-y-2">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleGroup(category)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleGroup(category);
                          }
                        }}
                        className="w-full rounded-xl px-4 py-3 bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#161513] dark:text-[#F3EFE7] flex items-center justify-between gap-3 cursor-pointer select-none transition-colors hover:border-[#8B6F47]/55"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center shrink-0">
                            {isOpen ? (
                              <FolderOpen className="w-4 h-4" />
                            ) : (
                              <FolderClosed className="w-4 h-4" />
                            )}
                          </span>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h2 className="text-xs sm:text-sm font-bold font-alexandria truncate">
                                {category}
                              </h2>
                              <span className="text-[10.5px] font-mono tabular-nums text-[#686259] dark:text-[#A69E91] shrink-0">
                                · {items.length}
                              </span>
                            </div>
                            {!isOpen && (
                              <p className="text-[10.5px] text-[#686259] dark:text-[#A69E91] truncate mt-0.5">
                                {items
                                  .slice(0, 3)
                                  .map((it) => it.title)
                                  .join(' · ')}
                                {items.length > 3 ? ` · +${items.length - 3}` : ''}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openAddForGroup(category);
                            }}
                            className="h-7 px-2.5 rounded-md bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-alexandria font-medium flex items-center gap-1 cursor-pointer hover:border-[#8B6F47]"
                            title={`إضافة فرع إلى ${category}`}
                          >
                            <Plus className="w-3 h-3" />
                            <span className="hidden sm:inline">إضافة</span>
                          </button>
                          <span className="w-7 h-7 rounded-md bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#686259] dark:text-[#A69E91] flex items-center justify-center transition-transform duration-200">
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </span>
                        </div>
                      </div>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className="overflow-hidden"
                          >
                            <div className="relative mr-3 sm:mr-5 pt-1 pb-2 pr-4 sm:pr-5">
                              <span
                                aria-hidden="true"
                                className="absolute right-0 top-0 bottom-4 w-px bg-[#DFDBD0] dark:bg-[#2E2A25]"
                              />

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                {items.map((dua, idx) => (
                                  <motion.div
                                    key={dua.id}
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -8 }}
                                    transition={{
                                      delay: Math.min(idx * 0.035, 0.25),
                                      duration: 0.18,
                                    }}
                                  >
                                    <FramedDuaCard
                                      dua={dua}
                                      prefs={prefs}
                                      variantIndex={idx}
                                      cardIndexBadge={idx + 1}
                                      displayMode="single"
                                      isCopied={copiedId === dua.id}
                                      isDark={isDarkTheme}
                                      lightAngleDeg={pbrLightAngleDeg}
                                      onRecite={handleReciteDua}
                                      onCopy={handleCopyDua}
                                      onToggleFavorite={handleToggleFavorite}
                                      onDelete={handleDeleteDua}
                                      onOpenSpread={(d, f) =>
                                        setSpreadModalItem({ dua: d, frameKey: f })
                                      }
                                    />
                                  </motion.div>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </section>
                  );
                })}
              </div>
            ) : viewMode === 'reader' && activeReaderDua ? (
              <div className="max-w-4xl mx-auto space-y-3 pb-8">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const prevIdx = Math.max(0, activeReaderIdx - 1);
                      if (filteredDuas[prevIdx]) setReaderDuaId(filteredDuas[prevIdx].id);
                    }}
                    disabled={activeReaderIdx === 0}
                    className="h-7 px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-35"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>الدعاء السابق</span>
                  </button>

                  <span className="text-[10.5px] font-mono font-bold tabular-nums text-[#686259] dark:text-[#A69E91]">
                    {activeReaderIdx + 1} / {filteredDuas.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = Math.min(filteredDuas.length - 1, activeReaderIdx + 1);
                      if (filteredDuas[nextIdx]) setReaderDuaId(filteredDuas[nextIdx].id);
                    }}
                    disabled={activeReaderIdx >= filteredDuas.length - 1}
                    className="h-7 px-3 rounded-lg bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-35"
                  >
                    <span>الدعاء التالي</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>

                <FramedDuaCard
                  dua={activeReaderDua}
                  prefs={prefs}
                  variantIndex={activeReaderIdx}
                  displayMode="spread"
                  isCopied={copiedId === activeReaderDua.id}
                  isDark={isDarkTheme}
                  lightAngleDeg={pbrLightAngleDeg}
                  onRecite={handleReciteDua}
                  onCopy={handleCopyDua}
                  onToggleFavorite={handleToggleFavorite}
                  onDelete={handleDeleteDua}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-8">
                {filteredDuas.map((dua, idx) => (
                  <FramedDuaCard
                    key={dua.id}
                    dua={dua}
                    prefs={prefs}
                    variantIndex={idx}
                    displayMode="single"
                    isCopied={copiedId === dua.id}
                    isDark={isDarkTheme}
                    lightAngleDeg={pbrLightAngleDeg}
                    onRecite={handleReciteDua}
                    onCopy={handleCopyDua}
                    onToggleFavorite={handleToggleFavorite}
                    onDelete={handleDeleteDua}
                    onOpenSpread={(d, f) => setSpreadModalItem({ dua: d, frameKey: f })}
                  />
                ))}
              </div>
            ))}

          {/* ========================================================= */}
          {/* TAB 2: ذكر (بطاقات الذكر بنسق المعرض الاحترافي + التفاصيل) */}
          {/* ========================================================= */}
          {librarySection === 'dhikr' && (
            <div className="space-y-3 pb-16">
              {filteredDhikr.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-6 space-y-2">
                  <p className="text-xs font-alexandria text-[#686259] dark:text-[#A69E91]">
                    {allDhikrItems.length === 0
                      ? 'مكتبة الأوراد فارغة حالياً — يمكنك إضافة ورد جديد'
                      : 'لا توجد أوراد مطابقة للبحث الحالي'}
                  </p>
                  {allDhikrItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setOnlyFavorites(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311] text-[11px] font-alexandria font-semibold cursor-pointer"
                    >
                      عرض جميع الأوراد
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredDhikr.map((item) => {
                    const target = dhikrTargets[item.id] ?? item.defaultRepeat;
                    const countToday = dhikrCounts[item.id] || 0;
                    const isDone = countToday >= target;
                    const isFav = favoriteIdSet.has(item.id);
                    const isCustom = item.id.startsWith('lib_dhikr_custom_');

                    return (
                      <div
                        key={item.id}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button')) return;
                          const sel =
                            typeof window !== 'undefined'
                              ? window.getSelection()?.toString()?.trim()
                              : '';
                          if (sel) return;
                          handleIncrementDhikr(item, 1);
                        }}
                        className="group relative rounded-2xl px-6 py-5 bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#C5A572]/70 dark:hover:border-[#C5A572]/45 shadow-[0_1px_2px_rgba(22,21,19,0.03)] flex flex-col justify-between min-h-[190px] md:aspect-[6/2.7] cursor-pointer select-none transition-colors active:bg-[#FCFBF9] dark:active:bg-[#1D1B18]"
                      >
                        {/* Top Row: Centered Title + Quiet Hover-Only Actions on Top-Left */}
                        <div className="grid grid-cols-3 items-center gap-2">
                          <div className="flex items-center gap-1 justify-start">
                            {countToday > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleResetDhikrToday(item.id);
                                }}
                                title="تصفير عداد اليوم"
                                className="w-6 h-6 rounded-md text-[#8C857B] hover:text-[#161513] hover:bg-[#F3F1EC] dark:hover:bg-[#272420] dark:hover:text-[#F3EFE7] flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          <div className="text-center truncate">
                            <span className="text-sm sm:text-[15px] font-alexandria font-medium text-[#161513] dark:text-[#F3EFE7]">
                              {item.shortTitle}
                            </span>
                          </div>

                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleLibraryFavorite(item.id);
                              }}
                              title="تفضيل"
                              className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-all ${
                                isFav
                                  ? 'text-[#8B6F47] dark:text-[#C5A572] opacity-90'
                                  : 'text-[#8C857B] hover:text-[#161513] hover:bg-[#F3F1EC] dark:hover:bg-[#272420] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                              }`}
                            >
                              <Heart className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                            </button>
                            {isCustom && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    customLibraryDhikr: (prev.customLibraryDhikr || []).filter(
                                      (x) => x.id !== item.id
                                    ),
                                  }));
                                }}
                                title="حذف"
                                className="w-6 h-6 rounded-md text-[#8C857B] hover:text-[#9A3A28] hover:bg-[#F3F1EC] dark:hover:bg-[#272420] flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Center: Prominent Dhikr Text or Uploaded Image */}
                        <div className="my-auto py-2 flex flex-col items-center justify-center gap-1.5">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.shortTitle}
                              draggable={false}
                              className="max-h-24 max-w-full rounded-lg object-contain"
                            />
                          )}
                          {item.text && (
                            <p
                              style={{ fontFamily: prefs.fontFamily }}
                              className="text-2xl sm:text-[28px] leading-relaxed font-semibold text-center text-[#161513] dark:text-[#F3EFE7] select-text"
                            >
                              {item.text}
                            </p>
                          )}
                        </div>

                        {/* Bottom Row: Right Slot (Details + Misbaha hairline link) & Left Slot (Target + Clicked count) */}
                        <div className="flex items-end justify-between gap-3 pt-1">
                          <div className="flex flex-col items-start gap-1 max-w-[56%] text-right">
                            {item.detail && (
                              <span className="text-[10.5px] leading-snug text-[#686259] dark:text-[#A69E91] line-clamp-2">
                                {item.detail}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenDhikrInMisbaha?.(item.shortTitle, target);
                              }}
                              title="فتح في المسبحة"
                              className="h-6 px-2.5 rounded-md border border-[#E2DDD4] dark:border-[#322E29] bg-transparent hover:border-[#1A1917] dark:hover:border-[#C5A572] text-[#59534B] dark:text-[#C5BAAB] hover:text-[#161513] dark:hover:text-[#F3EFE7] text-[10px] font-alexandria font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                            >
                              <MisbahaTabIcon className="w-3 h-3" />
                              <span>للمسبحة</span>
                            </button>
                          </div>

                          <div className="text-left leading-relaxed shrink-0">
                            <div className="text-xs font-alexandria text-[#161513] dark:text-[#E8E2D9]">
                              {toArabicIndicDigits(target)} مره
                            </div>
                            <div
                              className={`text-[11px] font-alexandria ${
                                isDone
                                  ? 'text-[#1F4E37] dark:text-[#5FB387] font-semibold'
                                  : 'text-[#686259] dark:text-[#A69E91]'
                              }`}
                            >
                              عدد المرات المنقرة: {toArabicIndicDigits(countToday)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 3: آيات (مطابقة تصميم البطاقة ثلاثية النطاقات بدقة)     */}
          {/* ========================================================= */}
          {librarySection === 'verses' && (
            <div className="space-y-3 pb-16">
              <section className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 space-y-2">
                <h3 className="font-semibold text-sm">السور المفضلة</h3>
                {!(state.favoriteSurahs||[]).length&&<p className="text-xs text-neutral-500">احفظي السورة من رأسها في المصحف لتظهر هنا.</p>}
                <div className="flex flex-wrap gap-2">{SURAHS_META.filter(s=>(state.favoriteSurahs||[]).includes(s.number)).map(s=><div key={s.number} className="flex items-center border rounded-md"><button type="button" onClick={()=>onJumpToPage(s.startPage,s.number+':1')} className="px-3 py-2 text-xs">سورة {s.name}</button><button type="button" aria-label={'إزالة سورة '+s.name} onClick={()=>onUpdateState(prev=>({...prev,favoriteSurahs:(prev.favoriteSurahs||[]).filter(n=>n!==s.number)}))} className="px-2"><Heart className="w-3 h-3 fill-current"/></button></div>)}</div>
              </section>
              <section className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 space-y-2">
                <h3 className="font-semibold text-sm">آياتي المحفوظة</h3>
                {!allVerseItems.some(v=>v.id.startsWith('quran-saved-')||favoriteIdSet.has(v.id))&&<p className="text-xs text-neutral-500">حددي عدة آيات من المصحف ثم احفظيها.</p>}
                {allVerseItems.filter(v=>v.id.startsWith('quran-saved-')||favoriteIdSet.has(v.id)).map(v=><div key={v.id} className="border-b py-2 flex items-center gap-2"><button type="button" className="flex-1 text-right" onClick={()=>onJumpToPage(v.pageNumber||1,v.surahNumber+':'+v.ayahNumber)}><p className="font-quran leading-loose text-base">{v.text}</p><small>{v.surahRef}</small></button><button type="button" aria-label="حذف الآية المحفوظة" onClick={()=>onUpdateState(prev=>({...prev,customLibraryVerses:(prev.customLibraryVerses||[]).filter(x=>x.id!==v.id),libraryFavoriteIds:(prev.libraryFavoriteIds||[]).filter(id=>id!==v.id)}))}><Trash2 size={16}/></button></div>)}
              </section>

              <section className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 space-y-2"><h3 className="font-semibold text-sm">الأدعية المحفوظة</h3>{!duas.some(d=>d.isFavorite)&&<p className="text-xs text-neutral-500">اضغطي على القلب بجوار الدعاء في محفوظ.</p>}{duas.filter(d=>d.isFavorite).map(d=><div key={d.id} className="border-b py-2 flex gap-2"><div className="flex-1"><strong className="text-xs">{d.title}</strong><p className="font-quran leading-loose">{d.text}</p></div><button type="button" aria-label="إزالة من مفضلة الأدعية" onClick={()=>handleToggleFavorite(d.id)}><Heart size={16} fill="currentColor"/></button></div>)}</section>
              <button
                type="button"
                onClick={() => setLibrarySection('ayah_flow')}
                className="h-7 px-3 rounded-lg border border-[#C5A572] bg-[#FBF1E6] dark:bg-[#33261A] text-[10.5px] font-alexandria font-bold text-[#964112] dark:text-[#E2B985] flex items-center gap-1 cursor-pointer"
              >
                <GitBranch className="w-3 h-3" /> رجوع لشاشة الآيات والفلو
              </button>
              {/* Group Filter Tabs — Architectural Hairline */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSelectedVerseGroup('all')}
                  className={`h-7 px-3 rounded-lg border text-[10.5px] font-alexandria cursor-pointer transition-colors ${
                    selectedVerseGroup === 'all'
                      ? 'bg-[#1A1917] border-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:border-[#C5A572] dark:text-[#141311] font-semibold'
                      : 'bg-[#FFFFFF] dark:bg-[#191816] border-[#E5E1D8] dark:border-[#2C2A26] text-[#686259] dark:text-[#A69E91] hover:border-[#8B6F47]'
                  }`}
                >
                  الكل ({allVerseItems.length})
                </button>
                {verseGroupNumbers.map((num) => {
                  const cnt = allVerseItems.filter((v) => v.groupNumber === num).length;
                  const active = selectedVerseGroup === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setSelectedVerseGroup(num)}
                      className={`h-7 px-3 rounded-lg border text-[10.5px] font-alexandria cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1A1917] border-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:border-[#C5A572] dark:text-[#141311] font-semibold'
                          : 'bg-[#FFFFFF] dark:bg-[#191816] border-[#E5E1D8] dark:border-[#2C2A26] text-[#686259] dark:text-[#A69E91] hover:border-[#8B6F47]'
                      }`}
                    >
                      مجموعة {num} ({cnt})
                    </button>
                  );
                })}
              </div>

              {verseToast && (
                <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-lg bg-[#1A1917] text-[#FAF9F6] dark:bg-[#F3EFE7] dark:text-[#141311] border border-[#2E2A25] text-[11px] font-alexandria font-semibold shadow-lg pointer-events-none">
                  {verseToast}
                </div>
              )}

              {filteredVerses.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-6 space-y-2">
                  <p className="text-xs font-alexandria text-[#686259] dark:text-[#A69E91]">
                    {allVerseItems.length === 0
                      ? 'مكتبة الآيات فارغة حالياً — يمكنك إضافة آية جديدة'
                      : 'لا توجد آيات مطابقة للبحث الحالي'}
                  </p>
                  {allVerseItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setOnlyFavorites(false);
                        setSelectedVerseGroup('all');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311] text-[11px] font-alexandria font-semibold cursor-pointer"
                    >
                      عرض جميع الآيات
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredVerses.map((verse) => {
                    const meta = resolveVerseMeta(verse);
                    const isLongVerse = verse.text.length > 105;
                    const isActiveCard = activeAudioVerseId === verse.id;
                    const isCardPlaying = isActiveCard && isVersePlaying;
                    const activeReciter = VERSE_RECITERS[reciterIndex % VERSE_RECITERS.length];

                    return (
                      <div
                        key={verse.id}
                        onClick={(e) => handleVerseCardClick(e, verse)}
                        className={`rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border transition-colors shadow-[0_1px_2px_rgba(22,21,19,0.03)] px-6 py-4 sm:px-7 sm:py-5 flex flex-col justify-between gap-2 cursor-pointer select-none ${
                          isLongVerse
                            ? 'md:col-span-2 min-h-[200px] sm:min-h-[220px]'
                            : 'md:aspect-[6/2.7] min-h-[180px]'
                        } ${
                          isCardPlaying
                            ? 'border-[#8B6F47] dark:border-[#C5A572] ring-1 ring-[#8B6F47]/20 dark:ring-[#C5A572]/25'
                            : 'border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#C5A572]/60'
                        }`}
                      >
                        {/* Band 1: Top Center Calligraphic Bismillah with Kashida */}
                        <BismillahCalligraphy />

                        {/* Band 2: Center Ayah Text or Uploaded Image Flanked by Ornate Rosette Brackets */}
                        <div className="flex flex-col items-center justify-center gap-2 my-auto py-1 text-[#161513] dark:text-[#F3EFE7]">
                          {verse.imageUrl && (
                            <img
                              src={verse.imageUrl}
                              alt={meta.surahName}
                              draggable={false}
                              className="max-h-28 max-w-full rounded-lg object-contain"
                            />
                          )}
                          {verse.text && (
                            <div className="flex items-center justify-center gap-2.5 sm:gap-3.5">
                              <AyahBracketOrnament side="right" className="w-5 h-10 sm:w-6 sm:h-11 shrink-0 text-[#8B6F47] dark:text-[#C5A572]" />
                              <p
                                dir="rtl"
                                className={`font-quran text-center leading-[2.25] select-text ${
                                  isLongVerse
                                    ? 'text-[20px] sm:text-[24px]'
                                    : 'text-[22px] sm:text-[27px]'
                                }`}
                              >
                                {verse.text}
                              </p>
                              <AyahBracketOrnament side="left" className="w-5 h-10 sm:w-6 sm:h-11 shrink-0 text-[#8B6F47] dark:text-[#C5A572]" />
                            </div>
                          )}
                        </div>

                        {/* Band 3: Audio Controls + Open in Madinah Quran Button & Surah Name + Rosette */}
                        <div className="flex items-end justify-between gap-2 pt-1.5 border-t border-[#EFECE5] dark:border-[#25221E]">
                          {/* Bottom-Right: Audio Controls + Direct Open in Quran Button */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {/* 1. بدء الاستماع */}
                            <button
                              type="button"
                              onClick={() => handleVerseAudioAction(verse, 'play')}
                              title={isCardPlaying && versePlayMode === 'play' ? 'إيقاف الاستماع' : 'بدء الاستماع'}
                              aria-label="بدء الاستماع"
                              className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                                isCardPlaying && versePlayMode === 'play'
                                  ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
                                  : 'text-[#3B3834] dark:text-[#D5CEC2] hover:bg-[#F3F1EC] dark:hover:bg-[#26231F]'
                              }`}
                            >
                              {isCardPlaying && versePlayMode === 'play' ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current" />
                              )}
                            </button>

                            {/* 2. تكرار نفس الآية */}
                            <button
                              type="button"
                              onClick={() => handleVerseAudioAction(verse, 'repeat')}
                              title="تكرار الآية"
                              aria-label="تكرار الآية"
                              className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                                isCardPlaying && versePlayMode === 'repeat'
                                  ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
                                  : 'text-[#3B3834] dark:text-[#D5CEC2] hover:bg-[#F3F1EC] dark:hover:bg-[#26231F]'
                              }`}
                            >
                              <Repeat className="w-3.5 h-3.5" />
                            </button>

                            {/* 3. تكرار بتنوع البطائق */}
                            <button
                              type="button"
                              onClick={() => handleVerseAudioAction(verse, 'shuffle_cards')}
                              title="تكرار بتنوع البطائق"
                              aria-label="تكرار بتنوع البطائق"
                              className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                                isCardPlaying && versePlayMode === 'shuffle_cards'
                                  ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
                                  : 'text-[#3B3834] dark:text-[#D5CEC2] hover:bg-[#F3F1EC] dark:hover:bg-[#26231F]'
                              }`}
                            >
                              <Shuffle className="w-3.5 h-3.5" />
                            </button>

                            {/* 4. تكرار نفس الآية بقارئ مختلف كل مرة */}
                            <button
                              type="button"
                              onClick={() => handleVerseAudioAction(verse, 'rotate_reciter')}
                              title="تكرار نفس الآية بقارئ مختلف"
                              aria-label="تكرار نفس الآية بقارئ مختلف"
                              className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                                isCardPlaying && versePlayMode === 'rotate_reciter'
                                  ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
                                  : 'text-[#3B3834] dark:text-[#D5CEC2] hover:bg-[#F3F1EC] dark:hover:bg-[#26231F]'
                              }`}
                            >
                              <ReciterSwapIcon className="w-4 h-4" />
                            </button>

                            {/* 5. Open this Ayah directly in the Madinah Quran reader */}
                            {onJumpToPage && (
                              <button
                                type="button"
                                onClick={() => void handleOpenVerseInQuran(verse)}
                                disabled={openingQuranVerseId === verse.id}
                                title={`فتح سورة ${meta.surahName} آية ${meta.ayahNumber} في المصحف`}
                                aria-label={`فتح في المصحف — ${meta.surahName}`}
                                className="h-7 px-2 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] hover:border-[#8B6F47] dark:hover:border-[#C5A572] hover:bg-[#EFECE5] dark:hover:bg-[#2D2923] flex items-center gap-1 text-[10px] font-alexandria font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {openingQuranVerseId === verse.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <BookOpen className="w-3 h-3" />
                                )}
                                <span>المصحف</span>
                              </button>
                            )}

                            {isCardPlaying && (
                              <span className="text-[10px] font-alexandria text-[#686259] dark:text-[#A69E91] px-1 truncate max-w-[110px]">
                                {activeReciter.name}
                              </span>
                            )}
                          </div>

                          {/* Bottom-Left: Surah Name + Rosette Ayah Number (also opens in Quran) */}
                          <button
                            type="button"
                            onClick={() => void handleOpenVerseInQuran(verse)}
                            title={`الانتقال إلى سورة ${meta.surahName} (${meta.ayahNumber}) في المصحف`}
                            className="flex items-center gap-1.5 text-[#161513] dark:text-[#EAE6DF] hover:text-[#8B6F47] dark:hover:text-[#C5A572] transition-colors select-none shrink-0 cursor-pointer bg-transparent border-0 p-0"
                          >
                            <span className="font-quran text-sm sm:text-base leading-none">
                              {meta.surahName}
                            </span>
                            <AyahNumberRosette number={meta.ayahNumber} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {librarySection === 'listen' && <ListeningPanel state={state} onUpdateState={onUpdateState} />}

          {/* ========================================================= */}
          {/* TAB 4: مجموعات (مثل التحصين + مجموعات الآيات والأدعية والورد) */}
          {/* ========================================================= */}
          {librarySection === 'groups' && (
            <div className="space-y-3 pb-16">
              {libraryCollections.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-6">
                  <p className="text-xs font-alexandria text-[#686259] dark:text-[#A69E91]">
                    المجموعات فارغة حالياً — يمكنك إضافة محتوى جديد
                  </p>
                </div>
              ) : (
                libraryCollections.map((col) => {
                const isOpen = hasActiveFilter ? true : !!openCollectionIds[col.id];

                return (
                  <section key={col.id} className="space-y-2">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setOpenCollectionIds((prev) => ({
                          ...prev,
                          [col.id]: !prev[col.id],
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setOpenCollectionIds((prev) => ({
                            ...prev,
                            [col.id]: !prev[col.id],
                          }));
                        }
                      }}
                      className="w-full rounded-xl px-4 py-3 bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#161513] dark:text-[#F3EFE7] flex items-center justify-between gap-3 cursor-pointer select-none hover:border-[#8B6F47]/55 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center shrink-0">
                          {col.kind === 'fortification' ? (
                            <Shield className="w-4 h-4" />
                          ) : col.kind === 'verses' ? (
                            <BookOpenText className="w-4 h-4" />
                          ) : col.kind === 'dhikr' ? (
                            <MisbahaTabIcon className="w-4 h-4" />
                          ) : (
                            <FolderOpen className="w-4 h-4" />
                          )}
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-xs sm:text-sm font-bold font-alexandria truncate">
                              {col.title}
                            </h2>
                            <span className="text-[10px] font-alexandria text-[#8B6F47] dark:text-[#C5A572] shrink-0">
                              · {col.badge}
                            </span>
                            <span className="text-[10.5px] font-mono tabular-nums text-[#686259] dark:text-[#A69E91] shrink-0">
                              ({col.items.length})
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[#686259] dark:text-[#A69E91] truncate mt-0.5">
                            {col.subtitle}
                          </p>
                        </div>
                      </div>

                      <span className="w-7 h-7 rounded-md bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#686259] dark:text-[#A69E91] flex items-center justify-center shrink-0">
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </div>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pr-3 sm:pr-5 pt-1 pb-2">
                            {col.items.map((entry) => (
                              <div
                                key={entry.id}
                                className="rounded-xl p-3.5 bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] flex flex-col justify-between gap-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold font-alexandria text-[#161513] dark:text-[#F3EFE7] truncate">
                                    {entry.title}
                                  </span>
                                  {entry.meta && (
                                    <span className="text-[10px] font-alexandria text-[#686259] dark:text-[#A69E91] shrink-0">
                                      {entry.meta}
                                    </span>
                                  )}
                                </div>

                                <p
                                  className={`text-xs leading-relaxed text-[#161513]/90 dark:text-[#EAE6DF] bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#EFECE5] dark:border-[#2C2A26] rounded-lg p-2.5 select-text ${
                                    col.kind === 'verses' || entry.meta === 'آيات التحصين'
                                      ? 'font-quran text-sm leading-loose'
                                      : ''
                                  }`}
                                >
                                  {entry.text}
                                </p>

                                <div className="flex items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1">
                                    {entry.rawDhikr ? (
                                      <button
                                        type="button"
                                        onClick={() => handleIncrementDhikr(entry.rawDhikr!, 1)}
                                        className="h-7 px-2.5 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-mono font-semibold cursor-pointer hover:border-[#8B6F47]"
                                      >
                                        +1 ({dhikrCounts[entry.rawDhikr.id] || 0})
                                      </button>
                                    ) : entry.rawVerse ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleReciteVerse(entry.rawVerse!)}
                                          className="h-7 px-2.5 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold cursor-pointer hover:border-[#8B6F47]"
                                        >
                                          قرأتُها
                                        </button>
                                        {onJumpToPage && (
                                          <button
                                            type="button"
                                            onClick={() => void handleOpenVerseInQuran(entry.rawVerse!)}
                                            className="h-7 px-2 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer hover:border-[#8B6F47]"
                                          >
                                            <BookOpen className="w-3 h-3" />
                                            <span>المصحف</span>
                                          </button>
                                        )}
                                      </>
                                    ) : entry.rawDua ? (
                                      <button
                                        type="button"
                                        onClick={() => handleReciteDua(entry.rawDua!)}
                                        className="h-7 px-2.5 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold cursor-pointer hover:border-[#8B6F47]"
                                      >
                                        دعوتُ ({entry.rawDua.reciteCount || 0})
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopyText(entry.id, entry.title, entry.text)
                                        }
                                        className="h-7 px-2.5 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#161513] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold cursor-pointer hover:border-[#8B6F47]"
                                      >
                                        تحصين
                                      </button>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyText(entry.id, entry.title, entry.text)
                                    }
                                    className="h-7 px-2 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FAF9F6] dark:bg-[#24211D] text-[#686259] dark:text-[#A69E91] text-[10px] flex items-center gap-1 cursor-pointer hover:text-[#161513]"
                                  >
                                    {copiedId === entry.id ? (
                                      <Check className="w-3 h-3 text-[#1F4E37] dark:text-[#5FB387]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                );
              })
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Left Vertical Library Rail (30px width) — tabs, search, view modes, typography & add actions */}
      <PageRail label="أدوات محفوظ" className="py-1.5 px-0.5">
        {/* Core library tools — slightly larger, set apart by a thin line */}
        <div className="flex flex-col items-center gap-1.5 w-full px-0.5 pb-1.5 mb-1.5 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
          {(
            [
              {
                id: 'reciters',
                label: 'القرّاء والتلاوة',
                icon: <Volume2 className="w-4 h-4" />,
                active: showFlowReciterSettings,
                onClick: () => {
                  setLibrarySection('ayah_flow');
                  setShowFlowReciterSettings((v) => (librarySection === 'ayah_flow' ? !v : true));
                },
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={t.onClick}
              data-tip={t.label}
              aria-label={t.label}
              aria-pressed={t.active}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                t.active
                  ? 'bg-[#964112] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]'
                  : 'bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572]'
              }`}
            >
              {t.icon}
            </button>
          ))}
        </div>
        {/* Top: Library Section Tabs */}
        <div className="flex flex-col items-center gap-1 w-full px-0.5">
          {libraryTabs.map((tab) => {
            const isActive = librarySection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setLibrarySection(tab.id);
                  setShowFlowReciterSettings(false);
                }}
                data-tip={tab.label}
                aria-label={tab.label}
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] hover:text-[#161513] dark:hover:text-[#F3EFE7]'
                }`}
              >
                {tab.icon}
              </button>
            );
          })}

          <div className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] my-0.5" />

          {/* Search Popover Toggle */}
          <button
            type="button"
            onClick={() => setShowSearchPopover((v) => !v)}
            data-tip="بحث في محفوظ"
            aria-label="بحث في محفوظ"
            className={`relative w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              showSearchPopover || searchQuery.trim()
                ? 'bg-[#964112]/12 text-[#964112] dark:text-[#D48A5A]'
                : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
            }`}
          >
            <Search className="w-3 h-3" />
            {searchQuery.trim() && (
              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#964112]" />
            )}
          </button>

          {/* Favorites Toggle */}
          {librarySection !== 'groups' && (
            <button
              type="button"
              onClick={() => {
                if (librarySection === 'ayah_flow') {
                  setLibrarySection('verses');
                  setShowFlowReciterSettings(false);
                  setOnlyFavorites(true);
                } else {
                  setOnlyFavorites((v) => !v);
                }
              }}
              data-tip={onlyFavorites ? 'إظهار الكل' : 'المفضلة فقط'}
              aria-label={onlyFavorites ? 'إظهار الكل' : 'المفضلة فقط'}
              className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                onlyFavorites && librarySection !== 'ayah_flow'
                  ? 'bg-[#964112]/12 text-[#964112] dark:text-[#D48A5A]'
                  : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
              }`}
            >
              <Heart
                className={`w-3 h-3 ${
                  onlyFavorites && librarySection !== 'ayah_flow' ? 'fill-current' : ''
                }`}
              />
            </button>
          )}

        </div>

        {/* Middle: Contextual View Modes (Duas) */}
        {librarySection === 'duas' && (
          <div className="flex flex-col items-center gap-1 w-full px-0">
            <div className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] mb-0.5" />
            {(
              [
                { id: 'explore', label: 'استعراض حر', icon: <BookHeart className="w-3 h-3" /> },
                { id: 'groups', label: 'حسب التصنيف', icon: <FolderOpen className="w-3 h-3" /> },
                { id: 'grid', label: 'شبكة البطاقات', icon: <LayoutGrid className="w-3 h-3" /> },
                { id: 'reader', label: 'وضع القراءة', icon: <BookOpenText className="w-3 h-3" /> },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                data-tip={mode.label}
                aria-label={mode.label}
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === mode.id
                    ? 'bg-[#EFECE5] dark:bg-[#24211D] text-[#964112] dark:text-[#C5A572]'
                    : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5]/70 dark:hover:bg-[#24211D]/70'
                }`}
              >
                {mode.icon}
              </button>
            ))}

            {viewMode === 'explore' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsExplorePaused((p) => !p)}
                  data-tip={isExplorePaused ? 'استئناف الحركة' : 'إيقاف الحركة'}
                  aria-label={isExplorePaused ? 'استئناف الحركة' : 'إيقاف الحركة'}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
                >
                  {isExplorePaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setExploreSeed((s) => s + 1)}
                  data-tip="ترتيب عشوائي"
                  aria-label="ترتيب عشوائي"
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" />
                </button>
              </>
            )}

            {viewMode === 'groups' && (
              <button
                type="button"
                onClick={() => (anyGroupOpen ? collapseAllGroups() : expandAllGroups())}
                data-tip={anyGroupOpen ? 'طي جميع المجموعات' : 'فتح جميع المجموعات'}
                aria-label={anyGroupOpen ? 'طي جميع المجموعات' : 'فتح جميع المجموعات'}
                className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
              >
                {anyGroupOpen ? (
                  <ChevronsDownUp className="w-3 h-3" />
                ) : (
                  <ChevronsUpDown className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Middle: Contextual Tools (Ayah Flow — آية فلو) */}
        {librarySection === 'ayah_flow' && (
          <div className="flex flex-col items-center gap-1 w-full px-0">
            <div className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] mb-0.5" />
            <button
              type="button"
              onClick={() => flowCanvasRef.current?.togglePlayFullFlow()}
              data-tip={flowIsPlaying ? 'إيقاف التلاوة' : 'تشغيل التدفق بالكامل'}
              aria-label={flowIsPlaying ? 'إيقاف التلاوة' : 'تشغيل التدفق بالكامل'}
              className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                flowIsPlaying
                  ? 'bg-[#964112]/15 text-[#964112] dark:bg-[#C5A572]/20 dark:text-[#C5A572]'
                  : 'text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
              }`}
            >
              {flowIsPlaying ? (
                <Square className="w-2.5 h-2.5 fill-current" />
              ) : (
                <Play className="w-3 h-3 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => flowCanvasRef.current?.addGroupBranch()}
              data-tip="إضافة مجموعة آيات متفرعة"
              aria-label="إضافة مجموعة آيات متفرعة"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
            >
              <GitBranchPlus className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => flowCanvasRef.current?.addHisnPath()}
              data-tip="مسار التحصين"
              aria-label="إضافة مسار التحصين"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#5E7A66] dark:text-[#A9C4B0] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
            >
              <ShieldCheck className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => flowCanvasRef.current?.autoArrange()}
              data-tip="ترتيب الشجرة تلقائياً"
              aria-label="ترتيب الشجرة تلقائياً"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
            >
              <Network className="w-3 h-3" />
            </button>

            <div className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] my-0.5" />

            <button
              type="button"
              onClick={() => flowCanvasRef.current?.zoomIn()}
              data-tip="تكبير"
              aria-label="تكبير"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
            >
              <ZoomIn className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => flowCanvasRef.current?.zoomOut()}
              data-tip="تصغير"
              aria-label="تصغير"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
            >
              <ZoomOut className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => flowCanvasRef.current?.resetView()}
              data-tip="توسيط الشجرة"
              aria-label="توسيط الشجرة"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Bottom: Style Settings & Add Item */}
        <div className="flex flex-col items-center gap-1 w-full px-0">
          <div className="w-4 h-px bg-[#E5E1D8] dark:bg-[#2C2A26] mb-0.5" />
          <button
            type="button"
            onClick={() => setShowStylePopup(true)}
            data-tip="إعدادات المظهر والخط"
            aria-label="إعدادات المظهر والخط"
            className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] dark:text-[#A69E91] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer"
          >
            <PencilEditIcon className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (librarySection === 'dhikr') setShowAddDhikrModal(true);
              else if (librarySection === 'verses') setShowAddVerseModal(true);
              else if (librarySection === 'ayah_flow') flowCanvasRef.current?.addGroupBranch();
              else openAddForGroup();
            }}
            data-tip={
              librarySection === 'dhikr'
                ? 'إضافة ورد جديد'
                : librarySection === 'verses'
                ? 'إضافة آية جديدة'
                : librarySection === 'ayah_flow'
                ? 'تفريع مجموعة آيات جديدة'
                : 'إضافة دعاء جديد'
            }
            aria-label="إضافة إلى محفوظ"
            className="w-6 h-6 rounded-md flex items-center justify-center bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Anchored Search Popover */}
        {showSearchPopover && (
          <div className="fixed left-[46px] top-10 z-50 w-64 sm:w-72 rounded-xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-3 space-y-2 text-right">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-alexandria font-bold text-[#161513] dark:text-[#F3EFE7]">
                بحث ({activeSectionCountLabel})
              </span>
              <button
                type="button"
                onClick={() => setShowSearchPopover(false)}
                className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8A8275] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث في النصوص أو العناوين..."
                className="w-full h-8 pr-8 pl-7 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs text-[#161513] dark:text-[#F3EFE7] focus:outline-none focus:border-[#964112]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-[#8A8275] hover:text-[#161513] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}
      </PageRail>

      {/* Dual-Page Spread Modal */}
      {spreadModalItem && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/55 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => setSpreadModalItem(null)}
        >
          <div
            className="w-full max-w-4xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-md border border-[#E5E1D8] dark:border-[#302D28] bg-[#FFFFFF] dark:bg-[#201D1A] text-[#8B6F47] dark:text-[#C5A572] text-[10px] font-alexandria font-semibold truncate">
                  {spreadModalItem.dua.category || 'محفوظ'}
                </span>
                <span className="text-[11px] font-alexandria font-bold text-[#161513] dark:text-[#F3EFE7] truncate">
                  {spreadModalItem.dua.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSpreadModalItem(null)}
                className="w-7 h-7 rounded-lg bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#161513] dark:text-[#F3EFE7] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="max-w-3xl mx-auto">
              <FramedDuaCard
                dua={spreadModalItem.dua}
                prefs={prefs}
                overrideFrame={spreadModalItem.frameKey}
                overrideBackground={spreadModalItem.bgToken}
                displayMode="spread"
                isCopied={copiedId === spreadModalItem.dua.id}
                isDark={isDarkTheme}
                lightAngleDeg={pbrLightAngleDeg}
                onRecite={handleReciteDua}
                onCopy={handleCopyDua}
                onToggleFavorite={handleToggleFavorite}
                onDelete={handleDeleteDua}
              />
            </div>
          </div>
        </div>
      )}

      {/* Add Custom Dua Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-2xl p-5 shadow-2xl space-y-3 text-[#161513] dark:text-[#F3EFE7]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-alexandria">إضافة دعاء جديد إلى محفوظ</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-7 h-7 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28]">
              <button
                type="button"
                onClick={() => setNewDuaMode('text')}
                className={`h-8 rounded-md text-xs font-alexandria font-semibold cursor-pointer transition-colors ${
                  newDuaMode === 'text'
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91]'
                }`}
              >
                إضافة نصاً
              </button>
              <button
                type="button"
                onClick={() => setNewDuaMode('image')}
                className={`h-8 rounded-md text-xs font-alexandria font-semibold cursor-pointer transition-colors ${
                  newDuaMode === 'image'
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91]'
                }`}
              >
                إضافة صورة
              </button>
            </div>

            <form onSubmit={handleCreateDua} className="space-y-2.5">
              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  عنوان الدعاء {newDuaMode === 'image' ? '(اختياري)' : ''}
                </label>
                <input
                  type="text"
                  required={newDuaMode === 'text'}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: دعاء التيسير والبركة"
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47]"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  المجموعة
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47]"
                >
                  {allCategoryNames.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {newDuaMode === 'image' && (
                <div className="space-y-2">
                  <label className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg border border-dashed border-[#D2CCC0] dark:border-[#3A352E] bg-[#FAF9F6] dark:bg-[#201D1A] cursor-pointer hover:border-[#8B6F47]">
                    <ImagePlus className="w-5 h-5 text-[#686259] dark:text-[#A69E91]" />
                    <span className="text-[11px] font-alexandria font-semibold">
                      {newDuaImage ? 'تغيير صورة الدعاء' : 'اختيار صورة من الجهاز'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleModalImagePick(e.target.files?.[0], setNewDuaImage);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {newDuaImage && (
                    <div className="relative rounded-lg overflow-hidden bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] p-1.5 flex justify-center">
                      <img src={newDuaImage} alt="معاينة الدعاء" className="max-h-36 rounded-md object-contain" />
                      <button
                        type="button"
                        onClick={() => setNewDuaImage('')}
                        className="absolute top-2 left-2 w-6 h-6 rounded-md bg-[#1A1917]/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  نص الدعاء {newDuaMode === 'image' ? '(اختياري)' : ''}
                </label>
                <textarea
                  required={newDuaMode === 'text'}
                  rows={newDuaMode === 'image' ? 2 : 5}
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  placeholder="اكتب نص الدعاء هنا..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47] resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] font-alexandria font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>حفظ في محفوظ</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Dhikr Modal */}
      {showAddDhikrModal && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowAddDhikrModal(false)}
        >
          <div
            className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-2xl p-5 shadow-2xl space-y-3 text-[#161513] dark:text-[#F3EFE7]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-alexandria">إضافة ذكر جديد</h2>
              <button
                type="button"
                onClick={() => setShowAddDhikrModal(false)}
                className="w-7 h-7 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28]">
              <button
                type="button"
                onClick={() => setNewDhikrMode('text')}
                className={`h-8 rounded-md text-xs font-alexandria font-semibold cursor-pointer transition-colors ${
                  newDhikrMode === 'text'
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91]'
                }`}
              >
                إضافة نصاً
              </button>
              <button
                type="button"
                onClick={() => setNewDhikrMode('image')}
                className={`h-8 rounded-md text-xs font-alexandria font-semibold cursor-pointer transition-colors ${
                  newDhikrMode === 'image'
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91]'
                }`}
              >
                إضافة صورة
              </button>
            </div>

            <form onSubmit={handleCreateDhikr} className="space-y-2.5">
              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  العنوان المختصر {newDhikrMode === 'image' ? '(اختياري)' : ''}
                </label>
                <input
                  type="text"
                  required={newDhikrMode === 'text'}
                  value={newDhikrShort}
                  onChange={(e) => setNewDhikrShort(e.target.value)}
                  placeholder="مثال: الاستغفار أو التهليل"
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47]"
                />
              </div>

              {newDhikrMode === 'image' && (
                <div className="space-y-2">
                  <label className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg border border-dashed border-[#D2CCC0] dark:border-[#3A352E] bg-[#FAF9F6] dark:bg-[#201D1A] cursor-pointer hover:border-[#8B6F47]">
                    <ImagePlus className="w-5 h-5 text-[#686259] dark:text-[#A69E91]" />
                    <span className="text-[11px] font-alexandria font-semibold">
                      {newDhikrImage ? 'تغيير صورة الذكر' : 'اختيار صورة من الجهاز'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleModalImagePick(e.target.files?.[0], setNewDhikrImage);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {newDhikrImage && (
                    <div className="relative rounded-lg overflow-hidden bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] p-1.5 flex justify-center">
                      <img src={newDhikrImage} alt="معاينة الذكر" className="max-h-36 rounded-md object-contain" />
                      <button
                        type="button"
                        onClick={() => setNewDhikrImage('')}
                        className="absolute top-2 left-2 w-6 h-6 rounded-md bg-[#1A1917]/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  صيغة الذكر {newDhikrMode === 'image' ? '(اختياري)' : ''}
                </label>
                <textarea
                  required={newDhikrMode === 'text'}
                  rows={newDhikrMode === 'image' ? 2 : 3}
                  value={newDhikrText}
                  onChange={(e) => setNewDhikrText(e.target.value)}
                  placeholder="اكتب صيغة الذكر..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47] resize-none"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  التفاصيل / الفضل (اختياري)
                </label>
                <input
                  type="text"
                  value={newDhikrDetail}
                  onChange={(e) => setNewDhikrDetail(e.target.value)}
                  placeholder="مثال: صباحاً ومساءً · سيد الاستغفار أو فضل الذكر"
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47]"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  عدد التكرار المستهدف
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={newDhikrRepeat}
                  onChange={(e) => setNewDhikrRepeat(Number(e.target.value) || 100)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs font-mono focus:outline-none focus:border-[#8B6F47]"
                />
              </div>

              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] font-alexandria font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>إضافة الذكر</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Verse Modal */}
      {showAddVerseModal && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowAddVerseModal(false)}
        >
          <div
            className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-2xl p-5 shadow-2xl space-y-3 text-[#161513] dark:text-[#F3EFE7]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-alexandria">إضافة آية إلى محفوظ</h2>
              <button
                type="button"
                onClick={() => setShowAddVerseModal(false)}
                className="w-7 h-7 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28]">
              <button
                type="button"
                onClick={() => setNewVerseMode('text')}
                className={`h-8 rounded-md text-xs font-alexandria font-semibold cursor-pointer transition-colors ${
                  newVerseMode === 'text'
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91]'
                }`}
              >
                إضافة نصاً
              </button>
              <button
                type="button"
                onClick={() => setNewVerseMode('image')}
                className={`h-8 rounded-md text-xs font-alexandria font-semibold cursor-pointer transition-colors ${
                  newVerseMode === 'image'
                    ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311]'
                    : 'text-[#686259] dark:text-[#A69E91]'
                }`}
              >
                إضافة صورة
              </button>
            </div>

            <form onSubmit={handleCreateVerse} className="space-y-2.5">
              {/* Surah + Ayah Linkage (Required for Quran page jump & audio) */}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                    السورة (لربطها بالمصحف)
                  </label>
                  <select
                    value={newVerseSurahNum}
                    onChange={(e) => {
                      const sNum = Number(e.target.value) || 1;
                      setNewVerseSurahNum(sNum);
                      const found = SURAHS_META.find((s) => s.number === sNum);
                      if (found && newVerseAyahNum > found.versesCount) {
                        setNewVerseAyahNum(1);
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47]"
                  >
                    {SURAHS_META.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                    رقم الآية
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={SURAHS_META.find((s) => s.number === newVerseSurahNum)?.versesCount || 286}
                    value={newVerseAyahNum}
                    onChange={(e) => setNewVerseAyahNum(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs font-mono focus:outline-none focus:border-[#8B6F47]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                    رقم المجموعة
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newVerseGroup}
                    onChange={(e) => setNewVerseGroup(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs font-mono focus:outline-none focus:border-[#8B6F47]"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                    مرجع مخصص (اختياري)
                  </label>
                  <input
                    type="text"
                    value={newVerseRef}
                    onChange={(e) => setNewVerseRef(e.target.value)}
                    placeholder={`${SURAHS_META.find((s) => s.number === newVerseSurahNum)?.name || 'الفاتحة'}: ${newVerseAyahNum}`}
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#8B6F47]"
                  />
                </div>
              </div>

              {newVerseMode === 'image' && (
                <div className="space-y-2">
                  <label className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg border border-dashed border-[#D2CCC0] dark:border-[#3A352E] bg-[#FAF9F6] dark:bg-[#201D1A] cursor-pointer hover:border-[#8B6F47]">
                    <ImagePlus className="w-5 h-5 text-[#686259] dark:text-[#A69E91]" />
                    <span className="text-[11px] font-alexandria font-semibold">
                      {newVerseImage ? 'تغيير صورة الآية' : 'اختيار صورة الآية من الجهاز'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleModalImagePick(e.target.files?.[0], setNewVerseImage);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {newVerseImage && (
                    <div className="relative rounded-lg overflow-hidden bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] p-1.5 flex justify-center">
                      <img src={newVerseImage} alt="معاينة الآية" className="max-h-36 rounded-md object-contain" />
                      <button
                        type="button"
                        onClick={() => setNewVerseImage('')}
                        className="absolute top-2 left-2 w-6 h-6 rounded-md bg-[#1A1917]/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-[10.5px] font-medium text-[#686259] dark:text-[#A69E91] block mb-1">
                  النص القرآني {newVerseMode === 'image' ? '(اختياري)' : ''}
                </label>
                <textarea
                  required={newVerseMode === 'text'}
                  rows={newVerseMode === 'image' ? 2 : 4}
                  value={newVerseText}
                  onChange={(e) => setNewVerseText(e.target.value)}
                  placeholder="اكتب الآية هنا..."
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs font-quran focus:outline-none focus:border-[#8B6F47] resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] font-alexandria font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>حفظ الآية</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Style & Settings Popup */}
      {showStylePopup && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-[2px] flex items-start justify-center pt-10 sm:pt-14 pb-6 px-3 overflow-y-auto"
          onClick={() => setShowStylePopup(false)}
        >
          <div
            className="w-full max-w-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-2xl p-5 shadow-2xl space-y-3 text-[#161513] dark:text-[#F3EFE7] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center">
                  <PencilEditIcon className="w-3.5 h-3.5" />
                </span>
                <h2 className="text-xs sm:text-sm font-bold font-alexandria">
                  إعدادات المظهر والخط
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  title="استعادة الافتراضي"
                  onClick={() => {
                    updatePrefs(DEFAULT_DUA_PREFERENCES);
                    setMultiBgMode(true);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#686259] dark:text-[#A69E91] text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer hover:text-[#161513]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>افتراضي</span>
                </button>
                <button
                  type="button"
                  aria-label="إغلاق القائمة"
                  onClick={() => setShowStylePopup(false)}
                  className="w-7 h-7 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#302D28] text-[#161513] dark:text-[#F3EFE7] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2C2A26] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 text-[10.5px] font-alexandria font-semibold text-[#161513] dark:text-[#F3EFE7]">
                  <Palette className="w-3.5 h-3.5 text-[#8B6F47] dark:text-[#C5A572]" />
                  <span>خلفية البطاقات</span>
                  <span className="text-[9.5px] font-mono opacity-65 tabular-nums">
                    ({activeBgTokens.length})
                  </span>
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMultiBgMode((m) => !m)}
                    className={`h-6 px-2.5 rounded-md border text-[9.5px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      multiBgMode
                        ? 'bg-[#1A1917] border-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:border-[#C5A572] dark:text-[#141311]'
                        : 'bg-[#FFFFFF] dark:bg-[#191816] border-[#E5E1D8] dark:border-[#2C2A26] text-[#686259] dark:text-[#A69E91]'
                    }`}
                  >
                    <Check className={`w-2.5 h-2.5 ${multiBgMode ? 'opacity-100' : 'opacity-35'}`} />
                    <span>اختيار أكثر من خلفية</span>
                  </button>

                  <input
                    ref={bgUploadRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleUploadCardImages(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => bgUploadRef.current?.click()}
                    className="h-6 px-2.5 rounded-md bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#161513] dark:text-[#F3EFE7] text-[9.5px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer hover:border-[#8B6F47]"
                  >
                    <ImagePlus className="w-3 h-3" />
                    <span>صورة</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setMultiBgMode(true);
                    applyBgTokens(['frame:embroidery', 'frame:watercolor']);
                  }}
                  title="تناوب الإطارين"
                  className={`h-7 px-2.5 rounded-md border text-[10px] font-alexandria flex items-center gap-1 cursor-pointer transition-colors ${
                    activeBgTokens.length === 2 &&
                    activeBgTokens.includes('frame:embroidery') &&
                    activeBgTokens.includes('frame:watercolor')
                      ? 'bg-[#1A1917] border-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:border-[#C5A572] dark:text-[#141311] font-semibold'
                      : 'bg-[#FFFFFF] dark:bg-[#191816] border-[#E5E1D8] dark:border-[#2C2A26] text-[#686259] dark:text-[#A69E91]'
                  }`}
                >
                  <span>الخلفيتان</span>
                </button>

                {(['embroidery', 'watercolor'] as const).map((fkey) => {
                  const token = `frame:${fkey}`;
                  const active = activeBgTokens.includes(token);
                  return (
                    <button
                      key={token}
                      type="button"
                      onClick={() => handleSelectCardBackground(token)}
                      title={DUA_FRAME_BACKGROUNDS[fkey].label}
                      className={`relative w-7 h-7 rounded-md overflow-hidden cursor-pointer transition-all border ${
                        active
                          ? 'ring-2 ring-[#8B6F47] dark:ring-[#C5A572] border-transparent'
                          : 'border-[#E5E1D8] dark:border-[#302D28] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={DUA_FRAME_BACKGROUNDS[fkey].imageUrl}
                        alt={DUA_FRAME_BACKGROUNDS[fkey].label}
                        className="w-full h-full object-cover"
                      />
                      {active && (
                        <span className="absolute inset-0 bg-[#141311]/25 flex items-center justify-center">
                          <Check className="w-3 h-3 text-[#FFFFFF] drop-shadow" />
                        </span>
                      )}
                    </button>
                  );
                })}

                {activeBgTokens
                  .filter((t) => t.startsWith('image:'))
                  .map((imgToken, idx) => (
                    <button
                      key={`up_${idx}`}
                      type="button"
                      title="إزالة هذه الخلفية"
                      onClick={() => handleSelectCardBackground(imgToken)}
                      className="relative w-7 h-7 rounded-full overflow-hidden cursor-pointer ring-2 ring-[#49494A] dark:ring-[#F4F4F6] shadow-xs group"
                    >
                      <img
                        src={imgToken.slice('image:'.length)}
                        alt="خلفية مضافة"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-[#1C1B22]/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <X className="w-3 h-3 text-[#FFFFFF]" />
                      </span>
                    </button>
                  ))}

                <span className="w-px h-4 bg-[#DCDCE0] dark:bg-[#3A3747] mx-0.5" />

                {DUA_BG_SWATCHES.map((swatch) => {
                  const token = `color:${swatch.hex}`;
                  const isSelected = activeBgTokens.some(
                    (t) => t.toLowerCase() === token.toLowerCase()
                  );
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      title={swatch.label}
                      aria-label={swatch.label}
                      onClick={() => handleSelectCardBackground(token)}
                      style={{ backgroundColor: swatch.hex }}
                      className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-transform shadow-xs ${
                        isSelected
                          ? 'scale-115 ring-2 ring-[#49494A] dark:ring-[#F4F4F6]'
                          : 'hover:scale-105'
                      }`}
                    >
                      {isSelected && (
                        <Check
                          className="w-2.5 h-2.5"
                          style={{ color: getDuaInkColors(swatch.hex).textColor }}
                        />
                      )}
                    </button>
                  );
                })}

                <label
                  title="إضافة لون بطاقة مخصص"
                  className="relative w-6 h-5 rounded-full overflow-hidden cursor-pointer flex items-center justify-center bg-[#FFFFFF] dark:bg-[#1D1C24] shadow-xs hover:scale-105 transition-transform"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full"
                    style={{
                      background:
                        'conic-gradient(#E6E2F0, #E3ECF7, #E4EFEA, #EFE7D8, #EFE3E6, #E6E2F0)',
                    }}
                  />
                  <input
                    type="color"
                    aria-label="اختيار لون خلفية مخصص للبطاقة"
                    value={prefs.backgroundColor}
                    onChange={(e) => handleSelectCardBackground(`color:${e.target.value}`)}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                </label>
              </div>

              <AlphaOverlayControl
                compact
                label="نسيج ألفا متكرر لخلفية البطاقات (PBR نور وظل)"
                value={prefs.cardAlphaOverlay}
                onChange={(next) => updatePrefs({ cardAlphaOverlay: next })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#25242E] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-alexandria font-semibold text-[#49494A] dark:text-[#E6E2F0]">
                    لون خلفية الشاشة بالكامل
                  </span>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ canvasBackgroundColor: 'auto' })}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-alexandria cursor-pointer ${
                      !hasCustomCanvasBg
                        ? 'bg-[#E6E2F0] text-[#454448] font-bold'
                        : 'bg-[#FFFFFF] dark:bg-[#1D1C24] text-[#6A6A70] dark:text-[#C9C3D8]'
                    }`}
                  >
                    تلقائي
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {DUA_BG_SWATCHES.map((swatch) => {
                    const active =
                      hasCustomCanvasBg &&
                      customCanvasHex.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={`canvas_${swatch.id}`}
                        type="button"
                        title={swatch.label}
                        aria-label={`خلفية الصفحة ${swatch.label}`}
                        onClick={() => updatePrefs({ canvasBackgroundColor: swatch.hex })}
                        style={{ backgroundColor: swatch.hex }}
                        className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-transform shadow-xs ${
                          active
                            ? 'scale-115 ring-2 ring-[#49494A] dark:ring-[#F4F4F6]'
                            : 'hover:scale-105'
                        }`}
                      >
                        {active && (
                          <Check
                            className="w-2.5 h-2.5"
                            style={{ color: getDuaInkColors(swatch.hex).textColor }}
                          />
                        )}
                      </button>
                    );
                  })}

                  <label
                    title="لون مخصص للخلفية"
                    className="relative w-6 h-5 rounded-full overflow-hidden cursor-pointer flex items-center justify-center bg-[#FFFFFF] dark:bg-[#1D1C24] shadow-xs hover:scale-105 transition-transform"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{
                        background:
                          'conic-gradient(#141318, #E6E2F0, #E3ECF7, #E4EFEA, #EFE7D8, #141318)',
                      }}
                    />
                    <input
                      type="color"
                      aria-label="اختيار لون مخصص للخلفية"
                      value={customCanvasHex}
                      onChange={(e) => updatePrefs({ canvasBackgroundColor: e.target.value })}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>
                </div>

                <AlphaOverlayControl
                  compact
                  label="نسيج ألفا متكرر لخلفية الصفحة (PBR نور وظل)"
                  value={prefs.canvasAlphaOverlay}
                  onChange={(next) => updatePrefs({ canvasAlphaOverlay: next })}
                />
              </div>

              <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#25242E] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-alexandria font-semibold text-[#49494A] dark:text-[#E6E2F0]">
                    لون الخط
                  </span>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ fontColor: 'auto' })}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-alexandria cursor-pointer ${
                      !prefs.fontColor || prefs.fontColor === 'auto'
                        ? 'bg-[#E6E2F0] text-[#454448] font-bold'
                        : 'bg-[#FFFFFF] dark:bg-[#1D1C24] text-[#6A6A70] dark:text-[#C9C3D8]'
                    }`}
                  >
                    تلقائي
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {DUA_FONT_COLOR_SWATCHES.map((swatch) => {
                    const active =
                      prefs.fontColor &&
                      prefs.fontColor !== 'auto' &&
                      prefs.fontColor.toLowerCase() === swatch.hex.toLowerCase();
                    const isWhite = swatch.hex.toUpperCase() === '#FFFFFF';
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        title={swatch.label}
                        aria-label={`لون الخط ${swatch.label}`}
                        onClick={() => updatePrefs({ fontColor: swatch.hex })}
                        style={{ backgroundColor: swatch.hex }}
                        className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-transform shadow-xs ${
                          active
                            ? 'scale-115 ring-2 ring-[#49494A] dark:ring-[#F4F4F6]'
                            : 'hover:scale-105'
                        }`}
                      >
                        {active && (
                          <Check
                            className="w-2.5 h-2.5"
                            style={{ color: isWhite ? '#2D2C31' : '#FFFFFF' }}
                          />
                        )}
                      </button>
                    );
                  })}

                  <label
                    title="اختيار لون خط مخصص"
                    className="relative w-6 h-5 rounded-full overflow-hidden cursor-pointer flex items-center justify-center bg-[#FFFFFF] dark:bg-[#1D1C24] shadow-xs hover:scale-105 transition-transform"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{
                        background:
                          'conic-gradient(#2D2C31, #4C2868, #1E3A5F, #14532D, #6B2135, #78551B, #2D2C31)',
                      }}
                    />
                    <input
                      type="color"
                      aria-label="اختيار لون خط مخصص"
                      value={
                        prefs.fontColor && prefs.fontColor !== 'auto'
                          ? prefs.fontColor
                          : '#484544'
                      }
                      onChange={(e) => updatePrefs({ fontColor: e.target.value })}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#25242E] p-3 space-y-2">
              <span className="flex items-center gap-1 text-[10px] font-alexandria font-semibold text-[#49494A] dark:text-[#E6E2F0]">
                <Type className="w-3 h-3" />
                <span>الخط</span>
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {DUA_FONT_OPTIONS.map((font) => {
                  const isSelected = prefs.fontFamily === font.cssValue;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => updatePrefs({ fontFamily: font.cssValue })}
                      style={{ fontFamily: font.cssValue }}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#E6E2F0] text-[#454448] dark:bg-[#D5CFE3] dark:text-[#403E44] font-bold'
                          : 'bg-[#FFFFFF] dark:bg-[#1D1C24] text-[#49494A] dark:text-[#C9C3D8] hover:opacity-85'
                      }`}
                    >
                      {font.label}
                    </button>
                  );
                })}

                <DeviceFontMenu
                  selectedFontCss={prefs.fontFamily}
                  onSelectFont={(cssValue) => updatePrefs({ fontFamily: cssValue })}
                  isDark={isDark}
                  compactLabel="خطوط الجهاز"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#25242E] p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-alexandria font-semibold text-[#49494A] dark:text-[#E6E2F0] shrink-0">
                  الحجم
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="تصغير الخط"
                    onClick={() => updatePrefs({ fontSize: Math.max(10, prefs.fontSize - 1) })}
                    className="w-6 h-6 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] text-[#49494A] dark:text-[#F4F4F6] flex items-center justify-center cursor-pointer hover:opacity-80"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    aria-label="حجم الخط"
                    min={10}
                    max={34}
                    step={1}
                    value={prefs.fontSize}
                    onChange={(e) => updatePrefs({ fontSize: Number(e.target.value) })}
                    className="w-24 accent-[#454448] dark:accent-[#D5CFE3] cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="تكبير الخط"
                    onClick={() => updatePrefs({ fontSize: Math.min(34, prefs.fontSize + 1) })}
                    className="w-6 h-6 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] text-[#49494A] dark:text-[#F4F4F6] flex items-center justify-center cursor-pointer hover:opacity-80"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center font-mono font-bold text-[10px] tabular-nums text-[#49494A] dark:text-[#E6E2F0]">
                    {prefs.fontSize}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-alexandria font-semibold text-[#49494A] dark:text-[#E6E2F0] shrink-0">
                  عتامة الخط للخلفية
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    aria-label="عتامة الخط إلى الخلفية"
                    min={15}
                    max={95}
                    step={5}
                    value={Math.round((prefs.textDarkness ?? 0.7) * 100)}
                    onChange={(e) =>
                      updatePrefs({ textDarkness: Number(e.target.value) / 100 })
                    }
                    className="w-24 accent-[#454448] dark:accent-[#D5CFE3] cursor-pointer"
                  />
                  <span className="w-8 text-center font-mono font-bold text-[10px] tabular-nums text-[#49494A] dark:text-[#E6E2F0]">
                    {Math.round((prefs.textDarkness ?? 0.7) * 100)}%
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowStylePopup(false)}
              className="w-full h-9 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] font-alexandria font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>تم وإغلاق</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
