/**
 * The sahifa's three drop-down menus, in the top bar (they hang from a slot the bar leaves free on the sahifa page).
 *   التنظيم   — أجندة / مخطط جديد · حدث جديد · علامة جديدة
 *   التدوين   — نص جديد · مذكرة جديدة · رسم جديد (the brushes open under it)
 *   إضافات    — صورة جديدة · ستيكر جديد
 * Nothing here is repeated on the round dial. Things are added by dragging them out of the menu (never by a click),
 * and only in the view from above.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookPlus, Bookmark, Brush, CalendarPlus, ChevronDown, Eraser, Image as ImageIcon, StickyNote, Sticker, Type } from 'lucide-react';
import { PEN_KINDS, PEN_NAMES, PenKind, drawPenPreview } from '../utils/penKind';
import { toAr } from './NotebookRibbons';
import type { DialAnchor } from './SahifaDial';

const BrushPreview: React.FC<{ kind: PenKind }> = ({ kind }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    drawPenPreview(ctx, kind, '#2A2724', c.width, c.height);
  }, [kind]);
  return <canvas ref={ref} width={120} height={28} className="block shrink-0" aria-hidden="true" />;
};

export type Pt = { x: number; y: number };

export interface SahifaAddBarProps {
  renderAdditions: (close: () => void) => React.ReactNode;
  /** Things are added by dragging them from the menu and letting go where she wants them: `at` is the drop point. */
  onAgenda: (at: Pt) => void;
  onEvent: (at: Pt) => void;
  onBookmark: (anchor: DialAnchor) => void;
  onText: (at: Pt) => void;
  onNote: (at: Pt) => void;
  onImage: (at: Pt) => void;
  onSticker: (at: Pt) => void;
  /** True in the view from above — the only view that accepts additions. */
  topView: boolean;
  /** The brush in hand (while drawing) and whether the eraser is in hand. */
  activeBrush: PenKind | null;
  erasing: boolean;
  onPickBrush: (k: PenKind) => void;
  onEraser: () => void;
}

type Item = { id: string; label: string; Icon: React.FC<{ className?: string }>; run: (at: Pt) => void; sub?: boolean };

