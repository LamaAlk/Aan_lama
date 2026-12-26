/** عداد الاستغفار: مربع مرسوم بخطوط طباشير: المربع الكبير يعدّ، واليسار يتراجع واحدة، واليمين يصفّر */
import React, { useId } from 'react';
import type { AyahFlowItem } from '../../types';
import { todayKey } from '../../utils/flowProgress';
import { tapsToday } from './FlowCardParts';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const TallyCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void; width?: number }> = ({ item, onChange, width = 70 }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const set = (v: number) => onChange({ tapped: { day: todayKey(), n: v }, doneOn: v >= reps ? todayKey() : undefined });
  const chalk = `chalk${useId().replace(/:/g, '')}`;
  const ink = full ? '#2F6F6A' : '#33312e';
  const hit = 'absolute cursor-pointer select-none rounded active:bg-black/10';
  return (
    <div dir="ltr" data-rep-popover="true" className="relative shrink-0 select-none" style={{ width, height: width }}>
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 w-full h-full overflow-visible">
        <defs>
          {/* طباشير: حواف خشنة وحبيبات داخل الخط */}
          <filter id={chalk} x="-10%" y="-10%" width="120%" height="120%" filterUnits="userSpaceOnUse">
            <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="grain" />
            <feDisplacementMap in="SourceGraphic" in2="grain" scale="3.2" result="rough" />
            <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.4 2.55" result="holes" />
            <feComposite in="rough" in2="holes" operator="in" />
          </filter>
        </defs>
        <g filter={`url(#${chalk})`} fill="none" stroke={ink} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 5L95 4L96 95L4 96L5 4" />
          <path d="M14 14H86V42H14Z" strokeWidth="2.8" />
          <path d="M14 52H31V69H14ZM14 74H31V89H14Z" strokeWidth="2.6" />
          <path d="M39 51L87 52L86 89L38 88L39 50" />
          {/* تراجع ثم تصفير */}
          <path d="M26 58H18M21 55L18 58L21 61" strokeWidth="2.4" />
          <path d="M19 78L26 85M26 78L19 85" strokeWidth="2.4" />
          <path d="M55 70H70M62.5 62.5V77.5" />
        </g>
        <text x="50" y="29" textAnchor="middle" dominantBaseline="central" fill={ink} fontSize="21" fontWeight="700" className="font-alexandria" filter={`url(#${chalk})`}>{toAr(n)}</text>
      </svg>
      <button type="button" aria-label="تراجع واحدة" className={hit} style={{ left: '10%', top: '49%', width: '25%', height: '22%' }} onClick={() => set(Math.max(0, n - 1))} />
      <button type="button" aria-label="تصفير العداد" className={hit} style={{ left: '10%', top: '72%', width: '25%', height: '21%' }} onClick={() => set(0)} />
      <button type="button" aria-label={`عد التكرار: ${n} من ${reps}`} className={hit} style={{ left: '37%', top: '47%', width: '54%', height: '45%', touchAction: 'manipulation' }} onClick={() => set(Math.min(reps, n + 1))} />
    </div>
  );
};
