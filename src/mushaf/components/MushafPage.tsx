import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AyahItem, MushafPageData, ReadingMode, ReadingTheme } from '../types/quran';
import { getPrimarySurahForPage, toArabicDigits, TOTAL_MUSHAF_PAGES } from '../data/surahs';
import { countArabicLetters } from '../services/quranApi';
import { SurahHeader } from './SurahHeader';
import { QuranMedallion } from './QuranOrnament';

export interface MushafPageHandle {
  stepWords: (delta: number) => void;
  startFromFirstLine: () => void;
  resetToTop: () => void;
}

export interface AyahSelectionRange {
  surahNumber: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  anchorRect: { top: number; left: number; width: number; height: number };
}

export interface PageWordProgress {
  activeWordIdx: number | null;
  totalWords: number;
  totalLetters: number;
  /** Number of words reached/read so far on this page (inclusive of current + next word) */
  reachedWords: number;
  /** Number of letters in reached words on this page */
  reachedLetters: number;
  /** Delta of newly read words since previous update (for live WPM tracking) */
  newlyReadDelta: number;
}

interface MushafPageProps {
  pageData: MushafPageData | null;
  pageNumber: number;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  readingMode: ReadingMode;
  onToggleReadingMode: () => void;
  theme: ReadingTheme;
  onChangeTheme: (theme: ReadingTheme) => void;
  fontSize: number;
  onIncreaseFont: () => void;
  onDecreaseFont: () => void;
  hasBookmarkOnPage: boolean;
  onOpenBookmarks: () => void;
  selectionRange: AyahSelectionRange | null;
  onDoubleSelectAyah: (ayah: AyahItem, rect: DOMRect) => void;
  onNextPage: (corner?: 'top' | 'bottom') => void;
  onPrevPage: (corner?: 'top' | 'bottom') => void;
  onWordProgressChange?: (progress: PageWordProgress) => void;
  showTopControls?: boolean;
  allowLeftCorner?: boolean;
  allowRightCorner?: boolean;
  /** عدد كلمات هذه الصفحة التي قُرئت بالمايك: تصير رمادية */
  heard?: number;
}

interface IndexedAyah {
  ayah: AyahItem;
  words: { text: string; globalIdx: number; letters: number }[];
}

interface LineMetric {
  top: number;
  height: number;
}

interface WordMetric {
  left: number;
  width: number;
  centerX: number;
  top: number;
  height: number;
}

