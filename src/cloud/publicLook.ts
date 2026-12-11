/**
 * The admin side of «شكل المكتب العام»: while the admin is signed in, every change to the look of her
 * desk is published with the shared library, so visitors see what she sees (see publicLookBoot.ts).
 */
import type { AppState } from '../types';
import { loadSharedLibrary, publishSharedLibrary } from './cloud';
import { getRaqimDataset } from '../utils/raqimIndexedDb';
import { LOOK_KEYS, lookFromLibrary, toHalf, type PublicLook, type PublicLookState, type PublicSky } from './publicLookBoot';

const LOOK_KEY_SET = new Set<string>(LOOK_KEYS);
export const LOOK_PUBLISH_EVENT = 'raqim:public-look-published';

/** The look parts kept in the app state. */
export function lookStateOf(state: AppState): PublicLookState {
  let calendarPreferences: Record<string, unknown> | undefined;
  if (state.calendarPreferences) {
    const copy: Record<string, unknown> = { ...state.calendarPreferences };
    delete copy.savedAtelierPresets; // the admin's saved styles travel as public notebook styles
    calendarPreferences = copy;
  }
  return { calendarPreferences, theme: state.theme, appFontFamily: state.appFontFamily, appFontScale: state.appFontScale };
}

/** A visitor (guest) wears the look parts of the admin's state: calendar / notebook look, theme, app font. */
export function wearLookState(prev: AppState, look: PublicLookState): AppState {
  const mine = lookStateOf(prev);
  const next: AppState = { ...prev };
  let changed = false;
  (Object.keys(look) as Array<keyof PublicLookState>).forEach((part) => {
    const theirs = look[part];
    if (theirs === undefined || JSON.stringify(theirs) === JSON.stringify(mine[part] ?? null)) return;
    changed = true;
    if (part === 'calendarPreferences') {
      next.calendarPreferences = {
        ...(theirs as unknown as NonNullable<AppState["calendarPreferences"]>),
        savedAtelierPresets: prev.calendarPreferences?.savedAtelierPresets,
      } as AppState['calendarPreferences'];
    } else {
      (next as unknown as Record<string, unknown>)[part] = theirs;
    }
  });
  return changed ? next : prev;
}

const SKY_WIDTH = 512;
let skyCache: { id: string; sky: PublicSky | null } | null = null;
/** The admin's imported studio sky, reduced to 512×256 half floats. */
async function captureSky(): Promise<PublicSky | null> {
  let id: string | undefined;
  try {
    id = JSON.parse(localStorage.getItem('raqim_parts_v1') || '{}')?.customStudioSky?.id;
  } catch {
    id = undefined;
  }
  if (!id) return null;
  if (skyCache?.id === id) return skyCache.sky;
  const stored = await getRaqimDataset<{ id: string; width: number; height: number; data: Float32Array }>('studioSky');
  if (!stored || stored.id !== id) {
    skyCache = { id, sky: null };
    return null;
  }
  const width = Math.min(SKY_WIDTH, stored.width);
  const height = Math.max(1, Math.round(width / 2));
  const halves = new Uint16Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(stored.height - 1, Math.floor((y + 0.5) * stored.height / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(stored.width - 1, Math.floor((x + 0.5) * stored.width / width));
      const from = (sy * stored.width + sx) * 4;
      const to = (y * width + x) * 3;
      halves[to] = toHalf(stored.data[from]);
      halves[to + 1] = toHalf(stored.data[from + 1]);
      halves[to + 2] = toHalf(stored.data[from + 2]);
    }
  }
  const bytes = new Uint8Array(halves.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const sky = { id, width, height, rgb16: btoa(binary) };
  skyCache = { id, sky };
  return sky;
}

function captureKeys(): Record<string, string | null> {
  const keys: Record<string, string | null> = {};
  for (const key of LOOK_KEYS) {
    try {
      keys[key] = localStorage.getItem(key);
    } catch {
      keys[key] = null;
    }
  }
  return keys;
}

const signature = (keys: Record<string, string | null>, sky: PublicSky | null, state: PublicLookState) =>
  JSON.stringify([keys, sky?.id ?? null, state]);

/** Publishes the current look (and the scene lamps it uses), keeping everything else in the library. */
export async function publishPublicLook(state: AppState): Promise<string> {
  const keys = captureKeys();
  const sky = await captureSky();
  const lookState = lookStateOf(state);
  const raw = await loadSharedLibrary();
  const lib = raw ? JSON.parse(raw) : { version: 1, publishedAt: Date.now() };
  const look: PublicLook = { publishedAt: Date.now(), keys, sky, state: lookState };
  const next: Record<string, unknown> = { ...lib, look };
  // Lamps: what the admin sees is what visitors get, published or not.
  try {
    const lamps = JSON.parse(keys['raqim_lighting_v1'] || 'null');
    if (Array.isArray(lamps)) next.sceneLighting = lamps;
    const presets = JSON.parse(keys['raqim_lighting_v1_presets'] || 'null');
    if (Array.isArray(presets)) next.sceneLightingPresets = presets;
    localStorage.removeItem('raqim_lighting_v1_dirty');
  } catch {
    /* lamps stay as last published */
  }
  await publishSharedLibrary(JSON.stringify(next));
  const sig = signature(keys, sky, lookState);
  window.dispatchEvent(new CustomEvent(LOOK_PUBLISH_EVENT, { detail: { at: look.publishedAt } }));
  return sig;
}

/**
 * While the admin is signed in: watches the look keys (any write to them on this page) and the look
 * parts of the state, and publishes a few seconds after the last change. Returns a stop function.
 */
export function startLookPublisher(getState: () => AppState, onStatus?: (s: 'saving' | 'saved' | 'error') => void) {
  // Nothing is published just for signing in (a fresh phone must not overwrite the desk), except
  // the very first time, when the library has no look yet.
  let dirty = false;
  let lastSig = '';
  let timer = 0;
  let stopped = false;
  const proto = Storage.prototype;
  const origSet = proto.setItem;
  const origRemove = proto.removeItem;
  const schedule = () => {
    dirty = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(run, 3000);
  };
  proto.setItem = function (this: Storage, key: string, value: string) {
    origSet.call(this, key, value);
    if (this === window.localStorage && LOOK_KEY_SET.has(key)) schedule();
  };
  proto.removeItem = function (this: Storage, key: string) {
    origRemove.call(this, key);
    if (this === window.localStorage && LOOK_KEY_SET.has(key)) schedule();
  };
  async function run() {
    if (stopped || !dirty) return;
    dirty = false;
    try {
      const sig = signature(captureKeys(), await captureSky(), lookStateOf(getState()));
      if (sig === lastSig) return;
      onStatus?.('saving');
      lastSig = await publishPublicLook(getState());
      onStatus?.('saved');
    } catch (err) {
      console.error('Publishing the desk look failed', err);
      onStatus?.('error');
      dirty = true;
      timer = window.setTimeout(run, 30000);
    }
  }
  void loadSharedLibrary()
    .then((raw) => {
      if (!stopped && raw !== null && !lookFromLibrary(raw)) schedule();
    })
    .catch(() => {});
  return {
    /** call when the look parts of the state may have changed */
    stateChanged: schedule,
    stop() {
      stopped = true;
      window.clearTimeout(timer);
      if (proto.setItem !== origSet) proto.setItem = origSet;
      if (proto.removeItem !== origRemove) proto.removeItem = origRemove;
    },
  };
}
