/** Searching the whole Quran by words or by a reference, and fetching a run of verses to add. */
import { SURAHS_META } from './quranData';

export interface QuranHit {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  text: string;
}

const nameOf = (n: number) => SURAHS_META.find((s) => s.number === n)?.name || String(n);
const stripTags = (t: string) => t.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
/** Without vowel marks, so «الرحمن» finds «ٱلرَّحْمَٰنِ». */
const plain = (t: string) =>
  t
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();

/** «2:255» or «البقرة 255» → the verse it points at. */
export const parseVerseRef = (q: string): { surahNumber: number; ayahNumber: number } | null => {
  const t = q.trim();
  const num = t.match(/^(\d{1,3})\s*[:：\-\s]\s*(\d{1,3})$/);
  if (num) {
    const s = Number(num[1]);
    const a = Number(num[2]);
    const meta = SURAHS_META.find((x) => x.number === s);
    return meta && a >= 1 && a <= meta.versesCount ? { surahNumber: s, ayahNumber: a } : null;
  }
  const byName = t.match(/^(.*?)[\s:：]+(\d{1,3})$/);
  if (byName) {
    const p = plain(byName[1].replace(/^سورة\s+/, ''));
    if (!p) return null;
    const meta = SURAHS_META.find((x) => plain(x.name) === p);
    const a = Number(byName[2]);
    return meta && a >= 1 && a <= meta.versesCount ? { surahNumber: meta.number, ayahNumber: a } : null;
  }
  return null;
};

const surahCache = new Map<number, Array<{ ayah: number; text: string }>>();
export const fetchSurahVerses = async (surahNumber: number) => {
  const hit = surahCache.get(surahNumber);
  if (hit) return hit;
  const meta=SURAHS_META.find(s=>s.number===surahNumber);
  if(!meta)throw Error('Invalid surah');
  const verses=new Map<number,string>();
  for(let n=1;n<=20;n++){
    const res=await fetch(`https://api.quran.com/api/v4/verses/by_chapter/${surahNumber}?language=ar&fields=text_uthmani&per_page=50&page=${n}`);
    if(!res.ok)throw Error('quran '+res.status);
    const data=await res.json();
    if(!Array.isArray(data.verses)||!data.verses.length)throw Error('Missing verses');
    for(const v of data.verses){const a=Number(v.verse_number),t=String(v.text_uthmani||'').trim();if(a>=1&&a<=meta.versesCount&&t)verses.set(a,t);}
    if(!data.pagination?.next_page)break;
  }
  if(verses.size!==meta.versesCount)throw Error('Incomplete surah');
  const result=Array.from(verses,([ayah,text])=>({ayah,text})).sort((a,b)=>a.ayah-b.ayah);
  surahCache.set(surahNumber,result);
  return result;
};

/** The verses from one to another in a surah (the same one twice = just that verse). */
export const fetchVerseRun = async (surahNumber: number, from: number, to: number): Promise<QuranHit[]> => {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const all = await fetchSurahVerses(surahNumber);
  return all
    .filter((v: { ayah: number }) => v.ayah >= lo && v.ayah <= hi)
    .map((v: { ayah: number; text: string }) => ({ surahNumber, ayahNumber: v.ayah, surahName: nameOf(surahNumber), text: v.text }));
};

/** Search verses by their words, across the whole Quran. */
export const searchQuran = async (query: string, signal?: AbortSignal): Promise<QuranHit[]> => {
  const ref = parseVerseRef(query);
  if (ref) return fetchVerseRun(ref.surahNumber, ref.ayahNumber, ref.ayahNumber);
  const res = await fetch(
    `https://api.quran.com/api/v4/search?q=${encodeURIComponent(plain(query))}&size=15&language=ar`,
    { signal }
  );
  if (!res.ok) throw new Error(`search ${res.status}`);
  const data = await res.json();
  const results: Array<{ verse_key: string; text?: string }> = data?.search?.results || [];
  return results.map((r) => {
    const [s, a] = r.verse_key.split(':').map(Number);
    return { surahNumber: s, ayahNumber: a, surahName: nameOf(s), text: stripTags(r.text || '') };
  });
};
