import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { toArabicDigits, TOTAL_MUSHAF_PAGES } from '../data/surahs';
import { Khatma, KhatmaDirection, nextKhatmaPage } from '../utils/khatma';

export interface KhatmaCardProps {
  khatma: Khatma | null;
  onStart: (direction: KhatmaDirection) => void;
  onContinue: (page: number) => void;
  onCancel: () => void;
}

const solid = 'rounded-lg bg-[#14532D] mono:bg-black dark:bg-[#2E7D4F] text-white text-[11px] font-semibold px-3 py-1 cursor-pointer';
const soft = 'rounded-lg bg-neutral-100 mono:bg-white dark:bg-[#23201B] text-[#1C1917] dark:text-[#F2ECE0] text-[11px] font-semibold px-3 py-1 cursor-pointer';

export const KhatmaCard: React.FC<KhatmaCardProps> = ({ khatma, onStart, onContinue, onCancel }) => {
  const [choosing, setChoosing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const finished = khatma !== null && khatma.finishedAt !== null;

  const pick = (direction: KhatmaDirection) => {
    setChoosing(false);
    onStart(direction);
    onContinue(direction === 'start' ? 1 : TOTAL_MUSHAF_PAGES);
  };

  if (!khatma || finished) {
    return (
      <div className="w-full flex flex-wrap items-center justify-center gap-1.5">
        {finished && (
          <span className="w-full text-center text-[10.5px] text-[#14532D] mono:text-black dark:text-[#4ADE80] font-semibold">
            تمت الختمة {toArabicDigits(khatma.number)}
          </span>
        )}
        {choosing ? (
          <>
            <button type="button" className={solid} onClick={() => pick('start')}>من البداية</button>
            <button type="button" className={solid} onClick={() => pick('end')}>من النهاية</button>
            <button type="button" className={soft} onClick={() => setChoosing(false)}>رجوع</button>
          </>
        ) : (
          <button type="button" className={`${solid} inline-flex items-center gap-1`} onClick={() => setChoosing(true)}>
            <BookOpen className="w-3 h-3" />
            تسجيل خطة ختمة
          </button>
        )}
      </div>
    );
  }

  const next = nextKhatmaPage(khatma);
  return (
    <div className="w-full tabular-nums">
      <div className="flex items-center justify-between gap-1.5">
        <div className="min-w-0 leading-tight">
          <div className="text-[11px] font-bold text-[#1C1917] dark:text-[#F2ECE0]">الختمة {toArabicDigits(khatma.number)}</div>
          <div className="text-[9px] text-neutral-500">
            {toArabicDigits(khatma.done)} من {toArabicDigits(TOTAL_MUSHAF_PAGES)} · {khatma.direction === 'start' ? 'من البداية' : 'من النهاية'}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" className={solid} onClick={() => onContinue(next)}>متابعة ص {toArabicDigits(next)}</button>
          <button
            type="button"
            className="text-[9px] text-neutral-500 px-1 cursor-pointer"
            onClick={() => (confirming ? (setConfirming(false), onCancel()) : setConfirming(true))}
            onBlur={() => setConfirming(false)}
          >
            {confirming ? 'تأكيد الإلغاء' : 'إلغاء'}
          </button>
        </div>
      </div>
      <div className="mt-1 w-full h-1 rounded-full bg-neutral-200 dark:bg-[#2D2821] overflow-hidden">
        <div
          className="h-full bg-[#14532D] mono:bg-black dark:bg-[#4ADE80]"
          style={{ width: `${(khatma.done / TOTAL_MUSHAF_PAGES) * 100}%` }}
        />
      </div>
    </div>
  );
};