export const MushafPage = forwardRef<MushafPageHandle, MushafPageProps>(({
  pageData,
  pageNumber,
  isLoading,
  error,
  onRetry,
  readingMode,
  theme,
  onChangeTheme,
  fontSize,
  onIncreaseFont,
  onDecreaseFont,
  hasBookmarkOnPage,
  onOpenBookmarks,
  selectionRange,
  onDoubleSelectAyah,
  onNextPage,
  onPrevPage,
  onWordProgressChange,
  showTopControls = true,
  allowLeftCorner = true,
  allowRightCorner = true,
  heard = 0,
}, ref) => {
  const [activeWordIdx, setActiveWordIdx] = useState<number | null>(null);
  const [isTracingActive, setIsTracingActive] = useState(false);

  // Track furthest reached word index on this page to avoid double-counting WPM when rewinding
  const maxReachedIdxRef = useRef<number>(-1);

  // Measured visual line index per word, bounding metrics per line & per word (for magnetic red caret)
  const [wordLineMap, setWordLineMap] = useState<Record<number, number>>({});
  const [lineMetrics, setLineMetrics] = useState<LineMetric[]>([]);
  const [wordMetrics, setWordMetrics] = useState<Record<number, WordMetric>>({});

  // Pointer & double-tap tracking
  const isPointerDownRef = useRef(false);
  const downPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const movedDistRef = useRef(0);
  const lastTapRef = useRef<{ ayahKey: string; time: number }>({ ayahKey: '', time: 0 });
  const textContainerRef = useRef<HTMLDivElement | null>(null);
  const textContentRef = useRef<HTMLDivElement | null>(null);
  const effectiveFontSizeRef = useRef<number>(fontSize);

  // Build indexed words + letter counts for every ayah on the page
  const { indexedAyahs, totalWords, totalLetters, cumulativeLetters } = useMemo(() => {
    if (!pageData) {
      return {
        indexedAyahs: [] as IndexedAyah[],
        totalWords: 0,
        totalLetters: 0,
        cumulativeLetters: [] as number[],
      };
    }
    let cursor = 0;
    let letterSum = 0;
    const cumLetters: number[] = [];

    const list: IndexedAyah[] = pageData.ayahs.map((ayah) => {
      const tokens = ayah.text.split(/\s+/).filter(Boolean);
      const words = tokens.map((wordText) => {
        const letters = countArabicLetters(wordText);
        letterSum += letters;
        cumLetters.push(letterSum);
        return {
          text: wordText,
          globalIdx: cursor++,
          letters,
        };
      });
      return { ayah, words };
    });

    return {
      indexedAyahs: list,
      totalWords: cursor,
      totalLetters: letterSum,
      cumulativeLetters: cumLetters,
    };
  }, [pageData]);

  // Measure actual rendered visual lines of all words (handles responsive wrapping & font sizes)
  const measureVisualLines = useCallback(() => {
    const container = textContainerRef.current;
    if (!container) return;
    const spans = container.querySelectorAll<HTMLElement>('[data-word-idx]');
    if (spans.length === 0) {
      setWordLineMap({});
      setLineMetrics([]);
      setWordMetrics({});
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const nextWordMetrics: Record<number, WordMetric> = {};
    const groups: {
      topSum: number;
      count: number;
      minTop: number;
      maxBottom: number;
      indices: number[];
    }[] = [];

    const effFont = effectiveFontSizeRef.current;

    for (let i = 0; i < spans.length; i++) {
      const el = spans[i];
      const idx = Number(el.dataset.wordIdx);
      if (Number.isNaN(idx)) continue;
      const rect = el.getBoundingClientRect();
      const relLeft = rect.left - containerRect.left;
      const relTop = rect.top - containerRect.top;
      const relBottom = rect.bottom - containerRect.top;
      const midY = (relTop + relBottom) / 2;

      nextWordMetrics[idx] = {
        left: relLeft,
        width: rect.width,
        centerX: relLeft + rect.width / 2,
        top: relTop,
        height: Math.max(effFont * 1.25, rect.height),
      };

      let matchedGroup = groups.find(
        (g) => Math.abs(g.topSum / g.count - midY) < Math.max(12, effFont * 0.62)
      );
      if (!matchedGroup) {
        matchedGroup = {
          topSum: midY,
          count: 1,
          minTop: relTop,
          maxBottom: relBottom,
          indices: [idx],
        };
        groups.push(matchedGroup);
      } else {
        matchedGroup.topSum += midY;
        matchedGroup.count += 1;
        matchedGroup.minTop = Math.min(matchedGroup.minTop, relTop);
        matchedGroup.maxBottom = Math.max(matchedGroup.maxBottom, relBottom);
        matchedGroup.indices.push(idx);
      }
    }

    groups.sort((a, b) => a.topSum / a.count - b.topSum / b.count);

    const nextMap: Record<number, number> = {};
    const nextMetrics: LineMetric[] = [];
    groups.forEach((g, lineIdx) => {
      g.indices.forEach((wIdx) => {
        nextMap[wIdx] = lineIdx;
      });
      nextMetrics.push({
        top: g.minTop,
        height: Math.max(effFont * 1.4, g.maxBottom - g.minTop),
      });
    });

    setWordLineMap(nextMap);
    setLineMetrics(nextMetrics);
    setWordMetrics(nextWordMetrics);
  }, []);

  // Automatically fit the entire Mushaf page (start to end) inside the viewport with zero scrolling
  const fitPageAndMeasure = useCallback(() => {
    const container = textContainerRef.current;
    const content = textContentRef.current;

    if (container && content) {
      const style = window.getComputedStyle(container);
      const padTop = parseFloat(style.paddingTop) || 0;
      const padBottom = parseFloat(style.paddingBottom) || 0;
      const availableH = Math.max(80, container.clientHeight - padTop - padBottom - 4);

      const applyFontSpec = (f: number) => {
        const minF = 10.5;
        const maxF = Math.max(minF + 1, fontSize);
        const ratio = Math.max(0, Math.min(1, (f - minF) / (maxF - minF)));
        const lh = 1.48 + 0.78 * ratio;
        const surahScale = Math.max(0.56, Math.min(1, f / 23));
        content.style.fontSize = `${f.toFixed(2)}px`;
        content.style.lineHeight = lh.toFixed(3);
        content.style.setProperty('--surah-scale', surahScale.toFixed(3));
      };

      // Try user's preferred font size first
      applyFontSpec(fontSize);

      if (content.scrollHeight <= availableH) {
        effectiveFontSizeRef.current = fontSize;
      } else {
        let lo = 10.5;
        let hi = fontSize;
        let best = lo;

        for (let iter = 0; iter < 8; iter++) {
          const mid = (lo + hi) / 2;
          applyFontSpec(mid);
          if (content.scrollHeight <= availableH) {
            best = mid;
            lo = mid;
          } else {
            hi = mid;
          }
        }

        applyFontSpec(best);
        // Ultra-compact safety fallback on very short mobile/landscape viewports
        if (content.scrollHeight > availableH) {
          content.style.fontSize = '9.5px';
          content.style.lineHeight = '1.36';
          content.style.setProperty('--surah-scale', '0.5');
          effectiveFontSizeRef.current = 9.5;
        } else {
          effectiveFontSizeRef.current = best;
        }
      }
    }

    measureVisualLines();
  }, [fontSize, measureVisualLines]);

  useLayoutEffect(() => {
    fitPageAndMeasure();
    const container = textContainerRef.current;
    if (!container) return;

    const ro = new ResizeObserver(() => {
      fitPageAndMeasure();
    });
    ro.observe(container);

    let active = true;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (active) fitPageAndMeasure();
      });
    }

    return () => {
      active = false;
      ro.disconnect();
    };
  }, [pageData, fontSize, fitPageAndMeasure]);

  const activeLineIdx =
    readingMode === 'trace' && activeWordIdx !== null && wordLineMap[activeWordIdx] !== undefined
      ? wordLineMap[activeWordIdx]
      : null;

  const activeLineMetric =
    activeLineIdx !== null && lineMetrics[activeLineIdx] ? lineMetrics[activeLineIdx] : null;

  const activeWordMetric =
    readingMode === 'trace' && activeWordIdx !== null && wordMetrics[activeWordIdx]
      ? wordMetrics[activeWordIdx]
      : null;

  // Reset active word & max reached counter when page changes
  useEffect(() => {
    setActiveWordIdx(null);
    setIsTracingActive(false);
    maxReachedIdxRef.current = -1;
  }, [pageNumber]);

  // Emit live word/letter progress whenever activeWordIdx or page changes
  useEffect(() => {
    const reachedWords =
      activeWordIdx === null ? 0 : Math.min(totalWords, activeWordIdx + 2);
    const reachedLetters =
      reachedWords > 0 && cumulativeLetters.length >= reachedWords
        ? cumulativeLetters[reachedWords - 1]
        : 0;

    let newlyReadDelta = 0;
    if (activeWordIdx !== null) {
      const endIdx = Math.min(totalWords - 1, activeWordIdx + 1);
      if (endIdx > maxReachedIdxRef.current) {
        const rawDelta = endIdx - maxReachedIdxRef.current;
        // Guard against huge jumps if user taps the bottom of the page randomly (cap single-jump WPM spike to <= 6 words)
        newlyReadDelta = Math.min(6, rawDelta);
        maxReachedIdxRef.current = endIdx;
      }
    }

    onWordProgressChange?.({
      activeWordIdx,
      totalWords,
      totalLetters,
      reachedWords,
      reachedLetters,
      newlyReadDelta,
    });
  }, [activeWordIdx, totalWords, totalLetters, cumulativeLetters, onWordProgressChange]);

  // External thumb wheel handler: left drag advances (+2 words), right drag moves back (-2 words)
  const handleWheelStepWords = useCallback(
    (delta: number) => {
      if (totalWords <= 0) return;
      setActiveWordIdx((prev) => {
        if (delta > 0) {
          if (prev === null) return 0; // Start automatically from the very first line
          const next = prev + delta;
          if (next >= totalWords) {
            // Reached end of page: if more pages exist, smoothly turn to next page on continued spin
            if (pageNumber < TOTAL_MUSHAF_PAGES) {
              setTimeout(() => onNextPage('bottom'), 120);
            }
            return Math.max(0, totalWords - 1);
          }
          return next;
        } else {
          if (prev === null) return 0;
          return Math.max(0, prev + delta);
        }
      });
    },
    [totalWords, pageNumber, onNextPage]
  );

  const handleStartFromFirstLine = useCallback(() => {
    if (totalWords <= 0) return;
    setActiveWordIdx(0);
  }, [totalWords]);

  useImperativeHandle(
    ref,
    () => ({
      stepWords: handleWheelStepWords,
      startFromFirstLine: handleStartFromFirstLine,
      resetToTop: () => setActiveWordIdx(null),
    }),
    [handleWheelStepWords, handleStartFromFirstLine]
  );

  // Sense word at exact pointer coordinates (or nearest word on same line if over whitespace)
  const senseWordAtPoint = useCallback((clientX: number, clientY: number): number | null => {
    const directEl = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
    const wordEl = directEl?.closest('[data-word-idx]') as HTMLElement | null;
    if (wordEl) {
      const idx = Number(wordEl.dataset.wordIdx);
      if (!Number.isNaN(idx)) return idx;
    }

    const container = textContainerRef.current;
    if (!container) return null;
    const spans = container.querySelectorAll<HTMLElement>('[data-word-idx]');
    let bestIdx: number | null = null;
    let bestDist = 14;

    for (let i = 0; i < spans.length; i++) {
      const rect = spans[i].getBoundingClientRect();
      if (clientY < rect.top - 16 || clientY > rect.bottom + 16) continue;
      const dx =
        clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
      const dy =
        clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = Number(spans[i].dataset.wordIdx);
      }
    }
    return bestIdx;
  }, []);

  const handleTextPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    isPointerDownRef.current = true;
    downPosRef.current = { x: e.clientX, y: e.clientY };
    movedDistRef.current = 0;

    if (readingMode === 'trace') {
      setIsTracingActive(true);
      const idx = senseWordAtPoint(e.clientX, e.clientY);
      if (idx !== null) {
        setActiveWordIdx(idx);
      }
    }
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const dist = Math.hypot(e.clientX - downPosRef.current.x, e.clientY - downPosRef.current.y);
    if (dist > movedDistRef.current) {
      movedDistRef.current = dist;
    }

    if (readingMode !== 'trace') return;

    // Laptop/mouse strictly requires pressing while dragging
    if (e.pointerType === 'mouse') {
      if (!isPointerDownRef.current || (e.buttons & 1) !== 1) return;
    } else {
      if (!isPointerDownRef.current) return;
    }

    const idx = senseWordAtPoint(e.clientX, e.clientY);
    if (idx !== null) {
      setActiveWordIdx((prev) => (prev === idx ? prev : idx));
    }
  };

  const handleTextPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasTap = movedDistRef.current < 14;
    const wasDown = isPointerDownRef.current;
    isPointerDownRef.current = false;
    setIsTracingActive(false);

    // سحب أفقي يقلب الصفحة (المصحف عربي: السحب يمينًا للتالية)؛ وفي تتبع الإصبع يبقى السحب للتتبع
    const dx = e.clientX - downPosRef.current.x;
    if (wasDown && readingMode !== 'trace' && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - downPosRef.current.y)) {
      (dx > 0 ? onNextPage : onPrevPage)();
      return;
    }

    if (wasTap && e.pointerType !== 'mouse') {
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const ayahEl = target?.closest('[data-ayah-key]') as HTMLElement | null;
      if (ayahEl && pageData) {
        const ayahKey = ayahEl.dataset.ayahKey || '';
        const now = Date.now();
        if (lastTapRef.current.ayahKey === ayahKey && now - lastTapRef.current.time < 360) {
          lastTapRef.current = { ayahKey: '', time: 0 };
          const found = pageData.ayahs.find(
            (a) => `${a.surahNumber}:${a.numberInSurah}` === ayahKey
          );
          if (found) {
            onDoubleSelectAyah(found, ayahEl.getBoundingClientRect());
          }
        } else {
          lastTapRef.current = { ayahKey, time: now };
        }
      }
    }
  };

  const handleTextPointerCancel = () => {
    isPointerDownRef.current = false;
    setIsTracingActive(false);
  };

  useEffect(() => {
    const onWindowUp = () => {
      isPointerDownRef.current = false;
      setIsTracingActive(false);
    };
    window.addEventListener('pointerup', onWindowUp);
    return () => window.removeEventListener('pointerup', onWindowUp);
  }, []);

  const primarySurah = getPrimarySurahForPage(pageNumber);

  const isAyahInSelection = (ayah: AyahItem) => {
    if (!selectionRange) return false;
    return (
      ayah.surahNumber === selectionRange.surahNumber &&
      ayah.numberInSurah >= selectionRange.fromAyah &&
      ayah.numberInSurah <= selectionRange.toAyah
    );
  };

  return (
    <div className="relative flex-1 min-h-0 h-full flex flex-col min-w-0 overflow-hidden">
      {/* Page Top Header inside the borderless Mushaf sheet (20px height, 50% smaller font) */}
      <div className="relative z-10 shrink-0 h-[20px] px-2.5 sm:px-3.5 md:px-4">
        <div className="h-full flex items-center justify-between gap-2 border-b border-[#E7DFCF] mono:border-neutral-200 dark:border-[#2D2822] text-[6.5px] sm:text-[7px] leading-none text-[#786D5B] mono:text-neutral-500 dark:text-[#9E9484]">
          <span className="font-surah text-[7.5px] sm:text-[8.5px] leading-none font-bold text-[#3D372E] mono:text-neutral-900 dark:text-[#DFD7C8]">
            {primarySurah.name}
          </span>

          <div className="flex items-center gap-1.5 tabular-nums leading-none">
            <span>الجزء {toArabicDigits(pageData?.juz ?? primarySurah.juz)}</span>
            <span aria-hidden="true">·</span>
            <span>صفحة {toArabicDigits(pageNumber)}</span>
          </div>
        </div>
      </div>

      {/* Quran Text Body with tight center & outer margins so the font scales larger — auto-fitted start-to-end with zero scroll */}
      <div
        ref={textContainerRef}
        onPointerDown={handleTextPointerDown}
        onPointerMove={handleTextPointerMove}
        onPointerUp={handleTextPointerUp}
        onPointerCancel={handleTextPointerCancel}
        style={{
          touchAction: readingMode === 'trace' ? 'none' : 'pan-y',
        }}
        className={`relative z-10 flex-1 min-h-0 overflow-hidden px-2.5 sm:px-3.5 md:px-4 py-1 flex flex-col justify-center select-none ${
          readingMode === 'trace'
            ? isTracingActive
              ? 'cursor-grabbing'
              : 'cursor-text'
            : 'cursor-default'
        }`}
      >
        {/* Pure White Borderless Illuminated Active-Line Band ("السطر المضاء يكون أبيض تماماً") */}
        {readingMode === 'trace' && activeLineMetric && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1 sm:inset-x-2 top-0 z-0 rounded-lg"
            style={{
              height: `${activeLineMetric.height + 16}px`,
              transform: `translate3d(0, ${Math.max(0, activeLineMetric.top - 8)}px, 0)`,
              transition: 'transform 520ms cubic-bezier(0.25, 0.6, 0.3, 1), opacity 300ms ease',
            }}
          >
            {/* Pure #FFFFFF solid white illuminated band behind the active line */}
            <div className="quran-lit absolute inset-0 bg-white mono:bg-white dark:bg-[#595959] rounded-lg shadow-[0_0_24px_rgba(255,255,255,0.95)] mono:shadow-[0_0_16px_rgba(0,0,0,0.04)] dark:shadow-[0_0_24px_rgba(255,255,255,0.05)]" />
          </div>
        )}

        {isLoading && !pageData ? (
          <div className="relative z-10 py-20 flex flex-col items-center justify-center gap-3 text-[#786D5B] mono:text-neutral-500 dark:text-[#9E9484]">
            <div className="w-7 h-7 rounded-full border-2 border-[#D9CEB8] border-t-[#14532D] mono:border-neutral-200 mono:border-t-black dark:border-[#3A342C] dark:border-t-[#4ADE80] animate-spin" />
            <p className="text-sm">جارٍ تحميل صفحة {toArabicDigits(pageNumber)} من المصحف الشريف...</p>
          </div>
        ) : error && !pageData ? (
          <div className="relative z-10 py-20 flex flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm text-[#786D5B] mono:text-neutral-600 dark:text-[#A39A8B] max-w-sm">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-2 text-xs font-medium bg-[#14532D] mono:bg-black text-[#FCF9F2] rounded-md hover:bg-[#114224] mono:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <div
            ref={textContentRef}
            className="relative z-10 font-quran text-justify [text-align-last:center] w-full"
            style={{ fontSize: `${fontSize}px`, lineHeight: 2.24 }}
            dir="rtl"
          >
            {indexedAyahs.map(({ ayah, words }) => {
              const isSurahStart = ayah.numberInSurah === 1;
              const isSelected = isAyahInSelection(ayah);
              const ayahKey = `${ayah.surahNumber}:${ayah.numberInSurah}`;

              const isAyahWordHighlighted =
                activeWordIdx !== null &&
                words.some((w) => w.globalIdx === activeWordIdx || w.globalIdx === activeWordIdx + 1);

              let medallionColorClass = 'text-[#DDD9D0] mono:text-[#E2E2E2] dark:text-[#38352F]';
              if (isSelected || readingMode === 'full' || isAyahWordHighlighted) {
                medallionColorClass = 'text-[#8A6A3B] mono:text-black dark:text-[#D2B275]';
              }

              if (words.length && words[words.length - 1].globalIdx < heard) {
                medallionColorClass = 'text-[#B0B0B0] dark:text-[#6E6E6E]';
              }

              return (
                <React.Fragment key={ayah.number}>
                  {isSurahStart && <SurahHeader surahNumber={ayah.surahNumber} />}
                  <span
                    data-ayah-key={ayahKey}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onDoubleSelectAyah(ayah, e.currentTarget.getBoundingClientRect());
                    }}
                    className={`inline transition-colors duration-200 ${
                      isSelected
                        ? 'bg-[#14532D]/12 mono:bg-neutral-200/80 dark:bg-[#4ADE80]/18 rounded-[3px] py-0.5'
                        : ''
                    }`}
                  >
                    {words.map((word) => {
                      const isPrimaryFocus =
                        readingMode === 'trace' &&
                        activeWordIdx !== null &&
                        word.globalIdx === activeWordIdx;
                      const isNextFocus =
                        readingMode === 'trace' &&
                        activeWordIdx !== null &&
                        word.globalIdx === activeWordIdx + 1;

                      // the word just read stays visible too
                      const isPreviousFocus =
                        readingMode === 'trace' &&
                        activeWordIdx !== null &&
                        word.globalIdx === activeWordIdx - 1;

                      let wordColorClass = '';
                      if (word.globalIdx < heard) {
                        wordColorClass = 'text-[#B0B0B0] mono:text-[#B0B0B0] dark:text-[#6E6E6E]';
                      } else if (isSelected) {
                        wordColorClass = 'text-[#0E0D0B] mono:text-black dark:text-[#FAF6EE]';
                      } else if (readingMode === 'full') {
                        wordColorClass = 'text-[#181613] mono:text-black dark:text-[#EFE9DC]';
                      } else if (isPrimaryFocus) {
                        wordColorClass =
                          'text-[#090908] mono:text-black dark:text-[#FFFFFF] bg-[#16A34A]/25 rounded-[4px]';
                      } else if (isNextFocus || isPreviousFocus) {
                        wordColorClass = 'text-[#090908] mono:text-black dark:text-[#FFFFFF]';
                      } else {
                        // All unread words (both on the illuminated active line and non-illuminated lines)
                        // share the exact soft light-gray shade from the reference image
                        wordColorClass = 'text-[#DDD9D0] mono:text-[#E2E2E2] dark:text-[#36332D]';
                      }

                      return (
                        <React.Fragment key={word.globalIdx}>
                          <span
                            data-word-idx={word.globalIdx}
                            className={`quran-word inline-block px-[2px] ${wordColorClass}`}
                          >
                            {word.text}
                          </span>{' '}
                        </React.Fragment>
                      );
                    })}

                    {/* Authentic Madani Mushaf Ayah End Rosette Medallion */}
                    <QuranMedallion
                      number={ayah.numberInSurah}
                      variant="ayah"
                      className={medallionColorClass}
                      title={`الآية ${toArabicDigits(ayah.numberInSurah)} — انقر مرتين للتحديد`}
                    />{' '}
                  </span>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Quiet Mushaf Page Number Footer */}
      {/* Lama: رقم الصفحة كبير داخل دائرة الآية نفسها، بيج، في وسط الخط */}
      <div className="relative z-20 shrink-0 px-6 pb-1 flex items-center gap-2 select-none pointer-events-none text-[#B39469]">
        <span className="flex-1 h-px bg-current opacity-50" />
        <span className="text-[34px] leading-none flex">
          <QuranMedallion number={pageNumber} variant="ayah" title={`صفحة ${toArabicDigits(pageNumber)}`} />
        </span>
        <span className="flex-1 h-px bg-current opacity-50" />
      </div>
      {/* بريد لمى: النقر ينسخه ويفتح صفحتها */}
      <a
        href="https://lama-alkalbi-portfolio.web.app/#about"
        target="_blank"
        rel="noopener noreferrer"
        dir="ltr"
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard?.writeText('lama.alkalbi@outlook.sa').catch(() => {});
        }}
        className="hidden md:block relative z-20 shrink-0 self-center px-3 pb-1 text-[7px] leading-none text-[#8A7F6E] dark:text-[#8E8475]"
      >
        lama.alkalbi@outlook.sa
      </a>
    </div>
  );
});

MushafPage.displayName = 'MushafPage';
