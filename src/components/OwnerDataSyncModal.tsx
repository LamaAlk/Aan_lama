import React, { useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileText,
  FolderOpen,
  FolderSync,
  ImagePlus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppState, CommunitySticker, StickerCategory } from '../types';
import {
  clearAllRaqimSyncedData,
  convertAllSyncedPhotosToStickers,
  deleteSyncedPhoto,
  exportLamaProfileJson,
  importLocalDataFiles,
  importLocalPhotoFiles,
  loadRaqimSyncedData,
  RaqimPhotoCategory,
  RaqimSyncedDatasetBundle,
  saveRaqimDataset,
  SyncedPhotoAsset,
} from '../utils/raqimIndexedDb';
import {
  collectFilesFromDirectoryHandle,
  DEFAULT_LOCAL_RAQIM_PATH,
  MinimalDirectoryHandle,
} from '../utils/exportTools';

interface OwnerDataSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  localLibraryStickers: CommunitySticker[];
  syncedBundle: RaqimSyncedDatasetBundle;
  onBundleSynced: (bundle: RaqimSyncedDatasetBundle, newStickers?: CommunitySticker[]) => void;
  connectedDir: MinimalDirectoryHandle | null;
  onDirectoryConnected: (dir: MinimalDirectoryHandle | null) => void;
}

