/**
 * Ask the library page to show one of its sections (e.g. from the top bar).
 * The request is kept until the library is on screen to pick it up.
 */
export type LibrarySectionRequest = 'ayah_flow' | 'dhikr' | 'duas' | 'verses' | 'groups';

export const LIBRARY_SECTION_EVENT = 'raqim:library-section';

let pending: LibrarySectionRequest | null = null;

export const requestLibrarySection = (section: LibrarySectionRequest) => {
  pending = section;
  window.dispatchEvent(new CustomEvent(LIBRARY_SECTION_EVENT, { detail: section }));
};

/** Take (and clear) a request made before the library was on screen. */
export const takePendingLibrarySection = (): LibrarySectionRequest | null => {
  const p = pending;
  pending = null;
  return p;
};

/** The sahifa's top-bar actions. */
export type SahifaBarAction = 'note' | 'stickers' | 'images';
export const SAHIFA_ACTION_EVENT = 'raqim:sahifa-action';
export const requestSahifaAction = (action: SahifaBarAction) =>
  window.dispatchEvent(new CustomEvent(SAHIFA_ACTION_EVENT, { detail: action }));
