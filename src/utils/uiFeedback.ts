/**
 * App-wide touches:
 *   - a soft «tsk» when a button is pressed
 *   - full screen on the first tap after the page opens — only if turned on from the settings menu (off by default)
 * The click sound can be switched off from the settings menu.
 */
import { canFullscreen, isFullscreen, isInstalledApp, toggleFullscreen } from './fullscreen';

const CLICK_KEY = 'RAQIM_UI_CLICK_SOUND_V1';
const AUTO_FS_KEY = 'RAQIM_AUTO_FULLSCREEN_V2'; // V2: opt-in, so every device starts with it off
const FS_LEFT_KEY = 'RAQIM_FULLSCREEN_LEFT_V1'; // the user left full screen during this visit

const read = (k: string) => {
  try {
    return localStorage.getItem(k) !== '0';
  } catch {
    return true;
  }
};
const write = (k: string, on: boolean) => {
  try {
    localStorage.setItem(k, on ? '1' : '0');
  } catch {
    /* storage may be unavailable */
  }
};

export const isClickSoundOn = () => read(CLICK_KEY);
export const setClickSoundOn = (on: boolean) => write(CLICK_KEY, on);
export const isAutoFullscreenOn = () => {
  try {
    return localStorage.getItem(AUTO_FS_KEY) === '1';
  } catch {
    return false;
  }
};
export const setAutoFullscreenOn = (on: boolean) => write(AUTO_FS_KEY, on);

// ── the click ──
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

const audio = () => {
  try {
    const AC =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!ctx || ctx.state === 'closed') ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    if (!noise) {
      const len = Math.floor(ctx.sampleRate * 0.03);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return ctx;
  } catch {
    return null;
  }
};

/** A soft, short «tsk». */
export const playTick = () => {
  const c = audio();
  if (!c) return;
  try {
    // one soft, delicate «tik»: a tiny high blip that fades in a breath
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'sine';
    const f = 3000 + Math.random() * 300; // a little variation so taps don't sound mechanical
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.03);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.022, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  } catch {
    /* sound is optional */
  }
};

const PRESSABLE =
  'button:not([disabled]), [role="button"], [role="tab"], [role="menuitem"], [role="switch"], a[href], summary, input[type="checkbox"], input[type="radio"]';

let installed = false;

export const installUiFeedback = () => {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const onPress = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const el = e.target as Element | null;
    if (isClickSoundOn() && el?.closest?.(PRESSABLE)) playTick();
  };
  document.addEventListener('pointerdown', onPress, { capture: true, passive: true });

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
