/** عداد الاستغفار (رسمة لمى) على الغلاف تحت الفهرس: الزر الكبير يعدّ وعليه عدد التكرار، والشاشة تغيّر العدد، واليسار يتراجع، واليمين يصفّر */
import React from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import type { AyahFlowItem } from '../../types';
import { todayKey } from '../../utils/flowProgress';
import { tapsToday } from './FlowCardParts';

/** شرائح الأرقام: أعلى، يمين أعلى، يمين أسفل، أسفل، يسار أسفل، يسار أعلى، وسط */
const SEG = ['M3 0H21', 'M24 3V27', 'M24 33V57', 'M3 60H21', 'M0 33V57', 'M0 3V27', 'M3 30H21'];
const ON = ['012345', '12', '01643', '01623', '5612', '05623', '054326', '012', '0123456', '012356'];

export const TallyCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void; onReps: () => void; width?: number }> = ({ item, onChange, onReps, width = 66 }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const set = (v: number) => onChange({ tapped: { day: todayKey(), n: v }, doneOn: v >= reps ? todayKey() : undefined });
  const digits = String(n).padStart(6, ' ').slice(-6).split('');
  const at = (x: number, y: number, r: number): React.CSSProperties => ({ left: `${((x - r - 16) / 372) * 100}%`, top: `${((y - r) / 476) * 100}%`, width: `${((2 * r) / 372) * 100}%`, aspectRatio: '1' });
  const hit = 'absolute rounded-full cursor-pointer select-none active:bg-black/15';
  return (
    <div dir="ltr" data-rep-popover="true" className="relative shrink-0 select-none" style={{ width, aspectRatio: '372 / 476' }}>
      <svg aria-hidden="true" viewBox="16 0 372 476" className="absolute inset-0 w-full h-full">
        <path d="M200 8C300 8 358 32 372 95C385 160 383 232 364 295C352 332 353 350 346 386C334 445 280 468 201 468C122 468 68 445 56 386C49 350 50 332 38 295C19 232 17 160 30 95C44 32 100 8 200 8Z" fill="#462b26" stroke="#b08b80" strokeWidth="13" />
        <rect x="97" y="93" width="207" height="85" rx="9" fill="#dcd3cc" />
        <g fill="none" strokeWidth="6.5">
          {digits.map((d, i) => (
            <g key={i} transform={`translate(${113 + i * 30} 105)`}>
              {(ON[Number(d === ' ' ? 0 : d)]).split('').map((s) => <path key={s} d={SEG[Number(s)]} stroke={d === ' ' ? 'rgba(70,43,38,.09)' : full ? '#2F6F6A' : '#462b26'} />)}
            </g>
          ))}
        </g>
        <circle cx="108" cy="243" r="29" fill="#a2918e" />
        <circle cx="293" cy="243" r="29" fill="#a2918e" />
        <circle cx="200" cy="335" r="73" fill="#dcd3cc" />
        <text x="200" y="338" textAnchor="middle" dominantBaseline="central" fill="#462b26" fontSize="62" fontWeight="700" className="font-alexandria">{String(reps).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])}</text>
        <RotateCcw x="90" y="225" width="36" height="36" color="#462b26" strokeWidth={3} />
        <RefreshCw x="275" y="225" width="36" height="36" color="#462b26" strokeWidth={3} />
      </svg>
      <button type="button" aria-label={`عدد التكرار ${reps}، اضغط لتغييره`} title="عدد التكرار" className="absolute rounded cursor-pointer active:bg-black/15" style={{ left: '21%', top: '19%', width: '58%', height: '19%' }} onClick={onReps} />
      <button type="button" aria-label="تراجع واحدة" className={hit} style={at(108, 243, 40)} onClick={() => set(Math.max(0, n - 1))} />
      <button type="button" aria-label="تصفير العداد" className={hit} style={at(293, 243, 40)} onClick={() => set(0)} />
      <button type="button" aria-label={`عد التكرار: ${n} من ${reps}`} className={hit} style={{ ...at(200, 335, 80), touchAction: 'manipulation' }} onClick={() => set(Math.min(reps, n + 1))} />
    </div>
  );
};
