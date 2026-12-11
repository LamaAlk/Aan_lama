import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  Layers,
  Scissors,
  Sticker,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { CommunitySticker, PrivacyLevel, StickerCategory } from '../types';
import { darkenHex } from '../utils/palette';
import {
  applyAutoBackgroundRemoval,
  compressStickerDataUrl,
  exportStickerOutputUrls,
  extractConnectedElements,
  loadImageElement,
  normalizeImageFile,
} from '../utils/stickerProcessor';
import { StickerScope } from '../utils/stickerStorage';
import { RemoteFriendRecord, RemoteProfileDoc } from '../firebase';

interface StagedCutoutItem {
  tempId: string;
  title: string;
  rawImageData: ImageData;
  previewDataUrl: string;
}

export interface PlaceLibraryStickerPayload {
  libraryStickerId: string;
  imageDataUrl: string;
  category: StickerCategory;
  targetOwnerUid?: string;
  targetOwnerName: string;
  dateStr: string;
  scope: StickerScope;
}

interface StickerLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  libraryStickers: CommunitySticker[];
  onAddLocalLibraryStickers: (items: CommunitySticker[]) => void;
  onPlaceSticker: (payload: PlaceLibraryStickerPayload) => Promise<void> | void;
  currentUserName: string;
  defaultDateStr: string;
  initialRecipientUid?: string;
  friends: RemoteFriendRecord[];
  communityProfiles: RemoteProfileDoc[];
  myStickersViewPrivacy: PrivacyLevel;
}

const MAX_BATCH = 10;

