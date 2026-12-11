import { FortificationExcerpt, ProjectPlan, ProjectTask } from '../types';
import { SURAHS_META, SurahMeta } from './quranData';

export const TAHSIN_1_EXCERPTS: FortificationExcerpt[] = [];

export const TAHSIN_1_PROJECT: ProjectPlan = {
  id: 'proj_tahsin_1',
  name: 'التحصين',
  description: '',
  projectCategory: 'fortification',
  recurrence: 'daily',
  durationDays: 30,
  isComplete: false,
  isActivated: false,
  colorTheme: 'lavender',
  tasks: [],
  quranExcerpts: [],
};

// ── Arabic Normalization & Surah Matcher ──
export function normalizeArabicName(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip tashkeel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toLatinDigits(str: string): string {
  const arNums = '٠١٢٣٤٥٦٧٨٩';
  return str.replace(/[٠-٩]/g, (d) => String(arNums.indexOf(d)));
}

const SURAH_INDEX: Array<{ meta: SurahMeta; normalized: string }> = SURAHS_META.map((meta) => ({
  meta,
  normalized: normalizeArabicName(meta.name),
})).sort((a, b) => b.normalized.length - a.normalized.length);

export function findSurahByArabicText(raw: string): SurahMeta | null {
  const norm = normalizeArabicName(raw);
  if (!norm) return null;

  // Try exact match without "سوره"
  const stripped = norm.replace(/^(سوره|سورة)\s+/, '').trim();
  for (const item of SURAH_INDEX) {
    if (stripped === item.normalized || norm === item.normalized) {
      return item.meta;
    }
  }
  // Try stripping "ال" prefix if user wrote e.g. "بقرة" instead of "البقرة"
  const withoutAl = stripped.replace(/^ال/, '');
  for (const item of SURAH_INDEX) {
    if (item.normalized.replace(/^ال/, '') === withoutAl && withoutAl.length >= 2) {
      return item.meta;
    }
  }
  // Substring search (longest surah names sorted first)
  for (const item of SURAH_INDEX) {
    if (norm.includes(item.normalized)) {
      return item.meta;
    }
    const base = item.normalized.replace(/^ال/, '');
    if (base.length >= 3 && new RegExp(`(^|\\s)(ال)?${base}(\\s|$)`).test(norm)) {
      return item.meta;
    }
  }
  return null;
}

export interface ParsedFortificationItem {
  id: string;
  title: string;
  surahNumber: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  ayahRange: string;
  repeatCount: number;
  isExcerptPreferred: boolean; // True when specific ayah range is given (e.g. [البقرة: 102])
  ayahText?: string;
}

function extractRepeatCount(text: string): number {
  const latin = toLatinDigits(text);
  const norm = normalizeArabicName(latin);

  if (norm.includes('مره واحده') || norm.includes('مرة واحدة')) return 1;
  if (norm.includes('مرتين') || norm.includes('مرتان')) return 2;
  if (norm.includes('ثلاث مرات')) return 3;
  if (norm.includes('اربع مرات')) return 4;
  if (norm.includes('خمس مرات')) return 5;
  if (norm.includes('سبع مرات')) return 7;
  if (norm.includes('عشر مرات')) return 10;

  const multMatch = latin.match(/(?:×|x|\*)\s*(\d+)/i) || latin.match(/(\d+)\s*(?:مرة|مرات)/);
  if (multMatch) {
    return Math.max(1, Math.min(1000, parseInt(multMatch[1], 10) || 1));
  }
  const parenSingle = latin.match(/\(\s*(\d+)\s*\)/);
  if (parenSingle) {
    return Math.max(1, Math.min(1000, parseInt(parenSingle[1], 10) || 1));
  }
  return 1;
}

/**
 * Parses pasted Arabic lines or Surah/Ayah references like:
 * - "سورة الفاتحة (مرة واحدة)"
 * - "آية الكرسي 3 مرات"
 * - "[البقرة: 102]"
 * - "[الأعراف: 117-122]"
 * - "الكافرون - الإخلاص - الفلق - الناس (مرة واحدة)"
 */
export function parseFortificationInput(rawText: string): ParsedFortificationItem[] {
  const latinText = toLatinDigits(rawText || '').trim();
  if (!latinText) return [];

  const results: ParsedFortificationItem[] = [];
  const rawLines = latinText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const rawLine of rawLines) {
    const lineRepeat = extractRepeatCount(rawLine);

    // Check if line contains multiple Surahs separated by '-' or '،' (e.g. الكافرون - الإخلاص - الفلق - الناس)
    // Only split when the segment doesn't look like a numeric range like 117-122
    const segments = rawLine.split(/[،,؛]|(?<=[\u0621-\u064A\s])\s*[-–]\s*(?=[\u0621-\u064A])/);

    for (const segRaw of segments) {
      const seg = segRaw.trim();
      if (!seg) continue;

      const segNorm = normalizeArabicName(seg);
      const segRepeat = extractRepeatCount(seg) || lineRepeat;

      // Special case: آية الكرسي
      if (segNorm.includes('ايه الكرسي') || segNorm.includes('الكرسي')) {
        results.push({
          id: `parsed_${Date.now()}_${results.length}`,
          title: 'آية الكرسي',
          surahNumber: 2,
          surahName: 'البقرة',
          fromAyah: 255,
          toAyah: 255,
          ayahRange: 'آية 255',
          repeatCount: segRepeat || lineRepeat,
          isExcerptPreferred: true,
        });
        continue;
      }

      // Special case: أوائل وأواخر البقرة
      if (segNorm.includes('البقره') && (segNorm.includes('اواخر') || segNorm.includes('اوئل') || segNorm.includes('اوائل'))) {
        results.push({
          id: `parsed_${Date.now()}_${results.length}`,
          title: 'سورة البقرة (أوائل وأواخر)',
          surahNumber: 2,
          surahName: 'البقرة',
          fromAyah: 284,
          toAyah: 286,
          ayahRange: '1–5 و 284–286',
          repeatCount: segRepeat || lineRepeat,
          isExcerptPreferred: false,
        });
        continue;
      }

      // Special case: المعوذات
      if (segNorm.includes('المعوذات')) {
        [112, 113, 114].forEach((sNum) => {
          const m = SURAHS_META.find((s) => s.number === sNum)!;
          results.push({
            id: `parsed_${Date.now()}_${results.length}`,
            title: `سورة ${m.name}`,
            surahNumber: m.number,
            surahName: m.name,
            fromAyah: 1,
            toAyah: m.versesCount,
            ayahRange: `كاملة (1–${m.versesCount})`,
            repeatCount: segRepeat || lineRepeat,
            isExcerptPreferred: false,
          });
        });
        continue;
      }

      const surah = findSurahByArabicText(seg);
      if (!surah) continue;

      // Look for ayah range like "117-122", "117–122", ": 102", "آية 255", "من 1 الى 5"
      const rangeMatch =
        seg.match(/(?::|آية|ايه|آيات|ايات|من)?\s*(\d{1,3})\s*[-–—إلىالى]+\s*(\d{1,3})/) ||
        seg.match(/\[\s*[^\]]+?:\s*(\d{1,3})\s*(?:[-–—]\s*(\d{1,3}))?\s*\]/) ||
        seg.match(/(?::|آية|ايه)\s*(\d{1,3})\b/);

      if (rangeMatch) {
        const a1 = Math.max(1, Math.min(surah.versesCount, parseInt(rangeMatch[1], 10) || 1));
        const a2 = rangeMatch[2]
          ? Math.max(a1, Math.min(surah.versesCount, parseInt(rangeMatch[2], 10) || a1))
          : a1;
        const rangeLabel = a1 === a2 ? `${a1}` : `${a1}–${a2}`;
        results.push({
          id: `parsed_${Date.now()}_${results.length}`,
          title: `سورة ${surah.name} (${rangeLabel})`,
          surahNumber: surah.number,
          surahName: surah.name,
          fromAyah: a1,
          toAyah: a2,
          ayahRange: rangeLabel,
          repeatCount: segRepeat || lineRepeat,
          isExcerptPreferred: true,
        });
      } else {
        results.push({
          id: `parsed_${Date.now()}_${results.length}`,
          title: `سورة ${surah.name}`,
          surahNumber: surah.number,
          surahName: surah.name,
          fromAyah: 1,
          toAyah: surah.versesCount,
          ayahRange: `كاملة (1–${surah.versesCount})`,
          repeatCount: segRepeat || lineRepeat,
          isExcerptPreferred: false,
        });
      }
    }
  }

  return results;
}

