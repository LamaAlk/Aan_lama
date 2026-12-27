/** أزرار الذاكرة الصوتية على الغلاف يسار الدفتر المفتوح، عمودًا واحدًا، وأولها البدء */
import React from 'react';
import { BookX, Play, Repeat, Volume2, X } from 'lucide-react';

export type Rotation = 'ayah' | 'rep' | 'card' | '';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** أيقونات القرّاء كما رسمتها لمى: بطاقات مكدسة وفي أسفل يمينها مايك أو مايكان */
const CARDS = {
  /* ثلاث بطاقات: كل الصفحات */
  all: ['M2 17V5a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3', 'M5.5 20.5v-12a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3', 'M16 29h-4a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v1'],
  /* بطاقتان: لكل صفحة */
  page: ['M2 19V5a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3', 'M11 27H9a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3v3'],
  /* بطاقة واحدة: لكل كرّة */
  rep: ['M11 27H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h15a3 3 0 0 1 3 3v5'],
};
function Voices({ cards, mics }: { cards: keyof typeof CARDS; mics: 1 | 2 }) {
  return (
    <svg viewBox="0 0 33 32" width="19" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {CARDS[cards].map((d) => <path key={d} d={d} />)}
      {(mics === 1 ? [25] : [18.5, 28]).map((x) => (
        <g key={x}>
          <rect x={x - 2.7} y="14" width="5.4" height="11" rx="2.7" fill="currentColor" stroke="none" />
          <path d={`M${x - 4.2} 21.5a4.2 5 0 0 0 8.4 0M${x} 26.8V30M${x - 2.2} 30h4.4`} strokeWidth="1.4" />
        </g>
      ))}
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
  /** فارغ: قارئ واحد */
  onRotation: (mode: Rotation) => void;
  looped: boolean;
  onLoop: () => void;
  onClose: () => void;
}> = ({ audio, playing, onStart, reps, onReps, onReciter, rotation, onRotation, looped, onLoop, onClose }) => {
  const btn = (label: string, onClick: () => void, child: React.ReactNode, on?: boolean, disabled?: boolean) => (
    <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} disabled={disabled}
      className={`w-6 h-6 shrink-0 grid place-items-center cursor-pointer disabled:opacity-30 active:text-[#C79A4B] ${on ? 'text-[#C79A4B]' : ''}`}>
      {child}
    </button>
  );
  return (
    <div className="flex flex-col items-center gap-[17px]">
      {audio && <>
        {btn(playing ? 'إيقاف' : 'بدء', onStart, playing ? <X className="w-4 h-4" strokeWidth={2.5} /> : <Play className="w-3.5 h-3.5 fill-current" />)}
        {btn('تكرار مستمر', onLoop, <Repeat className="w-3.5 h-3.5" />, looped)}
        {btn('صوت القارئ', onReciter, <Volume2 className="w-3.5 h-3.5" />)}
        {/* ٢٠ بكسل، خط، ٢٠ بكسل (الفراغ بين الأزرار ١٧ منها) */}
        <span aria-hidden="true" className="w-6 h-px shrink-0 bg-current opacity-40 my-[3px]" />
        {btn('قارئ واحد لكل الصفحات', () => onRotation(''), <Voices cards="all" mics={1} />, rotation === '')}
        {btn('قارئ لكل صفحة', () => onRotation('card'), <Voices cards="page" mics={2} />, rotation === 'card')}
        {btn('قارئ لكل كرّة', () => onRotation('rep'), <Voices cards="rep" mics={2} />, rotation === 'rep')}
        {btn('عدد التكرار', onReps, <span className="w-4 h-4 rounded-full grid place-items-center bg-current/15 font-alexandria font-bold tabular-nums" style={{ fontSize: 10 }}>{reps === undefined ? '–' : toAr(reps)}</span>, undefined, reps === undefined)}
      </>}
      {btn('إغلاق الدفتر', onClose, <BookX className="w-3.5 h-3.5" />)}
    </div>
  );
};
