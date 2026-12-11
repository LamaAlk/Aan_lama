/** What ذكر فلو and مرقوم share: today's date key, and how much of a file was read today. */
import type { AyahFlowItem, AyahFlowNode } from '../types';

/** Today as YYYY-MM-DD in local time. */
export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Letters only (no diacritics or marks); a card without its text yet counts ~150 letters a verse. */
export function itemLetters(it: AyahFlowItem): number {
  const n = (it.text || '').replace(/[^ء-يٱ]/g, '').length;
  if (n) return n;
  return 150 * Math.max(1, (it.ayahEnd ?? it.ayahNumber) - it.ayahNumber + 1);
}

/** 0 … 1: the file's letters read today. */
export function nodeProgressToday(node: AyahFlowNode | undefined): number {
  if (!node || !node.items.length) return 0;
  const today = todayKey();
  let all = 0, read = 0;
  for (const it of node.items) { const w = itemLetters(it); all += w; if (it.doneOn === today) read += w; }
  return all ? read / all : 0;
}
