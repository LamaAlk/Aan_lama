/** مطابقة التلاوة المسموعة (نص التعرف الصوتي) مع آية: كم مرة قُرئت كاملة، وأين وصلت القراءة الحالية. */
import { arabicWordSimilarity, normalizeArabicWord } from './kaleemAudio';

const CLOSE = 0.7;
/** آخر كلمة يُخفت بها الصوت فتُسمع ناقصة: يكفي فيها شبه أقل */
const CLOSE_LAST = 0.55;
/** رسم المصحف قد يحذف الألف (ٱلْعَٰلَمِينَ): تُقارن الكلمة بالوجهين */
const likeness = (said: string, word: string) =>
  Math.max(arabicWordSimilarity(said, word), arabicWordSimilarity(said, word.replace(/\u0670/g, 'ا')));
export const similar = (said: string, word: string, close = CLOSE) => likeness(said, word) >= close;

/** الحروف المقطعة تُقرأ بأسماء حروفها، ويكتبها التعرف الصوتي كلمات */
export const OPENERS = new Set(['الم', 'المص', 'الر', 'المر', 'كهيعص', 'طه', 'طسم', 'طس', 'يس', 'ص', 'حم', 'عسق', 'ق', 'ن']);
const LETTERS: Record<string, string> = {
  الف: 'ا', لام: 'ل', ميم: 'م', صاد: 'ص', را: 'ر', راء: 'ر', كاف: 'ك', ها: 'ه', هاء: 'ه', يا: 'ي', ياء: 'ي',
  عين: 'ع', طا: 'ط', طاء: 'ط', سين: 'س', حا: 'ح', حاء: 'ح', قاف: 'ق', نون: 'ن',
};
/** كم كلمة مسموعة من الموضع i تساوي الحروف المقطعة word، أو صفر */
export const spelled = (said: string[], i: number, word: string) => {
  let got = '';
  for (let j = i; j < said.length; j++) {
    const letter = LETTERS[normalizeArabicWord(said[j])];
    if (!letter || !word.startsWith(got + letter)) return 0;
    got += letter;
    if (got === word) return j - i + 1;
  }
  return 0;
};

export interface Recited {
  /** عدد القراءات الكاملة (لا يتجاوز need) */
  passes: number;
  /** عدد كلمات نص الآية (بعلامات الوقف المنفصلة) التي سُمعت في القراءة الجارية */
  at: number;
  /** لم يبق إلا آخر كلمة، وسُمع بعد التي قبلها كلام لم يُعرف: غالبًا هي */
  lastUnclear: boolean;
}

export function countRecitations(said: string[], ayah: string, need = 3): Recited {
  const text = ayah.trim().split(/\s+/);
  /** مواضع الكلمات في النص: علامة الوقف أو السجدة المنفصلة ليست كلمة تُقرأ */
  const place = text.flatMap((w, i) => (normalizeArabicWord(w) ? [i] : []));
  const words = place.map((i) => text[i]), last = words.length - 1;
  // يُغتفر سقوط كلمة من التعرف الصوتي لكل سبع كلمات، ولا يغتفر في الآيات القصيرة
  const allowed = Math.floor(words.length / 7);
  let passes = 0, at = 0, missed = 0, unclear = false;
  for (let i = 0; i < said.length && passes < need; i++) {
    if (!normalizeArabicWord(said[i])) continue;
    const bare = normalizeArabicWord(words[at]), letters = OPENERS.has(bare) ? spelled(said, i, bare) : 0;
    if (letters) { at += 1; i += letters - 1; }
    else if (similar(said[i], words[at])) at += 1;
    // إلا إن كانت أشبه بالتي قبلها (تكرارها تلعثم: الرحمن الرحمن)
    else if (at === last && at > 0 && likeness(said[i], words[at]) >= Math.max(CLOSE_LAST, likeness(said[i], words[at - 1]))) at += 1;
    // كلمة واحدة سُمعت كلمتين (يَٰٓأَيُّهَا)
    else if (i + 1 < said.length && similar(said[i] + said[i + 1], words[at], 0.85)) { at += 1; i += 1; }
    else if (missed < allowed && at + 1 < words.length && similar(said[i], words[at + 1])) { at += 2; missed += 1; }
    else if (at > 0 && similar(said[i], words[0])) {
      // أعاد من أول الآية: إن لم يبق إلا آخر كلمة وسُمعت غير واضحة فالقراءة تامة
      if (at === last && unclear) passes += 1;
      if (passes >= need) { at = 0; unclear = false; break; }
      at = 1; missed = 0;
    } else { unclear = at > 0; continue; }
    unclear = false;
    if (at > last) { passes += 1; at = 0; missed = 0; }
  }
  return { passes, at: at ? place[at - 1] + 1 : 0, lastUnclear: at > 0 && at === last && unclear };
}

const android = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
/** كلمات جلسة التعرف كلها. متصفح أندرويد يعيد ما سبق داخل كل نتيجة جديدة فلا يُحسب مرتين */
export function sessionWords(results: ArrayLike<ArrayLike<{ transcript?: string }>>, merge = android): string[] {
  const parts: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const t = String(results[i][0]?.transcript ?? '').trim();
    if (merge && parts.length && t.startsWith(parts[parts.length - 1])) parts[parts.length - 1] = t;
    else parts.push(t);
  }
  return parts.join(' ').split(/\s+/).filter(Boolean);
}
