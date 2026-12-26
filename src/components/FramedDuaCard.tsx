import React, { useLayoutEffect, useMemo, useRef, useState, useEffect } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Maximize2,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { CustomDuaItem, DuaStylePreferences } from '../types';
import { resolveDuaCardSurface } from '../utils/pdfDuas';
import { SeamlessAlphaPbrLayer } from './AlphaOverlayControl';

interface FramedDuaCardProps {
  dua: CustomDuaItem;
  prefs: DuaStylePreferences;
  variantIndex?: number;
  overrideFrame?: 'embroidery' | 'watercolor';
  overrideBackground?: string;
  displayMode?: 'single' | 'spread';
  isCopied?: boolean;
  isDark?: boolean;
  lightAngleDeg?: number;
  onRecite: (dua: CustomDuaItem) => void;
  onCopy: (dua: CustomDuaItem) => void;
  onToggleFavorite: (duaId: string) => void;
  onDelete?: (duaId: string) => void;
  onEdit?: (dua: CustomDuaItem) => void;
  onShare?: (dua: CustomDuaItem) => void;
  onOpenSpread?: (dua: CustomDuaItem, frameKey?: 'embroidery' | 'watercolor', bgToken?: string) => void;
  cardIndexBadge?: number;
  aspectClass?: string;
}

