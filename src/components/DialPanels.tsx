/**
 * Small windows the sahifa's dials open: the saved-looks library, and the brushes legend.
 * Each sits just under its dial, closes on Esc or a tap outside, and never needs a scrollbar for
 * more than a few rows.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Save, X } from 'lucide-react';
import { requestMaterials } from '../utils/readyTextures';
import { PEN_KINDS, PEN_NAMES, PenKind, drawPenPreview } from '../utils/penKind';
import type { DialAnchor } from './SahifaDial';
import { toAr } from './NotebookRibbons';

const useDismiss = (ref: React.RefObject<HTMLElement | null>, onClose: () => void) => {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (ref.current?.contains(t)) return;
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
  }, [ref, onClose]);
};

/** Keep a window of the given size on the screen, just under the dial. */
const place = (anchor: DialAnchor, w: number, h: number) => ({
  left: Math.max(8, Math.min(window.innerWidth - w - 8, (anchor.right != null ? anchor.right + 10 : anchor.left))),
  top: Math.max(8, Math.min(window.innerHeight - h - 8, anchor.dialTop ?? anchor.top)),
});

type PresetKind = 'full' | 'notebook' | 'page' | 'stickers';
const KINDS: Array<{ id: PresetKind; label: string; save: string }> = [
  { id: 'full', label: 'دفتر كامل', save: 'احفظي شكل الدفتر كامل' },
  { id: 'notebook', label: 'الدفتر من برا', save: 'احفظي شكل الدفتر من برا' },
  { id: 'page', label: 'الصفحة', save: 'احفظي شكل الصفحة' },
  { id: 'stickers', label: 'الستيكرات', save: 'احفظي ستيكرات هالصفحة' },
];

export interface SavedLook {
  id: string;
  name: string;
  kind?: PresetKind;
  accentHex?: string;
}

/** «المكتبة»: save the way the notebook, a page or its stickers look now, or lay a saved look on. */
export const LibraryPanel: React.FC<{ anchor: DialAnchor; onClose: () => void; looks: SavedLook[] }> = ({
  anchor,
  onClose,
  looks,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<PresetKind>('full');
  useDismiss(ref, onClose);
  const pos = place(anchor, 270, 300);
  const mine = looks.filter((p) => (p.kind || 'full') === kind);
  const cur = KINDS.find((k) => k.id === kind)!;
  return createPortal(
    <div
      ref={ref}
      dir="rtl"
      role="dialog"
      aria-label="المكتبة"
      style={{ left: pos.left, top: pos.top, width: 270 }}
      className="fixed z-[80] rounded-2xl bg-[#1B1816]/95 backdrop-blur-md text-[#F3EFE6] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.6)] ring-1 ring-white/10 p-2.5"
    >
      <div className="flex items-center justify-between pb-2">
        <span className="text-[12px] font-bold">المكتبة</span>
        <button type="button" onClick={onClose} aria-label="إغلاق" className="w-6 h-6 rounded-md hover:bg-white/10 flex items-center justify-center cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1 pb-2">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKind(k.id)}
            className={`px-1 py-1.5 rounded-lg text-[10.5px] leading-tight cursor-pointer ${
              kind === k.id ? 'bg-[#C5A572] text-[#141311] font-bold' : 'bg-white/5 hover:bg-white/10'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => requestMaterials({ action: 'save-preset', kind })}
        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-[12px] cursor-pointer"
      >
        <Save className="w-3.5 h-3.5 shrink-0" />
        <span>{cur.save}</span>
      </button>
      <div className="mt-1.5 max-h-[170px] overflow-y-auto space-y-0.5">
        {mine.length === 0 && <p className="px-2 py-3 text-[11px] text-white/55 text-center">ما فيه محفوظات هنا بعد</p>}
        {mine.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => requestMaterials({ action: 'apply-preset', presetId: p.id })}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-right text-[12px] hover:bg-white/10 cursor-pointer"
          >
            <span className="block w-3 h-3 rounded-full shrink-0" style={{ background: p.accentHex || '#964112' }} />
            <span className="truncate">{p.name}</span>
          </button>
        ))}
      </div>
      {kind === 'full' && (
        <button
          type="button"
          onClick={() => requestMaterials({ action: 'presets' })}
          className="w-full mt-1 px-2.5 py-1.5 rounded-lg text-[11px] text-white/70 hover:bg-white/10 text-right cursor-pointer"
        >
          كل الأنماط…
        </button>
      )}
    </div>,
    document.body
  );
};

const PenPreview: React.FC<{ kind: PenKind }> = ({ kind }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    drawPenPreview(ctx, kind, '#F3EFE6', c.width, c.height);
  }, [kind]);
  return <canvas ref={ref} width={150} height={34} className="block" aria-hidden="true" />;
};

/** «!»: every brush by its number and the way it draws — numbers and pictures only. */
export const PenLegendPanel: React.FC<{
  anchor: DialAnchor;
  onClose: () => void;
  current: PenKind;
  onPick: (k: PenKind) => void;
}> = ({ anchor, onClose, current, onPick }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, onClose);
  const pos = place(anchor, 214, 520);
  return createPortal(
    <div
      ref={ref}
      dir="rtl"
      role="dialog"
      aria-label="دليل الفرش"
      style={{ left: pos.left, top: pos.top, width: 214 }}
      className="fixed z-[80] rounded-2xl bg-[#1B1816]/95 backdrop-blur-md text-[#F3EFE6] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.6)] ring-1 ring-white/10 p-2"
    >
      {PEN_KINDS.map((k, i) => (
        <button
          key={k}
          type="button"
          title={PEN_NAMES[k]}
          aria-label={`${i + 1} — ${PEN_NAMES[k]}`}
          onClick={() => {
            onPick(k);
            onClose();
          }}
          className={`w-full flex items-center gap-2.5 px-2 py-0.5 rounded-lg cursor-pointer hover:bg-white/10 ${
            current === k ? 'bg-white/10 text-[#C5A572]' : ''
          }`}
        >
          <span className="w-5 text-center text-[13px] font-bold tabular-nums">{toAr(i + 1)}</span>
          <PenPreview kind={k} />
        </button>
      ))}
    </div>,
    document.body
  );
};
