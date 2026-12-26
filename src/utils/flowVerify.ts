/**
 * Checking what goes into Ayah Flow:
 *  - a verse must match the mushaf: its text is compared with the verse(s) fetched from the Quran;
 *  - a dua carries its sources (refs): with sources its «!» shows sage green, without them grey.
 */
import type { AyahFlowItem, DuaReference } from '../types';
import { fetchVerseRun } from './quranSearch';
import { SURAHS_META } from './quranData';

/**
 * The letters' skeleton: no vowel marks, no stop signs, no long-vowel letters or hamza seats, so the Uthmani
 * script (ٱلْكِتَٰبُ، ٱلصَّلَوٰةَ) and the everyday one (الكتاب، الصلاة) come out the same.
 */
export const skeleton = (t: string) =>
  t
    .replace(/[ً-ٰٟۖ-ۭ]/g, '')
    // الكشيدة في رسم المصحف ليست حرفًا: إِلَـٰهِ وإِلَٰهِ واحد
    .replace(/\u0640/g, '')
    .replace(/ة/g, 'ه')
    .replace(/[^ء-ي]/g, '')
    .replace(/[اأإآٱىيوءؤئ]/g, '');

const lastAyah = (surah: number) => SURAHS_META.find((s) => s.number === surah)?.versesCount ?? 1;

/** The mushaf's text of the item's verse(s), joined with the verse mark. */
export const mushafText = async (item: Pick<AyahFlowItem, 'surahNumber' | 'ayahNumber' | 'ayahEnd'>) => {
  const run = await fetchVerseRun(item.surahNumber, item.ayahNumber, item.ayahEnd ?? item.ayahNumber);
  return run.map((v) => v.text).join(' ۝ ');
};

/**
 * Does the item's text match the mushaf? A part of a verse counts (e.g. «حسبنا الله ونعم الوكيل»), and so does
 * text that runs into the next few verses. Throws when the Quran can't be reached (then it stays unchecked).
 */
export const verifyVerse = async (item: AyahFlowItem): Promise<{ ok: boolean; mushaf: string }> => {
  const end = item.ayahEnd ?? Math.min(lastAyah(item.surahNumber), item.ayahNumber + 3);
  const run = await fetchVerseRun(item.surahNumber, item.ayahNumber, end);
  if (!run.length) throw new Error('no verses');
  const mushaf = (item.ayahEnd ? run : run.slice(0, 1)).map((v) => v.text).join(' ۝ ');
  const mine = skeleton(item.text);
  const ok = mine.length > 0 && skeleton(run.map((v) => v.text).join(' ')).includes(mine);
  return { ok, mushaf };
};

// ── duas and their sources ──
const google = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
export const refUrl = (r: DuaReference) => google(r.query);

interface KnownDua {
  text: string;
  refs: DuaReference[];
}

/** Duas whose sources are known. A dua brought in is matched against these (by its letters) to carry its sources. */
export const KNOWN_DUAS: KnownDua[] = [
  {
    text: 'بِاسْمِ اللهِ أَرْقِيكَ، مِنْ كُلِّ شَيْءٍ يُؤْذِيكَ، مِنْ شَرِّ كُلِّ نَفْسٍ أَوْ عَيْنِ حَاسِدٍ، اللهُ يَشْفِيكَ، بِاسْمِ اللهِ أَرْقِيكَ',
    refs: [
      { label: 'صحيح مسلم — كتاب السلام (٢١٨٦)', query: 'بسم الله أرقيك من كل شيء يؤذيك صحيح مسلم 2186' },
      { label: 'سنن الترمذي — كتاب الجنائز (٩٧٢)', query: 'بسم الله أرقيك من كل شيء يؤذيك سنن الترمذي 972' },
    ],
  },
];

/** The sources of a dua, if it is one we know. */
export const refsForDua = (text: string): DuaReference[] | undefined => {
  const s = skeleton(text);
  if (!s) return undefined;
  return KNOWN_DUAS.find((d) => {
    const k = skeleton(d.text);
    return k === s || k.includes(s) || s.includes(k);
  })?.refs;
};
