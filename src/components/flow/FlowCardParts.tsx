/** أجزاء بطاقة ذكر فلو: العنوان، ومربع عد التكرار، وعلامة التحديد في الطرف العلوي الأيسر. */
import React from 'react';
import { Check } from 'lucide-react';
import type { AyahFlowItem } from '../../types';
import { SURAHS_META } from '../../utils/quranData';
import { todayKey } from '../../utils/flowProgress';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** عنوان البطاقة إن وُجد: اسم السورة أو المقطع، أو العنوان المحفوظ مع الذكر */
export function cardTitle(item: AyahFlowItem): string {
  if (item.title?.trim()) return item.title.trim();
  if (item.kind === 'dua' || item.kind === 'note') return '';
  const { surahNumber: s, ayahNumber: a, surahName } = item, end = item.ayahEnd ?? a;
  if (s === 2 && a === 255 && end === 255) return 'آية الكرسي';
  if (a === 1 && end === SURAHS_META.find((m) => m.number === s)?.versesCount) return `سورة ${surahName}`;
  return end !== a ? `سورة ${surahName} ${toAr(a)}–${toAr(end)}` : `سورة ${surahName} · آية ${toAr(a)}`;
}

/** نص المقطع مع رقم كل آية بعدها. النص المحفوظ يفصل الآيات بعلامة ۝ بلا أرقام */
export function numberedText(item: AyahFlowItem): string {
  const count = (item.ayahEnd ?? item.ayahNumber) - item.ayahNumber + 1;
  const parts = item.text.split('۝').map((t) => t.trim()).filter(Boolean);
  if (count < 2 || parts.length !== count) return item.text;
  return parts.map((t, i) => `${t}\u00A0﴿${toAr(item.ayahNumber + i)}﴾`).join(' ');
}

/** كم مرة عُدّت البطاقة اليوم */
export function tapsToday(item: AyahFlowItem): number {
  const reps = item.repetitions || 1;
  if (item.doneOn === todayKey()) return reps;
  return item.tapped?.day === todayKey() ? Math.min(reps, item.tapped.n) : 0;
}

function nextTap(item: AyahFlowItem): Partial<AyahFlowItem> {
  const reps = item.repetitions || 1, n = tapsToday(item), day = todayKey();
  if (n >= reps) return { doneOn: undefined, tapped: { day, n: 0 } };
  return { tapped: { day, n: n + 1 }, ...(n + 1 >= reps ? { doneOn: day } : {}) };
}

/** مسبحة البطاقة التي لها تكرار: حبة لكل تكرار حتى ٣٣، وما زاد تتوزع نسبته على الحبات */
export const RepRing: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void; className?: string }> = ({ item, onChange, className = '' }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const beads = Math.min(reps, 33), lit = reps > 33 ? Math.floor((n / reps) * beads) : n;
  const size = Math.min(6.4, (Math.PI * 84) / beads / 2 - 0.5);
  return (
    <button type="button" dir="rtl" onClick={() => onChange(nextTap(item))} style={{ touchAction: 'manipulation' }}
      aria-label={full ? `اكتمل العدد ${toAr(reps)}، والنقر يبدأ من جديد` : `مسبحة: ${toAr(n)} من ${toAr(reps)}`}
      title={full ? 'اكتمل العدد، والنقر يبدأ من جديد' : 'كل نقرة حبة'}
      className={`relative shrink-0 aspect-square rounded-full grid place-items-center cursor-pointer select-none active:scale-[.97] transition-transform ${className}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.25" />
        {Array.from({ length: beads }, (_, i) => {
          const a = (i / beads) * Math.PI * 2 - Math.PI / 2, on = i < lit;
          return <circle key={i} cx={50 + 42 * Math.cos(a)} cy={50 + 42 * Math.sin(a)} r={on ? size : size * 0.72} opacity={on ? 1 : 0.28} fill={full ? '#2F6F6A' : 'currentColor'} style={{ transition: 'r .2s, opacity .2s' }} />;
        })}
      </svg>
      <span className="relative flex flex-col items-center font-alexandria tabular-nums leading-none">
        <span className="font-bold" style={{ fontSize: 28, color: full ? '#2F6F6A' : undefined }}>{toAr(n)}</span>
        <span className="mt-1.5 opacity-60" style={{ fontSize: 12 }}>/ {toAr(reps)}</span>
      </span>
    </button>
  );
};

/** مربع العد: كل نقرة تكرار، وعند اكتمال العدد تُحسب البطاقة مقروءة اليوم، والنقر بعدها يبدأ من جديد */
export const RepCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void }> = ({ item, onChange }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const tap = () => onChange(nextTap(item));
  return (
    <button type="button" dir="rtl" onClick={tap}
      aria-label={full ? `اكتمل العدد ${toAr(reps)}، والنقر يبدأ من جديد` : `عد التكرار: ${toAr(n)} من ${toAr(reps)}`}
      title={full ? 'اكتمل العدد، والنقر يبدأ من جديد' : 'كل نقرة تكرار'}
      style={{ minWidth: 60, height: 44, touchAction: 'manipulation' }}
      className={`px-2 rounded-lg flex items-center justify-center gap-1 font-alexandria font-bold tabular-nums cursor-pointer select-none active:scale-95 transition-transform ${
        full ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#2A2723] text-[#1B1A18] dark:text-[#F3EFE7]'}`}>
      {full && <Check size={16} strokeWidth={3} />}
      <span style={{ fontSize: 18, lineHeight: 1 }}>{toAr(n)}</span>
      <span style={{ fontSize: 11, lineHeight: 1, opacity: 0.65 }}>/ {toAr(reps)}</span>
    </button>
  );
};

/** علامة التحديد للحذف في الطرف العلوي الأيسر: الدائرة صغيرة ومساحة النقر أكبر منها */
export const CornerSelect: React.FC<{ on: boolean; label: string; top: number; onToggle: () => void }> = ({ on, label, top, onToggle }) => (
  <button type="button" aria-pressed={on} aria-label={label} title={label}
    onClick={(e) => { e.stopPropagation(); onToggle(); }}
    onKeyDown={(e) => e.stopPropagation()}
    style={{ top, left: 0, width: 48, height: 40 }}
    className="absolute z-[40] grid place-items-center cursor-pointer">
    <span className={`w-[19px] h-[19px] rounded-full grid place-items-center ${on ? 'bg-[#C62828] text-white' : 'bg-white/85 text-[#A3A3A3]'}`}>
      <Check size={12} strokeWidth={3} />
    </span>
  </button>
);
