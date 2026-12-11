/**
 * «شكل المكتب العام»: what the admin's desk looks like (materials, colours, lighting, lamps, sky,
 * camera, board and pen style) is published with the shared library, and every visitor's device
 * wears it.
 *
 * Most of the look lives in this browser's storage and is read once when the modules load, so the
 * published look is written into storage BEFORE the app is imported (see main.tsx). This file is
 * imported first and therefore has no dependencies: it talks to the database over plain REST.
 *
 * A key follows the admin while the visitor has not changed it themselves: the value last applied
 * is remembered, and a key whose value differs from it was changed on this device and is kept.
 * The admin's devices receive it the same way, so her phone wears what her laptop published; a key
 * she changes on a device is kept there and published from it.
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../cloudConfig';

/** Storage keys that make up the look of the desk. Content (notes, plans, pages) is never here. */
export const LOOK_KEYS = [
  'raqim_parts_v1', // materials, colours, textures, window light, studio sky, lamps on/off
  'raqim.custom.materials.v2', // uploaded materials
  'RAQIM_MATERIAL_ROWS_V1',
  'RAQIM_SURFACE_FX_V1',
  'RAQIM_BOARD_STYLE_V1',
  'RAQIM_AMBIENT_V1',
  'RAQIM_AMBIENT_AMT_V1',
  'raqim_lighting_v1', // scene lamps
  'raqim_lighting_v1_presets',
  'raqim_lighting_v1_active',
  'RAQIM_VIEW_PERSPECTIVE_V1',
  'raqim.webgl.positions.v2',
  'raqim.webgl.camera-stations.v1',
  'raqim.webgl.focal-length',
  'raqim.book.design.v1',
  'raqim.default.font',
  'raqim.decoration.fonts',
  'raqim.board.ink',
  'raqim.board.layout',
  'RAQIM_PEN_KIND_V1',
  'raqim.desk.hidden.v1',
  'RAQIM_UI_RULES_V1', // who sees which button, panel and tool («وضع تحرير الأدوات»)
] as const;

/** The panorama the admin imported for the studio sky, made small enough to publish. */
export interface PublicSky {
  id: string;
  width: number;
  height: number;
  /** base64 of RGB half floats, row by row */
  rgb16: string;
}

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
  sky?: PublicSky | null;
  state?: PublicLookState;
}

const CACHE = 'RAQIM_PUBLIC_LOOK_V1';
const APPLIED = 'RAQIM_PUBLIC_LOOK_APPLIED_V1';
const BEFORE = 'RAQIM_LOOK_BEFORE_PUBLIC_V1';
/** Set when a new look was written into storage after the app had started (picked up on next open). */
export const LOOK_PENDING_EVENT = 'raqim:public-look-pending';

/** The published look is several megabytes: its cached copy lives in IndexedDB, not localStorage.
 *  In localStorage it alone filled the 5 MB quota, after which no save of the app state succeeded. */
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

// ── half floats (the sky is published at half precision to keep it small) ──
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
export function toHalf(value: number): number {
  f32[0] = value;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  const exp = ((x >>> 23) & 0xff) - 127 + 15;
  const mant = x & 0x7fffff;
  if (exp <= 0) return sign;
  if (exp >= 31) return sign | 0x7bff;
  return sign | (exp << 10) | (mant >>> 13);
}
function fromHalf(h: number): number {
  const exp = (h >>> 10) & 0x1f;
  const mant = h & 0x3ff;
  const sign = h & 0x8000 ? -1 : 1;
  if (exp === 0) return sign * mant * 2 ** -24;
  if (exp === 31) return sign * 65504;
  return sign * (1 + mant / 1024) * 2 ** (exp - 15);
}

async function storeSky(sky: PublicSky) {
  const bytes = Uint8Array.from(atob(sky.rgb16), (c) => c.charCodeAt(0));
  const halves = new Uint16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
  const data = new Float32Array(sky.width * sky.height * 4);
  for (let p = 0, h = 0; p < data.length; p += 4, h += 3) {
    data[p] = fromHalf(halves[h]);
    data[p + 1] = fromHalf(halves[h + 1]);
    data[p + 2] = fromHalf(halves[h + 2]);
    data[p + 3] = 1;
  }
  const { saveRaqimDataset } = await import('../utils/raqimIndexedDb');
  await saveRaqimDataset('studioSky', { id: sky.id, width: sky.width, height: sky.height, data });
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
  // The admin's storage already went through the one-time cleanup; don't let it trim her look here.
  try {
    localStorage.setItem('RAQIM_CLEANUP_V3', '1');
  } catch {
    /* ignore */
  }
  await kv('readwrite', st => st.put(JSON.stringify(record), APPLIED)).catch(() => {});
  if (look.sky) {
    try {
      const { getRaqimDataset } = await import('../utils/raqimIndexedDb');
      const have = await getRaqimDataset<{ id: string }>('studioSky');
      if (have?.id !== look.sky.id) {
        await storeSky(look.sky);
        changed = true;
      }
    } catch {
      /* the sky falls back to the built-in one */
    }
  }
  return changed;
}

/**
 * Runs before the app is imported: wears the cached look at once, and on a device that has none yet,
 * waits briefly for the published one so the very first visit already looks like the admin's desk.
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
