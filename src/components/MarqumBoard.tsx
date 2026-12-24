import React, { useEffect, useRef, useState } from 'react';
import { AppState } from '../types';
import { computeKhatmahAnalytics, getPagesReadInSession } from '../utils/khatmahAnalytics';
import { localDateString } from '../utils/quranLog';
import { DayPlanPanel } from './DayPlanPanel';
import { MarqumFlowFiles } from './MarqumFlowFiles';
import { QuranBookFan } from './QuranBookFan';

/* لوحة مرقوم على تصميم لمى — تُرسم بمقاس التصميم (1616) وتصغَّر لعرض الشاشة */
const WIDTH = 1616;
const TOP_H = 750, CHART_H = 406, TIMES_W = 645, TIMES_H = 520;
const DEFAULT_GOAL = 40;
const PART_STARTS = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
const DAY_NAMES = ['الأحد', 'الأثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_COLORS = ['#41b3e8', '#2e9e5b', '#d4a017', '#e06020', '#8e5bd0', '#d43f6a', '#3f51b5'];
const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

const lastDays = (n: number) => Array.from({ length: n }, (_, i) => {
  const d = new Date();
  d.setDate(d.getDate() - (n - 1 - i));
  return d;
});

function pagesOn(state: AppState, day: string): number {
  const pages = new Set<number>();
  (state.sessions || []).forEach((s) => { if (s.date === day) getPagesReadInSession(s).forEach((p) => pages.add(p)); });
  Object.entries(state.logs || {}).forEach(([p, l]) => {
    if (l?.timestamp && localDateString(new Date(l.timestamp)) === day) pages.add(Number(p));
  });
  return pages.size;
}

/* أطول ثلاث قراءات في اليوم: وقت الانتهاء ومدتها بالثواني */
function readingsOn(state: AppState, day: string): { end: number; sec: number }[] {
  let list = (state.sessions || [])
    .filter((s) => s.type === 'quran' && s.date === day && s.durationSeconds > 0)
    .map((s) => ({ end: s.endTime, sec: s.durationSeconds }));
  if (!list.length) {
    // من سجل الصفحات: صفحات متتابعة بينها أقل من ١٠ دقائق تُعد قراءة واحدة
    Object.values(state.logs || {})
      .filter((l) => l?.timestamp && localDateString(new Date(l.timestamp)) === day)
      .sort((a, b) => a.timestamp - b.timestamp)
      .forEach((l) => {
        const last = list[list.length - 1];
        const sec = l.dur || 0;
        if (last && l.timestamp - sec * 1000 - last.end < 600000) { last.end = l.timestamp; last.sec += sec; }
        else list.push({ end: l.timestamp, sec });
      });
  }
  return list.filter((r) => r.sec > 0).sort((a, b) => b.sec - a.sec).slice(0, 3);
}

/* أخضر للمساوي، ذهبي للأعلى، وبرتقالي إلى أحمر للأقل */
function dotColor(v: number, goal: number): string {
  const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')})`;
  const t = Math.min(1, Math.abs(v - goal) / (goal * 0.5));
  return v >= goal ? mix([46, 158, 91], [212, 160, 23], t) : mix([46, 158, 91], [217, 58, 40], t);
}

const LineChart: React.FC<{ width: number; points: { label: string; value: number }[]; goal: number }> = ({ width, points, goal }) => {
  const top = Math.ceil(Math.max(70, goal, ...points.map((p) => p.value)) / 10) * 10;
  const left = 58, right = width - 34, bottom = 298, head = 22;
  const y = (v: number) => bottom - (v / top) * (bottom - head);
  const step = (right - left) / points.length;
  const x = (i: number) => left + step * (i + 0.5);
  const ticks = Array.from({ length: 8 }, (_, i) => Math.round((top / 7) * i));
  return (
    <svg viewBox={`0 0 ${width} 356`} className="block w-full" direction="ltr">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke="#eeeeee" strokeWidth="2" />
          <text x={left - 14} y={y(t) + 5} textAnchor="end" fontSize="15" fill="#666">{t}</text>
        </g>
      ))}
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="#cfcfcf" strokeWidth="1.5" />
      <line x1={x(0)} x2={x(points.length - 1)} y1={y(goal)} y2={y(goal)} stroke="#2e9e5b" strokeWidth="2" strokeDasharray="8 7" />
      <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} fill="none" stroke="#c4c4c4" strokeWidth="2" />
      {points.map((p, i) => (
        <g key={p.label}>
          <circle cx={x(i)} cy={y(p.value)} r={points.length > 10 ? 6 : 8} fill={dotColor(p.value, goal)} stroke="#fff" strokeWidth="1.5" />
          <line x1={left + step * i} x2={left + step * i} y1={bottom} y2={bottom + 6} stroke="#cfcfcf" />
          <text transform={`translate(${x(i) + 6} ${bottom + 24}) rotate(-45)`} textAnchor="end" fontSize="14" fill="#666">{p.label}</text>
        </g>
      ))}
    </svg>
  );
};

