import JSZip from 'jszip';
import { AppState, CommunitySticker } from '../types';
import { createEmptyTemplateState } from './sampleWeekData';
import { RaqimSyncedDatasetBundle } from './raqimIndexedDb';
import { CalendarSticker, loadCalendarStickers } from './stickerStorage';

export const DEFAULT_LOCAL_RAQIM_PATH = 'C:\\Users\\lamaa\\Desktop\\LAMALibrary\\RAQIM';

export interface MinimalFileWritable {
  write: (data: Blob | BufferSource | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface MinimalFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<MinimalFileWritable>;
}

export interface MinimalDirectoryHandle {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<MinimalDirectoryHandle | MinimalFileHandle>;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<MinimalDirectoryHandle>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<MinimalFileHandle>;
}

export interface ModularExportFile {
  path: string;
  content: string | Uint8Array;
}

function stripUnsafePathsFromString(input: string): string {
  return input
    .replace(/[A-Za-z]:\\[^\s"'<>]+/g, '')
    .replace(/\/Users\/[^\s"'<>]+/g, '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '');
}

function escapeJsonForHtmlScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r\n/g, '\n');
  if (/[",\n;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function collectActiveStylesCss(): string {
  const rules: string[] = [];
  if (typeof document !== 'undefined') {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const cssRules = sheet.cssRules;
        if (!cssRules) continue;
        for (const rule of Array.from(cssRules)) {
          rules.push(rule.cssText);
        }
      } catch {
        // Cross-origin font sheets are linked via <link>
      }
    }
  }
  return stripUnsafePathsFromString(rules.join('\n'));
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function dataUrlToBinary(
  dataUrl: string,
  preferredMime?: string
): { bytes: Uint8Array; ext: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = (preferredMime || match[1]).toLowerCase();
  const base64 = match[2];
  const ext = mime.includes('png')
    ? 'png'
    : mime.includes('webp')
    ? 'webp'
    : mime.includes('svg')
    ? 'svg'
    : mime.includes('gif')
    ? 'gif'
    : 'jpg';
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { bytes, ext };
}

function safeAssetFilename(name: string, idx: number, ext: string): string {
  const clean = (name || `asset_${idx + 1}`)
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return `${clean || `photo_${idx + 1}`}_${idx + 1}.${ext}`;
}

export function sanitizeAppStateForExport(state?: AppState): AppState {
  const base = createEmptyTemplateState();
  const safeTheme = state?.theme === 'dark' ? 'dark' : 'light';
  return {
    ...base,
    page: state?.page || base.page,
    savedBookmark: state?.savedBookmark,
    logs: state?.logs || {},
    theme: safeTheme,
    duaPreferences: state?.duaPreferences
      ? {
          ...base.duaPreferences,
          ...state.duaPreferences,
          selectedBackgrounds: (state.duaPreferences.selectedBackgrounds || []).filter(
            (token) =>
              !token.startsWith('image:data:') &&
              !/[A-Za-z]:\\/.test(token) &&
              !/\/Users\//i.test(token)
          ),
        }
      : base.duaPreferences,
    calendarPreferences: state?.calendarPreferences
      ? { ...state.calendarPreferences }
      : base.calendarPreferences,
  };
}

interface BuildModularParams {
  state: AppState;
  syncedBundle?: RaqimSyncedDatasetBundle;
  localLibraryStickers?: CommunitySticker[];
  calendarStickers?: CalendarSticker[];
  mode: 'editable_local' | 'github_active_only';
  localPath?: string;
}

/**
 * Builds the modular RAQIM structure strictly adhering to the decoupling rule:
 * - Main index.html carries ONLY runtime, layout/CSS, Calendar & Quran core.
 * - Duas, Awrad/Dhikr, and Ayat/Verses live in separate CSV files under DAta/.
 * - Photos/Stickers live in their original format under RaqimPhoto/.
 * - In github_active_only mode, copies only active/used CSV & image files into the GitHub ZIP.
 */
export function buildModularRaqimFiles(params: BuildModularParams): {
  files: ModularExportFile[];
  activeFileCount: number;
  activeMediaCount: number;
} {
  const {
    state,
    syncedBundle,
    localLibraryStickers = [],
    calendarStickers = [],
    mode,
    localPath = DEFAULT_LOCAL_RAQIM_PATH,
  } = params;

  const isGitHub = mode === 'github_active_only';

  // 1. Core runtime payload ONLY (Calendar & Quran)
  const quranLogs = state.logs || {};
  const quranSessions = (state.sessions || []).filter((s) => s.type === 'quran');
  const calendarPlans = (state.projects || []).map((p) => ({
    id: p.id,
    name: p.name,
    startDate: p.startDate,
    endDate: p.endDate,
    durationDays: p.durationDays,
    recurrence: p.recurrence,
    isActivated: p.isActivated,
    colorTheme: p.colorTheme,
  }));

  const coreCalendarQuranPayload = {
    appName: 'آن | Raqim',
    theme: state.theme === 'dark' ? 'dark' : 'light',
    quran: {
      currentPage: state.page || 1,
      savedBookmark: state.savedBookmark || null,
      loggedPagesCount: Object.keys(quranLogs).length,
      logs: quranLogs,
      sessions: quranSessions,
    },
    calendar: {
      preferences: state.calendarPreferences || {
        fontFamily: "'Alexandria', sans-serif",
        fontSize: 12,
        textDarkness: 0.7,
      },
      activePlans: calendarPlans,
      placedStickers: calendarStickers.map((st) => ({
        id: st.id,
        xPct: st.xPct,
        yPx: st.yPx,
        widthPx: st.widthPx,
        rotationDeg: st.rotationDeg,
        scope: st.scope,
        dateStr: st.dateStr,
        locked: st.locked,
        libraryStickerId: st.libraryStickerId,
      })),
    },
  };

  // 2. Separate CSV Files inside DAta/ (Duas, Awrad/Dhikr, Ayat, Projects)
  const duas =
    state.customDuas && state.customDuas.length > 0
      ? state.customDuas
      : syncedBundle?.duas || [];
  const awrad =
    state.customLibraryDhikr && state.customLibraryDhikr.length > 0
      ? state.customLibraryDhikr
      : syncedBundle?.dhikr || [];
  const ayat =
    state.customLibraryVerses && state.customLibraryVerses.length > 0
      ? state.customLibraryVerses
      : syncedBundle?.verses || [];
  const projects =
    state.projects && state.projects.length > 0
      ? state.projects
      : syncedBundle?.projects || [];

  const files: ModularExportFile[] = [];

  if (!isGitHub || duas.length > 0) {
    files.push({
      path: 'DAta/duas.csv',
      content: toCsvDocument(
        ['العنوان', 'التصنيف', 'النص', 'التكرار', 'المفضلة'],
        duas.map((d) => [d.title, d.category || 'أدعية عامة', d.text, d.reciteCount || 0, d.isFavorite ? 1 : 0])
      ),
    });
  }

  if (!isGitHub || awrad.length > 0) {
    files.push({
      path: 'DAta/awrad.csv',
      content: toCsvDocument(
        ['اسم الورد', 'نص الورد', 'التكرار'],
        awrad.map((w) => [w.shortTitle, w.text, w.defaultRepeat || 100])
      ),
    });
  }

  if (!isGitHub || ayat.length > 0) {
    files.push({
      path: 'DAta/ayat.csv',
      content: toCsvDocument(
        ['المجموعة', 'الآية', 'السورة'],
        ayat.map((v) => [v.groupNumber || 1, v.text, v.surahRef || v.groupLabel || ''])
      ),
    });
  }

  if (!isGitHub || projects.length > 0) {
    files.push({
      path: 'DAta/projects.csv',
      content: toCsvDocument(
        ['المعرف', 'اسم الخطة', 'التصنيف', 'التكرار', 'المدة', 'البداية', 'النهاية'],
        projects.map((p) => [
          p.id,
          p.name,
          p.projectCategory || 'khatma',
          p.recurrence,
          p.durationDays,
          p.startDate || '',
          p.endDate || '',
        ])
      ),
    });
  }

  // 3. Native Image Files in original format inside RaqimPhoto/
  const activeUrlSet = new Set<string>();
  const activeStickerIdSet = new Set<string>();
  calendarStickers.forEach((cs) => {
    if (cs.imageDataUrl) activeUrlSet.add(cs.imageDataUrl);
    if (cs.libraryStickerId) activeStickerIdSet.add(cs.libraryStickerId);
  });
  (state.duaPreferences?.selectedBackgrounds || []).forEach((tok) => {
    if (tok.startsWith('image:data:')) {
      activeUrlSet.add(tok.slice(6));
    }
  });
  localLibraryStickers.forEach((ls) => {
    if (ls.imageDataUrl) activeUrlSet.add(ls.imageDataUrl);
    activeStickerIdSet.add(ls.id);
  });

  const mediaRecords: Array<{
    id: string;
    title: string;
    category: string;
    file: string;
  }> = [];
  const writtenBinaryMap = new Map<string, string>();
  let mediaCounter = 0;

  const registerMediaAsset = (
    id: string,
    title: string,
    category: string,
    dataUrl: string,
    mimeType?: string
  ) => {
    if (!dataUrl) return;
    let relMediaPath = writtenBinaryMap.get(dataUrl);
    if (!relMediaPath) {
      const bin = dataUrlToBinary(dataUrl, mimeType);
      if (bin) {
        const fileName = safeAssetFilename(title || id, mediaCounter++, bin.ext);
        relMediaPath = `RaqimPhoto/${fileName}`;
        files.push({ path: relMediaPath, content: bin.bytes });
        writtenBinaryMap.set(dataUrl, relMediaPath);
      } else if (!isGitHub || (!/[A-Za-z]:\\/.test(dataUrl) && !/\/Users\//i.test(dataUrl))) {
        relMediaPath = dataUrl;
      }
    }
    if (relMediaPath) {
      mediaRecords.push({
        id,
        title: title || 'ملصق',
        category,
        file: relMediaPath.startsWith('RaqimPhoto/') ? `./${relMediaPath}` : relMediaPath,
      });
    }
  };

  calendarStickers.forEach((cs, idx) => {
    registerMediaAsset(cs.id, `ملصق مسطور ${idx + 1}`, cs.category || 'calendar', cs.imageDataUrl);
  });

  localLibraryStickers.forEach((ls) => {
    const isUsed = !isGitHub || activeStickerIdSet.has(ls.id) || activeUrlSet.has(ls.imageDataUrl);
    if (isUsed) {
      registerMediaAsset(ls.id, ls.title, ls.category, ls.imageDataUrl);
    }
  });

  (syncedBundle?.photos || []).forEach((ph) => {
    const isUsed = !isGitHub || activeUrlSet.has(ph.dataUrl) || ph.category === 'sticker';
    if (isUsed && !writtenBinaryMap.has(ph.dataUrl)) {
      registerMediaAsset(ph.id, ph.name, ph.stickerCategory || ph.category, ph.dataUrl, ph.mimeType);
    }
  });

  if (!isGitHub || mediaRecords.length > 0) {
    files.push({
      path: 'RaqimPhoto/manifest.json',
      content: JSON.stringify(mediaRecords, null, 2),
    });
  }

  // 4. Active CSS
  const activeCss = collectActiveStylesCss();
  files.push({
    path: 'styles.css',
    content: activeCss,
  });

  // 5. Clean Main index.html (runtime, styling, Calendar + Quran ONLY — reads DAta/*.csv & RaqimPhoto/)
  const localMetaHtml = isGitHub
    ? ''
    : `\n    <meta name="raqim-local-folder" content="${localPath}" />`;

  const localBannerHtml = isGitHub
    ? ''
    : `<div class="text-[11px] opacity-65 font-mono" dir="ltr">${localPath}</div>`;

  const cleanIndexHtml = `<!doctype html>
<html lang="ar" dir="rtl" class="${state.theme === 'dark' ? 'dark' : ''}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>آن | مسطور والقرآن</title>
    <meta name="description" content="آن — التشغيل والتنسيق ومسطور والقرآن مع القراءة المباشرة من ملفات CSV والصور" />${localMetaHtml}
    <link rel="manifest" href="./manifest.webmanifest" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&family=Amiri+Quran&family=Amiri:wght@400;700&family=IBM+Plex+Mono:wght@400;600;700&family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body class="bg-[#F4F4F6] text-[#1C1B22] dark:bg-[#141318] dark:text-[#F4F4F6] font-tajawal antialiased p-4 sm:p-6">
    <div class="max-w-5xl mx-auto space-y-5">
      <header class="rounded-2xl bg-white dark:bg-[#1D1C24] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-[#E6E2F0] dark:bg-[#2F2B3B] flex items-center justify-center font-bold font-alexandria">ر</div>
          <div>
            <h1 class="text-sm sm:text-base font-bold font-alexandria">آن — مسطور والقرآن</h1>
            ${localBannerHtml}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <nav id="raqim-nav" class="flex flex-wrap items-center gap-1.5 text-xs font-alexandria"></nav>
          <label class="h-8 px-3 rounded-xl bg-[#E4EFEA] text-[#283B33] text-[11px] font-alexandria font-bold flex items-center cursor-pointer">
            <span>قراءة مجلد RAQIM</span>
            <input id="raqim-local-picker" type="file" webkitdirectory directory multiple class="hidden" />
          </label>
        </div>
      </header>

      <main id="raqim-view" class="space-y-4"></main>
    </div>

    <!-- Core Runtime Data ONLY (Calendar & Quran) -->
    <script id="raqim-core-data" type="application/json">${escapeJsonForHtmlScript(coreCalendarQuranPayload)}</script>

    <script>
      (function () {
        var coreEl = document.getElementById('raqim-core-data');
        var core = coreEl ? JSON.parse(coreEl.textContent || '{}') : {};
        var sections = { duas: [], awrad: [], ayat: [], stickers: [] };
        var navEl = document.getElementById('raqim-nav');
        var viewEl = document.getElementById('raqim-view');
        var pickerEl = document.getElementById('raqim-local-picker');

        var tabs = [
          { id: 'calendar_quran', label: 'مسطور والقرآن' },
          { id: 'duas', label: 'الأدعية' },
          { id: 'awrad', label: 'الأوراد' },
          { id: 'ayat', label: 'الآيات' },
          { id: 'stickers', label: 'الستيكرات' }
        ];
        var activeTab = 'calendar_quran';

        function el(tag, cls, text) {
          var node = document.createElement(tag);
          if (cls) node.className = cls;
          if (text !== undefined && text !== null) node.textContent = String(text);
          return node;
        }

        function parseCsv(raw) {
          var text = (raw || '').replace(/^\uFEFF/, '');
          var rows = [], row = [], cell = '', inQ = false;
          for (var i = 0; i < text.length; i++) {
            var c = text[i], n = text[i + 1];
            if (inQ) {
              if (c === '"' && n === '"') { cell += '"'; i++; }
              else if (c === '"') { inQ = false; }
              else { cell += c; }
            } else if (c === '"') { inQ = true; }
            else if (c === ',') { row.push(cell.trim()); cell = ''; }
            else if (c === '\r' && n === '\n') { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; i++; }
            else if (c === '\n' || c === '\r') { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
            else { cell += c; }
          }
          if (cell || row.length) { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); }
          return rows;
        }

        function renderNav() {
          navEl.innerHTML = '';
          tabs.forEach(function (t) {
            var btn = el(
              'button',
              'h-8 px-3 rounded-xl cursor-pointer transition-opacity ' +
                (activeTab === t.id
                  ? 'bg-[#E6E2F0] dark:bg-[#3A354B] font-bold'
                  : 'bg-[#F4F4F6] dark:bg-[#282631] opacity-80'),
              t.label
            );
            btn.type = 'button';
            btn.onclick = function () {
              activeTab = t.id;
              renderNav();
              renderBody();
            };
            navEl.appendChild(btn);
          });
        }

        function renderBody() {
          viewEl.innerHTML = '';
          if (activeTab === 'calendar_quran') {
            var summary = el('section', 'grid grid-cols-1 sm:grid-cols-3 gap-3');
            var q = core.quran || {};
            var c = core.calendar || {};
            [
              { title: 'صفحة المصحف الحالية', val: (q.currentPage || 1) + ' / 604' },
              { title: 'الصفحات المسجلة', val: String(q.loggedPagesCount || 0) },
              { title: 'الخطط في مسطور', val: String((c.activePlans || []).length) }
            ].forEach(function (card) {
              var box = el('div', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-1');
              box.appendChild(el('div', 'text-xs opacity-70 font-alexandria', card.title));
              box.appendChild(el('div', 'text-xl font-bold font-mono', card.val));
              summary.appendChild(box);
            });
            viewEl.appendChild(summary);
            return;
          }

          if (activeTab === 'duas') {
            if (!sections.duas.length) {
              viewEl.appendChild(el('div', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-8 text-center text-xs opacity-70', 'لا توجد أدعية محملة بعد — ضع ملفات CSV داخل مجلد DAta'));
              return;
            }
            var grid = el('div', 'grid grid-cols-1 md:grid-cols-2 gap-3');
            sections.duas.forEach(function (d) {
              var card = el('article', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-2');
              card.appendChild(el('h3', 'text-xs font-bold font-alexandria', d.title));
              card.appendChild(el('p', 'text-sm leading-relaxed font-quran', d.text));
              grid.appendChild(card);
            });
            viewEl.appendChild(grid);
            return;
          }

          if (activeTab === 'awrad') {
            if (!sections.awrad.length) {
              viewEl.appendChild(el('div', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-8 text-center text-xs opacity-70', 'لا توجد أوراد محملة بعد — ضع ملف الورد CSV داخل مجلد DAta'));
              return;
            }
            var gridA = el('div', 'grid grid-cols-1 md:grid-cols-2 gap-3');
            sections.awrad.forEach(function (w) {
              var card = el('article', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-2');
              card.appendChild(el('div', 'text-xs font-bold font-alexandria', w.title + ' (' + w.repeat + ')'));
              card.appendChild(el('p', 'text-sm leading-relaxed', w.text));
              gridA.appendChild(card);
            });
            viewEl.appendChild(gridA);
            return;
          }

          if (activeTab === 'ayat') {
            if (!sections.ayat.length) {
              viewEl.appendChild(el('div', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-8 text-center text-xs opacity-70', 'لا توجد آيات محملة بعد — ضع ملف الآيات CSV داخل مجلد DAta'));
              return;
            }
            var gridV = el('div', 'grid grid-cols-1 md:grid-cols-2 gap-3');
            sections.ayat.forEach(function (v) {
              var card = el('article', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-2 text-center');
              card.appendChild(el('div', 'text-[11px] opacity-70 font-alexandria', v.ref));
              card.appendChild(el('p', 'text-2xl leading-[2.2] font-quran', '﴿' + v.text + '﴾'));
              gridV.appendChild(card);
            });
            viewEl.appendChild(gridV);
            return;
          }

          if (activeTab === 'stickers') {
            if (!sections.stickers.length) {
              viewEl.appendChild(el('div', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-8 text-center text-xs opacity-70', 'لا توجد صور محملة بعد — ضع الصور بصيغتها داخل مجلد RaqimPhoto'));
              return;
            }
            var gridS = el('div', 'grid grid-cols-3 sm:grid-cols-6 gap-3');
            sections.stickers.forEach(function (s) {
              var box = el('div', 'rounded-2xl bg-white dark:bg-[#1D1C24] p-2.5 flex flex-col items-center gap-1.5');
              var img = document.createElement('img');
              img.src = s.file;
              img.alt = s.title || 'sticker';
              img.className = 'w-16 h-16 object-contain';
              box.appendChild(img);
              box.appendChild(el('span', 'text-[10px] truncate max-w-full opacity-75', s.title || ''));
              gridS.appendChild(box);
            });
            viewEl.appendChild(gridS);
          }
        }

        function hydrateFromHttp() {
          if (location.protocol === 'file:') return;
          fetch('./DAta/duas.csv').then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
            if (!txt) return;
            sections.duas = parseCsv(txt).slice(1).map(function (c) {
              return { title: c[0] || '', category: c[1] || '', text: c[2] || '' };
            });
            renderBody();
          }).catch(function () {});

          fetch('./DAta/awrad.csv').then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
            if (!txt) return;
            sections.awrad = parseCsv(txt).slice(1).map(function (c) {
              return { title: c[0] || '', text: c[1] || '', repeat: c[2] || '100' };
            });
            renderBody();
          }).catch(function () {});

          fetch('./DAta/ayat.csv').then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
            if (!txt) return;
            sections.ayat = parseCsv(txt).slice(1).map(function (c) {
              return { group: c[0] || '1', text: c[1] || '', ref: c[2] || '' };
            });
            renderBody();
          }).catch(function () {});

          fetch('./RaqimPhoto/manifest.json').then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
            if (Array.isArray(list)) {
              sections.stickers = list;
              renderBody();
            }
          }).catch(function () {});
        }

        if (pickerEl) {
          pickerEl.addEventListener('change', function (e) {
            var files = Array.from(e.target.files || []);
            files.forEach(function (f) {
              var lower = f.name.toLowerCase();
              if (/\\.(png|jpe?g|webp|svg|gif)$/i.test(lower)) {
                var url = URL.createObjectURL(f);
                sections.stickers.push({ title: f.name.replace(/\\.[^.]+$/, ''), file: url });
                renderBody();
              } else if (lower.endsWith('.csv')) {
                f.text().then(function (txt) {
                  var rows = parseCsv(txt).slice(1);
                  if (lower.includes('ayat') || lower.includes('ايات')) {
                    sections.ayat = rows.map(function (c) { return { group: c[0] || '1', text: c[1] || '', ref: c[2] || '' }; });
                  } else if (lower.includes('awrad') || lower.includes('ورد')) {
                    sections.awrad = rows.map(function (c) { return { title: c[0] || '', text: c[1] || '', repeat: c[2] || '100' }; });
                  } else {
                    sections.duas = rows.map(function (c) { return { title: c[0] || '', category: c[1] || '', text: c[2] || '' }; });
                  }
                  renderBody();
                });
              }
            });
          });
        }

        renderNav();
        renderBody();
        hydrateFromHttp();
      })();
    </script>
  </body>
</html>
`;

  files.push({ path: 'index.html', content: cleanIndexHtml });

  return {
    files,
    activeFileCount: files.length,
    activeMediaCount: mediaRecords.length,
  };
}

/**
 * Packages ONLY active/used CSVs and native RaqimPhoto images into a sanitized,
 * ready-to-upload GitHub Pages ZIP archive (index.html at root + .nojekyll).
 */
export async function prepareForGitHubZip(
  state: AppState,
  syncedBundle?: RaqimSyncedDatasetBundle,
  localLibraryStickers: CommunitySticker[] = []
): Promise<{ fileCount: number; mediaCount: number }> {
  const calendarStickers = await loadCalendarStickers();
  const { files, activeFileCount, activeMediaCount } = buildModularRaqimFiles({
    state,
    syncedBundle,
    localLibraryStickers,
    calendarStickers,
    mode: 'github_active_only',
  });

  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.path, f.content);
  }

  const manifestJson = JSON.stringify(
    {
      name: 'آن | Raqim',
      short_name: 'آن',
      start_url: './',
      display: 'standalone',
      background_color: '#F4F4F6',
      theme_color: '#E6E2F0',
      lang: 'ar',
      dir: 'rtl',
    },
    null,
    2
  );

  const readmeMd = `# Raqim (آن) — GitHub Pages Package

Clean modular build prepared for GitHub Pages:
- \`index.html\` at repository root (runtime, styling, Calendar & Quran only)
- Separate CSV files in \`./DAta/\` (\`duas.csv\`, \`awrad.csv\`, \`ayat.csv\`)
- Active images preserved in their original format under \`./RaqimPhoto/\`
- Unused files, local filesystem paths, emails, and private tokens removed automatically
`;

  zip.file('manifest.webmanifest', manifestJson);
  zip.file('.nojekyll', '');
  zip.file('README.md', readmeMd);

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, 'raqim-github-pages.zip');
  return { fileCount: activeFileCount + 3, mediaCount: activeMediaCount };
}

function injectBootStateIntoStandaloneHtml(html: string, state: AppState): string {
  const bootTag = `<script id="raqim-boot-state" type="application/json">${escapeJsonForHtmlScript(state)}</script>`;
  const existingPattern = /<script\s+id=["']raqim-boot-state["'][^>]*>[\s\S]*?<\/script>/i;
  if (existingPattern.test(html)) {
    return html.replace(existingPattern, bootTag);
  }
  if (html.includes('</body>')) {
    return html.replace('</body>', `${bootTag}\n</body>`);
  }
  return `${html}\n${bootTag}`;
}

function captureSelfStandaloneHtml(state: AppState): string | null {
  if (typeof document === 'undefined') return null;
  const hasInlineBundle = Array.from(document.querySelectorAll('script')).some(
    (s) => !s.src && (s.textContent || '').length > 50_000
  );
  if (!hasInlineBundle) return null;
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const rootEl = clone.querySelector('#root');
  if (rootEl) rootEl.innerHTML = '';
  const serialized = `<!doctype html>\n${clone.outerHTML}`;
  return injectBootStateIntoStandaloneHtml(serialized, state);
}

/**
 * Downloads the complete, 100% self-contained standalone index.html containing
 * all HTML, CSS, JavaScript, and the user's current app state so it runs offline
 * in any browser without a server.
 */
export async function exportEditableMainHtml(
  state: AppState,
  syncedBundle?: RaqimSyncedDatasetBundle,
  localLibraryStickers: CommunitySticker[] = [],
  connectedDir?: MinimalDirectoryHandle | null
): Promise<{ wroteToDirectory: boolean }> {
  let standaloneHtml: string | null = null;

  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/standalone-html', { cache: 'no-store' });
      if (res.ok) {
        const raw = await res.text();
        if (raw.includes('id="root"')) {
          standaloneHtml = injectBootStateIntoStandaloneHtml(raw, state);
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (!standaloneHtml) {
    standaloneHtml = captureSelfStandaloneHtml(state);
  }

  if (standaloneHtml) {
    if (connectedDir) {
      await writeFilesToDirectoryHandle(connectedDir, [
        { path: 'index.html', content: standaloneHtml },
      ]);
      return { wroteToDirectory: true };
    }
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, 'index.html');
    return { wroteToDirectory: false };
  }

  const calendarStickers = await loadCalendarStickers();
  const { files } = buildModularRaqimFiles({
    state,
    syncedBundle,
    localLibraryStickers,
    calendarStickers,
    mode: 'editable_local',
    localPath: DEFAULT_LOCAL_RAQIM_PATH,
  });

  if (connectedDir) {
    await writeFilesToDirectoryHandle(connectedDir, files);
    return { wroteToDirectory: true };
  }

  const indexFile = files.find((f) => f.path === 'index.html');
  if (indexFile && typeof indexFile.content === 'string') {
    const blob = new Blob([indexFile.content], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, 'index.html');
  }
  return { wroteToDirectory: false };
}

/**
 * Exports the complete open, editable RAQIM folder (index.html + styles.css +
 * separate DAta/*.csv and native RaqimPhoto/* images) as a ready-to-extract ZIP.
 */
export async function exportEditableRaqimFolderZip(
  state: AppState,
  syncedBundle?: RaqimSyncedDatasetBundle,
  localLibraryStickers: CommunitySticker[] = []
): Promise<{ fileCount: number }> {
  const calendarStickers = await loadCalendarStickers();
  const { files } = buildModularRaqimFiles({
    state,
    syncedBundle,
    localLibraryStickers,
    calendarStickers,
    mode: 'editable_local',
    localPath: DEFAULT_LOCAL_RAQIM_PATH,
  });

  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.path, f.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, 'RAQIM-editable-folder.zip');
  return { fileCount: files.length };
}

export async function writeFilesToDirectoryHandle(
  rootDir: MinimalDirectoryHandle,
  files: ModularExportFile[]
): Promise<void> {
  for (const item of files) {
    const parts = item.path.split('/').filter(Boolean);
    let currentDir = rootDir;
    for (let i = 0; i < parts.length - 1; i++) {
      currentDir = await currentDir.getDirectoryHandle(parts[i], { create: true });
    }
    const fileName = parts[parts.length - 1];
    const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    if (typeof item.content === 'string') {
      await writable.write(item.content);
    } else {
      const copy = new Uint8Array(item.content.byteLength);
      copy.set(item.content);
      await writable.write(copy.buffer);
    }
    await writable.close();
  }
}

export async function collectFilesFromDirectoryHandle(
  dirHandle: MinimalDirectoryHandle
): Promise<{ dataFiles: File[]; photoFiles: File[] }> {
  const dataFiles: File[] = [];
  const photoFiles: File[] = [];

  async function walk(handle: MinimalDirectoryHandle, relPrefix: string): Promise<void> {
    for await (const entry of handle.values()) {
      if (entry.kind === 'directory') {
        await walk(entry, `${relPrefix}${entry.name}/`);
      } else {
        const file = await entry.getFile();
        const lower = file.name.toLowerCase();
        if (/\.(png|jpe?g|webp|svg|gif)$/i.test(lower)) {
          photoFiles.push(file);
        } else if (/\.(json|csv|tsv|txt|data\.js)$/i.test(lower)) {
          dataFiles.push(file);
        }
      }
    }
  }

  await walk(dirHandle, '');
  return { dataFiles, photoFiles };
}
