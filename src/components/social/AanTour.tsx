/**
 * Lama's portrait pages (1512 × 2268), shown exactly as she designed them:
 *   page 1 — the light sign-in screen (WelcomeGate)
 *   page 2 — آن's map: محفوظ (ذكر Flow · كليم · القرآن · المسبحة), مرقوم — the guide's summary
 *   page 3 — ذكر Flow
 *   page 4 — كليم
 * The six pills at the bottom are drawn in the pictures; the first four are live.
 */
import React, { useEffect, useRef } from 'react';
import pageMap from '../../assets/brand/aan-intro-map.webp';
import pageDhikr from '../../assets/brand/aan-intro-dhikr.webp';
import pageKalim from '../../assets/brand/aan-intro-kalim.webp';

export const AAN_W = 1512;
export const AAN_H = 2268;
export const AAN_LAST_PAGE = 4;
const PAGES: Record<number, string> = { 2: pageMap, 3: pageDhikr, 4: pageKalim };

/** Loads the cards ahead, so each one is on screen for its whole turn. */
export const preloadTour = () => Promise.all(Object.values(PAGES).map((src) => { const im = new Image(); im.src = src; return im.decode().catch(() => undefined); }));

/** A box in the picture's pixels, as percentages. */
export const abox = (x0: number, y0: number, x1: number, y1: number): React.CSSProperties => ({
  left: `${(x0 / AAN_W) * 100}%`, top: `${(y0 / AAN_H) * 100}%`,
  width: `${((x1 - x0) / AAN_W) * 100}%`, height: `${((y1 - y0) / AAN_H) * 100}%`,
});

/** The pills drawn in the pictures, page 1 on the right. */
const PILLS: Array<[number, number]> = [[977, 1037], [875, 935], [777, 837], [679, 739]];
export function AanPills({ onPage, top = 2052 }: { onPage: (p: number) => void; top?: number }) {
  return <>{PILLS.map(([x0, x1], i) => <button key={i} type="button" aria-label={`الصفحة ${i + 1}`}
    onClick={(e) => { e.stopPropagation(); onPage(i + 1); }}
    className="absolute cursor-pointer rounded-full" style={abox(x0 - 8, top, x1 + 8, top + 44)} />)}</>;
}

/** The portrait page, as large as the screen allows, on its own background. */
export function AanStage({ bg, children, label }: { bg: string; children: React.ReactNode; label: string }) {
  return <div dir="rtl" role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[80] overflow-y-auto" style={{ background: bg }}>
    <div className="flex min-h-full items-center justify-center">
      <div className="relative select-none" style={{ width: `min(100vw, calc(100dvh * ${AAN_W / AAN_H}))`, aspectRatio: `${AAN_W} / ${AAN_H}`, containerType: 'inline-size' }}>
        {children}
      </div>
    </div>
  </div>;
}

export function AanTour({ page, onPage, onClose }: { page: number; onPage: (p: number) => void; onClose: () => void }) {
  const touch = useRef(0);
  const next = () => (page >= AAN_LAST_PAGE ? onClose() : onPage(page + 1));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') next();
      else if (e.key === 'ArrowRight') onPage(Math.max(1, page - 1));
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const src = PAGES[page] ?? pageMap;
  return <AanStage bg="#FFFFFF" label="التعريف بآن">
    <div className="absolute inset-0 cursor-pointer" onClick={next}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 40) { e.preventDefault(); if (d > 0) next(); else onPage(Math.max(1, page - 1)); } }}>
      <img src={src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
    <button type="button" onClick={onClose} className="absolute cursor-pointer text-[#9b9b9b] hover:text-[#4a4a4a]" style={{ ...abox(70, 70, 330, 140), fontSize: '2.1cqw' }}>
      {page >= AAN_LAST_PAGE ? 'ادخلي آن' : 'تخطّي'}
    </button>
    <AanPills onPage={onPage} />
  </AanStage>;
}
