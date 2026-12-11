/**
 * How a strap is used, like a real bookmark: a tap only tells you its name;
 * pulling it up (drag upwards) opens the book there.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** How far up (px) she has to pull before the strap opens its place. */
export const PULL_PX = 22;

export const useStrapPull = (onPull: () => void, disabled = false) => {
  const start = useRef<{ y: number; x: number; id: number } | null>(null);
  const [pull, setPull] = useState(0);
  const [showName, setShowName] = useState(false);
  const nameTimer = useRef<number | null>(null);
  const fired = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* not a live pointer */
    }
    start.current = { y: e.clientY, x: e.clientX, id: e.pointerId };
    fired.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const up = Math.max(0, s.y - e.clientY);
    // the strap gives a little, then holds: it follows the finger with resistance
    setPull(Math.min(34, up * 0.6));
    if (!fired.current && up >= PULL_PX) {
      fired.current = true;
      onPull();
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    setPull(0);
    if (!s) return;
    const moved = Math.hypot(e.clientX - s.x, e.clientY - s.y);
    if (!fired.current && moved < 6) {
      // a tap: say its name
      setShowName(true);
      if (nameTimer.current) window.clearTimeout(nameTimer.current);
      nameTimer.current = window.setTimeout(() => setShowName(false), 1700);
    }
  };
  /** Keyboard (Enter/Space on the focused strap) still opens it. */
  const onClick = (e: React.MouseEvent) => {
    if (e.detail === 0 && !disabled) onPull();
  };
  return {
    pull,
    showName,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClick },
  };
};

/** The little label that says a strap's name when it is tapped (drawn above everything, so the
 *  strap's own clipping never cuts it). */
export const StrapName: React.FC<{ show: boolean; name: string; hint?: string }> = ({ show, name, hint = 'اسحبيه لفوق يفتح' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!show) return;
    const r = ref.current?.parentElement?.getBoundingClientRect();
    if (r) setAt({ x: r.left + r.width / 2, y: r.top });
  }, [show]);
  return (
    <>
      <span ref={ref} hidden />
      {at &&
        createPortal(
          <span
            role="status"
            aria-live="polite"
            dir="rtl"
            className={`fixed z-[95] -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-lg bg-black/80 text-white text-center whitespace-nowrap pointer-events-none shadow-lg transition-opacity duration-200 ${
              show ? 'opacity-100' : 'opacity-0'
            }`}
            style={{ left: at.x, top: at.y - 6 }}
          >
            <span className="block text-[11px] font-alexandria font-bold leading-tight">{name}</span>
            <span className="block text-[9px] opacity-75 leading-tight">{hint}</span>
          </span>,
          document.body
        )}
    </>
  );
};
