import { AppState, SessionRecord } from '../types';
import { countArabicLetters, KNOWN_DHIKR_BASE_LETTERS } from './beadCalculator';
import { getJuzForPage, getSurahForPage, SURAHS_META } from './quranData';

export const TOTAL_MUSHAF_PAGES = 604;
export const TOTAL_MUSHAF_LETTERS = 322604;
export const STANDARD_PAGE_LETTERS = Math.round(TOTAL_MUSHAF_LETTERS / TOTAL_MUSHAF_PAGES); // 534 letters
export const MUTMAIN_LETTER_THRESHOLD = 10000; // 1000 Istighfar (1000 * 10 = 10,000) or ~1 Juz of Quran
export const MUTMAIN_PAGES_THRESHOLD = 20; // 1 standard Juz (20 pages)
export const MUTMAIN_ISTIGHFAR_THRESHOLD = 1000;

/**
 * Builds deterministic Madani Mushaf (604 pages) per-page letter counts summing accurately to 322,604.
 * Accounts for:
 * - Page 1 (Al-Fatihah): 139 letters
 * - Page 2 (Al-Baqarah opening frame): 185 letters
 * - Early Al-Baqarah pages ramping up into full dense prose
 * - Surah headers on start pages (-65 letters per surah opening banner/Basmala)
 * - Short dense Surahs in Juz 29-30 (pages 582-604) where frequent Surah dividers reduce letter density
 */
const MUSHAF_PAGE_LETTERS: number[] = (() => {
  const raw = new Array<number>(TOTAL_MUSHAF_PAGES + 1).fill(540);
  const startPagesCount = new Map<number, number>();
  for (const s of SURAHS_META) {
    startPagesCount.set(s.startPage, (startPagesCount.get(s.startPage) || 0) + 1);
  }

  for (let p = 1; p <= TOTAL_MUSHAF_PAGES; p++) {
    if (p === 1) {
      raw[p] = 139;
      continue;
    }
    if (p === 2) {
      raw[p] = 185;
      continue;
    }
    if (p <= 10) {
      // Smooth ramp-up across early opening pages after Fatiha/Baqarah opening
      raw[p] = 465 + Math.round(((p - 3) / 7) * 105);
      continue;
    }

    const headersOnPage = startPagesCount.get(p) || 0;
    let base = 562;

    if (p <= 50) {
      base = 588; // Dense Madani narrative (Al-Baqarah)
    } else if (p <= 207) {
      base = 576;
    } else if (p <= 404) {
      base = 556;
    } else if (p <= 520) {
      base = 528;
    } else if (p <= 581) {
      base = 478;
    } else {
      // Juz Amma (pp 582-604) has shorter ayahs and frequent Surah titles
      base = 420 - Math.round(((p - 582) / 22) * 145);
    }

    // Subtle natural wave across pages + deduction for surah headers
    const wave = Math.round(Math.sin(p * 0.43) * 18);
    const headerPenalty = headersOnPage * 52;
    raw[p] = Math.max(175, base + wave - headerPenalty);
  }

  // Exact normalization of adjustable pages (3..603) so total sums strictly to TOTAL_MUSHAF_LETTERS
  let sumAll = 0;
  for (let p = 1; p <= TOTAL_MUSHAF_PAGES; p++) sumAll += raw[p];
  raw[604] = 198; // Ikhlas (47) + Falaq (71) + Nas (80)
  sumAll = 0;
  for (let p = 1; p <= TOTAL_MUSHAF_PAGES; p++) sumAll += raw[p];

  const diff = TOTAL_MUSHAF_LETTERS - sumAll;
  const adjustableCount = 600; // pages 4..603
  const perPageDelta = Math.trunc(diff / adjustableCount);
  let remainder = diff - perPageDelta * adjustableCount;

  for (let p = 4; p <= 603; p++) {
    raw[p] += perPageDelta;
    if (remainder > 0) {
      raw[p] += 1;
      remainder -= 1;
    } else if (remainder < 0) {
      raw[p] -= 1;
      remainder += 1;
    }
  }

  return raw;
})();

export function getPageLetterCount(page: number): number {
  const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, Math.round(page)));
  return MUSHAF_PAGE_LETTERS[clamped] || STANDARD_PAGE_LETTERS;
}

