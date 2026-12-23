/**
 * مرقوم has no scrolling: whatever is inside is scaled down, as one piece, until it fits the box it is given.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';

export function FitToBox({ children, className = '', designWidth }: { children: React.ReactNode; className?: string;
  /** Lay out at this width and shrink both ways (a board with fixed proportions). */
  designWidth?: number }) {
  const box = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState({ scale: 1, width: 0 });

  useLayoutEffect(() => {
    const b = box.current, i = inner.current;
    if (!b || !i) return;
    const measure = () => {
      const w = b.clientWidth, h = b.clientHeight;
      if (!w || !h) return;
      // lay the content out at the box's width, see how tall it is, then shrink to fit (wider as it shrinks)
      let scale = 1;
      if (designWidth) {
        i.style.width = `${designWidth}px`;
        scale = Math.min(w / designWidth, h / Math.max(1, i.scrollHeight));
        setFit((prev) => (Math.abs(prev.scale - scale) < 0.002 && prev.width === designWidth ? prev : { scale, width: designWidth }));
        return;
      }
      for (let k = 0; k < 4; k++) {
        i.style.width = `${w / scale}px`;
        const ch = i.scrollHeight;
        const next = Math.min(1, h / Math.max(1, ch));
        if (Math.abs(next - scale) < 0.005) { scale = next; break; }
        scale = next;
      }
      setFit((prev) => (Math.abs(prev.scale - scale) < 0.002 && Math.abs(prev.width - w / scale) < 1 ? prev : { scale, width: w / scale }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    ro.observe(i);
    return () => ro.disconnect();
  }, [designWidth]);

  // a board sits in the middle of its box
  const side = designWidth && box.current ? Math.max(0, (box.current.clientWidth - designWidth * fit.scale) / 2) : 0;

  return (
    <div ref={box} className={`relative min-w-0 min-h-0 overflow-hidden ${className}`}>
      <div ref={inner} style={{ width: fit.width || undefined, transform: `scale(${fit.scale})`, transformOrigin: 'top right', right: side }} className="absolute top-0 right-0">
        {children}
      </div>
    </div>
  );
}
