/** عداد الاستغفار (رسمة لمى) على الغلاف تحت الفهرس: مربع رسمي: زر الوسط يعدّ وعليه عدد التكرار، والشاشة تغيّر العدد، واليسار يتراجع، واليمين يصفّر */
import React from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import type { AyahFlowItem } from '../../types';
import { todayKey } from '../../utils/flowProgress';
import { tapsToday } from './FlowCardParts';

/** شرائح الأرقام: أعلى، يمين أعلى، يمين أسفل، أسفل، يسار أسفل، يسار أعلى، وسط */
const SEG = ['M3 0H21', 'M24 3V27', 'M24 33V57', 'M3 60H21', 'M0 33V57', 'M0 3V27', 'M3 30H21'];
const ON = ['012345', '12', '01643', '01623', '5612', '05623', '054326', '012', '0123456', '012356'];

export const TallyCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void; onReps: () => void; width?: number }> = ({ item, onChange, onReps, width = 80 }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const set = (v: number) => onChange({ tapped: { day: todayKey(), n: v }, doneOn: v >= reps ? todayKey() : undefined });
  const digits = String(n).padStart(6, ' ').slice(-6).split('');
  const ar = (v: number) => String(v).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  const hit = 'absolute cursor-pointer select-none active:bg-black/15';
  /** موضع زر على الرسمة (مربع ١٠٠×١٠٠) */
  const at = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, borderRadius: 4 });
  return (
    <div dir="ltr" data-rep-popover="true" className="relative shrink-0 select-none" style={{ width, aspectRatio: '1' }}>
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
        <rect x="1" y="1" width="98" height="98" rx="7" fill="#462b26" stroke="#b08b80" strokeWidth="2" />
        <rect x="10" y="10" width="80" height="34" rx="3" fill="#dcd3cc" />
        <g fill="none" strokeWidth="6.5" transform="translate(17.5 16) scale(.37)">
          {digits.map((d, i) => (
            <g key={i} transform={`translate(${i * 30} 0)`}>
              {(ON[Number(d === ' ' ? 0 : d)]).split('').map((s) => <path key={s} d={SEG[Number(s)]} stroke={d === ' ' ? 'rgba(70,43,38,.09)' : full ? '#2F6F6A' : '#462b26'} />)}
            </g>
          ))}
        </g>
        <rect x="10" y="54" width="18" height="36" rx="3" fill="#a2918e" />
        <rect x="72" y="54" width="18" height="36" rx="3" fill="#a2918e" />
        <rect x="33" y="54" width="34" height="36" rx="3" fill="#dcd3cc" />
        <text x="50" y="73" textAnchor="middle" dominantBaseline="central" fill="#462b26" fontSize="21" fontWeight="700" className="font-alexandria">{ar(reps)}</text>
        <RotateCcw x="12.5" y="65.5" width="13" height="13" color="#462b26" strokeWidth={2.6} />
        <RefreshCw x="74.5" y="65.5" width="13" height="13" color="#462b26" strokeWidth={2.6} />
      </svg>
      <button type="button" aria-label={`عدد التكرار ${reps}، اضغط لتغييره`} title="عدد التكرار" className={hit} style={at(10, 10, 80, 34)} onClick={onReps} />
      <button type="button" aria-label="تراجع واحدة" className={hit} style={at(10, 54, 18, 36)} onClick={() => set(Math.max(0, n - 1))} />
      <button type="button" aria-label="تصفير العداد" className={hit} style={at(72, 54, 18, 36)} onClick={() => set(0)} />
      <button type="button" aria-label={`عد التكرار: ${n} من ${reps}`} className={hit} style={{ ...at(33, 54, 34, 36), touchAction: 'manipulation' }} onClick={() => set(Math.min(reps, n + 1))} />
    </div>
  );
};