export function getLettersForPageRange(startPage: number, endPage: number): number {
  const start = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, Math.min(startPage, endPage)));
  const end = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, Math.max(startPage, endPage)));
  let total = 0;
  for (let p = start; p <= end; p++) {
    total += getPageLetterCount(p);
  }
  return total;
}

export function formatDurationArabic(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem} ث`;
  if (rem === 0) return `${mins} د`;
  return `${mins}:${rem.toString().padStart(2, '0')} د`;
}

export function formatArabicProjectedDate(date: Date): {
  hijri: string;
  gregorian: string;
  weekday: string;
  iso: string;
} {
  const iso = date.toISOString().split('T')[0];
  let hijri = '';
  try {
    hijri = date.toLocaleDateString('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    hijri = date.toLocaleDateString('ar-SA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const gregorian = date.toLocaleDateString('ar-EG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const weekday = date.toLocaleDateString('ar-SA', { weekday: 'long' });
  return { hijri, gregorian, weekday, iso };
}

export interface SurahBottleneckItem {
  surahNumber: number;
  surahName: string;
  startPage: number;
  loggedPagesCount: number;
  avgSecPerStdPage: number;
  lettersPerMinute: number;
  slowdownPct: number;
  reason: string;
}

export interface DailyVolumePoint {
  dateStr: string;
  label: string;
  pages: number;
  letters: number;
  minutes: number;
  lpm: number;
}

export interface KhatmahAnalytics {
  // Position & Achievement
  currentPage: number;
  currentSurahName: string;
  currentJuz: number;
  donePagesCount: number;
  remainingPagesCount: number;
  donePagesPct: number;
  remainingPagesPct: number;
  doneLettersCount: number;
  remainingLettersCount: number;
  doneLettersPct: number;
  remainingLettersPct: number;
  remainingJuzCount: number;

  // Weighted Page Reading & Speed
  loggedPagesCount: number;
  avgLettersPerLoggedPage: number;
  rawAvgSecPerPage: number;
  weightedAvgSecPerStdPage: number;
  lettersPerMinute: number;
  pagesPerHourStd: number;
  estimatedRemainingHours: number;

  // Same Mushaf Position Speed
  samePosLabel: string;
  samePosLettersPerMin: number;
  samePosSecPerStdPage: number;
  samePosPagesCount: number;
  samePosVsOverallPct: number;
  samePosPageDensityLetters: number;

  // Dynamics: Acceleration / Slowdown / Growth
  accelerationPct: number;
  accelerationState: 'accelerating' | 'steady' | 'slowing';
  growthPct: number;
  dailyVolumeSeries: DailyVolumePoint[];

  // Bottlenecks (المعيقات)
  bottleneckSurahs: SurahBottleneckItem[];
  bottleneckPages: { page: number; surahName: string; slowdownPct: number }[];

  // Today & Completion Forecast
  todayStr: string;
  todayPages: number;
  todayLetters: number;
  todayMinutes: number;
  rolling7AvgPages: number;
  rolling7AvgLetters: number;
  todayForecast: {
    hasTodayActivity: boolean;
    daysRemaining: number | null;
    projectedDate: ReturnType<typeof formatArabicProjectedDate> | null;
  };
  rollingForecast: {
    daysRemaining: number | null;
    projectedDate: ReturnType<typeof formatArabicProjectedDate> | null;
  };
}

export function getPagesReadInSession(session: SessionRecord): number[] {
  if (session.type !== 'quran') return [];
  if (
    typeof session.startPoint === 'number' &&
    typeof session.endPoint === 'number' &&
    session.endPoint >= session.startPoint
  ) {
    const pages: number[] = [];
    for (let p = session.startPoint; p <= session.endPoint; p++) {
      if (p >= 1 && p <= TOTAL_MUSHAF_PAGES) pages.push(p);
    }
    return pages;
  }
  if (typeof session.page === 'number' && session.page >= 1 && session.page <= TOTAL_MUSHAF_PAGES) {
    return [session.page];
  }
  return [];
}

export function computeKhatmahAnalytics(state: AppState, nowDate: Date = new Date()): KhatmahAnalytics {
  const todayStr = nowDate.toISOString().split('T')[0];
  const currentPage = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, state.page || 1));
  const currentSurah = getSurahForPage(currentPage);
  const currentJuz = getJuzForPage(currentPage);

  const logs = state.logs || {};
  const sessions = state.sessions || [];
  const quranSessions = sessions.filter((s) => s.type === 'quran');

  // Unique pages covered: logged pages + continuous pages up to current stopped position - 1 (or currentPage if >= 1)
  const completedPageSet = new Set<number>();
  // الصفحة ١ هي نقطة البداية قبل أي قراءة، فلا تُحسب مقروءة إلا إذا سُجلت
  for (let p = 1; currentPage > 1 && p <= currentPage; p++) {
    completedPageSet.add(p);
  }
  Object.keys(logs).forEach((k) => {
    const num = Number(k);
    if (num >= 1 && num <= TOTAL_MUSHAF_PAGES) completedPageSet.add(num);
  });

  const donePagesCount = Math.min(TOTAL_MUSHAF_PAGES, completedPageSet.size);
  const remainingPagesCount = Math.max(0, TOTAL_MUSHAF_PAGES - donePagesCount);
  const donePagesPct = Math.round((donePagesCount / TOTAL_MUSHAF_PAGES) * 1000) / 10;
  const remainingPagesPct = Math.max(0, Math.round((100 - donePagesPct) * 10) / 10);

  let doneLettersCount = 0;
  completedPageSet.forEach((p) => {
    doneLettersCount += getPageLetterCount(p);
  });
  doneLettersCount = Math.min(TOTAL_MUSHAF_LETTERS, doneLettersCount);
  const remainingLettersCount = Math.max(0, TOTAL_MUSHAF_LETTERS - doneLettersCount);
  const doneLettersPct = Math.round((doneLettersCount / TOTAL_MUSHAF_LETTERS) * 1000) / 10;
  const remainingLettersPct = Math.max(0, Math.round((100 - doneLettersPct) * 10) / 10);
  const remainingJuzCount = Math.max(0, Math.round(((30 - currentJuz + (remainingPagesCount > 0 ? 0.5 : 0)) * 10)) / 10);

  // Page-by-page timing logs for letter-weighted calculations
  const loggedEntries = Object.entries(logs)
    .map(([pStr, entry]) => {
      const pageNum = Number(pStr);
      const dur = Math.max(10, entry?.dur || 0);
      const letters = getPageLetterCount(pageNum);
      return {
        page: pageNum,
        dur,
        letters,
        timestamp: entry?.timestamp || 0,
        secPerStdPage: dur * (STANDARD_PAGE_LETTERS / letters),
        lpm: (letters / dur) * 60,
        surah: getSurahForPage(pageNum),
        juz: getJuzForPage(pageNum),
      };
    })
    .filter((item) => item.page >= 1 && item.page <= TOTAL_MUSHAF_PAGES && item.dur > 0)
    .sort((a, b) => a.timestamp - b.timestamp);

  let totalLoggedSec = 0;
  let totalLoggedLetters = 0;
  loggedEntries.forEach((e) => {
    totalLoggedSec += e.dur;
    totalLoggedLetters += e.letters;
  });

  // Fallback to quranSessions if logs empty
  if (loggedEntries.length === 0 && quranSessions.length > 0) {
    quranSessions.filter((s) => !s.timeUnknown).forEach((s) => {
      const pages = getPagesReadInSession(s);
      const letters = pages.reduce((acc, p) => acc + getPageLetterCount(p), 0) || STANDARD_PAGE_LETTERS;
      totalLoggedLetters += letters;
      totalLoggedSec += Math.max(30, s.durationSeconds || 120);
    });
  }

  const loggedPagesCount = loggedEntries.length || donePagesCount;
  const avgLettersPerLoggedPage =
    loggedEntries.length > 0
      ? Math.round(totalLoggedLetters / loggedEntries.length)
      : Math.round(doneLettersCount / Math.max(1, donePagesCount));

  const rawAvgSecPerPage =
    loggedEntries.length > 0 ? Math.round(totalLoggedSec / loggedEntries.length) : 112;

  const lettersPerMinute =
    totalLoggedSec > 0 ? Math.round((totalLoggedLetters / totalLoggedSec) * 60) : 285;

  const weightedAvgSecPerStdPage =
    lettersPerMinute > 0 ? Math.round((STANDARD_PAGE_LETTERS / lettersPerMinute) * 60) : 112;

  const pagesPerHourStd =
    weightedAvgSecPerStdPage > 0
      ? Math.round((3600 / weightedAvgSecPerStdPage) * 10) / 10
      : 32;

  const estimatedRemainingHours =
    lettersPerMinute > 0
      ? Math.round((remainingLettersCount / (lettersPerMinute * 60)) * 10) / 10
      : Math.round(((remainingPagesCount * 112) / 3600) * 10) / 10;

  // Same Mushaf Position Speed (same Surah first, fallback to same Juz or adjacent +-10 pages)
  let samePosEntries = loggedEntries.filter((e) => e.surah.number === currentSurah.number);
  let samePosLabel = `سورة ${currentSurah.name}`;
  if (samePosEntries.length < 2) {
    samePosEntries = loggedEntries.filter((e) => e.juz === currentJuz);
    samePosLabel = `الجزء ${currentJuz}`;
  }
  if (samePosEntries.length === 0) {
    samePosEntries = loggedEntries.filter((e) => Math.abs(e.page - currentPage) <= 15);
    samePosLabel = `نطاق ص ${Math.max(1, currentPage - 15)}–${Math.min(604, currentPage + 15)}`;
  }

  let samePosLettersPerMin = lettersPerMinute;
  let samePosSecPerStdPage = weightedAvgSecPerStdPage;
  if (samePosEntries.length > 0) {
    const posSec = samePosEntries.reduce((a, b) => a + b.dur, 0);
    const posLetters = samePosEntries.reduce((a, b) => a + b.letters, 0);
    if (posSec > 0) {
      samePosLettersPerMin = Math.round((posLetters / posSec) * 60);
      samePosSecPerStdPage = Math.round((STANDARD_PAGE_LETTERS / Math.max(1, samePosLettersPerMin)) * 60);
    }
  }
  const samePosVsOverallPct =
    lettersPerMinute > 0
      ? Math.round(((samePosLettersPerMin - lettersPerMinute) / lettersPerMinute) * 100)
      : 0;
  const samePosPageDensityLetters = getPageLetterCount(currentPage);

  // Daily 7-day volume series + Acceleration & Growth
  const dailyVolumeSeries: DailyVolumePoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowDate);
    d.setDate(nowDate.getDate() - i);
    const dStr = d.toISOString().split('T')[0];
    const dayQ = quranSessions.filter((s) => s.date === dStr);
    const pageSet = new Set<number>();
    let secs = 0;
    dayQ.forEach((s) => {
      secs += s.durationSeconds || 0;
      getPagesReadInSession(s).forEach((p) => pageSet.add(p));
    });
    // Include logs recorded on dStr if not already in session range
    Object.entries(logs).forEach(([pStr, entry]) => {
      const pNum = Number(pStr);
      const entryIso =
        entry?.timestamp && !isNaN(entry.timestamp)
          ? new Date(entry.timestamp).toISOString().split('T')[0]
          : entry?.date;
      if (entryIso === dStr && !pageSet.has(pNum)) {
        pageSet.add(pNum);
        secs += entry.dur || 0;
      }
    });

    let letters = 0;
    pageSet.forEach((p) => {
      letters += getPageLetterCount(p);
    });
    const minutes = Math.round(secs / 60);
    const lpm = secs > 0 ? Math.round((letters / secs) * 60) : 0;

    dailyVolumeSeries.push({
      dateStr: dStr,
      label: d.toLocaleDateString('ar-SA', { weekday: 'short' }),
      pages: pageSet.size,
      letters,
      minutes,
      lpm,
    });
  }

  // Acceleration: compare speed (lpm) between recent active half vs earlier active half
  let accelerationPct = 0;
  if (loggedEntries.length >= 4) {
    const mid = Math.floor(loggedEntries.length / 2);
    const early = loggedEntries.slice(0, mid);
    const recent = loggedEntries.slice(mid);
    const earlySec = early.reduce((a, b) => a + b.dur, 0);
    const earlyLet = early.reduce((a, b) => a + b.letters, 0);
    const recentSec = recent.reduce((a, b) => a + b.dur, 0);
    const recentLet = recent.reduce((a, b) => a + b.letters, 0);
    const earlyLpm = earlySec > 0 ? (earlyLet / earlySec) * 60 : 0;
    const recentLpm = recentSec > 0 ? (recentLet / recentSec) * 60 : 0;
    if (earlyLpm > 0) {
      accelerationPct = Math.round(((recentLpm - earlyLpm) / earlyLpm) * 100);
    }
  } else {
    const activePts = dailyVolumeSeries.filter((d) => d.lpm > 0);
    if (activePts.length >= 2) {
      const prev = activePts[activePts.length - 2].lpm;
      const cur = activePts[activePts.length - 1].lpm;
      if (prev > 0) accelerationPct = Math.round(((cur - prev) / prev) * 100);
    }
  }
  const accelerationState: KhatmahAnalytics['accelerationState'] =
    accelerationPct >= 4 ? 'accelerating' : accelerationPct <= -4 ? 'slowing' : 'steady';

  // Growth rate: letters volume in recent 3 days vs preceding 4 days (normalized per day)
  const earlier4 = dailyVolumeSeries.slice(0, 4);
  const recent3 = dailyVolumeSeries.slice(4);
  const earlierDailyAvgLetters = earlier4.reduce((a, b) => a + b.letters, 0) / 4;
  const recentDailyAvgLetters = recent3.reduce((a, b) => a + b.letters, 0) / 3;
  let growthPct = 0;
  if (earlierDailyAvgLetters > 0) {
    growthPct = Math.round(
      ((recentDailyAvgLetters - earlierDailyAvgLetters) / earlierDailyAvgLetters) * 100
    );
  } else if (recentDailyAvgLetters > 0) {
    growthPct = 100;
  }

  // Bottleneck Surahs (السور التي تواجه بها تباطؤ)
  const bySurah = new Map<
    number,
    { surahNumber: number; surahName: string; startPage: number; totalDur: number; totalLetters: number; count: number; avgDensity: number }
  >();
  loggedEntries.forEach((e) => {
    const existing = bySurah.get(e.surah.number) || {
      surahNumber: e.surah.number,
      surahName: e.surah.name,
      startPage: e.surah.startPage,
      totalDur: 0,
      totalLetters: 0,
      count: 0,
      avgDensity: 0,
    };
    existing.totalDur += e.dur;
    existing.totalLetters += e.letters;
    existing.count += 1;
    bySurah.set(e.surah.number, existing);
  });

  const baselineSecPerStdPage = Math.max(30, weightedAvgSecPerStdPage);
  const bottleneckSurahs: SurahBottleneckItem[] = [];
  bySurah.forEach((item) => {
    if (item.totalDur <= 0 || item.totalLetters <= 0) return;
    const lpm = Math.round((item.totalLetters / item.totalDur) * 60);
    const secPerStdPage = Math.round((STANDARD_PAGE_LETTERS / Math.max(1, lpm)) * 60);
    const slowdownPct = Math.round(
      ((secPerStdPage - baselineSecPerStdPage) / baselineSecPerStdPage) * 100
    );
    const avgDensity = Math.round(item.totalLetters / item.count);

    if (slowdownPct >= 4) {
      let reason = 'طول زمن القراءة لكل 100 حرف';
      if (avgDensity >= 565) {
        reason = 'كثافة الأحرف العالية وطول الآيات';
      } else if (item.surahNumber === currentSurah.number) {
        reason = 'توقف متكرر في موضع الختمة الحالي';
      }
      bottleneckSurahs.push({
        surahNumber: item.surahNumber,
        surahName: item.surahName,
        startPage: item.startPage,
        loggedPagesCount: item.count,
        avgSecPerStdPage: secPerStdPage,
        lettersPerMinute: lpm,
        slowdownPct,
        reason,
      });
    }
  });
  bottleneckSurahs.sort((a, b) => b.slowdownPct - a.slowdownPct);

  // أبطأ الصفحات مقارنة بمتوسط القارئ
  const bottleneckPages = loggedEntries
    .map((e) => ({
      page: e.page,
      surahName: e.surah.name,
      slowdownPct: Math.round(((e.secPerStdPage - baselineSecPerStdPage) / baselineSecPerStdPage) * 100),
    }))
    .filter((p) => p.slowdownPct >= 4)
    .sort((a, b) => b.slowdownPct - a.slowdownPct)
    .slice(0, 5);

  // Today performance & Forecasts
  const todayPoint = dailyVolumeSeries[dailyVolumeSeries.length - 1];
  const todayPages = todayPoint?.pages || 0;
  const todayLetters = todayPoint?.letters || 0;
  const todayMinutes = todayPoint?.minutes || 0;

  const activeDaysWithReading = dailyVolumeSeries.filter((d) => d.letters > 0);
  const rollingDivisor = Math.max(1, activeDaysWithReading.length);
  const rolling7AvgPages =
    Math.round((dailyVolumeSeries.reduce((a, b) => a + b.pages, 0) / rollingDivisor) * 10) / 10;
  const rolling7AvgLetters = Math.round(
    dailyVolumeSeries.reduce((a, b) => a + b.letters, 0) / rollingDivisor
  );

  let todayDaysRemaining: number | null = null;
  let todayProjectedDate: ReturnType<typeof formatArabicProjectedDate> | null = null;
  if (remainingLettersCount === 0) {
    todayDaysRemaining = 0;
    todayProjectedDate = formatArabicProjectedDate(nowDate);
  } else if (todayLetters > 0) {
    todayDaysRemaining = Math.max(1, Math.ceil(remainingLettersCount / todayLetters));
    const target = new Date(nowDate);
    target.setDate(nowDate.getDate() + todayDaysRemaining);
    todayProjectedDate = formatArabicProjectedDate(target);
  }

  let rollingDaysRemaining: number | null = null;
  let rollingProjectedDate: ReturnType<typeof formatArabicProjectedDate> | null = null;
  if (remainingLettersCount === 0) {
    rollingDaysRemaining = 0;
    rollingProjectedDate = formatArabicProjectedDate(nowDate);
  } else if (rolling7AvgLetters > 0) {
    rollingDaysRemaining = Math.max(1, Math.ceil(remainingLettersCount / rolling7AvgLetters));
    const target = new Date(nowDate);
    target.setDate(nowDate.getDate() + rollingDaysRemaining);
    rollingProjectedDate = formatArabicProjectedDate(target);
  }

  return {
    currentPage,
    currentSurahName: currentSurah.name,
    currentJuz,
    donePagesCount,
    remainingPagesCount,
    donePagesPct,
    remainingPagesPct,
    doneLettersCount,
    remainingLettersCount,
    doneLettersPct,
    remainingLettersPct,
    remainingJuzCount,
    loggedPagesCount,
    avgLettersPerLoggedPage,
    rawAvgSecPerPage,
    weightedAvgSecPerStdPage,
    lettersPerMinute,
    pagesPerHourStd,
    estimatedRemainingHours,
    samePosLabel,
    samePosLettersPerMin,
    samePosSecPerStdPage,
    samePosPagesCount: samePosEntries.length,
    samePosVsOverallPct,
    samePosPageDensityLetters,
    accelerationPct,
    accelerationState,
    growthPct,
    dailyVolumeSeries,
    bottleneckSurahs: bottleneckSurahs.slice(0, 5),
    bottleneckPages,
    todayStr,
    todayPages,
    todayLetters,
    todayMinutes,
    rolling7AvgPages,
    rolling7AvgLetters,
    todayForecast: {
      hasTodayActivity: todayLetters > 0,
      daysRemaining: todayDaysRemaining,
      projectedDate: todayProjectedDate,
    },
    rollingForecast: {
      daysRemaining: rollingDaysRemaining,
      projectedDate: rollingProjectedDate,
    },
  };
}

export interface DailyRoutineDayStatus {
  dateStr: string;
  dayNum: number;
  dayName: string;
  shortDate: string;
  isToday: boolean;
  // Fortification (Silver Shield + Silver Frame)
  hasMorningAdhkar: boolean; // أذكار الصباح خلال فترة الصباح -> "محصّن"
  hasEveningAdhkar: boolean; // أذكار المساء خلال فترة المساء -> "يوم محصّن"
  hasSilverShield: boolean; // الصباح أو المساء أو كليهما -> إطار فضي + درع فضية
  shieldTitle: string; // e.g., "محصّن بالكامل" | "محصّن" | "يوم محصّن" | "غير محصّن"
  morningTimeStr?: string;
  eveningTimeStr?: string;
  // Tranquil Gold Frame ("مطمئن")
  quranPages: number;
  quranLetters: number;
  istighfarCount: number;
  istighfarLetters: number;
  otherDhikrLetters: number;
  totalEquivLetters: number;
  isGoldenMutmain: boolean;
  mutmainReason: string;
  progressToMutmainPct: number;
}

export interface DailyRoutineBoardSummary {
  days: DailyRoutineDayStatus[];
  today: DailyRoutineDayStatus;
  silverDaysCount: number;
  goldDaysCount: number;
  bothDaysCount: number;
  morningStreakDays: number;
}

function estimateSessionDhikrLetters(session: SessionRecord): {
  istighfarCount: number;
  istighfarLetters: number;
  otherLetters: number;
} {
  const count = Math.max(0, session.count || 0);
  if (count === 0) return { istighfarCount: 0, istighfarLetters: 0, otherLetters: 0 };

  const combined = `${session.title || ''} ${session.details || ''}`;
  if (combined.includes('استغفر') || combined.includes('الاستغفار')) {
    const lettersPerItem = KNOWN_DHIKR_BASE_LETTERS['الاستغفار']?.letters || 10; // 10 Arabic letters -> 1000 * 10 = 10,000
    return {
      istighfarCount: count,
      istighfarLetters: count * lettersPerItem,
      otherLetters: 0,
    };
  }

  // Match known dhikr lengths or count Arabic letters inside title
  for (const [key, info] of Object.entries(KNOWN_DHIKR_BASE_LETTERS)) {
    if (combined.includes(key)) {
      return {
        istighfarCount: 0,
        istighfarLetters: 0,
        otherLetters: count * info.letters,
      };
    }
  }

  const baseLetters = Math.max(8, Math.min(40, countArabicLetters(session.title || '') || 12));
  return {
    istighfarCount: 0,
    istighfarLetters: 0,
    otherLetters: count * baseLetters,
  };
}

export function computeDailyRoutineBoard(
  state: AppState,
  daysCount: number = 21,
  nowDate: Date = new Date()
): DailyRoutineBoardSummary {
  const todayStr = nowDate.toISOString().split('T')[0];
  const sessions = state.sessions || [];
  const logs = state.logs || {};
  const days: DailyRoutineDayStatus[] = [];

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(nowDate);
    d.setDate(nowDate.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const isToday = dateStr === todayStr;

    const daySessions = sessions.filter((s) => s.date === dateStr);

    let hasMorningAdhkar = false;
    let hasEveningAdhkar = false;
    let morningTimeStr: string | undefined;
    let eveningTimeStr: string | undefined;

    const quranPageSet = new Set<number>();
    let istighfarCount = 0;
    let istighfarLetters = 0;
    let otherDhikrLetters = 0;

    daySessions.forEach((s) => {
      const text = `${s.title || ''} ${s.details || ''}`;
      const startDt = new Date(s.startTime);
      const hour = isNaN(startDt.getTime()) ? 12 : startDt.getHours();

      // Morning Adhkar during morning period (03:00 - 11:59)
      if (text.includes('أذكار الصباح') || (text.includes('الصباح') && s.type === 'wird')) {
        if (hour >= 3 && hour < 12) {
          hasMorningAdhkar = true;
          morningTimeStr = startDt.toLocaleTimeString('ar-SA', {
            hour: '2-digit',
            minute: '2-digit',
          });
        }
      }

      // Evening Adhkar during evening/afternoon period (12:00 - 23:59)
      if (text.includes('أذكار المساء') || (text.includes('المساء') && s.type === 'wird')) {
        if (hour >= 12 && hour <= 23) {
          hasEveningAdhkar = true;
          eveningTimeStr = startDt.toLocaleTimeString('ar-SA', {
            hour: '2-digit',
            minute: '2-digit',
          });
        }
      }

      if (s.type === 'quran') {
        getPagesReadInSession(s).forEach((p) => quranPageSet.add(p));
      } else {
        const dl = estimateSessionDhikrLetters(s);
        istighfarCount += dl.istighfarCount;
        istighfarLetters += dl.istighfarLetters;
        otherDhikrLetters += dl.otherLetters;
      }
    });

    // Also inspect logs recorded on dateStr
    Object.entries(logs).forEach(([pStr, entry]) => {
      const pNum = Number(pStr);
      const entryIso =
        entry?.timestamp && !isNaN(entry.timestamp)
          ? new Date(entry.timestamp).toISOString().split('T')[0]
          : entry?.date;
      if (entryIso === dateStr) {
        quranPageSet.add(pNum);
      }
    });

    // Also include independent task check for Today if manually completed in goals
    if (isToday && state.independentTasks) {
      const morningTask = state.independentTasks.find((t) => t.id === 'ind_morning_adhkar');
      const eveningTask = state.independentTasks.find((t) => t.id === 'ind_evening_adhkar');
      if (morningTask && morningTask.completedToday >= morningTask.dailyTarget && !hasMorningAdhkar) {
        hasMorningAdhkar = true;
        morningTimeStr = morningTimeStr || 'الفترة الصباحية';
      }
      if (eveningTask && eveningTask.completedToday >= eveningTask.dailyTarget && !hasEveningAdhkar) {
        hasEveningAdhkar = true;
        eveningTimeStr = eveningTimeStr || 'الفترة المسائية';
      }
    }

    let quranLetters = 0;
    quranPageSet.forEach((p) => {
      quranLetters += getPageLetterCount(p);
    });
    const quranPages = quranPageSet.size;
    const totalEquivLetters = quranLetters + istighfarLetters + otherDhikrLetters;

    const hasSilverShield = hasMorningAdhkar || hasEveningAdhkar;
    let shieldTitle = 'بانتظار التحصين';
    if (hasMorningAdhkar && hasEveningAdhkar) {
      shieldTitle = 'محصّن · يوم محصّن';
    } else if (hasMorningAdhkar) {
      shieldTitle = 'محصّن (الصباح)';
    } else if (hasEveningAdhkar) {
      shieldTitle = 'يوم محصّن (المساء)';
    }

    const isGoldenMutmain =
      quranPages >= MUTMAIN_PAGES_THRESHOLD ||
      quranLetters >= MUTMAIN_LETTER_THRESHOLD ||
      istighfarCount >= MUTMAIN_ISTIGHFAR_THRESHOLD ||
      totalEquivLetters >= MUTMAIN_LETTER_THRESHOLD;

    let mutmainReason = `المتبقي ${Math.max(0, MUTMAIN_LETTER_THRESHOLD - totalEquivLetters).toLocaleString('ar-SA')} حرف لوسام مطمئن`;
    if (isGoldenMutmain) {
      if (quranPages >= MUTMAIN_PAGES_THRESHOLD || quranLetters >= MUTMAIN_LETTER_THRESHOLD) {
        mutmainReason = `تلاوة ${quranPages} صفحة (${quranLetters.toLocaleString('ar-SA')} حرف) — معادل جزء كامل`;
      } else if (istighfarCount >= MUTMAIN_ISTIGHFAR_THRESHOLD) {
        mutmainReason = `استغفار ${istighfarCount.toLocaleString('ar-SA')} مرة (${istighfarLetters.toLocaleString('ar-SA')} حرف)`;
      } else {
        mutmainReason = `مجموع ${totalEquivLetters.toLocaleString('ar-SA')} حرفاً (قرآن + ذكر)`;
      }
    }

    const progressToMutmainPct = Math.min(
      100,
      Math.round((totalEquivLetters / MUTMAIN_LETTER_THRESHOLD) * 100)
    );

    days.push({
      dateStr,
      dayNum: d.getDate(),
      dayName: d.toLocaleDateString('ar-SA', { weekday: 'short' }),
      shortDate: `${d.getDate()}/${d.getMonth() + 1}`,
      isToday,
      hasMorningAdhkar,
      hasEveningAdhkar,
      hasSilverShield,
      shieldTitle,
      morningTimeStr,
      eveningTimeStr,
      quranPages,
      quranLetters,
      istighfarCount,
      istighfarLetters,
      otherDhikrLetters,
      totalEquivLetters,
      isGoldenMutmain,
      mutmainReason,
      progressToMutmainPct,
    });
  }

  const today = days[days.length - 1];
  const silverDaysCount = days.filter((d) => d.hasSilverShield).length;
  const goldDaysCount = days.filter((d) => d.isGoldenMutmain).length;
  const bothDaysCount = days.filter((d) => d.hasSilverShield && d.isGoldenMutmain).length;

  let morningStreakDays = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].hasSilverShield) morningStreakDays += 1;
    else break;
  }

  return {
    days,
    today,
    silverDaysCount,
    goldDaysCount,
    bothDaysCount,
    morningStreakDays,
  };
}
