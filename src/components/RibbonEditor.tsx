/**
 * «التعديل والإضافة»: the ribbon editor — a checkered board showing the ribbon, and beside it the
 * tools: a new ribbon, take its background off (or one colour), soften its edges, size, move, turn
 * and tilt, its text (size, font, flat / raised / pressed look), a font of her own, a picture laid
 * over it; and below, every ribbon already added, to pick and edit.
 */
import React, { useRef, useState } from 'react';
import { CalendarStylePreferences, NotebookBookmark } from '../types';
import bandUrl from '../assets/brand/strap-band-plain.webp';
import plansBandUrl from '../assets/brand/plans-strap-band.webp';
import { RIBBON_COLORS, TINT, editorTransform, ensureStrapFont } from './NotebookRibbons';
import { FONT_STACKS, StrapTint, letterLook, strapImgFilter } from './StrapLook';
import { removeBackground } from './RibbonsPanel';
import { ShowChecks } from './ShowChecks';

const loadImg = (url: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('img'));
    i.src = url;
  });

/** Run a pixel edit on a picture and hand back the new picture. */
const editPicture = async (url: string, fn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const img = await loadImg(url);
  const k = Math.min(1, 700 / img.naturalHeight);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return url;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  fn(ctx, c.width, c.height);
  return c.toDataURL('image/webp', 0.92);
};

const removeColor = (ctx: CanvasRenderingContext2D, w: number, h: number, rgb: [number, number, number], tol = 56) => {
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (Math.hypot(d[i] - rgb[0], d[i + 1] - rgb[1], d[i + 2] - rgb[2]) < tol) d[i + 3] = 0;
  }
  ctx.putImageData(im, 0, 0);
};

