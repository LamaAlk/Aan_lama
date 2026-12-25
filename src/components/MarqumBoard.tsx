import React, { useEffect, useRef, useState } from 'react';
import { AppState } from '../types';
import { computeKhatmahAnalytics } from '../utils/khatmahAnalytics';
import { DayPlanPanel } from './DayPlanPanel';
import { MarqumFlowFiles } from './MarqumFlowFiles';
import { QuranBookFan } from './QuranBookFan';

/* لوحة مرقوم على تصميم لمى — تُرسم بمقاس التصميم (1616) وتصغَّر لعرض الشاشة */
const WIDTH = 1616;
const TOP_H = 600, CHART_H = 406, TIMES_W = 645, TIMES_H = 520;
const DEFAULT_GOAL = 40;
const PART_STARTS = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
const DAY_NAMES = ['الأحد', 'الأثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_COLORS = ['#41b3e8', '#2e9e5b', '#d4a017', '#e06020', '#8e5bd0', '#d43f6a', '#3f51b5'];
const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

/* بيانات توضيحية لشهر نوفمبر (بطلب لمى) — للعرض فقط ولا تُحفظ في بياناتها */
const MOCK_PAGES = [32,41,38,45,40,52,29,36,40,48,55,43,37,25,40,46,61,50,39,33,40,44,57,35,42,40,51,28,47,40];
const MOCK_MONTH = MOCK_PAGES.map((value, i) => ({ label: `11/${i + 1}`, value }));
/* آخر أسبوع ٢٤–٣٠ نوفمبر: [رقم اليوم في الأسبوع، قراءات: (ساعة الانتهاء، الدقائق)] */
const MOCK_WEEK: [number, [number, number][]][] = [
  [2, [[5.5, 55], [13, 30], [21.5, 75]]],
  [3, [[6, 40], [16.5, 25], [22, 95]]],
  [4, [[4.75, 70], [14, 20], [20, 50]]],
  [5, [[7, 35], [17.5, 60], [23.5, 110]]],
  [6, [[5, 120], [10.5, 45], [19, 80]]],
  [0, [[6.5, 50], [15, 35], [21, 65]]],
  [1, [[5.25, 60], [12.5, 15], [22.75, 85]]],
];
const MockTag = () => <span className="text-[13px] text-[#999]">بيانات توضيحية</span>;

/* أخضر للمساوي، ذهبي للأعلى، وبرتقالي إلى أحمر للأقل */
function dotColor(v: number, goal: number): string {
  const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')})`;
  const t = Math.min(1, Math.abs(v - goal) / (goal * 0.5));
  return v >= goal ? mix([46, 158, 91], [212, 160, 23], t) : mix([46, 158, 91], [217, 58, 40], t);
}

const LineChart: React.FC<{ width: number; points: { label: string; value: number }[]; goal: number; extra?: number }> = ({ width, points, goal, extra = 0 }) => {
  const top = Math.ceil(Math.max(70, goal, ...points.map((p) => p.value)) / 10) * 10;
  const left = 58, right = width - 34, bottom = 298 + extra, head = 22;
  const y = (v: number) => bottom - (v / top) * (bottom - head);
  const step = (right - left) / points.length;
  const x = (i: number) => left + step * (i + 0.5);
  const ticks = Array.from({ length: 8 }, (_, i) => Math.round((top / 7) * i));
  return (
    <svg viewBox={`0 0 ${width} ${356 + extra}`} className="block w-full" direction="ltr">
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

const TimesChart: React.FC = () => {
  const C = 205, R = 195;
  return (
    <svg viewBox="0 0 410 410" className="block" style={{ width: 420 }} direction="ltr">
      <rect x="4" y="4" width="402" height="402" fill="none" stroke="#062330" strokeWidth="2" />
      {/* حلقة داكنة لكل ساعة، وبينها ثلاث حلقات فاتحة لكل ربع ساعة */}
      {Array.from({ length: 8 }, (_, i) => i + 1).map((q) => (
        <circle key={q} cx={C} cy={C} r={(R * q) / 8} fill="none" stroke={q % 4 ? '#d6d6d6' : '#062330'} strokeWidth={q % 4 ? 1.2 : 2} />
      ))}
      <path d={`M${C} 10V${C - 14}M${C} ${C + 18}V400M10 ${C}H${C - 14}M${C + 14} ${C}H400`} stroke="#555" strokeWidth="1.5" />
      <g fontSize="19" fill="#111">
        <text x={C} y={C + 7} textAnchor="middle">0</text>
        <text x={C + 6} y="26">12 PM</text><text x={C + 6} y="392">12 AM</text>
        <text x="398" y={C - 8} textAnchor="end">6 PM</text><text x="12" y={C + 22}>6 AM</text>
        <text x="8" y="22">2h</text><text x="402" y="22" textAnchor="end">2h</text>
        <text x="8" y="402">2h</text><text x="402" y="402" textAnchor="end">2h</text>
      </g>
      {MOCK_WEEK.map(([day, list]) => list.map(([end, min]) => {
        const angle = ((end - 12) / 24) * 2 * Math.PI;
        const radius = Math.min(1, min / 120) * R;
        return (
          <circle key={`${day}-${end}`} cx={C + radius * Math.sin(angle)} cy={C - radius * Math.cos(angle)} r="6" fill={DAY_COLORS[day]}>
            <title>{`${DAY_NAMES[day]} · ${min} دقيقة`}</title>
          </circle>
        );
      }))}
    </svg>
  );
};

/* الجوال: كل بطاقة تحتفظ بأبعادها وتأخذ عرض الشاشة كاملاً */
const Fit: React.FC<{ w: number; h: number; children: React.ReactNode }> = ({ w, h, children }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = ref.current!;
    const measure = () => { if (el.clientWidth) setScale(el.clientWidth / w); };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={ref} className="relative w-full shrink-0 overflow-hidden bg-white text-[#222]" style={{ height: h * scale }} data-zoom-skip="">
      <div dir="rtl" className="absolute top-0 right-0" style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: '100% 0' }}>
        {children}
      </div>
    </div>
  );
};

