import type { AppState, PageLog, SessionRecord } from '../types';
import { SURAHS_META, getSurahForPage } from './quranData';

/** Today in the reader's own time zone (toISOString would give the UTC day, wrong near midnight). */
export function localDateString(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Seconds a page must stay open before it counts as read. */
export const SECONDS_PER_PAGE = 20;

/** The surahs that a run of pages passes through, in Mushaf order: «البقرة» or «الكافرون ← المسد». */
export function surahsOfPages(from: number, to: number) {
  const names = SURAHS_META.filter(s => s.startPage <= to && surahEndPage(s.number) >= from).map(s => s.name);
  if (!names.length) names.push(getSurahForPage(from).name);
  return names.length > 2 ? `${names[0]} ← ${names[names.length - 1]}` : names.join(' و');
}

/** The page on which a surah ends: the page before the next surah, or the same page when the next one starts on it
 *  (the short surahs that share a page). Without per-verse pages this can be one page short for those. */
export function surahEndPage(number: number) {
  const meta = SURAHS_META.find(s => s.number === number);
  const next = SURAHS_META.find(s => s.number === number + 1);
  if (!meta) return 604;
  if (!next) return 604;
  return Math.max(meta.startPage, next.startPage - 1);
}

type Reading = {
  fromPage: number; toPage: number; seconds: number; source: SessionRecord['entrySource'];
  details: string; title?: string; endTime?: number;
};

/** Adds one Quran reading to the sessions and to the per-page log. */
export function withQuranReading(prev: AppState, reading: Reading): AppState {
  const endTime = reading.endTime ?? Date.now();
  const seconds = Math.max(0, Math.round(reading.seconds));
  const pages = reading.toPage - reading.fromPage + 1;
  const session: SessionRecord = {
    id: 'quran_' + endTime + '_' + Math.random().toString(36).slice(2, 7),
    type: 'quran',
    title: reading.title ?? (pages > 1 ? `ص ${reading.fromPage}–${reading.toPage} · ${surahsOfPages(reading.fromPage, reading.toPage)}` : `ص ${reading.fromPage} · ${surahsOfPages(reading.fromPage, reading.fromPage)}`),
    details: reading.details,
    page: reading.fromPage,
    startPoint: reading.fromPage,
    endPoint: reading.toPage,
    planRefId: 'proj_khatma_10',
    entrySource: reading.source,
    startTime: endTime - seconds * 1000,
    endTime,
    durationSeconds: seconds,
    date: localDateString(new Date(endTime)),
  };
  const logs = { ...prev.logs };
  for (let p = reading.fromPage; p <= reading.toPage; p++) {
    const existing = logs[p];
    const share = seconds / pages;
    const entry: PageLog = { dur: (existing?.dur ?? 0) + share, date: new Date(endTime).toLocaleDateString('ar-SA'), timestamp: endTime };
    logs[p] = entry;
  }
  return { ...prev, logs, sessions: [session, ...(prev.sessions || [])] };
}

/** Time spent on an open spread: the first page counts once enough time has passed for it, and the second page
 *  counts too once you have stayed long enough to have moved on to it. */
export function spreadReading(firstPage: number, secondPage: number, seconds: number): Reading | null {
  if (seconds < SECONDS_PER_PAGE) return null;
  const both = secondPage <= 604 && seconds >= SECONDS_PER_PAGE * 2;
  const toPage = both ? secondPage : firstPage;
  return { fromPage: firstPage, toPage, seconds, source: 'auto', details: both ? `ص ${firstPage}–${secondPage}` : `ص ${firstPage}` };
}
