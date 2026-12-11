import {
  AppState,
  CommunitySticker,
  CustomDuaItem,
  ProjectPlan,
  StickerCategory,
} from '../types';
import { LibraryDhikrItem, LibraryVerseItem } from '../data/libraryData';

export type RaqimPhotoCategory = 'background' | 'frame' | 'sticker';

export interface SyncedPhotoAsset {
  id: string;
  name: string;
  category: RaqimPhotoCategory;
  stickerCategory?: StickerCategory;
  dataUrl: string;
  mimeType: string;
  addedAt: number;
}

export interface RaqimSyncedDatasetBundle {
  duas: CustomDuaItem[];
  dhikr: LibraryDhikrItem[];
  verses: LibraryVerseItem[];
  projects: ProjectPlan[];
  photos: SyncedPhotoAsset[];
  customState: Partial<AppState> | null;
}

const DB_NAME = 'raqim_data_v1';
const DB_VERSION = 1;
const STORE_DATASETS = 'datasets';
const STORE_PHOTOS = 'photos';

export type DatasetKey = 'duas' | 'dhikr' | 'verses' | 'projects' | 'customState' | 'studioSky';

function openRaqimDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DATASETS)) {
        db.createObjectStore(STORE_DATASETS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open raqim_data_v1'));
  });
}

