/** مطابقة التلاوة المسموعة (نص التعرف الصوتي) مع آية: كم مرة قُرئت كاملة، وأين وصلت القراءة الحالية. */
import { arabicWordSimilarity, normalizeArabicWord } from './kaleemAudio';

const CLOSE = 0.7;
/** رسم المصحف قد يحذف الألف (ٱلْعَٰلَمِينَ): تُقارن الكلمة بالوجهين */
const similar = (said: string, word: string) =>
  Math.max(arabicWordSimilarity(said, word), arabicWordSimilarity(said, word.replace(/\u0670/g, 'ا'))) >= CLOSE;

export interface Recited {
  /** عدد القراءات الكاملة (لا يتجاوز need) */
  passes: number;
  /** عدد كلمات القراءة الجارية التي سُمعت */
  at: number;
  /** عدد الكلمات المستهلكة من المسموع حتى آخر قراءة كاملة */
  used: number;
}

export function countRecitations(said: string[], ayah: string, need = 3): Recited {
  const words = ayah.split(/\s+/).filter((w) => normalizeArabicWord(w));
  // يُغتفر سقوط كلمة من التعرف الصوتي لكل سبع كلمات، ولا يغتفر في الآيات القصيرة
  const allowed = Math.floor(words.length / 7);
  let passes = 0, at = 0, missed = 0, used = 0;
  for (let i = 0; i < said.length && passes < need; i++) {
    if (!normalizeArabicWord(said[i])) continue;
    if (similar(said[i], words[at])) at += 1;
    else if (missed < allowed && at + 1 < words.length && similar(said[i], words[at + 1])) { at += 2; missed += 1; }
    else if (at > 0 && similar(said[i], words[0])) { at = 1; missed = 0; } // أعاد من أول الآية
    else continue;
    if (at >= words.length) { passes += 1; at = 0; missed = 0; used = i + 1; }
  }
  return { passes, at, used };
}
