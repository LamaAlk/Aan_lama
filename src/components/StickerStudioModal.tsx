import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  ImagePlus,
  Layers,
  Paintbrush,
  RotateCcw,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyAutoBackgroundRemoval,
  exportStickerOutputUrls,
  ExtractedStickerElement,
  extractConnectedElements,
  loadImageElement,
  normalizeImageFile,
  paintBrushSegment,
  rebuildFramedStickerUrl,
  StickerFrameShape,
} from '../utils/stickerProcessor';
import { CalendarSticker, StickerScope } from '../utils/stickerStorage';
import { PATTERNS, patternBackground, patternStickerUrl } from './PatternLayer';
import { darkenHex } from '../utils/palette';

interface StickerStudioModalProps {
  isOpen: boolean;
  isDark: boolean;
  currentTabLabel: string;
  currentScope: Exclude<StickerScope, 'all'>;
  editingSticker?: CalendarSticker | null;
  onClose: () => void;
  onSaveSticker: (
    payload: Omit<CalendarSticker, 'id' | 'xPct' | 'yPx' | 'rotationDeg' | 'locked' | 'createdAt'> & {
      editingId?: string;
    }
  ) => void;
  onSaveMultipleStickers?: (
    items: Omit<CalendarSticker, 'id' | 'xPct' | 'yPx' | 'rotationDeg' | 'locked' | 'createdAt'>[]
  ) => void;
}

type StudioTool = 'erase' | 'restore' | 'wand';

const FRAME_COLORS = [
  '#FFFFFF',
  '#EFE7D8',
  '#E6E2F0',
  '#E4EFEA',
  '#E3ECF7',
  '#F6ECEE',
  '#C9C3D8',
  '#BFD6CC',
  '#D4AF37',
  '#454448',
  '#1C1B22',
];

