/** Per-surface look from the materials studio: the wall's own colour/picture and the gradual darkening of edges (0 none … 100 full). */
import { useEffect, useState } from 'react';

export type FxKey = 'wall' | 'table' | 'board' | 'pad';
export interface SurfaceFx {
  hex?: string;
  url?: string;
  scalePct: number;
  /** edge darkening, 0..100 (the wall and the board start at 100 = how they were; the table at 0) */
  edge: number;
}
const KEY = 'RAQIM_SURFACE_FX_V1';
const EVT = 'raqim:surface-fx';
const DEFAULTS: Record<FxKey, SurfaceFx> = {
  wall: { scalePct: 100, edge: 100 },
  table: { scalePct: 100, edge: 0 },
  board: { scalePct: 100, edge: 100 },
  pad: { scalePct: 100, edge: 0 },
};
// parsed once per change (a saved picture made every read expensive)
let memoRaw: string | null | undefined;
let memoAll: Partial<Record<FxKey, Partial<SurfaceFx>>> = {};
const readAll = (): Partial<Record<FxKey, Partial<SurfaceFx>>> => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== memoRaw) {
      memoRaw = raw;
      memoAll = JSON.parse(raw || '{}');
    }
    return memoAll;
  } catch {
    return {};
  }
};
const memoFx: Partial<Record<FxKey, { src: unknown; val: SurfaceFx }>> = {};
export const getFx = (k: FxKey): SurfaceFx => {
  const part = readAll()[k];
  const c = memoFx[k];
  if (c && c.src === part) return c.val;
  const val = { ...DEFAULTS[k], ...(part || {}) };
  memoFx[k] = { src: part, val };
  return val;
};
export const setFx = (k: FxKey, patch: Partial<SurfaceFx>) => {
  const all = readAll();
  all[k] = { ...getFx(k), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage may be blocked */
  }
  window.dispatchEvent(new CustomEvent(EVT));
};
export const useFx = (k: FxKey): SurfaceFx => {
  const [s, set] = useState<SurfaceFx>(() => getFx(k));
  useEffect(() => {
    const f = () => set(getFx(k));
    window.addEventListener(EVT, f);
    return () => window.removeEventListener(EVT, f);
  }, [k]);
  return s;
};
