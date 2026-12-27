/** فوق الدفتر: قائمة القارئ، ثم كل إعداد بأيقونة لحاله، ثم قائمة توزيع القرّاء (الثلاثة بأيقوناتها ومعانيها) */
import React, { useEffect, useRef, useState } from 'react';
import { BookX, ChevronDown, Play, Repeat, Volume2, X } from 'lucide-react';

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
    <svg viewBox="0 0 33 32" width="15" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

/** مستطيل بارتفاع ٢٠ تنزل منه خياراته، ويُطوى بالاختيار أو بالضغط خارجه */
function Drop({ label, children }: { label: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, [open]);
  return (
    <div ref={box} dir="rtl" className="relative flex-1 min-w-0 font-alexandria" style={{ fontSize: 10 }}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}
        className="w-full h-5 px-1.5 flex items-center justify-between gap-1 rounded bg-black text-white cursor-pointer">
        <span className="min-w-0 truncate">{label}</span>
        <ChevronDown className={`w-3 h-3 shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="aan-index absolute top-[22px] inset-x-0 max-h-[220px] overflow-y-auto overscroll-contain rounded bg-black text-white shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

const row = (key: string, text: string, onClick: () => void, icon: React.ReactNode, on?: boolean, disabled?: boolean) => (
  <button key={key} type="button" aria-pressed={on} onClick={onClick} disabled={disabled} title={text}
    className={`w-full h-5 px-1.5 flex items-center gap-1.5 text-right cursor-pointer disabled:opacity-30 active:text-[#C79A4B] ${on ? 'text-[#C79A4B]' : ''}`}>
    {icon && <span aria-hidden="true" className="w-5 shrink-0 grid place-items-center">{icon}</span>}
    <span className="min-w-0 truncate">{text}</span>
  </button>
);

export const ReciterDrop: React.FC<{ reciters: { id: string; nameAr: string }[]; selected: string; onPick: (id: string) => void }> = ({ reciters, selected, onPick }) => (
  <Drop label={reciters.find((r) => r.id === selected)?.nameAr ?? 'القارئ'}>
    {(close) => reciters.map((r) => row(r.id, r.nameAr, () => { onPick(r.id); close(); }, null, r.id === selected))}
  </Drop>
);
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
  const icon = 'w-3 h-3';
  const btn = (label: string, onClick: () => void, child: React.ReactNode, on?: boolean, disabled?: boolean) => (
    <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} disabled={disabled}
      className={`w-5 h-5 shrink-0 rounded bg-black grid place-items-center cursor-pointer disabled:opacity-30 active:text-[#C79A4B] ${on ? 'text-[#C79A4B]' : 'text-white'}`}>
      {child}
    </button>
  );
  const modes: { id: Rotation; label: string; art: React.ReactNode }[] = [
    { id: '', label: 'قارئ واحد لكل الصفحات', art: <Voices cards="all" mics={1} /> },
    { id: 'card', label: 'قارئ لكل صفحة', art: <Voices cards="page" mics={2} /> },
    { id: 'rep', label: 'قارئ لكل كرّة', art: <Voices cards="rep" mics={2} /> },
  ];
  const mode = modes.find((m) => m.id === rotation);
  return (
    <>
      <div className="flex gap-1 shrink-0">
        {audio && <>
          {btn(playing ? 'إيقاف' : 'بدء', onStart, playing ? <X className={icon} strokeWidth={2.5} /> : <Play className={`${icon} fill-current`} />)}
          {btn('تكرار مستمر', onLoop, <Repeat className={icon} />, looped)}
          {btn('صوت القارئ', onReciter, <Volume2 className={icon} />)}
          {btn('عدد التكرار', onReps, <span className="font-alexandria font-bold tabular-nums" style={{ fontSize: 11 }}>{reps === undefined ? '–' : toAr(reps)}</span>, undefined, reps === undefined)}
        </>}
        {btn('إغلاق الدفتر', onClose, <BookX className={icon} />)}
      </div>
      {audio && (
        <Drop label={mode?.label ?? 'توزيع القرّاء'}>
          {(close) => modes.map((m) => row(m.id || 'all', m.label, () => { onRotation(m.id); close(); }, m.art, m.id === rotation))}
        </Drop>
      )}
    </>
  );
};
