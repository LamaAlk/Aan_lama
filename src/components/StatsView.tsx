import React, { useMemo, useState } from 'react';
import { AlertTriangle, Award, BookOpen, CalendarDays, CheckCircle2, Compass, Gauge, Lock, Maximize2, Moon, RotateCcw, Shield, Sun, TrendingDown, TrendingUp, Unlock, X, Zap } from 'lucide-react';
import { AppState, OutputsSubTab, SessionRecord } from '../types';
import { computePeriodPerformance, computeProjectPerformance } from '../utils/cityPrayerTimes';
import {
  computeDailyRoutineBoard,
  computeKhatmahAnalytics,
  DailyRoutineDayStatus,
  formatArabicProjectedDate,
  formatDurationArabic,
  MUTMAIN_LETTER_THRESHOLD,
  STANDARD_PAGE_LETTERS,
  TOTAL_MUSHAF_LETTERS,
  TOTAL_MUSHAF_PAGES,
} from '../utils/khatmahAnalytics';
import { BookKhatmah2DChart } from './BookKhatmah2DChart';

export type StatsViewSection = 'charts' | 'plans' | 'period';

interface StatsViewProps {
  state: AppState;
  activeSection?: StatsViewSection;
  onChangeSection?: (section: StatsViewSection) => void;
  onUpdateState?: (updater: (prev: AppState) => AppState) => void;
  onJumpToPage?: (pageNum: number) => void;
  onNavigateOutputsTab?: (tab: OutputsSubTab) => void;
}

type ViewSection = StatsViewSection;
type ZoomChartId =
  | 'book_3d'
  | 'achievement'
  | 'remaining'
  | 'forecast'
  | 'speed'
  | 'page_avg'
  | 'position'
  | 'growth'
  | 'bottlenecks'
  | 'routine';

// Quiet-Luxury Executive Palette: Obsidian #1A1917, Savile Emerald #1F4E37, Champagne Bronze #C5A572
const LUXE = {
  obsidian: '#1A1917',
  emerald: '#1F4E37',
  emeraldBright: '#4EA87E',
  bronze: '#8B6F47',
  champagne: '#C5A572',
};

