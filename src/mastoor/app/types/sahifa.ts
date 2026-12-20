export type SahifaViewMode = 'monthly' | 'weekly' | 'daily' | 'yearly' | 'books';

export type CoverMaterial = 'fawn' | 'leather' | 'obsidian' | 'damask' | 'rose' | 'linen';
export type PaperPattern = 'ruled' | 'dotted' | 'grid' | 'parchment' | 'blank';
export type PlanAccentColor = 'emerald' | 'amber' | 'terracotta' | 'slate' | 'plum' | 'teal';
export type JournalLayoutType = 'band_wrap' | 'trifold_wrap' | 'tab_buckle';
export type JournalSizeCode = 'A4' | 'A5' | 'A6' | 'A7' | 'M5';
export type JournalLeatherSkin =
  | 'croc_oxblood'
  | 'espresso_supple'
  | 'hornback_cognac'
  | 'croc_forest'
  | 'obsidian_wrinkled'
  | 'pony_cowhide'
  | 'pony_zebra'
  | 'pony_dalmatian'
  | 'croc_cowhide_split'
  | 'espresso_ribbon_charms'
  | 'croc_burgundy_pearls'
  | 'traveler_distressed_pen'
  | 'wrap_flap_laced_pen'
  | 'deckle_grimoire_strap'
  | 'crisscross_buffalo_wrap';

export interface BookTask {
  id: string;
  title: string;
  taskType: 'task' | 'khatma' | 'surah' | 'habit';
  dailyTarget?: string;
}

export interface BookPageEntry {
  dayIndex: number; // 1..durationDays
  dateIso: string;
  note: string;
  completedTaskIds: string[];
  mood?: string;
  photoDataUrl?: string;
}

export interface SahifaBook {
  id: string;
  name: string;
  subtitle: string;
  startDate: string; // YYYY-MM-DD
  durationDays: number;
  dailyHours: number;
  recurrence: 'daily' | 'weekly';
  coverMaterial: CoverMaterial;
  paperPattern: PaperPattern;
  accentColor: PlanAccentColor;
  journalLayout?: JournalLayoutType;
  journalSize?: JournalSizeCode;
  leatherSkin?: JournalLeatherSkin;
  sheetCount?: number;
  hashtags: string[];
  activeOnCalendar: boolean;
  tasks: BookTask[];
  pages: Record<number, BookPageEntry>; // keyed by dayIndex (1-based)
}

export interface PlacedSticker {
  id: string;
  stickerKey: string; // preset key or 'custom'
  label: string;
  customImageUrl?: string;
  monthKey: string; // YYYY-MM so stickers stick cleanly to their monthly spread (or 'global')
  xPct: number; // 0..90
  yPct: number; // 0..85
  sizePx: number; // 44..140
  rotationDeg: number; // -45..45
  locked: boolean;
}

export interface DailyTimeBlock {
  id: string;
  title: string;
  startHour: number; // 0..23.5
  durationHours: number; // 0.5..8
  kind: 'prayer' | 'busy' | 'available' | 'plan';
  bookId?: string;
  note?: string;
}

export interface DayQuickNote {
  dateIso: string;
  text: string;
  completedBlocks: string[];
  tahsinMorning?: boolean;
  tahsinEvening?: boolean;
}

export type StudioLightingPreset = 'noir' | 'morning' | 'golden' | 'evening';
export type RenderQualityPreset = 'edit' | 'high';
export type DeskWoodTone = 'walnut' | 'oak' | 'ash';
export type CameraProximityLevel = 1 | 2 | 3 | 4 | 5;

export type CameraPresetId =
  | 'overview'
  | 'topdown'
  | 'front'
  | 'board2d'
  | 'folio2d'
  | 'editorial'
  | 'deskRight'
  | 'deskLeft'
  | 'calendar'
  | 'notebook'
  | 'board'
  | 'shelves'
  | 'bookshelf'
  | 'lamp';
