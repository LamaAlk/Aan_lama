import { AyahItem, MushafPageData } from '../types/quran';
import { getSurahByNumber } from '../data/surahs';
import { joinYeh } from '../../utils/joinYeh';

/** حروف الكلمة بلا حركات: ترتيب الحركات يختلف بين المصادر فلا تصلح المقارنة الحرفية */
const bare = (w: string) => w.replace(/[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\uFEFF]/g, '').replace(/ٱ/g, 'ا').replace(/ی/g, 'ي');

export function cleanAyahText(text: string, surahNumber: number, numberInSurah: number): string {
  const cleaned = joinYeh(text.trim());
  // Al-Fatihah ayah 1 IS Bismillah, At-Tawbah has no Bismillah;
  // for other surahs, API prepends Bismillah to ayah 1—strip it since we render the Surah header + Bismillah ornament.
  if (surahNumber === 1 || surahNumber === 9 || numberInSurah !== 1) return cleaned;
  const words = cleaned.split(/\s+/);
  return words.length > 4 && words.slice(0, 4).map(bare).join(' ') === 'بسم الله الرحمن الرحيم' ? words.slice(4).join(' ') : cleaned;
}

/**
 * Bundled instant-load Uthmani Mushaf pages (Pages 1, 2, 3, and 562)
 * so the reader renders immediately with zero latency and works offline too.
 */