const TimesChart: React.FC<{ state: AppState }> = ({ state }) => {
  const today = new Date();
  const week = Array.from({ length: today.getDay() + 1 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - today.getDay() + i);
    return d;
  });
  const C = 205, R = 195;
  return (
    <svg viewBox="0 0 410 410" className="block" style={{ width: 420 }} direction="ltr">
      <rect x="4" y="4" width="402" height="402" fill="none" stroke="#062330" strokeWidth="2" />
      {[R, R * 0.7, R * 0.51].map((r) => <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="#062330" strokeWidth="2" />)}
      <path d={`M${C} 10V${C - 14}M${C} ${C + 18}V400M10 ${C}H${C - 14}M${C + 14} ${C}H400`} stroke="#555" strokeWidth="1.5" />
      <g fontSize="19" fill="#111">
        <text x={C} y={C + 7} textAnchor="middle">0</text>
        <text x={C + 6} y="26">12 PM</text><text x={C + 6} y="392">12 AM</text>
        <text x="398" y={C - 8} textAnchor="end">6 PM</text><text x="12" y={C + 22}>6 AM</text>
        <text x="8" y="22">2h</text><text x="402" y="22" textAnchor="end">2h</text>
        <text x="8" y="402">2h</text><text x="402" y="402" textAnchor="end">2h</text>
      </g>
      {week.map((d) => readingsOn(state, localDateString(d)).map((r, i) => {
        const end = new Date(r.end);
        const angle = ((end.getHours() + end.getMinutes() / 60 - 12) / 24) * 2 * Math.PI;
        const radius = Math.min(1, r.sec / 7200) * R;
        return (
          <circle key={`${d.getDay()}-${i}`} cx={C + radius * Math.sin(angle)} cy={C - radius * Math.cos(angle)} r="6" fill={DAY_COLORS[d.getDay()]}>
            <title>{`${DAY_NAMES[d.getDay()]} · ${Math.round(r.sec / 60)} دقيقة`}</title>
          </circle>
        );
      }))}
    </svg>
  );
};

