/**
 * «الأشرطة» — the straps manager, opened from the materials dial.
 * Add a section strap (its name, from which page to which page, and her own picture if she likes),
 * and see every strap on the book: change its picture, size and place, and where its body shows
 * (on the cover only; the cover and the section's first page; or the cover and all its pages).
 * A picture she adds has its plain background taken off.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2, X } from 'lucide-react';
import { CalendarStylePreferences, NotebookBookmark, NotebookCoverItem } from '../types';
import { CoverEditor } from './CoverEditor';
import bandUrl from '../assets/brand/strap-band-plain.webp';
import plansBandUrl from '../assets/brand/plans-strap-band.webp';
import { RibbonEditor } from './RibbonEditor';
import { ShowChecks } from './ShowChecks';
import { MAX_NOTEBOOK_PAGES, RIBBON_COLORS, TINT, defaultSlot, nextSectionName, toAr } from './NotebookRibbons';

/** Take the plain background off a strap picture: everything joined to the picture's edges that
 *  is close to the edge colour becomes transparent (with a soft rim). Pictures that already have a
 *  transparent background are left as they are. */
export const removeBackground = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const at = (x: number, y: number) => (y * w + x) * 4;
  // already cut out?
  const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  if (corners.some((k) => d[k + 3] < 20)) return;
  // the edge colour: the average of the border pixels
  let r = 0, g = 0, b = 0, n = 0;
  const edge = (x: number, y: number) => {
    const k = at(x, y);
    r += d[k]; g += d[k + 1]; b += d[k + 2]; n++;
  };
  for (let x = 0; x < w; x++) { edge(x, 0); edge(x, h - 1); }
  for (let y = 0; y < h; y++) { edge(0, y); edge(w - 1, y); }
  r /= n; g /= n; b /= n;
  const TOL = 48;
  const near = (k: number) => Math.hypot(d[k] - r, d[k + 1] - g, d[k + 2] - b) < TOL;
  const gone = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (gone[p] || !near(p * 4)) return;
    gone[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  for (let p = 0; p < w * h; p++) {
    if (gone[p]) { d[p * 4 + 3] = 0; continue; }
    // a soft rim where the picture meets the removed background
    const x = p % w, y = (p - x) / w;
    const nb = (x > 0 && gone[p - 1]) || (x < w - 1 && gone[p + 1]) || (y > 0 && gone[p - w]) || (y < h - 1 && gone[p + w]);
    if (nb) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * 0.55);
  }
  ctx.putImageData(img, 0, 0);
};

/** Read a strap picture: at most 700 px tall, its plain background taken off. */
const readStrapImage = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('read'));
    fr.onload = () => {
      const raw = String(fr.result || '');
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        const k = Math.min(1, 700 / img.naturalHeight);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(raw);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        try {
          removeBackground(ctx, c.width, c.height);
        } catch {
          /* leave it as it is */
        }
        resolve(c.toDataURL('image/webp', 0.9));
      };
      img.src = raw;
    };
    fr.readAsDataURL(file);
  });


const field =
  'h-7 px-2 rounded-md bg-white dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[11px] text-[#1A1917] dark:text-[#F3EFE6] outline-none focus:border-[#C5A572]';
const label = 'text-[10px] font-alexandria font-semibold text-[#57534E] dark:text-[#B8B2A6]';

const Slider: React.FC<{
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ name, value, min, max, step = 1, unit = '', onChange }) => (
  <label className="flex items-center gap-1.5 min-w-0">
    <span className={`${label} w-[38px] shrink-0`}>{name}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={name}
      className="flex-1 min-w-0 h-1.5 accent-[#8B6F47] cursor-pointer"
    />
    <span className="w-9 text-[9px] font-mono tabular-nums text-[#57534E] dark:text-[#B8B2A6] text-left">
      {Math.round(value)}
      {unit}
    </span>
  </label>
);

/** The picture of a strap: its picture (or the leather band), a clear «صورة» button that opens
 *  the photo album / files, and «إزالة» to go back to the leather. Works with a finger too
 *  (the file input is not display:none, which some phones refuse to open). */
