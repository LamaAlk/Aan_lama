/**
 * «ملف الخامات»: the ready cover pictures and ready textures Lama gave, kept in one folder that opens
 * from the materials dial. Drag a swatch and let go on what should wear it: the notebook cover or its
 * pages, the calendar, the timeline board or its paper, the desk, or one of the desk books.
 * Works with a mouse and with a finger (pointer events, not the browser's drag-and-drop).
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { PATTERNS, patternBackground } from './PatternLayer';
import { PROCEDURAL_LABEL, PROCEDURAL_SWATCHES, generateProcedural, proceduralId } from '../utils/proceduralMaterials';
import {
  DESK_BOOK_MATERIAL_EVENT,
  DeskBookMaterialDrop,
  MaterialItem,
  MaterialTarget,
  READY_COVERS,
  READY_TEXTURES,
  requestMaterials,
} from '../utils/readyTextures';

type DropTarget = { kind: 'surface'; target: MaterialTarget; label: string } | { kind: 'book'; bookId: string; label: string };

const LABEL: Record<MaterialTarget, string> = {
  cover: 'غلاف الدفتر',
  paper: 'ورق الدفتر',
  workspace: 'لبّاد التقويم',
  wall: 'الجدار',
  table: 'الطاولة',
  timeline_frame: 'غلاف اللوح الزمني',
  timeline_paper: 'ورق اللوح الزمني',
  calendar_frame: 'غلاف لوح التقويم',
  calendar_paper: 'ورق التقويم',
};

/** What is under the finger: the nearest surface that can wear a material. */
const surfaceAt = (x: number, y: number): DropTarget | null => {
  let el = document.elementFromPoint(x, y) as HTMLElement | null;
  while (el) {
    const book = el.getAttribute('data-desk-book');
    if (book) return { kind: 'book', bookId: book, label: el.getAttribute('data-desk-book-title') || 'الكتاب' };
    if (el.classList.contains('page-stack-right') || el.classList.contains('page-stack-left'))
      return { kind: 'surface', target: 'paper', label: LABEL.paper };
    if (
      el.classList.contains('book-board-left') ||
      el.classList.contains('book-board-right') ||
      el.classList.contains('front-cover')
    )
      return { kind: 'surface', target: 'cover', label: LABEL.cover };
    const t = el.getAttribute('data-material-surface') as MaterialTarget | null;
    if (t && LABEL[t]) return { kind: 'surface', target: t, label: LABEL[t] };
    el = el.parentElement;
  }
  return null;
};

const ITEMS: Array<MaterialItem & { label: string; thumb: string }> = [
  ...READY_COVERS.map((c) => ({ kind: 'cover' as const, id: c.id, label: c.label, thumb: c.url })),
  ...READY_TEXTURES.map((t) => ({ kind: 'texture' as const, id: t.id, label: t.label, thumb: t.shade })),
  // clear vector layers that lie over any picture, and «بدون» to take a layer off
  ...PATTERNS.map((p) => ({ kind: 'pattern' as const, id: p.id, label: p.label, thumb: '' })),
  { kind: 'pattern' as const, id: 'none', label: 'بدون طبقة', thumb: '' },
];

/** How a swatch looks: a picture, a texture on leather brown, or a clear layer on paper. */
const swatchStyle = (it: (typeof ITEMS)[number]): React.CSSProperties =>
  it.kind === 'pattern'
    ? it.id === 'none'
      ? { backgroundColor: '#FBF8F1', backgroundImage: 'linear-gradient(135deg, transparent 46%, #C0392B 46%, #C0392B 54%, transparent 54%)' }
      : { backgroundColor: '#FBF8F1', ...patternBackground(it.id as 'lines' | 'dots' | 'grid'), backgroundSize: '9px 9px' }
    : {
        backgroundImage: `url(${it.thumb})`,
        ...(it.kind === 'texture' ? { backgroundColor: '#8B6F47', backgroundBlendMode: 'soft-light' } : {}),
      };

