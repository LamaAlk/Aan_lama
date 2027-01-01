import React, { useEffect, useRef, useState } from 'react';
import { ReadingGoal, SurahMeta } from '../types/quran';
import {
  formatClockArabic,
  formatDurationArabic,
  toArabicDigits,
  TOTAL_MUSHAF_PAGES,
} from '../data/surahs';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FolderPlus,
  Pause,
  Play,
  Plus,
  Target,
} from 'lucide-react';
import { ZeroIcon } from './ZeroIcon';

function formatNumberArabic(value: number): string {
  const safe = Math.max(0, Math.round(value));
  const withCommas = safe.toLocaleString('en-US');
  return toArabicDigits(withCommas).replace(/,/g, '٬');
}

interface DonutRingProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  accentColor: string;
  trackColorClass?: string;
  children: React.ReactNode;
}

const DonutRing: React.FC<DonutRingProps> = ({
  progress,
  size = 132,
  strokeWidth = 8,
  accentColor,
  trackColorClass = 'text-[#E7DFD1] dark:text-[#2D2821]',
  children,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={trackColorClass}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        {children}
      </div>
    </div>
  );
};

interface WordsVelocityChartProps {
  /** Recent 10-second interval word counts (rolling history for sparkline bars) */
  buckets: number[];
  wordsPerMinute: number;
  sessionWordsRead: number;
  totalSessionSeconds: number;
}

const WordsVelocityChart: React.FC<WordsVelocityChartProps> = ({
  buckets,
  wordsPerMinute,
  sessionWordsRead,
  totalSessionSeconds,
}) => {
  const displayBuckets = buckets.length > 0 ? buckets : [0, 0, 0, 0, 0, 0, 0, 0];
  const maxVal = Math.max(8, ...displayBuckets);
  const width = 160;
  const height = 30;
  const barGap = 4;
  const barWidth = (width - barGap * (displayBuckets.length - 1)) / displayBuckets.length;

  return (
    <section className="flex flex-col items-center text-center w-full pt-1.5 border-t border-[#E5DDD0] mono:border-neutral-200 dark:border-[#2E2922]">
      <h3 className="text-[9.5px] font-semibold text-[#3D372E] mono:text-neutral-800 dark:text-[#E2DACB] leading-tight">
        معدل الكلمات والزمن
      </h3>

      {/* Live WPM Headline */}
      <div className="flex items-baseline justify-center gap-1 tabular-nums mt-0.5">
        <span className="text-sm font-bold text-[#14532D] mono:text-black dark:text-[#4ADE80] leading-none">
          {toArabicDigits(wordsPerMinute)}
        </span>
        <span className="text-[9px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">كلمة / دقيقة</span>
      </div>

      {/* Precision SVG Cadence Chart (Words over Time) */}
      <div className="w-full mt-1 px-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-7 overflow-visible"
          aria-label="رسم بياني لمعدل قراءة الكلمات مقابل الزمن"
        >
          {/* Baseline hairline */}
          <line
            x1="0"
            y1={height - 1}
            x2={width}
            y2={height - 1}
            stroke="currentColor"
            strokeWidth="1"
            className="text-[#E5DDD0] mono:text-neutral-200 dark:text-[#2E2922]"
          />
          {displayBuckets.map((val, i) => {
            const barH = Math.max(2.5, (val / maxVal) * (height - 5));
            const x = i * (barWidth + barGap);
            const y = height - 2 - barH;
            const isLatest = i === displayBuckets.length - 1;
            return (
              <rect
                key={i}
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx="1.5"
                className={
                  isLatest && val > 0
                    ? 'fill-[#14532D] mono:fill-black dark:fill-[#4ADE80]'
                    : val > 0
                    ? 'fill-[#8A6A3B]/75 mono:fill-neutral-500 dark:fill-[#C4A46D]/75'
                    : 'fill-[#E2DACB] mono:fill-neutral-200 dark:fill-[#2C2721]'
                }
                style={{ transition: 'height 250ms ease, y 250ms ease' }}
              />
            );
          })}
        </svg>
      </div>

      {/* Clean unboxed word & time metrics */}
      <div className="mt-1 w-full space-y-0.5 text-[9.5px] leading-tight tabular-nums">
        <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484]">
          <span>كلمات مقروءة</span>
          <span className="font-semibold text-[#1C1917] mono:text-black dark:text-[#EAE4D8]">
            {formatNumberArabic(sessionWordsRead)} كلمة
          </span>
        </div>
        <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484]">
          <span>زمن الجلسة</span>
          <span className="font-medium text-[#1C1917] mono:text-neutral-900 dark:text-[#EAE4D8]">
            {formatClockArabic(totalSessionSeconds)}
          </span>
        </div>
      </div>
    </section>
  );
};

