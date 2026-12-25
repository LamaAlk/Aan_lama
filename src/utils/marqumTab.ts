/** صفحة مرقوم المفتوحة (الختمة أو الذكر): أزرارها على اللابتوب في اللوحة، وعلى الجوال في الشريط السفلي. */
import { useSyncExternalStore } from 'react';
import { keepPlace, keptPlace } from './place';

export type MarqumTabId = 'khatmah' | 'dhikr';
export const MARQUM_TABS = [['khatmah', 'الختمة', 'quran'], ['dhikr', 'الذكر', 'misbaha']] as const;

let current: MarqumTabId = keptPlace<MarqumTabId>('marqum', 'khatmah');
const listeners = new Set<() => void>();
export const setMarqumTab = (id: MarqumTabId) => { current = id; keepPlace('marqum', id); listeners.forEach((f) => f()); };
export const useMarqumTab = () => useSyncExternalStore(
  (f) => { listeners.add(f); return () => { listeners.delete(f); }; },
  () => current,
);