/** Soft edges: the picture's rim fades over a few pixels. */
const softEdges = (ctx: CanvasRenderingContext2D, w: number, h: number, px: number) => {
  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  src.getContext('2d')!.drawImage(ctx.canvas, 0, 0);
  const blur = document.createElement('canvas');
  blur.width = w;
  blur.height = h;
  const bctx = blur.getContext('2d')!;
  bctx.filter = `blur(${px}px)`;
  bctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(blur, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
};

const CHECK: React.CSSProperties = {
  backgroundColor: '#8C99A6',
  backgroundImage: 'conic-gradient(#A9B6C3 25%, #8C99A6 0 50%, #A9B6C3 0 75%, #8C99A6 0)',
  backgroundSize: '16px 16px',
};

const Pill: React.FC<{ value: number; min: number; max: number; onChange: (v: number) => void; label: string; disabled?: boolean }> = ({
  value,
  min,
  max,
  onChange,
  label,
  disabled,
}) => (
  <input
    type="range"
    min={min}
    max={max}
    value={value}
    disabled={disabled}
    aria-label={label}
    onChange={(e) => onChange(Number(e.target.value))}
    className="flex-1 min-w-0 h-[16px] appearance-none rounded-full bg-[#C6C6C6] accent-[#8A8A8A] cursor-pointer disabled:opacity-40 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-[16px] [&::-webkit-slider-thumb]:h-[16px] [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#8A8A8A]"
  />
);

const rowLine = 'border-t border-[#D2D2D2] dark:border-[#34312C] py-[3px] flex items-center gap-1.5 text-[11px] text-[#1A1917] dark:text-[#F3EFE6]';

export const RibbonEditor: React.FC<{
  bookmarks: NotebookBookmark[];
  spreadIds: string[];
  activeSpreadIdx: number;
  onChange: (next: NotebookBookmark[]) => void;
  calPrefs?: CalendarStylePreferences;
  onUpdateCalPrefs?: (patch: Partial<CalendarStylePreferences>) => void;
}> = ({ bookmarks, spreadIds, activeSpreadIdx, onChange, calPrefs, onUpdateCalPrefs }) => {
  const [sel, setSel] = useState<string>(bookmarks[0]?.id || 'plans');
  const [busy, setBusy] = useState(false);
  // the board's own zoom: only how it is seen, the ribbon stays exactly where it is
  const [zoom, setZoom] = useState(1);
  const colorRef = useRef<HTMLInputElement>(null);
  const isPlans = sel === 'plans';
  const b = bookmarks.find((x) => x.id === sel);
  const nameOf = (x: NotebookBookmark, i: number) => x.label || `Bookmark${1191 + i}`;

  const patch = (p: Partial<NotebookBookmark>) => b && onChange(bookmarks.map((x) => (x.id === b.id ? { ...x, ...p } : x)));
  const addNew = () => {
    const spreadId = spreadIds[Math.min(activeSpreadIdx, spreadIds.length - 1)];
    if (!spreadId) return;
    const nb: NotebookBookmark = {
      id: `rb_${Date.now().toString(36)}`,
      spreadId,
      kind: 'section',
      label: `Bookmark${1191 + bookmarks.length}`,
      color: RIBBON_COLORS[bookmarks.length % RIBBON_COLORS.length],
      show: 'cover-all',
    };
    onChange([...bookmarks, nb]);
    setSel(nb.id);
  };
  const currentUrl = isPlans ? calPrefs?.plansStrapBandImageUrl || plansBandUrl : b?.imageUrl || bandUrl;
  const setUrl = (u: string) => (isPlans ? onUpdateCalPrefs?.({ plansStrapBandImageUrl: u }) : patch({ imageUrl: u }));
  const run = async (fn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    if (busy) return;
    setBusy(true);
    try {
      setUrl(await editPicture(currentUrl, fn));
    } catch {
      /* leave the picture as it is */
    } finally {
      setBusy(false);
    }
  };
  const byColor = async () => {
    const pick = async (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      await run((c, w, h) => removeColor(c, w, h, [(n >> 16) & 255, (n >> 8) & 255, n & 255]));
    };
    const ED = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (ED) {
      try {
        const r = await new ED().open();
        await pick(r.sRGBHex);
      } catch {
        /* cancelled */
      }
    } else colorRef.current?.click();
  };
  const readFile = (f: File, max: number, cb: (d: string) => void) => {
    if (f.size > max) return;
    const fr = new FileReader();
    fr.onload = () => cb(String(fr.result || ''));
    fr.readAsDataURL(f);
  };

  const sx = isPlans ? calPrefs?.plansRibbonScalePct ?? 100 : b?.imgScaleX ?? 100;
  const view = b || ({ id: 'p', spreadId: '', kind: 'section', color: RIBBON_COLORS[0] } as NotebookBookmark);

  return (
    <div dir="rtl" className="flex gap-3 items-stretch" style={{ height: 'min(500px, calc(100vh - 120px))' }}>
      {/* the tools, on the right */}
      <div className="w-[236px] shrink-0 flex flex-col overflow-y-auto [scrollbar-width:none] font-alexandria">
        <button
          type="button"
          onClick={addNew}
          className="h-[22px] rounded-[4px] bg-[#E2E2E2] dark:bg-[#2A2723] border border-[#C9C9C9] dark:border-[#3A3630] text-[11px] cursor-pointer mb-2"
        >
          جديد
        </button>
        <div className="flex items-center justify-around text-[11px] font-bold mb-1">
          <button type="button" onClick={() => void run((c, w, h) => removeBackground(c, w, h))} className="cursor-pointer" disabled={busy}>
            إزالة خلفية
          </button>
          <button type="button" onClick={() => void byColor()} className="cursor-pointer" disabled={busy}>
            إزالة حسب اللون
          </button>
          <input ref={colorRef} type="color" aria-label="اللون المراد إزالته" className="sr-only" onChange={(e) => {
            const n = parseInt(e.target.value.slice(1), 16);
            void run((c, w, h) => removeColor(c, w, h, [(n >> 16) & 255, (n >> 8) & 255, n & 255]));
          }} />
        </div>
        <div className="flex items-center gap-1.5 text-[11px] mb-1">
          <span>نعومة الحواف</span>
          <Pill label="نعومة الحواف" value={0} min={0} max={8} disabled={busy} onChange={(v) => v > 0 && void run((c, w, h) => softEdges(c, w, h, v))} />
        </div>

        <div className="flex items-center gap-1.5 py-[3px]">
          <span className="w-[34px] text-[9px] font-semibold">SIZE</span>
          <span className="text-[11px]">↕</span>
          <Pill label="الارتفاع" value={isPlans ? sx : b?.imgScaleY ?? 100} min={20} max={200} disabled={!b && !isPlans} onChange={(v) => (isPlans ? onUpdateCalPrefs?.({ plansRibbonScalePct: Math.max(60, Math.min(160, v)) }) : patch({ imgScaleY: v }))} />
          <span className="text-[11px]">↔</span>
          <Pill label="العرض" value={sx} min={20} max={200} disabled={!b && !isPlans} onChange={(v) => (isPlans ? onUpdateCalPrefs?.({ plansRibbonScalePct: Math.max(60, Math.min(160, v)) }) : patch({ imgScaleX: v }))} />
        </div>
        <div className="flex items-center gap-1.5 py-[3px] border-t border-[#D2D2D2] dark:border-[#34312C]">
          <span className="w-[34px] text-[9px] font-semibold">MOVE</span>
          <span className="text-[11px]">↕</span>
          <Pill label="تحريك رأسي" value={isPlans ? calPrefs?.plansStrapYPx ?? 0 : b?.imgDy ?? 0} min={-60} max={60} disabled={!b && !isPlans} onChange={(v) => (isPlans ? onUpdateCalPrefs?.({ plansStrapYPx: v }) : patch({ imgDy: v }))} />
          <span className="text-[11px]">↔</span>
          <Pill label="تحريك أفقي" value={isPlans ? calPrefs?.plansStrapOffsetPx ?? 0 : b?.imgDx ?? 0} min={-60} max={60} disabled={!b && !isPlans} onChange={(v) => (isPlans ? onUpdateCalPrefs?.({ plansStrapOffsetPx: v }) : patch({ imgDx: v }))} />
        </div>
        <div className="flex items-center gap-1.5 py-[3px] border-t border-[#D2D2D2] dark:border-[#34312C]">
          <span className="w-[34px] text-[12px] font-bold">Y↺</span>
          <Pill label="ميلان" value={b?.imgTilt ?? 0} min={-30} max={30} disabled={!b} onChange={(v) => patch({ imgTilt: v })} />
          <span className="text-[11px]">⏱</span>
          <Pill label="تدوير" value={b?.imgRot ?? 0} min={-180} max={180} disabled={!b} onChange={(v) => patch({ imgRot: v })} />
        </div>

        <div className={rowLine}>
          <span className="shrink-0">النص :</span>
          <input
            value={b?.text ?? b?.label ?? ''}
            disabled={!b}
            onChange={(e) => patch({ text: e.target.value.slice(0, 24) })}
            aria-label="النص"
            className="flex-1 min-w-0 bg-transparent outline-none"
          />
        </div>
        <div className={rowLine}>
          <span className="shrink-0">الحجم :</span>
          <Pill label="حجم الخط" value={b?.textSize ?? 12} min={6} max={30} disabled={!b} onChange={(v) => patch({ textSize: v })} />
        </div>
        <div className={rowLine}>
          <span className="shrink-0">الخط :</span>
          <select
            value={b?.textFont ?? 'default'}
            disabled={!b}
            onChange={(e) => patch({ textFont: e.target.value as NotebookBookmark['textFont'] })}
            aria-label="الخط"
            className="flex-1 min-w-0 bg-transparent outline-none"
          >
            <option value="default">الافتراضي</option>
            <option value="naskh">نسخ</option>
            <option value="script">رقعة</option>
            {b?.fontName && <option value="custom">خطك المحمّل</option>}
          </select>
        </div>
        <div className={rowLine}>
          <span className="shrink-0">النمط :</span>
          <select
            value={b?.textStyle ?? 'flat'}
            disabled={!b}
            onChange={(e) => patch({ textStyle: e.target.value as NotebookBookmark['textStyle'] })}
            aria-label="نمط الكتابة"
            className="flex-1 min-w-0 bg-transparent outline-none"
          >
            <option value="flat">عادي</option>
            <option value="deboss">غائر في الجلد</option>
            <option value="emboss">بارز من الجلد</option>
          </select>
        </div>
        <label className={`${rowLine} relative cursor-pointer ${!b ? 'opacity-50' : ''}`}>
          <span>تحميل خط :</span>
          <input
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            disabled={!b}
            aria-label="تحميل خط"
            className="absolute inset-0 opacity-0 cursor-pointer"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              readFile(f, 700_000, (d) => {
                const fontName = `RibbonFont_${Date.now().toString(36)}`;
                ensureStrapFont(fontName, d);
                patch({ fontUrl: d, fontName, textFont: 'custom' });
              });
            }}
          />
        </label>
        <label className={`${rowLine} relative cursor-pointer ${!b ? 'opacity-50' : ''}`}>
          <span>إضافة صورة فوقها</span>
          <input
            type="file"
            accept="image/*"
            disabled={!b}
            aria-label="إضافة صورة فوق الشريط"
            className="absolute inset-0 opacity-0 cursor-pointer"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) readFile(f, 3_000_000, (d) => patch({ overUrl: d }));
            }}
          />
        </label>
        {b?.overUrl && (
          <button type="button" onClick={() => patch({ overUrl: undefined })} className="text-[10px] text-[#9A2626] text-right cursor-pointer py-0.5">
            إزالة الصورة العلوية
          </button>
        )}

        {b && (
          <div className="border-t border-[#D2D2D2] dark:border-[#34312C] py-1.5">
            <ShowChecks b={b} onPatch={patch} />
          </div>
        )}

        <div className="mt-auto pt-3">
          <div className="h-[26px] rounded-[4px] bg-[#DADADA] dark:bg-[#2A2723] border border-[#C6C6C6] dark:border-[#3A3630] text-[11px] flex items-center justify-center">
            استعراض والتعديل على المضاف مسبقا
          </div>
          <ul className="text-[11px] text-center">
            {bookmarks.map((x, i) => (
              <li key={x.id} className="border-b border-[#8C8C8C]">
                <button type="button" onClick={() => setSel(x.id)} aria-pressed={sel === x.id} className={`w-full h-[24px] cursor-pointer ${sel === x.id ? 'font-bold bg-black/5' : ''}`}>
                  {nameOf(x, i)}
                </button>
              </li>
            ))}
            <li className="border-b border-[#8C8C8C]">
              <button type="button" onClick={() => setSel('plans')} aria-pressed={isPlans} className={`w-full h-[24px] cursor-pointer ${isPlans ? 'font-bold bg-black/5' : ''}`}>
                شريط الخطط
              </button>
            </li>
          </ul>
        </div>
      </div>

      {/* the checkered board, on the left */}
      <div
        className="flex-1 min-w-0 border border-[#444] relative overflow-hidden flex items-start justify-center"
        style={CHECK}
        onWheel={(e) => setZoom((z) => Math.max(0.4, Math.min(3, z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))))}
      >
        <div className="absolute top-1.5 left-1.5 z-10 flex items-center gap-1" dir="ltr">
          {[
            { t: '+', l: 'تكبير', f: () => setZoom((z) => Math.min(3, z * 1.25)) },
            { t: '−', l: 'تصغير', f: () => setZoom((z) => Math.max(0.4, z / 1.25)) },
            { t: '1:1', l: 'الحجم الأصلي', f: () => setZoom(1) },
          ].map((x) => (
            <button
              key={x.l}
              type="button"
              onClick={x.f}
              aria-label={x.l}
              title={x.l}
              className="min-w-[22px] h-[22px] px-1 rounded bg-white/85 text-[11px] font-bold text-[#1A1917] cursor-pointer shadow"
            >
              {x.t}
            </button>
          ))}
        </div>
        <div className="relative h-[78%] mt-[6%]" style={{ transform: `${isPlans ? '' : editorTransform(view)} scale(${zoom})`, transformOrigin: '50% 0' }}>
          <img
            src={currentUrl}
            alt=""
            draggable={false}
            className="block h-full w-auto select-none pointer-events-none"
            style={{ filter: isPlans ? undefined : strapImgFilter(view.colorHex, view.imageUrl ? 'none' : TINT[view.color] || 'none') }}
          />
          {!isPlans && <StrapTint src={currentUrl} colorHex={view.colorHex} glossPct={view.glossPct} className="inset-0" />}
          {!isPlans && view.overUrl && <img src={view.overUrl} alt="" draggable={false} className="absolute left-1/2 top-[38%] w-[70%] -translate-x-1/2 pointer-events-none" />}
          {!isPlans && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-[6px] bottom-[10%] flex justify-center overflow-hidden whitespace-nowrap font-bold leading-none"
              style={{
                writingMode: 'vertical-rl',
                textOrientation: 'sideways',
                fontSize: (view.textSize ?? 12) * 1.6,
                fontFamily: view.textFont === 'custom' && view.fontName ? `'${view.fontName}', ${FONT_STACKS.default}` : FONT_STACKS[view.textFont && view.textFont !== 'custom' ? view.textFont : 'default'],
                ...letterLook(view.textStyle, calPrefs?.pbrLightAngleDeg ?? 45),
              }}
            >
              {view.text ?? view.label}
            </span>
          )}
        </div>
        {busy && <span className="absolute bottom-1 right-2 text-[10px] text-white/90">...</span>}
      </div>
    </div>
  );
};
