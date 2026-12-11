import { isInstalledApp } from './fullscreen';

/**
 * Installing RAQIM on the home screen (a PWA): which device this is, whether the app is already installed,
 * and the browser's own install prompt where there is one (Chrome / Edge / Android).
 *
 * The app's mode is also written on the page as `<html data-app-mode="installed|browser">`, so a home-screen
 * look (e.g. the buttons gathered into a circle) can be switched on from CSS or code with no other wiring:
 *   html[data-app-mode="installed"] .my-buttons { … }
 */

export type InstallPlatform = 'ipad' | 'iphone' | 'android' | 'mac-safari' | 'desktop' | 'other';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const EVT = 'raqim-install-change';

export function installPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; a touch screen gives it away
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (iPad) return 'ipad';
  if (/iPhone|iPod/.test(ua)) return 'iphone';
  if (/Android/.test(ua)) return 'android';
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return 'mac-safari';
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return 'desktop';
  return 'other';
}

/** The browser offers a one-tap install (it does on Chrome / Edge / Android, never on iOS Safari). */
export const canPromptInstall = () => deferred !== null;

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  window.dispatchEvent(new Event(EVT));
  return outcome === 'accepted';
}

const markMode = () => document.documentElement.setAttribute('data-app-mode', isInstalledApp() ? 'installed' : 'browser');

/** Call once at start-up. */
export function installAppInstall(): void {
  if (typeof window === 'undefined') return;
  markMode();
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', markMode);
  window.matchMedia?.('(display-mode: fullscreen)').addEventListener?.('change', markMode);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep it for our own button
    deferred = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(EVT));
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    markMode();
    window.dispatchEvent(new Event(EVT));
  });
}

export const onInstallChange = (fn: () => void) => {
  window.addEventListener(EVT, fn);
  return () => window.removeEventListener(EVT, fn);
};

// ── the gentle first-visit invitation (once, and never again after «لاحقاً») ──
const SEEN_KEY = 'RAQIM_INSTALL_GUIDE_SEEN_V1';
export const installGuideSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
};
export const markInstallGuideSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage blocked */
  }
};