export const StickerLibraryModal: React.FC<StickerLibraryModalProps> = ({
  isOpen,
  onClose,
  isDark,
  libraryStickers,
  onAddLocalLibraryStickers,
  onPlaceSticker,
  currentUserName,
  defaultDateStr,
  initialRecipientUid,
  friends,
  communityProfiles,
  myStickersViewPrivacy,
}) => {
  const dk = (hex: string) => darkenHex(hex, 0.72);

  const [activeCategory, setActiveCategory] = useState<'all' | StickerCategory>('all');
  const [selectedSticker, setSelectedSticker] = useState<CommunitySticker | null>(null);
  const [targetDateMode, setTargetDateMode] = useState<'day' | 'month'>('day');
  const [targetDateStr, setTargetDateStr] = useState<string>(defaultDateStr);
  const [targetOwnerUid, setTargetOwnerUid] = useState<string>('self');
  const [placingBusy, setPlacingBusy] = useState<boolean>(false);
  const [libraryFeedback, setLibraryFeedback] = useState<string | null>(null);

  // Creator Batch Cutout & Upload (Max 10)
  const [showCreatorPanel, setShowCreatorPanel] = useState<boolean>(false);
  const [uploadCategory, setUploadCategory] = useState<StickerCategory>('motivation');
  const [batchTitlePrefix, setBatchTitlePrefix] = useState<string>('');
  const [tolerance, setTolerance] = useState<number>(42);
  const [removeInnerBg, setRemoveInnerBg] = useState<boolean>(false);
  const [stagedItems, setStagedItems] = useState<StagedCutoutItem[]>([]);
  const [processingBatch, setProcessingBatch] = useState<boolean>(false);
  const [publishingBatch, setPublishingBatch] = useState<boolean>(false);
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);
  const sheetFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync defaultDateStr and initialRecipientUid when opened
  React.useEffect(() => {
    if (isOpen) {
      if (defaultDateStr) {
        setTargetDateStr(defaultDateStr);
        setTargetDateMode('day');
      }
      setTargetOwnerUid(initialRecipientUid || 'self');
      setLibraryFeedback(null);
    }
  }, [isOpen, defaultDateStr, initialRecipientUid]);

  const canCurateLibrary = true;

  const filteredStickers = useMemo(() => {
    if (activeCategory === 'all') return libraryStickers;
    return libraryStickers.filter((s) => s.category === activeCategory);
  }, [libraryStickers, activeCategory]);

  // Permitted targets where current user can place a sticker
  const permittedRecipients = useMemo(() => {
    const list: { uid: string; label: string }[] = [
      { uid: 'self', label: `مسطوري (${currentUserName || 'أنا'})` },
    ];
    const friendSet = new Set(friends.map((f) => f.friendUid));
    communityProfiles.forEach((p) => {
      const canPlace =
        p.stickersPlacePrivacy === 'public' ||
        (p.stickersPlacePrivacy === 'friends' && friendSet.has(p.uid));
      if (canPlace) {
        list.push({ uid: p.uid, label: `${p.displayName} (${p.raqimId})` });
      }
    });
    return list;
  }, [friends, communityProfiles, currentUserName]);

  if (!isOpen) return null;

  const processRawImageToCutout = async (
    imgData: ImageData,
    tol: number,
    inner: boolean
  ): Promise<string> => {
    const cut = applyAutoBackgroundRemoval(imgData, tol, inner, null);
    const { finalDataUrl } = exportStickerOutputUrls(cut, false, 'contour', 0, '#FFFFFF');
    return compressStickerDataUrl(finalDataUrl, 240, 220000);
  };

  const handleBatchFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles: File[] = Array.from(e.target.files || []);
    e.target.value = '';
    if (rawFiles.length === 0) return;

    const remainingSlots = Math.max(0, MAX_BATCH - stagedItems.length);
    if (remainingSlots <= 0) {
      setLibraryFeedback('الحد الأقصى للإضافة كمجموعة هو 10 ستيكرات فقط.');
      return;
    }

    const cappedFiles = rawFiles.slice(0, remainingSlots);
    if (rawFiles.length > remainingSlots) {
      setLibraryFeedback(`تم أخذ أول ${remainingSlots} صور (الحد الأقصى 10 في المجموعة).`);
    } else {
      setLibraryFeedback(null);
    }

    setProcessingBatch(true);
    try {
      const nextItems: StagedCutoutItem[] = [];
      for (let i = 0; i < cappedFiles.length; i++) {
        const file = cappedFiles[i];
        const norm = await normalizeImageFile(file);
        const img = await loadImageElement(norm.dataUrl);
        const canvas = document.createElement('canvas');
        canvas.width = norm.width;
        canvas.height = norm.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(img, 0, 0, norm.width, norm.height);
        const rawImageData = ctx.getImageData(0, 0, norm.width, norm.height);
        const previewDataUrl = await processRawImageToCutout(rawImageData, tolerance, removeInnerBg);
        const baseName = file.name.replace(/\.[^/.]+$/, '').slice(0, 32);
        nextItems.push({
          tempId: `stg_${Date.now()}_${i}`,
          title: baseName,
          rawImageData,
          previewDataUrl,
        });
      }
      setStagedItems((prev) => [...prev, ...nextItems].slice(0, MAX_BATCH));
    } catch (err) {
      console.error(err);
      setLibraryFeedback('حدث خطأ أثناء قص خلفية إحدى الصور');
    } finally {
      setProcessingBatch(false);
    }
  };

  const handleExtractSheetBatch = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingBatch(true);
    setLibraryFeedback(null);
    try {
      const norm = await normalizeImageFile(file);
      const img = await loadImageElement(norm.dataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = norm.width;
      canvas.height = norm.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, norm.width, norm.height);
      const fullData = ctx.getImageData(0, 0, norm.width, norm.height);
      const extracted = extractConnectedElements(fullData, true, tolerance).slice(0, MAX_BATCH);
      if (extracted.length === 0) {
        setLibraryFeedback('لم يُعثر على عناصر منفصلة في الصورة');
        return;
      }

      const items: StagedCutoutItem[] = [];
      for (let i = 0; i < extracted.length; i++) {
        const el = extracted[i];
        const compressed = await compressStickerDataUrl(el.dataUrl, 240, 220000);
        const elImg = await loadImageElement(compressed);
        const c = document.createElement('canvas');
        c.width = elImg.width || 100;
        c.height = elImg.height || 100;
        const cCtx = c.getContext('2d');
        if (!cCtx) continue;
        cCtx.drawImage(elImg, 0, 0);
        items.push({
          tempId: `ext_${Date.now()}_${i}`,
          title: `ملصق ${i + 1}`,
          rawImageData: cCtx.getImageData(0, 0, c.width, c.height),
          previewDataUrl: compressed,
        });
      }
      setStagedItems(items.slice(0, MAX_BATCH));
      setLibraryFeedback(`تم قص الخلفية واستخراج ${items.length} عناصر (الحد الأقصى 10)`);
    } catch {
      setLibraryFeedback('تعذر تفكيك عناصر الورقة');
    } finally {
      setProcessingBatch(false);
    }
  };

  const handleReprocessStagedCutouts = async (newTol: number, newInner: boolean) => {
    setTolerance(newTol);
    setRemoveInnerBg(newInner);
    if (stagedItems.length === 0) return;
    setProcessingBatch(true);
    try {
      const updated = await Promise.all(
        stagedItems.map(async (item) => ({
          ...item,
          previewDataUrl: await processRawImageToCutout(item.rawImageData, newTol, newInner),
        }))
      );
      setStagedItems(updated);
    } finally {
      setProcessingBatch(false);
    }
  };

  const handlePublishBatch = async () => {
    if (stagedItems.length === 0) return;
    setPublishingBatch(true);
    setLibraryFeedback(null);
    try {
      const batchPayload = stagedItems.slice(0, MAX_BATCH).map((item, idx) => ({
        title: (batchTitlePrefix.trim()
          ? `${batchTitlePrefix.trim()} ${stagedItems.length > 1 ? idx + 1 : ''}`
          : item.title || ''
        ).trim(),
        category: uploadCategory,
        imageDataUrl: item.previewDataUrl,
      }));

      const nowMs = Date.now();
      const localCreated: CommunitySticker[] = batchPayload.map((b, idx) => ({
        id: `loc_lib_${nowMs}_${idx}`,
        title: b.title,
        category: b.category,
        imageDataUrl: b.imageDataUrl,
        createdAt: nowMs + idx,
      }));
      onAddLocalLibraryStickers(localCreated);

      setStagedItems([]);
      setBatchTitlePrefix('');
      setShowCreatorPanel(false);
      setActiveCategory(uploadCategory);
      setLibraryFeedback(`تمت إضافة ${batchPayload.length} ستيكرات بعد قص الخلفية بنجاح`);
    } catch (err: unknown) {
      setLibraryFeedback((err as Error)?.message || 'تعذر نشر المجموعة في المكتبة');
    } finally {
      setPublishingBatch(false);
    }
  };

  const handleConfirmPlaceSticker = async () => {
    if (!selectedSticker) return;
    setPlacingBusy(true);
    setLibraryFeedback(null);
    try {
      const recipient = permittedRecipients.find((r) => r.uid === targetOwnerUid);
      await onPlaceSticker({
        libraryStickerId: selectedSticker.id,
        imageDataUrl: selectedSticker.imageDataUrl,
        category: selectedSticker.category,
        targetOwnerUid: targetOwnerUid === 'self' ? undefined : targetOwnerUid,
        targetOwnerName: recipient?.label || currentUserName || 'مسطوري',
        dateStr: targetDateMode === 'day' ? targetDateStr : 'all',
        scope: 'monthly',
      });
      setLibraryFeedback(
        targetDateMode === 'day'
          ? `تم وضع الستيكر على يوم ${targetDateStr}`
          : 'تم وضع الستيكر على مسطور الشهر'
      );
      setSelectedSticker(null);
    } catch (err: unknown) {
      setLibraryFeedback((err as Error)?.message || 'تعذر وضع الستيكر');
    } finally {
      setPlacingBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1B22]/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        style={!isDark ? { color: dk('#FFFFFF') } : undefined}
        className="w-full max-w-3xl bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-2xl p-4 sm:p-5 shadow-2xl max-h-[92vh] overflow-y-auto space-y-3.5 dark:text-[#F4F4F6]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Sticker className="w-4 h-4 opacity-80" />
              <h2 className="text-sm font-bold font-alexandria">مكتبة الستيكرات</h2>
            </div>
            <p className="text-[11px] opacity-75">
              لغة التواصل المجتمعية في مجتمع مسطور
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {canCurateLibrary && (
              <button
                type="button"
                onClick={() => setShowCreatorPanel((v) => !v)}
                style={{
                  backgroundColor: showCreatorPanel ? '#E6E2F0' : '#E4EFEA',
                  color: dk(showCreatorPanel ? '#E6E2F0' : '#E4EFEA'),
                }}
                className="h-8 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center gap-1 cursor-pointer hover:opacity-90"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{showCreatorPanel ? 'عرض المكتبة' : 'إضافة للمكتبة (حتى 10)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-[#EEEEF0] dark:bg-[#282631] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Creator Batch Cutout & Upload Panel (Max 10) */}
        {showCreatorPanel && canCurateLibrary && (
          <div className="bg-[#F4F4F6] dark:bg-[#24232D] rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-alexandria font-bold flex items-center gap-1">
                  <Scissors className="w-3.5 h-3.5" />
                  <span>قص الخلفية وإضافة مجموعة ستيكرات (بحد أقصى 10)</span>
                </div>
                <div className="text-[11px] opacity-75">
                  اختر حتى 10 صور مرة واحدة ليتم قص الخلفية تلقائياً وإضافتها للستيكرات
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] font-mono text-xs font-bold">
                {stagedItems.length} / {MAX_BATCH}
              </span>
            </div>

            {/* File Pickers (Multi up to 10 OR Extract Sheet) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                ref={batchFileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleBatchFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => batchFileInputRef.current?.click()}
                disabled={processingBatch || stagedItems.length >= MAX_BATCH}
                style={{ backgroundColor: '#E4EFEA', color: dk('#E4EFEA') }}
                className="py-2.5 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>اختيار صور كمجموعة (حد أقصى 10)</span>
              </button>

              <input
                ref={sheetFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleExtractSheetBatch}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => sheetFileInputRef.current?.click()}
                disabled={processingBatch}
                style={{ backgroundColor: '#E6E2F0', color: dk('#E6E2F0') }}
                className="py-2.5 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>تفكيك صفحة ستيكرات (حتى 10)</span>
              </button>
            </div>

            {/* Cutout Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-xl p-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-alexandria font-bold shrink-0">
                  حساسية قص الخلفية
                </span>
                <input
                  type="range"
                  min={15}
                  max={95}
                  value={tolerance}
                  onChange={(e) => void handleReprocessStagedCutouts(Number(e.target.value), removeInnerBg)}
                  className="flex-1 accent-[#C9C3D8] cursor-pointer"
                />
                <span className="text-[11px] font-mono w-7 text-center">{tolerance}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-alexandria cursor-pointer">
                  <input
                    type="checkbox"
                    checked={removeInnerBg}
                    onChange={(e) => void handleReprocessStagedCutouts(tolerance, e.target.checked)}
                    className="rounded cursor-pointer"
                  />
                  <span>تفريغ الخلفية الداخلية أيضاً</span>
                </label>
                <input
                  type="text"
                  value={batchTitlePrefix}
                  onChange={(e) => setBatchTitlePrefix(e.target.value)}
                  placeholder="عنوان اختياري للمجموعة"
                  className="px-2 py-1 rounded-lg bg-[#F4F4F6] dark:bg-[#24232D] text-[11px] w-36 focus:outline-none"
                />
              </div>
            </div>

            {/* Preview Staged Cutouts */}
            {stagedItems.length > 0 && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {stagedItems.map((item) => (
                    <div
                      key={item.tempId}
                      className="relative bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-xl p-2 flex flex-col items-center gap-1"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setStagedItems((prev) => prev.filter((x) => x.tempId !== item.tempId))
                        }
                        className="absolute top-1 left-1 w-5 h-5 rounded-full bg-[#F6ECEE] text-[#8E4C57] flex items-center justify-center cursor-pointer"
                        title="إزالة"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                      <div
                        className="w-16 h-16 rounded-lg flex items-center justify-center overflow-hidden"
                        style={{
                          backgroundImage:
                            'linear-gradient(45deg, #eee 25%, transparent 25%), linear-gradient(-45deg, #eee 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eee 75%), linear-gradient(-45deg, transparent 75%, #eee 75%)',
                          backgroundSize: '12px 12px',
                          backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
                        }}
                      >
                        <img
                          src={item.previewDataUrl}
                          alt={item.title}
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <span className="text-[10px] truncate w-full text-center opacity-80">
                        {item.title || 'ستيكر'}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={publishingBatch || processingBatch}
                  onClick={() => void handlePublishBatch()}
                  style={{ backgroundColor: '#E6E2F0', color: dk('#E6E2F0') }}
                  className="w-full py-2.5 rounded-xl text-xs font-alexandria font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {publishingBatch
                      ? 'جاري نشر المجموعة...'
                      : `اعتماد وإضافة (${stagedItems.length}) إلى الستيكرات`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {libraryFeedback && (
          <div
            style={{ backgroundColor: '#E4EFEA', color: dk('#E4EFEA') }}
            className="px-3 py-2 rounded-xl text-xs font-alexandria font-semibold text-center"
          >
            {libraryFeedback}
          </div>
        )}

        {/* Stickers Grid */}
        {filteredStickers.length === 0 ? (
          <div className="bg-[#F4F4F6] dark:bg-[#24232D] rounded-2xl p-8 text-center space-y-2">
            <Sticker className="w-7 h-7 mx-auto opacity-50" />
            <div className="text-xs font-alexandria font-bold">
              لا توجد ستيكرات بعد
            </div>
            <p className="text-[11px] opacity-75">
              {canCurateLibrary
                ? 'اضغط على «إضافة للمكتبة (حتى 10)» لرفع ستيكرات وقص خلفيتها تلقائياً'
                : 'سيتم نشر ملصقات من مشرفة مكتبة آن قريباً'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {filteredStickers.map((stk) => {
              const isSelected = selectedSticker?.id === stk.id;
              return (
                <button
                  key={stk.id}
                  type="button"
                  onClick={() => setSelectedSticker(isSelected ? null : stk)}
                  style={
                    isSelected
                      ? { backgroundColor: '#E6E2F0', color: dk('#E6E2F0') }
                      : undefined
                  }
                  className={`rounded-2xl p-2 flex flex-col items-center gap-1.5 cursor-pointer transition-all ${
                    isSelected
                      ? 'scale-[1.03] font-bold'
                      : 'bg-[#F4F4F6] dark:bg-[#24232D] hover:opacity-90'
                  }`}
                >
                  <div className="w-16 h-16 flex items-center justify-center">
                    <img
                      src={stk.imageDataUrl}
                      alt={stk.title}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <span className="text-[10px] font-alexandria truncate w-full text-center">
                    {stk.title || ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Placement Target Bar when a Sticker is Selected */}
        {selectedSticker && (
          <div className="bg-[#F4F4F6] dark:bg-[#24232D] rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <img
                  src={selectedSticker.imageDataUrl}
                  alt={selectedSticker.title}
                  className="w-10 h-10 object-contain"
                />
                <div>
                  <div className="text-xs font-alexandria font-bold">
                    {selectedSticker.title || 'ستيكر جاهز للإهداء والوضع'}
                  </div>
                  <div className="text-[10px] opacity-75">
                    خصوصية العرض:{' '}
                    {myStickersViewPrivacy === 'only_me'
                      ? 'أنا فقط'
                      : myStickersViewPrivacy === 'friends'
                      ? 'الأصدقاء'
                      : 'عام'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSticker(null)}
                className="w-6 h-6 rounded-full bg-[#FFFFFF] dark:bg-[#1D1C24] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-alexandria font-bold flex items-center gap-1 mb-1">
                  <Users className="w-3 h-3" />
                  <span>المسطور المستهدف</span>
                </label>
                <select
                  value={targetOwnerUid}
                  onChange={(e) => setTargetOwnerUid(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1D1C24] text-xs font-alexandria focus:outline-none"
                >
                  {permittedRecipients.map((r) => (
                    <option key={r.uid} value={r.uid}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-alexandria font-bold block mb-1">
                  موضع الستيكر في مسطور
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTargetDateMode('day')}
                    style={
                      targetDateMode === 'day'
                        ? { backgroundColor: '#E4EFEA', color: dk('#E4EFEA') }
                        : undefined
                    }
                    className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-alexandria cursor-pointer ${
                      targetDateMode === 'day'
                        ? 'font-bold'
                        : 'bg-[#FFFFFF] dark:bg-[#1D1C24] opacity-80'
                    }`}
                  >
                    على يوم ({targetDateStr.slice(5)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetDateMode('month')}
                    style={
                      targetDateMode === 'month'
                        ? { backgroundColor: '#E4EFEA', color: dk('#E4EFEA') }
                        : undefined
                    }
                    className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-alexandria cursor-pointer ${
                      targetDateMode === 'month'
                        ? 'font-bold'
                        : 'bg-[#FFFFFF] dark:bg-[#1D1C24] opacity-80'
                    }`}
                  >
                    حر على الصفحة
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={placingBusy}
              onClick={() => void handleConfirmPlaceSticker()}
              style={{ backgroundColor: '#E6E2F0', color: dk('#E6E2F0') }}
              className="w-full py-2.5 rounded-xl text-xs font-alexandria font-bold cursor-pointer hover:opacity-90 disabled:opacity-60"
            >
              {placingBusy ? 'جاري التثبيت...' : 'وضع الستيكر الآن'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
