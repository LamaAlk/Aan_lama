// Quran & Wird Bead Calculation Engine based on total character count with repetition

export interface BeadCalculationResult {
  id: string;
  name: string;
  text: string;
  repeatCount: number;
  baseCharacters: number;
  totalCharacters: number;
  beadCount: 1 | 2 | 3;
  tierName: 'كبير' | 'وسط' | 'صغير';
  tierDescription: string;
  formulaText: string;
  isBaqarahEquivalent: boolean;
}

// Clean Arabic text by removing tashkeel, spaces, digits, and punctuation to count pure Arabic letters
export function countArabicLetters(text: string): number {
  if (!text) return 0;
  // Arabic tashkeel unicode range: \u064B to \u065F and \u0670 (dagger alif)
  const cleaned = text
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove harakat/tashkeel
    .replace(/[^\u0621-\u064A\u0671-\u06D3]/g, ''); // keep only Arabic letters
  return cleaned.length;
}

// Known exact character counts for prominent Quran Surahs
export const KNOWN_SURAHS_CHAR_COUNTS: Record<number, number> = {
  1: 139,    // الفاتحة
  2: 25613,  // البقرة
  3: 14605,  // آل عمران
  4: 16030,  // النساء
  5: 11892,  // المائدة
  6: 12415,  // الأنعام
  7: 14144,  // الأعراف
  8: 5299,   // الأنفال
  9: 10873,  // التوبة
  10: 7425,  // يونس
  12: 7176,  // يوسف
  18: 6428,  // الكهف
  36: 2988,  // يس
  55: 1636,  // الرحمن
  56: 1708,  // الواقعة
  67: 1316,  // الملك
  112: 47,   // الإخلاص
  113: 71,   // الفلق
  114: 80,   // الناس
};

// Known baseline letter counts for standard Adhkar
export const KNOWN_DHIKR_BASE_LETTERS: Record<string, { text: string; letters: number }> = {
  'الاستغفار': { text: 'أستغفر الله', letters: 10 },
  'الإخلاص': { text: 'قل هو الله أحد الله الصمد لم يلد ولم يولد ولم يكن له كفوا أحد', letters: 47 },
  'الفاتحة': { text: 'الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين إياك نعبد وإياك نستعين اهدنا الصراط المستقيم صراط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين', letters: 124 },
  'البقرة': { text: 'سورة البقرة كاملة', letters: 25613 },
  'التسبيح': { text: 'سبحان الله وبحمده سبحان الله العظيم', letters: 30 },
  'الحوقلة': { text: 'لا حول ولا قوة إلا بالله العلي العظيم', letters: 30 },
  'الصلاة على النبي': { text: 'اللهم صل وسلم على نبينا محمد', letters: 26 },
  'التهليل': { text: 'لا إله إلا الله وحده لا شريك له له الملك وله الحمد وهو على كل شيء قدير', letters: 55 },
  'سبحان الله': { text: 'سبحان الله', letters: 8 },
  'الحمد لله': { text: 'الحمد لله', letters: 8 },
  'الله أكبر': { text: 'الله أكبر', letters: 7 },
};

/**
 * Calculate bead tier (1, 2, or 3 beads) according to user rule:
 * - 3 beads (كبير): >= 5000 characters (سورة البقرة وما يعادلها أو 5000 فأكثر)
 * - 2 beads (وسط): 1000 <= characters < 5000
 * - 1 bead (صغير): < 1000 characters
 * Character count includes repetition (الأحرف بعد التكرار).
 */
