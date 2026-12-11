export interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  startPage: number;
  versesCount: number;
}

// 114 Surahs metadata with start pages
export const SURAHS_META: SurahMeta[] = [
  { number: 1, name: "الفاتحة", englishName: "Al-Fatihah", startPage: 1, versesCount: 7 },
  { number: 2, name: "البقرة", englishName: "Al-Baqarah", startPage: 2, versesCount: 286 },
  { number: 3, name: "آل عمران", englishName: "Ali 'Imran", startPage: 50, versesCount: 200 },
  { number: 4, name: "النساء", englishName: "An-Nisa", startPage: 77, versesCount: 176 },
  { number: 5, name: "المائدة", englishName: "Al-Ma'idah", startPage: 106, versesCount: 120 },
  { number: 6, name: "الأنعام", englishName: "Al-An'am", startPage: 128, versesCount: 165 },
  { number: 7, name: "الأعراف", englishName: "Al-A'raf", startPage: 151, versesCount: 206 },
  { number: 8, name: "الأنفال", englishName: "Al-Anfal", startPage: 177, versesCount: 75 },
  { number: 9, name: "التوبة", englishName: "At-Tawbah", startPage: 187, versesCount: 129 },
  { number: 10, name: "يونس", englishName: "Yunus", startPage: 208, versesCount: 109 },
  { number: 11, name: "هود", englishName: "Hud", startPage: 221, versesCount: 123 },
  { number: 12, name: "يوسف", englishName: "Yusuf", startPage: 235, versesCount: 111 },
  { number: 13, name: "الرعد", englishName: "Ar-Ra'd", startPage: 249, versesCount: 43 },
  { number: 14, name: "إبراهيم", englishName: "Ibrahim", startPage: 255, versesCount: 52 },
  { number: 15, name: "الحجر", englishName: "Al-Hijr", startPage: 262, versesCount: 99 },
  { number: 16, name: "النحل", englishName: "An-Nahl", startPage: 267, versesCount: 128 },
  { number: 17, name: "الإسراء", englishName: "Al-Isra", startPage: 282, versesCount: 111 },
  { number: 18, name: "الكهف", englishName: "Al-Kahf", startPage: 293, versesCount: 110 },
  { number: 19, name: "مريم", englishName: "Maryam", startPage: 305, versesCount: 98 },
  { number: 20, name: "طه", englishName: "Taha", startPage: 312, versesCount: 135 },
  { number: 21, name: "الأنبياء", englishName: "Al-Anbiya", startPage: 322, versesCount: 112 },
  { number: 22, name: "الحج", englishName: "Al-Hajj", startPage: 332, versesCount: 78 },
  { number: 23, name: "المؤمنون", englishName: "Al-Mu'minun", startPage: 342, versesCount: 118 },
  { number: 24, name: "النور", englishName: "An-Nur", startPage: 350, versesCount: 64 },
  { number: 25, name: "الفرقان", englishName: "Al-Furqan", startPage: 359, versesCount: 77 },
  { number: 26, name: "الشعراء", englishName: "Ash-Shu'ara", startPage: 367, versesCount: 227 },
  { number: 27, name: "النمل", englishName: "An-Naml", startPage: 377, versesCount: 93 },
  { number: 28, name: "القصص", englishName: "Al-Qasas", startPage: 385, versesCount: 88 },
  { number: 29, name: "العنكبوت", englishName: "Al-'Ankabut", startPage: 396, versesCount: 69 },
  { number: 30, name: "الروم", englishName: "Ar-Rum", startPage: 404, versesCount: 60 },
  { number: 31, name: "لقمان", englishName: "Luqman", startPage: 411, versesCount: 34 },
  { number: 32, name: "السجدة", englishName: "As-Sajdah", startPage: 415, versesCount: 30 },
  { number: 33, name: "الأحزاب", englishName: "Al-Ahzab", startPage: 418, versesCount: 73 },
  { number: 34, name: "سبأ", englishName: "Saba", startPage: 428, versesCount: 54 },
  { number: 35, name: "فاطر", englishName: "Fatir", startPage: 434, versesCount: 45 },
  { number: 36, name: "يس", englishName: "Ya-Sin", startPage: 440, versesCount: 83 },
  { number: 37, name: "الصافات", englishName: "As-Saffat", startPage: 446, versesCount: 182 },
  { number: 38, name: "ص", englishName: "Sad", startPage: 453, versesCount: 88 },
  { number: 39, name: "الزمر", englishName: "Az-Zumar", startPage: 458, versesCount: 75 },
  { number: 40, name: "غافر", englishName: "Ghafir", startPage: 467, versesCount: 85 },
  { number: 41, name: "فصلت", englishName: "Fussilat", startPage: 477, versesCount: 54 },
  { number: 42, name: "الشورى", englishName: "Ash-Shuraa", startPage: 483, versesCount: 53 },
  { number: 43, name: "الزخرف", englishName: "Az-Zukhruf", startPage: 489, versesCount: 89 },
  { number: 44, name: "الدخان", englishName: "Ad-Dukhan", startPage: 496, versesCount: 59 },
  { number: 45, name: "الجاثية", englishName: "Al-Jathiyah", startPage: 499, versesCount: 37 },
  { number: 46, name: "الأحقاف", englishName: "Al-Ahqaf", startPage: 502, versesCount: 35 },
  { number: 47, name: "محمد", englishName: "Muhammad", startPage: 507, versesCount: 38 },
  { number: 48, name: "الفتح", englishName: "Al-Fath", startPage: 511, versesCount: 29 },
  { number: 49, name: "الحجرات", englishName: "Al-Hujurat", startPage: 515, versesCount: 18 },
  { number: 50, name: "ق", englishName: "Qaf", startPage: 518, versesCount: 45 },
  { number: 51, name: "الذاريات", englishName: "Adh-Dhariyat", startPage: 520, versesCount: 60 },
  { number: 52, name: "الطور", englishName: "At-Tur", startPage: 523, versesCount: 49 },
  { number: 53, name: "النجم", englishName: "An-Najm", startPage: 526, versesCount: 62 },
  { number: 54, name: "القمر", englishName: "Al-Qamar", startPage: 528, versesCount: 55 },
  { number: 55, name: "الرحمن", englishName: "Ar-Rahman", startPage: 531, versesCount: 78 },
  { number: 56, name: "الواقعة", englishName: "Al-Waqi'ah", startPage: 534, versesCount: 96 },
  { number: 57, name: "الحديد", englishName: "Al-Hadid", startPage: 537, versesCount: 29 },
  { number: 58, name: "المجادلة", englishName: "Al-Mujadila", startPage: 542, versesCount: 22 },
  { number: 59, name: "الحشر", englishName: "Al-Hashr", startPage: 545, versesCount: 24 },
  { number: 60, name: "الممتحنة", englishName: "Al-Mumtahanah", startPage: 549, versesCount: 13 },
  { number: 61, name: "الصف", englishName: "As-Saf", startPage: 551, versesCount: 14 },
  { number: 62, name: "الجمعة", englishName: "Al-Jumu'ah", startPage: 553, versesCount: 11 },
  { number: 63, name: "المنافقون", englishName: "Al-Munafiqun", startPage: 554, versesCount: 11 },
  { number: 64, name: "التغابن", englishName: "At-Taghabun", startPage: 556, versesCount: 18 },
  { number: 65, name: "الطلاق", englishName: "At-Talaq", startPage: 558, versesCount: 12 },
  { number: 66, name: "التحريم", englishName: "At-Tahrim", startPage: 560, versesCount: 12 },
  { number: 67, name: "الملك", englishName: "Al-Mulk", startPage: 562, versesCount: 30 },
  { number: 68, name: "القلم", englishName: "Al-Qalam", startPage: 564, versesCount: 52 },
  { number: 69, name: "الحاقة", englishName: "Al-Haqqah", startPage: 566, versesCount: 52 },
  { number: 70, name: "المعارج", englishName: "Al-Ma'arij", startPage: 568, versesCount: 44 },
  { number: 71, name: "نوح", englishName: "Nuh", startPage: 570, versesCount: 28 },
  { number: 72, name: "الجن", englishName: "Al-Jinn", startPage: 572, versesCount: 28 },
  { number: 73, name: "المزمل", englishName: "Al-Muzzammil", startPage: 574, versesCount: 20 },
  { number: 74, name: "المدثر", englishName: "Al-Muddaththir", startPage: 575, versesCount: 56 },
  { number: 75, name: "القيامة", englishName: "Al-Qiyamah", startPage: 577, versesCount: 40 },
  { number: 76, name: "الإنسان", englishName: "Al-Insan", startPage: 578, versesCount: 31 },
  { number: 77, name: "المرسلات", englishName: "Al-Mursalat", startPage: 580, versesCount: 50 },
  { number: 78, name: "النبأ", englishName: "An-Naba", startPage: 582, versesCount: 40 },
  { number: 79, name: "النازعات", englishName: "An-Nazi'at", startPage: 583, versesCount: 46 },
  { number: 80, name: "عبس", englishName: "'Abasa", startPage: 585, versesCount: 42 },
  { number: 81, name: "التكوير", englishName: "At-Takwir", startPage: 586, versesCount: 29 },
  { number: 82, name: "الانفطار", englishName: "Al-Infitar", startPage: 587, versesCount: 19 },
  { number: 83, name: "المطففين", englishName: "Al-Mutaffifin", startPage: 587, versesCount: 36 },
  { number: 84, name: "الانشقاق", englishName: "Al-Inshiqaq", startPage: 589, versesCount: 25 },
  { number: 85, name: "البروج", englishName: "Al-Buruj", startPage: 590, versesCount: 22 },
  { number: 86, name: "الطارق", englishName: "At-Tariq", startPage: 591, versesCount: 17 },
  { number: 87, name: "الأعلى", englishName: "Al-A'la", startPage: 591, versesCount: 19 },
  { number: 88, name: "الغاشية", englishName: "Al-Ghashiyah", startPage: 592, versesCount: 26 },
  { number: 89, name: "الفجر", englishName: "Al-Fajr", startPage: 593, versesCount: 30 },
  { number: 90, name: "البلد", englishName: "Al-Balad", startPage: 594, versesCount: 20 },
  { number: 91, name: "الشمس", englishName: "Ash-Shams", startPage: 595, versesCount: 15 },
  { number: 92, name: "الليل", englishName: "Al-Layl", startPage: 595, versesCount: 21 },
  { number: 93, name: "الضحى", englishName: "Ad-Duhaa", startPage: 596, versesCount: 11 },
  { number: 94, name: "الشرح", englishName: "Ash-Sharh", startPage: 596, versesCount: 8 },
  { number: 95, name: "التين", englishName: "At-Tin", startPage: 597, versesCount: 8 },
  { number: 96, name: "العلق", englishName: "Al-'Alaq", startPage: 597, versesCount: 19 },
  { number: 97, name: "القدر", englishName: "Al-Qadr", startPage: 598, versesCount: 5 },
  { number: 98, name: "البينة", englishName: "Al-Bayyinah", startPage: 598, versesCount: 8 },
  { number: 99, name: "الزلزلة", englishName: "Az-Zalzalah", startPage: 599, versesCount: 8 },
  { number: 100, name: "العاديات", englishName: "Al-'Adiyat", startPage: 599, versesCount: 11 },
  { number: 101, name: "القارعة", englishName: "Al-Qari'ah", startPage: 600, versesCount: 11 },
  { number: 102, name: "التكاثر", englishName: "At-Takathur", startPage: 600, versesCount: 8 },
  { number: 103, name: "العصر", englishName: "Al-'Asr", startPage: 601, versesCount: 3 },
  { number: 104, name: "الهمزة", englishName: "Al-Humazah", startPage: 601, versesCount: 9 },
  { number: 105, name: "الفيل", englishName: "Al-Fil", startPage: 601, versesCount: 5 },
  { number: 106, name: "قريش", englishName: "Quraysh", startPage: 602, versesCount: 4 },
  { number: 107, name: "الماعون", englishName: "Al-Ma'un", startPage: 602, versesCount: 7 },
  { number: 108, name: "الكوثر", englishName: "Al-Kawthar", startPage: 602, versesCount: 3 },
  { number: 109, name: "الكافرون", englishName: "Al-Kafirun", startPage: 603, versesCount: 6 },
  { number: 110, name: "النصر", englishName: "An-Nasr", startPage: 603, versesCount: 3 },
  { number: 111, name: "المسد", englishName: "Al-Masad", startPage: 603, versesCount: 5 },
  { number: 112, name: "الإخلاص", englishName: "Al-Ikhlas", startPage: 604, versesCount: 4 },
  { number: 113, name: "الفلق", englishName: "Al-Falaq", startPage: 604, versesCount: 5 },
  { number: 114, name: "الناس", englishName: "An-Nas", startPage: 604, versesCount: 6 },
];