// ── Live Quran Verse Text Fetcher with Fallback ──
const surahVersesCache = new Map<number, Array<{ verse_number: number; text_uthmani: string }>>();

const LOCAL_FALLBACK_VERSES: Record<string, string> = {};

export async function fetchSurahAyahRangeText(
  surahNumber: number,
  fromAyah: number,
  toAyah: number
): Promise<string> {
  const key = fromAyah === toAyah ? `${surahNumber}:${fromAyah}` : `${surahNumber}:${fromAyah}-${toAyah}`;
  if (LOCAL_FALLBACK_VERSES[key]) {
    return LOCAL_FALLBACK_VERSES[key];
  }

  try {
    let verses = surahVersesCache.get(surahNumber);
    if (!verses) {
      const res = await fetch(
        `https://api.quran.com/api/v4/verses/by_chapter/${surahNumber}?language=ar&fields=text_uthmani&per_page=300`
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.verses)) {
          verses = data.verses.map((v: any) => ({
            verse_number: Number(v.verse_number),
            text_uthmani: String(v.text_uthmani || ''),
          }));
          surahVersesCache.set(surahNumber, verses!);
        }
      }
    }

    if (verses && verses.length > 0) {
      const selected = verses.filter(
        (v) => v.verse_number >= fromAyah && v.verse_number <= toAyah
      );
      if (selected.length > 0) {
        return `﴿${selected.map((v) => v.text_uthmani.trim()).join(' * ')}﴾`;
      }
    }
  } catch (err) {
    console.warn('Could not fetch Quran excerpt live:', err);
  }

  const surah = SURAHS_META.find((s) => s.number === surahNumber);
  return `﴿سورة ${surah?.name || surahNumber} — الآيات ${fromAyah === toAyah ? fromAyah : `${fromAyah} إلى ${toAyah}`}﴾`;
}