export const OwnerDataSyncModal: React.FC<OwnerDataSyncModalProps> = ({
  isOpen,
  onClose,
  state,
  localLibraryStickers,
  syncedBundle,
  onBundleSynced,
  connectedDir,
  onDirectoryConnected,
}) => {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [photoCategory, setPhotoCategory] = useState<RaqimPhotoCategory>('sticker');
  const [stickerCategory, setStickerCategory] = useState<StickerCategory>('reminders');

  const raqimFolderInputRef = useRef<HTMLInputElement | null>(null);
  const dataFolderInputRef = useRef<HTMLInputElement | null>(null);
  const dataFilesInputRef = useRef<HTMLInputElement | null>(null);
  const photoFolderInputRef = useRef<HTMLInputElement | null>(null);
  const photoFilesInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleDataImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await importLocalDataFiles(files);
      onBundleSynced(res.bundle);
      setStatusMsg(
        `تمت المزامنة: ${res.versesAdded} آية إلى مكتبة الآيات، ${res.dhikrAdded} ورد إلى مكتبة الأوراد، ${res.duasAdded} دعاء، ${res.projectsAdded} خطة`
      );
    } catch {
      setStatusMsg('تعذرت قراءة بعض ملفات البيانات');
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const { addedPhotos, stickerItems } = await importLocalPhotoFiles(
        files,
        photoCategory,
        stickerCategory
      );
      const updated = await loadRaqimSyncedData();
      onBundleSynced(updated, stickerItems);
      setStatusMsg(
        photoCategory === 'sticker'
          ? `تمت إضافة ${addedPhotos.length} صورة إلى مكتبة الستيكرات و IndexedDB`
          : `تمت مزامنة ${addedPhotos.length} صورة إلى IndexedDB`
      );
    } catch {
      setStatusMsg('تعذر استيراد الصور');
    } finally {
      setBusy(false);
    }
  };

  const handleConvertPhotosToStickers = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await convertAllSyncedPhotosToStickers(stickerCategory);
      const updated = await loadRaqimSyncedData();
      onBundleSynced(updated);
      setStatusMsg('تم نقل جميع الصور المتزامنة إلى مكتبة الستيكرات');
    } catch {
      setStatusMsg('تعذر تحويل الصور');
    } finally {
      setBusy(false);
    }
  };

  const handleImportWholeRaqimFiles = async (files: FileList | File[] | null) => {
    if (!files) return;
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const dataFiles = arr.filter((f) => /\.(json|csv|tsv|txt|data\.js)$/i.test(f.name));
      const photoFiles = arr.filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f.name));
      let dataMsg = '';
      if (dataFiles.length > 0) {
        const res = await importLocalDataFiles(dataFiles);
        dataMsg = `${res.versesAdded} آية، ${res.dhikrAdded} ورد، ${res.duasAdded} دعاء`;
      }
      let newStickers: CommunitySticker[] = [];
      if (photoFiles.length > 0) {
        const pRes = await importLocalPhotoFiles(photoFiles, 'sticker', stickerCategory);
        newStickers = pRes.stickerItems;
      }
      const updated = await loadRaqimSyncedData();
      onBundleSynced(updated, newStickers);
      setStatusMsg(
        `تمت مزامنة مجلد RAQIM: ${dataMsg || 'بدون نصوص جديدة'} + ${newStickers.length} ستيكر`
      );
    } catch {
      setStatusMsg('تعذرت قراءة بعض ملفات مجلد RAQIM');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectRaqimDirectory = async () => {
    const picker = (window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<MinimalDirectoryHandle>;
    }).showDirectoryPicker;

    if (!picker) {
      raqimFolderInputRef.current?.click();
      return;
    }

    setBusy(true);
    setStatusMsg(null);
    try {
      const handle = await picker({ mode: 'readwrite' });
      onDirectoryConnected(handle);
      const { dataFiles, photoFiles } = await collectFilesFromDirectoryHandle(handle);
      await handleImportWholeRaqimFiles([...dataFiles, ...photoFiles]);
    } catch (err: unknown) {
      const name = (err as Error)?.name || '';
      if (name === 'AbortError') {
        setBusy(false);
        return;
      }
      // Inside cross-origin iframe, showDirectoryPicker throws SecurityError -> fallback cleanly to webkitdirectory
      setBusy(false);
      raqimFolderInputRef.current?.click();
    }
  };

  const handleDeletePhoto = async (photo: SyncedPhotoAsset) => {
    setBusy(true);
    try {
      await deleteSyncedPhoto(photo.id);
      const updated = await loadRaqimSyncedData();
      onBundleSynced(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleClearIndexedDb = async () => {
    setBusy(true);
    try {
      await clearAllRaqimSyncedData();
      const emptyBundle = await loadRaqimSyncedData();
      onBundleSynced(emptyBundle);
      setStatusMsg('تم مسح جميع البيانات المحلية من IndexedDB');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLocalSnapshot = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await Promise.all([
        saveRaqimDataset('duas', state.customDuas || []),
        saveRaqimDataset('dhikr', state.customLibraryDhikr || []),
        saveRaqimDataset('verses', state.customLibraryVerses || []),
        saveRaqimDataset('projects', state.projects || []),
      ]);
      const updated = await loadRaqimSyncedData();
      onBundleSynced(updated);
      setStatusMsg('تم حفظ نسخة ملف لمى محلياً في IndexedDB بنجاح');
    } catch {
      setStatusMsg('تعذر حفظ النسخة المحلية');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreLocalSnapshot = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const updated = await loadRaqimSyncedData();
      onBundleSynced(updated);
      setStatusMsg(
        `تمت قراءة IndexedDB: ${updated.duas.length} دعاء، ${updated.dhikr.length} ورد، ${updated.verses.length} آية`
      );
    } catch {
      setStatusMsg('تعذرت استعادة البيانات المحلية');
    } finally {
      setBusy(false);
    }
  };

  const handleExportLamaJson = () => {
    const res = exportLamaProfileJson(state, syncedBundle);
    setStatusMsg(
      `تم تحميل ملف_لمى_آن.json (${res.duasCount} دعاء، ${res.awradCount} ورد، ${res.ayatCount} آية) خارج ميزانية حجم المشروع`
    );
  };

  const folderAttr = { webkitdirectory: '', directory: '' } as Record<string, string>;

  const liveDuasCount = Math.max(syncedBundle.duas.length, (state.customDuas || []).length);
  const liveAwradCount = Math.max(
    syncedBundle.dhikr.length,
    (state.customLibraryDhikr || []).length
  );
  const liveAyatCount = Math.max(
    syncedBundle.verses.length,
    (state.customLibraryVerses || []).length
  );
  const liveProjectsCount = Math.max(syncedBundle.projects.length, (state.projects || []).length);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 text-[#1D1D1F] dark:text-[#F4F4F6]">
      <div className="apple-surface max-w-2xl w-full rounded-3xl p-5 text-right overflow-y-auto max-h-[90vh] shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5EA] dark:border-[#2C2C2E]">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#EFEBF7] dark:bg-[#2F2B3B] text-[#4C2868] dark:text-[#D5CFE3] flex items-center justify-center">
              <FolderSync className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold font-alexandria">ملف لمى والمزامنة المحلية</h3>
              <p className="text-[10.5px] text-[#6E6E73] dark:text-[#8E8E93]">
                تفضيلاتك وأدعيتك وأورادك تحفظ محلياً في IndexedDB وملفات JSON/CSV بدون تسجيل دخول
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-[#EEEEF0] dark:bg-[#282631] text-[#6E6E73] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Counts */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
          {[
            { label: 'الأدعية', val: liveDuasCount, bg: 'bg-[#EFEBF7] dark:bg-[#2F2B3B]' },
            { label: 'الأوراد', val: liveAwradCount, bg: 'bg-[#E4EFEA] dark:bg-[#24322B]' },
            { label: 'الآيات', val: liveAyatCount, bg: 'bg-[#E3ECF7] dark:bg-[#242F3D]' },
            { label: 'الخطط', val: liveProjectsCount, bg: 'bg-[#EFE7D8] dark:bg-[#2C2822]' },
            {
              label: 'الستيكرات',
              val: syncedBundle.photos.filter((p) => p.category === 'sticker').length,
              bg: 'bg-[#F6ECEE] dark:bg-[#3A2B31]',
            },
          ].map((stat) => (
            <div key={stat.label} className={`rounded-2xl p-2.5 ${stat.bg}`}>
              <div className="text-[10px] opacity-75 font-alexandria">{stat.label}</div>
              <div className="text-base font-bold font-mono tabular-nums">{stat.val}</div>
            </div>
          ))}
        </div>

        {/* Section A: ملف لمى Portable Local Profile */}
        <div className="rounded-2xl p-4 bg-[#E4EFEA]/70 dark:bg-[#24322B]/60 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#283B33] dark:text-[#EFF6F3]" />
              <div>
                <div className="text-xs font-bold font-alexandria">
                  ملف لمى الشخصي (تفضيلات + أدعية + أوراد + آيات)
                </div>
                <div className="text-[10.5px] text-[#49494A] dark:text-[#C9C3D8]">
                  حفظ واستعادة البيانات محلياً بالكامل بين جلساتك مع التبديل الفوري لمنظور المستخدم الجديد
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveLocalSnapshot()}
              className="h-9 px-3 rounded-xl bg-[#283B33] text-white text-[11px] font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>حفظ في IndexedDB</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRestoreLocalSnapshot()}
              className="h-9 px-3 rounded-xl bg-white dark:bg-[#1D1C24] border border-[#E5E5EA] dark:border-[#38383A] text-[11px] font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>استعادة من IndexedDB</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleExportLamaJson}
              className="h-9 px-3 rounded-xl bg-[#EFE7D8] dark:bg-[#2C2822] text-[#4A3B22] dark:text-[#EFE7D8] text-[11px] font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير ملف لمى (.json)</span>
            </button>
          </div>
        </div>

        {/* Section 0: Direct RAQIM Editable Folder Workspace */}
        <div className="rounded-2xl p-4 bg-[#EFEBF7]/75 dark:bg-[#2F2B3B]/60 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <FolderSync className="w-4 h-4 text-[#4C2868] dark:text-[#D5CFE3]" />
              <div>
                <div className="text-xs font-bold font-alexandria">
                  استيراد بيانات مجلد RAQIM
                </div>
                <div className="text-[10px] opacity-75 font-mono" dir="ltr">
                  {connectedDir ? `متصل: ${connectedDir.name}` : DEFAULT_LOCAL_RAQIM_PATH}
                </div>
              </div>
            </div>
            {connectedDir && (
              <span className="px-2 py-0.5 rounded-full bg-[#E4EFEA] text-[#283B33] text-[10px] font-alexandria font-bold">
                مجلد محلي متصل
              </span>
            )}
          </div>

          <p className="text-[10.5px] text-[#49494A] dark:text-[#C9C3D8] leading-relaxed">
            استوردي ملفات البيانات والصور المحلية فقط. لا يتم تصدير نسخة من التطبيق.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConnectRaqimDirectory()}
              className="h-9 px-3 rounded-xl bg-[#4C2868] text-white text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>ربط ومزامنة مجلد RAQIM</span>
            </button>


          </div>

          <input
            ref={raqimFolderInputRef}
            type="file"
            multiple
            {...folderAttr}
            onChange={(e) => {
              void handleImportWholeRaqimFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        {/* Section 1: Data Folder (DAta: JSON / CSV / TXT) */}
        <div className="rounded-2xl p-4 apple-well space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#5E8271]" />
              <div>
                <div className="text-xs font-bold font-alexandria">مصدر البيانات (DAta)</div>
                <div className="text-[10.5px] text-[#6E6E73] dark:text-[#8E8E93]">
                  ملف الآيات يضاف إلى مكتبة الآيات وملف الورد يضاف إلى مكتبة الأوراد (CSV / JSON / TXT)
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => dataFolderInputRef.current?.click()}
              className="h-9 px-3 rounded-xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>اختيار مجلد البيانات (DAta)</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => dataFilesInputRef.current?.click()}
              className="h-9 px-3 rounded-xl bg-white dark:bg-[#1D1C24] border border-[#E5E5EA] dark:border-[#38383A] text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>اختيار ملفات متعددة</span>
            </button>
          </div>

          <input
            ref={dataFolderInputRef}
            type="file"
            multiple
            accept=".json,.csv,.tsv,.txt"
            {...folderAttr}
            onChange={(e) => {
              void handleDataImport(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={dataFilesInputRef}
            type="file"
            multiple
            accept=".json,.csv,.tsv,.txt"
            onChange={(e) => {
              void handleDataImport(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        {/* Section 2: Photos Folder (RaqimPhoto) */}
        <div className="rounded-2xl p-4 apple-well space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[#8F7FB8]" />
              <div>
                <div className="text-xs font-bold font-alexandria">مصدر الصور (RaqimPhoto ← مكتبة الستيكرات)</div>
                <div className="text-[10.5px] text-[#6E6E73] dark:text-[#8E8E93]">
                  استيراد مجلد الصور مباشرة كستيكرات في مكتبة الستيكرات ومسطور
                </div>
              </div>
            </div>
            {syncedBundle.photos.some((p) => p.category !== 'sticker') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConvertPhotosToStickers()}
                className="h-7 px-2.5 rounded-xl bg-[#EFE7D8] text-[#454448] text-[10.5px] font-alexandria font-bold cursor-pointer hover:opacity-90"
              >
                تحويل الصور الحالية إلى استيكرات
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-alexandria text-[#6E6E73]">الوجهة:</span>
            {(
              [
                { id: 'sticker', label: 'مكتبة الستيكرات (استيكر)' },
                { id: 'background', label: 'خلفيات البطاقات' },
                { id: 'frame', label: 'إطارات' },
              ] as { id: RaqimPhotoCategory; label: string }[]
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setPhotoCategory(cat.id)}
                className={`h-7 px-2.5 rounded-xl text-[11px] font-alexandria cursor-pointer ${
                  photoCategory === cat.id
                    ? 'bg-[#E6E2F0] dark:bg-[#3A354B] text-[#454448] dark:text-[#F4F4F6] font-bold'
                    : 'bg-white dark:bg-[#1D1C24] text-[#6E6E73]'
                }`}
              >
                {cat.label}
              </button>
            ))}

          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => photoFolderInputRef.current?.click()}
              className="h-9 px-3 rounded-xl bg-[#4C2868] text-white text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>اختيار مجلد الصور (RaqimPhoto)</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => photoFilesInputRef.current?.click()}
              className="h-9 px-3 rounded-xl bg-white dark:bg-[#1D1C24] border border-[#E5E5EA] dark:border-[#38383A] text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>اختيار صور متعددة</span>
            </button>
          </div>

          <input
            ref={photoFolderInputRef}
            type="file"
            multiple
            accept="image/*,.png,.jpg,.jpeg,.webp,.svg"
            {...folderAttr}
            onChange={(e) => {
              void handlePhotoImport(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={photoFilesInputRef}
            type="file"
            multiple
            accept="image/*,.png,.jpg,.jpeg,.webp,.svg"
            onChange={(e) => {
              void handlePhotoImport(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {syncedBundle.photos.length > 0 && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1 max-h-40 overflow-y-auto">
              {syncedBundle.photos.map((ph) => (
                <div
                  key={ph.id}
                  className="relative group rounded-xl overflow-hidden bg-white dark:bg-[#1D1C24] aspect-square"
                >
                  <img
                    src={ph.dataUrl}
                    alt={ph.name}
                    className="w-full h-full object-contain p-1"
                  />
                  <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/55 text-white text-[8px] font-alexandria">
                    {ph.category === 'sticker' ? 'ستيكر' : ph.category === 'frame' ? 'إطار' : 'خلفية'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeletePhoto(ph)}
                    title="حذف الصورة"
                    className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {statusMsg && (
          <div className="rounded-xl px-3 py-2 bg-[#E4EFEA] dark:bg-[#24322B] text-[#283B33] dark:text-[#EFF6F3] text-xs font-alexandria flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E5EA] dark:border-[#2C2C2E]">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleClearIndexedDb()}
            className="h-9 px-3 rounded-xl bg-[#F6ECEE] dark:bg-[#3A2B31] text-[#8E354A] dark:text-[#F4B8C4] text-xs font-alexandria font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تفريغ IndexedDB</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-xl bg-[#EEEEF0] dark:bg-[#282631] text-xs font-alexandria font-semibold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