export function calculateBeads(params: {
  id?: string;
  name: string;
  text?: string;
  repeatCount?: number;
  surahNumber?: number;
}): BeadCalculationResult {
  const repeatCount = Math.max(1, params.repeatCount || 1);
  let baseCharacters = 0;
  const name = params.name.trim();

  // 1. Check if Surah number provided
  if (params.surahNumber && KNOWN_SURAHS_CHAR_COUNTS[params.surahNumber]) {
    baseCharacters = KNOWN_SURAHS_CHAR_COUNTS[params.surahNumber];
  } else if (KNOWN_DHIKR_BASE_LETTERS[name]) {
    baseCharacters = KNOWN_DHIKR_BASE_LETTERS[name].letters;
  } else if (params.text && params.text.trim()) {
    baseCharacters = countArabicLetters(params.text);
    if (baseCharacters === 0) {
      baseCharacters = params.text.replace(/\s+/g, '').length;
    }
  } else {
    // Fallback: estimate from name length
    baseCharacters = countArabicLetters(name) || Math.max(8, name.length);
  }

  const totalCharacters = baseCharacters * repeatCount;
  let beadCount: 1 | 2 | 3 = 1;
  let tierName: 'كبير' | 'وسط' | 'صغير' = 'صغير';
  let tierDescription = 'أقل من 1000 حرف (ذكر أو ورد صغير)';

  if (totalCharacters >= 5000) {
    beadCount = 3;
    tierName = 'كبير';
    tierDescription = '5000 حرف فأكثر (بمثابة سورة البقرة أو أوراد مكررة كبرى)';
  } else if (totalCharacters >= 1000) {
    beadCount = 2;
    tierName = 'وسط';
    tierDescription = 'من 1000 إلى 4999 حرفاً (ورد أو ذكر متوسط)';
  }

  const isBaqarahEquivalent = totalCharacters >= 25613 || (totalCharacters >= 5000 && name.includes('استغفار'));

  const formulaText = `${baseCharacters.toLocaleString('ar-SA')} حرف × ${repeatCount.toLocaleString('ar-SA')} تكرار = ${totalCharacters.toLocaleString('ar-SA')} حرف`;

  return {
    id: params.id || `calc_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    name,
    text: params.text || KNOWN_DHIKR_BASE_LETTERS[name]?.text || name,
    repeatCount,
    baseCharacters,
    totalCharacters,
    beadCount,
    tierName,
    tierDescription,
    formulaText,
    isBaqarahEquivalent,
  };
}

// 7 Days of the week in Arabic with RTL order as shown in image.png:
// Right to Left: الأحد, الإثنين, الثلاثاء, الأربعاء, الخميس, الجمعة, السبت
export const WEEK_DAYS_RTL = [
  { id: 'sun', label: 'الأحد', shortLabel: 'أحد', index: 0 },
  { id: 'mon', label: 'الإثنين', shortLabel: 'إثنين', index: 1 },
  { id: 'tue', label: 'الثلاثاء', shortLabel: 'ثلاثاء', index: 2 },
  { id: 'wed', label: 'الأربعاء', shortLabel: 'أربعاء', index: 3 },
  { id: 'thu', label: 'الخميس', shortLabel: 'خميس', index: 4 },
  { id: 'fri', label: 'الجمعة', shortLabel: 'جمعة', index: 5 },
  { id: 'sat', label: 'السبت', shortLabel: 'سبت', index: 6, hasTassel: true },
];

// The standard rows matching the mockup with uniform row height and proportional row spans:
// - Hawqala (2 beads -> 2 rows)
// - Tasbih (2 beads -> 2 rows)
// - Baqarah (3 beads -> 3 rows)
// - Fatiha (1 bead -> 1 row)
// - Ikhlas (1 bead -> 1 row)
// - Istighfar (3 beads -> 3 rows)
// Total rows: 12 rows! Every single bead has height = 1 row height!
import { WirdItem } from '../types';

export const DEFAULT_AWRAD_ITEMS: WirdItem[] = [];

export interface WirdRowConfig {
  id: string;
  name: string;
  text?: string;
  group?: string;
  defaultRepeat: number;
  defaultBeads: 1 | 2 | 3;
  rowSpan: number;
  surahNumber?: number;
  description: string;
  baseCharacters?: number;
  totalCharacters?: number;
  inRosary?: boolean;
}

export const MOCKUP_WIRDS_ROWS: WirdRowConfig[] = [
  {
    id: 'wird_hawqala',
    name: 'الحوقلة',
    defaultRepeat: 100,
    defaultBeads: 2,
    rowSpan: 2,
    description: '١٠٠ مرة • خرزتان (صفان)',
  },
  {
    id: 'wird_tasbih',
    name: 'التسبيح',
    defaultRepeat: 100,
    defaultBeads: 2,
    rowSpan: 2,
    description: '١٠٠ مرة • خرزتان (صفان)',
  },
  {
    id: 'wird_baqarah',
    name: 'سورة البقرة',
    defaultRepeat: 1,
    defaultBeads: 3,
    rowSpan: 3,
    surahNumber: 2,
    description: 'كاملة • ٣ خرزات (٣ صفوف)',
  },
  {
    id: 'wird_fatiha',
    name: 'سورة الفاتحة',
    defaultRepeat: 1,
    defaultBeads: 1,
    rowSpan: 1,
    surahNumber: 1,
    description: 'مرة واحدة • خرزة (صف واحد)',
  },
  {
    id: 'wird_ikhlas',
    name: 'سورة الإخلاص',
    defaultRepeat: 10,
    defaultBeads: 1,
    rowSpan: 1,
    surahNumber: 112,
    description: '١٠ مرات • خرزة (صف واحد)',
  },
  {
    id: 'wird_istighfar',
    name: 'الاستغفار',
    defaultRepeat: 1000,
    defaultBeads: 3,
    rowSpan: 3,
    description: '١٠٠٠ مرة • ٣ خرزات (٣ صفوف)',
  },
];

/**
 * Generate dynamic Y-Axis rows from the user's Awrad list in state.ribbon.
 * Filters for items where inRosary === true (or falls back to DEFAULT_AWRAD_ITEMS).
 * Follows the user rule:
 * - >= 5000 total characters -> 3 beads / 3 rows
 * - 1000 - 4999 total characters -> 2 beads / 2 rows
 * - < 1000 total characters -> 1 bead / 1 row
 */
export function getWirdRowConfigsFromRibbon(ribbon: WirdItem[] | undefined): WirdRowConfig[] {
  const source = ribbon && ribbon.length > 0 ? ribbon : DEFAULT_AWRAD_ITEMS;
  
  // Filter for items chosen to be in the rosary (inRosary === true, or all if none specifically chosen)
  let rosaryItems = source.filter((item) => item.inRosary === true);
  if (rosaryItems.length === 0) {
    // If user hasn't explicitly toggled any, show all or default
    rosaryItems = source.slice(0, 8);
  }

  return rosaryItems.map((item) => {
    const name = item.title?.trim() || item.text.trim();
    const repeatCount = Math.max(1, item.target || item.repeatCount || 1);
    const calc = calculateBeads({
      id: item.id,
      name,
      text: item.text,
      repeatCount,
      surahNumber: name.includes('البقرة') ? 2 : undefined,
    });

    const beadLabel =
      calc.beadCount === 3
        ? '٣ خرزات (٣ صفوف)'
        : calc.beadCount === 2
        ? 'خرزتان (صفان)'
        : 'خرزة (صف واحد)';

    return {
      id: item.id,
      name,
      text: item.text,
      group: item.group,
      defaultRepeat: repeatCount,
      defaultBeads: calc.beadCount,
      rowSpan: calc.beadCount, // Exactly equal to beadCount so each bead = 1 row height!
      description: `${repeatCount > 1 ? `${repeatCount.toLocaleString('ar-SA')} مرة • ` : ''}${beadLabel}`,
      baseCharacters: calc.baseCharacters,
      totalCharacters: calc.totalCharacters,
      inRosary: item.inRosary !== false,
    };
  });
}

export type XAxisViewMode = 'weekly' | 'monthly' | 'custom';

export interface RosaryDayColumn {
  id: string; // date string or unique day id
  label: string; // e.g. "الأحد" or "١٥ ربيع" or "أسبوع ١"
  subLabel?: string; // e.g. "25/9" or "١ - ٧"
  index: number;
  hasTassel?: boolean;
}

export const ARABIC_DAY_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// Generate X-axis columns based on mode
export function generateXAxisColumns(
  mode: XAxisViewMode,
  customFromDate?: string,
  customToDate?: string,
  monthOffset: number = 0
): RosaryDayColumn[] {
  if (mode === 'weekly') {
    // 7 Days RTL: Sunday to Saturday
    return WEEK_DAYS_RTL.map((d, idx) => ({
      ...d,
      hasTassel: idx === 6,
    }));
  }

  if (mode === 'monthly') {
    // Month breakdown into 4 weeks or 7 weekly segments
    // RTL display: Week 1 to Week 4
    return [
      { id: 'w1', label: 'الأسبوع الأول', subLabel: 'أيام ١ - ٧', index: 0 },
      { id: 'w2', label: 'الأسبوع الثاني', subLabel: 'أيام ٨ - ١٤', index: 1 },
      { id: 'w3', label: 'الأسبوع الثالث', subLabel: 'أيام ١٥ - ٢١', index: 2 },
      { id: 'w4', label: 'الأسبوع الرابع', subLabel: 'أيام ٢٢ - ٢٨', index: 3 },
      { id: 'w5', label: 'بقية الشهر', subLabel: 'أيام ٢٩ - ٣٠', index: 4, hasTassel: true },
    ];
  }

  // mode === 'custom' (من - إلى)
  const from = customFromDate ? new Date(customFromDate) : new Date(Date.now() - 6 * 86400000);
  const to = customToDate ? new Date(customToDate) : new Date();

  // Ensure valid order
  const start = from <= to ? from : to;
  const end = from <= to ? to : from;

  const columns: RosaryDayColumn[] = [];
  const curr = new Date(start);
  let idx = 0;
  // Limit to max 14 days to keep beads clean and readable
  while (curr <= end && columns.length < 14) {
    const dayIndex = curr.getDay(); // 0 is Sunday
    const dayName = ARABIC_DAY_NAMES[dayIndex];
    const dateStr = curr.toISOString().split('T')[0];
    const monthDay = `${curr.getDate()}/${curr.getMonth() + 1}`;

    columns.push({
      id: dateStr,
      label: dayName,
      subLabel: monthDay,
      index: idx,
    });

    curr.setDate(curr.getDate() + 1);
    idx++;
  }

  if (columns.length > 0) {
    columns[columns.length - 1].hasTassel = true;
  } else {
    // Fallback to weekly if range is empty
    return WEEK_DAYS_RTL.map((d, i) => ({ ...d, hasTassel: i === 6 }));
  }

  return columns;
}

