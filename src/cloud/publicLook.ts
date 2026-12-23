/**
 * The admin side of «الشكل العام»: while the admin is signed in, every change to her look is published
 * with the shared library, so visitors see what she sees (see publicLookBoot.ts).
 */
import type { AppState } from '../types';
import { loadSharedLibrary, publishSharedLibrary } from './cloud';
import { LOOK_KEYS, lookFromLibrary, type PublicLook, type PublicLookState } from './publicLookBoot';

const LOOK_KEY_SET = new Set<string>(LOOK_KEYS);
export const LOOK_PUBLISH_EVENT = 'raqim:public-look-published';

/** The look parts kept in the app state. */
export function lookStateOf(state: AppState): PublicLookState {
  let calendarPreferences: Record<string, unknown> | undefined;
  if (state.calendarPreferences) {
    const copy: Record<string, unknown> = { ...state.calendarPreferences };
    calendarPreferences = copy;
  }
  return { calendarPreferences, theme: state.theme, appFontFamily: state.appFontFamily, appFontScale: state.appFontScale };
}

/** A visitor (guest) wears the look parts of the admin's state: look settings, theme, app font. */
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
      } as AppState['calendarPreferences'];
    } else {
      (next as unknown as Record<string, unknown>)[part] = theirs;
    }
  });
  return changed ? next : prev;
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

const signature = (keys: Record<string, string | null>, state: PublicLookState) => JSON.stringify([keys, state]);

/** Publishes the current look, keeping everything else in the library. */
export async function publishPublicLook(state: AppState): Promise<string> {
  const keys = captureKeys();
  const lookState = lookStateOf(state);
  const raw = await loadSharedLibrary();
  const lib = raw ? JSON.parse(raw) : { version: 1, publishedAt: Date.now() };
  const look: PublicLook = { publishedAt: Date.now(), keys, state: lookState };
  await publishSharedLibrary(JSON.stringify({ ...lib, look }));
  window.dispatchEvent(new CustomEvent(LOOK_PUBLISH_EVENT, { detail: { at: look.publishedAt } }));
  return signature(keys, lookState);
}

/**
 * While the admin is signed in: watches the look keys (any write to them on this page) and the look
 * parts of the state, and publishes a few seconds after the last change. Returns a stop function.
 */
export function startLookPublisher(getState: () => AppState, onStatus?: (s: 'saving' | 'saved' | 'error') => void) {
  // Nothing is published just for signing in (a fresh phone must not overwrite the look), except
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
      const sig = signature(captureKeys(), lookStateOf(getState()));
      if (sig === lastSig) return;
      onStatus?.('saving');
      lastSig = await publishPublicLook(getState());
      onStatus?.('saved');
    } catch (err) {
      console.error('Publishing the look failed', err);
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