export const MarqumBoard: React.FC<{ state: AppState; onUpdateState: (u: (prev: AppState) => AppState) => void }> = ({ state, onUpdateState }) => {
  const khatmah = computeKhatmahAnalytics(state);
  const done = khatmah.donePagesCount;
  const goal = state.dailyPagesGoal || DEFAULT_GOAL;
  const pct = (n: number) => ((n * 100) / 604).toFixed(1);

  /* الجوال: تصميمها كما هو (عمود يُمرَّر). اللابتوب والآيباد: نفس البطاقات بنفس نسبها، مرتبة في شاشة واحدة */
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const box = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ wide: true, scale: 0.5, side: 513, gap: 20, x: 0, height: 0, extra: 0 });
  useEffect(() => {
    if (phone) return;
    const b = box.current!, i = inner.current!;
    const measure = () => {
      const w = b.clientWidth, h = b.clientHeight;
      if (!w || !h) return;
      if (w < h) {
        const scale = w / WIDTH;
        const next = { wide: false, scale, side: TIMES_W, gap: 10 / scale, x: 0, height: i.offsetHeight * scale, extra: 0 };
        setView((v) => (v.wide === next.wide && Math.abs(v.scale - scale) < 0.001 && Math.abs(v.height - next.height) < 1 ? v : next));
        return;
      }
      const gap = Math.round(10 / (h / (TOP_H + CHART_H + 20)));
      const tall = TOP_H + gap + CHART_H;
      const side = Math.round(Math.min(800, Math.max(420, (tall * w) / h - WIDTH - gap)));
      const full = WIDTH + gap + side;
      const scale = Math.min(w / full, h / tall);
      // ما يزيد من ارتفاع الشاشة يذهب للرسمين حتى لا يبقى فراغ أسفل اللوحة
      const extra = Math.max(0, Math.floor(h / scale - tall));
      const next = { wide: true, scale, side, gap, x: (w - full * scale) / 2, height: h, extra };
      setView((v) => (v.wide && Math.abs(v.scale - scale) < 0.001 && v.side === side && v.extra === extra && Math.abs(v.x - next.x) < 1 ? v : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    ro.observe(i);
    measure();
    return () => ro.disconnect();
  }, [phone]);

  const card = 'bg-white text-[#222] relative';
  const partsGrid = (
        <div className="flex-1 grid grid-cols-7 grid-rows-5 gap-1.5 min-h-0">
          {PART_STARTS.map((start: number, k: number) => {
            const length = (k === 29 ? 605 : PART_STARTS[k + 1]) - start;
            const fill = (100 * Math.max(0, Math.min(length, done - start + 1))) / length;
            return (
              <div key={start} className="grid place-items-center text-[17px]"
                style={{ color: fill >= 60 ? '#fff' : '#666', background: fill ? `linear-gradient(to left, #46bd5f ${fill}%, #f2f2f2 ${fill}%)` : '#f2f2f2' }}>
                {k + 1}
              </div>
            );
          })}
        </div>
  );
  const progressBar = (
    <>
        <div className="flex justify-between text-[15px] mb-1">
          <span className="font-bold text-[#1d7a3f]">{pct(done)}%</span>
          <span className="text-[#666]">{pct(604 - done)}%</span>
        </div>
        <div className="h-[9px] rounded-full bg-[#f2f2f2] overflow-hidden flex">
          <div className="h-full bg-[#3fd05a] rounded-full" style={{ width: `${(done * 100) / 604}%` }} />
        </div>
        <div className="flex justify-between text-[15px] mt-1">
          <span className="font-bold text-[#1d7a3f]">ص{done}</span>
          <span className="text-[#666]">ص{604 - done}</span>
        </div>
    </>
  );
  /* أعلى الأجزاء = أعلى الكتاب، وآخر الجدول = أسفل الكتاب، وشريط النسبة مع سطر المفتاح */
  const topCard = (
    <div className={`${card} overflow-hidden shrink-0`} style={{ height: TOP_H }}>
      <div className="absolute w-[760px]" style={{ left: 240, top: -22 }} data-zoom-skip="">
        <QuranBookFan completedPages={done} />
      </div>
      <div className="absolute w-[446px] flex flex-col" style={{ right: 140, top: 101, height: 363 }}>
        <div className="text-[22px] leading-[30px] text-[#666] mb-2 shrink-0">الأجزاء</div>
        {partsGrid}
      </div>
      <div className="absolute w-[446px] leading-[20px]" style={{ right: 140, bottom: 50 }}>
        {progressBar}
      </div>
    </div>
  );
  const monthHead = (
              <div className="flex items-center justify-between flex-wrap gap-x-3 px-9 text-[18px]">
                <span className="font-bold">معدل القراءة الشهري <MockTag /></span>
                {[['#2e9e5b', 'يساوي الهدف'], ['#d94f28', 'أقل من الهدف'], ['#d4a017', 'أعلى من الهدف']].map(([c, t]) => (
                  <span key={t} className="flex items-center gap-2 text-[#555]"><i className="w-4 h-4 rounded-full" style={{ background: c }} />{t}</span>
                ))}
              </div>
  );
  const weekHead = (
              <div className="flex items-center justify-between px-6 text-[18px]">
                <span className="font-bold">معدل القراءة الأسبوعي <MockTag /></span>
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
  );
  const chartCards = (
          <div className="flex shrink-0" style={{ height: CHART_H + view.extra, gap: view.gap }}>
            <div className={`${card} flex-[956] min-w-0 pt-3 overflow-hidden`} data-zoom-skip="">
              {monthHead}
              <LineChart width={956} points={MOCK_MONTH} extra={view.extra} goal={goal} />
            </div>
            <div className={`${card} flex-[645] min-w-0 pt-3 overflow-hidden`} data-zoom-skip="">
              {weekHead}
              <LineChart width={645} points={MOCK_MONTH.slice(-7)} extra={view.extra} goal={goal} />
            </div>
          </div>
  );
  const timesInner = (
            <div className={`${card} p-3`} style={{ width: TIMES_W, height: TIMES_H }}>
              <div className="text-[18px] font-bold">معدلات الأوقات الزمنية <MockTag /></div>
              <div className="flex items-center justify-center gap-10 mt-4">
                <ul className="space-y-[24px] text-[17px] text-[#333]">
                  {DAY_NAMES.map((d, i) => (
                    <li key={d} className="flex items-center gap-2"><i className="w-3 h-3 rounded-full" style={{ background: DAY_COLORS[i] }} />{d}</li>
                  ))}
                </ul>
                <TimesChart />
              </div>
            </div>
  );
  const sideScale = view.side / TIMES_W;
  const timesCard = (
    <div className="shrink-0 overflow-hidden" style={{ width: view.side, height: TIMES_H * sideScale }}>
      <div style={{ transform: `scale(${sideScale})`, transformOrigin: 'top right' }} className="w-fit">
        {timesInner}
      </div>
    </div>
  );
  const plan = <div className="flex-1 min-w-0 min-h-0 flex [&>*]:!w-full [&>*]:!pt-0"><DayPlanPanel state={state} onUpdateState={onUpdateState} /></div>;
  const flows = <MarqumFlowFiles state={state} khatmah={khatmah} />;

  if (phone) {
    return (
      <div className="mq-phone flex-1 min-h-0 overflow-y-auto overflow-x-hidden mt-[52px] px-[10px] pb-[10px] flex flex-col gap-[10px]">
        <Fit w={760} h={520}>
          <div className="absolute w-[760px] left-0" style={{ top: -55 }}><QuranBookFan completedPages={done} /></div>
        </Fit>
        <Fit w={486} h={470}>
          <div className="px-5 pt-4">
            <div className="text-[22px] leading-[30px] text-[#666] mb-2">الأجزاء</div>
            <div className="h-[320px] flex flex-col">{partsGrid}</div>
            <div className="mt-6 leading-[20px]">{progressBar}</div>
          </div>
        </Fit>
        <Fit w={560} h={460}>
          <div className="pt-3">{monthHead}<LineChart width={560} points={MOCK_MONTH} goal={goal} /></div>
        </Fit>
        <Fit w={560} h={430}>
          <div className="pt-3">{weekHead}<LineChart width={560} points={MOCK_MONTH.slice(-7)} goal={goal} /></div>
        </Fit>
        <Fit w={TIMES_W} h={TIMES_H}>{timesInner}</Fit>
        <div className="bg-white shrink-0 p-3" data-zoom-skip="">{flows}</div>
        <div className="bg-white shrink-0 p-2 h-[520px] flex" data-zoom-skip="">{plan}</div>
      </div>
    );
  }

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
            <div className="flex flex-col shrink-0" style={{ width: view.side, height: TOP_H + view.gap + CHART_H + view.extra, gap: view.gap }}>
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