const SilverShieldIcon: React.FC<{ className?: string; doubleShield?: boolean }> = ({
  className = 'w-4 h-4',
  doubleShield = false,
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="raqimSilverBadge" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FAF8F4" />
        <stop offset="50%" stopColor="#D8D2C6" />
        <stop offset="100%" stopColor="#8B8478" />
      </linearGradient>
    </defs>
    <path
      d="M16 2.5L26.5 6.8V15.2C26.5 22.1 21.8 27.6 16 29.5C10.2 27.6 5.5 22.1 5.5 15.2V6.8L16 2.5Z"
      fill="url(#raqimSilverBadge)"
    />
    {doubleShield ? (
      <path
        d="M11.2 15.8L14.2 18.8L21 12"
        stroke="#1A1917"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : (
      <circle cx="16" cy="15.2" r="2.6" fill="#1A1917" />
    )}
  </svg>
);

const MiniAreaSparkline: React.FC<{
  values: number[];
  stroke: string;
  gradId: string;
  height?: number;
}> = ({ values, stroke, gradId, height = 36 }) => {
  const safe = values.length >= 2 ? values : [0, ...values, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = Math.max(1, max - min);
  const w = 140;
  const h = height;
  const padY = 4;

  const pts = safe.map((v, idx) => ({
    x: (idx / Math.max(1, safe.length - 1)) * w,
    y: h - padY - ((v - min) / span) * (h - padY * 2),
  }));

  const lineD = pts
    .map((p, i) => {
      if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const prev = pts[i - 1];
      const cx = ((prev.x + p.x) / 2).toFixed(1);
      return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');

  const areaD = `${lineD} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible" style={{ height }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.34" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} />
      <path d={lineD} fill="none" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
};

const MiniDonutRing: React.FC<{
  pct: number;
  color: string;
  trackColor?: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ pct, color, trackColor = '#DCE7E3', size = 58, strokeWidth = 7, label }) => {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          className="dark:opacity-20"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      {label !== undefined && (
        <span className="absolute text-[10px] font-bold font-mono tabular-nums">{label}</span>
      )}
    </div>
  );
};

// Crisp borderless Mushaf Page Illustration for Page Reading Rate
const MushafPageIllustration: React.FC<{ className?: string }> = ({
  className = 'w-10 h-12',
}) => (
  <svg viewBox="0 0 44 54" fill="none" className={className} aria-hidden="true">
    {/* Matte paper sheet */}
    <rect x="2" y="2" width="40" height="50" rx="5" fill="#F3EFE7" className="dark:fill-[#24211D]" />
    {/* Folded top-left corner */}
    <path d="M2 2H11L2 11V2Z" fill="#8B6F47" fillOpacity="0.28" />
    {/* Surah header accent bar */}
    <rect x="7" y="7" width="30" height="5" rx="2" fill="#8B6F47" className="dark:fill-[#C5A572]" />
    {/* 6 clean script lines */}
    <rect x="7" y="16" width="30" height="2.4" rx="1.2" fill="#1A1917" fillOpacity="0.6" className="dark:fill-[#E5DFD3]" />
    <rect x="11" y="22" width="26" height="2.4" rx="1.2" fill="#1A1917" fillOpacity="0.4" className="dark:fill-[#A9A295]" />
    <rect x="7" y="28" width="30" height="2.4" rx="1.2" fill="#1A1917" fillOpacity="0.6" className="dark:fill-[#E5DFD3]" />
    <rect x="9" y="34" width="28" height="2.4" rx="1.2" fill="#1A1917" fillOpacity="0.4" className="dark:fill-[#A9A295]" />
    <rect x="7" y="40" width="30" height="2.4" rx="1.2" fill="#1F4E37" className="dark:fill-[#4EA87E]" />
    {/* Bottom page number dot */}
    <rect x="18" y="46" width="8" height="2.4" rx="1.2" fill="#8B6F47" fillOpacity="0.6" className="dark:fill-[#C5A572]" />
  </svg>
);

export const StatsView: React.FC<StatsViewProps> = ({
  state,
  activeSection,
  onChangeSection,
  onUpdateState,
  onJumpToPage,
}) => {
  const isDark = state.theme === 'dark';
  const [internalSection, setInternalSection] = useState<ViewSection>('charts');
  const section = activeSection ?? internalSection;
  const setSection = (next: ViewSection) => {
    setInternalSection(next);
    onChangeSection?.(next);
  };
  const [expandedChart, setExpandedChart] = useState<ZoomChartId | null>(null);
  const [previewBookPages, setPreviewBookPages] = useState<number | null>(null);
  const [pacePagesPerDay, setPacePagesPerDay] = useState<number | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);

  const projects = state.projects || [];
  const independentTasks = state.independentTasks || [];
  const sessions = state.sessions || [];
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    projects[0]?.id || independentTasks[0]?.id || 'proj_khatma_10'
  );

  const todayStr = new Date().toISOString().split('T')[0];
  const defaultFrom = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 9);
    return d.toISOString().split('T')[0];
  }, []);
  const [fromDate, setFromDate] = useState<string>(defaultFrom);
  const [toDate, setToDate] = useState<string>(todayStr);

  const khatmah = useMemo(() => computeKhatmahAnalytics(state), [state]);
  const routineBoard = useMemo(() => computeDailyRoutineBoard(state, 21), [state]);
  const [selectedRoutineDate, setSelectedRoutineDate] = useState<string>(todayStr);

  const selectedRoutineDay: DailyRoutineDayStatus = useMemo(
    () => routineBoard.days.find((d) => d.dateStr === selectedRoutineDate) || routineBoard.today,
    [routineBoard, selectedRoutineDate]
  );

  const selectedProject = projects.find((p) => p.id === selectedPlanId);
  const selectedIndependent = independentTasks.find((t) => t.id === selectedPlanId);
  const projectPerf = useMemo(
    () => (selectedProject ? computeProjectPerformance(selectedProject, sessions) : null),
    [selectedProject, sessions]
  );
  const planSessions = useMemo(
    () => sessions.filter((s) => s.planRefId === selectedPlanId),
    [sessions, selectedPlanId]
  );
  const periodPerf = useMemo(
    () => computePeriodPerformance(state, fromDate, toDate),
    [state, fromDate, toDate]
  );

  const applyPeriodPreset = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setFromDate(start.toISOString().split('T')[0]);
    setToDate(end.toISOString().split('T')[0]);
  };

  const handleLogAdhkar = (period: 'morning' | 'evening', targetDateStr: string = todayStr) => {
    if (!onUpdateState) return;
    const now = new Date();
    const [y, m, d] = targetDateStr.split('-').map(Number);
    const stamp = new Date(y, (m || 1) - 1, d || 1);

    if (period === 'morning') {
      if (targetDateStr === todayStr && now.getHours() < 12) {
        stamp.setHours(now.getHours(), now.getMinutes(), 0, 0);
      } else {
        stamp.setHours(7, 30, 0, 0);
      }
    } else {
      if (targetDateStr === todayStr && now.getHours() >= 12) {
        stamp.setHours(now.getHours(), now.getMinutes(), 0, 0);
      } else {
        stamp.setHours(16, 15, 0, 0);
      }
    }

    const newSession: SessionRecord = {
      id: `wird_${period}_${Date.now()}`,
      type: 'wird',
      title: period === 'morning' ? 'أذكار الصباح كاملة' : 'أذكار المساء كاملة',
      details: period === 'morning' ? 'محصّن' : 'يوم محصّن',
      count: 100,
      startPoint: 0,
      endPoint: 100,
      planRefId: 'proj_muhassan',
      entrySource: 'manual',
      startTime: stamp.getTime(),
      endTime: stamp.getTime() + 600000,
      durationSeconds: 600,
      date: targetDateStr,
    };

    onUpdateState((prev) => ({
      ...prev,
      sessions: [newSession, ...(prev.sessions || [])],
      independentTasks: (prev.independentTasks || []).map((t) => {
        if (period === 'morning' && t.id === 'ind_morning_adhkar') {
          return { ...t, completedToday: Math.max(1, t.completedToday) };
        }
        if (period === 'evening' && t.id === 'ind_evening_adhkar') {
          return { ...t, completedToday: Math.max(1, t.completedToday) };
        }
        return t;
      }),
    }));
  };

  const handleQuickIstighfarBoost = (amount: number, targetDateStr: string = todayStr) => {
    if (!onUpdateState) return;
    const now = new Date();
    const [y, m, d] = targetDateStr.split('-').map(Number);
    const stamp = new Date(y, (m || 1) - 1, d || 1, now.getHours(), now.getMinutes(), 0, 0);

    const newSession: SessionRecord = {
      id: `istighfar_${Date.now()}`,
      type: 'misbaha',
      title: 'استغفار',
      details: `استغفر الله (${amount})`,
      count: amount,
      startPoint: 0,
      endPoint: amount,
      planRefId: 'ind_general_dhikr',
      entrySource: 'manual',
      startTime: stamp.getTime(),
      endTime: stamp.getTime() + Math.max(60, amount) * 1000,
      durationSeconds: Math.max(60, amount),
      date: targetDateStr,
    };

    onUpdateState((prev) => ({
      ...prev,
      sessions: [newSession, ...(prev.sessions || [])],
    }));
  };

  const lpmSeries = useMemo(
    () => khatmah.dailyVolumeSeries.map((pt) => (pt.lpm > 0 ? pt.lpm : khatmah.lettersPerMinute)),
    [khatmah]
  );
  const lettersSeries = useMemo(
    () => khatmah.dailyVolumeSeries.map((pt) => pt.letters),
    [khatmah]
  );
  const pagesSeries = useMemo(
    () => khatmah.dailyVolumeSeries.map((pt) => pt.pages),
    [khatmah]
  );
  const forecastLineSeries = useMemo(() => {
    const start = khatmah.donePagesCount;
    const step = (TOTAL_MUSHAF_PAGES - start) / 6;
    return [0, 1, 2, 3, 4, 5, 6].map((i) => Math.round(start + step * i));
  }, [khatmah.donePagesCount]);

  const activePace =
    pacePagesPerDay ?? Math.max(1, Math.round(khatmah.todayPages || khatmah.rolling7AvgPages || 10));
  const customDaysRemaining =
    khatmah.remainingPagesCount === 0
      ? 0
      : Math.max(1, Math.ceil(khatmah.remainingPagesCount / Math.max(1, activePace)));
  const customTargetDate = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + customDaysRemaining);
    return formatArabicProjectedDate(dt);
  }, [customDaysRemaining]);

  const effectiveBookPages = previewBookPages ?? khatmah.donePagesCount;
  const effectiveBookPct = Math.round((effectiveBookPages / TOTAL_MUSHAF_PAGES) * 1000) / 10;

  const maxLetters7d = Math.max(1, ...lettersSeries);
  const maxPages7d = Math.max(1, ...pagesSeries);
  const pagesPerMinute =
    khatmah.weightedAvgSecPerStdPage > 0
      ? Math.round((60 / khatmah.weightedAvgSecPerStdPage) * 100) / 100
      : 0;

  const openZoom = (id: ZoomChartId) => setExpandedChart(id);
  const closeZoom = () => {
    setExpandedChart(null);
    setPreviewBookPages(null);
    setPacePagesPerDay(null);
    setSelectedDayIdx(null);
  };

  // Quiet-luxury surfaces: Light = Gallery White with 1px hairline, Dark = Obsidian Ink with charcoal border
  const cardBase =
    'bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl p-3.5 transition-colors hover:border-[#8B6F47]/65 dark:hover:border-[#C5A572]/55 cursor-pointer text-right group';
  // High-contrast Obsidian showcase tile for key KPIs
  const darkShowcaseCard =
    'bg-[#1A1917] dark:bg-[#211F1B] border border-[#2C2A26] dark:border-[#3A352D] text-[#FAF9F6] rounded-xl p-3.5 transition-colors hover:border-[#8B6F47] cursor-pointer text-right group';

  const growthStroke = isDark ? LUXE.emeraldBright : LUXE.emerald;
  const bronzeStroke = isDark ? LUXE.champagne : LUXE.bronze;

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-5 pt-11 pb-8 max-w-6xl mx-auto w-full space-y-3 text-[#1A1917] dark:text-[#F3EFE6]">
      {/* Section controls live inside the Right Side Rail (zero top bar) */}

      {/* ===================================================================== */}
      {/* ARCHITECTURAL BENTO GRID (Obsidian / Warm Stone / Bronze / Emerald)   */}
      {/* ===================================================================== */}
      {section === 'charts' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {/* 1. 2.5D 604-Segmented Matte Paper Mushaf */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => openZoom('book_3d')}
              onKeyDown={(e) => e.key === 'Enter' && openZoom('book_3d')}
              className="col-span-2 row-span-2 bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#8B6F47]/65 dark:hover:border-[#C5A572]/55 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer group min-h-[250px] relative transition-colors"
            >
              <div className="flex items-center justify-between px-3.5 pt-3 pb-1 z-10">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center">
                    <BookOpen className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-bold font-alexandria">المصحف 604</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold font-mono tabular-nums px-2 py-0.5 rounded-md bg-[#1A1917] dark:bg-[#C5A572] text-[#C5A572] dark:text-[#141311]">
                    {khatmah.donePagesPct}%
                  </span>
                  <Maximize2 className="w-3.5 h-3.5 text-[#78736A] dark:text-[#A9A295] opacity-70 group-hover:opacity-100" />
                </div>
              </div>

              <div className="flex-1 w-full min-h-[168px]">
                {expandedChart !== 'book_3d' ? (
                  <BookKhatmah2DChart
                    completedPages={khatmah.donePagesCount}
                    totalPages={TOTAL_MUSHAF_PAGES}
                    interactive={false}
                    isDark={isDark}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#8B6F47] dark:text-[#C5A572]">
                    {khatmah.donePagesCount} / 604
                  </div>
                )}
              </div>

              <div className="px-3.5 pb-2.5 pt-2 flex items-center justify-between text-[11px] font-mono tabular-nums bg-[#1A1917] dark:bg-[#141311] text-[#FAF9F6] border-t border-[#2C2A26]">
                <span className="font-bold text-[#C5A572]">
                  {khatmah.donePagesCount}{' '}
                  <span className="text-[#FAF9F6]/55 font-normal">/ 604</span>
                </span>
                <span className="text-[#4EA87E] font-semibold">
                  ج {khatmah.currentJuz}/30
                </span>
                <span className="text-[#FAF9F6]/65">-{khatmah.remainingPagesCount}</span>
              </div>
            </div>

            {/* 2. الإنجاز (Obsidian Showcase Tile) */}
            <button type="button" onClick={() => openZoom('achievement')} className={darkShowcaseCard}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#2A2621] text-[#C5A572] flex items-center justify-center">
                    <Award className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#C5A572]">الإنجاز</span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#C5A572] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-center justify-between mt-2">
                <div>
                  <div className="text-xl font-bold font-mono tabular-nums leading-none text-[#FAF9F6]">
                    {khatmah.donePagesPct}%
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#C5A572] mt-1">
                    {khatmah.donePagesCount} ص
                  </div>
                </div>
                <MiniDonutRing
                  pct={khatmah.doneLettersPct}
                  color={LUXE.champagne}
                  trackColor="#332F29"
                  size={44}
                  strokeWidth={5}
                  label={`${Math.round(khatmah.doneLettersPct)}%`}
                />
              </div>
            </button>

            {/* 3. المتبقي */}
            <button type="button" onClick={() => openZoom('remaining')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center">
                    <BookOpen className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    المتبقي
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-xl font-bold font-mono tabular-nums">
                  {khatmah.remainingPagesCount}
                </span>
                <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[#EFECE5] dark:bg-[#24211D] text-[#5E5A53] dark:text-[#C5A572]">
                  {khatmah.remainingJuzCount} ج
                </span>
              </div>
              <div className="mt-2.5 space-y-1">
                <div className="grid grid-cols-10 gap-0.5 h-2">
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const filled = (idx + 1) * 10 <= khatmah.donePagesPct;
                    return (
                      <div
                        key={idx}
                        className={`rounded-[2px] ${
                          filled
                            ? 'bg-[#1F4E37] dark:bg-[#4EA87E]'
                            : 'bg-[#EAE6DD] dark:bg-[#26231E]'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                  {khatmah.remainingLettersCount.toLocaleString('ar-SA')} ح
                </div>
              </div>
            </button>

            {/* 4. التنبؤ */}
            <button type="button" onClick={() => openZoom('forecast')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#1F4E37] dark:text-[#4EA87E] flex items-center justify-center">
                    <CalendarDays className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    التنبؤ
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-1.5 mt-1.5">
                <span className="text-xl font-bold font-mono tabular-nums">
                  {khatmah.todayForecast.daysRemaining ?? khatmah.rollingForecast.daysRemaining ?? '—'}
                </span>
                <span className="text-[11px] font-mono text-[#1F4E37] dark:text-[#4EA87E]">يوم</span>
              </div>
              <MiniAreaSparkline
                values={forecastLineSeries}
                stroke={growthStroke}
                gradId="sparkForecast"
                height={32}
              />
            </button>

            {/* 5. السرعة */}
            <button type="button" onClick={() => openZoom('speed')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center">
                    <Zap className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    السرعة
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-1.5 mt-1.5">
                <span className="text-xl font-bold font-mono tabular-nums">
                  {khatmah.lettersPerMinute}
                </span>
                <span className="text-[10px] font-mono text-[#78736A] dark:text-[#A9A295]">
                  ح/د
                </span>
                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[#EFECE5] dark:bg-[#24211D] text-[#1F4E37] dark:text-[#4EA87E]">
                  {khatmah.accelerationPct >= 0
                    ? `↑${khatmah.accelerationPct}%`
                    : `↓${Math.abs(khatmah.accelerationPct)}%`}
                </span>
              </div>
              <MiniAreaSparkline
                values={lpmSeries}
                stroke={bronzeStroke}
                gradId="sparkSpeed"
                height={32}
              />
            </button>

            {/* 6. معدل قراءة الصفحة */}
            <button type="button" onClick={() => openZoom('page_avg')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center">
                    <Gauge className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    قراءة الصفحة
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>

              <div className="flex items-center justify-between gap-2 mt-2">
                <div className="space-y-1">
                  <div className="text-lg font-bold font-mono tabular-nums leading-none">
                    {formatDurationArabic(khatmah.weightedAvgSecPerStdPage)}
                  </div>
                  <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[10px] font-mono tabular-nums font-bold text-[#8B6F47] dark:text-[#C5A572]">
                    <span>{pagesPerMinute}</span>
                    <span>صفحة/د</span>
                  </div>
                </div>
                <MushafPageIllustration className="w-9 h-11 shrink-0" />
              </div>
            </button>

            {/* 7. الموقع المصحفي */}
            <button type="button" onClick={() => openZoom('position')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#8B6F47] dark:text-[#C5A572] flex items-center justify-center">
                    <Compass className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    الموقع
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-1.5 mt-1.5">
                <span className="text-xl font-bold font-mono tabular-nums">
                  {khatmah.samePosLettersPerMin}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[#1F4E37] dark:text-[#4EA87E]">
                  {khatmah.samePosVsOverallPct >= 0
                    ? `↑${khatmah.samePosVsOverallPct}%`
                    : `↓${Math.abs(khatmah.samePosVsOverallPct)}%`}
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5">
                <div className="w-full h-1.5 rounded-full bg-[#EAE6DD] dark:bg-[#26231E] overflow-hidden">
                  <div
                    className="h-full bg-[#8B6F47] dark:bg-[#C5A572] rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round((khatmah.samePosLettersPerMin / 450) * 100))}%`,
                    }}
                  />
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#78736A] dark:text-[#A9A295] truncate">
                  {khatmah.samePosLabel} · {khatmah.samePosPageDensityLetters} ح
                </div>
              </div>
            </button>

            {/* 8. النمو والتسارع */}
            <button type="button" onClick={() => openZoom('growth')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#EFECE5] dark:bg-[#24211D] text-[#1F4E37] dark:text-[#4EA87E] flex items-center justify-center">
                    {khatmah.growthPct >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    النمو
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-1.5 mt-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#1A1917] dark:text-[#FAF9F6]">
                  {khatmah.growthPct > 0 ? `+${khatmah.growthPct}%` : `${khatmah.growthPct}%`}
                </span>
                <span className="text-[10px] font-mono text-[#78736A] dark:text-[#A9A295]">
                  {khatmah.accelerationPct >= 0
                    ? `+${khatmah.accelerationPct}%`
                    : `${khatmah.accelerationPct}%`}
                </span>
              </div>
              <MiniAreaSparkline
                values={lettersSeries}
                stroke={growthStroke}
                gradId="sparkGrowth"
                height={32}
              />
            </button>

            {/* 9. المعيقات */}
            <button type="button" onClick={() => openZoom('bottlenecks')} className={cardBase}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-[#1A1917] dark:bg-[#2A2621] text-[#C5A572] flex items-center justify-center">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-medium text-[#78736A] dark:text-[#A9A295]">
                    المعيقات
                  </span>
                </div>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>
              <div className="flex items-baseline gap-1.5 mt-1.5">
                <span className="text-xl font-bold font-mono tabular-nums">
                  {khatmah.bottleneckSurahs.length}
                </span>
                <span className="text-[10px] font-mono text-[#8B6F47] dark:text-[#C5A572]">
                  {khatmah.bottleneckSurahs[0] ? `+${khatmah.bottleneckSurahs[0].slowdownPct}%` : '0%'}
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {(khatmah.bottleneckSurahs.length > 0
                  ? khatmah.bottleneckSurahs.slice(0, 3)
                  : [{ surahNumber: 0, surahName: '—', slowdownPct: 0 }]
                ).map((b) => (
                  <div key={b.surahNumber} className="flex items-center gap-1.5">
                    <div className="flex-1 h-1.5 rounded-full bg-[#EAE6DD] dark:bg-[#26231E] overflow-hidden">
                      <div
                        className="h-full bg-[#8B6F47] dark:bg-[#C5A572] rounded-full"
                        style={{ width: `${Math.min(100, Math.max(12, b.slowdownPct * 2))}%` }}
                      />
                    </div>
                    <span className="text-[9px] font-mono text-[#5E5A53] dark:text-[#A9A295] w-8 truncate text-left">
                      {b.surahName}
                    </span>
                  </div>
                ))}
              </div>
            </button>
          </div>

          {/* MIDDLE ANALYTICAL ROW */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            {/* Dual-Series Area Chart */}
            <button
              type="button"
              onClick={() => openZoom('growth')}
              className={`${darkShowcaseCard} lg:col-span-5 flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between w-full mb-2">
                <span className="text-xs font-bold font-alexandria text-[#FAF9F6]">
                  الأحرف والصفحات · 7 أيام
                </span>
                <div className="flex items-center gap-3 text-[10px] font-mono">
                  <span className="flex items-center gap-1 text-[#4EA87E]">
                    <span className="w-2 h-2 rounded-full bg-[#4EA87E]" />
                    <span>{khatmah.rolling7AvgLetters.toLocaleString('ar-SA')}</span>
                  </span>
                  <span className="flex items-center gap-1 text-[#C5A572]">
                    <span className="w-2 h-2 rounded-full bg-[#C5A572]" />
                    <span>{khatmah.rolling7AvgPages} ص</span>
                  </span>
                </div>
              </div>

              <div className="w-full h-32">
                <svg viewBox="0 0 280 104" className="w-full h-full overflow-visible">
                  <defs>
                    <linearGradient id="areaLetters7" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={LUXE.emeraldBright} stopOpacity="0.34" />
                      <stop offset="100%" stopColor={LUXE.emeraldBright} stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id="areaPages7" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={LUXE.champagne} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={LUXE.champagne} stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[20, 50, 80].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="280"
                      y1={y}
                      y2={y}
                      stroke="#2E2B26"
                      strokeWidth="1"
                    />
                  ))}
                  {(() => {
                    const ptsL = khatmah.dailyVolumeSeries.map((pt, idx) => ({
                      x: 12 + (idx / 6) * 256,
                      y: 84 - (pt.letters / maxLetters7d) * 72,
                    }));
                    const ptsP = khatmah.dailyVolumeSeries.map((pt, idx) => ({
                      x: 12 + (idx / 6) * 256,
                      y: 84 - (pt.pages / maxPages7d) * 52,
                    }));
                    const dL = ptsL
                      .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
                      .join(' ');
                    const dP = ptsP
                      .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
                      .join(' ');
                    return (
                      <>
                        <path d={`${dL} L 268 86 L 12 86 Z`} fill="url(#areaLetters7)" />
                        <path d={`${dP} L 268 86 L 12 86 Z`} fill="url(#areaPages7)" />
                        <path d={dL} fill="none" stroke={LUXE.emeraldBright} strokeWidth="2.2" />
                        <path d={dP} fill="none" stroke={LUXE.champagne} strokeWidth="2" />
                        {ptsL.map((p, idx) => (
                          <circle key={idx} cx={p.x} cy={p.y} r="2.5" fill={LUXE.emeraldBright} />
                        ))}
                      </>
                    );
                  })()}
                  {khatmah.dailyVolumeSeries.map((pt, idx) => (
                    <text
                      key={pt.dateStr}
                      x={12 + (idx / 6) * 256}
                      y={100}
                      textAnchor="middle"
                      className="fill-[#C5A572] text-[8px] font-mono"
                    >
                      {pt.pages}
                    </text>
                  ))}
                </svg>
              </div>
            </button>

            {/* Donut Breakdown Card */}
            <button
              type="button"
              onClick={() => openZoom('achievement')}
              className={`${cardBase} lg:col-span-3 flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-bold font-alexandria">توزيع 604</span>
                <Maximize2 className="w-3 h-3 text-[#78736A] dark:text-[#A9A295] opacity-0 group-hover:opacity-100" />
              </div>

              <div className="flex items-center justify-around gap-3 my-2">
                <MiniDonutRing
                  pct={khatmah.donePagesPct}
                  color={growthStroke}
                  trackColor="#EAE6DD"
                  size={84}
                  strokeWidth={11}
                  label={`${khatmah.donePagesPct}%`}
                />
                <div className="space-y-1.5 text-[11px] font-mono tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#1F4E37] dark:bg-[#4EA87E]" />
                    <span>{khatmah.donePagesCount} ص</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#78736A] dark:text-[#A9A295]">
                    <span className="w-2 h-2 rounded-full bg-[#EAE6DD] dark:bg-[#2C2A26]" />
                    <span>{khatmah.remainingPagesCount} ص</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#8B6F47] dark:bg-[#C5A572]" />
                    <span>{khatmah.doneLettersPct}% ح</span>
                  </div>
                </div>
              </div>

              <div className="text-[10px] font-mono tabular-nums text-[#78736A] dark:text-[#A9A295] flex justify-between pt-1.5 border-t border-[#E5E1D8] dark:border-[#2C2A26]">
                <span>{khatmah.doneLettersCount.toLocaleString('ar-SA')}</span>
                <span>/ {TOTAL_MUSHAF_LETTERS.toLocaleString('ar-SA')}</span>
              </div>
            </button>

            {/* Ranked Horizontal Bottleneck Bars */}
            <button
              type="button"
              onClick={() => openZoom('bottlenecks')}
              className={`${cardBase} lg:col-span-4 flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between w-full mb-2">
                <span className="text-xs font-bold font-alexandria">السور الأبطأ</span>
                <span className="text-[10px] font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                  ث/ص · ح/د
                </span>
              </div>

              <div className="space-y-2 w-full">
                {khatmah.bottleneckSurahs.length === 0 ? (
                  <div className="py-6 text-center text-xs font-mono text-[#1F4E37] dark:text-[#4EA87E]">
                    0% تباطؤ
                  </div>
                ) : (
                  khatmah.bottleneckSurahs.slice(0, 4).map((b, idx) => (
                    <div key={b.surahNumber} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                      <span className="col-span-1 font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                        {idx + 1}
                      </span>
                      <span className="col-span-4 font-semibold truncate">{b.surahName}</span>
                      <div className="col-span-5 h-1.5 rounded-full bg-[#EAE6DD] dark:bg-[#26231E] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            idx === 0 ? 'bg-[#8B6F47] dark:bg-[#C5A572]' : 'bg-[#1F4E37] dark:bg-[#4EA87E]'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(18, b.slowdownPct * 2))}%` }}
                        />
                      </div>
                      <span className="col-span-2 font-mono tabular-nums text-left font-bold">
                        +{b.slowdownPct}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </button>
          </div>

          {/* BOTTOM COMPACT ROUTINE MOSAIC */}
          <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold font-alexandria flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#8B6F47] dark:text-[#C5A572]" />
                  <span>الروتين · 21 يوم</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums flex items-center gap-1">
                  <SilverShieldIcon className="w-3.5 h-3.5" doubleShield />
                  <span>{routineBoard.silverDaysCount}</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1F4E37] dark:bg-[#4EA87E] inline-block" />
                  <span>{routineBoard.goldDaysCount}</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                  {routineBoard.today.totalEquivLetters.toLocaleString('ar-SA')}/
                  {MUTMAIN_LETTER_THRESHOLD.toLocaleString('ar-SA')} ح
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {onUpdateState && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleLogAdhkar('morning', todayStr)}
                      disabled={routineBoard.today.hasMorningAdhkar}
                      className={`h-7 px-2.5 rounded-lg text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer border transition-colors ${
                        routineBoard.today.hasMorningAdhkar
                          ? 'bg-[#EFECE5] dark:bg-[#24211D] border-[#C5A572]/60 text-[#8B6F47] dark:text-[#C5A572]'
                          : 'bg-[#FAF9F6] dark:bg-[#201E1A] border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#8B6F47]'
                      }`}
                    >
                      <Sun className="w-3 h-3" />
                      <span>{routineBoard.today.hasMorningAdhkar ? 'محصّن' : 'الصباح'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLogAdhkar('evening', todayStr)}
                      disabled={routineBoard.today.hasEveningAdhkar}
                      className={`h-7 px-2.5 rounded-lg text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer border transition-colors ${
                        routineBoard.today.hasEveningAdhkar
                          ? 'bg-[#EFECE5] dark:bg-[#24211D] border-[#C5A572]/60 text-[#8B6F47] dark:text-[#C5A572]'
                          : 'bg-[#FAF9F6] dark:bg-[#201E1A] border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#8B6F47]'
                      }`}
                    >
                      <Moon className="w-3 h-3" />
                      <span>{routineBoard.today.hasEveningAdhkar ? 'يوم محصّن' : 'المساء'}</span>
                    </button>
                    {!routineBoard.today.isGoldenMutmain && (
                      <button
                        type="button"
                        onClick={() => handleQuickIstighfarBoost(200, todayStr)}
                        className="h-7 px-2.5 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] text-[10px] font-mono font-bold cursor-pointer hover:opacity-90"
                      >
                        +200
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => openZoom('routine')}
                  className="h-7 w-7 rounded-lg bg-[#EFECE5] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] flex items-center justify-center text-[#5E5A53] dark:text-[#C5A572] cursor-pointer hover:border-[#8B6F47]"
                  aria-label="تكبير لوحة الروتين"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 21-Day Visual Mosaic */}
            <div className="grid grid-cols-7 lg:grid-cols-21 gap-1.5">
              {routineBoard.days.map((day) => {
                let surfaceCls =
                  'bg-[#F6F4EF] dark:bg-[#1F1D1A] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#E5DFD3]';
                if (day.isGoldenMutmain) {
                  surfaceCls =
                    'bg-[#1F4E37] dark:bg-[#23573E] border border-[#1F4E37] text-[#FAF9F6]';
                } else if (day.hasSilverShield) {
                  surfaceCls =
                    'bg-[#EFECE5] dark:bg-[#26231E] border border-[#C5A572]/60 text-[#1A1917] dark:text-[#E8DFD1]';
                }

                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedRoutineDate(day.dateStr);
                      openZoom('routine');
                    }}
                    title={`${day.shortDate} · ${day.shieldTitle}`}
                    className={`rounded-lg p-1.5 flex flex-col items-center justify-between min-h-[54px] cursor-pointer transition-colors hover:border-[#8B6F47] ${surfaceCls}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-[9px] font-mono tabular-nums font-bold">
                        {day.dayNum}
                      </span>
                      {day.hasSilverShield ? (
                        <SilverShieldIcon
                          className="w-3.5 h-3.5"
                          doubleShield={day.hasMorningAdhkar && day.hasEveningAdhkar}
                        />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            day.isGoldenMutmain ? 'bg-[#C5A572]' : 'bg-[#8B6F47]/35 dark:bg-[#C5A572]/35'
                          }`}
                        />
                      )}
                    </div>
                    <div className="w-full h-1 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden mt-1">
                      <div
                        className={
                          day.isGoldenMutmain
                            ? 'h-full bg-[#C5A572]'
                            : 'h-full bg-[#1F4E37] dark:bg-[#4EA87E]'
                        }
                        style={{ width: `${day.progressToMutmainPct}%` }}
                      />
                    </div>
                    <span className="text-[8px] font-bold truncate w-full text-center mt-0.5">
                      {day.isGoldenMutmain
                        ? 'مطمئن'
                        : day.hasMorningAdhkar && day.hasEveningAdhkar
                        ? 'محصّن×2'
                        : day.hasMorningAdhkar
                        ? 'محصّن'
                        : day.hasEveningAdhkar
                        ? 'يوم محصّن'
                        : `${day.progressToMutmainPct}%`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PLANS TAB                                                             */}
      {/* ===================================================================== */}
      {section === 'plans' && (
        <section className="space-y-2.5">
          <select
            value={selectedPlanId}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-alexandria focus:outline-none"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            {independentTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          {projectPerf && selectedProject ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-[#1A1917] dark:bg-[#211F1B] border border-[#2C2A26] text-[#C5A572] p-3.5 rounded-xl">
                  <span className="text-[11px] text-[#A9A295] block">الإنجاز</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#FAF9F6]">
                    {projectPerf.overallPct}%
                  </span>
                </div>
                <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-3.5 rounded-xl">
                  <span className="text-[11px] text-[#78736A] dark:text-[#A9A295] block">الحالة</span>
                  <span className="text-sm font-bold flex items-center gap-1 mt-1">
                    {projectPerf.isComplete ? <Unlock className="w-3.5 h-3.5 text-[#1F4E37] dark:text-[#4EA87E]" /> : <Lock className="w-3.5 h-3.5 text-[#8B6F47] dark:text-[#C5A572]" />}
                    <span className="font-mono tabular-nums">
                      {projectPerf.completedTasksCount}/{projectPerf.totalTasksCount}
                    </span>
                  </span>
                </div>
                <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-3.5 rounded-xl">
                  <span className="text-[11px] text-[#78736A] dark:text-[#A9A295] block">الوحدات</span>
                  <span className="text-xl font-bold font-mono tabular-nums">
                    {projectPerf.totalCompletedUnits}/{projectPerf.totalTargetUnits}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-3.5 rounded-xl">
                  <span className="text-[11px] text-[#78736A] dark:text-[#A9A295] block">الالتزام</span>
                  <span className="text-2xl font-bold font-mono tabular-nums">
                    {projectPerf.onTimeCompliancePct}%
                  </span>
                </div>
              </div>

              <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl p-3.5 space-y-2.5">
                {selectedProject.tasks.map((t) => {
                  const totalTarget = Math.max(
                    1,
                    t.totalProjectTarget || t.dailyTarget * selectedProject.durationDays
                  );
                  const pct = Math.min(100, Math.round((t.completedCount / totalTarget) * 100));
                  return (
                    <div key={t.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              t.isDone ? 'text-[#1F4E37] dark:text-[#4EA87E]' : 'text-[#8B6F47]/40 dark:text-[#A9A295]/40'
                            }`}
                          />
                          {t.title}
                        </span>
                        <span className="font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                          {t.completedCount}/{totalTarget}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#EAE6DD] dark:bg-[#26231E] overflow-hidden">
                        <div className="h-full rounded-full bg-[#1F4E37] dark:bg-[#4EA87E]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : selectedIndependent ? (
            <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl p-4 flex items-center justify-between">
              <span className="text-sm font-semibold">{selectedIndependent.title}</span>
              <span className="font-mono tabular-nums text-base font-bold">
                {selectedIndependent.completedToday}/{selectedIndependent.dailyTarget}
              </span>
            </div>
          ) : null}

          {planSessions.length > 0 && (
            <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl overflow-hidden">
              <table className="w-full text-right text-xs">
                <tbody>
                  {planSessions.slice(0, 8).map((s, i) => (
                    <tr
                      key={s.id}
                      className={i % 2 === 1 ? 'bg-[#FAF9F6] dark:bg-[#1F1D1A]' : ''}
                    >
                      <td className="py-2 px-3 font-medium">{s.title}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                        {s.startPoint ?? 0}–{s.endPoint ?? (s.page || s.count || 1)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums">
                        {Math.max(1, Math.round(s.durationSeconds / 60))} د
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* PERIOD TAB                                                            */}
      {/* ===================================================================== */}
      {section === 'period' && (
        <section className="space-y-2.5">
          <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {[7, 10, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => applyPeriodPreset(days)}
                  className="px-3 py-1 rounded-lg bg-[#EFECE5] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-mono cursor-pointer hover:border-[#8B6F47]"
                >
                  {days} ي
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-mono focus:outline-none"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs font-mono focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-[#1A1917] dark:bg-[#211F1B] border border-[#2C2A26] text-[#C5A572] p-3.5 rounded-xl">
              <span className="text-[11px] text-[#A9A295] block">الاستمرارية</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[#FAF9F6]">{periodPerf.consistencyPct}%</span>
            </div>
            <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-3.5 rounded-xl">
              <span className="text-[11px] text-[#78736A] dark:text-[#A9A295] block">الصفحات</span>
              <span className="text-xl font-bold font-mono tabular-nums">{periodPerf.totalPages}</span>
            </div>
            <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-3.5 rounded-xl">
              <span className="text-[11px] text-[#78736A] dark:text-[#A9A295] block">الذكر</span>
              <span className="text-xl font-bold font-mono tabular-nums">{periodPerf.totalDhikr}</span>
            </div>
          </div>

          {(() => {
            const countsByTitle = new Map<string, number>();
            periodPerf.sessions
              .filter((s) => s.type === 'dhikr' || s.type === 'misbaha' || s.type === 'wird')
              .forEach((s) => {
                const key = (s.title || 'ذكر').trim();
                countsByTitle.set(key, (countsByTitle.get(key) || 0) + (s.count || 1));
              });
            const dhikrRows = Array.from(countsByTitle.entries())
              .map(([title, total]) => ({ title, total }))
              .sort((a, b) => b.total - a.total)
              .slice(0, 12);
            const maxDhikr = Math.max(1, ...dhikrRows.map((r) => r.total));
            if (dhikrRows.length === 0) return null;
            return (
              <div className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold font-alexandria">شارت الأذكار والأوراد</span>
                  <span className="text-[10px] font-mono tabular-nums text-[#78736A] dark:text-[#A9A295]">
                    {dhikrRows.length} ذكر
                  </span>
                </div>
                <div className="space-y-2">
                  {dhikrRows.map((row) => (
                    <div key={row.title} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                      <span className="col-span-4 font-semibold truncate">{row.title}</span>
                      <div className="col-span-6 h-1.5 rounded-full bg-[#EAE6DD] dark:bg-[#26231E] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#1F4E37] dark:bg-[#4EA87E]"
                          style={{ width: `${Math.max(8, Math.round((row.total / maxDhikr) * 100))}%` }}
                        />
                      </div>
                      <span className="col-span-2 text-left font-mono font-bold tabular-nums">
                        {row.total}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* ===================================================================== */}
      {/* CLICK-TO-EXPAND ZOOM MODAL                                            */}
      {/* ===================================================================== */}
      {expandedChart && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          onClick={closeZoom}
        >
          <div
            className="bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
              <div className="flex items-center gap-2 font-bold font-alexandria text-sm">
                <span>
                  {expandedChart === 'book_3d' && 'المصحف · 604 صفحة'}
                  {expandedChart === 'achievement' && 'الإنجاز · عدد ونسبة'}
                  {expandedChart === 'remaining' && 'المتبقي للتختيم'}
                  {expandedChart === 'forecast' && 'التنبؤ بتاريخ الانتهاء'}
                  {expandedChart === 'speed' && 'السرعة · حرف/دقيقة'}
                  {expandedChart === 'page_avg' && 'متوسط الصفحة الموزون بالأحرف'}
                  {expandedChart === 'position' && 'السرعة في نفس الموقع'}
                  {expandedChart === 'growth' && 'التسارع والنمو · 7 أيام'}
                  {expandedChart === 'bottlenecks' && 'مؤشرات المعيقات'}
                  {expandedChart === 'routine' && 'لوحة الروتين اليومي'}
                </span>
              </div>
              <button
                type="button"
                onClick={closeZoom}
                className="w-8 h-8 rounded-lg bg-[#EFECE5] dark:bg-[#24211D] flex items-center justify-center cursor-pointer hover:opacity-80"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. ZOOMED 3D BOOK */}
            {expandedChart === 'book_3d' && (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-[#1A1917] text-[#C5A572]">
                    <div className="text-[10px] text-[#A9A295]">النسبة</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[#FAF9F6]">
                      {effectiveBookPct}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">الصفحة</div>
                    <div className="text-lg font-bold font-mono tabular-nums">
                      {effectiveBookPages}/604
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">الأجزاء</div>
                    <div className="text-lg font-bold font-mono tabular-nums">
                      {Math.min(30, Math.max(1, Math.ceil(effectiveBookPages / 20)))}/30
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">المتبقي</div>
                    <div className="text-lg font-bold font-mono tabular-nums">
                      {604 - effectiveBookPages}
                    </div>
                  </div>
                </div>

                <div className="w-full h-[340px] sm:h-[390px] rounded-xl border border-[#E5E1D8] dark:border-[#2C2A26] overflow-hidden">
                  <BookKhatmah2DChart
                    completedPages={effectiveBookPages}
                    totalPages={TOTAL_MUSHAF_PAGES}
                    interactive={true}
                    isDark={isDark}
                  />
                </div>

                <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                  <span className="text-xs font-mono tabular-nums shrink-0 font-bold">
                    {effectiveBookPages} / 604
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={604}
                    value={effectiveBookPages}
                    onChange={(e) => setPreviewBookPages(Number(e.target.value))}
                    className="flex-1 accent-[#1A1917] dark:accent-[#C5A572] cursor-pointer"
                  />
                  {previewBookPages !== null && (
                    <button
                      type="button"
                      onClick={() => setPreviewBookPages(null)}
                      className="h-7 px-2.5 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] text-[11px] font-alexandria flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>الواقع</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 2. ZOOMED ACHIEVEMENT */}
            {expandedChart === 'achievement' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#1A1917] text-[#FAF9F6] flex flex-col items-center gap-3">
                  <MiniDonutRing
                    pct={khatmah.donePagesPct}
                    color={LUXE.champagne}
                    trackColor="#332F29"
                    size={130}
                    strokeWidth={14}
                    label={`${khatmah.donePagesPct}%`}
                  />
                  <div className="text-center font-mono tabular-nums space-y-1">
                    <div className="text-xs text-[#C5A572]">الصفحات (604)</div>
                    <div className="text-sm font-bold text-[#FAF9F6]">
                      {khatmah.donePagesCount} منجز · {khatmah.remainingPagesCount} متبقٍ
                    </div>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] flex flex-col items-center gap-3">
                  <MiniDonutRing
                    pct={khatmah.doneLettersPct}
                    color={growthStroke}
                    trackColor="#E5E1D8"
                    size={130}
                    strokeWidth={14}
                    label={`${khatmah.doneLettersPct}%`}
                  />
                  <div className="text-center font-mono tabular-nums space-y-1">
                    <div className="text-xs text-[#78736A] dark:text-[#A9A295]">
                      الأحرف ({TOTAL_MUSHAF_LETTERS.toLocaleString('ar-SA')})
                    </div>
                    <div className="text-sm font-bold">
                      {khatmah.doneLettersCount.toLocaleString('ar-SA')} ·{' '}
                      {khatmah.remainingLettersCount.toLocaleString('ar-SA')}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. ZOOMED REMAINING */}
            {expandedChart === 'remaining' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-[#1A1917] text-[#FAF9F6]">
                    <div className="text-[10px] text-[#C5A572]">الصفحات المتبقية</div>
                    <div className="text-2xl font-bold">{khatmah.remainingPagesCount}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">الأجزاء المتبقية</div>
                    <div className="text-2xl font-bold">{khatmah.remainingJuzCount}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">الأحرف المتبقية</div>
                    <div className="text-xl font-bold">
                      {khatmah.remainingLettersCount.toLocaleString('ar-SA')}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">الساعات المقدرة</div>
                    <div className="text-2xl font-bold">{khatmah.estimatedRemainingHours} س</div>
                  </div>
                </div>
                <div className="grid grid-cols-10 sm:grid-cols-15 gap-1.5">
                  {Array.from({ length: 30 }).map((_, idx) => {
                    const juzNum = idx + 1;
                    const done = juzNum < khatmah.currentJuz;
                    const curr = juzNum === khatmah.currentJuz;
                    return (
                      <div
                        key={juzNum}
                        className={`h-9 rounded-md flex items-center justify-center text-[11px] font-mono tabular-nums font-bold ${
                          done
                            ? 'bg-[#1F4E37] text-[#FAF9F6]'
                            : curr
                            ? 'bg-[#C5A572] text-[#1A1917]'
                            : 'bg-[#EFECE5] dark:bg-[#24211D] text-[#78736A] dark:text-[#A9A295]'
                        }`}
                      >
                        {juzNum}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. ZOOMED FORECAST */}
            {expandedChart === 'forecast' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
                  <div className="p-3.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">
                      أداء اليوم ({khatmah.todayPages} ص)
                    </div>
                    <div className="text-base font-bold font-alexandria mt-1">
                      {khatmah.todayForecast.projectedDate?.hijri || '—'}
                    </div>
                    <div className="text-xs font-mono text-[#1F4E37] dark:text-[#4EA87E]">
                      {khatmah.todayForecast.daysRemaining !== null
                        ? `${khatmah.todayForecast.daysRemaining} يوم`
                        : '0 ص اليوم'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">
                      متوسط 7 أيام ({khatmah.rolling7AvgPages} ص)
                    </div>
                    <div className="text-base font-bold font-alexandria mt-1">
                      {khatmah.rollingForecast.projectedDate?.hijri || '—'}
                    </div>
                    <div className="text-xs font-mono text-[#78736A] dark:text-[#A9A295]">
                      {khatmah.rollingForecast.daysRemaining ?? '—'} يوم
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#1A1917] text-[#FAF9F6]">
                    <div className="text-[10px] text-[#C5A572]">محاكاة ({activePace} ص/ي)</div>
                    <div className="text-base font-bold font-alexandria mt-1 text-white">
                      {customTargetDate.hijri}
                    </div>
                    <div className="text-xs font-mono font-bold text-[#C5A572]">
                      {customDaysRemaining} يوم
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                  <span className="text-xs font-mono tabular-nums font-bold shrink-0">
                    {activePace} ص/يوم
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={40}
                    value={activePace}
                    onChange={(e) => setPacePagesPerDay(Number(e.target.value))}
                    className="flex-1 accent-[#1A1917] dark:accent-[#C5A572] cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* 5 & 6. ZOOMED SPEED OR POSITION */}
            {(expandedChart === 'speed' || expandedChart === 'position') && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-[#1A1917] text-[#FAF9F6]">
                    <div className="text-[10px] text-[#C5A572]">السرعة العامة</div>
                    <div className="text-xl font-bold">{khatmah.lettersPerMinute} ح/د</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">
                      {khatmah.samePosLabel}
                    </div>
                    <div className="text-xl font-bold">{khatmah.samePosLettersPerMin} ح/د</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">السرعة بالساعة</div>
                    <div className="text-xl font-bold">{khatmah.pagesPerHourStd} ص/س</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">
                      كثافة ص {khatmah.currentPage}
                    </div>
                    <div className="text-xl font-bold">{khatmah.samePosPageDensityLetters} ح</div>
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#1A1917]">
                  <MiniAreaSparkline
                    values={lpmSeries}
                    stroke={expandedChart === 'position' ? LUXE.champagne : LUXE.emeraldBright}
                    gradId="zoomSpeedGrad"
                    height={140}
                  />
                </div>
              </div>
            )}

            {/* 7. ZOOMED PAGE AVG */}
            {expandedChart === 'page_avg' && (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-[#1A1917] text-[#FAF9F6] flex items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[#C5A572]">زمن الصفحة الواحدة</div>
                    <div className="text-3xl font-bold font-mono tabular-nums text-[#FAF9F6]">
                      {formatDurationArabic(khatmah.weightedAvgSecPerStdPage)}
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#2A2621] text-sm font-mono tabular-nums font-bold text-[#C5A572]">
                      <span>{pagesPerMinute}</span>
                      <span>صفحة / دقيقة</span>
                    </div>
                  </div>
                  <MushafPageIllustration className="w-20 h-24 shrink-0" />
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">صفحة/دقيقة</div>
                    <div className="text-xl font-bold text-[#1F4E37] dark:text-[#4EA87E]">
                      {pagesPerMinute}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">الزمن الخام</div>
                    <div className="text-xl font-bold">
                      {formatDurationArabic(khatmah.rawAvgSecPerPage)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">معدل صفحاتك</div>
                    <div className="text-xl font-bold">{khatmah.avgLettersPerLoggedPage} ح</div>
                  </div>
                </div>
                <div className="space-y-2.5 p-4 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] text-xs font-mono tabular-nums">
                  {[
                    { label: 'الفاتحة ص1', val: 139, color: 'bg-[#8B6F47]/45 dark:bg-[#C5A572]/45' },
                    {
                      label: `الحالية ص${khatmah.currentPage}`,
                      val: khatmah.samePosPageDensityLetters,
                      color: 'bg-[#C5A572]',
                    },
                    {
                      label: 'متوسط صفحاتك',
                      val: khatmah.avgLettersPerLoggedPage,
                      color: 'bg-[#1F4E37] dark:bg-[#4EA87E]',
                    },
                    {
                      label: 'المعيارية',
                      val: STANDARD_PAGE_LETTERS,
                      color: 'bg-[#1A1917] dark:bg-[#FAF9F6]',
                    },
                  ].map((row) => (
                    <div key={row.label} className="grid grid-cols-12 items-center gap-2">
                      <span className="col-span-3 truncate">{row.label}</span>
                      <div className="col-span-7 h-2.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.color}`}
                          style={{ width: `${Math.min(100, Math.round((row.val / 600) * 100))}%` }}
                        />
                      </div>
                      <span className="col-span-2 text-left font-bold">{row.val} ح</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. ZOOMED 7-DAY GROWTH */}
            {expandedChart === 'growth' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2.5 text-center font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-[#1A1917] text-[#FAF9F6]">
                    <div className="text-[10px] text-[#C5A572]">النمو</div>
                    <div className="text-2xl font-bold">
                      {khatmah.growthPct >= 0 ? `+${khatmah.growthPct}%` : `${khatmah.growthPct}%`}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">التسارع</div>
                    <div className="text-2xl font-bold">
                      {khatmah.accelerationPct >= 0
                        ? `+${khatmah.accelerationPct}%`
                        : `${khatmah.accelerationPct}%`}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D]">
                    <div className="text-[10px] text-[#78736A] dark:text-[#A9A295]">متوسط يومي</div>
                    <div className="text-xl font-bold">
                      {khatmah.rolling7AvgLetters.toLocaleString('ar-SA')} ح
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-44 p-4 rounded-lg bg-[#1A1917] text-[#FAF9F6]">
                  {khatmah.dailyVolumeSeries.map((pt, idx) => {
                    const hPct =
                      pt.letters > 0 ? Math.max(12, Math.round((pt.letters / maxLetters7d) * 100)) : 5;
                    const isActive = selectedDayIdx === idx;
                    return (
                      <button
                        key={pt.dateStr}
                        type="button"
                        onClick={() => setSelectedDayIdx(idx)}
                        className="flex flex-col items-center justify-end h-full gap-1.5 cursor-pointer"
                      >
                        <span className="text-[10px] font-mono tabular-nums text-[#C5A572]">
                          {pt.pages} ص
                        </span>
                        <div className="w-full flex-1 flex items-end">
                          <div
                            className={`w-full rounded-md transition-all ${
                              isActive
                                ? 'bg-[#C5A572]'
                                : pt.letters > 0
                                ? 'bg-[#4EA87E]'
                                : 'bg-[#2E2B26]'
                            }`}
                            style={{ height: `${hPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[#FAF9F6]/75">{pt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedDayIdx !== null && khatmah.dailyVolumeSeries[selectedDayIdx] && (
                  <div className="flex items-center justify-around p-2.5 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] text-xs font-mono tabular-nums">
                    <span>{khatmah.dailyVolumeSeries[selectedDayIdx].dateStr}</span>
                    <span>{khatmah.dailyVolumeSeries[selectedDayIdx].pages} ص</span>
                    <span>{khatmah.dailyVolumeSeries[selectedDayIdx].letters.toLocaleString('ar-SA')} ح</span>
                    <span>{khatmah.dailyVolumeSeries[selectedDayIdx].minutes} د</span>
                    <span>{khatmah.dailyVolumeSeries[selectedDayIdx].lpm} ح/د</span>
                  </div>
                )}
              </div>
            )}

            {/* 9. ZOOMED BOTTLENECKS */}
            {expandedChart === 'bottlenecks' && (
              <div className="space-y-2.5">
                {khatmah.bottleneckSurahs.length === 0 ? (
                  <div className="py-10 text-center text-sm font-mono text-[#1F4E37] dark:text-[#4EA87E]">
                    0 معيقات
                  </div>
                ) : (
                  khatmah.bottleneckSurahs.map((b, idx) => (
                    <div
                      key={b.surahNumber}
                      className="p-3 rounded-lg bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2 text-xs font-bold">
                          <span className="font-mono text-[#78736A] dark:text-[#C5A572]">#{idx + 1}</span>
                          <span>{b.surahName}</span>
                          <span className="font-mono tabular-nums text-[#8B6F47] dark:text-[#C5A572]">
                            +{b.slowdownPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#8B6F47] dark:bg-[#C5A572]"
                            style={{ width: `${Math.min(100, Math.max(15, b.slowdownPct * 2))}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums text-xs shrink-0">
                        <span>{formatDurationArabic(b.avgSecPerStdPage)}</span>
                        <span>· {b.lettersPerMinute} ح/د</span>
                        {onJumpToPage && (
                          <button
                            type="button"
                            onClick={() => {
                              closeZoom();
                              onJumpToPage(b.startPage);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] text-[11px] font-alexandria font-bold cursor-pointer"
                          >
                            ص {b.startPage}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 10. ZOOMED DAILY ROUTINE */}
            {expandedChart === 'routine' && (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 border ${
                    selectedRoutineDay.isGoldenMutmain
                      ? 'bg-[#1F4E37] border-[#1F4E37] text-[#FAF9F6]'
                      : selectedRoutineDay.hasSilverShield
                      ? 'bg-[#EFECE5] dark:bg-[#26231E] border-[#C5A572]/60 text-[#1A1917] dark:text-[#E8DFD1]'
                      : 'bg-[#F6F4EF] dark:bg-[#24211D] border-[#E5E1D8] dark:border-[#2C2A26]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {selectedRoutineDay.hasSilverShield ? (
                      <SilverShieldIcon
                        className="w-9 h-9"
                        doubleShield={
                          selectedRoutineDay.hasMorningAdhkar && selectedRoutineDay.hasEveningAdhkar
                        }
                      />
                    ) : (
                      <Shield className="w-7 h-7 opacity-40" />
                    )}
                    <div>
                      <div className="text-sm font-bold font-mono tabular-nums">
                        {selectedRoutineDay.dateStr} · {selectedRoutineDay.shieldTitle}
                      </div>
                      <div className="text-xs font-mono tabular-nums opacity-80">
                        قرآن: {selectedRoutineDay.quranPages} ص · استغفار:{' '}
                        {selectedRoutineDay.istighfarCount} ·{' '}
                        {selectedRoutineDay.totalEquivLetters.toLocaleString('ar-SA')}/
                        {MUTMAIN_LETTER_THRESHOLD.toLocaleString('ar-SA')} ح
                      </div>
                    </div>
                  </div>

                  {onUpdateState && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLogAdhkar('morning', selectedRoutineDay.dateStr)}
                        disabled={selectedRoutineDay.hasMorningAdhkar}
                        className="h-8 px-2.5 rounded-lg bg-[#FFFFFF]/90 dark:bg-[#191816] text-[#1A1917] dark:text-[#FAF9F6] text-xs font-alexandria flex items-center gap-1 cursor-pointer"
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>{selectedRoutineDay.hasMorningAdhkar ? 'محصّن' : 'الصباح'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLogAdhkar('evening', selectedRoutineDay.dateStr)}
                        disabled={selectedRoutineDay.hasEveningAdhkar}
                        className="h-8 px-2.5 rounded-lg bg-[#FFFFFF]/90 dark:bg-[#191816] text-[#1A1917] dark:text-[#FAF9F6] text-xs font-alexandria flex items-center gap-1 cursor-pointer"
                      >
                        <Moon className="w-3.5 h-3.5" />
                        <span>{selectedRoutineDay.hasEveningAdhkar ? 'يوم محصّن' : 'المساء'}</span>
                      </button>
                      {!selectedRoutineDay.isGoldenMutmain && (
                        <button
                          type="button"
                          onClick={() => handleQuickIstighfarBoost(200, selectedRoutineDay.dateStr)}
                          className="h-8 px-2.5 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] text-xs font-mono font-bold cursor-pointer"
                        >
                          +200
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-7 gap-2">
                  {routineBoard.days.map((day) => {
                    const isSel = day.dateStr === selectedRoutineDay.dateStr;
                    let cls =
                      'bg-[#F6F4EF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26]';
                    if (day.isGoldenMutmain) {
                      cls = 'bg-[#1F4E37] border border-[#1F4E37] text-[#FAF9F6]';
                    } else if (day.hasSilverShield) {
                      cls =
                        'bg-[#EFECE5] dark:bg-[#26231E] border border-[#C5A572]/60 text-[#1A1917] dark:text-[#E8DFD1]';
                    }
                    return (
                      <button
                        key={day.dateStr}
                        type="button"
                        onClick={() => setSelectedRoutineDate(day.dateStr)}
                        className={`p-2 rounded-lg flex flex-col items-center gap-1 cursor-pointer transition-colors ${cls} ${
                          isSel ? 'ring-2 ring-[#C5A572]' : ''
                        }`}
                      >
                        <span className="text-[10px] font-mono tabular-nums font-bold">
                          {day.shortDate}
                        </span>
                        {day.hasSilverShield && (
                          <SilverShieldIcon
                            className="w-4 h-4"
                            doubleShield={day.hasMorningAdhkar && day.hasEveningAdhkar}
                          />
                        )}
                        <span className="text-[9px] font-bold truncate max-w-full">
                          {day.isGoldenMutmain ? 'مطمئن' : `${day.progressToMutmainPct}%`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