// ── Khatma Remaining & Daily Pace Estimator ──
export interface KhatmaEstimation {
  totalPages: number;
  startPage: number;
  currentPage: number;
  completedPages: number;
  remainingPages: number;
  completionPct: number;
  dailyPagesSuggested: number;
  estimatedDaysRemaining: number;
  estimatedMinutesPerDay: number;
  projectedEndDateIso: string;
}

export function estimateKhatmaProject(params: {
  startPage?: number;
  currentPage?: number;
  targetPages?: number;
  durationDays?: number;
  completedPagesOverride?: number;
  avgPagesPerDayPace?: number;
  avgMinutesPerPage?: number;
}): KhatmaEstimation {
  const totalPages = Math.max(1, params.targetPages || 604);
  const startPage = Math.max(1, Math.min(totalPages, params.startPage || 1));
  const pagesScope = totalPages - startPage + 1;

  const currentPage = Math.max(
    startPage - 1,
    Math.min(totalPages, params.currentPage ?? startPage - 1)
  );
  const completedFromPage = Math.max(0, currentPage - startPage + 1);
  const completedPages = Math.min(
    pagesScope,
    Math.max(completedFromPage, params.completedPagesOverride || 0)
  );
  const remainingPages = Math.max(0, pagesScope - completedPages);
  const completionPct = Math.min(100, Math.round((completedPages / Math.max(1, pagesScope)) * 100));

  const duration = params.durationDays && params.durationDays > 0 ? params.durationDays : undefined;
  const pace = params.avgPagesPerDayPace && params.avgPagesPerDayPace > 0 ? params.avgPagesPerDayPace : 20;

  let dailyPagesSuggested: number;
  let estimatedDaysRemaining: number;

  if (duration) {
    dailyPagesSuggested = remainingPages === 0 ? 0 : Math.max(1, Math.ceil(remainingPages / duration));
    estimatedDaysRemaining = remainingPages === 0 ? 0 : Math.ceil(remainingPages / Math.max(1, dailyPagesSuggested));
  } else {
    dailyPagesSuggested = Math.max(1, Math.round(pace));
    estimatedDaysRemaining = remainingPages === 0 ? 0 : Math.ceil(remainingPages / dailyPagesSuggested);
  }

  const minsPerPage = params.avgMinutesPerPage && params.avgMinutesPerPage > 0 ? params.avgMinutesPerPage : 1.85;
  const estimatedMinutesPerDay = Math.round(dailyPagesSuggested * minsPerPage);

  const projDate = new Date();
  projDate.setDate(projDate.getDate() + Math.max(0, estimatedDaysRemaining - (estimatedDaysRemaining > 0 ? 1 : 0)));
  const projectedEndDateIso = projDate.toISOString().split('T')[0];

  return {
    totalPages,
    startPage,
    currentPage: Math.max(startPage, currentPage),
    completedPages,
    remainingPages,
    completionPct,
    dailyPagesSuggested,
    estimatedDaysRemaining,
    estimatedMinutesPerDay,
    projectedEndDateIso,
  };
}

export function createTaskFromParsed(
  projectId: string,
  item: ParsedFortificationItem,
  durationDays: number
): ProjectTask {
  return {
    id: `${projectId}_t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    projectId,
    title: item.title,
    taskType: 'surah_ayah',
    surahNumber: item.surahNumber,
    surahName: item.surahName,
    ayahRange: item.ayahRange,
    dailyTarget: Math.max(1, item.repeatCount),
    totalProjectTarget: Math.max(1, item.repeatCount) * Math.max(1, durationDays),
    completedCount: 0,
    isDone: false,
  };
}