interface AnalyticsMarginProps {
  /** Where the page's view, info and favourites buttons sit while the margin is open. */
  onControlsSlot?: (el: HTMLDivElement | null) => void;
  pageNumber: number;
  surah: SurahMeta;
  isMono?: boolean;
  currentPageDwellSeconds: number;
  avgSecondsPerPage: number;
  isUsingMeasuredAvg: boolean;
  visitedPagesCount: number;
  remainingSurahWords: number;
  remainingSurahLetters: number;
  surahWordsTotal: number;
  onOpenPlans: () => void;
  recording: { seconds: number; words: number; pages: number; running: boolean };
  onRecordStart: () => void;
  onRecordStop: () => void;
  /** one press: back to the last recording; two presses: zero it */
  onRecordBack: () => void;
  onRecordReset: () => void;
  wordsPerMinute: number;
  sessionWordsRead: number;
  totalSessionSeconds: number;
  wordRateBuckets: number[];
  isTimerPaused: boolean;
  onTogglePause: () => void;
  onResetStats: () => void;
  goals: ReadingGoal[];
  activeGoalId: string | null;
  onOpenNewGoal: () => void;
  onOpenAppendGoal: (goalId: string) => void;
  onSelectActiveGoal: (goalId: string | null) => void;
  onStartGoal: (goalId: string) => void;
}

const collapsedKey = () =>
  window.matchMedia('(max-width: 767px)').matches ? 'mushaf_analytics_collapsed_phone_v1' : 'mushaf_analytics_collapsed_v1';

