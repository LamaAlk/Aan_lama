/**
 * The one round dial: Lama's own artwork (a dark disc, a hollow hub, ten icons with fine dividers).
 * It is folded to a small edit button; it opens while the mouse is over it (a tap on a tablet) and folds again
 * when the mouse leaves (or a tap lands elsewhere). Each icon opens the editor of its element.
 */
import React, { useEffect, useRef, useState } from 'react';
import { BrickWall, SquarePen } from 'lucide-react';
import art from '../assets/brand/elements-dial.png';
import type { DialAnchor } from './SahifaDial';

/** The ten icons, as places on her 673 × 673 artwork (centre x, centre y). */
export const ELEMENT_SPOTS: Array<{ id: string; label: string; x: number; y: number }> = [
  { id: 'threads', label: 'الخيوط', x: 170, y: 162 },
  { id: 'cover', label: 'الغلاف والدفاتر', x: 335, y: 108 },
  { id: 'paper', label: 'الورق', x: 463, y: 140 },
  { id: 'ribbon', label: 'الشريط', x: 547, y: 245 },
  { id: 'calendar', label: 'التقويم', x: 550, y: 358 },
  { id: 'pad', label: 'اللباد', x: 497, y: 488 },
  { id: 'table', label: 'الطاولة', x: 333, y: 538 },
  { id: 'board', label: 'الصبورة', x: 163, y: 486 },
  { id: 'stickers', label: 'الستكرز', x: 108, y: 372 },
  { id: 'pin', label: 'الدبوس', x: 118, y: 263 },
];
const ART = 673;
const SIZE = 168;

export const ElementsDial: React.FC<{
  onPick: Record<string, (anchor: DialAnchor) => void>;
  className?: string;
}> = ({ onPick, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const later = () => {
    cancel();
    timer.current = window.setTimeout(() => setOpen(false), 260);
  };
  useEffect(() => cancel, []);
  // on a tablet there is no hover: a tap anywhere outside folds the dial
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        data-sahifa-dial=""
        aria-label="فتح عناصر مسطور"
        title="عناصر مسطور"
        onClick={() => setOpen(true)}
        onMouseEnter={() => setOpen(true)}
        className={`w-11 h-11 rounded-full bg-[#1B1A18] text-[#F3EFE6] flex items-center justify-center shadow-[0_10px_24px_-8px_rgba(0,0,0,0.45)] hover:scale-105 transition-transform cursor-pointer ${className}`}
      >
        <SquarePen className="w-4 h-4" />
      </button>
    );
  }

  const k = SIZE / ART;
  return (
    <div
      ref={root}
      data-sahifa-dial=""
      role="toolbar"
      aria-label="عناصر مسطور"
      className={`relative select-none ${className}`}
      style={{ width: SIZE, height: SIZE, filter: 'drop-shadow(0 14px 22px rgba(0,0,0,0.38))' }}
      onMouseEnter={cancel}
      onMouseLeave={() => {
        setHover(null);
        later();
      }}
    >
      <img src={art} alt="" draggable={false} className="absolute inset-0 w-full h-full pointer-events-none" />
      {ELEMENT_SPOTS.map((s) => {
        const R = 40 * k * 1.15;
        return (
          <button
            key={s.id}
            type="button"
            aria-label={s.label}
            title={s.label}
            onMouseEnter={() => setHover(s.id)}
            onMouseLeave={() => setHover((h) => (h === s.id ? null : h))}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const d = root.current?.getBoundingClientRect();
              onPick[s.id]?.({ left: r.left, top: r.bottom + 4, right: d ? d.right : r.right, dialTop: d ? d.top : r.top });
            }}
            className="absolute rounded-full cursor-pointer transition-colors"
            style={{
              left: s.x * k - R,
              top: s.y * k - R,
              width: R * 2,
              height: R * 2,
              background: hover === s.id ? 'rgba(255,255,255,0.16)' : 'transparent',
            }}
          />
        );
      })}
      {/* the wall: an eleventh round button on the ring's lower-right edge */}
      <button
        type="button"
        aria-label="الجدار"
        title="الجدار — لونه وخامته"
        onMouseEnter={() => setHover('wall')}
        onMouseLeave={() => setHover((h) => (h === 'wall' ? null : h))}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const d = root.current?.getBoundingClientRect();
          onPick.wall?.({ left: r.left, top: r.bottom + 4, right: d ? d.right : r.right, dialTop: d ? d.top : r.top });
        }}
        className={`absolute rounded-full cursor-pointer flex items-center justify-center text-[#F3EFE6] ring-1 ring-white/20 transition-colors ${hover === 'wall' ? 'bg-[#3A3834]' : 'bg-[#1B1A18]'}`}
        style={{ right: -6, bottom: -6, width: 30, height: 30 }}
      >
        <BrickWall className="w-4 h-4" />
      </button>
      {/* the hollow hub: a tap folds the dial back */}
      <button
        type="button"
        aria-label="طيّ الدائرة"
        title="طيّ"
        onClick={() => {
          cancel();
          setOpen(false);
        }}
        className="absolute rounded-full cursor-pointer"
        style={{ left: 337 * k - 97 * k, top: 337 * k - 97 * k, width: 194 * k, height: 194 * k }}
      />
    </div>
  );
};
