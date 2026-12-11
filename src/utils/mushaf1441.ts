/**
 * Aan_lama — «مصحف المدينة ١٤٤١» (طبعة مجمع الملك فهد): the printed pages as the Complex drew them,
 * with an invisible text layer on top so the Quran can be searched, selected and copied.
 *
 * Sources (see public/mushaf1441/SOURCE.md):
 *  - Page drawings: the Complex's own page files (Illustrator) as SVG — github.com/batoulapps/quran-svg.
 *    Lama's change: the green is replaced by the grey of the same lightness (#dcdcdc).
 *  - Line layout (which words sit on each of the 15 lines): QCF4 page data for the 1441 print —
 *    github.com/MohamadHajjRabee/quran-qcf4 — matched to the drawings line by line.
 *  - Text: the Complex's «KFGQPC Uthmanic Script HAFS v22» text, verse by verse.
 * Nothing here is invented: line heights and widths were measured from the drawings themselves.
 */
import { SURAHS_META } from './quranData';

/** [surah, ayah, word, from, to] — one word on the line (0-based, ۞ and ۩ not counted; -1 = the ayah's end
 *  mark). from/to: where the word sits, as a share of the line's width counted from its right edge —
 *  measured with the 1441 print's own glyph widths (QCF4), so it falls on the drawn word. */
export type LineItem = [number, number, number, number, number];
export type LineContent = LineItem[] | { h: number } | { b: 1 };
/** [top, bottom, left, right] in the page's own units, then what the line holds, then — for a line of words —
 *  each word's [left, right] measured on the drawing itself (the gaps in its ink; the drawn marker for an end) */
export type PageLine = [number, number, number, number, LineContent, Array<[number, number]>?];
export interface Mushaf1441Layout { v: number; w: number; h: number; pages: PageLine[][] }

const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
const url = (p: string) => base.replace(/\/?$/, '/') + 'mushaf1441/' + p;

let layoutP: Promise<Mushaf1441Layout> | null = null;
let textP: Promise<string[]> | null = null;
export const loadLayout = () => (layoutP ||= fetch(url('layout.json')).then((r) => { if (!r.ok) throw new Error('layout'); return r.json(); }));
export const loadText = () => (textP ||= fetch(url('hafs.json')).then((r) => { if (!r.ok) throw new Error('text'); return r.json(); }));

/** index of a verse in the 6236-verse list */
const starts: number[] = (() => { const s: number[] = []; let n = 0; for (const m of SURAHS_META) { s[m.number] = n; n += m.versesCount; } return s; })();
export const verseIndex = (surah: number, ayah: number) => starts[surah] + ayah - 1;
export const verseTokens = (text: string) => text.split(/\s+/).filter((t) => t && t !== '۞' && t !== '۩');

/** The page drawing as SVG text (inlined, so each word's ink can be coloured on its own: every word is one
 *  path with data-w="surah:ayah:word"). The files are stored gzipped. */
const svgCache = new Map<number, Promise<string>>();
export function loadPageSvg(page: number): Promise<string> {
  let p = svgCache.get(page);
  if (!p) {
    p = (async () => {
      const res = await fetch(url('p/' + String(page).padStart(3, '0') + '.svg.gz'));
      if (!res.ok) throw new Error('page ' + page);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
        // still gzipped (the server did not unpack it): unpack here
        const Unzip = (globalThis as unknown as { DecompressionStream: new (f: string) => TransformStream<Uint8Array, Uint8Array> }).DecompressionStream;
        const stream = new Blob([bytes]).stream().pipeThrough(new Unzip('gzip'));
        return await new Response(stream).text();
      }
      return new TextDecoder().decode(bytes);
    })();
    p.catch(() => svgCache.delete(page));
    svgCache.set(page, p);
  }
  return p;
}

/** The ayah-end marker of the 1441 print (from the QCF4 glyphs), one per number: [path in font units, [xMin, yMin, xMax, yMax]] */
let markersP: Promise<Record<string, [string, number[]]>> | null = null;
export const loadMarkers = () => (markersP ||= fetch(url('markers.json')).then((r) => { if (!r.ok) throw new Error('markers'); return r.json(); }));

/** letters only — for searching without the diacritics */
export function plainArabic(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .replace(/[^ء-ي\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Mushaf1441Hit { surah: number; ayah: number; page: number; text: string }

let pageOfVerse: Int16Array | null = null;
/** the page each verse starts on, read from the layout */
async function versePages(): Promise<Int16Array> {
  if (pageOfVerse) return pageOfVerse;
  const layout = await loadLayout();
  const map = new Int16Array(6236);
  layout.pages.forEach((lines, i) => {
    for (const line of lines) {
      const c = line[4];
      if (!Array.isArray(c)) continue;
      for (const seg of c) { const k = verseIndex(seg[0], seg[1]); if (!map[k]) map[k] = i + 1; }
    }
  });
  return (pageOfVerse = map);
}

let plainCache: string[] | null = null;
/** Search the whole Mushaf by words (diacritics ignored). */
export async function searchMushaf1441(query: string, limit = 60): Promise<Mushaf1441Hit[]> {
  const q = plainArabic(query);
  if (q.length < 2) return [];
  const [text, pages] = await Promise.all([loadText(), versePages()]);
  plainCache ||= text.map(plainArabic);
  const hits: Mushaf1441Hit[] = [];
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

/** «page|surah:ayah|word» for every word and end mark of the pages, in reading order */
export const itemKey = (page: number, it: LineItem) => page + '|' + it[0] + ':' + it[1] + '|' + it[2];
export function spreadKeys(layout: Mushaf1441Layout, pages: number[]): string[] {
  const keys: string[] = [];
  for (const page of pages) for (const line of layout.pages[page - 1] || []) { const c = line[4]; if (Array.isArray(c)) for (const it of c) keys.push(itemKey(page, it)); }
  return keys;
}

export const pageOfAyah = async (surah: number, ayah: number) => (await versePages())[verseIndex(surah, ayah)] || 1;
