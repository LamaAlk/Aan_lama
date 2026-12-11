/**
 * «تقييد ملء الشاشة»: while locked, the app stays in full screen.
 *  - Chrome/Edge: the Esc key is held by the page (Keyboard Lock), so a tap on Esc does not leave —
 *    the browser itself still lets a long press on Esc out, which no page can stop.
 *  - If the browser leaves full screen anyway, the next tap anywhere puts it back.
 *  - Our own full-screen button does not leave while locked.
 * The lock is remembered on this device.
 */
import { isFullscreen } from './fullscreen';

const KEY = 'RAQIM_FULLSCREEN_LOCK_V1';
export const FS_LOCK_EVENT = 'raqim:fullscreen-lock';

type KeyboardLock = { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void };
const kb = () => (navigator as unknown as { keyboard?: KeyboardLock }).keyboard;

export const isFullscreenLocked = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

const enter = async () => {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
  } catch {
    /* needs a tap first */
  }
};

const holdEsc = () => {
  if (isFullscreenLocked() && isFullscreen()) void kb()?.lock?.(['Escape']).catch(() => undefined);
};

export const setFullscreenLocked = async (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* storage may be unavailable */
  }
  if (on) {
    if (!isFullscreen()) await enter();
    holdEsc();
  } else {
    kb()?.unlock?.();
  }
  window.dispatchEvent(new CustomEvent(FS_LOCK_EVENT, { detail: on }));
};

let installed = false;
export function installFullscreenLock() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const onChange = () => {
    if (isFullscreen()) holdEsc();
  };
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  // left full screen while locked: the next tap anywhere goes back in
  const back = () => {
    if (isFullscreenLocked() && !isFullscreen()) void enter();
  };
  window.addEventListener('pointerdown', back, true);
  window.addEventListener('keydown', back, true);
}