export const FramedDuaCard: React.FC<FramedDuaCardProps> = ({
  dua,
  prefs,
  variantIndex = 0,
  overrideFrame,
  overrideBackground,
  displayMode = 'single',
  isCopied = false,
  isDark = false,
  lightAngleDeg = 45,
  onRecite,
  onCopy,
  onToggleFavorite,
  onDelete,
  onEdit,
  onShare,
  onOpenSpread,
  cardIndexBadge,
  aspectClass = 'aspect-[3/4]',
}) => {
  const surface = useMemo(
    () => resolveDuaCardSurface(prefs, variantIndex, overrideFrame, overrideBackground),
    [prefs, variantIndex, overrideFrame, overrideBackground]
  );

  const safeBoxRef = useRef<HTMLDivElement | null>(null);
  const titleProbeRef = useRef<HTMLDivElement | null>(null);
  const bodyProbeRef = useRef<HTMLDivElement | null>(null);

  const [boxDims, setBoxDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [pages, setPages] = useState<string[]>([dua.text]);
  const [pageIndex, setPageIndex] = useState<number>(0);

  // Reset to page 0 when dua or typography changes
  useEffect(() => {
    setPageIndex(0);
  }, [dua.id, prefs.fontSize, prefs.fontFamily]);

  // Observe safe inner area size
  useEffect(() => {
    const el = safeBoxRef.current;
    if (!el) return;

    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setBoxDims((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };

    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [surface.frame?.id, displayMode, aspectClass]);

  const titleFontSize = Math.max(12, Math.round(prefs.fontSize * 1.1));
  const bodyFontSize = prefs.fontSize;

  // Exact measurement-based pagination so text NEVER exceeds floral frame boundaries
  useLayoutEffect(() => {
    const titleProbe = titleProbeRef.current;
    const bodyProbe = bodyProbeRef.current;
    if (!titleProbe || !bodyProbe || boxDims.w < 40 || boxDims.h < 60) {
      setPages([dua.text]);
      return;
    }

    // Reserve top action bar (~22px) + bottom footer controls (~26px) + subtle breathing margin
    const topChromeH = 24;
    const bottomChromeH = 28;
    const measuredTitleH = Math.ceil(titleProbe.getBoundingClientRect().height) || 26;

    const firstPageMaxH = Math.max(36, boxDims.h - topChromeH - bottomChromeH - measuredTitleH - 8);
    const nextPageMaxH = Math.max(48, boxDims.h - topChromeH - bottomChromeH - 22);

    // Split text into word + whitespace tokens while keeping newlines intact
    const tokens = dua.text.split(/(\s+)/).filter((t) => t.length > 0);
    if (tokens.length === 0) {
      setPages(['']);
      return;
    }

    const fitsSlice = (start: number, end: number, maxH: number): boolean => {
      bodyProbe.textContent = tokens.slice(start, end).join('').trim();
      return bodyProbe.scrollHeight <= maxH + 1;
    };

    const computed: string[] = [];
    let cursor = 0;
    let safety = 0;

    while (cursor < tokens.length && safety < 24) {
      safety += 1;
      // Skip leading whitespace tokens on new pages
      while (cursor < tokens.length && /^\s+$/.test(tokens[cursor])) {
        cursor += 1;
      }
      if (cursor >= tokens.length) break;

      const maxH = computed.length === 0 ? firstPageMaxH : nextPageMaxH;

      // Fast check if entire remaining text fits
      if (fitsSlice(cursor, tokens.length, maxH)) {
        const rest = tokens.slice(cursor).join('').trim();
        if (rest) computed.push(rest);
        break;
      }

      // Binary search largest token index that fits within maxH
      let lo = cursor + 1;
      let hi = tokens.length;
      let best = cursor + 1;

      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (fitsSlice(cursor, mid, maxH)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      // Avoid ending a page on a trailing space token
      while (best > cursor + 1 && /^\s+$/.test(tokens[best - 1])) {
        best -= 1;
      }

      const chunk = tokens.slice(cursor, best).join('').trim();
      if (chunk) computed.push(chunk);
      cursor = best;
    }

    const finalPages = computed.length > 0 ? computed : [dua.text];
    setPages((prev) =>
      prev.length === finalPages.length && prev.every((p, idx) => p === finalPages[idx])
        ? prev
        : finalPages
    );
    setPageIndex((prev) => Math.min(prev, finalPages.length - 1));
  }, [dua.text, dua.title, boxDims.w, boxDims.h, bodyFontSize, titleFontSize, prefs.fontFamily]);

  const totalPages = pages.length;
  const isSpreadView = displayMode === 'spread' && totalPages > 1;
  const pairStartIndex = Math.floor(pageIndex / 2) * 2;

  const renderSingleFramePage = (
    pIdx: number,
    isMeasurementHost: boolean,
    showFlipControls: boolean
  ) => {
    const pageText = pages[pIdx] ?? '';
    const isFirstPage = pIdx === 0;
    const frameInset = surface.frame
      ? surface.frame.safeInset
      : { top: '8%', bottom: '8%', left: '9%', right: '9%' };

    const handleCardClick = () => {
      const sel = typeof window !== 'undefined' ? window.getSelection()?.toString()?.trim() : '';
      if (sel) return;
      onRecite(dua);
    };

    return (
      <div
        key={`${dua.id}_p_${pIdx}`}
        onClick={handleCardClick}
        style={!surface.frame ? { backgroundColor: surface.backgroundColor } : undefined}
        className={`relative w-full ${aspectClass} rounded-xl border border-[#E5E1D8] dark:border-[#2C2A26] overflow-hidden shadow-xs select-none cursor-pointer transition-colors`}
      >
        {surface.frame ? (
          <img
            src={surface.frame.imageUrl}
            alt={surface.frame.label}
            draggable={false}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none"
          />
        ) : surface.customImageUrl ? (
          <img
            src={surface.customImageUrl}
            alt={dua.title}
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
        ) : null}

        {/* Seamless Alpha PBR Light & Shadow Overlay over Card Background */}
        <SeamlessAlphaPbrLayer
          config={prefs.cardAlphaOverlay}
          lightAngleDeg={lightAngleDeg}
          isDark={isDark}
          zIndexClass="z-[1]"
        />

        {/* Strict Safe Inner Box Inside Floral Frame */}
        <div
          ref={isMeasurementHost ? safeBoxRef : undefined}
          style={{
            top: frameInset.top,
            bottom: frameInset.bottom,
            left: frameInset.left,
            right: frameInset.right,
            color: surface.textColor,
          }}
          className="absolute z-[2] flex flex-col justify-between overflow-hidden"
        >
          {/* Hidden offscreen probes matching exact inner width & typography */}
          {isMeasurementHost && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-0 right-0 opacity-0 pointer-events-none -z-10"
            >
              <div
                ref={titleProbeRef}
                style={{
                  fontFamily: prefs.fontFamily,
                  fontSize: `${titleFontSize}px`,
                  lineHeight: 1.35,
                }}
                className="font-bold text-center px-1"
              >
                {dua.title}
              </div>
              <div
                ref={bodyProbeRef}
                style={{
                  fontFamily: prefs.fontFamily,
                  fontSize: `${bodyFontSize}px`,
                  lineHeight: 1.68,
                }}
                className="whitespace-pre-line text-center px-1"
              />
            </div>
          )}

          {/* Top Mini Bar (inside safe area) */}
          <div className="shrink-0 flex items-center justify-between gap-1 h-[22px]">
            <div className="flex items-center gap-1 min-w-0">
              {cardIndexBadge !== undefined && isFirstPage && (
                <span
                  style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                  className="px-1.5 h-4 rounded-md text-[8.5px] font-mono font-semibold flex items-center justify-center shrink-0 tabular-nums border border-current/10"
                >
                  {cardIndexBadge}
                </span>
              )}
              {dua.category && (
                <span
                  style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                  className="px-1.5 py-0.5 rounded-md text-[8.5px] font-alexandria font-medium truncate max-w-[110px] border border-current/10"
                >
                  {dua.category}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(dua.id);
                }}
                style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80 border border-current/10"
                title="تفضيل"
              >
                <Heart className={`w-2.5 h-2.5 ${dua.isFavorite ? 'fill-current' : ''}`} />
              </button>
              {([[onEdit, Pencil, 'تعديل'], [onShare, Share2, 'مشاركة']] as const).map(([run, Icon, label]) => run && (
                <button
                  key={label}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    run(dua);
                  }}
                  style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                  className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80"
                  title={label}
                  aria-label={label}
                >
                  <Icon className="w-2.5 h-2.5" />
                </button>
              ))}
              {onOpenSpread && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSpread(dua, surface.frame?.id, overrideBackground);
                  }}
                  style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                  className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80 border border-current/10"
                  title={totalPages > 1 ? 'عرض صفحتين يمين ويسار' : 'تكبير القراءة'}
                >
                  {totalPages > 1 ? (
                    <BookOpen className="w-2.5 h-2.5" />
                  ) : (
                    <Maximize2 className="w-2.5 h-2.5" />
                  )}
                </button>
              )}
              {onDelete && dua.id.startsWith('dua_custom_') && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(dua.id);
                  }}
                  style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                  className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80 border border-current/10"
                  title="حذف"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          </div>

          {/* Center Text / Photo Area (Title + Paginated Body strictly within frame) */}
          <div className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden py-1">
            {isFirstPage ? (
              dua.title && (
                <h3
                  style={{
                    fontFamily: prefs.fontFamily,
                    fontSize: `${titleFontSize}px`,
                    lineHeight: 1.35,
                    color: surface.textColor,
                  }}
                  className="font-bold text-center mb-1.5 shrink-0 px-0.5"
                >
                  {dua.title}
                </h3>
              )
            ) : (
              <div
                style={{ color: surface.mutedColor, fontFamily: prefs.fontFamily }}
                className="text-[9.5px] font-semibold text-center mb-1 shrink-0 truncate"
              >
                {dua.title} (تابع {pIdx + 1})
              </div>
            )}

            {isFirstPage && dua.imageUrl && (
              <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden my-0.5">
                <img
                  src={dua.imageUrl}
                  alt={dua.title || 'دعاء'}
                  draggable={false}
                  className="max-h-full max-w-full rounded-xl object-contain shadow-xs"
                />
              </div>
            )}

            {pageText && (
              <div
                style={{
                  fontFamily: prefs.fontFamily,
                  fontSize: `${bodyFontSize}px`,
                  lineHeight: 1.68,
                  color: surface.textColor,
                }}
                className="whitespace-pre-line text-center overflow-hidden select-text px-0.5"
              >
                {pageText}
              </div>
            )}
          </div>

          {/* Bottom Controls Bar (inside safe area) */}
          <div className="shrink-0 h-[26px] flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRecite(dua);
                }}
                style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                className="px-2 h-6 rounded-md flex items-center gap-1 text-[9px] font-alexandria font-semibold border border-current/15 cursor-pointer hover:opacity-85 transition-opacity"
              >
                <Check className="w-2.5 h-2.5" />
                <span>دعوتُ</span>
                <span className="font-mono tabular-nums">({dua.reciteCount || 0})</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopy(dua);
                }}
                style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                className="w-6 h-6 rounded-md flex items-center justify-center border border-current/15 cursor-pointer hover:opacity-85"
                title="نسخ الدعاء"
              >
                {isCopied ? (
                  <Check className="w-2.5 h-2.5" />
                ) : (
                  <Copy className="w-2.5 h-2.5" />
                )}
              </button>
            </div>

            {showFlipControls && totalPages > 1 ? (
              <div
                style={{ backgroundColor: surface.pillBg, color: surface.textColor }}
                className="flex items-center gap-0.5 px-1 h-6 rounded-md border border-current/15"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPageIndex((p) => Math.max(0, p - 1));
                  }}
                  disabled={pIdx === 0}
                  className="w-4 h-4 rounded-sm flex items-center justify-center cursor-pointer disabled:opacity-30"
                  title="الصفحة اليمنى (السابقة)"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
                <span className="text-[9px] font-mono font-bold tabular-nums px-1">
                  {pIdx + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPageIndex((p) => Math.min(totalPages - 1, p + 1));
                  }}
                  disabled={pIdx >= totalPages - 1}
                  className="w-4 h-4 rounded-sm flex items-center justify-center cursor-pointer disabled:opacity-30"
                  title="الصفحة اليسرى (التالية)"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <span
                style={{ color: surface.mutedColor }}
                className="text-[8.5px] font-mono tabular-nums px-1"
              >
                {pIdx + 1}/{totalPages}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (isSpreadView) {
    const rightIdx = pairStartIndex;
    const leftIdx = pairStartIndex + 1 < totalPages ? pairStartIndex + 1 : null;

    return (
      <div className="space-y-2.5 w-full">
        {/* Dual-page RTL spread: Right page (page 1) + Left page (page 2) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full items-start">
          <div className="space-y-1">
            <div className="text-[9px] font-alexandria text-center opacity-65">
              الصفحة اليمنى ({rightIdx + 1})
            </div>
            {renderSingleFramePage(rightIdx, true, false)}
          </div>

          {leftIdx !== null && (
            <div className="space-y-1">
              <div className="text-[9px] font-alexandria text-center opacity-65">
                الصفحة اليسرى ({leftIdx + 1})
              </div>
              {renderSingleFramePage(leftIdx, false, false)}
            </div>
          )}
        </div>

        {totalPages > 2 && (
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPageIndex((p) => Math.max(0, Math.floor(p / 2) * 2 - 2))}
              disabled={pairStartIndex === 0}
              className="h-7 px-3 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-35"
            >
              <ChevronRight className="w-3 h-3" />
              <span>الصفحتان السابقتان</span>
            </button>
            <span className="text-[10px] font-mono font-bold tabular-nums opacity-75">
              {pairStartIndex + 1}–{Math.min(totalPages, pairStartIndex + 2)} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() =>
                setPageIndex((p) => Math.min(totalPages - 1, Math.floor(p / 2) * 2 + 2))
              }
              disabled={pairStartIndex + 2 >= totalPages}
              className="h-7 px-3 rounded-lg bg-[#FAF9F6] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] text-[10px] font-alexandria font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-35"
            >
              <span>الصفحتان التاليتان</span>
              <ChevronLeft className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return renderSingleFramePage(pageIndex, true, true);
};