const PictureSlot: React.FC<{ src: string; filter?: string; custom: boolean; onPick: (d: string) => void; onClear: () => void }> = ({
  src,
  filter,
  custom,
  onPick,
  onClear,
}) => {
  const [busy, setBusy] = useState(false);
  const pick = (f: File) => {
    setBusy(true);
    void readStrapImage(f)
      .then(onPick)
      .finally(() => setBusy(false));
  };
  return (
    <div className="shrink-0 w-[54px] flex flex-col items-center gap-1">
      <label
        title="صورة للشريط من الألبوم"
        className="relative w-[54px] h-[60px] rounded-md bg-[#EFEDE8] dark:bg-[#24211D] flex items-center justify-center overflow-hidden cursor-pointer"
      >
        {busy ? (
          <span className="text-[10px] font-mono text-[#57534E]">...</span>
        ) : (
          <img src={src} alt="" className="h-[54px] w-auto object-contain" style={{ filter }} />
        )}
        <input
          type="file"
          accept="image/*"
          aria-label="صورة للشريط من الألبوم"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) pick(f);
          }}
        />
      </label>
      {custom ? (
        <button
          type="button"
          onClick={onClear}
          className="w-full h-5 rounded bg-[#EFEDE8] dark:bg-[#24211D] text-[9px] font-alexandria text-[#9A2626] cursor-pointer"
        >
          إزالة الصورة
        </button>
      ) : (
        <label className="relative w-full h-5 rounded bg-[#1A1917] text-white dark:bg-[#C5A572] dark:text-[#141311] text-[9.5px] font-alexandria font-semibold flex items-center justify-center gap-0.5 cursor-pointer overflow-hidden">
          <Plus className="w-2.5 h-2.5" />
          صورة
          <input
            type="file"
            accept="image/*"
            aria-label="إضافة صورة للشريط"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) pick(f);
            }}
          />
        </label>
      )}
    </div>
  );
};

const STRAP_COLORS = ['#8E2A2A', '#2F5D50', '#B08A3E', '#2E4A7A', '#6B4A8A', '#9A5B2E', '#1A1917', '#E9E2D4'];
/** Colour of a strap: the leather as it is, a few colours, or any colour. */
const ColorRow: React.FC<{ value?: string; onChange: (hex: string | undefined) => void }> = ({ value, onChange }) => (
  <div className="flex items-center gap-1">
    <span className={`${label} w-[38px] shrink-0`}>اللون</span>
    <button
      type="button"
      onClick={() => onChange(undefined)}
      title="لون الجلد الأصلي"
      aria-label="لون الجلد الأصلي"
      aria-pressed={!value}
      className={`w-4 h-4 rounded-full border cursor-pointer bg-[linear-gradient(135deg,#8E2A2A_50%,#5a1a1a_50%)] ${!value ? 'ring-2 ring-[#C5A572]' : 'border-black/10'}`}
    />
    {STRAP_COLORS.map((c) => (
      <button
        key={c}
        type="button"
        onClick={() => onChange(c)}
        aria-label={`لون ${c}`}
        aria-pressed={value === c}
        className={`w-4 h-4 rounded-full border border-black/10 cursor-pointer ${value === c ? 'ring-2 ring-[#C5A572]' : ''}`}
        style={{ backgroundColor: c }}
      />
    ))}
    <label title="أي لون" className="relative w-4 h-4 rounded-full overflow-hidden cursor-pointer border border-black/10 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]">
      <input
        type="color"
        value={value || '#8E2A2A'}
        onChange={(e) => onChange(e.target.value)}
        aria-label="أي لون"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </label>
  </div>
);

