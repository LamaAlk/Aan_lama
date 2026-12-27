/** صف الخيارات الموحد في كل أقسام كليم: خلفية رمادية وخانات بيضاء في صف واحد لا ينكسر، وما زاد يدخل في القوائم. */
import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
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

/** السورة، ومن وإلى في أول سطر داخل قائمتها. وextra سطر إضافي تحتهما (القارئ) */
export const PassageFields: React.FC<{ passage: Passage; onChange: (p: Passage) => void; extra?: React.ReactNode }> = ({ passage, onChange, extra }) => {
  const surah = SURAHS.find((s) => s.number === passage.surah) ?? SURAHS[0];
  const count = surah.ayahCount;
  /** مكان القائمة تحت زرها، وnull وهي مغلقة */
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  return (
    <>
      <button type="button" aria-label="السورة والآيات" title="السورة والآيات" aria-haspopup="dialog" aria-expanded={!!at}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ top: r.bottom + 4, left: Math.max(8, Math.min(window.innerWidth - 228, r.right - 220)) });
        }}
        className={`${option} shrink-0 flex items-center gap-1`}>
        {surah.name.replace(/^سورة\s+/, '')}
        <ChevronDown aria-hidden="true" className="w-3.5 h-3.5" />
      </button>
      {at && (
        <div className="fixed inset-0 z-[70]" onClick={(e) => { e.stopPropagation(); setAt(null); }}>
          <div dir="rtl" role="dialog" aria-label="السورة والآيات" onClick={(e) => e.stopPropagation()} style={at}
            className="absolute w-[220px] max-h-[65%] flex flex-col rounded-md bg-[#F1F1F1] dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] shadow-2xl p-1.5 gap-1.5">
            <div className="shrink-0 flex items-center justify-center gap-1.5 text-[11px]">
              <span className="text-[#767B78]">من</span>
              <AyahField label="من آية" min={1} max={count} value={passage.from} onChange={(n) => onChange({ ...passage, from: n, to: Math.max(n, passage.to) })} />
              <span className="text-[#767B78]">إلى</span>
              <AyahField label="إلى آية" min={passage.from} max={count} value={passage.to} onChange={(n) => onChange({ ...passage, to: n })} />
            </div>
            {extra}
            <div role="listbox" aria-label="السورة" className="min-h-0 overflow-y-auto rounded-md bg-white dark:bg-[#23201B]">
              {SURAHS.map((s) => (
                <button key={s.number} type="button" role="option" aria-selected={s.number === passage.surah}
                  ref={s.number === passage.surah ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                  onClick={() => onChange({ surah: s.number, from: 1, to: s.ayahCount })}
                  className={`block w-full text-right px-3 py-1.5 text-[13px] cursor-pointer ${s.number === passage.surah ? 'bg-[#2F6F6A] text-white' : ''}`}>
                  {s.name.replace(/^سورة\s+/, '')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