export type WallCardColor = 'cream' | 'sage' | 'sand' | 'blush' | 'lavender' | 'sky';
export type WallCardKind =
  | 'paper'
  | 'note'
  | 'notebook'
  | 'folder'
  | 'leather'
  | 'sticker'
  | 'photo'
  | 'tag';

export type BoardBrushType =
  | 'ink'
  | 'calligraphy'
  | 'pencil'
  | 'marker'
  | 'highlighter'
  | 'watercolor';

export interface WallBoardCard {
  id: string;
  title: string;
  body: string;
  color: WallCardColor;
  kind?: WallCardKind;
  stickerKey?: string;
  imageDataUrl?: string;
  textAlign?: 'right' | 'center' | 'left';
  textSize?: 'sm' | 'md' | 'lg';
  textStyle?: 'display' | 'editorial' | 'bold';
  x: number; // -1..1 normalized board X
  y: number; // -1..1 normalized board Y
  rotation: number; // radians, subtle tilt (-0.12..0.12)
  pinColor: 'brass' | 'crimson' | 'emerald' | 'obsidian';
  /** Wall board page index (1 = base corkboard, 2..5 = pull-down panels) */
  boardPage?: number;
}

export interface WallBoardThread {
  id: string;
  fromCardId: string;
  toCardId: string;
  color: string;
}

export interface WallBoardStroke {
  id: string;
  boardPage: number;
  color: string;
  width: number; // normalized in viewBox units (1..18)
  opacity: number; // 0.35 for highlighter, 0.95 for pen
  brush?: BoardBrushType;
  points: [number, number][]; // normalized board coords: x in [-1,1], y in [-1,1] (y=+1 top, y=-1 bottom)
}

export type StudioEphemeraHostType =
  | 'board'
  | 'desk'
  | 'binder_cover'
  | 'binder_page'
  | 'book_cover'
  | 'book_page';

export interface StudioEphemeraItem {
  id: string;
  assetId: string;
  label: string;
  hostType: StudioEphemeraHostType;
  /** Book ID when anchored to a soft-wrap leather journal cover or page */
  hostBookId?: string;
  /** 'left' | 'right' when anchored to a soft-wrap journal spread page */
  pageSide?: 'left' | 'right';
  /** Sheet number the item was stuck onto (optional; undefined = stays visible on top sheet) */
  sheetNumber?: number;
  /** Normalized surface coordinates (-1..1 on host surface; or world x/z on desk) */
  u: number;
  v: number;
  /** Scale multiplier (0.45..2.0) */
  scale: number;
  /** Rotation in radians around the host surface normal */
  rotation: number;
  /** Corner curl physics amplitude (0..1) */
  curlStrength: number;
  /** Pin attachment style when mounted on corkboard */
  pinStyle?: 'brass' | 'crimson' | 'emerald' | 'none';
  /** Per-black-screen inserted photo data URLs keyed by screen index (0..screenCount-1); null/omitted = empty black screen */
  slotPhotos: Record<number, string | null>;
  /** Optional Arabic note text written onto note cards, folders, or paper sheets */
  noteText?: string;
  /** Board page index (1..5) when anchored to the multi-page wall board */
  boardPage?: number;
  locked?: boolean;
}

export interface SahifaPreferences {
  theme: 'light' | 'dark';
  calendarPaper: PaperPattern;
  fontSize: 'sm' | 'md' | 'lg';
  city: string;
  showStickers: boolean;
  showPrayerBlocks: boolean;
  lightingPreset: StudioLightingPreset;
  renderQuality: RenderQualityPreset;
  deskWoodTone: DeskWoodTone;
  lampOn: boolean;
  magneticSnapEnabled: boolean;
  activeBoardPage?: number;
}

export type FolioSheetVariant = 'ruled_white' | 'cream_sheet' | 'lavender_card' | 'pistachio_card';
export type FolioClipKind = 'none' | 'paperclip' | 'binder';

