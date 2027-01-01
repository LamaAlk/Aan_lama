import { createPortal } from 'react-dom';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSection,
  AyahItem,
  FavoritePassage,
  MushafPageData,
  PageLayoutMode,
  ReadingGoal,
  ReadingMode,
  ReadingStatsStore,
  ReadingTheme,
} from './types/quran';
import {
  getPrimarySurahForPage,
  getSurahByNumber,
  toArabicDigits,
  TOTAL_MUSHAF_PAGES,
} from './data/surahs';
import {
  fetchMushafPage,
  fetchSurahAyahRange,
  fetchSurahMetrics,
  getCachedPageSync,
  getCachedSurahMetricsSync,
  SurahMetrics,
} from './services/quranApi';
import {
  AyahSelectionRange,
  MushafPage,
  MushafPageHandle,
  PageWordProgress,
} from './components/MushafPage';
import { AnalyticsMargin } from './components/AnalyticsMargin';
import { AyahRangePopover } from './components/AyahRangePopover';
import { PageNavBar } from './components/PageNavBar';
import { ReadingWheel } from './components/ReadingWheel';
import { FavoritesDrawer } from './components/SideDrawers';
import { BookmarkPopover, MushafBookmark } from './components/BookmarkPopover';
import { GoalModal } from './components/GoalModal';
import { useKhatma } from './utils/khatma';
import { useDailyPlans } from './utils/plans';
import { useRecording } from './utils/recording';
import { PlanSheet } from './components/PlanMenu';
import { PageFlipOverlay, PageFlipOverlayHandle } from './components/PageFlipOverlay';
import { useReadAloud } from './utils/readAloud';
import { PaceAlert, PaceStrip } from './components/PaceStrip';
import { usePaceAlert } from './utils/paceAlert';

/** Lama (Dec 2026): «آن» opens this mushaf inside its own top bar — only القرآن and كليم come from
 * the studio; ذكر فلو and السبحة stay «آن»'s own. The section is read from ?section= and from
 * «آن»'s message {type:'aan:mushaf-section'}. */
type EmbeddedSection = 'quran' | 'kaleem';
function readEmbeddedSection(): EmbeddedSection {
  try {
    return new URLSearchParams(window.location.search).get('section') === 'kaleem' ? 'kaleem' : 'quran';
  } catch {
    return 'quran';
  }
}
import { KaleemMode, KaleemView } from './components/KaleemView';
import type { RecitationKind } from './components/KaleemRecitationPanel';
import { Bookmark, Flashlight, Heart, Info, Moon, Sun, X, Target, Mic, ChevronLeft, ChevronRight } from 'lucide-react';

const STATS_STORAGE_KEY = 'mushaf_reading_stats_v1';
const FAVORITES_STORAGE_KEY = 'mushaf_favorites_v1';
const BOOKMARKS_STORAGE_KEY = 'mushaf_bookmarks_v1';
const GOALS_STORAGE_KEY = 'mushaf_goals_v1';
const THEME_STORAGE_KEY = 'mushaf_theme_v2';
const LAYOUT_STORAGE_KEY = 'mushaf_layout_v1';
// a phone keeps its own choice and starts on one page
const PHONE_LAYOUT_STORAGE_KEY = 'mushaf_layout_phone_v1';
const isPhoneWidth = () => window.matchMedia('(max-width: 767px)').matches;
/** الآيباد: شاشة لمس أعرض من الجوال؛ يفتح صفحتين، واختياره يُحفظ في مفتاح خاص به */
const isTablet = () => !isPhoneWidth() && window.matchMedia('(pointer: coarse)').matches;
const layoutKey = () => (isPhoneWidth() ? PHONE_LAYOUT_STORAGE_KEY : isTablet() ? 'aan-tablet-layout' : LAYOUT_STORAGE_KEY);
const DEFAULT_PAGE = 2; // Al-Baqarah opening page (both corners active & multi-page Surah for donut charts)
const DEFAULT_BASELINE_SECONDS_PER_PAGE = 90;

function loadStats(): ReadingStatsStore {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReadingStatsStore;
      if (parsed && typeof parsed.lastPage === 'number') {
        return {
          pageDwellSeconds: parsed.pageDwellSeconds ?? {},
          visitedPages: Array.isArray(parsed.visitedPages) ? parsed.visitedPages : [DEFAULT_PAGE],
          lastPage: Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, parsed.lastPage)),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    pageDwellSeconds: {},
    visitedPages: [DEFAULT_PAGE],
    lastPage: DEFAULT_PAGE,
  };
}

