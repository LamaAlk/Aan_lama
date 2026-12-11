/**
 * The sahifa's round dials can be put away into the white side rail and called back from it.
 * One remembered flag per dial; every dial and every rail button follows it through an event.
 */
import { useEffect, useState } from 'react';

export type DialId = 'format' | 'add' | 'brushes' | 'pins' | 'elements';
export const DIAL_VISIBILITY_EVENT = 'raqim:dial-visibility';

const keyOf = (id: DialId) => `RAQIM_DIAL_HIDDEN_${id.toUpperCase()}_V1`;

export const isDialHidden = (id: DialId): boolean => {
  try {
    return localStorage.getItem(keyOf(id)) === '1';
  } catch {
    return false;
  }
};

export const setDialHidden = (id: DialId, hidden: boolean) => {
  try {
    localStorage.setItem(keyOf(id), hidden ? '1' : '0');
  } catch {
    /* storage may be unavailable */
  }
  window.dispatchEvent(new CustomEvent(DIAL_VISIBILITY_EVENT, { detail: { id, hidden } }));
};

/** Whether this dial is put away in the rail right now (live). */
export const useDialHidden = (id: DialId): boolean => {
  const [hidden, setHidden] = useState(() => isDialHidden(id));
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ id: DialId; hidden: boolean }>).detail;
      if (d?.id === id) setHidden(Boolean(d.hidden));
    };
    window.addEventListener(DIAL_VISIBILITY_EVENT, on);
    return () => window.removeEventListener(DIAL_VISIBILITY_EVENT, on);
  }, [id]);
  return hidden;
};

/** The look of each dial: very close dark tones, told apart by the eye — black, dark brown, oud, smoke. */
export const DIAL_TONES: Record<DialId, { disc: string; hub: string }> = {
  format: { disc: '#141311', hub: '#2A2724' }, // black
  add: { disc: '#2C1F17', hub: '#3E2D22' }, // dark brown
  brushes: { disc: '#463226', hub: '#5A4234' }, // oud
  pins: { disc: '#2D2B28', hub: '#403D39' }, // smoke
  elements: { disc: '#1B1A18', hub: '#2E2B27' }, // charcoal
};
