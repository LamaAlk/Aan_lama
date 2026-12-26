/** الشريط الجلدي بجانب الدفتر المفتوح: أزرار الذاكرة الصوتية تحت بعض */
import React from 'react';
import { BookX, Pause, Play, Repeat, Volume2 } from 'lucide-react';

export type Rotation = 'ayah' | 'rep' | 'card' | '';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** مايك أو مايكان فوق بطاقة أو بطاقتين */
function Voices({ mics, cards }: { mics: 1 | 2; cards: 1 | 2 }) {
  const mic = (x: number) => (
    <g key={x} transform={`translate(${x} 0)`}>
      <rect x="-2.3" y="1.5" width="4.6" height="8" rx="2.3" />
      <path d="M-4.6 7.2a4.6 4.6 0 0 0 9.2 0M0 11.8V14" />
    </g>
  );
  return (
    <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {mics === 1 ? mic(14) : [mic(8), mic(20)]}
      {cards === 1
        ? <rect x="7" y="17.5" width="14" height="9" rx="2" />
        : <><rect x="2" y="17.5" width="11" height="9" rx="2" /><rect x="15" y="17.5" width="11" height="9" rx="2" /></>}
    </svg>
  );
}

export const FlowStrap: React.FC<{
  /** في الدفتر ما يُتلى */
  audio: boolean;
  playing: boolean;
  onStart: () => void;
  /** تكرار البطاقة المفتوحة؛ بلا رقم إن لم يكن فيها ما يُتلى */
  reps?: number;
  onReps: () => void;
  onReciter: () => void;
  rotation: Rotation;
  onRotation: (mode: 'ayah' | 'rep' | 'card') => void;
  looped: boolean;
  onLoop: () => void;
  onClose: () => void;
}> = ({ audio, playing, onStart, reps, onReps, onReciter, rotation, onRotation, looped, onLoop, onClose }) => {
  const btn = (label: string, onClick: () => void, child: React.ReactNode, on?: boolean, disabled?: boolean) => (
    <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} disabled={disabled}
      className={`w-9 h-9 shrink-0 rounded-full grid place-items-center cursor-pointer disabled:opacity-30 ${on ? 'bg-white/90 text-[#1B1A18]' : 'hover:bg-white/15'}`}>
      {child}
    </button>
  );
  return (
    <div className="h-full flex flex-col items-center justify-center gap-1">
      {audio && <>
        {btn(playing ? 'إيقاف' : 'بدء', onStart, playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />)}
        {btn('عدد التكرار', onReps, <span className="w-6 h-6 rounded-full grid place-items-center bg-current/15 font-alexandria font-bold tabular-nums" style={{ fontSize: 12 }}>{reps === undefined ? '–' : toAr(reps)}</span>, undefined, reps === undefined)}
        {btn('صوت القارئ', onReciter, <Volume2 className="w-5 h-5" />)}
        {btn('صوت لكل آية', () => onRotation('ayah'), <Voices mics={1} cards={1} />, rotation === 'ayah')}
        {btn('قارئ مختلف كل كرّة', () => onRotation('rep'), <Voices mics={2} cards={1} />, rotation === 'rep')}
        {btn('قارئ مختلف لكل بطاقة', () => onRotation('card'), <Voices mics={2} cards={2} />, rotation === 'card')}
        {btn('تكرار مستمر', onLoop, <Repeat className="w-5 h-5" />, looped)}
      </>}
      {btn('إغلاق الدفتر', onClose, <BookX className="w-5 h-5" />)}
    </div>
  );
};
