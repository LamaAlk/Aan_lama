/** نمط «أربع نقاط»: فوق الهيكل كله من بعيد (١٠٠ أو ١٠٠٠)، وتحته كتلة واحدة تُبنى بالنقر:
 *  تسع ضغطات تظهر في كل واحدة نقطة فجأة في خانة عشوائية حتى يكتمل الشكل، والعاشرة تختم الكتلة وتفتح التالية. */
import React from 'react';

export type DotsRange = 100 | 1000;

const toAr = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

/** ترتيب ظهور الخانات التسع في الكتلة b: عشوائي لكل كتلة، وثابت مع إعادة الرسم */
const order = (b: number) => {
  const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  let seed = (b + 1) * 2654435761 % 4294967296;
  for (let i = 8; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return slots;
};

const Dot: React.FC<{ black: boolean; r: number; line: number }> = ({ black, r, line }) => (
  <circle r={r} fill={black ? 'currentColor' : '#fff'} stroke="currentColor" strokeWidth={line} />
);

function Overview({ range, pos, count }: { range: DotsRange; pos: number; count: number }) {
  const cols = range === 100 ? 5 : 10, blocks = range / 10, rows = blocks / cols;
  const done = pos === 0 && count > 0;
  const sealed = done ? blocks : Math.floor(pos / 10), step = done ? 0 : pos % 10;
  return (
    <svg viewBox={`0 0 ${cols * 3} ${rows * 3}`} className="w-full h-full" aria-hidden="true">
      {Array.from({ length: blocks }, (_, b) => {
        const row = Math.floor(b / cols), k = b % cols, fromRight = row % 2 === 0 ? k : cols - 1 - k;
        const x = (cols - 1 - fromRight) * 3, y = row * 3, active = !done && b === sealed;
        const on = b < sealed ? 9 : active ? step : 0;
        const lit = new Set(order(Math.floor(count / 10)).slice(0, on));
        if (on === 9) for (let i = 0; i < 9; i++) lit.add(i);
        return (
          <g key={b} transform={`translate(${x} ${y})`}>
            {active && <rect width="3" height="3" rx="0.5" fill="currentColor" opacity="0.14" />}
            {Array.from({ length: 9 }, (_, i) => (
              <g key={i} transform={`translate(${(i % 3) + 0.5} ${Math.floor(i / 3) + 0.5})`}>
                {lit.has(i) ? <Dot black={b % 2 === 0} r={0.38} line={0.08} /> : <circle r="0.1" fill="currentColor" opacity="0.25" />}
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export const MisbahaDots: React.FC<{ count: number; range: DotsRange; title: string; onTap: () => void }> = ({ count, range, title, onTap }) => {
  const pos = count % range;
  const block = Math.floor(count / 10), step = count % 10;
  const shown = pos === 0 && count > 0 ? range : pos;
  return (
    <button type="button" onClick={onTap} aria-label={`تسبيح: ${shown} من ${range}`}
      className="w-full flex-1 min-h-0 flex flex-col items-center gap-2 cursor-pointer select-none touch-manipulation focus:outline-none">
      <div className="w-full max-w-[420px] min-h-0 flex-[2]"><Overview range={range} pos={pos} count={count} /></div>
      <div className="w-full max-w-[200px] min-h-0 flex-[3]">
        <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
          {/* النقطة تظهر فجأة بلا حركة */}
          {order(block).slice(0, step).map((slot) => (
            <g key={`${block}-${slot}`} transform={`translate(${8 + (slot % 3) * 16} ${8 + Math.floor(slot / 3) * 16})`}>
              <Dot black={block % 2 === 0} r={6.6} line={0.8} />
            </g>
          ))}
        </svg>
      </div>
      <p dir="rtl" className="shrink-0 max-w-full truncate text-sm font-bold">{title} <span className="tabular-nums">{toAr(shown)} / {toAr(range)}</span></p>
    </button>
  );
};

export type MisbahaPattern = 'tree' | 'circle' | 'four';

/** أربع نقاط جنب بعض */
const FourIcon = () => (
  <svg viewBox="0 0 26 8" width="26" height="8" fill="currentColor" aria-hidden="true">
    {[3, 9.7, 16.4, 23].map((x) => <circle key={x} cx={x} cy="4" r="2.8" />)}
  </svg>
);

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; value: T; onPick: (v: T) => void; options: { id: T; name: string; art?: React.ReactNode }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center justify-center gap-1">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} aria-label={o.name} title={o.name} onClick={() => onPick(o.id)}
            className={`h-7 px-2.5 flex items-center gap-1 rounded-md text-xs whitespace-nowrap cursor-pointer ${on ? 'bg-black text-white dark:bg-white dark:text-black font-bold' : 'bg-black/5 dark:bg-white/10'}`}>
            {on && <span aria-hidden="true">✓</span>}
            {o.art ?? o.name}
          </button>
        );
      })}
    </div>
  );
}

/** الشريط العلوي: طريقة التسبيح، ثم نمطه، ومع «أربع نقاط» مداه */
export const MisbahaBar: React.FC<{
  voice: boolean; onVoice: (on: boolean) => void;
  pattern: MisbahaPattern; onPattern: (p: MisbahaPattern) => void;
  range: DotsRange; onRange: (r: DotsRange) => void;
}> = ({ voice, onVoice, pattern, onPattern, range, onRange }) => (
  <div dir="rtl" className="relative z-20 shrink-0 w-full flex flex-col items-center gap-1 px-2 pt-2.5 md:pt-[56px] font-alexandria">
    <Choice label="طريقة التسبيح" value={voice ? 'voice' : 'tap'} onPick={(v) => onVoice(v === 'voice')}
      options={[{ id: 'tap', name: 'التسبيح بالنقر' }, { id: 'voice', name: 'التسبيح بالصوت' }]} />
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <Choice label="نمط التسبيح" value={pattern} onPick={onPattern}
        options={[{ id: 'tree', name: 'شجرة' }, { id: 'circle', name: 'دائرة' }, { id: 'four', name: 'أربع نقاط', art: <FourIcon /> }]} />
      {pattern === 'four' && (
        <Choice label="المدى" value={range} onPick={onRange} options={[{ id: 100, name: '١٠٠' }, { id: 1000, name: '١٠٠٠' }]} />
      )}
    </div>
  </div>
);
