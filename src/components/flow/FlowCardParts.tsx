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
  return end !== a ? `${surahName} ${toAr(a)}–${toAr(end)}` : `${surahName} · آية ${toAr(a)}`;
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

/** مربع العد: كل نقرة تكرار، وعند اكتمال العدد تُحسب البطاقة مقروءة اليوم، والنقر بعدها يبدأ من جديد */
export const RepCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void }> = ({ item, onChange }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const tap = () => {
    const day = todayKey();
    if (full) onChange({ doneOn: undefined, tapped: { day, n: 0 } });
    else onChange({ tapped: { day, n: n + 1 }, ...(n + 1 >= reps ? { doneOn: day } : {}) });
  };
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