export function getSurahForPage(page: number): SurahMeta {
  let matched = SURAHS_META[0];
  for (const s of SURAHS_META) {
    if (s.startPage <= page) {
      matched = s;
    } else {
      break;
    }
  }
  return matched;
}

export function getJuzForPage(page: number): number {
  // Approximate standard 20 pages per Juz (604 pages / 30 juz)
  if (page <= 21) return 1;
  if (page <= 41) return 2;
  if (page <= 61) return 3;
  if (page <= 81) return 4;
  if (page <= 101) return 5;
  if (page <= 121) return 6;
  if (page <= 141) return 7;
  if (page <= 161) return 8;
  if (page <= 181) return 9;
  if (page <= 201) return 10;
  if (page <= 221) return 11;
  if (page <= 241) return 12;
  if (page <= 261) return 13;
  if (page <= 281) return 14;
  if (page <= 301) return 15;
  if (page <= 321) return 16;
  if (page <= 341) return 17;
  if (page <= 361) return 18;
  if (page <= 381) return 19;
  if (page <= 401) return 20;
  if (page <= 421) return 21;
  if (page <= 441) return 22;
  if (page <= 461) return 23;
  if (page <= 481) return 24;
  if (page <= 501) return 25;
  if (page <= 521) return 26;
  if (page <= 541) return 27;
  if (page <= 561) return 28;
  if (page <= 581) return 29;
  return 30;
}

