/**
 * مشاركة دفتر بكود من عشر خانات: من معه الكود ينزل عنده الدفتر بلا إضافة أصدقاء.
 * المحتوى يُشفَّر على الجهاز بمفتاح من الكود، فلا يُقرأ من القاعدة إلا بالكود نفسه (انظر cloud/notebookShare).
 */
import type { AyahFlowItem, AyahFlowNode } from '../types';
import { CODE_ALPHABET, secureRandomInt } from './userCodeAuth';

export const NOTEBOOK_CODE_LENGTH = 10;

/** عشوائي من أرقام وحروف معًا */
export function newNotebookCode(): string {
  for (;;) {
    const code = Array.from({ length: NOTEBOOK_CODE_LENGTH }, () => CODE_ALPHABET[secureRandomInt(CODE_ALPHABET.length)]).join('');
    if (/[A-Z]/.test(code) && /[0-9]/.test(code)) return code;
  }
}

/** يقبل الأرقام العربية والحروف الصغيرة والمسافات والشرطات */
export const cleanNotebookCode = (raw: string) =>
  raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).toUpperCase().replace(/[^A-Z0-9]/g, '');

export interface SharedNotebook {
  title: string;
  /** من حرّره */
  by: string;
  color?: string;
  items: AyahFlowItem[];
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** ما يُشارك: الآيات بأرقامها والأدعية بنصها. الملاحظات وعدّ التكرار تبقى عند صاحبها */
export function packNotebook(node: AyahFlowNode, title: string, by: string): string {
  return JSON.stringify({
    v: 1, title, by, color: node.color,
    items: node.items.filter((it) => it.kind !== 'note').map((it) => ({
      ...(it.kind === 'dua' ? { d: it.text } : { s: it.surahNumber, n: it.surahName, a: it.ayahNumber, e: it.ayahEnd }),
      r: it.repetitions, t: it.title, w: it.virtue, f: it.refs,
    })),
  });
}

export function unpackNotebook(json: string): SharedNotebook | null {
  try {
    const d = JSON.parse(json) as { title?: unknown; by?: unknown; color?: unknown; items?: unknown };
    if (!Array.isArray(d.items)) return null;
    const stamp = `nb_${Date.now().toString(36)}`;
    const items = (d.items as Record<string, unknown>[]).slice(0, 400).flatMap((x, i): AyahFlowItem[] => {
      if (!x || typeof x !== 'object') return [];
      const refs = Array.isArray(x.f)
        ? (x.f as Record<string, unknown>[]).slice(0, 12).map((r) => ({ label: str(r?.label, 200), query: str(r?.query, 300) })).filter((r) => r.label)
        : [];
      const base = {
        id: `${stamp}_${i}`,
        repetitions: Math.min(999, Math.max(1, Math.round(Number(x.r)) || 1)),
        ...(str(x.t, 160) ? { title: str(x.t, 160) } : {}),
        ...(str(x.w, 4000) ? { virtue: str(x.w, 4000) } : {}),
        ...(refs.length ? { refs } : {}),
      };
      const text = str(x.d, 20000);
      if (text.trim()) return [{ ...base, kind: 'dua', surahNumber: 0, ayahNumber: 0, surahName: 'دعاء', text }];
      const s = Number(x.s), a = Number(x.a), e = Number(x.e);
      if (!Number.isInteger(s) || s < 1 || s > 114 || !Number.isInteger(a) || a < 1 || a > 286) return [];
      // نص الآية يُملأ من المصحف نفسه
      return [{ ...base, kind: 'ayah', surahNumber: s, ayahNumber: a, ...(Number.isInteger(e) && e > a && e <= 286 ? { ayahEnd: e } : {}), surahName: str(x.n, 40), text: '' }];
    });
    return items.length ? { title: str(d.title, 160), by: str(d.by, 60), color: str(d.color, 9) || undefined, items } : null;
  } catch {
    return null;
  }
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** من الكود: عنوان الدفتر في القاعدة، ومفتاح فتحه. العنوان لا يكشف الكود */
export async function notebookKeys(code: string): Promise<{ id: string; key: CryptoKey }> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('aan-notebook-v1'), iterations: 200000 }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { id: hex(bits.slice(32)), key };
}

export async function sealText(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  const all = new Uint8Array(iv.length + body.length);
  all.set(iv);
  all.set(body, iv.length);
  let s = '';
  for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192));
  return btoa(s);
}

export async function openText(key: CryptoKey, sealed: string): Promise<string> {
  const all = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12)));
}
