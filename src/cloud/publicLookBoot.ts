/**
 * «الشكل العام»: the admin's look (theme, app font, and who sees which button) is published with the
 * shared library, and every visitor's device wears it.
 *
 * Some of it lives in this browser's storage and is read once when the modules load, so the published
 * look is written into storage BEFORE the app is imported (see main.tsx). This file is imported first
 * and therefore has no dependencies: it talks to the database over plain REST.
 *
 * A key follows the admin while the visitor has not changed it themselves: the value last applied
 * is remembered, and a key whose value differs from it was changed on this device and is kept.
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../cloudConfig';

/** Storage keys that make up the look. Content (notes, plans, pages) is never here. */
export const LOOK_KEYS = [
  'RAQIM_VIEW_PERSPECTIVE_V1',
  'RAQIM_UI_RULES_V1', // who sees which button, panel and tool («وضع تحرير الأدوات»)
] as const;

/** The parts of the look kept in the app state (applied to visitors by the cloud session). */
export interface PublicLookState {
  calendarPreferences?: Record<string, unknown>;
  theme?: 'light' | 'dark';
  appFontFamily?: string;
  appFontScale?: number;
}

export interface PublicLook {
  publishedAt: number;
  keys: Record<string, string | null>;
  state?: PublicLookState;
}

const CACHE = 'RAQIM_PUBLIC_LOOK_V1';
const APPLIED = 'RAQIM_PUBLIC_LOOK_APPLIED_V1';
const BEFORE = 'RAQIM_LOOK_BEFORE_PUBLIC_V1';
/** Set when a new look was written into storage after the app had started (picked up on next open). */
export const LOOK_PENDING_EVENT = 'raqim:public-look-pending';

/** The cached copy of the published look lives in IndexedDB, to keep localStorage for the app's data. */
const kv = (mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest) => new Promise<unknown>((resolve, reject) => {
  const open = indexedDB.open('RAQIM_LOOK_CACHE', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result, request = act(db.transaction('kv', mode).objectStore('kv'));
    request.onsuccess = () => { resolve(request.result); db.close(); };
    request.onerror = () => { reject(request.error); db.close(); };
  };
});
async function readCachedLook(): Promise<PublicLook | null> {
  try {
    const legacy = localStorage.getItem(CACHE); // move an older copy out of localStorage
    if (legacy) { localStorage.removeItem(CACHE); await kv('readwrite', s => s.put(legacy, CACHE)).catch(() => {}); return JSON.parse(legacy); }
  } catch { /* fall through to IndexedDB */ }
  try {
    const raw = await kv('readonly', s => s.get(CACHE));
    return typeof raw === 'string' ? JSON.parse(raw) : null;
  } catch { return null; }
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export function lookFromLibrary(raw: string | null): PublicLook | null {
  if (!raw) return null;
  try {
    const look = JSON.parse(raw)?.look;
    return look && typeof look.publishedAt === 'number' && look.keys && typeof look.keys === 'object' ? look : null;
  } catch {
    return null;
  }
}

/** Reads the shared library row without loading the database client. */
export async function fetchSharedLibraryRaw(timeoutMs: number): Promise<string | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/shared_library?id=eq.main&select=data`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      signal: ctrl.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ data: string }>;
    return rows[0]?.data ?? null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Writes the look into this device's storage. Returns true when anything changed.
 * The first time a device receives a look, every key takes it (a copy of what was there is kept);
 * after that, only the keys the visitor has not changed themselves.
 */
export async function applyLook(look: PublicLook): Promise<boolean> {
  // the record of applied values and the copy kept from before hold the whole look (megabytes):
  // they live in IndexedDB too; an older localStorage copy is moved
  const fromStore = async (key: string) => {
    const legacy = read(key);
    if (legacy !== null) { try { localStorage.removeItem(key); } catch { /* ignore */ } await kv('readwrite', st => st.put(legacy, key)).catch(() => {}); return legacy; }
    const raw = await kv('readonly', st => st.get(key)).catch(() => null);
    return typeof raw === 'string' ? raw : null;
  };
  void fromStore(BEFORE); // moves an older copy out of localStorage
  let applied: Record<string, string | null> | null = null;
  try {
    applied = JSON.parse((await fromStore(APPLIED)) || 'null');
  } catch {
    applied = null;
  }
  const first = !applied;
  const record: Record<string, string | null> = { ...(applied || {}) };
  if (first) {
    const before: Record<string, string | null> = {};
    for (const key of LOOK_KEYS) before[key] = read(key);
    await kv('readwrite', st => st.put(JSON.stringify(before), BEFORE)).catch(() => { /* no copy kept: carry on */ });
  }
  let changed = false;
  for (const key of LOOK_KEYS) {
    if (!(key in look.keys)) continue;
    const next = look.keys[key];
    const current = read(key);
    const followsAdmin = first || current === (record[key] ?? null) || current === null;
    if (!followsAdmin || current === next) {
      if (followsAdmin) record[key] = next;
      continue;
    }
    try {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, next);
      record[key] = next;
      changed = true;
    } catch {
      /* storage full: this key keeps its value */
    }
  }
  await kv('readwrite', st => st.put(JSON.stringify(record), APPLIED)).catch(() => {});
  return changed;
}

/**
 * Runs before the app is imported: wears the cached look at once, and on a device that has none yet,
 * waits briefly for the published one so the very first visit already wears the admin's look.
 * A newer look found later is written to storage and worn on the next open.
 */
export async function bootPublicLook(): Promise<void> {
  const cached = await readCachedLook();
  if (cached) await applyLook(cached).catch(() => false);

  const refresh = async (timeoutMs: number) => {
    const look = lookFromLibrary(await fetchSharedLibraryRaw(timeoutMs));
    if (!look || look.publishedAt === cached?.publishedAt) return false;
    await kv('readwrite', s => s.put(JSON.stringify(look), CACHE)).catch(() => { /* not cached: applied this time only */ });
    return applyLook(look);
  };

  if (!cached) {
    await refresh(3500).catch(() => false);
    return;
  }
  void refresh(8000)
    .then((changed) => {
      if (changed) window.dispatchEvent(new Event(LOOK_PENDING_EVENT));
    })
    .catch(() => {});
}
