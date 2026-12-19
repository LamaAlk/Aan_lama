import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Layers,
  Move,
  Paperclip,
  Plus,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  FolioClipKind,
  FolioSheetVariant,
  PaperFolioSection,
  PaperFolioSheet,
  PaperFolioState,
} from '../types/sahifa';

interface PaperFolio2DOverlayProps {
  folio: PaperFolioState;
  onSelectSection: (sectionId: string) => void;
  onUpdateSection: (sectionId: string, patch: Partial<PaperFolioSection>) => void;
  onAddSheet: (sheet: Omit<PaperFolioSheet, 'id'>) => PaperFolioSheet;
  onUpdateSheet: (sheetId: string, patch: Partial<PaperFolioSheet>) => void;
  onDeleteSheet: (sheetId: string) => void;
  onResetFolio: () => void;
  onExit: () => void;
}

/** Realistic silver U-shaped wire paperclip clipped over top-left edge of ruled paper */
function SilverPaperclipSvg() {
  return (
    <svg
      viewBox="0 0 46 112"
      className="pointer-events-none select-none w-[28px] sm:w-[34px] h-auto drop-shadow-[0_3px_3px_rgba(0,0,0,0.28)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="folioWireMetal" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#7C8086" />
          <stop offset="32%" stopColor="#F5F7FA" />
          <stop offset="56%" stopColor="#9FA4AC" />
          <stop offset="82%" stopColor="#EAECEF" />
          <stop offset="100%" stopColor="#6E7278" />
        </linearGradient>
      </defs>
      {/* Back wire tucked behind paper top edge */}
      <path
        d="M15 20 V14 C15 6.5 29 6.5 29 14 V22"
        fill="none"
        stroke="#6B7076"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Front full metallic U-loop clipping down over paper face */}
      <path
        d="M12 18 V86 C12 99 31 99 31 86 V15 C31 5.5 17 5.5 17 15 V72 C17 79.5 25.5 79.5 25.5 72 V24"
        fill="none"
        stroke="url(#folioWireMetal)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle specular sheen line */}
      <path
        d="M12.6 22 V85 C12.6 96.5 29.8 96.5 29.8 85 V16"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  );
}

/** Realistic black folded-steel & chrome wire binder clip gripping top-right edge of cream sheet */
function BlackBinderClipSvg() {
  return (
    <svg
      viewBox="0 0 74 110"
      className="pointer-events-none select-none w-[44px] sm:w-[54px] h-auto drop-shadow-[0_4px_5px_rgba(0,0,0,0.34)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="binderSteelBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2A2B2E" />
          <stop offset="45%" stopColor="#121315" />
          <stop offset="78%" stopColor="#26282C" />
          <stop offset="100%" stopColor="#090A0B" />
        </linearGradient>
        <linearGradient id="binderChromeWire" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#7A7F85" />
          <stop offset="40%" stopColor="#F4F6F8" />
          <stop offset="70%" stopColor="#8B9097" />
          <stop offset="100%" stopColor="#DCE0E4" />
        </linearGradient>
      </defs>

      {/* Chrome wire handle folded flat downward onto the cream sheet */}
      <path
        d="M27 33 L24 68 C23 79 16 88 22 95 C28 102 46 102 52 95 C58 88 51 79 50 68 L47 33"
        fill="none"
        stroke="url(#binderChromeWire)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Specular gleam on chrome loop */}
      <path
        d="M25.5 67 C24.5 78 18.5 87 23.5 93 C28.5 98.5 45 98.5 50 93"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.9"
        opacity="0.7"
      />

      {/* Matte-black folded triangular steel clamp jaw */}
      <path
        d="M11 6 H63 L60 35 C59.6 38.2 57.2 40 54 40 H20 C16.8 40 14.4 38.2 14 35 Z"
        fill="url(#binderSteelBody)"
        stroke="#08080A"
        strokeWidth="1.2"
      />
      {/* Top rolled steel spine highlight */}
      <rect x="11.5" y="6.5" width="51" height="4.2" rx="1.5" fill="#3B3D42" opacity="0.65" />
      {/* Bottom curved steel clamp lip holding the wire pivots */}
      <path
        d="M16 32 C16 28 21 27.5 25 31 C28.5 34.2 31.5 34.5 37 34.5 C42.5 34.5 45.5 34.2 49 31 C53 27.5 58 28 58 32"
        fill="none"
        stroke="#52555C"
        strokeWidth="1.4"
        opacity="0.7"
      />
      {/* Wire pivot notches */}
      <circle cx="27" cy="34" r="2.6" fill="#0B0B0D" stroke="#6E737B" strokeWidth="1" />
      <circle cx="47" cy="34" r="2.6" fill="#0B0B0D" stroke="#6E737B" strokeWidth="1" />
    </svg>
  );
}

