/**
 * السبحة تحت الفهرس: مجسم مشدود عليه الجلد، بشاشة غائرة بلون الجلد نفسه مثل الفهرس وزر مثل الوسادة.
 * لكل جلد صورته المصيّرة (الأسود والبني والأبيض)، ولبقية الألوان صورة ضوء وظل شفافة تأخذ لون الغلاف.
 */
import React from 'react';
import type { AyahFlowItem } from '../../types';
import { todayKey } from '../../utils/flowProgress';
import black from '../../assets/flow/tally-black.webp';
import blackDown from '../../assets/flow/tally-black-down.webp';
import blackIcons from '../../assets/flow/tally-black-icons.webp';
import brown from '../../assets/flow/tally-brown.webp';
import brownDown from '../../assets/flow/tally-brown-down.webp';
import brownIcons from '../../assets/flow/tally-brown-icons.webp';
import white from '../../assets/flow/tally-white.webp';
import whiteDown from '../../assets/flow/tally-white-down.webp';
import whiteIcons from '../../assets/flow/tally-white-icons.webp';
import neutral from '../../assets/flow/tally-neutral.webp';
import neutralDown from '../../assets/flow/tally-neutral-down.webp';
import neutralIcons from '../../assets/flow/tally-neutral-icons.webp';
import { tapsToday } from './FlowCardParts';
import { LEATHER_BLACK, LEATHER_BROWN, LEATHER_WHITE } from './FlowLeather';
import { inkOn } from './FlowLayers';
import './flow-tally.css';

const SKIN: Record<string, [string, string, string]> = { [LEATHER_BLACK]: [black, blackDown, blackIcons], [LEATHER_BROWN]: [brown, brownDown, brownIcons], [LEATHER_WHITE]: [white, whiteDown, whiteIcons] };

/** شرائح الأرقام في مستطيل ١٠×١٨، أطرافها مدببة: أعلى، يمين أعلى، يمين أسفل، أسفل، يسار أسفل، يسار أعلى، وسط */
const flat = (y: number) => `1.15,${y} 2.1,${y - 0.95} 7.9,${y - 0.95} 8.85,${y} 7.9,${y + 0.95} 2.1,${y + 0.95}`;
const tall = (x: number, y: number) => `${x},${y + 1.15} ${x + 0.95},${y + 2.1} ${x + 0.95},${y + 6.9} ${x},${y + 7.85} ${x - 0.95},${y + 6.9} ${x - 0.95},${y + 2.1}`;
const SEG = [flat(0.95), tall(9.05, 0), tall(9.05, 9), flat(17.05), tall(0.95, 9), tall(0.95, 0), flat(9)];
const ON = ['012345', '12', '01643', '01623', '5612', '05623', '054326', '012', '0123456', '012356'];

export const TallyCounter: React.FC<{ item: AyahFlowItem; onChange: (patch: Partial<AyahFlowItem>) => void; onReps: () => void; width?: number; color?: string }> = ({ item, onChange, onReps, width = 100, color = '' }) => {
  const reps = item.repetitions || 1, n = tapsToday(item), full = n >= reps;
  const set = (v: number) => onChange({ tapped: { day: todayKey(), n: v }, doneOn: v >= reps ? todayKey() : undefined });
  const digits = String(n).split(''), [up, down, icons] = SKIN[color] ?? [neutral, neutralDown, neutralIcons];
  /** الشاشة بلون الجلد: على الفاتح أرقام غامقة */
  const dark = inkOn(color) !== '#f3efe7';
  const k = digits.length > 3 ? 0.62 : 0.76, step = 12.6;
  /** العدد المطلوب صغيرًا في زاوية الشاشة */
  const goal = String(reps).split(''), gk = 0.37;
  const draw = (list: string[]) => list.map((d, i) => (
    <g key={i} transform={`translate(${i * step} 0)`}>
      {ON[Number(d)].split('').map((s) => <polygon key={s} points={SEG[Number(s)]} />)}
    </g>
  ));
  /** موضع زر على الرسمة (مربع ١٠٠×١٠٠) */
  const at = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });
  return (
    <div dir="ltr" data-rep-popover="true" className="aan-tally relative shrink-0 select-none" style={{ width, aspectRatio: '1' }}>
      <img src={up} alt="" draggable={false} className="aan-tally-map" />
      <img src={down} alt="" draggable={false} className="aan-tally-down" />
      <span aria-hidden="true" className="aan-tally-icon aan-tally-undo" style={{ backgroundImage: `url(${icons})` }} />
      <span aria-hidden="true" className="aan-tally-icon aan-tally-zero" style={{ backgroundImage: `url(${icons})` }} />
      <svg aria-hidden="true" viewBox="0 0 100 100" className={`aan-tally-lit absolute inset-0 w-full h-full ${dark ? 'aan-tally-ink' : ''} ${full ? 'aan-tally-full' : ''}`}>
        <g transform={`translate(${50 - ((digits.length - 1) * step + 10) * k * 0.5} ${23.2 - 9 * k}) scale(${k})`}>
          {draw(digits)}
        </g>
        <g className="aan-tally-goal" transform={`translate(${69 - ((goal.length - 1) * step + 10) * gk} ${32.3}) scale(${gk})`}>
          {draw(goal)}
        </g>
      </svg>
      <button type="button" aria-label={`عدد التكرار ${reps}، اضغط لتغييره`} title={`عدد التكرار ${reps}`} className="aan-tally-hit" style={at(29, 12.5, 42, 28)} onClick={onReps} />
      <button type="button" aria-label="تراجع واحدة" title="تراجع واحدة" className="aan-tally-hit" style={at(3, 10, 25.5, 33)} onClick={() => set(Math.max(0, n - 1))} />
      <button type="button" aria-label="تصفير العداد" title="تصفير العداد" className="aan-tally-hit" style={at(71.5, 10, 25.5, 33)} onClick={() => set(0)} />
      <button type="button" aria-label={`عد التكرار: ${n} من ${reps}`} className="aan-tally-hit aan-tally-tap" style={at(9.5, 47, 81, 43.5)} onClick={() => set(Math.min(reps, n + 1))} />
    </div>
  );
};