function loadFavorites(): FavoritePassage[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function loadBookmarks(): MushafBookmark[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function loadTheme(): ReadingTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'paper' || saved === 'mono' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'paper';
}

function loadLayoutMode(): PageLayoutMode {
  try {
    const saved = localStorage.getItem(layoutKey());
    if (saved === 'single' || saved === 'double') return saved;
  } catch {
    // ignore
  }
  return isTablet() ? 'double' : 'single';
}

function loadGoals(): ReadingGoal[] {
  try {
    const raw = localStorage.getItem(GOALS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export default function App() {
  const initialStats = useMemo(() => loadStats(), []);

  const [activeSection, setActiveSection] = useState<AppSection>(readEmbeddedSection);
  const [pageNumber, setPageNumber] = useState<number>(initialStats.lastPage);
  const [layoutMode, setLayoutMode] = useState<PageLayoutMode>(() => loadLayoutMode());

  const [kaleemTest, setKaleemTest] = useState<Exclude<RecitationKind, 'echo'>>('full');
  const [kaleemMode, setKaleemMode] = useState<KaleemMode>('recitation');

  const isDouble = layoutMode === 'double';
  const rightPageNumber =
    isDouble && pageNumber >= TOTAL_MUSHAF_PAGES ? TOTAL_MUSHAF_PAGES - 1 : pageNumber;
  const leftPageNumber = isDouble ? Math.min(TOTAL_MUSHAF_PAGES, rightPageNumber + 1) : null;

  const [pageData, setPageData] = useState<MushafPageData | null>(() =>
    getCachedPageSync(initialStats.lastPage)
  );
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [secondPageData, setSecondPageData] = useState<MushafPageData | null>(() =>
    initialStats.lastPage < TOTAL_MUSHAF_PAGES ? getCachedPageSync(initialStats.lastPage + 1) : null
  );
  const [isLoadingSecondPage, setIsLoadingSecondPage] = useState<boolean>(false);
  const [secondPageError, setSecondPageError] = useState<string | null>(null);

  const pageFlipRef = useRef<PageFlipOverlayHandle | null>(null);
  const rightPageSlotRef = useRef<HTMLDivElement | null>(null);
  const leftPageSlotRef = useRef<HTMLDivElement | null>(null);
  const rightPageHandleRef = useRef<MushafPageHandle | null>(null);

  // Reading preferences
  const [readingMode, setReadingMode] = useState<ReadingMode>('full');
  const [fontSize, setFontSize] = useState<number>(34);
  const [theme, setTheme] = useState<ReadingTheme>(() => loadTheme());

  // Auto-recorded reading dwell stats
  const [pageDwellSeconds, setPageDwellSeconds] = useState<Record<number, number>>(
    initialStats.pageDwellSeconds
  );
  const [visitedPages, setVisitedPages] = useState<number[]>(initialStats.visitedPages);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);

  // Live Word & Letter tracking for Top Donut + Bottom Chart
  const [pageWordProgress, setPageWordProgress] = useState<PageWordProgress>({
    activeWordIdx: null,
    totalWords: 0,
    totalLetters: 0,
    reachedWords: 0,
    reachedLetters: 0,
    newlyReadDelta: 0,
  });
  const [secondPageWordProgress, setSecondPageWordProgress] = useState<PageWordProgress>({
    activeWordIdx: null,
    totalWords: 0,
    totalLetters: 0,
    reachedWords: 0,
    reachedLetters: 0,
    newlyReadDelta: 0,
  });
  const [surahMetrics, setSurahMetrics] = useState<SurahMetrics | null>(null);
  const [sessionWordsRead, setSessionWordsRead] = useState<number>(0);
  const [totalSessionSeconds, setTotalSessionSeconds] = useState<number>(0);
  const [wordRateBuckets, setWordRateBuckets] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const bucketTickRef = useRef<number>(0);

  // Selection, Popovers, Bookmarks, Goals & Favorites
  const [selectionRange, setSelectionRange] = useState<AyahSelectionRange | null>(null);
  const [favorites, setFavorites] = useState<FavoritePassage[]>(() => loadFavorites());
  const [bookmarks, setBookmarks] = useState<MushafBookmark[]>(() => loadBookmarks());
  const [goals, setGoals] = useState<ReadingGoal[]>(() => loadGoals());
  const [activeGoalId, setActiveGoalId] = useState<string | null>(null);
  const [goalModalState, setGoalModalState] = useState<{
    open: boolean;
    mode: 'create' | 'append';
    goalId: string | null;
  }>({ open: false, mode: 'create', goalId: null });
  const [isBookmarkPopoverOpen, setIsBookmarkPopoverOpen] = useState(false);
  const [isFavoritesDrawerOpen, setIsFavoritesDrawerOpen] = useState(false);
  const [isPlanSheetOpen, setIsPlanSheetOpen] = useState(false);
  const [isInfoPopoverOpen, setIsInfoPopoverOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Sync theme classes on <html>. Lama: the app is white and greys; only the Quran page has
  // its three modes — نهاري ('paper') · كشاف ('mono') · ليلي ('dark'). Elsewhere (كليم) it is always white/grey.
  useEffect(() => {
    const root = document.documentElement;
    const shown = activeSection === 'quran' && theme === 'dark' ? 'dark' : 'mono';
    root.classList.toggle('dark', shown === 'dark');
    root.classList.toggle('mono', shown === 'mono');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme, activeSection]);

  useEffect(() => {
    try {
      localStorage.setItem(layoutKey(), layoutMode);
    } catch {
      // ignore
    }
  }, [layoutMode]);

  // Load primary Mushaf page & prefetch neighbors
  const loadPage = useCallback((targetPage: number) => {
    const cached = getCachedPageSync(targetPage);
    if (cached) {
      setPageData(cached);
      setIsLoadingPage(false);
      setPageError(null);
    } else {
      setPageData(null);
      setIsLoadingPage(true);
      setPageError(null);
    }

    let cancelled = false;
    fetchMushafPage(targetPage)
      .then((data) => {
        if (!cancelled) {
          setPageData(data);
          setIsLoadingPage(false);
          setPageError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setIsLoadingPage(false);
          setPageError(err instanceof Error ? err.message : 'تعذّر تحميل الصفحة.');
        }
      });

    for (const offset of [1, 2, 3, -1, -2]) {
      const p = targetPage + offset;
      if (p >= 1 && p <= TOTAL_MUSHAF_PAGES && !getCachedPageSync(p)) {
        fetchMushafPage(p).catch(() => {});
      }
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const loadSecondPage = useCallback((targetPage: number) => {
    const cached = getCachedPageSync(targetPage);
    if (cached) {
      setSecondPageData(cached);
      setIsLoadingSecondPage(false);
      setSecondPageError(null);
    } else {
      setSecondPageData(null);
      setIsLoadingSecondPage(true);
      setSecondPageError(null);
    }

    let cancelled = false;
    fetchMushafPage(targetPage)
      .then((data) => {
        if (!cancelled) {
          setSecondPageData(data);
          setIsLoadingSecondPage(false);
          setSecondPageError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setIsLoadingSecondPage(false);
          setSecondPageError(err instanceof Error ? err.message : 'تعذّر تحميل الصفحة.');
        }
      });

    if (targetPage + 1 <= TOTAL_MUSHAF_PAGES && !getCachedPageSync(targetPage + 1)) {
      fetchMushafPage(targetPage + 1).catch(() => {});
    }
    if (targetPage + 2 <= TOTAL_MUSHAF_PAGES && !getCachedPageSync(targetPage + 2)) {
      fetchMushafPage(targetPage + 2).catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const cleanup = loadPage(rightPageNumber);
    setSelectionRange(null);
    setVisitedPages((prev) =>
      prev.includes(rightPageNumber) ? prev : [...prev, rightPageNumber]
    );
    return cleanup;
  }, [rightPageNumber, loadPage]);

  useEffect(() => {
    if (leftPageNumber === null) {
      setSecondPageWordProgress({
        activeWordIdx: null,
        totalWords: 0,
        totalLetters: 0,
        reachedWords: 0,
        reachedLetters: 0,
        newlyReadDelta: 0,
      });
      return;
    }
    const cleanup = loadSecondPage(leftPageNumber);
    setVisitedPages((prev) =>
      prev.includes(leftPageNumber) ? prev : [...prev, leftPageNumber]
    );
    return cleanup;
  }, [leftPageNumber, loadSecondPage]);

  // Compute current Surah metadata
  const currentSurah = useMemo(() => {
    if (pageData && pageData.ayahs.length > 0) {
      const startingSurah = pageData.ayahs.find((a) => a.numberInSurah === 1);
      const surahNum = startingSurah ? startingSurah.surahNumber : pageData.ayahs[0].surahNumber;
      return getSurahByNumber(surahNum);
    }
    return getPrimarySurahForPage(rightPageNumber);
  }, [pageData, rightPageNumber]);

  // Fetch exact Surah word & letter metrics for Donut 1
  useEffect(() => {
    const cached = getCachedSurahMetricsSync(currentSurah.number);
    setSurahMetrics(cached);
    if (cached) return;

    let cancelled = false;
    fetchSurahMetrics(currentSurah.number).then((m) => {
      if (!cancelled && m) setSurahMetrics(m);
    });
    return () => {
      cancelled = true;
    };
  }, [currentSurah.number]);

  // Automatic 1-second dwell, session & active-goal timer (active while reading Quran)
  useEffect(() => {
    if (isTimerPaused || activeSection !== 'quran') return;
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setPageDwellSeconds((prev) => ({
        ...prev,
        [rightPageNumber]: (prev[rightPageNumber] ?? 0) + 1,
      }));
      setTotalSessionSeconds((s) => s + 1);

      if (activeGoalId) {
        setGoals((prev) =>
          prev.map((g) =>
            g.id === activeGoalId && g.startedAt !== null
              ? { ...g, elapsedSeconds: g.elapsedSeconds + 1 }
              : g
          )
        );
      }

      bucketTickRef.current += 1;
      if (bucketTickRef.current >= 10) {
        bucketTickRef.current = 0;
        setWordRateBuckets((prev) => [...prev.slice(1), 0]);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [rightPageNumber, isTimerPaused, activeGoalId, activeSection]);

  // Automatically record visited pages into the active started goal when inside its range
  useEffect(() => {
    if (!activeGoalId) return;
    const pagesNow = leftPageNumber !== null ? [rightPageNumber, leftPageNumber] : [rightPageNumber];
    setGoals((prev) =>
      prev.map((goal) => {
        if (goal.id !== activeGoalId || goal.startedAt === null) return goal;
        const newlyInRange = pagesNow.filter(
          (p) => p >= goal.startPage && p <= goal.endPage && !goal.completedPages.includes(p)
        );
        if (newlyInRange.length === 0) return goal;
        const now = Date.now();
        const newEntries = newlyInRange.map((p) => ({
          id: `page-${p}-${now}`,
          type: 'page' as const,
          label: `قراءة صفحة ${toArabicDigits(p)}`,
          pageNumber: p,
          timestamp: now,
        }));
        return {
          ...goal,
          completedPages: [...goal.completedPages, ...newlyInRange].sort((a, b) => a - b),
          entries: [...newEntries, ...goal.entries],
        };
      })
    );
  }, [activeGoalId, rightPageNumber, leftPageNumber]);

  const recordNewlyReadWords = useCallback((delta: number) => {
    if (delta <= 0) return;
    setSessionWordsRead((prev) => prev + delta);
    setWordRateBuckets((prev) => {
      const next = [...prev];
      next[next.length - 1] = (next[next.length - 1] ?? 0) + delta;
      return next;
    });
  }, []);

  const handleWordProgressChange = useCallback(
    (progress: PageWordProgress) => {
      setPageWordProgress(progress);
      recordNewlyReadWords(progress.newlyReadDelta);
    },
    [recordNewlyReadWords]
  );

  const handleSecondWordProgressChange = useCallback(
    (progress: PageWordProgress) => {
      setSecondPageWordProgress(progress);
      recordNewlyReadWords(progress.newlyReadDelta);
    },
    [recordNewlyReadWords]
  );

  // Persist stats, favorites, and bookmarks
  useEffect(() => {
    const payload: ReadingStatsStore = {
      pageDwellSeconds,
      visitedPages,
      lastPage: pageNumber,
    };
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [pageDwellSeconds, visitedPages, pageNumber]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
    } catch {
      // ignore
    }
  }, [goals]);

  const pageStep = isDouble ? 2 : 1;

  const jumpToPage = useCallback(
    (nextPage: number, direction?: 'next' | 'prev', corner?: 'top' | 'bottom') => {
      const maxStart = isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES;
      const clamped = Math.max(1, Math.min(maxStart, nextPage));
      if (clamped === rightPageNumber) return;

      const resolvedDir = direction ?? (clamped > rightPageNumber ? 'next' : 'prev');
      const incomingLeftNum = isDouble ? Math.min(TOTAL_MUSHAF_PAGES, clamped + 1) : null;

      pageFlipRef.current?.triggerFlip({
        direction: resolvedDir,
        corner: corner ?? 'bottom',
        isDouble,
        outgoingRightEl: rightPageSlotRef.current,
        outgoingLeftEl: leftPageSlotRef.current,
        incomingRightPage: getCachedPageSync(clamped),
        incomingRightPageNumber: clamped,
        incomingLeftPage: incomingLeftNum ? getCachedPageSync(incomingLeftNum) : null,
        incomingLeftPageNumber: incomingLeftNum,
        fontSize,
        readingMode,
        theme,
      });

      setPageNumber(clamped);
    },
    [isDouble, rightPageNumber, fontSize, readingMode, theme]
  );

  const handleNextPage = useCallback(
    (corner?: 'top' | 'bottom') => {
      const maxStart = isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES;
      if (rightPageNumber < maxStart) {
        jumpToPage(Math.min(maxStart, rightPageNumber + pageStep), 'next', corner);
      }
    },
    [isDouble, rightPageNumber, pageStep, jumpToPage]
  );

  const handlePrevPage = useCallback(
    (corner?: 'top' | 'bottom') => {
      if (rightPageNumber > 1) {
        jumpToPage(Math.max(1, rightPageNumber - pageStep), 'prev', corner);
      }
    },
    [rightPageNumber, pageStep, jumpToPage]
  );

  // Silent page commit after an interactive StPageFlip corner drag/click completes its 3D animation
  const handleInteractiveFlipComplete = useCallback(
    (direction: 'next' | 'prev') => {
      const maxStart = isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES;
      if (direction === 'next') {
        setPageNumber((curr) => Math.min(maxStart, curr + pageStep));
      } else {
        setPageNumber((curr) => Math.max(1, curr - pageStep));
      }
    },
    [isDouble, pageStep]
  );

  const getOutgoingElements = useCallback(
    () => ({
      rightEl: rightPageSlotRef.current,
      leftEl: leftPageSlotRef.current,
    }),
    []
  );

  // Keyboard navigation (RTL: ArrowLeft -> Next page, ArrowRight -> Prev page, active on Quran tab)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setSelectionRange(null);
        setIsBookmarkPopoverOpen(false);
        setIsFavoritesDrawerOpen(false);
        setIsInfoPopoverOpen(false);
        setGoalModalState((prev) => ({ ...prev, open: false }));
      } else if (activeSection === 'quran' && e.key === 'ArrowLeft') {
        handleNextPage();
      } else if (activeSection === 'quran' && e.key === 'ArrowRight') {
        handlePrevPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextPage, handlePrevPage, activeSection]);

  // القراءة بالمايك: كلمات الصفحة الظاهرة (اليمنى ثم اليسرى)
  const wordsOf = (data: MushafPageData | null) => data?.ayahs.flatMap((a) => a.text.split(/\s+/).filter(Boolean)) ?? [];
  const rightWords = useMemo(() => wordsOf(pageData), [pageData]);
  const spreadWords = useMemo(() => (isDouble ? [...rightWords, ...wordsOf(secondPageData)] : rightWords), [rightWords, secondPageData, isDouble]);
  const aloud = useReadAloud(spreadWords, `${rightPageNumber}:${layoutMode}`, () => handleNextPage(), showToast);
  useEffect(() => { if (activeSection !== 'quran') aloud.stop(); }, [activeSection, aloud.stop]);
  const paceShift = usePaceAlert(aloud.pace, rightPageNumber, pageDwellSeconds);

  const handleDoubleSelectAyah = useCallback((ayah: AyahItem, rect: DOMRect) => {
    setSelectionRange({
      surahNumber: ayah.surahNumber,
      surahName: ayah.surahName,
      fromAyah: ayah.numberInSurah,
      toAyah: ayah.numberInSurah,
      anchorRect: {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      },
    });
  }, []);

  const visiblePageAyahs = useMemo(() => {
    const first = pageData?.ayahs ?? [];
    const second = isDouble ? secondPageData?.ayahs ?? [] : [];
    return [...first, ...second];
  }, [pageData, secondPageData, isDouble]);

  const buildSelectedRangeText = useCallback(async (): Promise<{
    formattedText: string;
    plainAyahsText: string;
  } | null> => {
    if (!selectionRange) return null;
    const ayahs = await fetchSurahAyahRange(
      selectionRange.surahNumber,
      selectionRange.fromAyah,
      selectionRange.toAyah,
      visiblePageAyahs
    );
    if (ayahs.length === 0) return null;

    const joined = ayahs
      .map((a) => `${a.text} ﴿${toArabicDigits(a.numberInSurah)}﴾`)
      .join(' ');
    const rangeLabel =
      selectionRange.fromAyah === selectionRange.toAyah
        ? `الآية ${toArabicDigits(selectionRange.fromAyah)}`
        : `الآيات ${toArabicDigits(selectionRange.fromAyah)} – ${toArabicDigits(selectionRange.toAyah)}`;

    return {
      plainAyahsText: joined,
      formattedText: `﴿ ${joined} ﴾\n[${selectionRange.surahName} : ${rangeLabel}]`,
    };
  }, [selectionRange, visiblePageAyahs]);

  const handleCopyRange = useCallback(async () => {
    const result = await buildSelectedRangeText();
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.formattedText);
      showToast('تم نسخ الآيات المحددة إلى الحافظة');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = result.formattedText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('تم نسخ الآيات المحددة');
    }
  }, [buildSelectedRangeText, showToast]);

  const handleSaveFavorite = useCallback(async () => {
    if (!selectionRange) return;
    const result = await buildSelectedRangeText();
    if (!result) return;

    const newItem: FavoritePassage = {
      id: `${selectionRange.surahNumber}-${selectionRange.fromAyah}-${selectionRange.toAyah}-${Date.now()}`,
      surahNumber: selectionRange.surahNumber,
      surahName: selectionRange.surahName,
      fromAyah: selectionRange.fromAyah,
      toAyah: selectionRange.toAyah,
      pageNumber,
      text: result.plainAyahsText,
      createdAt: Date.now(),
    };

    setFavorites((prev) => [newItem, ...prev]);
    showToast('تم نقل الآيات المحددة إلى المفضلة');
  }, [selectionRange, buildSelectedRangeText, pageNumber, showToast]);

  const handleCopyFavorite = useCallback(
    async (fav: FavoritePassage) => {
      const rangeLabel =
        fav.fromAyah === fav.toAyah
          ? `الآية ${toArabicDigits(fav.fromAyah)}`
          : `الآيات ${toArabicDigits(fav.fromAyah)} – ${toArabicDigits(fav.toAyah)}`;
      const formatted = `﴿ ${fav.text} ﴾\n[${fav.surahName} : ${rangeLabel}]`;
      try {
        await navigator.clipboard.writeText(formatted);
        showToast('تم نسخ المقطع من المفضلة');
      } catch {
        showToast('تعذّر النسخ تلقائياً');
      }
    },
    [showToast]
  );

  const handleAddBookmark = useCallback(
    (entry: Omit<MushafBookmark, 'id' | 'createdAt'>) => {
      const bm: MushafBookmark = {
        ...entry,
        id: `${entry.kind}-${entry.pageNumber}-${entry.surahNumber}-${entry.ayahNumber ?? 0}-${Date.now()}`,
        createdAt: Date.now(),
      };
      setBookmarks((prev) => [bm, ...prev]);
      const label =
        entry.kind === 'ayah'
          ? `تم حفظ علامة على ${entry.surahName} آية ${toArabicDigits(entry.ayahNumber ?? 1)} وإضافتها إلى ذكر فلو`
          : entry.kind === 'surah'
          ? `تم حفظ علامة على رأس ${entry.surahName} وإضافتها إلى ذكر فلو`
          : `تم حفظ علامة على صفحة ${toArabicDigits(entry.pageNumber)} وإضافتها إلى ذكر فلو`;
      showToast(label);
    },
    [showToast]
  );

  const handleOpenQuranFromSection = useCallback((targetPage: number, open = true) => {
    const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, targetPage));
    setPageNumber(clamped);
    if (open) setActiveSection('quran');
  }, []);

  // Lama: «حفظ كذكر» from كليم goes to «آن»'s own ذكر فلو (her duas list in the «+» window).
  const handleSaveKaleemAsDhikr = useCallback(
    (payload: { title: string; text: string; source: string }) => {
      try {
        window.parent?.postMessage({ type: 'aan:kaleem-dhikr', ...payload }, window.location.origin);
      } catch {
        // not inside «آن»
      }
      showToast('تمت إضافة الذكر إلى ذكر فلو');
    },
    [showToast]
  );

  // «آن» picks the section from its top bar; a move made here (كليم → القرآن) is told back to it.
  useEffect(() => {
    // Opened by a jump from «آن» (?page=)
    const asked = Number(new URLSearchParams(window.location.search).get('page'));
    if (asked >= 1) handleOpenQuranFromSection(asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; section?: string; page?: number; open?: boolean; mode?: string; test?: string } | null;
      if (d?.type === 'aan:kaleem-mode' && (d.mode === 'memory' || d.mode === 'visual' || d.mode === 'recitation' || d.mode === 'test')) {
        setKaleemMode(d.mode);
        if (d.test === 'full' || d.test === 'partial' || d.test === 'partial-visual' || d.test === 'full-visual') setKaleemTest(d.test);
      } else if (d?.type === 'aan:mushaf-section' && (d.section === 'quran' || d.section === 'kaleem')) {
        setActiveSection(d.section);
      } else if (d?.type === 'aan:mushaf-page' && typeof d.page === 'number') {
        handleOpenQuranFromSection(d.page, d.open !== false);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleOpenQuranFromSection]);
  // يُملأ بعد تعريف التسجيلة: تصفير الأرقام كلها مع زر التصفير العلوي
  const resetNumbers = useRef<() => void>(() => {});
  // «آن»'s top bar on a phone drives these buttons
  useEffect(() => {
    const onCmd = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; cmd?: string } | null;
      if (d?.type !== 'aan:mushaf-cmd') return;
      if (d.cmd === 'single' || d.cmd === 'double') setLayoutMode(d.cmd);
      else if (d.cmd === 'bigger') setFontSize((s) => Math.min(46, s + 2));
      else if (d.cmd === 'smaller') setFontSize((s) => Math.max(16, s - 2));
      else if (d.cmd === 'bookmark') setIsBookmarkPopoverOpen(true);
      else if (d.cmd === 'favorites') setIsFavoritesDrawerOpen(true);
      else if (d.cmd === 'goals') setGoalModalState({ open: true, mode: activeGoalId ? 'append' : 'create', goalId: activeGoalId });
      else if (d.cmd === 'info') setIsInfoPopoverOpen((v) => !v);
      else if (d.cmd === 'light') setTheme((t) => (t === 'dark' ? 'mono' : 'dark'));
      else if (d.cmd === 'paper' || d.cmd === 'mono' || d.cmd === 'dark') setTheme(d.cmd);
      else if (d.cmd === 'reset') {
        setTheme('paper');
        setLayoutMode(isTablet() ? 'double' : 'single');
        setFontSize(34);
        setReadingMode('full');
        rightPageHandleRef.current?.resetToTop();
        aloud.stop();
        aloud.clear();
        resetNumbers.current();
        showToast('صُفّرت الأرقام وأُعيدت الإعدادات');
      }
      else if (d.cmd === 'state') window.parent?.postMessage({ type: 'aan:mushaf-state', double: isDouble, theme }, window.location.origin);
    };
    window.addEventListener('message', onCmd);
    return () => window.removeEventListener('message', onCmd);
  }, [isDouble, activeGoalId, theme, aloud.stop, aloud.clear, showToast]);
  useEffect(() => {
    window.parent?.postMessage({ type: 'aan:mushaf-state', double: isDouble, theme }, window.location.origin);
  }, [isDouble, theme]);
  useEffect(() => {
    try {
      window.parent?.postMessage({ type: 'aan:mushaf-section-changed', section: activeSection }, window.location.origin);
    } catch {
      // not inside «آن»
    }
  }, [activeSection]);

  const handleCreateGoal = useCallback(
    (params: {
      title: string;
      startPage: number;
      endPage: number;
      estimatedSeconds: number;
      startImmediately: boolean;
    }) => {
      const now = Date.now();
      const entries: ReadingGoal['entries'] = [
        {
          id: `added-${now}`,
          type: 'added',
          label: `تمت إضافة الهدف (ص ${toArabicDigits(params.startPage)} – ص ${toArabicDigits(
            params.endPage
          )})`,
          timestamp: now,
        },
      ];
      if (params.startImmediately) {
        entries.unshift({
          id: `started-${now + 1}`,
          type: 'started',
          label: `تم البدء بالهدف من صفحة ${toArabicDigits(params.startPage)}`,
          pageNumber: params.startPage,
          timestamp: now + 1,
        });
      }

      const newGoal: ReadingGoal = {
        id: `goal-${now}`,
        title: params.title,
        startPage: params.startPage,
        endPage: params.endPage,
        estimatedSeconds: params.estimatedSeconds,
        createdAt: now,
        startedAt: params.startImmediately ? now : null,
        completedPages: params.startImmediately ? [params.startPage] : [],
        elapsedSeconds: 0,
        entries,
      };

      setGoals((prev) => [newGoal, ...prev]);
      setActiveGoalId(newGoal.id);
      if (params.startImmediately) {
        jumpToPage(params.startPage);
        showToast(`تم تسجيل الهدف والبدء به: ${params.title}`);
      } else {
        showToast(`تم تسجيل الهدف: ${params.title}`);
      }
    },
    [jumpToPage, showToast]
  );

  const handleStartGoal = useCallback(
    (goalId: string) => {
      const target = goals.find((g) => g.id === goalId);
      if (!target) return;
      const now = Date.now();
      setGoals((prev) =>
        prev.map((g) => {
          if (g.id !== goalId) return g;
          if (g.startedAt !== null) return g;
          const nextPages = g.completedPages.includes(g.startPage)
            ? g.completedPages
            : [...g.completedPages, g.startPage].sort((a, b) => a - b);
          return {
            ...g,
            startedAt: now,
            completedPages: nextPages,
            entries: [
              {
                id: `started-${now}`,
                type: 'started',
                label: `تم البدء بالهدف من صفحة ${toArabicDigits(g.startPage)}`,
                pageNumber: g.startPage,
                timestamp: now,
              },
              ...g.entries,
            ],
          };
        })
      );
      setActiveGoalId(goalId);
      jumpToPage(target.startPage);
      showToast(`بدأ تنفيذ الهدف: ${target.title}`);
    },
    [goals, jumpToPage, showToast]
  );

  const handleAppendToGoal = useCallback(
    (
      goalId: string,
      params: {
        startPage: number;
        endPage: number;
        estimatedSeconds: number;
        recordCurrentPage?: number;
        startImmediately?: boolean;
      }
    ) => {
      const now = Date.now();
      let jumpTarget: number | null = null;
      setGoals((prev) =>
        prev.map((g) => {
          if (g.id !== goalId) return g;
          const nextEntries = [...g.entries];
          const nextCompleted = [...g.completedPages];

          if (params.startPage !== g.startPage || params.endPage !== g.endPage) {
            nextEntries.unshift({
              id: `extended-${now}`,
              type: 'extended',
              label: `تحديث المدى إلى ص ${toArabicDigits(params.startPage)} – ص ${toArabicDigits(
                params.endPage
              )}`,
              timestamp: now,
            });
          }

          if (params.recordCurrentPage !== undefined) {
            if (!nextCompleted.includes(params.recordCurrentPage)) {
              nextCompleted.push(params.recordCurrentPage);
              nextCompleted.sort((a, b) => a - b);
            }
            nextEntries.unshift({
              id: `added-page-${params.recordCurrentPage}-${now + 1}`,
              type: 'added',
              label: `إضافة وتسجيل صفحة ${toArabicDigits(params.recordCurrentPage)}`,
              pageNumber: params.recordCurrentPage,
              timestamp: now + 1,
            });
          }

          let nextStartedAt = g.startedAt;
          if (params.startImmediately && g.startedAt === null) {
            nextStartedAt = now + 2;
            nextEntries.unshift({
              id: `started-${now + 2}`,
              type: 'started',
              label: `تم البدء بالهدف من صفحة ${toArabicDigits(params.startPage)}`,
              pageNumber: params.startPage,
              timestamp: now + 2,
            });
            jumpTarget = params.startPage;
          }

          return {
            ...g,
            startPage: params.startPage,
            endPage: params.endPage,
            estimatedSeconds: params.estimatedSeconds,
            startedAt: nextStartedAt,
            completedPages: nextCompleted,
            entries: nextEntries,
          };
        })
      );
      setActiveGoalId(goalId);
      if (jumpTarget !== null) {
        jumpToPage(jumpTarget);
      }
      showToast(
        params.recordCurrentPage !== undefined
          ? `تمت إضافة الصفحة ${toArabicDigits(params.recordCurrentPage)} إلى الهدف`
          : 'تم تحديث الهدف وتسجيل عناصره'
      );
    },
    [jumpToPage, showToast]
  );

  const handleDeleteGoal = useCallback(
    (goalId: string) => {
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
      setActiveGoalId((prev) => (prev === goalId ? null : prev));
      showToast('تم حذف الهدف');
    },
    [showToast]
  );

  const handleResetStats = useCallback(() => {
    setPageDwellSeconds({ [rightPageNumber]: 0 });
    setVisitedPages([rightPageNumber]);
    setSessionWordsRead(0);
    setTotalSessionSeconds(0);
    setWordRateBuckets([0, 0, 0, 0, 0, 0, 0, 0]);
    aloud.resetPace();
    showToast('تم تصفير إحصائيات القراءة');
  }, [rightPageNumber, showToast, aloud.resetPace]);

  const currentPageDwell = pageDwellSeconds[pageNumber] ?? 0;

  const { avgSecondsPerPage, isUsingMeasuredAvg } = useMemo(() => {
    const otherCompletedPages = (Object.entries(pageDwellSeconds) as [string, number][])
      .filter(([p, secs]) => Number(p) !== pageNumber && secs >= 10)
      .map(([, secs]) => secs);

    if (otherCompletedPages.length > 0) {
      const pool =
        currentPageDwell >= 15 ? [...otherCompletedPages, currentPageDwell] : otherCompletedPages;
      const sum = pool.reduce((acc, v) => acc + v, 0);
      return {
        avgSecondsPerPage: Math.max(15, Math.round(sum / pool.length)),
        isUsingMeasuredAvg: true,
      };
    }

    if (currentPageDwell >= 20) {
      return {
        avgSecondsPerPage: Math.max(20, currentPageDwell),
        isUsingMeasuredAvg: true,
      };
    }

    return {
      avgSecondsPerPage: DEFAULT_BASELINE_SECONDS_PER_PAGE,
      isUsingMeasuredAvg: false,
    };
  }, [pageDwellSeconds, pageNumber, currentPageDwell]);

  const { remainingSurahWords, remainingSurahLetters } = useMemo(() => {
    const rightRemWords = Math.max(
      0,
      pageWordProgress.totalWords - pageWordProgress.reachedWords
    );
    const rightRemLetters = Math.max(
      0,
      pageWordProgress.totalLetters - pageWordProgress.reachedLetters
    );
    const leftBelongsToSurah =
      isDouble &&
      leftPageNumber !== null &&
      leftPageNumber <= currentSurah.endPage;
    const leftRemWords = leftBelongsToSurah
      ? Math.max(0, secondPageWordProgress.totalWords - secondPageWordProgress.reachedWords)
      : 0;
    const leftRemLetters = leftBelongsToSurah
      ? Math.max(0, secondPageWordProgress.totalLetters - secondPageWordProgress.reachedLetters)
      : 0;

    const lastVisiblePageInSurah = leftBelongsToSurah && leftPageNumber !== null
      ? leftPageNumber
      : rightPageNumber;

    if (surahMetrics && surahMetrics.surahNumber === currentSurah.number) {
      let futureWords = 0;
      let futureLetters = 0;
      for (const [pStr, counts] of Object.entries(surahMetrics.byPage) as [string, { words: number; letters: number }][]) {
        const p = Number(pStr);
        if (p > lastVisiblePageInSurah) {
          futureWords += counts.words;
          futureLetters += counts.letters;
        }
      }
      return {
        remainingSurahWords: futureWords + rightRemWords + leftRemWords,
        remainingSurahLetters: futureLetters + rightRemLetters + leftRemLetters,
      };
    }

    const remainingPagesAfter = Math.max(0, currentSurah.endPage - lastVisiblePageInSurah);
    return {
      remainingSurahWords: remainingPagesAfter * 128 + rightRemWords + leftRemWords,
      remainingSurahLetters: remainingPagesAfter * 535 + rightRemLetters + leftRemLetters,
    };
  }, [
    surahMetrics,
    currentSurah,
    rightPageNumber,
    leftPageNumber,
    isDouble,
    pageWordProgress,
    secondPageWordProgress,
  ]);

  const surahWordsTotal = useMemo(
    () =>
      surahMetrics && surahMetrics.surahNumber === currentSurah.number
        ? (Object.values(surahMetrics.byPage) as { words: number }[]).reduce((sum, c) => sum + c.words, 0)
        : 0,
    [surahMetrics, currentSurah.number]
  );

  const khatma = useKhatma(rightPageNumber, leftPageNumber, !isTimerPaused && activeSection === 'quran');

  const daily = useDailyPlans(rightPageNumber, leftPageNumber, !isTimerPaused && activeSection === 'quran');
  const record = useRecording(rightPageNumber, sessionWordsRead, activeSection === 'quran');

  resetNumbers.current = () => {
    record.reset();
    handleResetStats();
  };

  const wordsPerMinute = useMemo(() => {
    if (sessionWordsRead === 0) return 0;
    const elapsed = Math.max(6, totalSessionSeconds);
    return Math.round((sessionWordsRead / elapsed) * 60);
  }, [sessionWordsRead, totalSessionSeconds]);

  const hasCurrentPageBookmark = useMemo(
    () =>
      bookmarks.some(
        (b) =>
          b.pageNumber === rightPageNumber ||
          (leftPageNumber !== null && b.pageNumber === leftPageNumber) ||
          (b.kind === 'surah' && b.surahNumber === currentSurah.number)
      ),
    [bookmarks, rightPageNumber, leftPageNumber, currentSurah.number]
  );

  const targetGoalForModal = useMemo(
    () =>
      goalModalState.goalId
        ? goals.find((g) => g.id === goalModalState.goalId) ?? null
        : null,
    [goals, goalModalState.goalId]
  );

  // beside the automatic time record while the side margin is open, else in the header
  const [controlsSlot, setControlsSlot] = useState<HTMLDivElement | null>(null);
  const inAanOnPhone = window.parent !== window && isPhoneWidth();
  const offPhone = inAanOnPhone ? '!hidden' : '';
  const pageControls = (
        <div className={`flex items-center shrink-0 ${controlsSlot ? 'gap-1.5' : 'gap-1.5 sm:gap-2'}`}>
          {/* Single Page / Two-Page Spread Icon-Only Toggle (only shown on Quran view) */}
          {activeSection === 'quran' && (
            <div
              role="group"
              aria-label="نمط عرض الصفحات"
              className={`${offPhone} inline-flex items-center p-0.5 rounded-lg bg-[#E6DFD0] mono:bg-neutral-200/80 dark:bg-[#221F1A] border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#2F2A22]`}
            >
              <button
                type="button"
                onClick={() => setLayoutMode('single')}
                aria-pressed={!isDouble}
                aria-label="عرض صفحة واحدة"
                title="صفحة واحدة"
                className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
                  !isDouble
                    ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                    : 'text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484] hover:text-[#1C1917] mono:hover:text-black dark:hover:text-[#F2ECE0]'
                }`}
              >
                <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                  <rect x="4.5" y="2.5" width="11" height="15" rx="1.6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('double')}
                aria-pressed={isDouble}
                aria-label="عرض صفحتين متقابلتين"
                title="صفحتين بجانب بعضهما"
                className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
                  isDouble
                    ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                    : 'text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484] hover:text-[#1C1917] mono:hover:text-black dark:hover:text-[#F2ECE0]'
                }`}
              >
                <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                  <path d="M3.6 2.5h5.6v15H3.6A1.1 1.1 0 0 1 2.5 16.4V3.6A1.1 1.1 0 0 1 3.6 2.5Z" />
                  <path d="M10.8 2.5h5.6a1.1 1.1 0 0 1 1.1 1.1v12.8a1.1 1.1 0 0 1-1.1 1.1h-5.6v-15Z" />
                </svg>
              </button>
            </div>
          )}

          {/* Info / Tips Button (!) holding all usage instructions */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsInfoPopoverOpen((v) => !v)}
              aria-expanded={isInfoPopoverOpen}
              aria-label="إرشادات ومعلومات الاستخدام"
              title="إرشادات الاستخدام"
              className={`${offPhone} w-8 h-8 rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer ${
                isInfoPopoverOpen
                  ? 'border-[#14532D] mono:border-black dark:border-[#4ADE80] bg-[#14532D] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2]'
                  : 'border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] bg-[#F5EFE2] mono:bg-white dark:bg-[#221F1A] text-[#6E6352] mono:text-neutral-700 dark:text-[#C9C0B0] hover:border-[#14532D] mono:hover:border-black'
              }`}
            >
              <Info className="w-4 h-4" />
            </button>

            {isInfoPopoverOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsInfoPopoverOpen(false)}
                />
                <div
                  role="dialog"
                  aria-label="إرشادات الاستخدام"
                  className={`${controlsSlot ? 'fixed right-3 top-28' : 'absolute left-0 mt-2'} z-50 w-72 sm:w-80 rounded-xl border border-[#DFD6C5] mono:border-neutral-300 dark:border-[#342F27] bg-[#FCF9F2] mono:bg-white dark:bg-[#1B1915] shadow-[0_20px_48px_-14px_rgba(28,25,23,0.32)] p-4 text-right space-y-2.5`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-[#E7DFCF] mono:border-neutral-200 dark:border-[#2C2720]">
                    <span className="text-xs font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">
                      إرشادات التصفح والترابط
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsInfoPopoverOpen(false)}
                      aria-label="إغلاق الإرشادات"
                      className="w-6 h-6 rounded flex items-center justify-center text-[#7A6F5D] hover:bg-[#EFE8D8] mono:hover:bg-neutral-100 dark:hover:bg-[#26221C] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <ul className="space-y-2 text-[11.5px] leading-relaxed text-[#4A4338] mono:text-neutral-700 dark:text-[#CFC7B8]">
                    <li>
                      <strong className="text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">القرآن وذكر فلو:</strong>{' '}
                      أي علامة وقف أو مفضلة تحفظها في المصحف تظهر تلقائياً داخل دفتر «ذكر فلو» لتكرارها وتدبرها.
                    </li>
                    <li>
                      <strong className="text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">التمرير والتقليب:</strong>{' '}
                      حرّك العجلة أو مرّر إصبعك على النص لتتبع الكلمات، واسحب زوايا الصفحة لتقليبها واقعياً.
                    </li>
                    <li>
                      <strong className="text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">السبحة وكليم:</strong>{' '}
                      يمكنك نقل أي ذكر من دفتر «ذكر فلو» إلى «السبحة» بنقرة واحدة.
                    </li>
                  </ul>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              isPhoneWidth()
                ? setGoalModalState({ open: true, mode: activeGoalId ? 'append' : 'create', goalId: activeGoalId })
                : setIsFavoritesDrawerOpen(true)
            }
            aria-label={isPhoneWidth() ? 'الأهداف' : 'المفضلة'}
            title={isPhoneWidth() ? 'الأهداف' : 'المفضلة'}
            className={`${offPhone} h-8 px-2.5 sm:px-3 rounded-lg bg-[#14532D] hover:bg-[#104424] mono:bg-black mono:hover:bg-neutral-800 dark:bg-[#2E7D4F] dark:hover:bg-[#36925C] text-[#FCF9F2] mono:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums`}
          >
            {isPhoneWidth() ? (
              <Target className="w-3.5 h-3.5" />
            ) : (
              <>
                <Heart className="w-3.5 h-3.5" />
                {!controlsSlot && <span className="hidden sm:inline">المفضلة</span>}
                {favorites.length > 0 && <span>({toArabicDigits(favorites.length)})</span>}
              </>
            )}
          </button>
        </div>
  );

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[#EFE9DC] mono:bg-[#F3F3F3] dark:bg-[#11100D] text-[#1C1917] mono:text-black dark:text-[#EFE9DC]">
      {/* Compact Single Top Header: Brand + Oval Pill Nav Bar (القرآن | السبحة | ذكر فلو | كليم) + Contextual Actions */}
      {/* كليم has its own two bars: the mushaf's buttons stay out of it */}
      {activeSection !== 'kaleem' && (
      <header className={`${controlsSlot ? 'max-md:hidden ' : ''}shrink-0 z-40 h-11 px-3 sm:px-5 border-b border-[#E2D9C8] mono:border-neutral-200 dark:border-[#2B2620] bg-[#FAF7F0]/95 mono:bg-white/95 dark:bg-[#171512]/95 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-4`}>
        {/* «آن»'s own top bar carries the sections; the brand and the section pill stay out here. */}
        <div className="flex-1" />

        {!controlsSlot && pageControls}
        {controlsSlot && createPortal(pageControls, controlsSlot)}
      </header>
      )}

      {/* Main Full-Screen Flush No-Scroll Workspace Container */}
      <main className="flex-1 min-h-0 flex flex-col w-full overflow-hidden p-0">
        {activeSection === 'kaleem' ? (
          <KaleemView
            currentQuranPage={rightPageNumber}
            mode={kaleemMode}
            test={kaleemTest}
            bookmarks={bookmarks}
            onOpenQuranPage={handleOpenQuranFromSection}
            onSaveAsDhikr={handleSaveKaleemAsDhikr}
          />
        ) : (
        /* UNIFIED FULL-SCREEN BORDERLESS CONTAINER: Analytics 200px Right Margin + Realistic Borderless Quran Page(s) */
        <section
          aria-label="حاوية المصحف والإحصائيات الموحدة"
          className="quran-stage relative w-full flex-1 min-h-0 mushaf-paper flex flex-col md:flex-row overflow-hidden"
        >
          {/* Right 200px Analytics Margin (first child in RTL, shares exact paper background) */}
          <AnalyticsMargin
            onControlsSlot={setControlsSlot}
            pageNumber={rightPageNumber}
            surah={currentSurah}
            isMono={theme === 'mono'}
            currentPageDwellSeconds={currentPageDwell}
            avgSecondsPerPage={avgSecondsPerPage}
            isUsingMeasuredAvg={isUsingMeasuredAvg}
            visitedPagesCount={(Object.values(pageDwellSeconds) as number[]).filter((s) => s >= 10).length}
            remainingSurahWords={remainingSurahWords}
            remainingSurahLetters={remainingSurahLetters}
            surahWordsTotal={surahWordsTotal}
            onOpenPlans={() => setIsPlanSheetOpen(true)}
            recording={{ seconds: record.current.seconds, words: record.current.words, pages: record.current.pages.length, running: record.running }}
            onRecordStart={record.start}
            onRecordStop={record.stop}
            onRecordBack={() => {
              const page = record.restore();
              if (page === null) return showToast('لا توجد تسجيلة سابقة');
              jumpToPage(page);
              showToast('رجعنا لآخر تسجيلة');
            }}
            onRecordReset={() => {
              record.reset();
              handleResetStats();
            }}
            wordsPerMinute={wordsPerMinute}
            sessionWordsRead={sessionWordsRead}
            totalSessionSeconds={totalSessionSeconds}
            wordRateBuckets={wordRateBuckets}
            isTimerPaused={isTimerPaused}
            onTogglePause={() => setIsTimerPaused((p) => !p)}
            onResetStats={() => {
              record.reset();
              handleResetStats();
            }}
            goals={goals}
            activeGoalId={activeGoalId}
            onOpenNewGoal={() =>
              setGoalModalState({ open: true, mode: 'create', goalId: null })
            }
            onOpenAppendGoal={(goalId) =>
              setGoalModalState({ open: true, mode: 'append', goalId })
            }
            onSelectActiveGoal={(goalId) => setActiveGoalId(goalId)}
            onStartGoal={handleStartGoal}
          />

          {/* Main Borderless Open-Book Quran Column + Pinned 40px Page Nav Bar Directly Beneath Pages */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden max-md:overflow-y-auto relative z-10">
            {/* Open-Book Spread Area with Tight Outer Margins so Font Grows Larger */}
            {/* phone: the page takes the screen's whole width; one page also takes the height left */}
            <PaceAlert shift={paceShift} />
            <PaceStrip
              pace={aloud.pace}
              pageWords={spreadWords.length}
              pagesShown={isDouble ? 2 : 1}
              surahWordsLeft={Math.max(0, remainingSurahWords - aloud.heard)}
              quranWordsLeft={Math.max(0, (TOTAL_MUSHAF_PAGES - (leftPageNumber ?? rightPageNumber)) * 128 + spreadWords.length - aloud.heard)}
              dwellSecondsPerPage={avgSecondsPerPage}
              dwellIsMeasured={isUsingMeasuredAvg}
            />
            <div className={`flex-1 ${isDouble ? 'max-md:flex-none' : 'max-md:min-h-[380px]'} min-w-0 min-h-0 flex flex-col max-md:px-0 px-1.5 sm:px-2.5 md:px-3 pt-1 pb-0.5 overflow-hidden`}>
              <div
                className={`book-spread-shell relative flex-1 min-w-0 min-h-0 h-full mushaf-paper quran-sheet ${
                  isDouble ? 'grid grid-cols-2' : 'flex flex-col'
                }`}
                style={
                  // on a phone two pages keep a book's proportions: they get smaller, never stretched
                  isPhoneWidth() && isDouble
                    ? {
                        flex: 'none',
                        height: 'auto',
                        aspectRatio: '1.3',
                        width: '100%',
                      }
                    : undefined
                }
              >
                {/* Full Interactive StPageFlip 3D Page-Turning Engine (live corner hover curl + real-time drag + click flip) */}
                <PageFlipOverlay
                  ref={pageFlipRef}
                  rightPageNumber={rightPageNumber}
                  leftPageNumber={leftPageNumber}
                  isDouble={isDouble}
                  fontSize={fontSize}
                  readingMode={readingMode}
                  theme={theme}
                  getOutgoingElements={getOutgoingElements}
                  onInteractiveFlipComplete={handleInteractiveFlipComplete}
                />

                {/* Outer Right Layered Page-Stack Edge (borderless subtle paper stack) */}
                {isDouble && rightPageNumber > 1 && (
                  <div
                    aria-hidden="true"
                    className="book-stack-right pointer-events-none absolute top-[2px] bottom-[2px] -right-[7px] w-[7px] z-0"
                  />
                )}

                {/* Outer Left Layered Page-Stack Edge (borderless subtle paper stack) */}
                {(leftPageNumber ?? rightPageNumber) < TOTAL_MUSHAF_PAGES && (
                  <div
                    aria-hidden="true"
                    className="book-stack-left pointer-events-none absolute top-[2px] bottom-[2px] -left-[7px] w-[7px] z-0"
                  />
                )}

                {/* Natural Subtle Center Spine Fold Seam in Two-Page Spread */}
                {isDouble && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-gradient-to-b from-transparent via-[#1C1917]/20 to-transparent dark:via-black/65 z-30"
                  />
                )}

                {/* سهما التقليب في ركني الصفحة: اليسار للتالية واليمين للسابقة */}
                {([['left-1', 'الصفحة التالية', handleNextPage, ChevronLeft, rightPageNumber >= (isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES)],
                  ['right-1', 'الصفحة السابقة', handlePrevPage, ChevronRight, rightPageNumber <= 1]] as const).map(([side, label, go, Icon, off]) => (
                  <button key={side} type="button" aria-label={label} title={label} disabled={off} onClick={() => go()}
                    className={`absolute bottom-0.5 ${side} z-40 w-9 h-9 rounded-full inline-flex items-center justify-center bg-[#F1F1F1] dark:bg-[#2B2B2B] text-[#1C1917] dark:text-[#EFE9DC] cursor-pointer touch-manipulation active:scale-95 disabled:opacity-30 disabled:cursor-default`}>
                    <Icon className="w-5 h-5" />
                  </button>
                ))}

                {/* Primary (Right in RTL) Mushaf Page */}
                <div
                  ref={rightPageSlotRef}
                  className="flex flex-col min-w-0 min-h-0 h-full relative flex-1 overflow-hidden"
                >
                  {/* Realistic Physical Paper Curvature Shading Overlay */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-20 ${
                      isDouble ? 'book-curve-right' : 'book-curve-single'
                    }`}
                  />
                  <MushafPage
                    ref={rightPageHandleRef}
                    heard={Math.min(aloud.heard, rightWords.length)}
                    pageData={pageData}
                    pageNumber={rightPageNumber}
                    isLoading={isLoadingPage}
                    error={pageError}
                    onRetry={() => loadPage(rightPageNumber)}
                    readingMode={readingMode}
                    onToggleReadingMode={() =>
                      setReadingMode((m) => (m === 'trace' ? 'full' : 'trace'))
                    }
                    theme={theme}
                    onChangeTheme={setTheme}
                    fontSize={fontSize}
                    onIncreaseFont={() => setFontSize((s) => Math.min(46, s + 2))}
                    onDecreaseFont={() => setFontSize((s) => Math.max(16, s - 2))}
                    hasBookmarkOnPage={hasCurrentPageBookmark}
                    onOpenBookmarks={() => setIsBookmarkPopoverOpen(true)}
                    selectionRange={selectionRange}
                    onDoubleSelectAyah={handleDoubleSelectAyah}
                    onNextPage={handleNextPage}
                    onPrevPage={handlePrevPage}
                    onWordProgressChange={handleWordProgressChange}
                    showTopControls={!isDouble}
                    allowRightCorner={true}
                    allowLeftCorner={!isDouble}
                  />
                </div>

                {/* Facing (Left in RTL) Mushaf Page when Two-Page Spread is active */}
                {isDouble && leftPageNumber !== null && (
                  <div
                    ref={leftPageSlotRef}
                    className="flex flex-col min-w-0 min-h-0 h-full relative overflow-hidden"
                  >
                    {/* Realistic Physical Paper Curvature Shading Overlay (Mirror) */}
                    <div
                      aria-hidden="true"
                      className="book-curve-left pointer-events-none absolute inset-0 z-20"
                    />
                    <MushafPage
                      heard={Math.max(0, aloud.heard - rightWords.length)}
                      pageData={secondPageData}
                      pageNumber={leftPageNumber}
                      isLoading={isLoadingSecondPage}
                      error={secondPageError}
                      onRetry={() => loadSecondPage(leftPageNumber)}
                      readingMode={readingMode}
                      onToggleReadingMode={() =>
                        setReadingMode((m) => (m === 'trace' ? 'full' : 'trace'))
                      }
                      theme={theme}
                      onChangeTheme={setTheme}
                      fontSize={fontSize}
                      onIncreaseFont={() => setFontSize((s) => Math.min(46, s + 2))}
                      onDecreaseFont={() => setFontSize((s) => Math.max(16, s - 2))}
                      hasBookmarkOnPage={hasCurrentPageBookmark}
                      onOpenBookmarks={() => setIsBookmarkPopoverOpen(true)}
                      selectionRange={selectionRange}
                      onDoubleSelectAyah={handleDoubleSelectAyah}
                      onNextPage={handleNextPage}
                      onPrevPage={handlePrevPage}
                      onWordProgressChange={handleSecondWordProgressChange}
                      showTopControls={true}
                      allowRightCorner={false}
                      allowLeftCorner={true}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Pinned 40px Bar Directly Below Quran Page(s): [Wheel + Finger-Trace + Normal Mode] | [Page Nav Bar] | [40%-smaller Font/Bookmark/Theme Controls on Left] */}
            <div className="shrink-0 px-1.5 sm:px-2.5 md:px-3 relative z-20">
              <div className="quran-bar h-[46px] max-md:h-auto max-md:flex-wrap max-md:justify-start w-full flex items-center gap-2 sm:gap-2.5 px-2 bg-[#FAF7F0]/95 mono:bg-white/95 dark:bg-[#171512]/95 border-t border-[#E6DEC9]/80 mono:border-neutral-200 dark:border-[#2B2620]">
                <button
                  type="button"
                  aria-pressed={aloud.listening}
                  aria-label={aloud.listening ? 'إيقاف المايك' : 'القراءة بالمايك'}
                  title={aloud.listening ? 'إيقاف المايك' : 'القراءة بالمايك'}
                  onClick={() => {
                    if (aloud.listening) return aloud.stop();
                    setReadingMode('full');
                    rightPageHandleRef.current?.resetToTop();
                    aloud.start();
                  }}
                  className={`w-9 h-9 shrink-0 rounded-full inline-flex items-center justify-center cursor-pointer touch-manipulation ${
                    aloud.listening ? 'bg-[#B42318] text-white animate-pulse' : 'bg-[#F1F1F1] dark:bg-[#2B2B2B] text-[#1C1917] dark:text-[#EFE9DC]'
                  }`}
                >
                  <Mic className="w-4.5 h-4.5" />
                </button>

                <ReadingWheel
                  activeWordIdx={pageWordProgress.activeWordIdx}
                  totalWords={pageWordProgress.totalWords}
                  readingMode={readingMode}
                  onSetReadingMode={(mode) => {
                    setReadingMode(mode);
                    if (mode === 'full') {
                      rightPageHandleRef.current?.resetToTop();
                    }
                  }}
                  onStepWords={(delta) => rightPageHandleRef.current?.stepWords(delta)}
                  onStartFromFirstLine={() => rightPageHandleRef.current?.startFromFirstLine()}
                  onResetToTop={() => rightPageHandleRef.current?.resetToTop()}
                />

                <span
                  aria-hidden="true"
                  className="max-md:hidden h-5 w-px bg-[#DFD6C5] mono:bg-neutral-200 dark:bg-[#2F2A22] shrink-0"
                />

                <div className="contents max-md:order-first max-md:flex max-md:w-full max-md:h-[18px]">
                <PageNavBar
                  pageNumber={rightPageNumber}
                  secondPageNumber={leftPageNumber}
                  step={pageStep}
                  theme={theme}
                  onJumpToPage={jumpToPage}
                />
                </div>

                <span
                  aria-hidden="true"
                  className="max-md:hidden h-4 w-px bg-[#DFD6C5] mono:bg-neutral-200 dark:bg-[#2F2A22] shrink-0"
                />

                {/* 40%-Smaller Font, Bookmark & Theme Controls on the Left Side of the Scroll Bar */}
                <div className={`${window.parent !== window ? 'hidden' : 'flex'} items-center gap-1 shrink-0`}>
                  <button
                    type="button"
                    onClick={() => setFontSize((s) => Math.min(46, s + 2))}
                    aria-label="تكبير خط المصحف مع الاحتفاظ بمواضع الصفحات"
                    title="تكبير الخط (أ+)"
                    className="h-[18px] min-w-[20px] px-1 rounded border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] bg-[#F5EFE2] mono:bg-white dark:bg-[#24211C] hover:border-[#14532D] mono:hover:border-black dark:hover:border-[#4ADE80] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] font-surah text-[9px] font-bold leading-none inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    أ+
                  </button>

                  <button
                    type="button"
                    onClick={() => setFontSize((s) => Math.max(16, s - 2))}
                    aria-label="تصغير خط المصحف مع الاحتفاظ بمواضع الصفحات"
                    title="تصغير الخط (أ−)"
                    className="h-[18px] min-w-[20px] px-1 rounded border border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] bg-[#F5EFE2] mono:bg-white dark:bg-[#24211C] hover:border-[#14532D] mono:hover:border-black dark:hover:border-[#4ADE80] text-[#1C1917] mono:text-black dark:text-[#F2ECE0] font-surah text-[9px] font-bold leading-none inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    أ−
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsBookmarkPopoverOpen(true)}
                    aria-label="علامة الوقف والتحديد بالآية أو رأس السورة أو الصفحة"
                    title="تحديد علامة (آية / رأس سورة / صفحة)"
                    className={`h-[18px] w-[18px] rounded border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      hasCurrentPageBookmark
                        ? 'border-[#14532D] mono:border-black dark:border-[#4ADE80] bg-[#14532D]/12 mono:bg-neutral-100 dark:bg-[#4ADE80]/15 text-[#14532D] mono:text-black dark:text-[#4ADE80]'
                        : 'border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] bg-[#F5EFE2] mono:bg-white dark:bg-[#24211C] text-[#7A6F5D] mono:text-neutral-600 dark:text-[#9E9484] hover:border-[#14532D] mono:hover:border-black hover:text-[#14532D] mono:hover:text-black'
                    }`}
                  >
                    <Bookmark
                      className="w-2.5 h-2.5"
                      fill={hasCurrentPageBookmark ? 'currentColor' : 'none'}
                    />
                  </button>

                  <span
                    aria-hidden="true"
                    className="h-3 w-px bg-[#D5CBB7] mono:bg-neutral-300 dark:bg-[#3A342B] mx-0.5 shrink-0"
                  />

                  <div
                    role="radiogroup"
                    aria-label="وضع الإضاءة والألوان"
                    className="flex items-center gap-1"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={theme === 'paper'}
                      aria-label="الوضع النهاري الورقي"
                      title="الوضع النهاري"
                      onClick={() => setTheme('paper')}
                      className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                        theme === 'paper'
                          ? 'bg-[#14532D] border-[#14532D] text-[#FCF9F2]'
                          : 'bg-[#F5EFE2] mono:bg-white dark:bg-[#24211C] border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] hover:border-[#8A6A3B]'
                      }`}
                    >
                      <Sun className="w-2.5 h-2.5" />
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={theme === 'mono'}
                      aria-label="وضع الكشّاف"
                      title="الكشّاف"
                      onClick={() => setTheme('mono')}
                      className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                        theme === 'mono'
                          ? 'bg-black border-black text-white'
                          : 'bg-[#F5EFE2] mono:bg-white dark:bg-[#24211C] border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] hover:border-neutral-500'
                      }`}
                    >
                      <Flashlight className="w-2.5 h-2.5" />
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={theme === 'dark'}
                      aria-label="الوضع الليلي"
                      title="الوضع الليلي"
                      onClick={() => setTheme('dark')}
                      className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                        theme === 'dark'
                          ? 'bg-[#EAE4D8] border-[#EAE4D8] text-[#171512]'
                          : 'bg-[#F5EFE2] mono:bg-white dark:bg-[#24211C] border-[#D8CEBC] mono:border-neutral-300 dark:border-[#3A342B] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] hover:border-[#1C1917]'
                      }`}
                    >
                      <Moon className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        )}
      </main>

      {/* Double-Tap Ayah Range Selection Popover */}
      {selectionRange && (
        <AyahRangePopover
          selection={selectionRange}
          onChangeEndAyah={(newEnd) =>
            setSelectionRange((prev) => (prev ? { ...prev, toAyah: newEnd } : null))
          }
          onCopyRange={handleCopyRange}
          onSaveFavorite={handleSaveFavorite}
          onClose={() => setSelectionRange(null)}
        />
      )}

      {/* Quick Bookmark Popover (Ayah / Surah Header / Page) */}
      <BookmarkPopover
        isOpen={isBookmarkPopoverOpen}
        pageNumber={rightPageNumber}
        surah={currentSurah}
        pageAyahs={visiblePageAyahs}
        bookmarks={bookmarks}
        onAddBookmark={handleAddBookmark}
        onDeleteBookmark={(id) => {
          setBookmarks((prev) => prev.filter((b) => b.id !== id));
          showToast('تم حذف العلامة');
        }}
        onJumpToBookmark={(bm) =>
          activeSection === 'quran'
            ? jumpToPage(bm.pageNumber)
            : handleOpenQuranFromSection(bm.pageNumber)
        }
        onClose={() => setIsBookmarkPopoverOpen(false)}
      />

      {/* Favorites Drawer */}
      <FavoritesDrawer
        isOpen={isFavoritesDrawerOpen}
        favorites={favorites}
        onCopyFavorite={handleCopyFavorite}
        onJumpToFavorite={(p) =>
          activeSection === 'quran' ? jumpToPage(p) : handleOpenQuranFromSection(p)
        }
        onDeleteFavorite={(id) => {
          setFavorites((prev) => prev.filter((item) => item.id !== id));
          showToast('تم حذف المقطع من المفضلة');
        }}
        onClose={() => setIsFavoritesDrawerOpen(false)}
      />

      {/* Goal Creation & Previous Goal Append Modal */}
      <GoalModal
        isOpen={goalModalState.open}
        mode={goalModalState.mode}
        targetGoal={targetGoalForModal}
        currentPage={rightPageNumber}
        currentSurah={currentSurah}
        avgSecondsPerPage={avgSecondsPerPage}
        onCreateGoal={handleCreateGoal}
        onAppendToGoal={handleAppendToGoal}
        onDeleteGoal={handleDeleteGoal}
        onClose={() => setGoalModalState((prev) => ({ ...prev, open: false }))}
      />

      {/* Subtle Confirmation Toast */}
      {isPlanSheetOpen && (
        <PlanSheet
          khatma={khatma.current}
          onStartKhatma={khatma.start}
          onCancelKhatma={khatma.cancel}
          plans={daily.plans}
          onAddPlan={daily.add}
          onRemovePlan={daily.remove}
          onJump={(page) => jumpToPage(page)}
          recordSeconds={record.current.seconds}
          recorded={record.byPlan}
          onAddRecord={(id) => {
            daily.addPages(id, record.current.pages);
            record.addTo(id);
            showToast('أُضيفت التسجيلة إلى الخطة');
          }}
          onClose={() => setIsPlanSheetOpen(false)}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-18 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1C1917] mono:bg-black dark:bg-[#F2ECE0] text-[#FCF9F2] dark:text-[#1C1917] text-xs font-medium shadow-lg whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
