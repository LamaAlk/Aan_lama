/** صف الخيارات الموحد في كل أقسام كليم: خلفية رمادية وخانات بيضاء في صف واحد لا ينكسر، وما زاد يدخل في القوائم. */
import React, { useEffect, useState } from 'react';
import { SURAHS } from '../data/surahs';

export type Passage = { surah: number; from: number; to: number };

export const option = 'h-9 min-w-0 rounded-md bg-white dark:bg-[#23201B] text-[12px] text-[#1C1917] dark:text-[#F2ECE0] px-1 sm:px-1.5 cursor-pointer';
/** الخانة التي تأخذ باقي العرض على الجوال */
export const wideOption = `${option} flex-1 sm:flex-none sm:max-w-[190px]`;
export const optionIcon = 'shrink-0 w-4 h-4 sm:ms-2 text-[#5F6562] dark:text-[#A39A8B]';

export const OptionsRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div data-options className="shrink-0 flex items-center justify-center gap-1 sm:gap-2">{children}</div>
);

/** سطر اسم القسم تحت الخيارات */
export const OptionsTitle: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <div className="relative shrink-0 flex items-center justify-center gap-1.5">
    <h1 className="text-[10.5px] font-bold leading-5">{title}</h1>
    {children}
  </div>
);

const AyahField: React.FC<{ label: string; min: number; max: number; value: number; onChange: (n: number) => void }> = ({ label, min, max, value, onChange }) => {
  /** ما يُكتب في الخانة قبل اعتماده */
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  return (
    <input type="number" inputMode="numeric" aria-label={label} title={label} min={min} max={max} value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= min && n <= max && n !== value) onChange(n);
      }}
      onBlur={() => {
        const n = Math.min(max, Math.max(min, Math.round(Number(draft)) || value));
        setDraft(String(n));
        if (n !== value) onChange(n);
      }}
      className={`${option} shrink-0 w-9 sm:w-12 text-center tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`} />
  );
};

/** السورة، من وإلى */
export const PassageFields: React.FC<{ passage: Passage; onChange: (p: Passage) => void }> = ({ passage, onChange }) => {
  const count = (SURAHS.find((s) => s.number === passage.surah) ?? SURAHS[0]).ayahCount;
  return (
    <>
      <select aria-label="السورة" title="السورة" value={passage.surah}
        onChange={(e) => {
          const n = Number(e.target.value);
          onChange({ surah: n, from: 1, to: (SURAHS.find((s) => s.number === n) ?? SURAHS[0]).ayahCount });
        }}
        className={`${option} shrink-0 w-[72px] sm:w-[92px]`}>
        {SURAHS.map((s) => <option key={s.number} value={s.number}>{s.name.replace(/^سورة\s+/, '')}</option>)}
      </select>
      <AyahField label="من آية" min={1} max={count} value={passage.from} onChange={(n) => onChange({ ...passage, from: n, to: Math.max(n, passage.to) })} />
      <span className="shrink-0 text-[11px] text-[#767B78]">إلى</span>
      <AyahField label="إلى آية" min={passage.from} max={count} value={passage.to} onChange={(n) => onChange({ ...passage, to: n })} />
    </>
  );
};
