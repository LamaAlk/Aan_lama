/**
 * App-wide touches:
 *   - full screen on the first tap after the page opens — only if turned on from the settings menu (off by default)
 */
import { canFullscreen, isFullscreen, isInstalledApp, toggleFullscreen } from './fullscreen';

const AUTO_FS_KEY = 'RAQIM_AUTO_FULLSCREEN_V2'; // V2: opt-in, so every device starts with it off
const FS_LEFT_KEY = 'RAQIM_FULLSCREEN_LEFT_V1'; // the user left full screen during this visit

const write = (k: string, on: boolean) => {
  try {
    localStorage.setItem(k, on ? '1' : '0');
  } catch {
    /* storage may be unavailable */
  }
};

export const isAutoFullscreenOn = () => {
  try {
    return localStorage.getItem(AUTO_FS_KEY) === '1';
  } catch {
    return false;
  }
};
export const setAutoFullscreenOn = (on: boolean) => write(AUTO_FS_KEY, on);

let installed = false;

export const installUiFeedback = () => {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  // full screen on the first tap or key press of this visit
  const tryFullscreen = () => {
    if (!isAutoFullscreenOn() || isInstalledApp() || isFullscreen() || !canFullscreen()) return;
    try {
      if (sessionStorage.getItem(FS_LEFT_KEY) === '1') return;
    } catch {
      /* ignore */
    }
    void toggleFullscreen();
  };
  const once = () => {
    document.removeEventListener('pointerup', once, true);
    document.removeEventListener('keydown', once, true);
    tryFullscreen();
  };
  document.addEventListener('pointerup', once, true);
  document.addEventListener('keydown', once, true);

  // if she leaves full screen herself, don't push her back in during this visit
  const onFsChange = () => {
    if (!isFullscreen()) {
      try {
        sessionStorage.setItem(FS_LEFT_KEY, '1');
      } catch {
        /* ignore */
      }
    }
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
};