export const MarqumBoard: React.FC<{ state: AppState; onUpdateState: (u: (prev: AppState) => AppState) => void }> = ({ state, onUpdateState }) => {
  const khatmah = computeKhatmahAnalytics(state);
  const done = khatmah.donePagesCount;
  const goal = state.dailyPagesGoal || DEFAULT_GOAL;
  const series = (n: number) => lastDays(n).map((d) => ({
    label: `${ar(d.getMonth() + 1)}/${ar(d.getDate())}`,
    value: pagesOn(state, localDateString(d)),
  }));
  const pct = (n: number) => ((n * 100) / 604).toFixed(1);

  /* الجوال: تصميمها كما هو (عمود يُمرَّر). اللابتوب والآيباد: نفس البطاقات بنفس نسبها، مرتبة في شاشة واحدة */
  const box = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ wide: true, scale: 0.5, side: 513, gap: 20, x: 0, height: 0 });
  useEffect(() => {
    const b = box.current!, i = inner.current!;
    const measure = () => {
      const w = b.clientWidth, h = b.clientHeight;
      if (!w || !h) return;
      if (window.innerWidth < 768 || w < h) {
        const scale = w / WIDTH;
        const next = { wide: false, scale, side: TIMES_W, gap: 10 / scale, x: 0, height: i.offsetHeight * scale };
        setView((v) => (v.wide === next.wide && Math.abs(v.scale - scale) < 0.001 && Math.abs(v.height - next.height) < 1 ? v : next));
        return;
      }
      const gap = Math.round(10 / (h / (TOP_H + CHART_H + 20)));
      const tall = TOP_H + gap + CHART_H;
      const side = Math.round(Math.min(800, Math.max(420, (tall * w) / h - WIDTH - gap)));
      const full = WIDTH + gap + side;
      const scale = Math.min(w / full, h / tall);
      const next = { wide: true, scale, side, gap, x: (w - full * scale) / 2, height: tall * scale };
      setView((v) => (v.wide && Math.abs(v.scale - scale) < 0.001 && v.side === side && Math.abs(v.x - next.x) < 1 ? v : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    ro.observe(i);
    measure();
    return () => ro.disconnect();
  }, []);

  const card = 'bg-white text-[#222] relative';
  const topCard = (
          <div className={`${card} flex items-center gap-8 px-[30px] overflow-hidden`} style={{ height: TOP_H }}>
            <div className="w-[446px] shrink-0 mr-[120px]">
              <div className="text-[22px] text-[#666] mb-3">الأجزاء</div>
              <div className="grid grid-cols-7 gap-1.5">
                {PART_STARTS.map((start: number, k: number) => {
                  const length = (k === 29 ? 605 : PART_STARTS[k + 1]) - start;
                  const fill = (100 * Math.max(0, Math.min(length, done - start + 1))) / length;
                  return (
                    <div key={start} className="h-[68px] grid place-items-center text-[17px]"
                      style={{ color: fill >= 60 ? '#fff' : '#666', background: fill ? `linear-gradient(to left, #46bd5f ${fill}%, #f2f2f2 ${fill}%)` : '#f2f2f2' }}>
                      {k + 1}
                    </div>
                  );
                })}
              </div>
              <div className="mt-[90px] flex justify-between text-[15px] mb-1.5">
                <span className="font-bold text-[#1d7a3f]">{pct(done)}%</span>
                <span className="text-[#666]">{pct(604 - done)}%</span>
              </div>
              <div className="h-[9px] rounded-full bg-[#f2f2f2] overflow-hidden flex">
                <div className="h-full bg-[#3fd05a] rounded-full" style={{ width: `${(done * 100) / 604}%` }} />
              </div>
              <div className="flex justify-between text-[15px] mt-1.5">
                <span className="font-bold text-[#1d7a3f]">ص{done}</span>
                <span className="text-[#666]">ص{604 - done}</span>
              </div>
            </div>
            <div className="w-[760px] shrink-0 mx-auto" data-zoom-skip="">
              <QuranBookFan completedPages={done} />
            </div>
          </div>
  );
  const chartCards = (
          <div className="flex shrink-0" style={{ height: CHART_H, gap: view.gap }}>
            <div className={`${card} flex-[956] min-w-0 pt-3 overflow-hidden`} data-zoom-skip="">
              <div className="flex items-center justify-between px-9 text-[18px]">
                <span className="font-bold">معدل القراءة الشهري</span>
                {[['#2e9e5b', 'يساوي الهدف'], ['#d94f28', 'أقل من الهدف'], ['#d4a017', 'أعلى من الهدف']].map(([c, t]) => (
                  <span key={t} className="flex items-center gap-2 text-[#555]"><i className="w-4 h-4 rounded-full" style={{ background: c }} />{t}</span>
                ))}
              </div>
              <LineChart width={956} points={series(30)} goal={goal} />
            </div>
            <div className={`${card} flex-[645] min-w-0 pt-3 overflow-hidden`} data-zoom-skip="">
              <div className="flex items-center justify-between px-6 text-[18px]">
                <span className="font-bold">معدل القراءة الأسبوعي</span>
                <label className="flex items-center gap-2">
                  <span>الهدف اليومي</span>
                  <span className="text-[15px]">ص</span>
                  <input type="number" inputMode="numeric" min={1} max={604} value={state.dailyPagesGoal ?? DEFAULT_GOAL}
                    onChange={(e) => {
                      const n = Math.min(604, Math.max(0, Math.round(Number(e.target.value) || 0)));
                      onUpdateState((prev) => ({ ...prev, dailyPagesGoal: n || undefined }));
                    }}
                    className="w-[68px] h-9 bg-[#f4f4f4] rounded-md text-center text-[24px]" />
                </label>
              </div>
              <LineChart width={645} points={series(7)} goal={goal} />
            </div>
          </div>
  );
  const sideScale = view.side / TIMES_W;
  const timesCard = (
    <div className="shrink-0 overflow-hidden" style={{ width: view.side, height: TIMES_H * sideScale }}>
      <div style={{ transform: `scale(${sideScale})`, transformOrigin: 'top right' }} className="w-fit">
            <div className={`${card} p-3`} style={{ width: TIMES_W, height: TIMES_H }}>
              <div className="text-[18px] font-bold">معدلات الأوقات الزمنية</div>
              <div className="flex items-center justify-center gap-10 mt-4">
                <ul className="space-y-[24px] text-[17px] text-[#333]">
                  {DAY_NAMES.map((d, i) => (
                    <li key={d} className="flex items-center gap-2"><i className="w-3 h-3 rounded-full" style={{ background: DAY_COLORS[i] }} />{d}</li>
                  ))}
                </ul>
                <TimesChart state={state} />
              </div>
            </div>
      </div>
    </div>
  );
  const plan = <div className="flex-1 min-w-0 min-h-0 flex [&>*]:!w-full [&>*]:!pt-0"><DayPlanPanel state={state} onUpdateState={onUpdateState} /></div>;
  const flows = <MarqumFlowFiles state={state} khatmah={khatmah} />;

  return (
    <div ref={box} className={`flex-1 min-h-0 relative mt-[52px] mx-[10px] mb-[10px] ${view.wide ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden'}`}>
      <div className="relative w-full overflow-hidden" style={{ height: view.wide ? '100%' : view.height }}>
        <div ref={inner} dir="rtl" className="absolute top-0 flex"
          style={{ left: view.x, width: view.wide ? WIDTH + view.gap + view.side : WIDTH, gap: view.gap, flexDirection: view.wide ? 'row' : 'column', transform: `scale(${view.scale})`, transformOrigin: '0 0' }}>
          <div className="flex flex-col shrink-0" style={{ width: WIDTH, gap: view.gap }}>
            {topCard}
            {chartCards}
          </div>
          {view.wide ? (
            <div className="flex flex-col shrink-0" style={{ width: view.side, height: TOP_H + view.gap + CHART_H, gap: view.gap }}>
              {timesCard}
              <div className={`${card} flex-1 min-h-0 flex flex-col gap-3 p-3 overflow-hidden`} data-zoom-skip="">
                <div className="max-h-[45%] overflow-y-auto shrink-0">{flows}</div>
                {plan}
              </div>
            </div>
          ) : (
            <div className="flex shrink-0" style={{ height: TIMES_H, gap: view.gap }}>
              {timesCard}
              <div className={`${card} flex-1 min-w-0 flex gap-3 p-3 overflow-hidden`} data-zoom-skip="">
                <div className="w-[320px] shrink-0 overflow-y-auto">{flows}</div>
                {plan}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