export const AnalyticsMargin: React.FC<AnalyticsMarginProps> = ({
  onControlsSlot,
  pageNumber,
  surah,
  isMono = false,
  currentPageDwellSeconds,
  avgSecondsPerPage,
  isUsingMeasuredAvg,
  visitedPagesCount: visitedPagesCountNow,
  remainingSurahWords: remainingSurahWordsNow,
  remainingSurahLetters: remainingSurahLettersNow,
  surahWordsTotal: surahWordsTotalNow,
  onOpenPlans,
  recording,
  onRecordStart,
  onRecordStop,
  onRecordBack,
  onRecordReset,
  wordsPerMinute,
  sessionWordsRead,
  totalSessionSeconds,
  wordRateBuckets,
  isTimerPaused,
  onTogglePause,
  onResetStats,
  goals,
  activeGoalId,
  onOpenNewGoal,
  onOpenAppendGoal,
  onSelectActiveGoal,
  onStartGoal,
}) => {
  const [isGoalsDropdownOpen, setIsGoalsDropdownOpen] = useState(false);
  // the margin is shown from 768px wide; below that the buttons stay in the header
  const [isWide, setIsWide] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setIsWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(collapsedKey()) === '1';
    } catch {
      return false;
    }
  });
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  // wait a moment before «رجوع», in case a second press means «صفّري»
  const backTimer = useRef<number | null>(null);
  const backRef = useRef(onRecordBack);
  backRef.current = onRecordBack;
  const pressBack = () => {
    if (backTimer.current !== null) {
      window.clearTimeout(backTimer.current);
      backTimer.current = null;
      onRecordReset();
      return;
    }
    backTimer.current = window.setTimeout(() => {
      backTimer.current = null;
      backRef.current();
    }, 350);
  };

  useEffect(() => {
    try {
      localStorage.setItem(collapsedKey(), isCollapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [isCollapsed]);

  useEffect(() => {
    if (!isGoalsDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsGoalsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isGoalsDropdownOpen]);

  const activeGoal = goals.find((g) => g.id === activeGoalId) ?? null;
  const activeGoalTotalPages = activeGoal
    ? Math.max(1, activeGoal.endPage - activeGoal.startPage + 1)
    : 0;
  const activeGoalCompletedCount = activeGoal ? activeGoal.completedPages.length : 0;
  const activeGoalProgressPct = activeGoal
    ? Math.min(100, Math.round((activeGoalCompletedCount / activeGoalTotalPages) * 100))
    : 0;
  const activeGoalRemainingSecs = activeGoal
    ? Math.max(
        0,
        (activeGoalTotalPages - activeGoalCompletedCount) * avgSecondsPerPage
      )
    : 0;

  // أول مرة أو بعد «تصفير»: كل أرقام الشريط أصفار حتى تتكوّن من قراءتك
  const has = isUsingMeasuredAvg;
  const visitedPagesCount = has ? visitedPagesCountNow : 0;
  const remainingSurahWords = has ? remainingSurahWordsNow : 0;
  const remainingSurahLetters = has ? remainingSurahLettersNow : 0;
  const surahWordsTotal = has ? surahWordsTotalNow : 0;
  const surahPages = Math.max(1, surah.endPage - surah.startPage + 1);
  const totalSurahPages = has ? surahPages : 0;
  const currentSurahPageIndex = has ? Math.max(1, Math.min(surahPages, pageNumber - surah.startPage + 1)) : 0;
  const remainingSurahPages = has ? Math.max(0, surah.endPage - pageNumber) : 0;
  const surahProgress = currentSurahPageIndex / surahPages;

  // Live remaining time to finish the current Surah
  const remainingCurrentPageSecs = Math.max(0, avgSecondsPerPage - currentPageDwellSeconds);
  const estimatedRemainingSurahSeconds = has
    ? remainingSurahPages * avgSecondsPerPage + remainingCurrentPageSecs
    : 0;

  // Ring 2: how much of the surah's estimated reading time is still left
  const remainingTimeFraction = Math.max(
    0,
    Math.min(1, estimatedRemainingSurahSeconds / Math.max(1, totalSurahPages * avgSecondsPerPage))
  );
  const remainingTimePct = toArabicDigits(Math.round(remainingTimeFraction * 100));
  const avgRateDisplay = formatClockArabic(isUsingMeasuredAvg ? avgSecondsPerPage : 0);

  const primaryRingColor = isMono ? '#171717' : '#14532D';
  const secondaryRingColor = isMono ? '#525252' : '#8A6A3B';
  const ringTrackClass = isMono
    ? 'text-neutral-200'
    : 'text-[#E7DFD1] dark:text-[#2D2821]';

  return (
    <>
      {/* iPad & Desktop Collapsible 200px Right Margin INSIDE the unified borderless Mushaf surface */}
      <div
        className={`hidden md:flex shrink-0 h-full relative z-20 transition-[width] duration-250 ease-out ${
          isCollapsed ? 'w-0' : 'w-[200px]'
        }`}
      >
        {isCollapsed && (
          <button type="button" onClick={() => setIsCollapsed(false)} aria-label="إظهار لوحة الإحصائيات" title="إظهار"
            className="absolute top-2 right-full z-30 w-7 h-8 rounded-l-lg inline-flex items-center justify-center bg-[#1C1917] text-white shadow-md cursor-pointer">
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        <aside
          aria-label="هامش إحصائيات القراءة والسورة الحالية"
          aria-hidden={isCollapsed}
          className={`shrink-0 h-full overflow-hidden flex flex-col justify-between py-2 select-none transition-all duration-250 ease-out ${
            isCollapsed
              ? 'w-0 px-0 opacity-0 pointer-events-none'
              : 'w-[200px] px-3 opacity-100 border-l border-[#E5DDD0]/75 mono:border-neutral-200 dark:border-[#2E2922]'
          }`}
        >
          <div className="flex-1 min-h-0 flex flex-col justify-evenly gap-1.5">
          {/* the right arrow sends the panel away; the arrow left on the edge brings it back */}
          <button type="button" onClick={() => setIsCollapsed(true)} aria-label="إخفاء لوحة الإحصائيات" title="إخفاء"
            className="self-start shrink-0 w-7 h-6 rounded-md inline-flex items-center justify-center bg-neutral-100 dark:bg-[#23201B] text-[#1C1917] dark:text-[#F2ECE0] cursor-pointer">
            <ChevronRight className="w-4 h-4" />
          </button>
          {/* Compact Goals Dropdown directly ABOVE "التسجيل التلقائي" */}
          <div
            ref={dropdownRef}
            className="relative pb-1.5 border-b border-[#E5DDD0] mono:border-neutral-200 dark:border-[#2E2922]"
          >
            <button
              type="button"
              onClick={() => setIsGoalsDropdownOpen((v) => !v)}
              aria-expanded={isGoalsDropdownOpen}
              aria-haspopup="menu"
              className="w-full h-6 px-2 rounded-md border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#3A342B] bg-[#F7F2E7] hover:bg-[#EFE8D8] mono:bg-white mono:hover:bg-neutral-50 dark:bg-[#23201B] dark:hover:bg-[#2B2720] flex items-center justify-between gap-1 text-[10px] font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 min-w-0">
                <Target className="w-3 h-3 text-[#14532D] mono:text-black dark:text-[#4ADE80] shrink-0" />
                <span className="truncate">
                  {activeGoal ? activeGoal.title : 'الهدف (جديد / سابق)'}
                </span>
              </span>
              <ChevronDown
                className={`w-3 h-3 text-[#7A6F5D] mono:text-neutral-500 shrink-0 transition-transform ${
                  isGoalsDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Dropdown Menu: New Goal OR Add to Previous Goal */}
            {isGoalsDropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 left-0 mt-1 z-40 rounded-md border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#3A342B] bg-[#FCF9F2] mono:bg-white dark:bg-[#1E1B17] shadow-[0_12px_24px_-8px_rgba(28,25,23,0.3)] overflow-hidden"
              >
                {/* Option 1: New Goal */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsGoalsDropdownOpen(false);
                    onOpenNewGoal();
                  }}
                  className="w-full px-2 py-1.5 text-right flex items-center gap-1.5 text-[10px] font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:bg-[#EFE8D8]/70 mono:hover:bg-neutral-100 dark:hover:bg-[#28241E] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>هدف جديد</span>
                </button>

                {/* Option 2: Add to Previous Goal */}
                <div className="border-t border-[#E7DFCF] mono:border-neutral-200 dark:border-[#2E2922]">
                  <div className="px-2 pt-1 pb-0.5 text-[9.5px] font-medium text-[#8A7F6E] mono:text-neutral-500 dark:text-[#8E8475] flex items-center gap-1">
                    <FolderPlus className="w-2.5 h-2.5" />
                    <span>إضافة إلى هدف سابق</span>
                  </div>

                  {goals.length === 0 ? (
                    <p className="px-2.5 pb-2.5 text-[10px] text-[#9A8F7D] mono:text-neutral-400">
                      لا توجد أهداف سابقة بعد
                    </p>
                  ) : (
                    <div className="max-h-44 overflow-y-auto divide-y divide-[#EFE8D8] mono:divide-neutral-100 dark:divide-[#2A251F]">
                      {goals.map((goal) => {
                        const pagesCount = Math.max(1, goal.endPage - goal.startPage + 1);
                        const isSelected = goal.id === activeGoalId;
                        return (
                          <div
                            key={goal.id}
                            className={`px-2.5 py-1.5 flex flex-col gap-0.5 transition-colors ${
                              isSelected
                                ? 'bg-[#14532D]/[0.08] mono:bg-neutral-100 dark:bg-[#4ADE80]/[0.1]'
                                : 'hover:bg-[#F5EFE2] mono:hover:bg-neutral-50 dark:hover:bg-[#25211C]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectActiveGoal(goal.id);
                                  setIsGoalsDropdownOpen(false);
                                }}
                                className="text-[11px] font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] truncate text-right flex-1 cursor-pointer"
                              >
                                {goal.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsGoalsDropdownOpen(false);
                                  onOpenAppendGoal(goal.id);
                                }}
                                title="إضافة عنصر أو تعديل المدى"
                                className="px-1.5 py-0.5 rounded text-[9.5px] font-medium bg-[#14532D]/12 mono:bg-black/10 dark:bg-[#4ADE80]/15 text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:bg-[#14532D]/20 cursor-pointer shrink-0"
                              >
                                + إضافة
                              </button>
                            </div>
                            <div className="flex items-center justify-between text-[9.5px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                              <span>
                                ص {toArabicDigits(goal.startPage)}–{toArabicDigits(goal.endPage)}
                              </span>
                              <span>
                                {toArabicDigits(goal.completedPages.length)}/{toArabicDigits(pagesCount)} ·{' '}
                                {goal.startedAt ? 'جارٍ' : 'مُضاف'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {activeGoal && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectActiveGoal(null);
                      setIsGoalsDropdownOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 border-t border-[#E7DFCF] mono:border-neutral-200 dark:border-[#2E2922] text-center text-[10px] text-[#8A7F6E] hover:text-[#1C1917] mono:hover:text-black dark:hover:text-[#F2ECE0] cursor-pointer"
                  >
                    العودة للقراءة الحرة
                  </button>
                )}
              </div>
            )}

            {/* Compact Active Goal Summary inside Margin */}
            {activeGoal && (
              <div className="mt-1 space-y-1 text-[9px] tabular-nums">
                <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-600 dark:text-[#9E9484]">
                  <span>
                    ص {toArabicDigits(activeGoal.startPage)} ← {toArabicDigits(activeGoal.endPage)}
                  </span>
                  <span className="font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80]">
                    {formatDurationArabic(activeGoalRemainingSecs)}
                  </span>
                </div>
                <div className="w-full h-1 rounded-full bg-[#E7DFD1] mono:bg-neutral-200 dark:bg-[#2D2821] overflow-hidden">
                  <div
                    className="h-full bg-[#14532D] mono:bg-black dark:bg-[#4ADE80] transition-all duration-300"
                    style={{ width: `${activeGoalProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[8.5px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                    {toArabicDigits(activeGoalCompletedCount)} / {toArabicDigits(activeGoalTotalPages)} ص ·{' '}
                    {toArabicDigits(activeGoal.entries.length)} سجل
                  </span>
                  {!activeGoal.startedAt ? (
                    <button
                      type="button"
                      onClick={() => onStartGoal(activeGoal.id)}
                      className="px-1.5 py-0.5 rounded bg-[#14532D] mono:bg-black dark:bg-[#2E7D4F] text-[#FCF9F2] text-[8.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Play className="w-2 h-2" />
                      <span>بدء</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenAppendGoal(activeGoal.id)}
                      className="text-[8.5px] font-medium text-[#14532D] mono:text-black dark:text-[#4ADE80] hover:underline cursor-pointer"
                    >
                      السجل
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Auto-tracking live dwell header */}
          <div className="pb-1.5 border-b border-[#E5DDD0] mono:border-neutral-200 dark:border-[#2E2922]">
            {isWide && !isCollapsed && <div ref={onControlsSlot} className="flex justify-center mb-1.5" />}
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-medium text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">
                التسجيل التلقائي للوقت
              </span>
              <button
                type="button"
                onClick={onTogglePause}
                title={isTimerPaused ? 'استئناف الاحتساب' : 'إيقاف مؤقت للاحتساب'}
                aria-label={isTimerPaused ? 'استئناف الاحتساب' : 'إيقاف مؤقت للاحتساب'}
                className="w-5 h-5 flex items-center justify-center rounded text-[#6E6352] mono:text-neutral-500 hover:text-[#14532D] mono:hover:text-black hover:bg-[#EAE3D4]/70 mono:hover:bg-neutral-100 dark:text-[#9E9484] dark:hover:text-[#4ADE80] dark:hover:bg-[#25211C] transition-colors cursor-pointer"
              >
                {isTimerPaused ? (
                  <Play className="w-2.5 h-2.5" />
                ) : (
                  <Pause className="w-2.5 h-2.5" />
                )}
              </button>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-semibold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] tabular-nums tracking-tight leading-tight">
                {formatClockArabic(currentPageDwellSeconds)}
              </span>
              <span className="text-[9px] text-[#8A7F6E] mono:text-neutral-500 dark:text-[#8E8475]">
                {isTimerPaused ? 'متوقف مؤقتاً' : 'مدة المكوث'}
              </span>
            </div>
          </div>

          {/* DONUT 1: Remaining pages + words + letters INSIDE the ring */}
          <section className="flex flex-col items-center text-center pb-1.5 border-b border-[#E5DDD0] mono:border-neutral-200 dark:border-[#2E2922]">
            <h3 className="text-[9.5px] font-semibold text-[#3D372E] mono:text-neutral-800 dark:text-[#E2DACB] mb-1 leading-tight">
              المتبقي من السورة
            </h3>

            <DonutRing
              progress={surahProgress}
              size={96}
              strokeWidth={6}
              accentColor={primaryRingColor}
              trackColorClass={ringTrackClass}
            >
              <span className="text-[11px] font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] tabular-nums leading-tight">
                {has && remainingSurahPages === 0
                  ? 'الصفحة الأخيرة'
                  : `${toArabicDigits(remainingSurahPages)} صفحة`}
              </span>
              <span className="text-[8.5px] font-medium text-[#14532D] mono:text-neutral-700 dark:text-[#4ADE80] tabular-nums mt-0.5 leading-none">
                {formatNumberArabic(remainingSurahWords)} كلمة
              </span>
              <span className="text-[8px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums mt-0.5 leading-none">
                {formatNumberArabic(remainingSurahLetters)} حرف
              </span>
            </DonutRing>

            <div className="mt-1 w-full space-y-0.5 text-[9.5px] leading-tight">
              <p className="font-surah text-[11px] font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] truncate">
                {surah.name}
              </p>
              <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                <span>صفحة السورة</span>
                <span className="font-medium text-[#1C1917] mono:text-black dark:text-[#EAE4D8]">
                  {toArabicDigits(currentSurahPageIndex)} / {toArabicDigits(totalSurahPages)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                <span>المسجّل بالمصحف</span>
                <span className="font-medium text-[#1C1917] mono:text-black dark:text-[#EAE4D8]">
                  {toArabicDigits(visitedPagesCount)} / {toArabicDigits(TOTAL_MUSHAF_PAGES)}
                </span>
              </div>
            </div>
          </section>

          {/* DONUT 2: Avg reading rate per page & remaining estimated duration */}
          <section className="flex flex-col items-center text-center">
            <h3 className="text-[9.5px] font-semibold text-[#3D372E] mono:text-neutral-800 dark:text-[#E2DACB] mb-1 leading-tight">
              معدل الصفحة والمتبقي
            </h3>

            <DonutRing
              progress={remainingTimeFraction}
              size={78}
              strokeWidth={6}
              accentColor={secondaryRingColor}
              trackColorClass={ringTrackClass}
            >
              <span className="text-xs font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] tabular-nums leading-tight">
                {avgRateDisplay}
              </span>
              <span className="text-[8px] text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] leading-none mt-0.5">
                متوسط المكوث
              </span>
            </DonutRing>
            <span className="mt-1 text-[10px] font-semibold text-[#8A6A3B] mono:text-neutral-700 dark:text-[#C4A46D] tabular-nums leading-tight">
              باقي {remainingTimePct}٪ من الوقت
            </span>

            <div className="mt-1 w-full space-y-0.5 text-[9.5px] leading-tight">
              <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                <span>المدة المتبقية</span>
                <span className="font-semibold text-[#14532D] mono:text-black dark:text-[#4ADE80]">
                  {formatDurationArabic(estimatedRemainingSurahSeconds)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#6E6352] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums">
                <span>وتيرة القراءة</span>
                <span className="font-medium text-[#1C1917] mono:text-neutral-800 dark:text-[#EAE4D8]">
                  {isUsingMeasuredAvg ? 'قياس فعلي' : 'تقدير مبدئي'}
                </span>
              </div>
            </div>
          </section>

          <button type="button" onClick={onOpenPlans} className="self-center rounded-lg bg-[#15803D] text-white text-[11px] font-semibold px-3 py-1 cursor-pointer">تسجيل خطة</button>

          {/* CHART 3 (Below the Donuts): Words & Time Velocity Chart */}
          <WordsVelocityChart
            buckets={wordRateBuckets}
            wordsPerMinute={wordsPerMinute}
            sessionWordsRead={sessionWordsRead}
            totalSessionSeconds={totalSessionSeconds}
          />
        </div>

        {/* Quiet bottom reset action */}
        <div className="pt-1.5 mt-1 border-t border-[#E5DDD0] mono:border-neutral-200 dark:border-[#2E2922] flex items-center justify-between text-[9.5px] text-[#8A7F6E] mono:text-neutral-500 dark:text-[#8E8475] shrink-0">
          <span className="tabular-nums">صفحة {toArabicDigits(pageNumber)}</span>
          <button
            type="button"
            onClick={onResetStats}
            className="inline-flex items-center gap-1 hover:text-[#1C1917] mono:hover:text-black dark:hover:text-[#F2ECE0] transition-colors cursor-pointer"
            title="إعادة تصفير إحصائيات القراءة"
          >
            <ZeroIcon className="w-4 h-4" />
            <span>تصفير</span>
          </button>
        </div>
        </aside>

        {/* Sleek Edge Arrow Pull-Tab to Collapse / Expand the Small Statistics Sidebar */}
        <button
          type="button"
          onClick={() => setIsCollapsed((c) => !c)}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'إظهار لوحة الإحصائيات' : 'إخفاء لوحة الإحصائيات'}
          title={isCollapsed ? 'إظهار الإحصائيات' : 'إخفاء الإحصائيات'}
          className="absolute top-1/2 -translate-y-1/2 -left-[18px] z-30 w-[18px] h-12 rounded-l-lg border border-r-0 border-[#D8CEBC] mono:border-neutral-300 dark:border-[#363028] bg-[#FAF6EC]/95 hover:bg-[#EFE7D5] mono:bg-white mono:hover:bg-neutral-100 dark:bg-[#1E1B17]/95 dark:hover:bg-[#29251F] text-[#6E6352] hover:text-[#14532D] mono:text-neutral-600 mono:hover:text-black dark:text-[#A39A8B] dark:hover:text-[#4ADE80] shadow-[-3px_2px_10px_-4px_rgba(28,25,23,0.22)] flex items-center justify-center transition-colors cursor-pointer"
        >
          {isCollapsed ? (
            <ChevronLeft className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Phone (< 768px): the three circles are a side bar on the right edge, over the page,
          so the mushaf keeps the whole height */}
      <div className="md:hidden w-full relative z-30">
        {!isWide && <div ref={onControlsSlot} className="flex justify-center" />}
      </div>
      <div dir="ltr" className="md:hidden fixed right-0 top-1/2 -translate-y-1/2 z-30 flex items-center">
        <button
          type="button"
          onClick={() => setIsCollapsed((v) => !v)}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'إظهار الشريط الجانبي' : 'إخفاء الشريط الجانبي'}
          className="w-5 h-14 rounded-l-xl bg-white dark:bg-[#23201B] text-[#1C1917] dark:text-[#F2ECE0] shadow-[-4px_0_10px_-4px_rgba(0,0,0,0.25)] inline-flex items-center justify-center cursor-pointer"
        >
          {isCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
        {!isCollapsed && (
          <div dir="rtl" className="w-[86px] rounded-l-2xl bg-white/95 dark:bg-[#23201B]/95 shadow-[-6px_0_18px_-8px_rgba(0,0,0,0.3)] py-2 flex flex-col items-center gap-2.5 text-center tabular-nums max-h-[100dvh] overflow-y-auto">
            <button type="button" onClick={onOpenPlans} aria-haspopup="dialog" className="shrink-0 rounded-full bg-[#15803D] text-white text-[10px] font-bold px-2 h-7 whitespace-nowrap cursor-pointer">تسجيل خطة</button>
            {[
              {
                title: 'الوقت', progress: remainingTimeFraction,
                value: estimatedRemainingSurahSeconds >= 3600
                  ? formatDurationArabic(estimatedRemainingSurahSeconds)
                  : formatClockArabic(estimatedRemainingSurahSeconds),
                unit: 'باقي',
                note: `متوسط الصفحة ${avgRateDisplay}`,
              },
              {
                title: 'الصفحات', progress: remainingSurahPages / surahPages,
                value: toArabicDigits(remainingSurahPages), unit: 'صفحة',
                note: has && remainingSurahPages === 0 ? 'الصفحة الأخيرة' : `من ${toArabicDigits(totalSurahPages)}`,
              },
              {
                title: 'الكلمات', progress: surahWordsTotal > 0 ? remainingSurahWords / surahWordsTotal : 0,
                value: formatNumberArabic(remainingSurahWords), unit: 'كلمة',
                note: surahWordsTotal > 0 ? `من ${formatNumberArabic(surahWordsTotal)}` : '',
              },
            ].map((c) => (
              <div key={c.title} className="leading-tight flex flex-col items-center">
                <DonutRing progress={c.progress} size={66} strokeWidth={5} accentColor={primaryRingColor} trackColorClass={ringTrackClass}>
                  <span className={`${c.value.length > 6 ? 'text-[10px]' : 'text-[13px]'} font-bold text-[#1C1917] dark:text-[#F2ECE0] leading-none whitespace-nowrap`}>{c.value}</span>
                  <span className="text-[8px] text-neutral-500 leading-none mt-1">{c.unit}</span>
                </DonutRing>
                <div className="text-[9.5px] font-semibold text-[#1C1917] dark:text-[#F2ECE0] mt-0.5">{c.title}</div>
              </div>
            ))}
            {/* her recording: what it holds, then رجوع · إيقاف · بدء */}
            <div className="leading-tight text-[9px] text-neutral-500">
              <div className="text-[13px] font-bold text-[#1C1917] dark:text-[#F2ECE0]">{formatClockArabic(recording.seconds)}</div>
              <div>{toArabicDigits(recording.pages)} صفحة</div>
              <div>{formatNumberArabic(recording.words)} كلمة</div>
            </div>
            <div dir="ltr" className="flex items-center text-[#1C1917] dark:text-[#F2ECE0]">
              <button type="button" onClick={pressBack} aria-label="رجوع لآخر تسجيلة، وضغطتان للتصفير" title="رجوع · ضغطتان للتصفير" className="w-7 h-7 inline-flex items-center justify-center cursor-pointer touch-manipulation"><ZeroIcon className="w-5 h-5" /></button>
              <button type="button" onClick={onRecordStop} disabled={!recording.running} aria-label="إيقاف التسجيل" title="إيقاف" className="w-7 h-7 inline-flex items-center justify-center cursor-pointer disabled:opacity-30"><Pause className="w-4 h-4" /></button>
              <button type="button" onClick={onRecordStart} disabled={recording.running} aria-label="بدء التسجيل" title="بدء" className={`w-7 h-7 inline-flex items-center justify-center cursor-pointer ${recording.running ? 'text-[#15803D] dark:text-[#4ADE80]' : ''}`}><Play className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
