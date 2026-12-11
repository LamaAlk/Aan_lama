/**
 * «الغلاف»: arrange the notebook's closed cover and add photos. A board shows the cover; photos and
 * writing are dragged into place, sized and turned, and show on the closed book.
 */
import React, { useRef, useState } from 'react';
import { NotebookCoverItem } from '../types';
import { CoverItemView } from './NotebookCoverItems';

/** A photo, at most 900 px on its long side, kept light for the account. */
const readPhoto = (f: File): Promise<string> =>
  new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => {
      const raw = String(fr.result || '');
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/webp', 0.85));
      };
      img.src = raw;
    };
    fr.readAsDataURL(f);
  });

const btn =
  'h-[24px] rounded-[4px] bg-[#E2E2E2] dark:bg-[#2A2723] border border-[#C9C9C9] dark:border-[#3A3630] text-[11px] cursor-pointer flex items-center justify-center relative overflow-hidden';
const row = 'border-t border-[#D2D2D2] dark:border-[#34312C] py-[3px] flex items-center gap-1.5 text-[11px] text-[#1A1917] dark:text-[#F3EFE6]';

export const CoverEditor: React.FC<{
  items: NotebookCoverItem[];
  onChange: (next: NotebookCoverItem[]) => void;
  /** Page height ÷ width. */
  pageRatio: number;
}> = ({ items, onChange, pageRatio }) => {
  const [sel, setSel] = useState<string | null>(items[items.length - 1]?.id ?? null);
  const boardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const cur = items.find((i) => i.id === sel);
  const patch = (id: string, p: Partial<NotebookCoverItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const add = (it: Omit<NotebookCoverItem, 'id'>) => {
    const n: NotebookCoverItem = { ...it, id: `ci_${Date.now().toString(36)}${Math.floor(Math.random() * 99)}` };
    onChange([...items, n]);
    setSel(n.id);
  };
  const share = (e: React.PointerEvent) => {
    const r = boardRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  return (
    <div dir="rtl" className="flex gap-3 items-stretch font-alexandria" style={{ height: 'min(500px, calc(100vh - 120px))' }}>
      <div className="w-[236px] shrink-0 flex flex-col overflow-y-auto [scrollbar-width:none]">
        <label className={`${btn} mb-1.5`}>
          إضافة صورة
          <input
            type="file"
            accept="image/*"
            multiple
            aria-label="إضافة صورة للغلاف"
            className="absolute inset-0 opacity-0 cursor-pointer"
            onChange={(e) => {
              const files = Array.from(e.target.files || []) as File[];
              e.target.value = '';
              files.forEach((f, k) =>
                void readPhoto(f).then((url) => add({ kind: 'photo', url, x: 50 + k * 6, y: 45 + k * 6, w: 38, rot: 0 }))
              );
            }}
          />
        </label>
        <button type="button" onClick={() => add({ kind: 'text', text: 'نص', x: 50, y: 20, w: 60, rot: 0 })} className={`${btn} mb-2`}>
          إضافة نص
        </button>

        {cur ? (
          <>
            {cur.kind === 'text' && (
              <div className={row}>
                <span className="shrink-0">النص :</span>
                <input
                  value={cur.text || ''}
                  onChange={(e) => patch(cur.id, { text: e.target.value.slice(0, 60) })}
                  aria-label="نص الغلاف"
                  className="flex-1 min-w-0 bg-transparent outline-none"
                />
              </div>
            )}
            <div className={row}>
              <span className="w-[40px] shrink-0">الحجم</span>
              <input type="range" min={8} max={100} value={cur.w} aria-label="الحجم" onChange={(e) => patch(cur.id, { w: Number(e.target.value) })} className="flex-1 min-w-0 accent-[#8A8A8A] cursor-pointer" />
            </div>
            <div className={row}>
              <span className="w-[40px] shrink-0">تدوير</span>
              <input type="range" min={-180} max={180} value={cur.rot} aria-label="تدوير" onChange={(e) => patch(cur.id, { rot: Number(e.target.value) })} className="flex-1 min-w-0 accent-[#8A8A8A] cursor-pointer" />
            </div>
            <div className={`${row} gap-2`}>
              <button type="button" className="cursor-pointer" onClick={() => onChange([...items.filter((i) => i.id !== cur.id), cur])}>
                إلى الأمام
              </button>
              <button type="button" className="cursor-pointer" onClick={() => onChange([cur, ...items.filter((i) => i.id !== cur.id)])}>
                إلى الخلف
              </button>
              <button
                type="button"
                className="cursor-pointer text-[#9A2626] mr-auto"
                onClick={() => {
                  onChange(items.filter((i) => i.id !== cur.id));
                  setSel(null);
                }}
              >
                حذف
              </button>
            </div>
          </>
        ) : (
          <p className="text-[10.5px] text-[#8A8378] leading-snug py-1">أضيفي صورة أو نصاً، واسحبيها على الغلاف لين تنسّقينه.</p>
        )}

        <div className="mt-auto pt-3">
          <div className="h-[24px] rounded-[4px] bg-[#DADADA] dark:bg-[#2A2723] border border-[#C6C6C6] dark:border-[#3A3630] text-[11px] flex items-center justify-center">
            ما على الغلاف الحين
          </div>
          <ul className="text-[11px] text-center">
            {items.map((it, i) => (
              <li key={it.id} className="border-b border-[#8C8C8C]">
                <button type="button" onClick={() => setSel(it.id)} aria-pressed={sel === it.id} className={`w-full h-[24px] cursor-pointer ${sel === it.id ? 'font-bold bg-black/5' : ''}`}>
                  {it.kind === 'photo' ? `صورة ${i + 1}` : it.text || 'نص'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* the cover */}
      <div className="flex-1 min-w-0 flex items-center justify-center bg-[#E8E6E1] dark:bg-[#24211D] rounded">
        <div
          ref={boardRef}
          className="relative h-full max-h-full rounded-[6px] shadow-[0_6px_18px_-6px_rgba(0,0,0,0.5)] overflow-hidden touch-none"
          style={{ aspectRatio: `${1} / ${pageRatio}`, backgroundColor: '#B9B3A3', backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,0.18) 0, rgba(0,0,0,0) 6%)' }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const p = share(e);
            patch(d.id, { x: Math.max(0, Math.min(100, p.x - d.dx)), y: Math.max(0, Math.min(100, p.y - d.dy)) });
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerDown={(e) => e.target === e.currentTarget && setSel(null)}
        >
          {items.map((it) => (
            <div
              key={it.id}
              className={`absolute cursor-grab active:cursor-grabbing ${sel === it.id ? 'outline outline-2 outline-[#C5A572]' : ''}`}
              style={{ left: `${it.x}%`, top: `${it.y}%`, width: `${it.w}%`, transform: `translate(-50%, -50%) rotate(${it.rot}deg)` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                const p = share(e);
                drag.current = { id: it.id, dx: p.x - it.x, dy: p.y - it.y };
                setSel(it.id);
                boardRef.current?.setPointerCapture?.(e.pointerId);
              }}
            >
              <CoverItemView item={it} textPx={16} />
            </div>
          ))}
          {items.length === 0 && (
            <span className="absolute inset-0 flex items-center justify-center text-[12px] text-black/40 pointer-events-none">الغلاف</span>
          )}
        </div>
      </div>
    </div>
  );
};
