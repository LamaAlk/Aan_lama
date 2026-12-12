export interface SurahMeta {
  number: number;
  name: string;
  ayahCount: number;
  startPage: number;
  endPage: number;
  revelationType: 'مكية' | 'مدنية';
  juz: number;
}

export interface AyahItem {
  number: number; // global ayah number 1..6236
  numberInSurah: number;
  surahNumber: number;
  surahName: string;
  text: string;
  juz: number;
  hizbQuarter: number;
  page: number;
}

export interface MushafPageData {
  pageNumber: number;
  juz: number;
  hizb: number;
  ayahs: AyahItem[];
}

export interface FavoritePassage {
  id: string;
  surahNumber: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  pageNumber: number;
  text: string;
  createdAt: number;
}

export interface ReadingStatsStore {
  /** Cumulative dwell seconds recorded per Mushaf page (1..604) */
  pageDwellSeconds: Record<number, number>;
  /** Pages marked as visited/read */
  visitedPages: number[];
  /** Last opened Mushaf page */
  lastPage: number;
}

export interface ReadingGoalEntry {
  id: string;
  type: 'added' | 'started' | 'page' | 'extended';
  label: string;
  pageNumber?: number;
  timestamp: number;
}

export interface ReadingGoal {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
  /** Auto-deduced estimated total duration in seconds */
  estimatedSeconds: number;
  createdAt: number;
  /** Timestamp recorded when user starts working on the goal */
  startedAt: number | null;
  /** Mushaf pages recorded within this goal */
  completedPages: number[];
  /** Dwell seconds logged while this goal is active & started */
  elapsedSeconds: number;
  /** Timestamped items recorded upon adding, starting, extending, or reading */
  entries: ReadingGoalEntry[];
}

export type ReadingMode = 'trace' | 'full';
export type ReadingTheme = 'paper' | 'mono' | 'dark';
export type PageLayoutMode = 'single' | 'double';

export type AppSection = 'quran' | 'sabhah' | 'dhikr' | 'kaleem';

export type DhikrCategoryId = 'morning' | 'evening' | 'quran_bookmarks' | 'sleep_prayer' | 'custom';

export interface DhikrItem {
  id: string;
  category: DhikrCategoryId;
  title: string;
  text: string;
  source: string;
  sourceKind: 'quran' | 'sunnah' | 'bookmark' | 'custom';
  virtue?: string;
  targetCount: number;
  pageNumber?: number;
  surahNumber?: number;
  surahName?: string;
  ayahNumber?: number;
  isCustom?: boolean;
}

export interface KaleemNote {
  id: string;
  title: string;
  body: string;
  linkedLabel?: string;
  linkedText?: string;
  linkedPageNumber?: number;
  createdAt: number;
}

export type DhikrCardKind = 'ayah' | 'dua' | 'note';

export interface DhikrFlowCard {
  id: string;
  kind: DhikrCardKind;
  title?: string;
  text: string;
  source?: string;
  virtue?: string;
  repetitions: number;
  surahNumber?: number;
  surahName?: string;
  ayahNumber?: number;
  ayahEnd?: number;
  isFullSurah?: boolean;
  startWordIdx?: number;
  stopWordIdx?: number;
  pageNumber?: number;
  isSyncedBookmark?: boolean;
}

export interface DhikrFlowFolder {
  id: string;
  title: string;
  x: number;
  y: number;
  parentId: string | null;
  isOpen: boolean;
  isSystemBookmarks?: boolean;
  items: DhikrFlowCard[];
}


