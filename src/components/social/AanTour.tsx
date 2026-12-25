/**
 * Lama's portrait pages (1512 × 2268), shown exactly as she designed them:
 *   page 1 — the light sign-in screen (WelcomeGate)
 *   page 2 — آن's map: محفوظ (ذكر Flow · كليم · القرآن · المسبحة), مرقوم — the guide's summary
 *   page 3 — ذكر Flow
 *   page 4 — كليم
 * The six pills at the bottom are drawn in the pictures; the first four are live.
 */
import React, { useEffect, useLayoutEffect, useRef } from 'react';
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

/** One slide: the portrait page, as large as the screen allows, on its own background. */
export function AanStage({ bg, children, label }: { bg: string; children: React.ReactNode; label: string }) {
  return <div dir="rtl" role="group" aria-label={label} className="h-full w-full overflow-y-auto overflow-x-hidden" style={{ background: bg }}>
    <div className="flex min-h-full items-center justify-center">
      <div className="relative select-none" style={{ width: `min(100vw, calc(100dvh * ${AAN_W / AAN_H}))`, aspectRatio: `${AAN_W} / ${AAN_H}`, containerType: 'inline-size' }}>
        {children}
      </div>
    </div>
  </div>;
}

/** A deck: the next page flies in over the open one, which steps back behind it (smaller, darker, tilted).
 *  The pages follow the finger (or the mouse) and settle with a soft spring. */
export const AanSlides: React.FC<{
  pages: number[]; page: number; onPage: (p: number) => void; onClose: () => void;
  /** the reader took hold of the slides */
  onTouch: () => void;
  /** page 1, when it is among the pages */
  first?: React.ReactNode;
}> = ({ pages, page, onPage, onClose, onTouch, first }) => {
  const at = Math.max(0, pages.indexOf(page));
  const root = useRef<HTMLDivElement | null>(null);
  const track = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; dx: number; on: boolean } | null>(null);
  const swallowClick = useRef(false);
  const go = (i: number) => { if (i >= pages.length) onClose(); else onPage(pages[Math.max(0, i)]); };

  /** Draws the deck at a place between pages (1.4 = 40% of the way from the second to the third). */
  const paint = (pos: number, animate: boolean) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Array.from(track.current?.children || []).forEach((node, i) => {
      const el = node as HTMLElement;
      const o = i - pos, a = Math.min(1, Math.abs(o));
      el.style.transition = animate && !still ? 'transform 720ms cubic-bezier(.2,.9,.25,1), filter 720ms ease, border-radius 720ms ease, box-shadow 720ms ease' : 'none';
      el.style.transform = o >= 0
        ? `translate3d(${-Math.min(1.25, o * 1.12) * 100}%, 0, 0) rotate(${-a * 7}deg) scale(${1 - a * 0.04})`
        : `perspective(1600px) translate3d(${a * 16}%, 0, ${-a * 260}px) rotateY(${-a * 16}deg)`;
      el.style.filter = o < 0 ? `brightness(${1 - a * 0.42})` : 'none';
      el.style.borderRadius = `${Math.min(1, a * 5) * 34}px`;
      el.style.boxShadow = o > 0 && o < 0.995 ? '0 40px 110px rgba(0,0,0,.38)' : 'none';
      el.style.visibility = 'visible';
    });
  };
  const drawn = useRef(false);
  useLayoutEffect(() => {
    paint(at, drawn.current);
    drawn.current = true;
    // the slides off screen take no focus and no taps
    Array.from(track.current?.children || []).forEach((el, i) => { (el as HTMLElement).inert = i !== at; });
    if (root.current) root.current.scrollLeft = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, pages.length]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
      if (e.key === 'ArrowLeft' && at < pages.length - 1) { onTouch(); go(at + 1); }
      else if (e.key === 'ArrowRight') { onTouch(); go(at - 1); }
      else if (e.key === 'Escape' && page !== 1) onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const place = (dx: number, animate: boolean) => paint(at + dx / (root.current?.clientWidth || 1), animate);
  const down = (e: React.PointerEvent) => {
    swallowClick.current = false;
    if (e.button !== 0 || (e.target as HTMLElement).closest('input')) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
      if (Math.abs(dx) < 8) return;
      d.on = true;
      swallowClick.current = true;
      onTouch();
      root.current?.setPointerCapture(e.pointerId);
    }
    const edge = (dx < 0 && at === 0) || (dx > 0 && at === pages.length - 1);
    d.dx = edge ? dx * 0.3 : dx;
    place(d.dx, false);
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const width = root.current?.clientWidth || 1;
    const far = Math.abs(d.dx) > width * 0.25 || (Math.abs(d.dx) > 30 && Math.abs(d.dx) / Math.max(1, e.timeStamp - d.t) > 0.4);
    const to = e.type === 'pointercancel' || !far ? at : Math.min(pages.length - 1, Math.max(0, at + (d.dx > 0 ? 1 : -1)));
    place(0, true);
    if (to !== at) onPage(pages[to]);
  };

  return <div ref={root} role="dialog" aria-modal="true" aria-label="آن" className="fixed inset-0 z-[80] overflow-hidden bg-[#CFCFCF]" onScroll={(e) => { const r = e.currentTarget; if (e.target === r && (r.scrollTop || r.scrollLeft)) r.scrollTo(0, 0); }} style={{ touchAction: 'pan-y', overflow: 'clip' }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragStart={(e) => e.preventDefault()}
    onClickCapture={(e) => { if (swallowClick.current) { swallowClick.current = false; e.preventDefault(); e.stopPropagation(); } }}>
    <div ref={track} className="relative h-full w-full">
      {pages.map((p, i) => <div key={p} className="absolute inset-0 overflow-hidden will-change-transform" style={{ zIndex: i }}>
        {p === 1 ? first : <AanStage bg="#FFFFFF" label="التعريف بآن">
          <div className="absolute inset-0 cursor-pointer" onClick={() => { onTouch(); go(pages.indexOf(p) + 1); }}>
            <img src={PAGES[p]} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
          </div>
          <button type="button" onClick={onClose} className="absolute cursor-pointer text-[#9b9b9b] hover:text-[#4a4a4a]" style={{ ...abox(70, 70, 330, 140), fontSize: '2.1cqw' }}>
            {p >= AAN_LAST_PAGE ? 'الدخول إلى آن' : 'تخطّي'}
          </button>
          <AanPills onPage={(n) => { onTouch(); onPage(n); }} />
        </AanStage>}
      </div>)}
    </div>
  </div>;
};
