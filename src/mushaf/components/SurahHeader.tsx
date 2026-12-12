import React from 'react';
import { getSurahByNumber, toArabicDigits } from '../data/surahs';
import { QuranMedallion } from './QuranOrnament';

interface SurahHeaderProps {
  surahNumber: number;
}

export const SurahHeader: React.FC<SurahHeaderProps> = ({ surahNumber }) => {
  const surah = getSurahByNumber(surahNumber);
  const showBismillah = surahNumber !== 1 && surahNumber !== 9;

  return (
    <div
      className="select-none"
      style={{
        marginTop: 'calc(0.45rem * var(--surah-scale, 1))',
        marginBottom: 'calc(0.45rem * var(--surah-scale, 1))',
      }}
    >
      {/* Archival Surah Cartouche */}
      <div
        className="relative flex items-center justify-between px-3.5 sm:px-5 border-y border-[#D9CEB8] mono:border-neutral-300 dark:border-[#363129] bg-[#F5EFE2]/75 mono:bg-neutral-100/80 dark:bg-[#23201B]/80"
        style={{
          paddingTop: 'calc(0.32rem * var(--surah-scale, 1))',
          paddingBottom: 'calc(0.32rem * var(--surah-scale, 1))',
        }}
      >
        {/* Right: Surah number inside Quranic medallion + revelation type */}
        <div className="flex items-center gap-2 shrink-0">
          <QuranMedallion
            number={surah.number}
            variant="surah"
            className="text-[#8A6A3B] mono:text-neutral-700 dark:text-[#C4A46D]"
            title={`رقم السورة ${toArabicDigits(surah.number)}`}
          />
          <span className="hidden sm:inline text-[11px] font-medium text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] whitespace-nowrap">
            {surah.revelationType}
          </span>
        </div>

        {/* Center ornate Surah title inside Quranic brackets */}
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="font-quran text-[#8A6A3B] mono:text-neutral-600 dark:text-[#C4A46D] leading-none"
            style={{ fontSize: 'calc(1.25rem * var(--surah-scale, 1))' }}
          >
            ﴿
          </span>
          <h2
            className="font-surah font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0] tracking-normal leading-tight"
            style={{ fontSize: 'calc(1.25rem * var(--surah-scale, 1))' }}
          >
            {surah.name}
          </h2>
          <span
            aria-hidden="true"
            className="font-quran text-[#8A6A3B] mono:text-neutral-600 dark:text-[#C4A46D] leading-none"
            style={{ fontSize: 'calc(1.25rem * var(--surah-scale, 1))' }}
          >
            ﴾
          </span>
        </div>

        {/* Left: Ayah count */}
        <span className="text-[11px] font-medium text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484] tabular-nums whitespace-nowrap shrink-0">
          {toArabicDigits(surah.ayahCount)} آية
        </span>
      </div>

      {/* Bismillah */}
      {showBismillah && (
        <p
          className="font-quran text-center text-[#3E3931] mono:text-neutral-800 dark:text-[#CFC7B8] tracking-normal leading-snug"
          style={{
            fontSize: 'calc(1.2rem * var(--surah-scale, 1))',
            marginTop: 'calc(0.45rem * var(--surah-scale, 1))',
            marginBottom: 'calc(0.15rem * var(--surah-scale, 1))',
          }}
        >
          بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
        </p>
      )}
    </div>
  );
};
