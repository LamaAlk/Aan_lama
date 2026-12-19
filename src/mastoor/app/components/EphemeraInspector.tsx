import React, { useRef, useState } from 'react';
import {
  Anchor,
  ImagePlus,
  Lock,
  Pin,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  SahifaBook,
  StudioEphemeraHostType,
  StudioEphemeraItem,
} from '../types/sahifa';
import { getEphemeraAsset } from '../data/ephemeraCatalog';
import {
  compressPhotoFileToDataUrl,
  getProceduralPreviewDataUrl,
} from '../scene/ephemeraEngine';

interface EphemeraInspectorProps {
  item: StudioEphemeraItem;
  books: SahifaBook[];
  deskBooks: SahifaBook[];
  activeBookId: string;
  screenCount: number;
  currentBinderSheet: number;
  getBookSheet: (bookId: string) => number;
  isEvening: boolean;
  isNoir?: boolean;
  onUpdate: (patch: Partial<StudioEphemeraItem>) => void;
  onSetSlotPhoto: (slotIndex: number, dataUrl: string | null) => void;
  onDelete: () => void;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArabicNum(n: number): string {
  return String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

const PIN_STYLES: { id: 'brass' | 'crimson' | 'emerald' | 'none'; label: string; dot?: string }[] = [
  { id: 'brass', label: 'نحاسي', dot: '#D9B468' },
  { id: 'crimson', label: 'أحمر', dot: '#B64642' },
  { id: 'emerald', label: 'أخضر', dot: '#428A69' },
  { id: 'none', label: 'بدون' },
];

export const EphemeraInspector: React.FC<EphemeraInspectorProps> = ({
  item,
  books,
  deskBooks,
  activeBookId,
  screenCount,
  currentBinderSheet,
  getBookSheet,
  isEvening,
  isNoir = false,
  onUpdate,
  onSetSlotPhoto,
  onDelete,
  onClose,
  onNotify,
}) => {
  const asset = getEphemeraAsset(item.assetId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingSlotIndex, setPendingSlotIndex] = useState<number>(0);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);

  const surfaceClass = isNoir
    ? 'bg-[#0E0E11]/96 text-[#DCD7C9] border-[#2A2C30]'
    : isEvening
      ? 'bg-[#171411]/95 text-[#F3EFE8] border-[#342D26]'
      : 'bg-[#26201C]/95 text-[#F6F1E9] border-[#443A32]';

  const subtleBtnClass = isNoir
    ? 'bg-[#17171B] hover:bg-[#222328] text-[#DCD7C9] border-[#2D3035]'
    : isEvening
      ? 'bg-[#221E1A] hover:bg-[#2E2822] text-[#EAE3D8] border-[#38312A]'
      : 'bg-[#342C26] hover:bg-[#423830] text-[#F2ECE2] border-[#51453C]';

  const cardBgClass = isNoir
    ? 'rounded-[3px] bg-[#141418] border border-[#292B30]'
    : 'rounded-xl bg-[#1A1512] border border-[#423830]';

  const accentActiveBtn = isNoir
    ? 'bg-[#E56320] text-[#0B0B0C]'
    : 'bg-[#C9A356] text-[#1A140B]';

  const accentTextClass = isNoir ? 'text-[#E56320]' : 'text-[#D9B468]';
  const mutedTextClass = isNoir ? 'text-[#8C9096]' : 'text-[#B8A996]';
  const shellRadius = isNoir ? 'rounded-[4px]' : 'rounded-2xl';
  const ctrlRadius = isNoir ? 'rounded-[3px]' : 'rounded-lg';

  const hostBook =
    books.find((b) => b.id === (item.hostBookId || activeBookId)) ||
    deskBooks[0] ||
    books[0];

  const getHostDescription = (): string => {
    switch (item.hostType) {
      case 'board':
        return 'السبورة الجدارية';
      case 'book_cover':
        return `غلاف دفتر «${hostBook?.name || 'الدفتر'}»`;
      case 'book_page':
        return `ورقة ${toArabicNum(item.sheetNumber ?? 1)} من دفتر «${hostBook?.name || 'الدفتر'}»`;
      case 'binder_cover':
        return 'غلاف الدفتر البني';
      case 'binder_page':
        return `ورقة ${toArabicNum(item.sheetNumber ?? currentBinderSheet)} من الدفتر البني`;
      case 'desk':
      default:
        return 'سطح الطاولة الخشبي';
    }
  };

  const handleQuickMoveHost = (target: StudioEphemeraHostType) => {
    const targetBookId = hostBook?.id || activeBookId;
    if (target === 'board') {
      onUpdate({
        hostType: 'board',
        hostBookId: undefined,
        sheetNumber: undefined,
        pageSide: undefined,
        u: 0,
        v: 0.1,
        scale: Math.max(item.scale, 0.85),
        pinStyle: asset?.defaultPin ?? 'brass',
      });
    } else if (target === 'book_cover') {
      onUpdate({
        hostType: 'book_cover',
        hostBookId: targetBookId,
        sheetNumber: undefined,
        pageSide: undefined,
        u: 0,
        v: -0.06,
        scale: Math.min(item.scale, 0.9),
        pinStyle: 'none',
      });
    } else if (target === 'book_page') {
      onUpdate({
        hostType: 'book_page',
        hostBookId: targetBookId,
        pageSide: 'right',
        sheetNumber: getBookSheet(targetBookId),
        u: 0.04,
        v: 0.04,
        scale: Math.min(item.scale, 0.72),
        pinStyle: 'none',
      });
    } else if (target === 'binder_page') {
      onUpdate({
        hostType: 'binder_page',
        hostBookId: undefined,
        pageSide: 'right',
        sheetNumber: currentBinderSheet,
        u: 0.24,
        v: 0.1,
        scale: Math.min(item.scale, 0.72),
        pinStyle: 'none',
      });
    } else if (target === 'desk') {
      onUpdate({
        hostType: 'desk',
        hostBookId: undefined,
        sheetNumber: undefined,
        pageSide: undefined,
        u: 0.25,
        v: 0.85,
        pinStyle: 'none',
      });
    }
  };

  const triggerPhotoUpload = (slotIdx: number) => {
    setPendingSlotIndex(slotIdx);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const slotIdx = pendingSlotIndex;
    setUploadingSlot(slotIdx);
    try {
      const dataUrl = await compressPhotoFileToDataUrl(file, 760);
      onSetSlotPhoto(slotIdx, dataUrl);
      onNotify?.(`تم إدراج الصورة داخل الشاشة ${toArabicNum(slotIdx + 1)}`);
    } catch {
      onNotify?.('تعذر قراءة ملف الصورة المختار');
    } finally {
      setUploadingSlot(null);
    }
  };

  const previewThumb = asset
    ? asset.src || getProceduralPreviewDataUrl(asset.id) || ''
    : '';

  const rotDeg = Math.round((item.rotation * 180) / Math.PI);
  const filledCount = Array.from({ length: screenCount }).filter(
    (_, idx) => Boolean(item.slotPhotos?.[idx])
  ).length;

  return (
    <div
      dir="rtl"
      className={`fixed top-16 sm:top-20 left-3.5 sm:left-5 z-30 w-[calc(100vw-1.75rem)] max-w-[336px] max-h-[calc(100vh-12.5rem)] flex flex-col border shadow-2xl overflow-hidden ${shellRadius} ${surfaceClass}`}
    >
      {/* Hidden photo file input for Black-Screen slots */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {previewThumb ? (
            <img
              src={previewThumb}
              alt={item.label}
              className={`w-8 h-8 object-contain bg-[#0B0B0C] border border-white/15 shrink-0 p-0.5 ${ctrlRadius}`}
            />
          ) : null}
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-bold text-[#ECE7DC] truncate">
              {item.label}
            </h3>
            <p className={`text-[10px] truncate ${mutedTextClass}`}>
              اسحبه مباشرة في المشهد لنقله بين الأسطح
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`w-7 h-7 border flex items-center justify-center cursor-pointer shrink-0 ${ctrlRadius} ${subtleBtnClass}`}
          title="إغلاق"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="px-3.5 py-3 overflow-y-auto flex-1 flex flex-col gap-3">
        {/* Spatial Anchor Status Card */}
        <div className={`${cardBgClass} p-2.5 flex flex-col gap-2`}>
          <div className="flex items-start gap-2">
            <Anchor className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${accentTextClass}`} />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#ECE7DC]">
                مرتبط مكانياً بـ: {getHostDescription()}
              </div>
              <div className={`text-[10px] leading-relaxed mt-0.5 ${mutedTextClass}`}>
                أينما تحرك الدفتر أو فُتح أو طُوي يرافق موضعه المثبّت تلقائياً.
              </div>
            </div>
          </div>

          {/* Quick Re-Anchor Target Row */}
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'board', label: 'السبورة' },
                { id: 'book_cover', label: 'غلاف الدفتر' },
                { id: 'book_page', label: 'ورقة الدفتر' },
                { id: 'binder_page', label: 'الدفتر البني' },
                { id: 'desk', label: 'الطاولة' },
              ] as { id: StudioEphemeraHostType; label: string }[]
            ).map((opt) => {
              const active =
                item.hostType === opt.id ||
                (opt.id === 'binder_page' && item.hostType === 'binder_cover');
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleQuickMoveHost(opt.id)}
                  className={`h-7 px-1.5 text-[10px] font-semibold cursor-pointer transition-colors truncate ${ctrlRadius} ${
                    active ? accentActiveBtn : `border ${subtleBtnClass}`
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Book selector when anchored to a desk leather journal */}
          {(item.hostType === 'book_cover' || item.hostType === 'book_page') &&
            deskBooks.length > 1 && (
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                <span className="text-[10px] text-[#C8B9A6] ml-1">الدفتر:</span>
                {deskBooks.map((b) => {
                  const selected = (item.hostBookId || hostBook?.id) === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        onUpdate({
                          hostBookId: b.id,
                          sheetNumber:
                            item.hostType === 'book_page'
                              ? getBookSheet(b.id)
                              : undefined,
                        })
                      }
                      className={`h-6 px-2 rounded-md text-[10px] font-medium cursor-pointer transition-colors truncate max-w-[110px] ${
                        selected
                          ? 'bg-[#9A6B2F] text-white'
                          : `border ${subtleBtnClass}`
                      }`}
                    >
                      {b.name}
                    </button>
                  );
                })}
              </div>
            )}
        </div>

        {/* BLACK-SCREEN PHOTO SLOTS SECTION */}
        {screenCount > 0 && (
          <div className="rounded-xl bg-[#1A1512] border border-[#423830] p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#F5E6CE]">
                الشاشات السوداء ({toArabicNum(screenCount)})
              </span>
              <span className="text-[10px] text-[#C9A356]">
                ممتلئة {toArabicNum(filledCount)} / {toArabicNum(screenCount)}
              </span>
            </div>
            <p className="text-[10px] text-[#B8A996] leading-relaxed">
              لكل شاشة سوداء حرية الاختيار: أدرج صورة داخلها أو اتركها سوداء فارغة.
            </p>

            <div className="flex flex-col gap-1.5 max-h-[210px] overflow-y-auto pl-0.5">
              {Array.from({ length: screenCount }).map((_, idx) => {
                const photoUrl = item.slotPhotos?.[idx] || null;
                const isBusy = uploadingSlot === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#3B322B] bg-[#241E1A] p-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt={`شاشة ${idx + 1}`}
                          className="w-9 h-9 rounded-md object-cover border border-white/20 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-md bg-[#0D0C0B] border border-white/15 shrink-0 flex items-center justify-center text-[9px] text-[#8A7D6F]">
                          فارغ
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#F5EFE6]">
                          شاشة {toArabicNum(idx + 1)}
                        </div>
                        <div className="text-[10px] text-[#A89A8A]">
                          {photoUrl ? 'صورة مدرجة' : 'شاشة سوداء فارغة'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerPhotoUpload(idx)}
                        className="h-7 px-2 rounded-lg bg-[#C9A356] hover:bg-[#D7B265] text-[#1A140B] text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <ImagePlus className="w-3 h-3" />
                        <span>{photoUrl ? 'تغيير' : 'إدراج صورة'}</span>
                      </button>
                      {photoUrl && (
                        <button
                          type="button"
                          onClick={() => onSetSlotPhoto(idx, null)}
                          className={`h-7 px-2 rounded-lg border text-[10px] font-medium cursor-pointer transition-colors ${subtleBtnClass}`}
                          title="إفراغ الشاشة وتركها سوداء"
                        >
                          تركه فارغاً
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* WRITABLE ARABIC NOTE TEXT */}
        {asset?.writable && (
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold text-[#D9B468]">
              الكتابة على الورقة / الملاحظة
            </label>
            <textarea
              rows={3}
              value={item.noteText || ''}
              onChange={(e) => onUpdate({ noteText: e.target.value })}
              placeholder="اكتب ملاحظتك هنا لتظهر مباشرة على الورقة ثلاثية الأبعاد..."
              className="w-full rounded-xl bg-[#1A1512] border border-[#443A32] p-2.5 text-xs text-[#F5EFE6] placeholder:text-[#8E8072] focus:outline-none focus:border-[#C9A356] resize-none leading-relaxed"
            />
          </div>
        )}

        {/* PHYSICAL CONTROLS (SCALE, ROTATION, CORNER CURL PHYSICS, PIN) */}
        <div className="rounded-xl bg-[#1A1512] border border-[#423830] p-2.5 flex flex-col gap-2.5">
          {/* Scale */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#C8B9A6]">الحجم</span>
              <span className="text-[#F5E6CE] font-semibold">
                {toArabicNum(Math.round(item.scale * 100))}٪
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.65}
              step={0.03}
              value={item.scale}
              onChange={(e) => onUpdate({ scale: Number(e.target.value) })}
              className="w-full accent-[#C9A356] cursor-pointer"
            />
          </div>

          {/* Paper-Corner Physics Curl */}
          {asset?.stiffness !== 'rigid' && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#C8B9A6]">انحناء وحركة طرف الورقة</span>
                <span className="text-[#F5E6CE] font-semibold">
                  {toArabicNum(Math.round(item.curlStrength * 100))}٪
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={item.curlStrength}
                onChange={(e) => onUpdate({ curlStrength: Number(e.target.value) })}
                className="w-full accent-[#C9A356] cursor-pointer"
              />
            </div>
          )}

          {/* Rotation */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#C8B9A6]">الميل ({toArabicNum(rotDeg)}°)</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdate({ rotation: item.rotation + (15 * Math.PI) / 180 })
                }
                className={`h-7 px-2 rounded-lg border text-[10px] flex items-center gap-1 cursor-pointer ${subtleBtnClass}`}
                title="تدوير ١٥ درجة"
              >
                <RotateCcw className="w-3 h-3" />
                <span>+١٥°</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ rotation: 0 })}
                className={`h-7 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${subtleBtnClass}`}
              >
                ٠°
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdate({ rotation: item.rotation - (15 * Math.PI) / 180 })
                }
                className={`h-7 px-2 rounded-lg border text-[10px] flex items-center gap-1 cursor-pointer ${subtleBtnClass}`}
                title="تدوير -١٥ درجة"
              >
                <RotateCw className="w-3 h-3" />
                <span>-١٥°</span>
              </button>
            </div>
          </div>

          {/* Board Pushpin Style */}
          {item.hostType === 'board' && asset?.stiffness !== 'rigid' && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-[#C8B9A6] flex items-center gap-1">
                <Pin className="w-3 h-3 text-[#D9B468]" />
                <span>الدبوس</span>
              </span>
              <div className="flex items-center gap-1">
                {PIN_STYLES.map((p) => {
                  const active = (item.pinStyle ?? 'brass') === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onUpdate({ pinStyle: p.id })}
                      className={`h-6 px-2 rounded-md text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#C9A356] text-[#1A140B] font-bold'
                          : `border ${subtleBtnClass}`
                      }`}
                    >
                      {p.dot && (
                        <span
                          className="w-2 h-2 rounded-full border border-black/30"
                          style={{ backgroundColor: p.dot }}
                        />
                      )}
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions: Lock & Delete */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdate({ locked: !item.locked })}
            className={`flex-1 h-8 border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${ctrlRadius} ${
              item.locked
                ? isNoir
                  ? 'bg-[#E56320]/20 border-[#E56320] text-[#F4EFE4]'
                  : 'bg-[#C9A356]/25 border-[#C9A356] text-[#F8E7C2]'
                : subtleBtnClass
            }`}
          >
            {item.locked ? (
              <>
                <Lock className={`w-3.5 h-3.5 ${accentTextClass}`} />
                <span>الموضع مثبّت</span>
              </>
            ) : (
              <>
                <Unlock className={`w-3.5 h-3.5 ${mutedTextClass}`} />
                <span>تثبيت المكان</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDelete}
            className={`h-8 px-3 border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${ctrlRadius} ${
              isNoir
                ? 'border-[#6B1D1D] bg-[#2D1011] hover:bg-[#441618] text-[#F2C6C6]'
                : 'border-[#6E3430] bg-[#3B1E1C] hover:bg-[#522724] text-[#F7C7C3]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف</span>
          </button>
        </div>
      </div>
    </div>
  );
};
