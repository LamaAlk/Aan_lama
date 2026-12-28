/** Lama's portrait page (1512 × 2268), shown exactly as she designed it: the light sign-in screen. */
import React from 'react';

const AAN_W = 1512;
const AAN_H = 2268;

/** A box in the picture's pixels, as percentages. */
export const abox = (x0: number, y0: number, x1: number, y1: number): React.CSSProperties => ({
  left: `${(x0 / AAN_W) * 100}%`, top: `${(y0 / AAN_H) * 100}%`,
  width: `${((x1 - x0) / AAN_W) * 100}%`, height: `${((y1 - y0) / AAN_H) * 100}%`,
});

/** The portrait page, as large as the screen allows, on its own background. */
export function AanStage({ bg, children, label }: { bg: string; children: React.ReactNode; label: string }) {
  return <div dir="rtl" role="group" aria-label={label} className="h-full w-full overflow-y-auto overflow-x-hidden" style={{ background: bg }}>
    <div className="flex min-h-full items-center justify-center">
      <div className="relative select-none" style={{ width: `min(100vw, calc(100dvh * ${AAN_W / AAN_H}))`, aspectRatio: `${AAN_W} / ${AAN_H}`, containerType: 'inline-size' }}>
        {children}
      </div>
    </div>
  </div>;
}