const BUNDLED_PAGES: Record<number, MushafPageData> = {
  1: {
    pageNumber: 1,
    juz: 1,
    hizb: 1,
    ayahs: [
      { number: 1, numberInSurah: 1, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
      { number: 2, numberInSurah: 2, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ' },
      { number: 3, numberInSurah: 3, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
      { number: 4, numberInSurah: 4, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'مَٰلِكِ يَوْمِ ٱلدِّينِ' },
      { number: 5, numberInSurah: 5, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ' },
      { number: 6, numberInSurah: 6, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ' },
      { number: 7, numberInSurah: 7, surahNumber: 1, surahName: 'سورة الفاتحة', juz: 1, hizbQuarter: 1, page: 1, text: 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ' },
    ],
  },
  2: {
    pageNumber: 2,
    juz: 1,
    hizb: 1,
    ayahs: [
      { number: 8, numberInSurah: 1, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 2, text: 'الٓمٓ' },
      { number: 9, numberInSurah: 2, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 2, text: 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ فِيهِ هُدًى لِّلْمُتَّقِينَ' },
      { number: 10, numberInSurah: 3, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 2, text: 'ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ وَمِمَّا رَزَقْنَٰهُمْ يُنفِقُونَ' },
      { number: 11, numberInSurah: 4, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 2, text: 'وَٱلَّذِينَ يُؤْمِنُونَ بِمَآ أُنزِلَ إِلَيْكَ وَمَآ أُنزِلَ مِن قَبْلِكَ وَبِٱلْءَاخِرَةِ هُمْ يُوقِنُونَ' },
      { number: 12, numberInSurah: 5, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 2, text: 'أُو۟لَٰٓئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ' },
    ],
  },
  3: {
    pageNumber: 3,
    juz: 1,
    hizb: 1,
    ayahs: [
      { number: 13, numberInSurah: 6, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'إِنَّ ٱلَّذِينَ كَفَرُوا۟ سَوَآءٌ عَلَيْهِمْ ءَأَنذَرْتَهُمْ أَمْ لَمْ تُنذِرْهُمْ لَا يُؤْمِنُونَ' },
      { number: 14, numberInSurah: 7, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'خَتَمَ ٱللَّهُ عَلَىٰ قُلُوبِهِمْ وَعَلَىٰ سَمْعِهِمْ وَعَلَىٰٓ أَبْصَٰرِهِمْ غِشَٰوَةٌ وَلَهُمْ عَذَابٌ عَظِيمٌ' },
      { number: 15, numberInSurah: 8, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'وَمِنَ ٱلنَّاسِ مَن يَقُولُ ءَامَنَّا بِٱللَّهِ وَبِٱلْيَوْمِ ٱلْءَاخِرِ وَمَا هُم بِمُؤْمِنِينَ' },
      { number: 16, numberInSurah: 9, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'يُخَٰدِعُونَ ٱللَّهَ وَٱلَّذِينَ ءَامَنُوا۟ وَمَا يَخْدَعُونَ إِلَّآ أَنفُسَهُمْ وَمَا يَشْعُرُونَ' },
      { number: 17, numberInSurah: 10, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'فِى قُلُوبِهِم مَّرَضٌ فَزَادَهُمُ ٱللَّهُ مَرَضًا وَلَهُمْ عَذَابٌ أَلِيمٌۢ بِمَا كَانُوا۟ يَكْذِبُونَ' },
      { number: 18, numberInSurah: 11, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'وَإِذَا قِيلَ لَهُمْ لَا تُفْسِدُوا۟ فِى ٱلْأَرْضِ قَالُوٓا۟ إِنَّمَا نَحْنُ مُصْلِحُونَ' },
      { number: 19, numberInSurah: 12, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'أَلَآ إِنَّهُمْ هُمُ ٱلْمُفْسِدُونَ وَلَٰكِن لَّا يَشْعُرُونَ' },
      { number: 20, numberInSurah: 13, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'وَإِذَا قِيلَ لَهُمْ ءَامِنُوا۟ كَمَآ ءَامَنَ ٱلنَّاسُ قَالُوٓا۟ أَنُؤْمِنُ كَمَآ ءَامَنَ ٱلسُّفَهَآءُ أَلَآ إِنَّهُمْ هُمُ ٱلسُّفَهَآءُ وَلَٰكِن لَّا يَعْلَمُونَ' },
      { number: 21, numberInSurah: 14, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'وَإِذَا لَقُوا۟ ٱلَّذِينَ ءَامَنُوا۟ قَالُوٓا۟ ءَامَنَّا وَإِذَا خَلَوْا۟ إِلَىٰ شَيَٰطِينِهِمْ قَالُوٓا۟ إِنَّا مَعَكُمْ إِنَّمَا نَحْنُ مُسْتَهْزِءُونَ' },
      { number: 22, numberInSurah: 15, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'ٱللَّهُ يَسْتَهْزِئُ بِهِمْ وَيَمُدُّهُمْ فِى طُغْيَٰنِهِمْ يَعْمَهُونَ' },
      { number: 23, numberInSurah: 16, surahNumber: 2, surahName: 'سورة البقرة', juz: 1, hizbQuarter: 1, page: 3, text: 'أُو۟لَٰٓئِكَ ٱلَّذِينَ ٱشْتَرَوُا۟ ٱلضَّلَٰلَةَ بِٱلْهُدَىٰ فَمَا رَبِحَت تِّجَٰرَتُهُمْ وَمَا كَانُوا۟ مُهْتَدِينَ' },
    ],
  },
  562: {
    pageNumber: 562,
    juz: 29,
    hizb: 57,
    ayahs: [
      { number: 5242, numberInSurah: 1, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'تَبَٰرَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَىْءٍ قَدِيرٌ' },
      { number: 5243, numberInSurah: 2, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'ٱلَّذِى خَلَقَ ٱلْمَوْتَ وَٱلْحَيَوٰةَ لِيَبْلُوَكُمْ أَيُّكُمْ أَحْسَنُ عَمَلًا وَهُوَ ٱلْعَزِيزُ ٱلْغَفُورُ' },
      { number: 5244, numberInSurah: 3, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'ٱلَّذِى خَلَقَ سَبْعَ سَمَٰوَٰتٍ طِبَاقًا مَّا تَرَىٰ فِى خَلْقِ ٱلرَّحْمَٰنِ مِن تَفَٰوُتٍ فَٱرْجِعِ ٱلْبَصَرَ هَلْ تَرَىٰ مِن فُطُورٍ' },
      { number: 5245, numberInSurah: 4, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'ثُمَّ ٱرْجِعِ ٱلْبَصَرَ كَرَّتَيْنِ يَنقَلِبْ إِلَيْكَ ٱلْبَصَرُ خَاسِئًا وَهُوَ حَسِيرٌ' },
      { number: 5246, numberInSurah: 5, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'وَلَقَدْ زَيَّنَّا ٱلسَّمَآءَ ٱلدُّنْيَا بِمَصَٰبِيحَ وَجَعَلْنَٰهَا رُجُومًا لِّلشَّيَٰطِينِ وَأَعْتَدْنَا لَهُمْ عَذَابَ ٱلسَّعِيرِ' },
      { number: 5247, numberInSurah: 6, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'وَلِلَّذِينَ كَفَرُوا۟ بِرَبِّهِمْ عَذَابُ جَهَنَّمَ وَبِئْسَ ٱلْمَصِيرُ' },
      { number: 5248, numberInSurah: 7, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'إِذَآ أُلْقُوا۟ فِيهَا سَمِعُوا۟ لَهَا شَهِيقًا وَهِىَ تَفُورُ' },
      { number: 5249, numberInSurah: 8, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'تَكَادُ تَمَيَّزُ مِنَ ٱلْغَيْظِ كُلَّمَآ أُلْقِىَ فِيهَا فَوْجٌ سَأَلَهُمْ خَزَنَتُهَآ أَلَمْ يَأْتِكُمْ نَذِيرٌ' },
      { number: 5250, numberInSurah: 9, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'قَالُوا۟ بَلَىٰ قَدْ جَآءَنَا نَذِيرٌ فَكَذَّبْنَا وَقُلْنَا مَا نَزَّلَ ٱللَّهُ مِن شَىْءٍ إِنْ أَنتُمْ إِلَّا فِى ضَلَٰلٍ كَبِيرٍ' },
      { number: 5251, numberInSurah: 10, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'وَقَالُوا۟ لَوْ كُنَّا نَسْمَعُ أَوْ نَعْقِلُ مَا كُنَّا فِىٓ أَصْحَٰبِ ٱلسَّعِيرِ' },
      { number: 5252, numberInSurah: 11, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'فَٱعْتَرَفُوا۟ بِذَنۢبِهِمْ فَسُحْقًا لِّأَصْحَٰبِ ٱلسَّعِيرِ' },
      { number: 5253, numberInSurah: 12, surahNumber: 67, surahName: 'سورة الملك', juz: 29, hizbQuarter: 225, page: 562, text: 'إِنَّ ٱلَّذِينَ يَخْشَوْنَ رَبَّهُم بِٱلْغَيْبِ لَهُم مَّغْفِرَةٌ وَأَجْرٌ كَبِيرٌ' },
    ],
  },
};

const pageCache = new Map<number, MushafPageData>(
  Object.entries(BUNDLED_PAGES).map(([k, v]) => [Number(k), v])
);
const surahCache = new Map<number, AyahItem[]>();

const PAGE_STORAGE_PREFIX = 'mushaf_page_v1_';

export function getCachedPageSync(pageNumber: number): MushafPageData | null {
  if (pageCache.has(pageNumber)) {
    return pageCache.get(pageNumber)!;
  }
  try {
    const raw = localStorage.getItem(`${PAGE_STORAGE_PREFIX}${pageNumber}`);
    if (raw) {
      const parsed = JSON.parse(raw) as MushafPageData;
      // صفحات حُفظت على الجهاز قبل التصحيح
      parsed.ayahs = parsed.ayahs.map((a) => ({ ...a, text: joinYeh(a.text) }));
      pageCache.set(pageNumber, parsed);
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function fetchMushafPage(pageNumber: number): Promise<MushafPageData> {
  const cached = getCachedPageSync(pageNumber);
  if (cached) return cached;

  const res = await fetch(`https://api.alquran.cloud/v1/page/${pageNumber}/quran-uthmani`);
  if (!res.ok) {
    throw new Error('تعذّر تحميل صفحة المصحف، يرجى المحاولة مرة أخرى.');
  }
  const json = await res.json();
  const rawAyahs = json?.data?.ayahs;
  if (!Array.isArray(rawAyahs) || rawAyahs.length === 0) {
    throw new Error('لم يتم العثور على آيات لهذه الصفحة.');
  }

  const ayahs: AyahItem[] = rawAyahs.map((a: any) => {
    const surahNumber = Number(a.surah?.number ?? 1);
    const meta = getSurahByNumber(surahNumber);
    const numberInSurah = Number(a.numberInSurah ?? 1);
    return {
      number: Number(a.number),
      numberInSurah,
      surahNumber,
      surahName: meta.name,
      text: cleanAyahText(String(a.text ?? ''), surahNumber, numberInSurah),
      juz: Number(a.juz ?? 1),
      hizbQuarter: Number(a.hizbQuarter ?? 1),
      page: pageNumber,
    };
  });

  const first = ayahs[0];
  const data: MushafPageData = {
    pageNumber,
    juz: first.juz,
    hizb: Math.ceil(first.hizbQuarter / 4),
    ayahs,
  };

  pageCache.set(pageNumber, data);
  try {
    localStorage.setItem(`${PAGE_STORAGE_PREFIX}${pageNumber}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
  return data;
}

/**
 * Fetches a full Surah's ayahs when the user selects an ayah range extending past the current page.
 */
export async function fetchSurahAyahRange(
  surahNumber: number,
  fromAyah: number,
  toAyah: number,
  currentPageAyahs: AyahItem[]
): Promise<AyahItem[]> {
  const localMatches = currentPageAyahs.filter(
    (a) => a.surahNumber === surahNumber && a.numberInSurah >= fromAyah && a.numberInSurah <= toAyah
  );

  // If every single ayah in the requested range is already on the current page, return immediately
  const expectedCount = toAyah - fromAyah + 1;
  if (localMatches.length === expectedCount) {
    return localMatches.sort((a, b) => a.numberInSurah - b.numberInSurah);
  }

  let surahAyahs = surahCache.get(surahNumber);
  if (!surahAyahs) {
    const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/quran-uthmani`);
    if (!res.ok) {
      return localMatches.sort((a, b) => a.numberInSurah - b.numberInSurah);
    }
    const json = await res.json();
    const meta = getSurahByNumber(surahNumber);
    const raw = json?.data?.ayahs ?? [];
    const parsedAyahs: AyahItem[] = raw.map((a: any) => {
      const numInSurah = Number(a.numberInSurah);
      return {
        number: Number(a.number),
        numberInSurah: numInSurah,
        surahNumber,
        surahName: meta.name,
        text: cleanAyahText(String(a.text ?? ''), surahNumber, numInSurah),
        juz: Number(a.juz ?? meta.juz),
        hizbQuarter: Number(a.hizbQuarter ?? 1),
        page: Number(a.page ?? meta.startPage),
      };
    });
    surahCache.set(surahNumber, parsedAyahs);
    surahAyahs = parsedAyahs;
  }

  return surahAyahs.filter((a) => a.numberInSurah >= fromAyah && a.numberInSurah <= toAyah);
}

/**
 * Counts base Arabic letters (excluding diacritics/tashkeel, spaces, and punctuation).
 */
export function countArabicLetters(text: string): number {
  const matches = text.match(/[\u0621-\u063A\u0641-\u064A\u0671]/g);
  return matches ? matches.length : 0;
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export interface SurahMetrics {
  surahNumber: number;
  totalWords: number;
  totalLetters: number;
  /** Per-page word and letter totals within this Surah */
  byPage: Record<number, { words: number; letters: number }>;
}

const surahMetricsCache = new Map<number, SurahMetrics>();
const SURAH_METRICS_PREFIX = 'mushaf_surah_metrics_v1_';

export function getCachedSurahMetricsSync(surahNumber: number): SurahMetrics | null {
  if (surahMetricsCache.has(surahNumber)) {
    return surahMetricsCache.get(surahNumber)!;
  }
  try {
    const raw = localStorage.getItem(`${SURAH_METRICS_PREFIX}${surahNumber}`);
    if (raw) {
      const parsed = JSON.parse(raw) as SurahMetrics;
      surahMetricsCache.set(surahNumber, parsed);
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchSurahMetrics(surahNumber: number): Promise<SurahMetrics | null> {
  const cached = getCachedSurahMetricsSync(surahNumber);
  if (cached) return cached;

  try {
    const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/quran-uthmani`);
    if (!res.ok) return null;
    const json = await res.json();
    const raw = json?.data?.ayahs;
    if (!Array.isArray(raw)) return null;

    let totalWords = 0;
    let totalLetters = 0;
    const byPage: Record<number, { words: number; letters: number }> = {};

    for (const a of raw) {
      const numInSurah = Number(a.numberInSurah ?? 1);
      const page = Number(a.page ?? 1);
      const cleaned = cleanAyahText(String(a.text ?? ''), surahNumber, numInSurah);
      const w = countWords(cleaned);
      const l = countArabicLetters(cleaned);
      totalWords += w;
      totalLetters += l;
      if (!byPage[page]) byPage[page] = { words: 0, letters: 0 };
      byPage[page].words += w;
      byPage[page].letters += l;
    }

    const metrics: SurahMetrics = { surahNumber, totalWords, totalLetters, byPage };
    surahMetricsCache.set(surahNumber, metrics);
    try {
      localStorage.setItem(`${SURAH_METRICS_PREFIX}${surahNumber}`, JSON.stringify(metrics));
    } catch {
      // ignore
    }
    return metrics;
  } catch {
    return null;
  }
}