export async function saveRaqimDataset<T>(key: DatasetKey, value: T): Promise<void> {
  const db = await openRaqimDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DATASETS, 'readwrite');
    tx.objectStore(STORE_DATASETS).put({ key, value, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getRaqimDataset<T>(key: DatasetKey): Promise<T | null> {
  try {
    const db = await openRaqimDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readonly');
      const req = tx.objectStore(STORE_DATASETS).get(key);
      req.onsuccess = () => {
        const rec = req.result as { key: string; value: T } | undefined;
        resolve(rec ? rec.value : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getSyncedPhotos(): Promise<SyncedPhotoAsset[]> {
  try {
    const db = await openRaqimDb();
    return await new Promise<SyncedPhotoAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => {
        const rows = (req.result as SyncedPhotoAsset[]) || [];
        rows.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveSyncedPhotos(photos: SyncedPhotoAsset[]): Promise<void> {
  const db = await openRaqimDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    const store = tx.objectStore(STORE_PHOTOS);
    for (const item of photos) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteSyncedPhoto(id: string): Promise<void> {
  const db = await openRaqimDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllRaqimSyncedData(): Promise<void> {
  const db = await openRaqimDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_DATASETS, STORE_PHOTOS], 'readwrite');
    tx.objectStore(STORE_DATASETS).clear();
    tx.objectStore(STORE_PHOTOS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadRaqimSyncedData(): Promise<RaqimSyncedDatasetBundle> {
  const [duas, dhikr, verses, projects, customState, photos] = await Promise.all([
    getRaqimDataset<CustomDuaItem[]>('duas'),
    getRaqimDataset<LibraryDhikrItem[]>('dhikr'),
    getRaqimDataset<LibraryVerseItem[]>('verses'),
    getRaqimDataset<ProjectPlan[]>('projects'),
    getRaqimDataset<Partial<AppState>>('customState'),
    getSyncedPhotos(),
  ]);

  return {
    duas: Array.isArray(duas) ? duas : [],
    dhikr: Array.isArray(dhikr) ? dhikr : [],
    verses: Array.isArray(verses) ? verses : [],
    projects: Array.isArray(projects) ? projects : [],
    photos: Array.isArray(photos) ? photos : [],
    customState: customState && typeof customState === 'object' ? customState : null,
  };
}

// ── Flexible CSV / TXT / JSON Parsers ──
function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM
  const firstLine = text.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delim =
    tabCount >= commaCount && tabCount >= semiCount && tabCount > 0
      ? '\t'
      : semiCount > commaCount
      ? ';'
      : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function normalizeHeader(h: string): string {
  return h
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseArabicOrLatinInt(val: string | undefined, fallback = 1): number {
  if (!val) return fallback;
  const arNums = '٠١٢٣٤٥٦٧٨٩';
  const normalized = val.replace(/[٠-٩]/g, (d) => String(arNums.indexOf(d)));
  const m = normalized.match(/\d+/);
  return m ? Math.max(1, parseInt(m[0], 10)) : fallback;
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  existing.forEach((item) => map.set(item.id, item));
  incoming.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

export interface DataImportSummary {
  filesProcessed: number;
  duasAdded: number;
  dhikrAdded: number;
  versesAdded: number;
  projectsAdded: number;
  stateMerged: boolean;
  bundle: RaqimSyncedDatasetBundle;
}

export async function importLocalDataFiles(
  fileList: FileList | File[]
): Promise<DataImportSummary> {
  const files = Array.from(fileList);
  const current = await loadRaqimSyncedData();

  let duas = [...current.duas];
  let dhikr = [...current.dhikr];
  let verses = [...current.verses];
  let projects = [...current.projects];
  let customState: Partial<AppState> | null = current.customState ? { ...current.customState } : null;

  let duasAdded = 0;
  let dhikrAdded = 0;
  let versesAdded = 0;
  let projectsAdded = 0;
  let stateMerged = false;
  let filesProcessed = 0;

  for (const file of files) {
    const lowerName = normalizeHeader(file.name);
    const isDataJs = lowerName.endsWith('.data.js');
    const isJson = lowerName.endsWith('.json') || isDataJs;
    const isCsv = lowerName.endsWith('.csv') || lowerName.endsWith('.tsv');
    const isTxt = lowerName.endsWith('.txt');
    if (!isJson && !isCsv && !isTxt) continue;

    filesProcessed++;
    let rawText = await file.text();
    const todayIso = new Date().toISOString().split('T')[0];

    if (isDataJs) {
      const assignIdx = rawText.indexOf('=');
      const semiIdx = rawText.lastIndexOf(';');
      if (assignIdx >= 0) {
        const sliced = rawText
          .slice(assignIdx + 1, semiIdx > assignIdx ? semiIdx : undefined)
          .trim();
        // Handle "window.RAQIM_SECTIONS = window.RAQIM_SECTIONS || {}; window.RAQIM_SECTIONS.duas = [...]"
        const secMatch = rawText.match(
          /window\.RAQIM_SECTIONS\.([a-zA-Z0-9_]+)\s*=\s*([\s\S]+?);\s*$/
        );
        if (secMatch) {
          const secKey = secMatch[1];
          const secJson = secMatch[2].trim();
          rawText = JSON.stringify({ [secKey]: JSON.parse(secJson) });
        } else {
          rawText = sliced;
        }
      }
    }

    if (isJson) {
      try {
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) {
          const newDuas: CustomDuaItem[] = [];
          const newDhikr: LibraryDhikrItem[] = [];
          const newVerses: LibraryVerseItem[] = [];
          const newProjects: ProjectPlan[] = [];

          parsed.forEach((item: any, idx: number) => {
            if (!item || typeof item !== 'object') return;
            if (Array.isArray(item.tasks) && item.name) {
              newProjects.push({
                ...item,
                id: String(item.id || `imp_proj_${Date.now()}_${idx}`),
              });
            } else if ('surahRef' in item || 'groupNumber' in item) {
              const gNum = Number(item.groupNumber) || 1;
              newVerses.push({
                id: String(item.id || `imp_verse_${Date.now()}_${idx}`),
                groupNumber: gNum,
                groupLabel: String(item.groupLabel || `مجموعة ${gNum}`),
                text: String(item.text || ''),
                surahRef: String(item.surahRef || ''),
              });
            } else if ('shortTitle' in item || 'defaultRepeat' in item) {
              newDhikr.push({
                id: String(item.id || `imp_dhikr_${Date.now()}_${idx}`),
                shortTitle: String(item.shortTitle || item.title || 'ذكر'),
                text: String(item.text || ''),
                defaultRepeat: Number(item.defaultRepeat || item.target || 100),
              });
            } else if (item.text || item.title) {
              newDuas.push({
                id: String(item.id || `imp_dua_${Date.now()}_${idx}`),
                title: String(item.title || 'دعاء'),
                text: String(item.text || item.title || ''),
                addedBy: 'مزامنة المالك',
                addedAt: String(item.addedAt || todayIso),
                category: String(item.category || 'أدعية عامة'),
                reciteCount: Number(item.reciteCount || 0),
                isFavorite: Boolean(item.isFavorite),
              });
            }
          });

          duas = mergeById(duas, newDuas);
          dhikr = mergeById(dhikr, newDhikr);
          verses = mergeById(verses, newVerses);
          projects = mergeById(projects, newProjects);
          duasAdded += newDuas.length;
          dhikrAdded += newDhikr.length;
          versesAdded += newVerses.length;
          projectsAdded += newProjects.length;
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.customDuas)) {
            duas = mergeById(duas, parsed.customDuas);
            duasAdded += parsed.customDuas.length;
          }
          if (Array.isArray(parsed.duas)) {
            duas = mergeById(duas, parsed.duas);
            duasAdded += parsed.duas.length;
          }
          if (Array.isArray(parsed.customLibraryDhikr)) {
            dhikr = mergeById(dhikr, parsed.customLibraryDhikr);
            dhikrAdded += parsed.customLibraryDhikr.length;
          }
          if (Array.isArray(parsed.awrad)) {
            dhikr = mergeById(dhikr, parsed.awrad);
            dhikrAdded += parsed.awrad.length;
          }
          if (Array.isArray(parsed.dhikr)) {
            dhikr = mergeById(dhikr, parsed.dhikr);
            dhikrAdded += parsed.dhikr.length;
          }
          if (Array.isArray(parsed.customLibraryVerses)) {
            verses = mergeById(verses, parsed.customLibraryVerses);
            versesAdded += parsed.customLibraryVerses.length;
          }
          if (Array.isArray(parsed.ayat)) {
            verses = mergeById(verses, parsed.ayat);
            versesAdded += parsed.ayat.length;
          }
          if (Array.isArray(parsed.verses)) {
            verses = mergeById(verses, parsed.verses);
            versesAdded += parsed.verses.length;
          }
          if (Array.isArray(parsed.projects)) {
            projects = mergeById(projects, parsed.projects);
            projectsAdded += parsed.projects.length;
          }
          if (Array.isArray(parsed.misbahas)) {
            customState = { ...(customState || {}), misbahas: parsed.misbahas };
            stateMerged = true;
          }
          if (Array.isArray(parsed.sessions)) {
            customState = { ...(customState || {}), sessions: parsed.sessions };
            stateMerged = true;
          }
          if (parsed.preferences && typeof parsed.preferences === 'object') {
            customState = { ...(customState || {}), ...parsed.preferences };
            stateMerged = true;
          }
          // Capture sanitized AppState fields if full planner JSON was imported
          if ('logs' in parsed || 'sessions' in parsed || 'misbahas' in parsed || 'ribbon' in parsed) {
            const cleanState = { ...parsed };
            delete cleanState.userEmail;
            if (cleanState.questionnaire) delete cleanState.questionnaire.email;
            customState = { ...(customState || {}), ...cleanState };
            stateMerged = true;
          }
        }
      } catch {
        // Ignore malformed JSON file
      }
      continue;
    }

    if (isCsv) {
      const rows = parseCsvRows(rawText);
      if (rows.length === 0) continue;

      const rawHeaders = rows[0];
      const headers = rawHeaders.map(normalizeHeader);

      const hasHeaderRow = headers.some((h) =>
        [
          'ايه',
          'ايات',
          'سور',
          'مجموع',
          'ذكر',
          'اذكار',
          'ورد',
          'اوراد',
          'دعاء',
          'ادعيه',
          'نص',
          'صيغ',
          'متن',
          'تكرار',
          'عدد',
          'مرجع',
          'تصنيف',
          'عنوان',
          'اسم',
          'مختصر',
          'title',
          'short',
          'text',
          'content',
          'verse',
          'ayah',
          'surah',
          'dhikr',
          'wird',
          'awrad',
          'dua',
          'group',
          'repeat',
          'target',
          'count',
          'category',
        ].some((kw) => h.includes(kw))
      );

      const dataRows = hasHeaderRow ? rows.slice(1) : rows;
      const findCol = (keywords: string[], excludeIndices: number[] = []) =>
        headers.findIndex(
          (h, idx) => !excludeIndices.includes(idx) && keywords.some((kw) => h.includes(kw))
        );

      const longestTextCol = (excludeIndices: number[] = []): number => {
        const sample = dataRows.slice(0, 8);
        const colCount = Math.max(0, ...sample.map((r) => r.length));
        let bestCol = -1;
        let bestAvg = -1;
        for (let c = 0; c < colCount; c++) {
          if (excludeIndices.includes(c)) continue;
          const vals = sample.map((r) => (r[c] || '').trim()).filter(Boolean);
          if (vals.length === 0) continue;
          const allNumeric = vals.every((v) => /^[٠-٩\d\s.,-]+$/.test(v));
          if (allNumeric) continue;
          const avg = vals.reduce((sum, v) => sum + v.length, 0) / vals.length;
          if (avg > bestAvg) {
            bestAvg = avg;
            bestCol = c;
          }
        }
        return bestCol;
      };

      const numericCol = (excludeIndices: number[] = []): number => {
        const sample = dataRows.slice(0, 8);
        const colCount = Math.max(0, ...sample.map((r) => r.length));
        for (let c = 0; c < colCount; c++) {
          if (excludeIndices.includes(c)) continue;
          const vals = sample.map((r) => (r[c] || '').trim()).filter(Boolean);
          if (vals.length > 0 && vals.every((v) => /^[٠-٩\d]+$/.test(v))) {
            return c;
          }
        }
        return -1;
      };

      const looksLikeVerses =
        lowerName.includes('ايات') ||
        lowerName.includes('ayat') ||
        lowerName.includes('verse') ||
        lowerName.includes('ayah') ||
        headers.some((h) => h.includes('ايه') || h.includes('ايات') || h.includes('سور'));

      const looksLikeDhikr =
        lowerName.includes('ورد') ||
        lowerName.includes('اوراد') ||
        lowerName.includes('ذكر') ||
        lowerName.includes('اذكار') ||
        lowerName.includes('dhikr') ||
        lowerName.includes('wird') ||
        lowerName.includes('awrad') ||
        headers.some(
          (h) =>
            h.includes('ذكر') ||
            h.includes('اذكار') ||
            h.includes('ورد') ||
            h.includes('اوراد') ||
            h.includes('تكرار')
        );

      if (looksLikeVerses) {
        const idxGroup = hasHeaderRow ? findCol(['مجموع', 'فئ', 'group', 'رقم']) : 0;
        let idxText = hasHeaderRow
          ? findCol(['نص', 'ايه', 'متن', 'صيغ', 'text', 'ayah', 'verse'])
          : -1;
        if (idxText < 0) {
          idxText = longestTextCol(idxGroup >= 0 ? [idxGroup] : []);
        }
        if (idxText < 0) idxText = 1;
        const idxRef = hasHeaderRow
          ? findCol(['سور', 'مرجع', 'موضع', 'surah', 'ref'], [idxText, idxGroup])
          : 2;

        const imported: LibraryVerseItem[] = [];
        dataRows.forEach((cols, rIdx) => {
          const textVal = (cols[idxText] || '').trim();
          if (!textVal) return;
          const groupRaw = idxGroup >= 0 ? cols[idxGroup] : cols[0];
          const gNum = parseArabicOrLatinInt(groupRaw, 1);
          const surahRef =
            (idxRef >= 0 ? cols[idxRef] : cols[2]) ||
            (groupRaw && !/^[٠-٩\d]+$/.test(groupRaw.trim()) ? groupRaw : `مجموعة ${gNum}`);

          imported.push({
            id: `csv_verse_${file.name}_${rIdx}_${textVal.slice(0, 12)}`,
            groupNumber: gNum,
            groupLabel: `مجموعة ${gNum}`,
            text: textVal.replace(/^﴿|﴾$/g, '').trim(),
            surahRef: surahRef.trim(),
          });
        });

        verses = mergeById(verses, imported);
        versesAdded += imported.length;
      } else if (looksLikeDhikr) {
        const idxRepeatHeader = hasHeaderRow
          ? findCol(['تكرار', 'عدد', 'هدف', 'repeat', 'target', 'count'])
          : -1;
        const idxRepeat =
          idxRepeatHeader >= 0 ? idxRepeatHeader : numericCol();

        let idxTitle = hasHeaderRow
          ? findCol(['مختصر', 'عنوان', 'اسم', 'شارت', 'short', 'title'], [idxRepeat])
          : -1;
        let idxText = hasHeaderRow
          ? findCol(
              ['نص', 'صيغ', 'متن', 'محتو', 'text', 'content'],
              [idxRepeat, idxTitle].filter((i) => i >= 0)
            )
          : -1;

        if (idxText < 0) {
          idxText = hasHeaderRow
            ? findCol(['ذكر', 'ورد', 'wird', 'dhikr'], [idxRepeat, idxTitle].filter((i) => i >= 0))
            : -1;
        }
        if (idxText < 0 || idxText === idxTitle) {
          idxText = longestTextCol([idxRepeat, idxTitle].filter((i) => i >= 0));
        }
        if (idxText < 0) idxText = 1 < rows[0].length ? 1 : 0;

        if (idxTitle < 0) {
          idxTitle = hasHeaderRow
            ? findCol(['ذكر', 'ورد', 'تصنيف', 'wird', 'dhikr'], [idxRepeat, idxText])
            : 0 !== idxText && 0 !== idxRepeat
            ? 0
            : -1;
        }

        const imported: LibraryDhikrItem[] = [];
        dataRows.forEach((cols, rIdx) => {
          const textVal = (cols[idxText] || cols[0] || '').trim();
          if (!textVal) return;
          const titleRaw = idxTitle >= 0 ? (cols[idxTitle] || '').trim() : '';
          const repVal = parseArabicOrLatinInt(
            idxRepeat >= 0 ? cols[idxRepeat] : cols[2],
            100
          );
          imported.push({
            id: `csv_dhikr_${file.name}_${rIdx}_${textVal.slice(0, 12)}`,
            shortTitle: (titleRaw || textVal).slice(0, 48),
            text: textVal,
            defaultRepeat: repVal,
          });
        });

        dhikr = mergeById(dhikr, imported);
        dhikrAdded += imported.length;
      } else {
        const idxTitle = hasHeaderRow ? findCol(['عنوان', 'اسم', 'دعاء', 'title']) : 0;
        const idxCat = hasHeaderRow
          ? findCol(['تصنيف', 'قسم', 'مجموع', 'category', 'group'], [idxTitle])
          : 1;
        let idxText = hasHeaderRow
          ? findCol(['نص', 'دعاء', 'محتو', 'text', 'content'], [idxTitle, idxCat])
          : -1;
        if (idxText < 0) {
          idxText = longestTextCol([idxTitle, idxCat].filter((i) => i >= 0));
        }

        const imported: CustomDuaItem[] = [];
        dataRows.forEach((cols, rIdx) => {
          const textVal =
            (idxText >= 0 ? cols[idxText] : cols[2] || cols[1] || cols[0]) || '';
          if (!textVal.trim()) return;
          const titleVal =
            (idxTitle >= 0 ? cols[idxTitle] : cols[0]) ||
            textVal.trim().slice(0, 36);
          const catVal = (idxCat >= 0 ? cols[idxCat] : '') || 'أدعية متزامنة';
          imported.push({
            id: `csv_dua_${file.name}_${rIdx}_${titleVal.slice(0, 12)}`,
            title: titleVal.trim(),
            text: textVal.trim(),
            category: catVal.trim(),
            addedBy: 'مزامنة المالك',
            addedAt: todayIso,
            reciteCount: 0,
          });
        });

        duas = mergeById(duas, imported);
        duasAdded += imported.length;
      }
      continue;
    }

    if (isTxt) {
      const txtLooksLikeVerses =
        lowerName.includes('ايات') ||
        lowerName.includes('ayat') ||
        lowerName.includes('verse') ||
        lowerName.includes('ayah');
      const txtLooksLikeDhikr =
        lowerName.includes('ورد') ||
        lowerName.includes('اوراد') ||
        lowerName.includes('ذكر') ||
        lowerName.includes('اذكار') ||
        lowerName.includes('wird') ||
        lowerName.includes('awrad') ||
        lowerName.includes('dhikr');

      if (txtLooksLikeVerses) {
        const lines = rawText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const imported: LibraryVerseItem[] = lines.map((line, idx) => {
          const parts = line.split(/\t|\|/).map((p) => p.trim());
          const textVal = (parts.length > 1 ? parts[1] : parts[0]).replace(/^﴿|﴾$/g, '');
          const refVal = parts[2] || (parts.length > 1 ? parts[0] : 'مجموعة 1');
          const gNum = parseArabicOrLatinInt(parts[0], 1);
          return {
            id: `txt_verse_${file.name}_${idx}`,
            groupNumber: gNum,
            groupLabel: `مجموعة ${gNum}`,
            text: textVal,
            surahRef: refVal,
          };
        });
        verses = mergeById(verses, imported);
        versesAdded += imported.length;
      } else if (txtLooksLikeDhikr) {
        const lines = rawText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const imported: LibraryDhikrItem[] = lines.map((line, idx) => {
          const parts = line.split(/\t|\|/).map((p) => p.trim());
          const titleVal = parts.length > 1 ? parts[0] : line.slice(0, 48);
          const textVal = parts.length > 1 ? parts[1] : line;
          const repVal = parseArabicOrLatinInt(parts[2], 100);
          return {
            id: `txt_dhikr_${file.name}_${idx}`,
            shortTitle: titleVal.slice(0, 48),
            text: textVal,
            defaultRepeat: repVal,
          };
        });
        dhikr = mergeById(dhikr, imported);
        dhikrAdded += imported.length;
      } else {
        const blocks = rawText
          .split(/\r?\n\s*\r?\n/)
          .map((b) => b.trim())
          .filter(Boolean);
        const imported: CustomDuaItem[] = blocks.map((block, idx) => {
          const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const title = lines.length > 1 ? lines[0].slice(0, 64) : `دعاء ${idx + 1}`;
          const text = lines.length > 1 ? lines.slice(1).join('\n') : lines[0];
          return {
            id: `txt_dua_${file.name}_${idx}`,
            title,
            text,
            category: file.name.replace(/\.txt$/i, '') || 'أدعية متزامنة',
            addedBy: 'مزامنة المالك',
            addedAt: todayIso,
            reciteCount: 0,
          };
        });
        duas = mergeById(duas, imported);
        duasAdded += imported.length;
      }
    }
  }

  await Promise.all([
    saveRaqimDataset('duas', duas),
    saveRaqimDataset('dhikr', dhikr),
    saveRaqimDataset('verses', verses),
    saveRaqimDataset('projects', projects),
    ...(customState ? [saveRaqimDataset('customState', customState)] : []),
  ]);

  const bundle: RaqimSyncedDatasetBundle = {
    duas,
    dhikr,
    verses,
    projects,
    photos: current.photos,
    customState,
  };

  return {
    filesProcessed,
    duasAdded,
    dhikrAdded,
    versesAdded,
    projectsAdded,
    stateMerged,
    bundle,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function optimizePhotoToDataUrl(file: File, category: RaqimPhotoCategory): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (
    file.type === 'image/svg+xml' ||
    file.name.toLowerCase().endsWith('.svg') ||
    file.size <= 2_500_000
  ) {
    return rawUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = category === 'sticker' ? 768 : 1440;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 1) * scale));
      const h = Math.max(1, Math.round((img.height || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const outMime =
        file.type && /^image\/(png|jpeg|webp)$/i.test(file.type)
          ? file.type
          : category === 'sticker'
          ? 'image/png'
          : 'image/jpeg';
      resolve(canvas.toDataURL(outMime, 0.92));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

export async function importLocalPhotoFiles(
  fileList: FileList | File[],
  category: RaqimPhotoCategory = 'sticker',
  stickerCategory: StickerCategory = 'reminders'
): Promise<{
  addedPhotos: SyncedPhotoAsset[];
  stickerItems: CommunitySticker[];
  allPhotos: SyncedPhotoAsset[];
}> {
  const files = Array.from(fileList);
  const supportedExt = /\.(png|jpe?g|webp|svg)$/i;
  const addedPhotos: SyncedPhotoAsset[] = [];
  const stickerItems: CommunitySticker[] = [];

  for (const file of files) {
    if (!file.type.startsWith('image/') && !supportedExt.test(file.name)) {
      continue;
    }
    const dataUrl = await optimizePhotoToDataUrl(file, category);
    const cleanName = file.name.replace(/\.[^.]+$/, '') || 'صورة';
    const safeSlug = cleanName
      .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    const id = `rphoto_${category}_${safeSlug}_${file.size}`;
    const asset: SyncedPhotoAsset = {
      id,
      name: cleanName,
      category,
      ...(category === 'sticker' ? { stickerCategory } : {}),
      dataUrl,
      mimeType: file.type || (category === 'sticker' ? 'image/png' : 'image/webp'),
      addedAt: Date.now(),
    };
    addedPhotos.push(asset);

    if (category === 'sticker') {
      stickerItems.push({
        id: `stk_idb_${id}`,
        title: cleanName || 'ملصق',
        category: stickerCategory,
        imageDataUrl: dataUrl,
        createdAt: asset.addedAt,
      });
    }
  }

  if (addedPhotos.length > 0) {
    await saveSyncedPhotos(addedPhotos);
  }
  const allPhotos = await getSyncedPhotos();
  return { addedPhotos, stickerItems, allPhotos };
}

export async function convertAllSyncedPhotosToStickers(
  stickerCategory: StickerCategory = 'reminders'
): Promise<SyncedPhotoAsset[]> {
  const photos = await getSyncedPhotos();
  const updated = photos.map((p) => ({
    ...p,
    category: 'sticker' as const,
    stickerCategory: p.stickerCategory || stickerCategory,
  }));
  if (updated.length > 0) {
    await saveSyncedPhotos(updated);
  }
  return updated;
}

export function exportLamaProfileJson(
  state: AppState,
  bundle: RaqimSyncedDatasetBundle
): { duasCount: number; awradCount: number; ayatCount: number } {
  const mergeUnique = <T extends { id: string }>(a: T[], b: T[]): T[] => {
    const map = new Map<string, T>();
    a.forEach((x) => map.set(x.id, x));
    b.forEach((x) => map.set(x.id, x));
    return Array.from(map.values());
  };

  const duas = mergeUnique(bundle.duas || [], state.customDuas || []);
  const awrad = mergeUnique(bundle.dhikr || [], state.customLibraryDhikr || []);
  const ayat = mergeUnique(bundle.verses || [], state.customLibraryVerses || []);
  const projects = mergeUnique(bundle.projects || [], state.projects || []);

  const payload = {
    profileName: 'ملف لمى',
    exportedAt: new Date().toISOString(),
    duas,
    awrad,
    ayat,
    projects,
    preferences: {
      userName: state.userName || 'لمى',
      theme: state.theme || 'light',
      soundEnabled: state.soundEnabled !== false,
      duaPreferences: state.duaPreferences,
      calendarPreferences: state.calendarPreferences,
      timeConfig: state.timeConfig,
      khatmaPlan: state.khatmaPlan,
      dhikrPlan: state.dhikrPlan,
      favoriteSurahs: state.favoriteSurahs || [],
      libraryFavoriteIds: state.libraryFavoriteIds || [],
      libraryDhikrTargets: state.libraryDhikrTargets || {},
      ribbon: state.ribbon || [],
      savedBookmark: state.savedBookmark,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ملف_لمى_آن.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { duasCount: duas.length, awradCount: awrad.length, ayatCount: ayat.length };
}