export const SahifaAddBar: React.FC<SahifaAddBarProps> = (p) => {
  const [open, setOpen] = useState<{ id: string; left: number; top: number } | null>(null);
  const [brushes, setBrushes] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // the top bar leaves a free slot on the sahifa page; hang the three menus there
  useEffect(() => {
    let t = 0;
    const find = () => {
      const el = document.getElementById('raqim-topbar-slot');
      setSlot((prev) => (prev === el ? prev : el));
    };
    find();
    t = window.setInterval(find, 600);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || barRef.current?.contains(t)) return;
      setOpen(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  // Adding is by dragging only: press the item, drag it, let go where it should go. A plain click adds nothing.
  const [ghost, setGhost] = useState<{ label: string; x: number; y: number } | null>(null);
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);
  const topViewRef = useRef(p.topView);
  topViewRef.current = p.topView;
  const startDrag = (e: React.PointerEvent, it: Item) => {
    if (e.button !== 0 || it.sub) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
        moved = true;
        setOpen(null);
      }
      if (moved) setGhost({ label: it.label, x: ev.clientX, y: ev.clientY });
    };
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setGhost(null);
      if (ev.type === 'pointercancel') return;
      if (!moved) {
        setToast(`اسحبي «${it.label}» وأفلتيه في المكان الذي تريدينه`);
        return;
      }
      if (!topViewRef.current) {
        setToast('ضعي على الوضع الرأسي للإضافة');
        return;
      }
      it.run({ x: ev.clientX, y: ev.clientY });
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const MENUS: Array<{ id: string; label: string; items: Item[] }> = [
    {
      id: 'org',
      label: 'التنظيم',
      items: [
        { id: 'agenda', label: 'أجندة / مخطط جديد', Icon: BookPlus, run: (at) => p.onAgenda(at) },
        { id: 'event', label: 'حدث جديد', Icon: CalendarPlus, run: (at) => p.onEvent(at) },
        { id: 'bookmark', label: 'علامة جديدة', Icon: Bookmark, run: (at) => p.onBookmark({ left: at.x, top: at.y + 6, right: at.x, dialTop: at.y }) },
      ],
    },
    {
      id: 'write',
      label: 'التدوين',
      items: [
        { id: 'text', label: 'نص جديد', Icon: Type, run: (at) => p.onText(at) },
        { id: 'note', label: 'مذكرة جديدة', Icon: StickyNote, run: (at) => p.onNote(at) },
        { id: 'draw', label: 'رسم جديد', Icon: Brush, run: () => {}, sub: true },
      ],
    },
    {
      id: 'more',
      label: 'تصميم الكتب',
      items: [
        { id: 'image', label: 'صورة جديدة', Icon: ImageIcon, run: (at) => p.onImage(at) },
        { id: 'sticker', label: 'ستيكر جديد', Icon: Sticker, run: (at) => p.onSticker(at) },
      ],
    },
  ];

  const trigger = (m: (typeof MENUS)[number]) => {
    const on = open?.id === m.id || (m.id === 'write' && (Boolean(p.activeBrush) || p.erasing));
    return (
      <button
        key={m.id}
        type="button"
        aria-haspopup={m.id==='more'?'dialog':'menu'}
        aria-expanded={open?.id === m.id}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setBrushes(false);
          setOpen((o) => (o?.id === m.id ? null : { id: m.id, left: r.left + r.width / 2, top: r.bottom + 6 }));
        }}
        className={`flex items-center gap-1 h-[26px] px-2.5 rounded-full font-alexandria font-bold whitespace-nowrap cursor-pointer transition-colors ${
          on ? 'bg-[#1A1917] text-[#F3EFE6] dark:bg-[#C5A572] dark:text-[#141311]' : 'text-[#3A3A3A] dark:text-[#EAE4DA] hover:bg-black/5 dark:hover:bg-white/10'
        }`}
        style={{ fontSize: 'clamp(10px, 1.55cqw, 13px)' }}
      >
        <span>{m.label}</span>
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>
    );
  };

  const bar = (
    <div ref={barRef} dir="rtl" data-sahifa-dial="" role="toolbar" aria-label="إضافة إلى مسطور" className="flex items-center">
      {MENUS.map((m, i) => (
        <React.Fragment key={m.id}>
          {i > 0 && <span aria-hidden="true" className="w-px h-4 bg-[#1A1917]/15 dark:bg-white/15 mx-0.5 shrink-0" />}
          {trigger(m)}
        </React.Fragment>
      ))}
    </div>
  );

  const current = MENUS.find((m) => m.id === open?.id);

  return (
    <>
      {slot ? createPortal(bar, slot) : (
        <div className="hidden sm:flex fixed top-[48px] left-1/2 -translate-x-1/2 z-[49] px-2 py-1 rounded-full bg-[#F5F2ED] dark:bg-[#1C1A17] border border-[#D1D1D1]/45 shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
          {bar}
        </div>
      )}

      {open &&
        current &&
        createPortal(
          <div
            ref={menuRef}
            dir="rtl"
            data-sahifa-dial=""
            role={current.id==='more'?'dialog':'menu'}
            aria-label={current.label}
            className={current.id==='more'? "fixed inset-0 z-[90]":"fixed z-[60] -translate-x-1/2 w-[236px] max-h-[75vh] overflow-y-auto rounded-2xl bg-[#F5F2ED] dark:bg-[#1C1A17] border border-[#D1D1D1]/55 dark:border-[#C5A572]/25 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.35)] py-1.5"}
            style={current.id==='more'?undefined:{left:open.left,top:open.top}}
          >
            {current.id==='more'?p.renderAdditions(()=>setOpen(null)):current.items.map((it) => (
              <React.Fragment key={it.id}>
                <button
                  type="button"
                  role="menuitem"
                  onPointerDown={(e) => startDrag(e, it)}
                  onClick={() => {
                    if (it.sub) setBrushes((v) => !v);
                  }}
                  style={{ touchAction: 'none' }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-right transition-colors hover:bg-black/5 dark:hover:bg-white/8 ${it.sub ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
                >
                  <it.Icon className="w-4 h-4 text-[#6B665D] dark:text-[#B5AEA2]" />
                  <span className="flex-1 text-[12.5px] text-[#2A2724] dark:text-[#EAE4DA] font-alexandria">{it.label}</span>
                  {it.sub ? <ChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform ${brushes ? 'rotate-180' : ''}`} /> : <span aria-hidden="true" className="text-[14px] leading-none opacity-35 select-none">⠿</span>}
                </button>
                {it.sub && brushes && (
                  <div className="border-y border-[#1A1917]/8 dark:border-white/8 bg-black/[0.025] dark:bg-white/[0.03] py-1">
                    {PEN_KINDS.map((k, i) => (
                      <button
                        key={k}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          p.onPickBrush(k);
                          setOpen(null);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-right cursor-pointer transition-colors ${
                          p.activeBrush === k ? 'bg-black/8 dark:bg-white/12' : 'hover:bg-black/5 dark:hover:bg-white/8'
                        }`}
                      >
                        <span className="w-5 text-center text-[12px] text-[#6B665D] dark:text-[#B5AEA2] font-alexandria">{toAr(i + 1)}</span>
                        <span className="flex-1 text-[12px] text-[#2A2724] dark:text-[#EAE4DA] font-alexandria">{PEN_NAMES[k]}</span>
                        <span className="dark:invert">
                          <BrushPreview kind={k} />
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        p.onEraser();
                        setOpen(null);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-right cursor-pointer ${
                        p.erasing ? 'bg-black/8 dark:bg-white/12' : 'hover:bg-black/5 dark:hover:bg-white/8'
                      }`}
                    >
                      <Eraser className="w-4 h-4 text-[#6B665D] dark:text-[#B5AEA2]" />
                      <span className="flex-1 text-[12px] text-[#2A2724] dark:text-[#EAE4DA] font-alexandria">ممحاة</span>
                    </button>
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>,
          document.body
        )}
      {ghost &&
        createPortal(
          <div
            aria-hidden="true"
            className="fixed z-[200] pointer-events-none px-3 py-1.5 rounded-full text-[12px] font-alexandria font-bold shadow-[0_10px_24px_-6px_rgba(0,0,0,0.5)] -translate-x-1/2 -translate-y-1/2 bg-[#1A1917] text-[#F3EFE6]"
            style={{ left: ghost.x, top: ghost.y, opacity: p.topView ? 0.95 : 0.55 }}
          >
            {p.topView ? '＋ ' : '⛔ '}
            {ghost.label}
          </div>,
          document.body
        )}
      {toast &&
        createPortal(
          <div
            role="status"
            dir="rtl"
            className="fixed z-[200] left-1/2 -translate-x-1/2 top-16 px-4 py-2 rounded-full bg-[#1A1917] text-[#F3EFE6] text-[12.5px] font-alexandria shadow-[0_12px_28px_-8px_rgba(0,0,0,0.5)]"
          >
            {toast}
          </div>,
          document.body
        )}
    </>
  );
};