export const StickerStudioModal: React.FC<StickerStudioModalProps> = ({
  isOpen,
  isDark,
  currentTabLabel,
  currentScope,
  editingSticker,
  onClose,
  onSaveSticker,
  onSaveMultipleStickers,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const origImageDataRef = useRef<ImageData | null>(null);
  const workImageDataRef = useRef<ImageData | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef<boolean>(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [originalDataUrl, setOriginalDataUrl] = useState<string>('');
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [undoCount, setUndoCount] = useState<number>(0);

  const [activeTool, setActiveTool] = useState<StudioTool>('erase');
  const [brushSize, setBrushSize] = useState<number>(20);
  const [bgTolerance, setBgTolerance] = useState<number>(42);
  const [removeInnerBg, setRemoveInnerBg] = useState<boolean>(false);

  const [hasFrame, setHasFrame] = useState<boolean>(false);
  const [frameShape, setFrameShape] = useState<StickerFrameShape>('contour');
  const [frameWidth, setFrameWidth] = useState<number>(6);
  const [frameColor, setFrameColor] = useState<string>('#FFFFFF');
  const [widthPx, setWidthPx] = useState<number>(130);
  const [scope, setScope] = useState<StickerScope>('all');

  const [extractedElements, setExtractedElements] = useState<ExtractedStickerElement[]>([]);
  const [selectedElemIds, setSelectedElemIds] = useState<string[]>([]);
  const [livePreviewUrl, setLivePreviewUrl] = useState<string>('');
  const [statusNote, setStatusNote] = useState<string>('');
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  const renderWorkToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const work = workImageDataRef.current;
    if (!canvas || !work) return;
    if (canvas.width !== work.width || canvas.height !== work.height) {
      canvas.width = work.width;
      canvas.height = work.height;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(work, 0, 0);
    }
  }, []);

  const refreshLivePreview = useCallback(async () => {
    const work = workImageDataRef.current;
    if (!work) {
      setLivePreviewUrl('');
      return;
    }
    const { finalDataUrl } = exportStickerOutputUrls(
      work,
      hasFrame,
      frameShape,
      frameWidth,
      frameColor
    );
    setLivePreviewUrl(finalDataUrl);
  }, [hasFrame, frameShape, frameWidth, frameColor]);

  const loadDataUrlIntoStudio = useCallback(
    async (dataUrl: string, cutoutOrCurrentUrl?: string) => {
      try {
        const origImg = await loadImageElement(dataUrl);
        const w = origImg.width || 300;
        const h = origImg.height || 300;

        const offOrig = document.createElement('canvas');
        offOrig.width = w;
        offOrig.height = h;
        const oCtx = offOrig.getContext('2d');
        if (!oCtx) return;
        oCtx.drawImage(origImg, 0, 0, w, h);
        const origData = oCtx.getImageData(0, 0, w, h);
        origImageDataRef.current = origData;

        if (cutoutOrCurrentUrl && cutoutOrCurrentUrl !== dataUrl) {
          const curImg = await loadImageElement(cutoutOrCurrentUrl);
          const offWork = document.createElement('canvas');
          offWork.width = curImg.width || w;
          offWork.height = curImg.height || h;
          const wCtx = offWork.getContext('2d');
          if (wCtx) {
            wCtx.drawImage(curImg, 0, 0);
            const curData = wCtx.getImageData(0, 0, offWork.width, offWork.height);
            // Align original canvas dimensions to match current cutout dimensions when editing a decomposed element
            const alignedOrig = document.createElement('canvas');
            alignedOrig.width = offWork.width;
            alignedOrig.height = offWork.height;
            const aCtx = alignedOrig.getContext('2d');
            if (aCtx) {
              aCtx.drawImage(curImg, 0, 0);
              origImageDataRef.current = aCtx.getImageData(0, 0, offWork.width, offWork.height);
            }
            workImageDataRef.current = curData;
            setCanvasSize({ w: offWork.width, h: offWork.height });
          }
        } else {
          workImageDataRef.current = new ImageData(new Uint8ClampedArray(origData.data), w, h);
          setCanvasSize({ w, h });
        }

        undoStackRef.current = [];
        setUndoCount(0);
        setOriginalDataUrl(dataUrl);
        setExtractedElements([]);
        setSelectedElemIds([]);
        setStatusNote('');

        requestAnimationFrame(() => {
          renderWorkToCanvas();
          refreshLivePreview();
        });
      } catch {
        setStatusNote('تعذر تحميل الصورة');
      }
    },
    [renderWorkToCanvas, refreshLivePreview]
  );

  // Sync modal open state with editingSticker or clean fresh state
  useEffect(() => {
    if (!isOpen) return;
    if (editingSticker) {
      setHasFrame(editingSticker.hasFrame);
      setFrameShape(editingSticker.frameShape);
      setFrameWidth(editingSticker.frameWidth);
      setFrameColor(editingSticker.frameColor);
      setWidthPx(editingSticker.widthPx);
      setScope(editingSticker.scope);
      loadDataUrlIntoStudio(editingSticker.originalDataUrl, editingSticker.cutoutDataUrl);
    } else {
      origImageDataRef.current = null;
      workImageDataRef.current = null;
      undoStackRef.current = [];
      setUndoCount(0);
      setOriginalDataUrl('');
      setCanvasSize({ w: 0, h: 0 });
      setHasFrame(false);
      setFrameShape('contour');
      setFrameWidth(6);
      setFrameColor('#FFFFFF');
      setWidthPx(130);
      setScope('all');
      setExtractedElements([]);
      setSelectedElemIds([]);
      setLivePreviewUrl('');
      setStatusNote('');
    }
  }, [isOpen, editingSticker, loadDataUrlIntoStudio]);

  // Update live preview whenever frame configuration changes
  useEffect(() => {
    if (!isOpen || !workImageDataRef.current) return;
    refreshLivePreview();
  }, [isOpen, hasFrame, frameShape, frameWidth, frameColor, refreshLivePreview]);

  if (!isOpen) return null;

  const pushUndoSnapshot = () => {
    const work = workImageDataRef.current;
    if (!work) return;
    const snap = new ImageData(new Uint8ClampedArray(work.data), work.width, work.height);
    undoStackRef.current = [...undoStackRef.current.slice(-14), snap];
    setUndoCount(undoStackRef.current.length);
  };

  const handleUndo = () => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    setUndoCount(undoStackRef.current.length);
    workImageDataRef.current = prev;
    setCanvasSize({ w: prev.width, h: prev.height });
    renderWorkToCanvas();
    refreshLivePreview();
  };

  const handleResetOriginal = () => {
    const orig = origImageDataRef.current;
    if (!orig) return;
    pushUndoSnapshot();
    workImageDataRef.current = new ImageData(
      new Uint8ClampedArray(orig.data),
      orig.width,
      orig.height
    );
    setCanvasSize({ w: orig.width, h: orig.height });
    renderWorkToCanvas();
    refreshLivePreview();
    setStatusNote('تمت استعادة الصورة الأصلية');
  };

  const handlePickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const normalized = await normalizeImageFile(file);
      await loadDataUrlIntoStudio(normalized.dataUrl);
    } catch {
      setStatusNote('تعذر قراءة الصورة، اختر صيغة PNG أو JPG');
    }
  };

  const handleAutoRemoveBackground = (samplePoint?: { x: number; y: number } | null) => {
    const work = workImageDataRef.current;
    if (!work) return;
    pushUndoSnapshot();
    const cleaned = applyAutoBackgroundRemoval(work, bgTolerance, removeInnerBg, samplePoint);
    workImageDataRef.current = cleaned;
    renderWorkToCanvas();
    refreshLivePreview();
    setStatusNote(samplePoint ? 'تمت إزالة اللون المحدد' : 'تمت إزالة الخلفية تلقائياً');
  };

  const handleDecomposeElements = () => {
    const work = workImageDataRef.current;
    if (!work) return;
    const items = extractConnectedElements(work, true, bgTolerance);
    setExtractedElements(items);
    if (items.length === 0) {
      setStatusNote('لم يتم العثور على عناصر منفصلة — جرب إزالة الخلفية أو الفصل بالفرشاة');
    } else {
      setSelectedElemIds([items[0].id]);
      setStatusNote(`تم تفكيك الصورة إلى ${items.length} عنصر — اختر العنصر المطلوب`);
    }
  };

  const handleSelectSingleElement = async (elem: ExtractedStickerElement) => {
    try {
      const img = await loadImageElement(elem.dataUrl);
      const c = document.createElement('canvas');
      c.width = img.width || elem.width;
      c.height = img.height || elem.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const elemData = ctx.getImageData(0, 0, c.width, c.height);

      pushUndoSnapshot();
      origImageDataRef.current = new ImageData(
        new Uint8ClampedArray(elemData.data),
        c.width,
        c.height
      );
      workImageDataRef.current = elemData;
      setCanvasSize({ w: c.width, h: c.height });
      renderWorkToCanvas();
      refreshLivePreview();
      setSelectedElemIds([elem.id]);
      setStatusNote('تم اختيار العنصر — يمكنك إضافة إطار أو تعديله بالفرشاة ثم إضافته');
    } catch {
      setStatusNote('تعذر تحميل العنصر');
    }
  };

  const toggleElementMultiSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedElemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const orig = origImageDataRef.current;
    const work = workImageDataRef.current;
    if (!canvas || !orig || !work) return;

    const pt = getCanvasCoords(e);

    if (activeTool === 'wand') {
      handleAutoRemoveBackground(pt);
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    pushUndoSnapshot();
    isDrawingRef.current = true;
    lastPtRef.current = pt;

    const radius = Math.max(2, (brushSize / 2) * (canvas.width / Math.max(120, canvas.getBoundingClientRect().width)));
    paintBrushSegment(orig, work, pt.x, pt.y, pt.x, pt.y, radius, activeTool);
    renderWorkToCanvas();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });

    if (!isDrawingRef.current || activeTool === 'wand') return;
    const orig = origImageDataRef.current;
    const work = workImageDataRef.current;
    if (!orig || !work) return;

    const pt = getCanvasCoords(e);
    const prev = lastPtRef.current || pt;
    const radius = Math.max(2, (brushSize / 2) * (canvas.width / Math.max(120, rect.width)));

    paintBrushSegment(orig, work, prev.x, prev.y, pt.x, pt.y, radius, activeTool);
    lastPtRef.current = pt;
    renderWorkToCanvas();
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    refreshLivePreview();
  };

  const handleSaveCurrent = () => {
    const work = workImageDataRef.current;
    if (!work) return;
    const { cutoutDataUrl, finalDataUrl } = exportStickerOutputUrls(
      work,
      hasFrame,
      frameShape,
      frameWidth,
      frameColor
    );

    onSaveSticker({
      editingId: editingSticker?.id,
      imageDataUrl: finalDataUrl,
      cutoutDataUrl,
      originalDataUrl: originalDataUrl || cutoutDataUrl,
      hasFrame,
      frameShape,
      frameWidth,
      frameColor,
      widthPx,
      scope,
    });
    onClose();
  };

  const handleSaveSelectedMultiple = async () => {
    if (!onSaveMultipleStickers) return;
    const chosen = extractedElements.filter((el) => selectedElemIds.includes(el.id));
    if (chosen.length === 0) return;

    const built = await Promise.all(
      chosen.map(async (el) => {
        const finalUrl = await rebuildFramedStickerUrl(
          el.dataUrl,
          hasFrame,
          frameShape,
          frameWidth,
          frameColor
        );
        return {
          imageDataUrl: finalUrl,
          cutoutDataUrl: el.dataUrl,
          originalDataUrl: el.dataUrl,
          hasFrame,
          frameShape,
          frameWidth,
          frameColor,
          widthPx,
          scope,
        };
      })
    );
    onSaveMultipleStickers(built);
    onClose();
  };

  const checkerboardStyle: React.CSSProperties = {
    backgroundImage: isDark
      ? 'linear-gradient(45deg, #25242E 25%, transparent 25%), linear-gradient(-45deg, #25242E 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #25242E 75%), linear-gradient(-45deg, transparent 75%, #25242E 75%)'
      : 'linear-gradient(45deg, #E9E9ED 25%, transparent 25%), linear-gradient(-45deg, #E9E9ED 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E9E9ED 75%), linear-gradient(-45deg, transparent 75%, #E9E9ED 75%)',
    backgroundSize: '14px 14px',
    backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1B22]/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        style={!isDark ? { color: darkenHex('#FFFFFF', 0.7) } : undefined}
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-2xl p-4 shadow-2xl space-y-3 dark:text-[#F4F4F6]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold font-alexandria">
              {editingSticker ? 'تعديل الملصق على مسطور' : 'إضافة صورة ملصق لمسطور'}
            </h2>
            <p className="text-[11px] opacity-75">
              إزالة الخلفية بالفرشاة أو تلقائياً، تفكيك الصورة لعناصر، وإضافة إطار بسُمكه ولونه ثم تثبيته في أي مكان
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-[#EEEEF0] dark:bg-[#282631] flex items-center justify-center cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handlePickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <section aria-label="مكتبة الأنماط" className="rounded-xl border border-[#E2DFDA] p-2 dark:border-[#3E332A]">
          <h3 className="mb-2 text-xs font-semibold">مكتبة الأنماط</h3>
          <div className="grid grid-cols-3 gap-2">
            {PATTERNS.map(pattern => (
              <button key={pattern.id} type="button" onClick={() => void loadDataUrlIntoStudio(patternStickerUrl(pattern.id))}
                className="flex flex-col gap-1 rounded-lg border border-[#E2DFDA] p-1 text-xs hover:border-[#8B6F47] dark:border-[#3E332A]">
                <span aria-hidden="true" className="h-8 w-full rounded bg-[#F6F1E7]" style={patternBackground(pattern.id)} />
                {pattern.label}
              </button>
            ))}
          </div>
        </section>

        {!originalDataUrl ? (
          /* Initial Image Drop / Pick State */
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handlePickFile(e.dataTransfer.files?.[0]);
            }}
            className="rounded-2xl bg-[#F4F4F6] dark:bg-[#282631] p-10 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <div
              style={{ backgroundColor: '#E6E2F0', color: darkenHex('#E6E2F0', 0.7) }}
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
            >
              <ImagePlus className="w-5 h-5" />
            </div>
            <div className="text-xs font-bold font-alexandria">
              اختر صورة أو اسحبها هنا لوضعها كملصق على مسطور
            </div>
            <div className="text-[11px] opacity-70">
              يدعم الصور الشفافة والملونة — يمكنك مسح الخلفية أو تفكيك العناصر داخل المحرر
            </div>
          </div>
        ) : (
          /* Main Two-Column Studio Workspace */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            {/* LEFT / CANVAS EDITOR & EXTRACTED ELEMENTS */}
            <div className="lg:col-span-7 space-y-2.5">
              {/* Brush & Magic Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 bg-[#F4F4F6] dark:bg-[#282631] rounded-xl p-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTool('erase')}
                    style={
                      activeTool === 'erase'
                        ? { backgroundColor: '#F6ECEE', color: darkenHex('#F6ECEE', 0.7) }
                        : undefined
                    }
                    className={`h-7 px-2 rounded-lg text-[11px] font-alexandria flex items-center gap-1 cursor-pointer ${
                      activeTool === 'erase' ? 'font-bold' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Eraser className="w-3 h-3" />
                    <span>فرشاة الحذف</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTool('restore')}
                    style={
                      activeTool === 'restore'
                        ? { backgroundColor: '#E4EFEA', color: darkenHex('#E4EFEA', 0.7) }
                        : undefined
                    }
                    className={`h-7 px-2 rounded-lg text-[11px] font-alexandria flex items-center gap-1 cursor-pointer ${
                      activeTool === 'restore' ? 'font-bold' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Paintbrush className="w-3 h-3" />
                    <span>فرشاة الإضافة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTool('wand')}
                    style={
                      activeTool === 'wand'
                        ? { backgroundColor: '#E6E2F0', color: darkenHex('#E6E2F0', 0.7) }
                        : undefined
                    }
                    className={`h-7 px-2 rounded-lg text-[11px] font-alexandria flex items-center gap-1 cursor-pointer ${
                      activeTool === 'wand' ? 'font-bold' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>نقر للخلفية</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoCount === 0}
                    className="h-7 px-2 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] text-[11px] font-alexandria flex items-center gap-1 cursor-pointer disabled:opacity-35"
                    title="تراجع"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>تراجع</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetOriginal}
                    className="h-7 px-2 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] text-[11px] font-alexandria flex items-center gap-1 cursor-pointer"
                    title="استعادة الأصل"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>الأصل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 px-2 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] text-[11px] font-alexandria cursor-pointer"
                  >
                    تغيير
                  </button>
                </div>
              </div>

              {/* Brush Size / Tolerance Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#F4F4F6] dark:bg-[#282631] rounded-xl px-2.5 py-2">
                {activeTool !== 'wand' ? (
                  <label className="flex items-center justify-between gap-2 text-[11px] font-alexandria">
                    <span className="shrink-0">حجم الفرشاة: {brushSize}</span>
                    <input
                      type="range"
                      min={4}
                      max={64}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="flex-1 accent-[#C9C3D8] cursor-pointer"
                    />
                  </label>
                ) : (
                  <div className="text-[11px] opacity-80 flex items-center">
                    انقر فوق لون الخلفية بالصورة لإزالته فوراً
                  </div>
                )}

                <label className="flex items-center justify-between gap-2 text-[11px] font-alexandria">
                  <span className="shrink-0">حساسية الإزالة: {bgTolerance}</span>
                  <input
                    type="range"
                    min={10}
                    max={110}
                    value={bgTolerance}
                    onChange={(e) => setBgTolerance(Number(e.target.value))}
                    className="flex-1 accent-[#BFD6CC] cursor-pointer"
                  />
                </label>
              </div>

              {/* Interactive Canvas Surface */}
              <div
                style={checkerboardStyle}
                className="relative rounded-2xl p-3 flex items-center justify-center min-h-[260px] max-h-[340px] overflow-hidden"
              >
                <div className="relative inline-flex items-center justify-center">
                  <canvas
                    ref={canvasRef}
                    width={canvasSize.w || 300}
                    height={canvasSize.h || 300}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    onPointerLeave={() => {
                      setCursorPos(null);
                      handleCanvasPointerUp();
                    }}
                    className={`max-w-full max-h-[310px] w-auto h-auto touch-none select-none ${
                      activeTool === 'wand' ? 'cursor-crosshair' : 'cursor-none'
                    }`}
                  />
                  {cursorPos && activeTool !== 'wand' && (
                    <div
                      style={{
                        left: cursorPos.x,
                        top: cursorPos.y,
                        width: brushSize,
                        height: brushSize,
                        transform: 'translate(-50%, -50%)',
                        boxShadow:
                          activeTool === 'erase'
                            ? '0 0 0 1.5px rgba(210, 70, 90, 0.9), inset 0 0 0 1px rgba(255,255,255,0.85)'
                            : '0 0 0 1.5px rgba(60, 150, 105, 0.9), inset 0 0 0 1px rgba(255,255,255,0.85)',
                      }}
                      className="pointer-events-none absolute rounded-full"
                    />
                  )}
                </div>
              </div>

              {/* Quick Action Buttons: Auto Remove Bg + Decompose Image Into Elements */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAutoRemoveBackground(null)}
                  style={{ backgroundColor: '#E4EFEA', color: darkenHex('#E4EFEA', 0.7) }}
                  className="h-8 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>إزالة الخلفية تلقائياً</span>
                </button>

                <button
                  type="button"
                  onClick={handleDecomposeElements}
                  style={{ backgroundColor: '#E6E2F0', color: darkenHex('#E6E2F0', 0.7) }}
                  className="h-8 px-3 rounded-xl text-xs font-alexandria font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>تفكيك الصورة إلى عناصر</span>
                </button>

                <label className="inline-flex items-center gap-1.5 text-[11px] font-alexandria cursor-pointer select-none px-1">
                  <input
                    type="checkbox"
                    checked={removeInnerBg}
                    onChange={(e) => setRemoveInnerBg(e.target.checked)}
                    className="accent-[#C9C3D8] rounded"
                  />
                  <span>إزالة نفس اللون من الداخل</span>
                </label>
              </div>

              {statusNote && (
                <div className="text-[11px] font-alexandria opacity-85 px-1">
                  {statusNote}
                </div>
              )}

              {/* Extracted Elements Grid (when decomposed) */}
              {extractedElements.length > 0 && (
                <div className="bg-[#F4F4F6] dark:bg-[#282631] rounded-2xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold font-alexandria">
                      العناصر المستخرجة ({extractedElements.length}) — اختر العنصر المراد
                    </span>
                    {onSaveMultipleStickers && selectedElemIds.length > 1 && (
                      <button
                        type="button"
                        onClick={handleSaveSelectedMultiple}
                        style={{ backgroundColor: '#E4EFEA', color: darkenHex('#E4EFEA', 0.7) }}
                        className="h-7 px-2.5 rounded-lg text-[11px] font-alexandria font-bold cursor-pointer"
                      >
                        إضافة المحددة ({selectedElemIds.length})
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-40 overflow-y-auto">
                    {extractedElements.map((el) => {
                      const isSel = selectedElemIds.includes(el.id);
                      return (
                        <div
                          key={el.id}
                          onClick={() => handleSelectSingleElement(el)}
                          style={
                            isSel
                              ? { backgroundColor: '#E6E2F0' }
                              : undefined
                          }
                          className={`relative rounded-xl p-1.5 cursor-pointer flex items-center justify-center aspect-square transition-transform hover:scale-[1.03] ${
                            isSel ? '' : 'bg-[#FFFFFF] dark:bg-[#1D1C24]'
                          }`}
                        >
                          <img
                            src={el.dataUrl}
                            alt=""
                            className="max-w-full max-h-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={(e) => toggleElementMultiSelect(el.id, e)}
                            style={
                              isSel
                                ? { backgroundColor: '#C9C3D8', color: darkenHex('#C9C3D8', 0.7) }
                                : undefined
                            }
                            className={`absolute top-1 left-1 w-4 h-4 rounded-full flex items-center justify-center text-[9px] cursor-pointer ${
                              isSel ? '' : 'bg-[#EEEEF0] dark:bg-[#282631] opacity-60 hover:opacity-100'
                            }`}
                            title="تحديد متعدد"
                          >
                            {isSel && <Check className="w-2.5 h-2.5" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT / LIVE STICKER PREVIEW + FRAME CUSTOMIZER + SAVE */}
            <div className="lg:col-span-5 space-y-2.5 bg-[#F4F4F6] dark:bg-[#282631] rounded-2xl p-3">
              <div className="text-xs font-bold font-alexandria">معاينة الملصق والإطار</div>

              {/* Final Sticker Preview Box */}
              <div
                style={checkerboardStyle}
                className="rounded-xl p-4 min-h-[150px] flex items-center justify-center overflow-hidden"
              >
                {livePreviewUrl && (
                  <div
                    style={{
                      width: `${Math.min(180, widthPx)}px`,
                      ...(hasFrame && frameShape !== 'contour'
                        ? {
                            borderStyle: 'solid',
                            borderWidth: `${frameWidth}px`,
                            borderColor: frameColor,
                            borderRadius: frameShape === 'circle' ? '9999px' : '16px',
                            overflow: 'hidden',
                          }
                        : {}),
                    }}
                    className="inline-flex items-center justify-center transition-all"
                  >
                    <img
                      src={livePreviewUrl}
                      alt="معاينة الملصق"
                      className={`w-full h-auto block ${
                        hasFrame && frameShape === 'circle'
                          ? 'aspect-square object-cover'
                          : 'object-contain'
                      }`}
                    />
                  </div>
                )}
              </div>

              {/* Optional Frame Controls */}
              <div className="bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-xl p-2.5 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-bold font-alexandria">وضع إطار للصورة</span>
                  <input
                    type="checkbox"
                    checked={hasFrame}
                    onChange={(e) => setHasFrame(e.target.checked)}
                    className="w-4 h-4 accent-[#C9C3D8] cursor-pointer"
                  />
                </label>

                {hasFrame && (
                  <div className="space-y-2 pt-1">
                    {/* Frame Shape */}
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'contour', label: 'محيط الشكل' },
                          { id: 'rounded', label: 'مستطيل ناعم' },
                          { id: 'circle', label: 'دائري' },
                        ] as { id: StickerFrameShape; label: string }[]
                      ).map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => setFrameShape(sh.id)}
                          style={
                            frameShape === sh.id
                              ? { backgroundColor: '#E6E2F0', color: darkenHex('#E6E2F0', 0.7) }
                              : undefined
                          }
                          className={`h-7 rounded-lg text-[10.5px] font-alexandria cursor-pointer ${
                            frameShape === sh.id
                              ? 'font-bold'
                              : 'bg-[#F4F4F6] dark:bg-[#282631] opacity-80'
                          }`}
                        >
                          {sh.label}
                        </button>
                      ))}
                    </div>

                    {/* Frame Width */}
                    <label className="flex items-center justify-between gap-2 text-[11px] font-alexandria">
                      <span className="shrink-0">سمك الإطار: {frameWidth} px</span>
                      <input
                        type="range"
                        min={1}
                        max={24}
                        value={frameWidth}
                        onChange={(e) => setFrameWidth(Number(e.target.value))}
                        className="flex-1 accent-[#C9C3D8] cursor-pointer"
                      />
                    </label>

                    {/* Frame Color Swatches + Custom Color Picker */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-alexandria">
                        <span>لون الإطار</span>
                        <input
                          type="color"
                          aria-label="اختيار لون مخصص للإطار"
                          value={frameColor}
                          onChange={(e) => setFrameColor(e.target.value)}
                          className="w-6 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {FRAME_COLORS.map((c) => {
                          const active = frameColor.toLowerCase() === c.toLowerCase();
                          return (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setFrameColor(c)}
                              style={{
                                backgroundColor: c,
                                boxShadow: active
                                  ? '0 0 0 2px #454448'
                                  : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                              }}
                              className="w-5 h-5 rounded-full cursor-pointer transition-transform hover:scale-110"
                              aria-label={`لون ${c}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Sticker Size & Page Visibility */}
              <div className="bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-xl p-2.5 space-y-2">
                <label className="flex items-center justify-between gap-2 text-[11px] font-alexandria">
                  <span className="shrink-0">الحجم على الصفحة: {widthPx} px</span>
                  <input
                    type="range"
                    min={56}
                    max={300}
                    step={4}
                    value={widthPx}
                    onChange={(e) => setWidthPx(Number(e.target.value))}
                    className="flex-1 accent-[#BFD6CC] cursor-pointer"
                  />
                </label>

                <div className="space-y-1">
                  <div className="text-[11px] font-alexandria opacity-80">الظهور في مسطور:</div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      style={
                        scope === 'all'
                          ? { backgroundColor: '#E4EFEA', color: darkenHex('#E4EFEA', 0.7) }
                          : undefined
                      }
                      className={`h-7 px-2 rounded-lg text-[10.5px] font-alexandria cursor-pointer ${
                        scope === 'all'
                          ? 'font-bold'
                          : 'bg-[#F4F4F6] dark:bg-[#282631] opacity-80'
                      }`}
                    >
                      كامل صفحة مسطور
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope(currentScope)}
                      style={
                        scope !== 'all'
                          ? { backgroundColor: '#E3ECF7', color: darkenHex('#E3ECF7', 0.7) }
                          : undefined
                      }
                      className={`h-7 px-2 rounded-lg text-[10.5px] font-alexandria cursor-pointer ${
                        scope !== 'all'
                          ? 'font-bold'
                          : 'bg-[#F4F4F6] dark:bg-[#282631] opacity-80'
                      }`}
                    >
                      {currentTabLabel} فقط
                    </button>
                  </div>
                </div>
              </div>

              {/* Primary Add / Save Button */}
              <button
                type="button"
                onClick={handleSaveCurrent}
                style={{ backgroundColor: '#E4EFEA', color: darkenHex('#E4EFEA', 0.7) }}
                className="w-full h-9 rounded-xl text-xs font-alexandria font-bold cursor-pointer hover:opacity-95 transition-opacity"
              >
                {editingSticker ? 'حفظ تعديلات الملصق' : 'إضافة للصفحة وتحريك لمكانه'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