export interface MushafWord { id:number; position:number; page_number:number; line_number:number; char_type_name:string; text_uthmani?:string; text_qpc_hafs?:string; text?:string; }
export interface VerseItem {
  words?: MushafWord[];
  id: number;
  verse_key: string;
  verse_number: number;
  text_uthmani: string;
}

// In-memory cache for fetched pages
const pageCache = new Map<number, VerseItem[]>();

export async function fetchQuranPage(page: number): Promise<VerseItem[]> {
  if (pageCache.has(page)) {
    return pageCache.get(page)!;
  }

  try {
    const verses: VerseItem[] = [];
    for(let n=1;n<=20;n++){
      const res=await fetch(`https://api.quran.com/api/v4/verses/by_page/${page}?language=ar&fields=text_uthmani&words=true&word_fields=text_uthmani,text_qpc_hafs,page_number,line_number&per_page=50&mushaf=1&page=${n}`);
      if(!res.ok)throw Error('Quran API error '+res.status);
      const data=await res.json();
      if(!Array.isArray(data.verses)||!data.verses.length)throw Error('Invalid page');
      verses.push(...data.verses);
      if(!data.pagination?.next_page){
        const unique=[...new Map(verses.map(v=>[v.verse_key,v])).values()];
        if(data.pagination?.total_records && unique.length!==Number(data.pagination.total_records))throw Error('Incomplete page');
        pageCache.set(page,unique);
        return unique;
      }
    }
    throw new Error("Invalid response format");
  } catch (err) {
    console.warn("Failed to fetch page from Quran.com, checking fallback", err);
    // Offline fallback for first page if offline
    if (page === 1) {
      const fatihah: VerseItem[] = [
        { id: 1, verse_key: "1:1", verse_number: 1, text_uthmani: "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ" },
        { id: 2, verse_key: "1:2", verse_number: 2, text_uthmani: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ" },
        { id: 3, verse_key: "1:3", verse_number: 3, text_uthmani: "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ" },
        { id: 4, verse_key: "1:4", verse_number: 4, text_uthmani: "مَـٰلِكِ يَوْمِ ٱلدِّينِ" },
        { id: 5, verse_key: "1:5", verse_number: 5, text_uthmani: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ" },
        { id: 6, verse_key: "1:6", verse_number: 6, text_uthmani: "ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ" },
        { id: 7, verse_key: "1:7", verse_number: 7, text_uthmani: "صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ" }
      ];
      return fatihah;
    }
    throw err;
  }
}

const versePageCache = new Map<string, number>();

export function getApproximateVersePage(surahNumber: number, ayahNumber = 1): number {
  const sIdx = SURAHS_META.findIndex((s) => s.number === surahNumber);
  if (sIdx < 0) return 1;
  const meta = SURAHS_META[sIdx];
  const nextMeta = SURAHS_META[sIdx + 1];
  const nextStart = nextMeta ? nextMeta.startPage : 605;
  const pageSpan = Math.max(1, nextStart - meta.startPage);
  const ratio = Math.max(0, Math.min(0.99, (ayahNumber - 1) / Math.max(1, meta.versesCount)));
  return Math.max(1, Math.min(604, meta.startPage + Math.floor(ratio * pageSpan)));
}

export async function fetchVersePageNumber(
  surahNumber: number,
  ayahNumber: number
): Promise<number> {
  const safeSurah = Math.max(1, Math.min(114, Math.round(surahNumber) || 1));
  const safeAyah = Math.max(1, Math.round(ayahNumber) || 1);
  const key = `${safeSurah}:${safeAyah}`;

  if (versePageCache.has(key)) {
    return versePageCache.get(key)!;
  }

  try {
    const lsRaw = localStorage.getItem(`RAQIM_VPAGE_${key}`);
    if (lsRaw) {
      const parsed = Number(lsRaw);
      if (parsed >= 1 && parsed <= 604) {
        versePageCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore localStorage errors
  }

  try {
    const res = await fetch(`https://api.quran.com/api/v4/verses/by_key/${key}`);
    if (res.ok) {
      const data = await res.json();
      const pageNum = Number(data?.verse?.page_number);
      if (pageNum >= 1 && pageNum <= 604) {
        versePageCache.set(key, pageNum);
        try {
          localStorage.setItem(`RAQIM_VPAGE_${key}`, String(pageNum));
        } catch {
          // ignore
        }
        return pageNum;
      }
    }
  } catch {
    // fallback below
  }

  const approx = getApproximateVersePage(safeSurah, safeAyah);
  versePageCache.set(key, approx);
  return approx;
}