export const MaterialsFolder: React.FC<{
  anchor: { left: number; top: number };
  onClose: () => void;
  /** Her own pictures in the library, and adding one («+»). */
  userCovers?: Array<{ id: string; url: string }>;
  onAddUserCover?: (f: File) => void;
}> = ({ anchor, onClose, userCovers = [], onAddUserCover }) => {
  const own = userCovers.map((c) => ({ kind: 'cover' as const, id: c.id, label: 'صورتك', thumb: c.url }));
  // fur, nap and leather drawn by code (small previews here; the full tile is drawn on use)
  const [generated, setGenerated] = useState<Array<{ kind: 'cover'; id: string; label: string; thumb: string }>>([]);
  useEffect(() => {
    const t = window.setTimeout(() => {
      setGenerated(
        PROCEDURAL_SWATCHES.map((g) => ({
          kind: 'cover' as const,
          id: proceduralId(g.kind, g.hex),
          label: `${PROCEDURAL_LABEL[g.kind]} ${g.tone}`,
          thumb: generateProcedural(g.kind, g.hex, 192),
        }))
      );
    }, 30);
    return () => window.clearTimeout(t);
  }, []);
  const boxRef = useRef<HTMLDivElement>(null);
  // «+»: the folder opens big; there each swatch can be dragged to the row that suits it (kept)
  const [big, setBig] = useState(false);
  type RowId = 'covers' | 'generated' | 'texture' | 'pattern';
  const ROW_KEY = 'RAQIM_MATERIAL_ROWS_V1';
  const [rowOf, setRowOf] = useState<Record<string, RowId>>(() => {
    try {
      return JSON.parse(localStorage.getItem(ROW_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const moveToRow = (key: string, row: RowId) => {
    setRowOf((prev) => {
      const next = { ...prev, [key]: row };
      try {
        localStorage.setItem(ROW_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked */
      }
      return next;
    });
  };
  const [ghost, setGhost] = useState<{ item: (typeof ITEMS)[number]; x: number; y: number; over: DropTarget | null } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dragRef = useRef<{ item: (typeof ITEMS)[number]; sx: number; sy: number; id: number; moved: boolean } | null>(null);

  // tapping elsewhere (not while dragging) or Esc closes the folder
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

  const apply = (item: MaterialItem, to: DropTarget) => {
    if (to.kind === 'book') {
      const mine = userCovers.find((c) => c.id === item.id);
      const gen = item.id.startsWith('gen:') ? item.id.split(':') : null;
      const url = mine?.url || (gen ? generateProcedural(gen[1] as 'fur' | 'nap' | 'leather' | 'paper', gen[2]) : undefined);
      window.dispatchEvent(
        new CustomEvent<DeskBookMaterialDrop>(DESK_BOOK_MATERIAL_EVENT, {
          detail: { bookId: to.bookId, item: { kind: item.kind, id: item.id }, url },
        })
      );
    } else {
      requestMaterials({ action: 'drop', target: to.target, item: { kind: item.kind, id: item.id } });
    }
    setDone(`صار على ${to.label}`);
    window.setTimeout(() => setDone(null), 1600);
  };

  const onDown = (e: React.PointerEvent, item: (typeof ITEMS)[number]) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* not a live pointer */
    }
    dragRef.current = { item, sx: e.clientX, sy: e.clientY, id: e.pointerId, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    d.moved = true;
    // the folder itself is not a drop place
    const insideFolder = boxRef.current?.contains(document.elementFromPoint(e.clientX, e.clientY));
    setGhost({ item: d.item, x: e.clientX, y: e.clientY, over: insideFolder ? null : surfaceAt(e.clientX, e.clientY) });
  };
  const onUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    setGhost(null);
    if (!d || !d.moved) return;
    const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const insideFolder = boxRef.current?.contains(under);
    if (insideFolder) {
      // let go on another row: the swatch moves there
      const row = under?.closest?.('[data-mat-row]')?.getAttribute('data-mat-row') as RowId | null | undefined;
      if (row) moveToRow(`${d.item.kind}-${d.item.id}`, row);
      return;
    }
    const to = surfaceAt(e.clientX, e.clientY);
    if (to) apply(d.item, to);
  };

  const baseRow = (it: (typeof ITEMS)[number], isGen: boolean): RowId =>
    isGen ? 'generated' : it.kind === 'texture' ? 'texture' : it.kind === 'pattern' ? 'pattern' : 'covers';
  const all = [
    ...own.map((i) => ({ i, row: baseRow(i, false) })),
    ...ITEMS.filter((i) => i.kind === 'cover').map((i) => ({ i, row: baseRow(i, false) })),
    ...generated.map((i) => ({ i, row: baseRow(i, true) })),
    ...ITEMS.filter((i) => i.kind === 'texture').map((i) => ({ i, row: baseRow(i, false) })),
    ...ITEMS.filter((i) => i.kind === 'pattern').map((i) => ({ i, row: baseRow(i, false) })),
  ];
  const inRow = (r: RowId) =>
    all.filter((x) => (rowOf[`${x.i.kind}-${x.i.id}`] || x.row) === r).map((x) => x.i);
  const cols = big ? 'grid-cols-10' : 'grid-cols-5';

  const sw = (it: (typeof ITEMS)[number]) => (
    <button
      key={`${it.kind}-${it.id}`}
      type="button"
      onPointerDown={(e) => onDown(e, it)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      title={`${it.label} — اسحبيها على ما تبين يلبسها`}
      aria-label={`${it.kind === 'cover' ? 'خلفية' : it.kind === 'texture' ? 'ملمس' : 'طبقة'}: ${it.label}`}
      className="group flex flex-col items-center gap-0.5 cursor-grab active:cursor-grabbing touch-none"
    >
      <span
        className={`block ${big ? 'w-[64px] h-[64px]' : 'w-12 h-12'} rounded-lg ring-1 ring-black/10 group-hover:ring-2 group-hover:ring-[#C5A572] bg-cover bg-center shadow-sm`}
        style={swatchStyle(it)}
      />
      <span className="text-[9px] leading-none text-[#57534E] dark:text-[#B8B2A6] whitespace-nowrap">{it.label}</span>
    </button>
  );

  return createPortal(
    <>
      <div
        ref={boxRef}
        dir="rtl"
        role="dialog"
        aria-label="ملف الخامات"
        className={`fixed z-[80] ${big ? 'w-[min(860px,calc(100vw-24px))]' : 'w-[316px]'} rounded-2xl bg-[#F1F0EE]/95 dark:bg-[#1B1916]/95 backdrop-blur-sm p-2.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)] border border-white/60 dark:border-[#2C2A26]`}
        style={{
          left: big ? Math.max(8, (window.innerWidth - Math.min(860, window.innerWidth - 24)) / 2) : Math.max(8, Math.min(anchor.left, window.innerWidth - 324)),
          top: big ? 12 : anchor.top,
          maxHeight: `calc(100vh - ${(big ? 12 : anchor.top) + 10}px)`,
          overflowY: 'auto',
          scrollbarWidth: 'none',
        }}
      >
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-[13px] font-alexandria font-semibold text-[#8B6F47] dark:text-[#C5A572]">ملف الخامات</h3>
          <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBig((v) => !v)}
            aria-label={big ? 'تصغير ملف الخامات' : 'تكبير ملف الخامات'}
            title={big ? 'تصغير' : 'تكبير — وبعدها ترتّبين كل خامة بالصف اللي يناسبها'}
            className="w-6 h-6 rounded-full bg-white/80 dark:bg-[#24211D] flex items-center justify-center cursor-pointer text-[#57534E] dark:text-[#CFC8BC]"
          >
            {big ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق ملف الخامات"
            className="w-6 h-6 rounded-full bg-white/80 dark:bg-[#24211D] flex items-center justify-center cursor-pointer text-[#57534E] dark:text-[#CFC8BC]"
          >
            <X className="w-3 h-3" />
          </button>
          </div>
        </div>
        <p className="text-[10px] text-[#6E675C] dark:text-[#A69E91] mb-2 leading-snug">
          اسحبي الخامة وافلتيها على الغلاف أو الورق أو التقويم أو اللوح أو أحد الكتب. الصورة والملمس يحلّون محل القديم. بعد التكبير تقدرين تسحبين أي خامة وتفلتينها على صف ثاني فتستقر فيه.
        </p>
        <div className="rounded-xl bg-white dark:bg-[#141311] p-2 space-y-2">
          <div>
            <span className="block text-[11px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE6] mb-1">صور</span>
            <div className={`grid ${cols} gap-1.5 min-h-[40px]`} data-mat-row="covers">
              {onAddUserCover && (
                <label
                  title="إضافة صورة للمكتبة"
                  aria-label="إضافة صورة لمكتبة الخلفيات"
                  className="relative w-12 h-12 rounded-lg border border-dashed border-[#8B6F47]/60 flex items-center justify-center text-[#8B6F47] text-[20px] leading-none cursor-pointer hover:bg-[#8B6F47]/10"
                >
                  +
                  <input
                    type="file"
                    accept="image/*"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) onAddUserCover(f);
                    }}
                  />
                </label>
              )}
              {inRow('covers').map(sw)}
            </div>
          </div>
          <div className="border-t border-[#ECE8E0] dark:border-[#2A2722] pt-2">
            <span className="block text-[11px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE6] mb-1">
              فرو ووبر وجلد وورق <span className="font-normal text-[#8A8378]">(مرسومة بالبرمجة، بملمسها)</span>
            </span>
            <div className={`grid ${cols} gap-1.5 min-h-[40px]`} data-mat-row="generated">{inRow('generated').map(sw)}</div>
          </div>
          <div className="border-t border-[#ECE8E0] dark:border-[#2A2722] pt-2">
            <span className="block text-[11px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE6] mb-1">ملمس</span>
            <div className={`grid ${cols} gap-1.5 min-h-[40px]`} data-mat-row="texture">{inRow('texture').map(sw)}</div>
          </div>
          <div className="border-t border-[#ECE8E0] dark:border-[#2A2722] pt-2">
            <span className="block text-[11px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE6] mb-1">
              طبقات شفافة <span className="font-normal text-[#8A8378]">(فوق أي صورة)</span>
            </span>
            <div className={`grid ${cols} gap-1.5 min-h-[40px]`} data-mat-row="pattern">{inRow('pattern').map(sw)}</div>
          </div>
        </div>
        {done && (
          <p role="status" className="mt-1.5 text-center text-[10px] font-semibold text-[#5B7F4A] dark:text-[#9CC58A]">
            {done}
          </p>
        )}
      </div>

      {/* the swatch in hand, and the name of what it would land on */}
      {ghost && (
        <div
          aria-hidden="true"
          className="fixed z-[90] pointer-events-none flex flex-col items-center gap-1"
          style={{ left: ghost.x - 26, top: ghost.y - 26 }}
        >
          <span
            className={`block w-[52px] h-[52px] rounded-lg bg-cover bg-center shadow-[0_14px_24px_-8px_rgba(0,0,0,0.5)] ring-2 ${
              ghost.over ? 'ring-[#C5A572]' : 'ring-white/70'
            }`}
            style={{
              ...swatchStyle(ghost.item),
              transform: 'rotate(-4deg) scale(1.05)',
              opacity: 0.92,
            }}
          />
          {ghost.over && (
            <span className="px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] whitespace-nowrap">{ghost.over.label}</span>
          )}
        </div>
      )}
    </>,
    document.body
  );
};
