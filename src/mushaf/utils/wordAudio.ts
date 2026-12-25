/** صوت كلمات بعينها من تلاوة القارئ نفسه: توقيت كل كلمة من quran.com */
import type { HelperReciterId } from './kaleemAudio';

const RECITATION: Record<HelperReciterId, number> = { 'ar.alafasy': 7, 'ar.husary': 6, 'ar.abdulbasitmurattal': 2 };
interface AyahWords { url: string; at: Map<number, [number, number]> }
const cache = new Map<string, Promise<AyahWords>>();

/** @returns رابط صوت الآية، وبداية كل كلمة ونهايتها بالثواني (الكلمة الأولى رقمها ١) */
export function loadAyahWords(reciter: HelperReciterId, surah: number, ayah: number): Promise<AyahWords> {
  const key = `${reciter}|${surah}:${ayah}`;
  let found = cache.get(key);
  if (!found) {
    found = fetch(`https://api.quran.com/api/v4/recitations/${RECITATION[reciter]}/by_ayah/${surah}:${ayah}?fields=segments,url`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j) => {
        const file = j?.audio_files?.[0];
        if (!file?.url || !file.segments?.length) throw new Error('no segments');
        const at = new Map<number, [number, number]>();
        for (const s of file.segments as Array<Array<number | string>>) {
          const [, word, from, to] = s.map(Number);
          if (to > from) at.set(word, [from / 1000, to / 1000]);
        }
        return { url: String(file.url).startsWith('//') ? `https:${file.url}` : `https://verses.quran.com/${file.url}`, at };
      });
    found.catch(() => cache.delete(key));
    cache.set(key, found);
  }
  return found;
}
