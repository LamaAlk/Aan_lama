/** نمط «أربع نقاط»: فوق الهيكل كله من بعيد (١٠٠ أو ١٠٠٠)، وتحته كتلة واحدة تُبنى بالنقر:
 *  تسع ضغطات ترفع كل واحدة نقطة من الوسط إلى خانتها، والعاشرة تختم الكتلة وتفتح التالية.
 *  القواعد ثابتة فيلتقطها الذهن من غير سؤال: اللون يتبادل كتلةً كتلة (الفرز والنمط)، والخانات تمتلئ
 *  بمسار واحد طوال المئة (الاتجاه)، والهيكل البعيد يسير صفًّا يمينًا ثم صفًّا يسارًا (التنبؤ). */
import React from 'react';

export type DotsRange = 100 | 1000;

const toAr = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

/** ترتيب الخانات التسع: [عمود من اليمين، صف من الأعلى]؛ ومسار جديد كل مئة */
const PATHS: [number, number][][] = [
  [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]], // صفوف
  [[0, 2], [0, 1], [0, 0], [1, 2], [1, 1], [1, 0], [2, 2], [2, 1], [2, 0]], // رصّ فوق بعض
  [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1], [0, 2], [1, 2], [2, 2]], // متعرج
  [[1, 1], [1, 0], [0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0]], // دوران من الوسط
  [[0, 0], [1, 0], [0, 1], [2, 0], [1, 1], [0, 2], [2, 1], [1, 2], [2, 2]], // مائل
];

/** ١٨ موضعًا مبعثرًا في الوسط: تسعة لكتلة الآن وتسعة للتي بعدها (بالتناوب، فلا تتزاحم) */
const PILE = Array.from({ length: 18 }, (_, i) => {
  const k = (i * 7) % 18; // تبعثر ثابت
  return [14 + (k % 6) * 14.4 + ((k * 5) % 7) - 3, 12 + Math.floor(k / 6) * 15 + ((k * 11) % 9) - 4];
});

const Dot: React.FC<{ black: boolean; r: number; line: number }> = ({ black, r, line }) => (
  <circle r={r} fill={black ? 'currentColor' : '#fff'} stroke="currentColor" strokeWidth={line} />
);

function Overview({ range, pos, count }: { range: DotsRange; pos: number; count: number }) {
  const cols = range === 100 ? 5 : 10, blocks = range / 10, rows = blocks / cols;
  const done = pos === 0 && count > 0;
  const sealed = done ? blocks : Math.floor(pos / 10), step = done ? 0 : pos % 10;
  const path = PATHS[Math.floor((done ? count - 1 : count) / 100) % PATHS.length];
  return (
    <svg viewBox={`0 0 ${cols * 3} ${rows * 3}`} className="w-full h-full" aria-hidden="true">
      {Array.from({ length: blocks }, (_, b) => {
        const row = Math.floor(b / cols), k = b % cols, fromRight = row % 2 === 0 ? k : cols - 1 - k;
        const x = (cols - 1 - fromRight) * 3, y = row * 3, active = !done && b === sealed;
        const on = b < sealed ? 9 : active ? step : 0;
        const lit = new Set(path.slice(0, on).map(([c, r]) => r * 3 + (2 - c)));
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
  const path = PATHS[Math.floor(count / 100) % PATHS.length];
  const shown = pos === 0 && count > 0 ? range : pos;
  return (
    <button type="button" onClick={onTap} aria-label={`تسبيح: ${shown} من ${range}`}
      className="w-full flex-1 min-h-0 flex flex-col items-center gap-2 cursor-pointer select-none touch-manipulation focus:outline-none">
      <div className="w-full max-w-[420px] min-h-0 flex-[2]"><Overview range={range} pos={pos} count={count} /></div>
      <p dir="rtl" className="shrink-0 font-quran text-[17px] leading-8">فَقُلْتُ اسْتَغْفِرُوا رَبَّكُمْ إِنَّهُ كَانَ غَفَّارًا</p>
      <div className="w-full min-h-0 flex-[3]">
        <svg viewBox="0 0 100 112" className="w-full h-full overflow-visible" aria-hidden="true">
          {/* الخانات: أثر خفيف لمكان الكتلة */}
          {PATHS[0].map(([c, r]) => <circle key={`${c}${r}`} cx={65 - c * 15} cy={72 + r * 15} r="1.2" fill="currentColor" opacity="0.2" />)}
          {[block, block + 1].flatMap((b) => Array.from({ length: 9 }, (_, i) => {
            const placed = b === block && i < step;
            const [x, y] = placed ? [65 - path[i][0] * 15, 72 + path[i][1] * 15] : PILE[i * 2 + (b % 2)];
            return (
              <g key={`${b}-${i}`} style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform .35s ease' }}>
                <Dot black={b % 2 === 0} r={placed ? 6.2 : 4.4} line={0.8} />
              </g>
            );
          }))}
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
