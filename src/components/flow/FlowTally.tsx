/** عداد الاستغفار على الغلاف تحت الفهرس: مربع رمادي متدرج؛ فوقه شاشة بيضاء وعلى جانبيها التراجع والإعادة، وتحتها زر العدّ الذهبي الكبير وعليه عدد التكرار */
import React from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import type { AyahFlowItem } from '../../types';
import { todayKey } from '../../utils/flowProgress';
import { tapsToday } from './FlowCardParts';

/** شرائح الأرقام: أعلى، يمين أعلى، يمين أسفل، أسفل، يسار أسفل، يسار أعلى، وسط */
const SEG = ['M3 0H21', 'M24 3V27', 'M24 33V57', 'M3 60H21', 'M0 33V57', 'M0 3V27', 'M3 30H21'];
const ON = ['012345', '12', '01643', '01623', '5612', '05623', '054326', '012', '0123456', '012356'];

export const TallyCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void; onReps: () => void; width?: number }> = ({ item, onChange, onReps, width = 100 }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const set = (v: number) => onChange({ tapped: { day: todayKey(), n: v }, doneOn: v >= reps ? todayKey() : undefined });
  const digits = String(n).split('');
  const ar = (v: number) => String(v).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  const hit = 'absolute cursor-pointer select-none active:bg-black/15';
  /** موضع زر على الرسمة (مربع ١٠٠×١٠٠) */
  const at = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, borderRadius: 6 });
  return (
    <div dir="ltr" data-rep-popover="true" className="relative shrink-0 select-none" style={{ width, aspectRatio: '1' }}>
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="aan-tally" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d9d9d9" />
            <stop offset="1" stopColor="#6e6e6e" />
          </linearGradient>
        </defs>
        <rect width="100" height="100" rx="8" fill="url(#aan-tally)" />
        <rect x="23" y="7" width="54" height="32" rx="4" fill="#fff" />
        {/* الرقم وحده، أسود وفي وسط الشاشة */}
        <g fill="none" stroke={full ? '#2F6F6A' : '#000'} strokeWidth="6.5" transform={`translate(${50 - (digits.length * 30 - 6) * 0.165} 12.6) scale(.33)`}>
          {digits.map((d, i) => (
            <g key={i} transform={`translate(${i * 30} 0)`}>
              {ON[Number(d)].split('').map((s) => <path key={s} d={SEG[Number(s)]} />)}
            </g>
          ))}
        </g>
        <RotateCcw x="5" y="16" width="14" height="14" color="#000" strokeWidth={2.6} />
        <RefreshCw x="81" y="16" width="14" height="14" color="#000" strokeWidth={2.6} />
        <rect x="9" y="45" width="82" height="48" rx="8" fill="#8a7a4e" />
        <text x="50" y="70" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="24" fontWeight="700" className="font-alexandria">{ar(reps)}</text>
      </svg>
      <button type="button" aria-label={`عدد التكرار ${reps}، اضغط لتغييره`} title="عدد التكرار" className={hit} style={at(23, 7, 54, 32)} onClick={onReps} />
      <button type="button" aria-label="تراجع واحدة" className={hit} style={at(2, 7, 20, 32)} onClick={() => set(Math.max(0, n - 1))} />
      <button type="button" aria-label="تصفير العداد" className={hit} style={at(78, 7, 20, 32)} onClick={() => set(0)} />
      <button type="button" aria-label={`عد التكرار: ${n} من ${reps}`} className={hit} style={{ ...at(9, 45, 82, 48), touchAction: 'manipulation' }} onClick={() => set(Math.min(reps, n + 1))} />
    </div>
  );
};
