/**
 * The public library, published by the admin:
 *   - public lists: verses, dhikr and duas
 *   - public notebook styles (saved style presets)
 *   - the sticker library
 *   - the default calendar / notebook look for brand-new accounts
 *
 * Every account receives new public items automatically (existing accounts too).
 * An item is added once: if the user deletes it, it is not added back.
 *
 * A brand-new account also starts with the basic plans (morning and evening adhkar,
 * a Quran khatma sized from the reading pace), all of which the user can edit.
 */
import { AppState, CommunitySticker, SavedAtelierPreset } from '../types';
import { createEmptyTemplateState } from '../utils/sampleWeekData';
import { buildBasicPlans } from '../utils/basicPlans';

export interface SharedLibrary {
  version: 1;
  publishedAt: number;
  customLibraryVerses?: AppState['customLibraryVerses'];
  customLibraryDhikr?: AppState['customLibraryDhikr'];
  customDuas?: AppState['customDuas'];
  libraryDhikrTargets?: AppState['libraryDhikrTargets'];
  duaPreferences?: AppState['duaPreferences'];
  /** Default calendar / notebook look for new accounts. */
  calendarPreferences?: AppState['calendarPreferences'];
  /** Public notebook styles, offered to everyone. */
  notebookStyles?: SavedAtelierPreset[];
  stickers?: CommunitySticker[];
}

export function buildSharedLibrary(state: AppState, stickers: CommunitySticker[]): SharedLibrary {
  const prefs = state.calendarPreferences;
  let calPrefsWithoutPresets: AppState['calendarPreferences'] = undefined;
  if (prefs) {
    const copy = { ...prefs };
    delete copy.savedAtelierPresets;
    calPrefsWithoutPresets = copy;
  }
  return {
    version: 1,
    publishedAt: Date.now(),
    customLibraryVerses: state.customLibraryVerses || [],
    customLibraryDhikr: state.customLibraryDhikr || [],
    customDuas: state.customDuas || [],
    libraryDhikrTargets: state.libraryDhikrTargets,
    duaPreferences: state.duaPreferences,
    calendarPreferences: calPrefsWithoutPresets,
    notebookStyles: prefs?.savedAtelierPresets || [],
    stickers,
  };
}

export function parseSharedLibrary(json: string | null): SharedLibrary | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    return parsed && parsed.version === 1 ? (parsed as SharedLibrary) : null;
  } catch {
    return null;
  }
}

const seenKey = (kind: string, id: string) => `${kind}:${id}`;

/**
 * Adds the public lists and notebook styles this account hasn't received yet.
 * Returns null when there is nothing new.
 */
export function mergePublicLibrary(state: AppState, lib: SharedLibrary): AppState | null {
  const seen = new Set(state.publicLibrarySeen || []);
  let changed = false;

  function addNew<T extends { id: string }>(kind: string, mine: T[] | undefined, pub: T[] | undefined): T[] | undefined {
    if (!pub?.length) return mine;
    const have = new Set((mine || []).map((x) => x.id));
    const fresh = pub.filter((x) => !seen.has(seenKey(kind, x.id)) && !have.has(x.id));
    pub.forEach((x) => {
      if (!seen.has(seenKey(kind, x.id))) {
        seen.add(seenKey(kind, x.id));
        changed = true;
      }
    });
    if (!fresh.length) return mine;
    return [...(mine || []), ...fresh];
  }

  const customLibraryVerses = addNew('verse', state.customLibraryVerses, lib.customLibraryVerses);
  const customLibraryDhikr = addNew('dhikr', state.customLibraryDhikr, lib.customLibraryDhikr);
  const customDuas = addNew('dua', state.customDuas, lib.customDuas);
  const presets = addNew('style', state.calendarPreferences?.savedAtelierPresets, lib.notebookStyles);

  if (!changed) return null;
  let calendarPreferences = state.calendarPreferences;
  if (presets && presets !== state.calendarPreferences?.savedAtelierPresets) {
    calendarPreferences = { ...(state.calendarPreferences || {}), savedAtelierPresets: presets } as AppState['calendarPreferences'];
  }
  return {
    ...state,
    customLibraryVerses,
    customLibraryDhikr,
    customDuas,
    calendarPreferences,
    publicLibrarySeen: Array.from(seen),
  };
}

/** Public stickers this account doesn't have yet. */
export function newPublicStickers(mine: CommunitySticker[], lib: SharedLibrary): CommunitySticker[] {
  const have = new Set(mine.map((s) => s.id));
  return (lib.stickers || []).filter((s) => !have.has(s.id));
}

/** A clean start for a new account: the basic plans plus the public library. */
export function freshStateWithLibrary(lib: SharedLibrary | null, name: string, code: string): AppState {
  const base = createEmptyTemplateState();
  let fresh: AppState = {
    ...base,
    userName: name,
    userCode: code,
    userPin: null,
    sessions: [],
    logs: {},
    familyMembers: [],
    familyLogs: [],
    familyGroups: [],
    profileSettings: {
      raqimId: code,
      plansPrivacy: 'only_me',
      stickersViewPrivacy: 'only_me',
      stickersPlacePrivacy: 'only_me',
      nowStatus: '',
      hasPassword: false,
    },
    customLibraryVerses: [],
    customLibraryDhikr: [],
    customDuas: [],
    publicLibrarySeen: [],
  };
  fresh = { ...fresh, projects: buildBasicPlans(fresh) };
  if (lib) {
    fresh = {
      ...fresh,
      libraryDhikrTargets: lib.libraryDhikrTargets,
      duaPreferences: lib.duaPreferences || fresh.duaPreferences,
      calendarPreferences: lib.calendarPreferences || fresh.calendarPreferences,
    };
    fresh = mergePublicLibrary(fresh, lib) || fresh;
  }
  return fresh;
}