export interface PaperFolioSheet {
  id: string;
  sectionId: string;
  variant: FolioSheetVariant;
  clip: FolioClipKind;
  /** Left position in % of folder width (can slightly overhang, e.g. -2..98) */
  xPct: number;
  /** Top position in % of folder height (can slightly overhang, e.g. -3..90) */
  yPct: number;
  /** Width in % of folder width */
  wPct: number;
  /** Min height in % of folder height */
  hPct: number;
  /** Subtle z-order */
  zIndex: number;
  body: string;
  author: string;
  role: string;
  source: string;
}

export interface PaperFolioSection {
  id: string;
  tabLabel: string;
  sectionCode: string;
  verticalTitle: string;
  footerText: string;
  leftBackingColor: string;
  rightBackingColor: string;
}

export interface PaperFolioState {
  activeSectionId: string;
  sections: PaperFolioSection[];
  sheets: PaperFolioSheet[];
}

export type WaraqFlowMode = 'story' | 'quran' | 'time';
export type WaraqPaperTrack = 'notebook' | 'binder';
export type WaraqQuranGroupUnit = 'twenty_pages' | 'juz' | 'long_surah' | 'medium_surah';
export type WaraqQuranTaskUnit = 'ayah' | 'short_surah';
export type WaraqLinkedItemKind = 'ephemera' | 'wall_card' | 'folio_sheet' | 'book_page';

export interface WaraqLinkedItemRef {
  id: string;
  kind: WaraqLinkedItemKind;
  refId: string;
  label?: string;
  sheetNumber?: number;
  pageSide?: 'left' | 'right';
  sectionId?: string;
}

export interface WaraqFlowTask {
  id: string;
  title: string;
  unitLabel?: string;
  quranUnit?: WaraqQuranTaskUnit;
  completed: boolean;
  notes?: string;
  linkedItems: WaraqLinkedItemRef[];
}

export interface WaraqFlowGroup {
  id: string;
  title: string;
  unitLabel?: string;
  quranUnit?: WaraqQuranGroupUnit;
  /** Notebook track: قسم من الدفتر (بوك مارك) */
  bookmarkLabel?: string;
  bookmarkColor?: string;
  startSheet?: number;
  endSheet?: number;
  /** File binder track: ملف أوراق (links to PaperFolioSection.id) */
  folioSectionId?: string;
  tasks: WaraqFlowTask[];
  linkedItems: WaraqLinkedItemRef[];
}

export interface WaraqFlowProject {
  id: string;
  title: string;
  subtitle?: string;
  mode: WaraqFlowMode;
  paperTrack: WaraqPaperTrack;
  /** Notebook track: bound journal id in state.books */
  bookId?: string;
  /** File binder track: bound to state.paperFolio */
  folioLinked?: boolean;
  groups: WaraqFlowGroup[];
  linkedItems: WaraqLinkedItemRef[];
  createdAt: string;
}

export interface WaraqFlowState {
  activeProjectId: string;
  projects: WaraqFlowProject[];
}

export interface SahifaState {
  books: SahifaBook[];
  deskBookIds: string[];
  stickers: PlacedSticker[];
  customStickerLibrary: { id: string; label: string; imageUrl: string }[];
  ephemeraItems: StudioEphemeraItem[];
  /** سلة المشهد: عناصر أُخرجت من المشهد ويمكن إرجاعها بمكانها */
  ephemeraBin?: StudioEphemeraItem[];
  dayNotes: Record<string, DayQuickNote>;
  dailyBlocks: Record<string, DailyTimeBlock[]>; // dateIso -> custom blocks (or 'default')
  wallCards: WallBoardCard[];
  wallThreads: WallBoardThread[];
  wallStrokes?: WallBoardStroke[];
  paperFolio?: PaperFolioState;
  waraqFlow?: WaraqFlowState;
  preferences: SahifaPreferences;
}
