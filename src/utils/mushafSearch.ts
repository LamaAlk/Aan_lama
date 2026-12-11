/**
 * Searching the Quran by words (diacritics ignored), for the text edition.
 * Text: the Complex's «KFGQPC Uthmanic Script HAFS v22», verse by verse (public/quran/hafs.json).
 * Page of each verse in the Madinah print: public/quran/verse-pages.json (6236 numbers).
 */
import { SURAHS_META } from './quranData';

const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
const url = (p: string) => base.replace(/\/?$/, '/') + 'quran/' + p;
const json = <T,>(p: string) => fetch(url(p)).then((r) => { if (!r.ok) throw new Error(p); return r.json() as Promise<T>; });

let textP: Promise<string[]> | null = null;
let pagesP: Promise<number[]> | null = null;
export const loadQuranText = () => (textP ||= json<string[]>('hafs.json'));
const loadVersePages = () => (pagesP ||= json<number[]>('verse-pages.json'));

const starts: number[] = (() => { const s: number[] = []; let n = 0; for (const m of SURAHS_META) { s[m.number] = n; n += m.versesCount; } return s; })();
export const verseIndex = (surah: number, ayah: number) => starts[surah] + ayah - 1;

/** letters only — for searching without the diacritics */
export function plainArabic(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .replace(/[^ء-ي\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface MushafHit { surah: number; ayah: number; page: number; text: string }

let plainCache: string[] | null = null;
export async function searchMushaf(query: string, limit = 60): Promise<MushafHit[]> {
  const q = plainArabic(query);
  if (q.length < 2) return [];
  const [text, pages] = await Promise.all([loadQuranText(), loadVersePages()]);
  plainCache ||= text.map(plainArabic);
  const hits: MushafHit[] = [];
  let i = 0;
  for (const m of SURAHS_META) {
    for (let a = 1; a <= m.versesCount; a++, i++) {
      if (plainCache[i].includes(q)) {
        hits.push({ surah: m.number, ayah: a, page: pages[i], text: text[i] });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

export const pageOfAyah = async (surah: number, ayah: number) => (await loadVersePages())[verseIndex(surah, ayah)] || 1;
