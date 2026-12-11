/**
 * مرقوم — «ملفات ذكر فلو»: every file of ذكر فلو with its completion today.
 * The donut is split by the cards' letters (a long card takes a bigger slice); read slices are dark grey.
 * A surah read today shows its cover; an update of the Quran khatma shows here too.
 * Lama's rules for مرقوم: no frames, shades of grey only.
 */
import React from 'react';
import type { AppState, AyahFlowItem } from '../types';
import { SurahBookCover } from './flow/FlowLayers';
import { todayKey } from './AyahFlowCanvas';
import type { KhatmahAnalytics } from '../utils/khatmahAnalytics';

const READ = '#3B3B3B';
const LEFT = '#D9D9D9';
const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** Letters only (no diacritics or marks); a card without its text yet counts ~150 letters a verse. */
function letters(it: AyahFlowItem): number {
  const n = (it.text || '').replace(/[^ء-يٱ]/g, '').length;
  if (n) return n;
  return 150 * Math.max(1, (it.ayahEnd ?? it.ayahNumber) - it.ayahNumber + 1);
}

/** A donut of slices: [weight, read?]. */
function Donut({ slices, size = 64 }: { slices: Array<[number, boolean]>; size?: number }) {
  const total = slices.reduce((a, [w]) => a + w, 0) || 1;
  const read = slices.reduce((a, [w, r]) => a + (r ? w : 0), 0);
  const r = 15.5, c = 2 * Math.PI * r, gap = slices.length > 1 ? 0.6 : 0;
  let at = 0;
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="shrink-0 -rotate-90" aria-label={`${toAr(Math.round((read / total) * 100))}٪`}>
      {slices.map(([w, done], i) => {
        const len = (w / total) * c;
        const el = <circle key={i} cx="20" cy="20" r={r} fill="none" stroke={done ? READ : LEFT} strokeWidth="6"
          strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-at} />;
        at += len;
        return el;
      })}
      <text x="20" y="20" transform="rotate(90 20 20)" textAnchor="middle" dominantBaseline="central" fontSize="8" fontWeight="700" fill={READ}>
        {toAr(Math.round((read / total) * 100))}٪
      </text>
    </svg>
  );
}

/** Her folder: the black tab and a soft white body with the file's name on it. */
function MiniFolder({ title }: { title: string }) {
  return (
    <div className="relative w-[118px] h-[64px] shrink-0">
      <svg viewBox="0 0 118 64" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <path d="M6 4h30l7 7h69a6 6 0 0 1 6 6v8H0V10a6 6 0 0 1 6-6Z" fill="#1A1A1A" />
      </svg>
      <div className="absolute left-0 right-0 bottom-0 top-[14px] rounded-[10px] bg-gradient-to-b from-[#FFFFFF] to-[#EDEDED] shadow-[inset_4px_4px_10px_rgba(255,255,255,0.9),0_6px_14px_-8px_rgba(0,0,0,0.35)] flex items-center justify-center px-2">
        <span className="text-[11px] font-bold text-[#2B2B2B] text-center leading-tight line-clamp-2">{title}</span>
      </div>
    </div>
  );
}

export function MarqumFlowFiles({ state, khatmah, onOpenSurah }: {
  state: AppState;
  khatmah: KhatmahAnalytics;
  onOpenSurah?: (surah: number) => void;
}) {
  const today = todayKey();
  const nodes = (state.ayahFlow?.nodes || []).filter((n) => n.items.length > 0);
  const khatmaToday = (state.page || 0) > 0 && khatmah.donePagesCount > 0;

  return (
    <section className="rounded-[20px] bg-[#EDEDED] dark:bg-[#232323] p-3 space-y-2 text-[#2B2B2B] dark:text-[#E4E4E4]">
      <h3 className="text-xs font-bold text-[#5A5A5A] dark:text-[#ABABAB]">ملفات ذكر فلو — إنجاز اليوم</h3>

      {khatmaToday && (
        <div className="flex items-center gap-3 rounded-[14px] bg-[#F7F7F7] dark:bg-[#2C2C2C] p-2">
          <MiniFolder title="ختمة القرآن" />
          <div className="flex-1 min-w-0 text-[11px] leading-5 text-[#5A5A5A] dark:text-[#ABABAB]">
            <div>وصلتِ إلى سورة {khatmah.currentSurahName} — الجزء {toAr(khatmah.currentJuz)}</div>
            <div>{toAr(khatmah.donePagesCount)} صفحة · بقي {toAr(khatmah.remainingPagesCount)}</div>
          </div>
          <Donut slices={[[khatmah.doneLettersCount, true], [khatmah.remainingLettersCount, false]]} />
        </div>
      )}

      {nodes.length === 0 ? (
        <p className="py-6 text-center text-[11px] text-[#8A8A8A]">لا توجد ملفات في ذكر فلو بعد.</p>
      ) : nodes.map((n) => {
        const slices = n.items.map((it) => [letters(it), it.doneOn === today] as [number, boolean]);
        const surahsRead = n.items.filter((it) => it.doneOn === today && it.ayahNumber === 1 && it.ayahEnd !== undefined && it.surahNumber > 0);
        return (
          <div key={n.id} className="flex items-center gap-3 rounded-[14px] bg-[#F7F7F7] dark:bg-[#2C2C2C] p-2">
            <MiniFolder title={n.title || 'ملف'} />
            <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto">
              {surahsRead.map((it) => (
                <div key={it.id} className="scale-[0.72] origin-center -my-3 grayscale">
                  <SurahBookCover name={it.surahName} onClick={onOpenSurah ? () => onOpenSurah(it.surahNumber) : undefined} />
                </div>
              ))}
              {!surahsRead.length && (
                <span className="text-[11px] text-[#8A8A8A]">
                  {toAr(n.items.filter((it) => it.doneOn === today).length)} من {toAr(n.items.length)} بطاقة
                </span>
              )}
            </div>
            <Donut slices={slices} />
          </div>
        );
      })}
    </section>
  );
}

export default React.memo(MarqumFlowFiles);
