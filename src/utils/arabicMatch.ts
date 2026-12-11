/** Arabic text normalisation and fuzzy matching for comparing speech-to-text with the Mushaf words. */

// tashkeel, Quranic annotation marks, small letters, tatweel
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ࣓-ࣿ]/g;

export function normalizeArabic(text: string): string {
  return text
    .normalize('NFKC')
    .replace(MARKS, '')
    .replace(/[ٱآأإ]/g, 'ا') // alef wasla and hamza forms
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .replace(/[ى]/g, 'ي') // alef maqsura
    .replace(/[ة]/g, 'ه') // ta marbuta
    .replace(/[ء]/g, '') // lone hamza
    .replace(/[^ء-ي\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function arabicWords(text: string): string[] {
  const clean = normalizeArabic(text);
  return clean ? clean.split(' ') : [];
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 0–1 similarity of two normalised words. The Uthmani script drops some alefs that dictation writes,
 *  so a word that matches once alefs are ignored counts as a full match. */
export function wordSimilarity(heard: string, expected: string): number {
  if (!heard || !expected) return 0;
  if (heard === expected) return 1;
  const noAlef = (s: string) => s.replace(/ا/g, '');
  // only for words of three letters or more: «قال» must not pass for «قل»
  if (expected.length >= 3 && noAlef(heard) === noAlef(expected)) return .98;
  const longest = Math.max(heard.length, expected.length);
  return 1 - levenshtein(heard, expected) / longest;
}

export const isSameWord = (heard: string, expected: string) => {
  const threshold = expected.length <= 3 ? .75 : .72;
  return wordSimilarity(heard, expected) >= threshold;
};
