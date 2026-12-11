/**
 * The app behaves like an app, not a web page, under the finger:
 *  - no browser drag "ghosts" (only things made to be dragged, marked draggable, can be),
 *  - no pinch-zooming or panning of the whole page (Safari's gesture events; two-finger moves
 *    outside the app's own canvases),
 *  - no long-press menu / selection on the app's surfaces (text fields keep theirs).
 */
const editable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest?.('.allow-select')));
};

export function installAppFeel() {
  if (typeof window === 'undefined') return;
  document.addEventListener('dragstart', (e) => {
    const t = e.target as HTMLElement | null;
    if (!t?.closest?.('[draggable="true"]')) e.preventDefault();
  });
  // Safari pinch-zoom of the page
  const stop = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', stop);
  document.addEventListener('gesturechange', stop);
  // two fingers moving the whole page
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false }
  );
  // a long press on the app opens no menu and starts no selection (fields keep theirs)
  document.addEventListener('contextmenu', (e) => {
    if ((e as MouseEvent).button === 0 && !editable(e.target)) e.preventDefault();
  });
  document.addEventListener('selectstart', (e) => {
    if (!editable(e.target)) e.preventDefault();
  });
}
