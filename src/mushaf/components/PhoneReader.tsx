/**
 * The phone's reader: the page being read, with its facing page open beside it (a sliver shows).
 * Moving on slides across like a reader's eye — from the right page to the left, then back to the
 * right on the next opening. No page curl.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fetchMushafPage, getCachedPageSync } from '../services/quranApi';
import { MushafPage } from './MushafPage';

type PageProps = React.ComponentProps<typeof MushafPage>;

/** The sign of a turning leaf, shown for one second. */
function LeafTurn({ forward }: { forward: boolean }) {
  const leaf = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    leaf.current?.animate(
      [{ transform: `scaleX(${forward ? -1 : 1})` }, { transform: `scaleX(${forward ? 1 : -1})` }],
      { duration: 1000, easing: 'ease-in-out', fill: 'forwards' });
  }, [forward]);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
      <div className="rounded-2xl bg-black/60 p-3">
        <svg viewBox="0 0 48 36" width="64" height="48" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round">
          <path d="M24 6C18 2 10 2 4 5v26c6-3 14-3 20 1 6-4 14-4 20-1V5c-6-3-14-3-20 1Zm0 0v26" />
          <path ref={leaf} d="M24 7c6-5 12-5 16-3v24c-5-2-11-1-16 3Z" fill="#fff" fillOpacity=".9" style={{ transformOrigin: '24px 18px' }} />
        </svg>
      </div>
    </div>
  );
}

export function PhoneReader({ pageNumber, total, neighbourProps, onNext, onPrev, swipeAll, children }: {
  pageNumber: number;
  total: number;
  neighbourProps: Omit<PageProps, 'pageData' | 'pageNumber' | 'isLoading' | 'error' | 'onRetry'>;
  onNext: () => void;
  onPrev: () => void;
  /** Outside finger tracking the whole page can be swiped; during it only the sliver. */
  swipeAll: boolean;
  children: React.ReactNode;
}) {
  const onRight = pageNumber % 2 === 1;
  const facing = onRight ? pageNumber + 1 : pageNumber - 1;
  const has = facing >= 1 && facing <= total;
  const [data, setData] = useState(() => (has ? getCachedPageSync(facing) : null));
  useEffect(() => {
    if (!has) return;
    let off = false;
    const cached = getCachedPageSync(facing);
    setData(cached);
    if (!cached) fetchMushafPage(facing).then((d) => { if (!off) setData(d); }).catch(() => {});
    return () => { off = true; };
  }, [facing, has]);

  const [turn, setTurn] = useState<{ key: number; forward: boolean } | null>(null);
  useEffect(() => {
    if (!turn) return;
    const t = window.setTimeout(() => setTurn(null), 1000);
    return () => window.clearTimeout(t);
  }, [turn]);
  const strip = useRef<HTMLDivElement>(null);
  const last = useRef(pageNumber);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = pageNumber;
    const el = strip.current;
    if (!el || from === pageNumber) return;
    const sameOpening = Math.ceil(from / 2) === Math.ceil(pageNumber / 2);
    // within an opening the eye pans to the facing page (1→2 moves right); to the next opening a leaf
    // turns for a second while the book comes back to the left (2→3)
    const forward = pageNumber > from;
    const shift = sameOpening ? (forward ? -76 : 76) : (forward ? 88 : -88);
    el.animate([{ transform: `translateX(${shift}%)` }, { transform: 'translateX(0)' }],
      { duration: sameOpening ? 620 : 1000, easing: 'cubic-bezier(.45,.05,.25,1)' });
    if (!sameOpening) setTurn({ key: pageNumber, forward });
  }, [pageNumber]);

  const down = useRef<{ x: number; y: number; sliver: boolean } | null>(null);
  const start = (e: React.PointerEvent) => {
    const sliver = Boolean((e.target as HTMLElement).closest('[data-sliver]'));
    down.current = sliver || swipeAll ? { x: e.clientX, y: e.clientY, sliver } : null;
  };
  const end = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    // Arabic book: drag to the right for the next page
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx > 0 ? onNext : onPrev)();
    else if (d.sliver && Math.abs(dx) < 10) (onRight ? onNext : onPrev)();
  };

  return (
    <div className="relative h-full w-full overflow-hidden" onPointerDownCapture={start} onPointerUpCapture={end}>
      {turn && <React.Fragment key={turn.key}><LeafTurn forward={turn.forward} /></React.Fragment>}
      <div ref={strip} className="absolute inset-0">
        <div className="absolute inset-y-0 flex flex-col" style={{ width: '88%', left: onRight ? '12%' : 0 }}>
          {children}
        </div>
        {has && (
          <div data-sliver="" className="absolute inset-y-0 flex flex-col cursor-pointer" style={{ width: '88%', left: onRight ? '-76%' : '88%' }}>
            <div className="pointer-events-none flex-1 min-h-0 flex flex-col">
              <MushafPage {...neighbourProps} pageData={data} pageNumber={facing} isLoading={!data} error={null} onRetry={() => {}} />
            </div>
          </div>
        )}
        {/* the fold between the two pages */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-4 -ms-2" style={{ left: onRight ? '12%' : '88%', background: 'linear-gradient(90deg, transparent, rgba(0,0,0,.14), transparent)' }} />
      </div>
    </div>
  );
}