const VARIANT_META: Record<
  FolioSheetVariant,
  { label: string; bg: string; ink: string; subInk: string; ruled?: boolean }
> = {
  ruled_white: {
    label: 'ورقة مسطّرة',
    bg: '#F7F6F1',
    ink: '#222426',
    subInk: '#4A4E52',
    ruled: true,
  },
  cream_sheet: {
    label: 'ورقة كريمية',
    bg: '#EFEBD7',
    ink: '#21221E',
    subInk: '#464840',
  },
  lavender_card: {
    label: 'بطاقة لافندر',
    bg: '#C2BDE4',
    ink: '#201F2A',
    subInk: '#3D3B4D',
  },
  pistachio_card: {
    label: 'ورقة فستقية',
    bg: '#E6EBC8',
    ink: '#23281E',
    subInk: '#464D3E',
  },
};

const CLIP_CYCLE: FolioClipKind[] = ['none', 'paperclip', 'binder'];
const VARIANT_CYCLE: FolioSheetVariant[] = [
  'ruled_white',
  'cream_sheet',
  'lavender_card',
  'pistachio_card',
];

export const PaperFolio2DOverlay: React.FC<PaperFolio2DOverlayProps> = ({
  folio,
  onSelectSection,
  onUpdateSection,
  onAddSheet,
  onUpdateSheet,
  onDeleteSheet,
  onResetFolio,
  onExit,
}) => {
  const folderRef = useRef<HTMLDivElement | null>(null);
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [editingHeader, setEditingHeader] = useState(false);

  const activeSection = useMemo(
    () =>
      folio.sections.find((s) => s.id === folio.activeSectionId) ||
      folio.sections[0],
    [folio.activeSectionId, folio.sections]
  );

  const sectionSheets = useMemo(
    () =>
      folio.sheets
        .filter((sh) => sh.sectionId === activeSection.id)
        .sort((a, b) => a.zIndex - b.zIndex),
    [activeSection.id, folio.sheets]
  );

  const maxZ = useMemo(
    () => sectionSheets.reduce((m, s) => Math.max(m, s.zIndex), 20),
    [sectionSheets]
  );

  // Escape key returns to 3D scene (or clears selection first)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === 'Escape') {
        if (selectedSheetId || editingHeader) {
          setSelectedSheetId(null);
          setEditingHeader(false);
          (document.activeElement as HTMLElement | null)?.blur?.();
        } else {
          onExit();
        }
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(1.5, +(z + 0.12).toFixed(2)));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((z) => Math.max(0.72, +(z - 0.12).toFixed(2)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingHeader, onExit, selectedSheetId]);

  const bringToFront = useCallback(
    (sheet: PaperFolioSheet) => {
      if (sheet.zIndex <= maxZ) {
        onUpdateSheet(sheet.id, { zIndex: maxZ + 1 });
      }
    },
    [maxZ, onUpdateSheet]
  );

  const startDragSheet = useCallback(
    (sheet: PaperFolioSheet, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      setSelectedSheetId(sheet.id);
      bringToFront(sheet);

      const folderEl = folderRef.current;
      if (!folderEl) return;
      const rect = folderEl.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = sheet.xPct;
      const origY = sheet.yPct;

      const onMove = (ev: PointerEvent) => {
        const dxPct = ((ev.clientX - startX) / rect.width) * 100;
        const dyPct = ((ev.clientY - startY) / rect.height) * 100;
        const nextX = Math.max(-6, Math.min(92, origX + dxPct));
        const nextY = Math.max(-5, Math.min(88, origY + dyPct));
        onUpdateSheet(sheet.id, {
          xPct: Math.round(nextX * 10) / 10,
          yPct: Math.round(nextY * 10) / 10,
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [bringToFront, onUpdateSheet]
  );

  const handleQuickAdd = useCallback(
    (variant: FolioSheetVariant) => {
      const defaults: Record<
        FolioSheetVariant,
        { w: number; h: number; clip: FolioClipKind; x: number; y: number }
      > = {
        ruled_white: { w: 35, h: 64, clip: 'paperclip', x: 6, y: 8 },
        cream_sheet: { w: 32, h: 56, clip: 'binder', x: 58, y: 10 },
        lavender_card: { w: 25, h: 30, clip: 'none', x: 37, y: 36 },
        pistachio_card: { w: 26, h: 32, clip: 'none', x: 24, y: 28 },
      };
      const d = defaults[variant];
      const jitter = (Math.random() - 0.5) * 6;
      const created = onAddSheet({
        sectionId: activeSection.id,
        variant,
        clip: d.clip,
        xPct: Math.round((d.x + jitter) * 10) / 10,
        yPct: Math.round((d.y + jitter) * 10) / 10,
        wPct: d.w,
        hPct: d.h,
        zIndex: maxZ + 1,
        body: 'اكتب ملاحظتك هنا...',
        author: 'ملاحظة جديدة',
        role: 'ملف الورق',
        source: activeSection.tabLabel,
      });
      setSelectedSheetId(created.id);
    },
    [activeSection.id, activeSection.tabLabel, maxZ, onAddSheet]
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-30 bg-[#050506] flex flex-col overflow-hidden select-none"
      onPointerDown={() => {
        setSelectedSheetId(null);
        setEditingHeader(false);
      }}
    >
      {/* ULTRA-MINIMAL TOP BAR ON THE BLACK SURROUND (ZERO OVERLAP WITH THE KRAFT FOLDER) */}
      <header
        onPointerDown={(e) => e.stopPropagation()}
        className="w-full px-3 sm:px-5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 shrink-0 z-40"
      >
        {/* Return to 3D Studio */}
        <button
          type="button"
          onClick={onExit}
          className="h-8 px-3 rounded-[4px] bg-[#141416] hover:bg-[#1E1F23] border border-[#2A2B30] text-[#E6E2D8] text-xs font-display font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <ArrowRight className="w-3.5 h-3.5 text-[#D8A878]" />
          <span>عودة لـ 3D</span>
        </button>

        {/* Quiet Center Action Strip: Add Papers + Zoom + Reset */}
        <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => handleQuickAdd('lavender_card')}
            className="h-8 px-2.5 rounded-[4px] bg-[#141416] hover:bg-[#1F1F24] border border-[#2A2B30] text-[#D8D4EE] text-[11px] font-display font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#C2BDE4] shrink-0" />
            <Plus className="w-3 h-3 opacity-75" />
            <span>بطاقة لافندر</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickAdd('ruled_white')}
            className="h-8 px-2.5 rounded-[4px] bg-[#141416] hover:bg-[#1F1F24] border border-[#2A2B30] text-[#ECEAE2] text-[11px] font-display font-medium hidden sm:flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#F7F6F1] shrink-0" />
            <Plus className="w-3 h-3 opacity-75" />
            <span>ورقة مسطّرة</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickAdd('cream_sheet')}
            className="h-8 px-2.5 rounded-[4px] bg-[#141416] hover:bg-[#1F1F24] border border-[#2A2B30] text-[#EFEBD7] text-[11px] font-display font-medium hidden md:flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#EFEBD7] shrink-0" />
            <Plus className="w-3 h-3 opacity-75" />
            <span>ورقة كريمية</span>
          </button>

          <span className="w-px h-4 bg-[#26272B] mx-0.5 hidden sm:block" />

          {/* Zoom controls */}
          <div className="flex items-center bg-[#141416] border border-[#2A2B30] rounded-[4px] overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.72, +(z - 0.12).toFixed(2)))}
              title="تصغير (−)"
              className="h-8 w-7 flex items-center justify-center text-[#BEB9AE] hover:text-white hover:bg-[#222328] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="إعادة الحجم 100%"
              className="h-8 px-1.5 text-[11px] font-mono tabular-nums text-[#C9C4B8] hover:text-white cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.12).toFixed(2)))}
              title="تكبير (+)"
              className="h-8 w-7 flex items-center justify-center text-[#BEB9AE] hover:text-white hover:bg-[#222328] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onResetFolio}
            title="إعادة ترتيب أوراق الملف"
            className="h-8 w-8 rounded-[4px] bg-[#141416] hover:bg-[#1F1F24] border border-[#2A2B30] text-[#9E9B93] hover:text-[#ECE7DC] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Section Switcher */}
        <div className="hidden sm:flex items-center gap-1 bg-[#141416] border border-[#2A2B30] rounded-[4px] p-0.5 shrink-0">
          {folio.sections.map((sec) => {
            const active = sec.id === activeSection.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  onSelectSection(sec.id);
                  setSelectedSheetId(null);
                }}
                className={`h-7 px-2.5 rounded-[3px] text-[11px] font-display font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#D5A576] text-[#1A120A] font-semibold'
                    : 'text-[#A29E95] hover:text-[#ECE7DC]'
                }`}
              >
                {sec.tabLabel}
              </button>
            );
          })}
        </div>
      </header>

      {/* MAIN DEAD-FLAT EDITORIAL PAPER FOLIO STAGE */}
      <main className="flex-1 w-full flex items-center justify-center p-4 sm:p-7 md:p-9 overflow-auto">
        <div
          className="relative transition-transform duration-150 ease-out"
          style={{
            width: 'min(90vw, calc((100vh - 88px) * 1.38))',
            aspectRatio: '1.38 / 1',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* PROTRUDING RIGHT-SIDE DIE-CUT MANILA FOLDER INDEX TABS (exact silhouette from reference!) */}
          <div
            className="absolute top-[1.2%] bottom-[6%] left-full w-[3.1%] flex flex-col gap-[2%] pointer-events-auto"
            dir="ltr"
          >
            {folio.sections.map((sec, idx) => {
              const active = sec.id === activeSection.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    onSelectSection(sec.id);
                    setSelectedSheetId(null);
                  }}
                  title={sec.tabLabel}
                  style={{
                    height: '24%',
                    marginTop: idx === 0 ? '0%' : '2%',
                    clipPath: 'polygon(0% 0%, 100% 7%, 100% 89%, 0% 100%)',
                    background: active
                      ? 'linear-gradient(90deg, #C79668 0%, #D4A476 42%, #CE9E70 100%)'
                      : 'linear-gradient(90deg, #9A714B 0%, #AD8259 55%, #A3784F 100%)',
                    opacity: active ? 1 : 0.72,
                  }}
                  className="w-full cursor-pointer transition-opacity hover:opacity-100 flex items-center justify-center"
                >
                  <span className="sr-only">{sec.tabLabel}</span>
                </button>
              );
            })}
          </div>

          {/* OPEN TWO-PANEL KRAFT / MANILA CARDBOARD FOLDER */}
          <div
            ref={folderRef}
            dir="ltr"
            className="relative w-full h-full rounded-[2px] shadow-[0_26px_70px_rgba(0,0,0,0.85)]"
            style={{
              backgroundColor: '#D4A476',
              backgroundImage: `
                radial-gradient(rgba(96, 58, 24, 0.06) 1px, transparent 0),
                linear-gradient(180deg, rgba(255,244,230,0.12) 0%, rgba(155,105,60,0.06) 50%, rgba(84,48,18,0.14) 100%)
              `,
              backgroundSize: '6px 6px, 100% 100%',
            }}
          >
            {/* Outer crisp subtle cardboard bevel */}
            <div className="pointer-events-none absolute inset-0 border border-[#E5BC93]/35 rounded-[2px]" />

            {/* CENTRAL VERTICAL FOLD CREASE & SPINE SHADOW */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3.6%] z-[5]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(84,48,18,0) 0%, rgba(84,48,18,0.16) 38%, rgba(56,30,10,0.34) 50%, rgba(255,242,226,0.18) 54%, rgba(84,48,18,0.08) 72%, rgba(84,48,18,0) 100%)',
              }}
            />
            <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-px w-px bg-[#5C3718]/35 z-[6]" />

            {/* Bottom center kraft folder notch where left & right covers split */}
            <div
              className="pointer-events-none absolute -bottom-[1px] left-1/2 -translate-x-1/2 w-[1.8%] h-[1.1%] bg-[#050506] z-[6]"
              style={{ clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)' }}
            />

            {/* LEFT INNER BACKING SHEET (Pale Pistachio-Cream #E6EBC8) */}
            <div
              className="absolute top-[2.6%] bottom-[2.7%] left-[2.1%] w-[46.9%] shadow-[0_2px_7px_rgba(40,24,8,0.22)] flex flex-col justify-end p-[2.2%] z-[2]"
              style={{ backgroundColor: activeSection.leftBackingColor }}
            >
              <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-mono tracking-[0.06em] uppercase text-[#2F352A]/85">
                <span dir="auto">{activeSection.footerText}</span>
              </div>
            </div>

            {/* RIGHT INNER BACKING SHEET (Fresh Botanical Emerald Green #52B467) */}
            <div
              className="absolute top-[2.6%] bottom-[2.7%] left-[51.0%] w-[46.9%] shadow-[0_2px_7px_rgba(40,24,8,0.24)] flex flex-col justify-between p-[2.2%] z-[2]"
              style={{ backgroundColor: activeSection.rightBackingColor }}
            >
              {/* Top-left section code kicker (e.g. SECTION 11) */}
              <div className="flex items-start justify-between">
                {editingHeader ? (
                  <input
                    type="text"
                    value={activeSection.sectionCode}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateSection(activeSection.id, { sectionCode: e.target.value })
                    }
                    onBlur={() => setEditingHeader(false)}
                    autoFocus
                    className="bg-black/10 text-[#13331A] text-[10px] font-mono font-bold tracking-[0.08em] uppercase px-1.5 py-0.5 rounded-[2px] outline-none w-32"
                  />
                ) : (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setEditingHeader(true)}
                    title="انقر لتعديل رمز القسم"
                    className="text-[9px] sm:text-[10px] font-mono font-bold tracking-[0.08em] uppercase text-[#14371B]/90 hover:text-[#0A200F] cursor-text text-left"
                  >
                    {activeSection.sectionCode}
                  </button>
                )}
              </div>

              {/* Vertical rotated section heading along left/spine margin of green sheet (matches 'Tips from the top') */}
              <div className="absolute left-[4.2%] top-[16%] bottom-[26%] flex items-center justify-center pointer-events-auto">
                <input
                  type="text"
                  dir="auto"
                  value={activeSection.verticalTitle}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onUpdateSection(activeSection.id, { verticalTitle: e.target.value })
                  }
                  aria-label="عنوان القسم العمودي"
                  className="bg-transparent text-[#13351A] font-display font-medium text-[clamp(14px,1.9vw,24px)] tracking-tight outline-none focus:bg-black/10 rounded-[2px] px-1 cursor-text text-center"
                  style={{
                    writingMode: 'vertical-rl',
                    transform: 'rotate(180deg)',
                    height: '100%',
                  }}
                />
              </div>

              {/* Bottom-left micro editorial footer on emerald sheet */}
              <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-mono tracking-[0.06em] uppercase text-[#14371B]/90">
                <span dir="auto">{activeSection.footerText}</span>
              </div>
            </div>

            {/* LAYERED INTERACTIVE PAPER SHEETS & OVERLAPPING LAVENDER MEMO CARDS */}
            {sectionSheets.map((sheet) => {
              const styleMeta = VARIANT_META[sheet.variant];
              const isSelected = selectedSheetId === sheet.id;
              const isRuled = Boolean(styleMeta.ruled);

              return (
                <article
                  key={sheet.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedSheetId(sheet.id);
                    bringToFront(sheet);
                  }}
                  style={{
                    left: `${sheet.xPct}%`,
                    top: `${sheet.yPct}%`,
                    width: `${sheet.wPct}%`,
                    minHeight: `${sheet.hPct}%`,
                    zIndex: sheet.zIndex,
                    backgroundColor: styleMeta.bg,
                    backgroundImage: isRuled
                      ? 'repeating-linear-gradient(to bottom, transparent 0px, transparent 20px, rgba(114, 122, 126, 0.25) 20px, rgba(114, 122, 126, 0.25) 21px)'
                      : 'radial-gradient(rgba(30,28,36,0.03) 1px, transparent 0)',
                    backgroundSize: isRuled ? '100% 21px' : '5px 5px',
                    backgroundPosition: isRuled ? '0 14px' : '0 0',
                  }}
                  className={`group absolute flex flex-col justify-between transition-shadow duration-150 ${
                    sheet.variant === 'lavender_card'
                      ? 'shadow-[0_10px_22px_-5px_rgba(0,0,0,0.38),0_2px_6px_rgba(0,0,0,0.22)]'
                      : 'shadow-[0_6px_16px_-4px_rgba(0,0,0,0.32),0_1px_4px_rgba(0,0,0,0.18)]'
                  } ${
                    isSelected
                      ? 'ring-2 ring-[#E56320]/85 ring-offset-1 ring-offset-transparent'
                      : 'hover:ring-1 hover:ring-black/25'
                  }`}
                >
                  {/* Realistic Silver Wire Paperclip (Top-Left, overhanging slightly above edge) */}
                  {sheet.clip === 'paperclip' && (
                    <div className="absolute -top-[10px] left-[7%] z-20 pointer-events-none">
                      <SilverPaperclipSvg />
                    </div>
                  )}

                  {/* Realistic Black-and-Chrome Steel Binder Clip (Top-Right, clamping top edge) */}
                  {sheet.clip === 'binder' && (
                    <div className="absolute -top-[8px] right-[2.5%] z-20 pointer-events-none">
                      <BlackBinderClipSvg />
                    </div>
                  )}

                  {/* Floating Subtle Micro-Toolbar when Selected */}
                  {isSelected && (
                    <div
                      dir="rtl"
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute -top-9 right-0 z-50 flex items-center gap-1 px-1.5 py-1 rounded-[4px] bg-[#121215] border border-[#2F3036] shadow-xl text-[#ECE7DC]"
                    >
                      <button
                        type="button"
                        onPointerDown={(e) => startDragSheet(sheet, e)}
                        title="اسحب لتحريك الورقة"
                        className="h-6 px-1.5 rounded-[3px] bg-[#222329] hover:bg-[#2F3139] text-[10px] font-display flex items-center gap-1 cursor-grab active:cursor-grabbing whitespace-nowrap"
                      >
                        <Move className="w-3 h-3 text-[#D8A878]" />
                        <span>تحريك</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const nextClip =
                            CLIP_CYCLE[
                              (CLIP_CYCLE.indexOf(sheet.clip) + 1) % CLIP_CYCLE.length
                            ];
                          onUpdateSheet(sheet.id, { clip: nextClip });
                        }}
                        title="تغيير المشبك (سلكي / أسود / بدون)"
                        className="h-6 px-1.5 rounded-[3px] hover:bg-[#24252B] text-[10px] font-display flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Paperclip className="w-3 h-3 text-[#D8A878]" />
                        <span>
                          {sheet.clip === 'paperclip'
                            ? 'مشبك سلكي'
                            : sheet.clip === 'binder'
                              ? 'مشبك أسود'
                              : 'بدون مشبك'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const nextVar =
                            VARIANT_CYCLE[
                              (VARIANT_CYCLE.indexOf(sheet.variant) + 1) %
                                VARIANT_CYCLE.length
                            ];
                          onUpdateSheet(sheet.id, { variant: nextVar });
                        }}
                        title="تبديل لون ونوع الورقة"
                        className="h-6 px-1.5 rounded-[3px] hover:bg-[#24252B] text-[10px] font-display flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Layers className="w-3 h-3 text-[#D8A878]" />
                        <span>{styleMeta.label}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSheet(sheet.id);
                          setSelectedSheetId(null);
                        }}
                        title="حذف الورقة"
                        className="h-6 w-6 rounded-[3px] hover:bg-[#5E1F1F] text-[#E8B2B2] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Quick Drag Strip along top edge (so user can grab & slide any card effortlessly even without clicking toolbar!) */}
                  <div
                    onPointerDown={(e) => startDragSheet(sheet, e)}
                    title="اسحب لتحريك الورقة"
                    className="h-4 w-full cursor-grab active:cursor-grabbing shrink-0"
                  />

                  {/* Sheet Editorial Body Prose (inline editable) */}
                  <div
                    className={`flex-1 flex flex-col justify-between ${
                      isRuled
                        ? 'px-[9%] pb-[6%] pt-[3%]'
                        : sheet.variant === 'cream_sheet'
                          ? 'px-[8%] pb-[6%] pt-[3%]'
                          : 'px-[8%] pb-[6.5%] pt-[2%]'
                    }`}
                  >
                    <textarea
                      dir="auto"
                      value={sheet.body}
                      onChange={(e) => onUpdateSheet(sheet.id, { body: e.target.value })}
                      spellCheck={false}
                      rows={
                        sheet.variant === 'ruled_white'
                          ? 14
                          : sheet.variant === 'cream_sheet'
                            ? 11
                            : 5
                      }
                      style={{
                        color: styleMeta.ink,
                        lineHeight: isRuled ? '21px' : '1.68',
                      }}
                      className="w-full flex-1 bg-transparent resize-none outline-none font-mono text-[clamp(9.5px,1.02vw,12.5px)] tracking-[-0.01em] placeholder:opacity-40"
                    />

                    {/* Editorial Attribution / Caption Footer matching reference typography */}
                    <div
                      dir="auto"
                      className="mt-2 pt-1.5 flex flex-col gap-0.5"
                      style={{ color: styleMeta.subInk }}
                    >
                      <input
                        type="text"
                        dir="auto"
                        value={sheet.author}
                        onChange={(e) => onUpdateSheet(sheet.id, { author: e.target.value })}
                        placeholder="العنوان / الكاتب"
                        style={{ color: styleMeta.ink }}
                        className="w-full bg-transparent outline-none font-display font-bold text-[clamp(9px,0.92vw,11.5px)] leading-tight"
                      />
                      <input
                        type="text"
                        dir="auto"
                        value={sheet.role}
                        onChange={(e) => onUpdateSheet(sheet.id, { role: e.target.value })}
                        placeholder="الوصف"
                        className="w-full bg-transparent outline-none italic font-display text-[clamp(8.5px,0.82vw,10.5px)] leading-tight opacity-85"
                      />
                      <input
                        type="text"
                        dir="auto"
                        value={sheet.source}
                        onChange={(e) => onUpdateSheet(sheet.id, { source: e.target.value })}
                        placeholder="المصدر"
                        className="w-full bg-transparent outline-none font-mono text-[clamp(8px,0.78vw,10px)] leading-tight opacity-80"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};
