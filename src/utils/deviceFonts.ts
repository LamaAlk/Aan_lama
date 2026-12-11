export interface DeviceFontEntry {
  id: string;
  family: string;
  label: string;
  cssValue: string;
  source: 'local-api' | 'uploaded' | 'system';
}

interface StoredUploadedFont {
  id: string;
  family: string;
  label: string;
  buffer: ArrayBuffer;
}

const DB_NAME = 'LAMA_DEVICE_FONTS_DB';
const STORE_NAME = 'uploaded_fonts';
const LOCAL_API_CACHE_KEY = 'LAMA_CACHED_LOCAL_FONTS_V1';

export const SYSTEM_DEVICE_FONTS: DeviceFontEntry[] = [
  { id: 'sys_tahoma', family: 'Tahoma', label: 'Tahoma', cssValue: "'Tahoma', sans-serif", source: 'system' },
  { id: 'sys_segoe', family: 'Segoe UI', label: 'Segoe UI', cssValue: "'Segoe UI', sans-serif", source: 'system' },
  { id: 'sys_arial', family: 'Arial', label: 'Arial', cssValue: "'Arial', sans-serif", source: 'system' },
  { id: 'sys_sf_arabic', family: 'SF Arabic', label: 'SF Arabic (Mac)', cssValue: "'SF Arabic', 'Geeza Pro', sans-serif", source: 'system' },
  { id: 'sys_geeza', family: 'Geeza Pro', label: 'Geeza Pro (Mac)', cssValue: "'Geeza Pro', serif", source: 'system' },
  { id: 'sys_trad_ar', family: 'Traditional Arabic', label: 'Traditional Arabic', cssValue: "'Traditional Arabic', serif", source: 'system' },
  { id: 'sys_simp_ar', family: 'Simplified Arabic', label: 'Simplified Arabic', cssValue: "'Simplified Arabic', sans-serif", source: 'system' },
  { id: 'sys_sakkal', family: 'Sakkal Majalla', label: 'Sakkal Majalla', cssValue: "'Sakkal Majalla', serif", source: 'system' },
  { id: 'sys_andalus', family: 'Andalus', label: 'Andalus', cssValue: "'Andalus', serif", source: 'system' },
  { id: 'sys_ar_type', family: 'Arabic Typesetting', label: 'Arabic Typesetting', cssValue: "'Arabic Typesetting', serif", source: 'system' },
  { id: 'sys_times', family: 'Times New Roman', label: 'Times New Roman', cssValue: "'Times New Roman', serif", source: 'system' },
  { id: 'sys_georgia', family: 'Georgia', label: 'Georgia', cssValue: "'Georgia', serif", source: 'system' },
];

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open font DB'));
  });
}

async function registerFontFace(family: string, buffer: ArrayBuffer): Promise<void> {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const face = new FontFace(family, buffer);
  const loaded = await face.load();
  document.fonts.add(loaded);
}

export async function loadSavedUploadedFonts(): Promise<DeviceFontEntry[]> {
  try {
    const db = await openFontDb();
    const rows = await new Promise<StoredUploadedFont[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredUploadedFont[]) || []);
      req.onerror = () => reject(req.error);
    });

    const entries: DeviceFontEntry[] = [];
    for (const row of rows) {
      try {
        await registerFontFace(row.family, row.buffer);
        entries.push({
          id: row.id,
          family: row.family,
          label: row.label,
          cssValue: `'${row.family}', sans-serif`,
          source: 'uploaded',
        });
      } catch {
        // skip corrupted font binary
      }
    }
    return entries;
  } catch {
    return [];
  }
}

export async function uploadDeviceFontFiles(files: FileList | File[]): Promise<DeviceFontEntry[]> {
  const arr = Array.from(files);
  const added: DeviceFontEntry[] = [];
  let db: IDBDatabase | null = null;
  try {
    db = await openFontDb();
  } catch {
    db = null;
  }

  for (const file of arr) {
    const rawName = file.name.replace(/\.(ttf|otf|woff2?|ttc)$/i, '').trim() || `DeviceFont_${Date.now()}`;
    const safeFamily = rawName.replace(/['"\\]/g, '').slice(0, 48) || `CustomFont_${Date.now()}`;
    const buffer = await file.arrayBuffer();

    await registerFontFace(safeFamily, buffer);
    const id = `up_${safeFamily}_${file.size}`;

    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({
          id,
          family: safeFamily,
          label: rawName,
          buffer,
        } as StoredUploadedFont);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }

    added.push({
      id,
      family: safeFamily,
      label: rawName,
      cssValue: `'${safeFamily}', sans-serif`,
      source: 'uploaded',
    });
  }
  return added;
}

export function getCachedLocalApiFonts(): DeviceFontEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_API_CACHE_KEY);
    if (!raw) return [];
    const families = JSON.parse(raw) as string[];
    return families.map((family) => ({
      id: `local_${family}`,
      family,
      label: family,
      cssValue: `'${family.replace(/'/g, '')}', sans-serif`,
      source: 'local-api' as const,
    }));
  } catch {
    return [];
  }
}

export async function queryBrowserLocalFonts(): Promise<{
  fonts: DeviceFontEntry[];
  supported: boolean;
  message?: string;
}> {
  const win = window as unknown as {
    queryLocalFonts?: () => Promise<Array<{ family: string }>>;
  };

  if (typeof win.queryLocalFonts !== 'function') {
    return {
      fonts: [],
      supported: false,
      message: 'متصفحك لا يدعم القراءة التلقائية؛ يمكنك رفع ملف خط (.ttf / .otf) أو اختيار خطوط النظام بالأسفل.',
    };
  }

  try {
    const rawList = await win.queryLocalFonts();
    const seen = new Set<string>();
    const families: string[] = [];
    for (const f of rawList) {
      const fam = (f.family || '').trim();
      if (fam && !seen.has(fam)) {
        seen.add(fam);
        families.push(fam);
      }
    }
    families.sort((a, b) => a.localeCompare(b));
    try {
      localStorage.setItem(LOCAL_API_CACHE_KEY, JSON.stringify(families.slice(0, 400)));
    } catch {
      // ignore cache limit
    }
    const entries: DeviceFontEntry[] = families.map((family) => ({
      id: `local_${family}`,
      family,
      label: family,
      cssValue: `'${family.replace(/'/g, '')}', sans-serif`,
      source: 'local-api',
    }));
    return {
      fonts: entries,
      supported: true,
      message: entries.length > 0 ? `تم جلب ${entries.length} خط من جهازك` : 'لم يتم السماح بقراءة الخطوط',
    };
  } catch {
    return {
      fonts: [],
      supported: false,
      message: 'تم تقييد القراءة المباشرة للخطوط؛ يمكنك رفع ملف خط (.ttf / .otf) من جهازك مباشرة.',
    };
  }
}
