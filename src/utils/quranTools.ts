/** أزرار المصحف في شريط «آن» العلوي: الشريط يرسل الأمر، وإطار المصحف يوصله ويعيد وضع الإضاءة. */
import { useSyncExternalStore } from 'react';

export type QuranTool = 'bigger' | 'smaller' | 'bookmark' | 'paper' | 'mono' | 'dark' | 'reset';
export const QURAN_TOOL = 'aan:quran-tool';
export const sendQuranTool = (cmd: QuranTool) => window.dispatchEvent(new CustomEvent(QURAN_TOOL, { detail: cmd }));

let theme = 'paper';
const watchers = new Set<() => void>();
export const setQuranTheme = (next: string) => { theme = next; watchers.forEach((w) => w()); };
export const useQuranTheme = () =>
  useSyncExternalStore((w) => { watchers.add(w); return () => { watchers.delete(w); }; }, () => theme);
