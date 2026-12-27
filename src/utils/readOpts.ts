/** مربعات لمى في كليم: صوتي، واستماع، وض ملوّنة، وض بخلفية. تُحفظ ويشترك فيها شريط «آن» والمصحف. */
import { useEffect, useState } from 'react';

export type ReadOpts = { mic: boolean; listen: boolean; ink: boolean; mark: boolean; see: boolean };
const KEY = 'aan-read-opts';
const EVENT = 'aan:read-opts';
const DEFAULTS: ReadOpts = { mic: false, listen: false, ink: true, mark: false, see: true };

export const loadReadOpts = (): ReadOpts => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
};
export const saveReadOpts = (next: ReadOpts) => {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ }
  window.dispatchEvent(new Event(EVENT));
};
/** يتحدث مع التغيير في هذه الصفحة (EVENT) وفي الصفحة الأخرى (storage) */
export const useReadOpts = () => {
  const [opts, setOpts] = useState(loadReadOpts);
  useEffect(() => {
    const read = () => setOpts((old) => { const next = loadReadOpts(); return JSON.stringify(next) === JSON.stringify(old) ? old : next; });
    window.addEventListener('storage', read);
    window.addEventListener(EVENT, read);
    return () => { window.removeEventListener('storage', read); window.removeEventListener(EVENT, read); };
  }, []);
  return opts;
};
