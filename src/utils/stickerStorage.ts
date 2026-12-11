import { CommunitySticker, StickerCategory } from '../types';
import { StickerFrameShape } from './stickerProcessor';

export type StickerScope = 'all' | 'monthly' | 'weekly' | 'daily' | 'plan';

export interface StickerCategoryMeta {
  id: StickerCategory;
  label: string;
  bg: string;
}

export const STICKER_CATEGORIES: StickerCategoryMeta[] = [
  { id: 'motivation', label: 'دافع', bg: '#EFE7D8' },
  { id: 'love', label: 'حب', bg: '#F6ECEE' },
  { id: 'negative_energy', label: 'معالجة الطاقة السلبية', bg: '#E3ECF7' },
  { id: 'reminders', label: 'تذكيرات', bg: '#E6E2F0' },
  { id: 'faith', label: 'إيمان', bg: '#E4EFEA' },
  { id: 'tranquility', label: 'طمأنينة', bg: '#EFF6F3' },
  { id: 'self_love', label: 'حب الذات', bg: '#EFE3E6' },
];

export function getStickerCategoryLabel(cat?: StickerCategory | string): string {
  return STICKER_CATEGORIES.find((c) => c.id === cat)?.label || 'تذكيرات';
}

export interface CalendarSticker {
  id: string;
  remoteId?: string;
  imageDataUrl: string;
  cutoutDataUrl: string;
  originalDataUrl: string;
  hasFrame: boolean;
  frameShape: StickerFrameShape;
  frameWidth: number;
  frameColor: string;
  xPct: number;
  yPx: number;
  widthPx: number;
  rotationDeg: number;
  scope: StickerScope;
  locked: boolean;
  createdAt: number;
  dateStr?: string; // تاريخ اليوم إذا كان مثبتاً على يوم محدد (YYYY-MM-DD أو 'all')
  category?: StickerCategory;
  libraryStickerId?: string;
  authorName?: string;
  ownerUid?: string;
  isCommunityPlaced?: boolean;
  /** Set when the sticker was a gift from another user. */
  giftFromCode?: string;
}

const DB_NAME = 'LAMA_CALENDAR_STICKERS_DB';
const STORE_NAME = 'stickers';
const DB_VERSION = 1;
const FALLBACK_KEY = 'LAMA_CALENDAR_STICKERS_FALLBACK_V1';
const LOCAL_LIBRARY_KEY = 'LAMA_COMMUNITY_STICKER_LIBRARY_V1';

function openStickerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open sticker DB'));
  });
}

export async function loadCalendarStickers(): Promise<CalendarSticker[]> {
  try {
    const db = await openStickerDb();
    return await new Promise<CalendarSticker[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as CalendarSticker[]) || [];
        rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as CalendarSticker[]) : [];
    } catch {
      return [];
    }
  }
}

/** Fired whenever calendar stickers are saved (the account sync listens to it). */
export const STICKERS_SAVED_EVENT = 'raqim:stickers-saved';
/** Fired after stickers were replaced from outside the calendar (sign-in, accepted gift). */
export const STICKERS_REPLACED_EVENT = 'raqim:stickers-replaced';

export async function saveCalendarStickers(
  stickers: CalendarSticker[],
  opts: { silent?: boolean } = {}
): Promise<void> {
  const notify = () => {
    if (!opts.silent && typeof window !== 'undefined') window.dispatchEvent(new Event(STICKERS_SAVED_EVENT));
  };
  try {
    const db = await openStickerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const clearReq = store.clear();
      clearReq.onsuccess = () => {
        for (const st of stickers) {
          store.put(st);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    notify();
  } catch {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(stickers));
      notify();
    } catch {
      // ignore storage overflow
    }
  }
}

export function loadLocalStickerLibrary(): CommunitySticker[] {
  try {
    const raw = localStorage.getItem(LOCAL_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalStickerLibrary(items: CommunitySticker[]): void {
  try {
    localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(items.slice(0, 120)));
  } catch {
    // ignore storage quota errors
  }
}