export const RibbonsPanel: React.FC<{
  anchor: { left: number; top: number };
  onClose: () => void;
  bookmarks: NotebookBookmark[];
  spreadIds: string[];
  activeSpreadIdx: number;
  onChange: (next: NotebookBookmark[]) => void;
  coverItems?: NotebookCoverItem[];
  onCoverItems?: (next: NotebookCoverItem[]) => void;
  pageRatio?: number;
  onJump: (spreadIdx: number) => void;
  calPrefs?: CalendarStylePreferences;
  onUpdateCalPrefs?: (patch: Partial<CalendarStylePreferences>) => void;
}> = ({ anchor, onClose, bookmarks, spreadIds, activeSpreadIdx, onChange, onJump, calPrefs, onUpdateCalPrefs, coverItems = [], onCoverItems, pageRatio = 1.5 }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const pagesNow = Math.min(MAX_NOTEBOOK_PAGES, spreadIds.length * 2);
  const firstHere = activeSpreadIdx * 2 + 1;
  const [name, setName] = useState('');
  const [from, setFrom] = useState(firstHere);
  const [to, setTo] = useState(Math.min(MAX_NOTEBOOK_PAGES, firstHere + 1));
  const [pic, setPic] = useState<string | undefined>();
  const [tab, setTab] = useState<'added' | 'edit' | 'cover'>('added');

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (boxRef.current?.contains(t)) return;
      if (t.closest?.('[data-sahifa-dial]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const clampPage = (n: number, max: number) => Math.max(1, Math.min(max, Math.round(n || 1)));
  const fromOk = clampPage(from, Math.max(1, pagesNow));
  const toOk = Math.max(fromOk, clampPage(to, MAX_NOTEBOOK_PAGES));

  const add = () => {
    const spreadId = spreadIds[Math.floor((fromOk - 1) / 2)];
    if (!spreadId) return;
    const b: NotebookBookmark = {
      id: `rb_${Date.now().toString(36)}`,
      spreadId,
      kind: 'section',
      label: name.trim().slice(0, 24) || nextSectionName(bookmarks),
      color: RIBBON_COLORS[bookmarks.length % RIBBON_COLORS.length],
      toPage: toOk,
      ...(pic ? { imageUrl: pic } : {}),
      show: 'cover-all',
    };
    onChange([...bookmarks, b]);
    setName('');
    setPic(undefined);
  };

  // straps in book order, with where each one sits now
  const placed = bookmarks
    .map((b) => ({ b, idx: spreadIds.indexOf(b.spreadId) }))
    .filter((x) => x.idx >= 0)
    .sort((a, z) => a.idx - z.idx);
  const patch = (id: string, p: Partial<NotebookBookmark>) =>
    onChange(bookmarks.map((b) => (b.id === id ? { ...b, ...p } : b)));

  return createPortal(
    <div
      ref={boxRef}
      dir="rtl"
      role="dialog"
      aria-label="الأشرطة"
      className={`fixed z-[80] ${tab !== 'added' ? 'w-[min(780px,calc((100vw-16px)/0.7))]' : 'w-[440px]'} rounded-2xl bg-[#F1F0EE]/95 dark:bg-[#1B1916]/95 backdrop-blur-sm p-2.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)] border border-white/60 dark:border-[#2C2A26] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
      style={{
        // the editor tab is drawn 30% smaller (zoom 0.7); its place is worked out in that smaller scale
        ...(tab !== 'added' ? { zoom: 0.7 } : {}),
        left: tab !== 'added'
          ? Math.max(8, Math.min(anchor.left, window.innerWidth - Math.min(780 * 0.7, window.innerWidth - 16) - 8)) / 0.7
          : Math.max(8, Math.min(anchor.left, window.innerWidth - 448)),
        top: tab !== 'added' ? anchor.top / 0.7 : anchor.top,
        maxHeight: tab !== 'added' ? `calc((100vh - ${anchor.top + 10}px) / 0.7)` : `calc(100vh - ${anchor.top + 10}px)`,
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <div role="tablist" aria-label="الأشرطة" className="flex items-center gap-1">
          {([['added', 'المضاف'], ['edit', 'التعديل والإضافة'], ['cover', 'الغلاف']] as const).map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`h-7 px-3 rounded-full text-[12px] font-alexandria cursor-pointer ${
                tab === id ? 'bg-[#1A1917] text-white dark:bg-[#C5A572] dark:text-[#141311] font-bold' : 'text-[#8B6F47] dark:text-[#C5A572] hover:bg-black/5'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق الأشرطة"
          className="w-6 h-6 rounded-full bg-white/80 dark:bg-[#24211D] flex items-center justify-center cursor-pointer text-[#57534E] dark:text-[#CFC8BC]"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {tab === 'cover' ? (
        <div className="rounded-xl bg-white dark:bg-[#141311] p-2.5">
          <CoverEditor items={coverItems} onChange={(n) => onCoverItems?.(n)} pageRatio={pageRatio} />
        </div>
      ) : tab === 'edit' ? (
        <div className="rounded-xl bg-white dark:bg-[#141311] p-2.5">
          <RibbonEditor
            bookmarks={bookmarks}
            spreadIds={spreadIds}
            activeSpreadIdx={activeSpreadIdx}
            onChange={onChange}
            calPrefs={calPrefs}
            onUpdateCalPrefs={onUpdateCalPrefs}
          />
        </div>
      ) : (
        <>
      {/* A new section strap */}
      <section aria-label="شريط جديد" className="rounded-xl bg-white dark:bg-[#141311] p-2 mb-2">
        <div className="flex items-start gap-2">
          <PictureSlot
            src={pic || bandUrl}
            custom={!!pic}
            filter={pic ? undefined : TINT[RIBBON_COLORS[bookmarks.length % RIBBON_COLORS.length]]}
            onPick={setPic}
            onClear={() => setPic(undefined)}
          />
          <div className="flex-1 min-w-0 space-y-1.5">
            <label className="flex items-center gap-1.5">
              <span className={`${label} w-[52px] shrink-0`}>اسم القسم</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={nextSectionName(bookmarks)}
                className={`${field} flex-1 min-w-0`}
              />
            </label>
            <div className="flex items-center gap-1.5">
              <span className={`${label} w-[52px] shrink-0`}>من صفحة</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, pagesNow)}
                value={from}
                onChange={(e) => setFrom(Number(e.target.value))}
                aria-label="من صفحة"
                className={`${field} w-14 text-center`}
              />
              <span className={label}>إلى صفحة</span>
              <input
                type="number"
                min={fromOk}
                max={MAX_NOTEBOOK_PAGES}
                value={to}
                onChange={(e) => setTo(Number(e.target.value))}
                aria-label="إلى صفحة"
                className={`${field} w-14 text-center`}
              />
              <button
                type="button"
                onClick={add}
                className="mr-auto h-7 px-2.5 rounded-md bg-[#1A1917] text-white dark:bg-[#C5A572] dark:text-[#141311] text-[11px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                إضافة
              </button>
            </div>
            <p className="text-[9.5px] text-[#8A8378] dark:text-[#9A9285] leading-snug">
              الدفتر فيه الحين {toAr(pagesNow)} صفحة، وأقصاه {toAr(MAX_NOTEBOOK_PAGES)}. يبدأ القسم من صفحة موجودة.
            </p>
          </div>
        </div>
      </section>

      {/* The plans strap */}
      <section aria-label="شريط الخطط" className="rounded-xl bg-white dark:bg-[#141311] p-2 mb-2">
        <div className="flex items-start gap-2">
          <PictureSlot
            src={calPrefs?.plansStrapBandImageUrl || plansBandUrl}
            custom={!!calPrefs?.plansStrapBandImageUrl}
            onPick={(d) => onUpdateCalPrefs?.({ plansStrapBandImageUrl: d })}
            onClear={() => onUpdateCalPrefs?.({ plansStrapBandImageUrl: undefined })}
          />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE6]">الخطط</span>
              <span className="text-[9.5px] text-[#8A8378] dark:text-[#9A9285]">جسمه يطلع في صفحات الخطط بس</span>
            </div>
            <Slider
              name="الحجم"
              value={calPrefs?.plansRibbonScalePct ?? 100}
              min={60}
              max={160}
              step={5}
              unit="%"
              onChange={(v) => onUpdateCalPrefs?.({ plansRibbonScalePct: v })}
            />
            <Slider
              name="X"
              value={calPrefs?.plansStrapOffsetPx ?? 0}
              min={-80}
              max={80}
              unit="px"
              onChange={(v) => onUpdateCalPrefs?.({ plansStrapOffsetPx: v })}
            />
            <Slider
              name="Y"
              value={calPrefs?.plansStrapYPx ?? 0}
              min={-30}
              max={30}
              unit="px"
              onChange={(v) => onUpdateCalPrefs?.({ plansStrapYPx: v })}
            />
            <ColorRow value={calPrefs?.plansStrapColorHex} onChange={(c) => onUpdateCalPrefs?.({ plansStrapColorHex: c })} />
            <Slider
              name="العمق"
              value={calPrefs?.plansStrapDepthPct ?? 50}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => onUpdateCalPrefs?.({ plansStrapDepthPct: v })}
            />
            <Slider
              name="اللمعة"
              value={calPrefs?.plansStrapGlossPct ?? 30}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => onUpdateCalPrefs?.({ plansStrapGlossPct: v })}
            />
          </div>
        </div>
      </section>

      {/* Every strap on the book */}
      {placed.length === 0 ? (
        <p className="text-center text-[10.5px] text-[#8A8378] dark:text-[#9A9285] py-2">ما فيه أشرطة أقسام للحين.</p>
      ) : (
        <div className="space-y-2">
          {placed.map(({ b, idx }, i) => {
            const fromPage = idx * 2 + 1;
            return (
              <section key={b.id} aria-label={b.label || 'شريط'} className="rounded-xl bg-white dark:bg-[#141311] p-2">
                <div className="flex items-start gap-2">
                  <PictureSlot
                    src={b.imageUrl || bandUrl}
                    custom={!!b.imageUrl}
                    filter={b.imageUrl ? undefined : TINT[b.color]}
                    onPick={(d) => patch(b.id, { imageUrl: d })}
                    onClear={() => patch(b.id, { imageUrl: undefined })}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        value={b.label || ''}
                        onChange={(e) => patch(b.id, { label: e.target.value.slice(0, 24) })}
                        placeholder={b.kind === 'page' ? 'علامة صفحة' : 'اسم القسم'}
                        aria-label="اسم القسم"
                        className={`${field} flex-1 min-w-0 font-alexandria font-bold`}
                      />
                      <span className={label}>من</span>
                      <select
                        value={fromPage}
                        onChange={(e) => {
                          const sp = spreadIds[Math.floor((Number(e.target.value) - 1) / 2)];
                          if (sp) patch(b.id, { spreadId: sp });
                        }}
                        aria-label="من صفحة"
                        className={`${field} w-14 px-1`}
                      >
                        {spreadIds.map((_, k) => (
                          <option key={k} value={k * 2 + 1}>
                            {k * 2 + 1}
                          </option>
                        ))}
                      </select>
                      <span className={label}>إلى</span>
                      <input
                        type="number"
                        min={fromPage}
                        max={MAX_NOTEBOOK_PAGES}
                        value={b.toPage ?? ''}
                        placeholder="—"
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          patch(b.id, { toPage: v ? Math.max(fromPage, Math.min(MAX_NOTEBOOK_PAGES, v)) : undefined });
                        }}
                        aria-label="إلى صفحة"
                        title="فاضي = لين القسم اللي بعده"
                        className={`${field} w-12 text-center`}
                      />
                      <button
                        type="button"
                        onClick={() => onJump(idx)}
                        title="افتحي الدفتر على أول القسم"
                        className="h-7 px-2 rounded-md bg-[#EFEDE8] dark:bg-[#24211D] text-[10px] font-alexandria cursor-pointer"
                      >
                        روحي
                      </button>
                      <button
                        type="button"
                        onClick={() => onChange(bookmarks.filter((x) => x.id !== b.id))}
                        aria-label={`حذف ${b.label || 'الشريط'}`}
                        title="حذف"
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[#9A2626] hover:bg-[#9A2626]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Slider
                      name="الحجم"
                      value={b.scalePct ?? 100}
                      min={60}
                      max={160}
                      step={5}
                      unit="%"
                      onChange={(v) => patch(b.id, { scalePct: v })}
                    />
                    <Slider
                      name="X"
                      value={b.xPct ?? defaultSlot(i, placed.length)}
                      min={4}
                      max={96}
                      unit="%"
                      onChange={(v) => patch(b.id, { xPct: v })}
                    />
                    <Slider
                      name="Y"
                      value={b.yNudgePx ?? 0}
                      min={-30}
                      max={30}
                      unit="px"
                      onChange={(v) => patch(b.id, { yNudgePx: v })}
                    />
                    <ColorRow value={b.colorHex} onChange={(c) => patch(b.id, { colorHex: c })} />
                    <Slider
                      name="العمق"
                      value={b.depthPct ?? 50}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => patch(b.id, { depthPct: v })}
                    />
                    <Slider
                      name="اللمعة"
                      value={b.glossPct ?? 30}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => patch(b.id, { glossPct: v })}
                    />
                    <ShowChecks b={b} onPatch={(p) => patch(b.id, p)} />
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>,
    document.body
  );
};
