import { useCallback, useEffect, useState, type CSSProperties } from 'react';

/**
 * Auto Full Screen sizing. The code reads the SCREEN and takes the margins off it (percent of the screen):
 * what is left is the element's size AND position.  width = 100 − left − right, height = 100 − top − bottom.
 */
export interface ScreenMargins {
  t: number;
  r: number;
  b: number;
  l: number;
}

export const MARGIN_LABELS: Array<[keyof ScreenMargins, string]> = [
  ['t', 'أعلى'],
  ['b', 'أسفل'],
  ['r', 'يمين'],
  ['l', 'يسار'],
];

/** A box on the screen, in px. */
export interface FitBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The area the margins leave on a W×H screen; with `aspect` (width ÷ height) the element's own shape is kept:
 * the largest box of that shape that fits in the area, centred in it. The margins are the definition —
 * px are only what they come to on this screen.
 */
export const fitBox = (m: ScreenMargins, W: number, H: number, aspect?: number): FitBox => {
  const ax = (m.l / 100) * W;
  const ay = (m.t / 100) * H;
  const aw = Math.max(20, ((100 - m.l - m.r) / 100) * W);
  const ah = Math.max(20, ((100 - m.t - m.b) / 100) * H);
  if (!aspect || !isFinite(aspect) || aspect <= 0) return { x: ax, y: ay, w: aw, h: ah };
  const w = Math.min(aw, ah * aspect);
  const h = w / aspect;
  return { x: ax + (aw - w) / 2, y: ay + (ah - h) / 2, w, h };
};

const screenSize = () => ({
  W: typeof window !== 'undefined' ? window.innerWidth : 1280,
  H: typeof window !== 'undefined' ? window.innerHeight : 800,
});

/**
 * Style for an absolutely positioned element whose box is the screen minus the margins.
 * `origin` is where its containing block starts on the screen (px), so the element lands where the screen says.
 * With `aspect` the element keeps its shape inside that area (see fitBox).
 */
export const frameStyle = (m: ScreenMargins, origin = { x: 0, y: 0 }, aspect?: number): CSSProperties => {
  if (aspect) {
    const { W, H } = screenSize();
    const b = fitBox(m, W, H, aspect);
    return {
      position: 'absolute',
      left: `${Math.round(b.x - origin.x)}px`,
      top: `${Math.round(b.y - origin.y)}px`,
      right: 'auto',
      bottom: 'auto',
      width: `${Math.round(b.w)}px`,
      height: `${Math.round(b.h)}px`,
      maxWidth: 'none',
    };
  }
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  return {
    position: 'absolute',
    left: `${Math.round((m.l / 100) * w - origin.x)}px`,
    top: `${Math.round((m.t / 100) * h - origin.y)}px`,
    right: 'auto',
    bottom: 'auto',
    width: `${Math.max(5, 100 - m.l - m.r)}vw`,
    height: `${Math.max(5, 100 - m.t - m.b)}vh`,
    maxWidth: 'none',
  };
};

/**
 * Returns [style, ref]: attach the ref to the element so its containing block's screen position is known.
 * Until margins are saved, the element keeps its current look; once drawn it is measured once and those margins
 * are saved (`onCalibrate`), so today's size and position become the starting definition on this screen.
 */
export function useScreenFrame(
  saved: ScreenMargins | undefined,
  enabled = true,
  onCalibrate?: (m: ScreenMargins) => void,
  aspect?: number,
): [CSSProperties | undefined, (el: HTMLElement | null) => void, { x: number; y: number }] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const [, bump] = useState(0);
  const ref = useCallback((node: HTMLElement | null) => setEl(node), []);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      const p = el.offsetParent as HTMLElement | null;
      const r = p ? p.getBoundingClientRect() : { left: 0, top: 0 };
      setOrigin((o) => (o.x === Math.round(r.left) && o.y === Math.round(r.top) ? o : { x: Math.round(r.left), y: Math.round(r.top) }));
      bump((n) => n + 1);
    };
    measure();
    window.addEventListener('resize', measure);
    const ro = el.offsetParent ? new ResizeObserver(measure) : null;
    if (ro && el.offsetParent) ro.observe(el.offsetParent);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [el]);
  // first time: read where the element sits now and turn it into margins
  useEffect(() => {
    if (!el || !enabled || saved || !onCalibrate) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const W = window.innerWidth;
        const H = window.innerHeight;
        if (r.width < 40 || r.height < 40) return;
        const q = (n: number) => Math.round(n * 10) / 10;
        onCalibrate({ l: q((r.left / W) * 100), r: q(((W - r.right) / W) * 100), t: q((r.top / H) * 100), b: q(((H - r.bottom) / H) * 100) });
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [el, enabled, saved, onCalibrate]);
  return [enabled && saved ? frameStyle(saved, origin, aspect) : undefined, ref, origin];
}
