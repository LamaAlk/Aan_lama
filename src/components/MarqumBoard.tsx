import React, { useLayoutEffect, useRef, useState } from 'react';
import { AppState } from '../types';
import { computeKhatmahAnalytics, getPagesReadInSession } from '../utils/khatmahAnalytics';
import { PART_STARTS } from '../utils/khatmaSchedule';
import { localDateString } from '../utils/quranLog';
import { doingsByDay, MarqumCalendar } from './MarqumCalendar';
import { MarqumDhikr } from './MarqumDhikr';
import { MarqumKaleem } from './MarqumKaleem';
import { SectionIcon } from './RaqimNavPill';
import { MARQUM_TABS, setMarqumTab, useMarqumTab } from '../utils/marqumTab';
import { QuranBookFan } from './QuranBookFan';
import { ReadingTimePattern, type ReadingPoint } from './ReadingTimePattern';

/* لوحة مرقوم على تصميم لمى (1624 عرضًا). كل بطاقة بمقاسها في التصميم، وتُنقل كقطعة واحدة بين الجوال واللابتوب. */
const PAGE_W = 1624;
const TOP = { w: 1543, h: 704 }, CHARTS = { w: 620, h: 788 }, PATTERN = { w: 915, h: 788 }, CAL_H = 547;
type Point = { label: string; value: number };
const DEFAULT_GOAL = 40;
const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

/* صفحات كل يوم من آخر ٣٠ يومًا، وصفر لما لم يُسجَّل فيه شيء */
function monthOf(state: AppState): Point[] {
  const byDay = new Map<string, Set<number>>();
  (state.sessions || []).forEach((s) => getPagesReadInSession(s).forEach((p) => {
    if (!byDay.has(s.date)) byDay.set(s.date, new Set());
    byDay.get(s.date)!.add(p);
  }));
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 29 + i);
    return { label: `${ar(d.getMonth() + 1)}/${ar(d.getDate())}`, value: byDay.get(localDateString(d))?.size || 0 };
  });
}

/* أخضر للمساوي، ذهبي للأعلى، وبرتقالي إلى أحمر للأقل */
function dotColor(v: number, goal: number): string {
  const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')})`;
  const t = Math.min(1, Math.abs(v - goal) / (goal * 0.5));
  return v >= goal ? mix([46, 158, 91], [212, 160, 23], t) : mix([46, 158, 91], [217, 58, 40], t);
}

const Plot: React.FC<{ points: Point[]; goal: number; x0: number; x1: number; y70: number; y0: number; r: number; font: number }> = ({ points, goal, x0, x1, y70, y0, r, font }) => {
  // المحور من أقل قيمة مسجلة إلى أعلى قيمة مسجلة (مع خط الهدف)، بلا فراغ أسفل أو أعلى
  const all = [goal, ...points.map((p) => p.value)];
  const low = Math.min(...all), top = Math.max(...all, low + 1);
  const every = Math.max(1, Math.ceil((top - low) / 60)) * 10;
  const ticks = [low, ...Array.from({ length: Math.ceil(top / every) + 1 }, (_, i) => i * every).filter((t) => t - low > every * 0.35 && top - t > every * 0.35), top];
  const y = (v: number) => y0 - ((v - low) / (top - low)) * (y0 - y70);
  const step = (x1 - x0) / points.length;
  const x = (i: number) => x0 + step * (i + 0.5);
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke={t === low ? '#c4c4c4' : '#e6e6e6'} strokeWidth="1.5" />
          <text x={x0 - 12} y={y(t) + 5} textAnchor="end" fontSize="14" fill="#555">{t}</text>
        </g>
      ))}
      <line x1={x(0)} x2={x(points.length - 1)} y1={y(goal)} y2={y(goal)} stroke="#2e9e5b" strokeWidth="2" strokeDasharray="7 5" />
      <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} fill="none" stroke="#bdbdbd" strokeWidth="1.6" />
      {points.map((p, i) => (
        <g key={p.label}>
          <circle cx={x(i)} cy={y(p.value)} r={r} fill={dotColor(p.value, goal)} stroke="#fff" strokeWidth="1"><title>{`${p.label} · ${p.value} صفحة`}</title></circle>
          <line x1={x0 + step * i} x2={x0 + step * i} y1={y0} y2={y0 + 5} stroke="#c4c4c4" />
          <text transform={`translate(${x(i)} ${y0 + (r > 6 ? 24 : 21)}) rotate(-45)`} textAnchor="middle" fontSize={font} fill="#555">{p.label}</text>
        </g>
      ))}
    </g>
  );
};

/* حلّ أبعاد اللوحة بحيث تملأ الشاشة دون تمرير: ارتفاع التقويم وحده يتغير، وبقية البطاقات بنسبها */
type Box = { x: number; y: number; k: number };
type View = { w: number; h: number; s: number; x: number; calH: number; charts: Box; pattern: Box; cal: { x: number; y: number }; calW: number; top: { x: number; y: number } };
function solve(w: number, h: number): View {
  if (w < h) {
    const g = (10 * TOP.w) / w, k = (TOP.w - g) / (CHARTS.w + PATTERN.w), low = CHARTS.h * k;
    const used = TOP.h + low + g * 2;
    const calH = Math.max(CAL_H * 0.7, (TOP.w * h) / w - used);
    const s = Math.min(w / TOP.w, h / (used + calH));
    return { w: TOP.w, h: used + calH, s, x: (w - TOP.w * s) / 2, calH, top: { x: 0, y: 0 }, pattern: { x: 0, y: TOP.h + g, k }, charts: { x: PATTERN.w * k + g, y: TOP.h + g, k }, cal: { x: 0, y: used }, calW: TOP.w };
  }
  /* لابتوب: المؤشران الأسبوعي والشهري بارتفاع بطاقة الختمة، ومؤشر النمط الزمني بارتفاع التقويم ولو دخل على يمينه */
  const kc = TOP.h / CHARTS.h, side = CHARTS.w * kc;
  const at = (calH: number) => {
    const g = (10 * (TOP.h + calH)) / (h - 10);
    return { g, H: TOP.h + g + calH, W: side + g + TOP.w };
  };
  let lo = 330, hi = 1100;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, a = at(mid); if (a.W / a.H > w / h) lo = mid; else hi = mid; }
  const calH = (lo + hi) / 2, { g, H, W } = at(calH);
  const s = Math.min(w / W, h / H), kp = calH / PATTERN.h, calX = PATTERN.w * kp + g;
  return { w: W, h: H, s, x: (w - W * s) / 2, calH, top: { x: side + g, y: 0 }, cal: { x: calX, y: TOP.h + g }, calW: W - calX, charts: { x: 0, y: 0, k: kc }, pattern: { x: 0, y: TOP.h + g, k: kp } };
}

/* الوقتان المفضلان: أكثر فترتين (كل فترة ٣ ساعات) جلساتٍ، ومتوسط مدة القراءة في كل منهما */
const hour12 = (h: number) => `${h % 12 || 12}`;
function favouriteHours(points: ReadingPoint[]) {
  const all = Array.from({ length: 8 }, (_, i) => {
    const list = points.filter(([, h]) => Math.floor(h / 3) === i);
    return { name: `${hour12(i * 3)} – ${hour12(i * 3 + 3)} ${i < 4 ? 'ص' : 'م'}`, count: list.length, avg: Math.round(list.reduce((t, r) => t + r[2], 0) / (list.length || 1)) };
  }).filter((f) => f.count).sort((a, b) => b.count - a.count).slice(0, 2);
  return {
    hours: all.length ? all.map((f): [string, string] => [f.name, `${f.count} جلسات`]) : [['0', 'جلسات']] as [string, string][],
    lengths: all.length ? all.map((f): [string, string] => [`${f.avg} دقيقة`, `من ${f.name}`]) : [['0', 'دقيقة']] as [string, string][],
  };
}

/* قراءات القرآن المتصلة في آخر سبعة أيام، كما يعرضها التقويم */
function readingPoints(state: AppState): ReadingPoint[] {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - 6);
  return Array.from(doingsByDay(state).values()).flat()
    .filter((d) => d.kind === 'quran' && !d.timeless && d.from >= from.getTime())
    .map((d): ReadingPoint => {
      const t = new Date(d.from);
      return [t.getDay(), t.getHours() + t.getMinutes() / 60, Math.max(1, Math.round(d.sec / 60)), d.title];
    });
}

const MiniTable: React.FC<{ title: string; top: number; width: number; rows: [string, string][] }> = ({ title, top, width, rows }) => (
  <table className="absolute text-center" style={{ left: 10, top, width, borderCollapse: 'separate', borderSpacing: '0 5px', tableLayout: 'fixed' }}>
    <thead><tr><th className="bg-[#dff5e7] text-[18px] leading-[24px] font-bold py-[9px] px-1">{title}</th></tr></thead>
    <tbody>{rows.map(([value, note]) => (
      <tr key={value + note}><td className="bg-[#f2f2f2] py-[8px]"><b className="block text-[25px] leading-[32px]">{value}</b><span className="block text-[15px] leading-[20px] text-[#666]">{note}</span></td></tr>
    ))}</tbody>
  </table>
);

const PHONE: View = {
  w: PAGE_W, h: 2218, s: 1, x: 0, calH: CAL_H,
  top: { x: 43, y: 95 }, charts: { x: 966, y: 833, k: 1 }, pattern: { x: 43, y: 833, k: 1 }, cal: { x: 43, y: 1628 }, calW: TOP.w,
};

/* قاعدة لمى: على الجوال اللوحة كاملة في شاشة واحدة بلا تمرير، والتقريب بالنقر على البطاقة.
   h ما تحت الزرين؛ وما يزيد من ارتفاع الشاشة يأخذه التقويم. */
function phoneView(w: number, h: number): View {
  const least = PHONE.h, s = h ? Math.min(w / PAGE_W, (h + (95 * w) / PAGE_W) / least) : w / PAGE_W;
  const calH = h ? Math.max(CAL_H, (h + (95 * w) / PAGE_W) / s - PHONE.cal.y - 43) : CAL_H;
  return { ...PHONE, s, calH, h: PHONE.cal.y + calH + 43, x: (w - PAGE_W * s) / 2 };
}

/* كل قطعة تملأ خانتها كاملة: الحجم واحد للعرض والارتفاع (فلا يتمطط شكل ولا خط)، وما يزيد من عرض أو ارتفاع
   يُعطى للمحتوى (W, H) فيعيد توزيع نفسه عليه، وتبقى البطاقات متلاصقة بلا فراغ */
const Piece: React.FC<{ cell: Cell; nw?: number; nh?: number; zoom?: boolean; tall?: (W: number, H: number) => string; children: React.ReactNode | ((W: number, H: number) => React.ReactNode) }> = ({ cell, nw = cell.w, nh = cell.h, zoom, tall, children }) => {
  const k = Math.min(cell.w / nw, cell.h / nh), W = cell.w / k, H = cell.h / k;
  return (
    <div className="absolute overflow-hidden" style={{ left: cell.x, top: cell.y, width: cell.w, height: cell.h }}>
      <div className="absolute left-0 top-0" style={{ width: W, height: H, transform: k === 1 ? undefined : `scale(${k})`, transformOrigin: '0 0' }}>
        <div dir="rtl" className="relative w-full h-full overflow-hidden bg-white rounded-[3px] text-[#222]" {...(zoom ? { 'data-zoom-tall': tall?.(W, H) } : { 'data-zoom-skip': '' })}>
          {/* section لا div: قاعدة عامة تلوّن كل div مباشر داخل data-zoom-skip بالأبيض */}
          <section className="absolute inset-0">{typeof children === 'function' ? children(W, H) : children}</section>
        </div>
      </div>
    </div>
  );
};
/* بطاقة الختمة مكبرةً على الجوال: مربعات الأجزاء تحت الكتاب بعرضه */
const partsScale = (W: number) => 864 / (W - 949.6);
const topTall = (W: number, H: number) => `950,${Math.round((H - 29) * (1 + partsScale(W)) + 27)}`;

/* تعديل لمى على المقاسات: كل فاصل يُحفظ كنسبة من اللوحة، للجوال وحده وللشاشة العريضة وحدها */
type Cell = { x: number; y: number; w: number; h: number };
type Split = 'row' | 'row2' | 'a' | 'b' | 'cal';
type Layout = Partial<Record<Split, number>>;
const LAYOUT_KEY = 'aan-marqum-layout-v1';
const CAL_SHARE = 1.7 / 2.7;
const loadLayouts = (): { phone?: Layout; wide?: Layout } => {
  try { return JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}') || {}; } catch { return {}; }
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function arrange(view: View, phone: boolean, l: Layout) {
  const top: Cell = { ...view.top, w: TOP.w, h: TOP.h };
  const charts: Cell = { x: view.charts.x, y: view.charts.y, w: CHARTS.w * view.charts.k, h: CHARTS.h * view.charts.k };
  const pattern: Cell = { x: view.pattern.x, y: view.pattern.y, w: PATTERN.w * view.pattern.k, h: PATTERN.h * view.pattern.k };
  const cal: Cell = { ...view.cal, w: view.calW, h: view.calH };
  /* تمتد البطاقة على جارتها حتى يبقى للجارة ربع مقاسها، والتقويم يبقى له ما تُقرأ به أرقامه */
  const move = (v: number | undefined, size: number, before: number, after: number, most = 0.75) => clamp((v || 0) * size, -before * 0.75, after * most);
  const handles: Array<{ id: Split; upright: boolean; x: number; y: number; length: number; per: number }> = [];
  const gapY = (a: Cell, b: Cell) => (a.y + a.h + b.y) / 2;
  const gapX = (a: Cell, b: Cell) => (a.x + a.w + b.x) / 2;
  if (phone) {
    const d1 = move(l.row, view.h, top.h, pattern.h);
    top.h += d1; for (const c of [pattern, charts]) { c.y += d1; c.h -= d1; }
    const d2 = move(l.row2, view.h, pattern.h, cal.h, 0.45);
    pattern.h += d2; charts.h += d2; cal.y += d2; cal.h -= d2;
    const a = move(l.a, view.w, pattern.w, charts.w);
    pattern.w += a; charts.x += a; charts.w -= a;
    handles.push(
      { id: 'row', upright: false, x: top.x, y: gapY(top, pattern), length: top.w, per: view.h },
      { id: 'row2', upright: false, x: cal.x, y: gapY(pattern, cal), length: cal.w, per: view.h },
      { id: 'a', upright: true, x: gapX(pattern, charts), y: pattern.y, length: pattern.h, per: view.w },
    );
  } else {
    const d = move(l.row, view.h, top.h, cal.h, 0.15);
    charts.h += d; top.h += d; for (const c of [pattern, cal]) { c.y += d; c.h -= d; }
    const a = move(l.a, view.w, charts.w, top.w);
    charts.w += a; top.x += a; top.w -= a;
    const b = move(l.b, view.w, pattern.w, cal.w);
    pattern.w += b; cal.x += b; cal.w -= b;
    handles.push(
      { id: 'row', upright: false, x: 0, y: gapY(charts, pattern), length: view.w, per: view.h },
      { id: 'a', upright: true, x: gapX(charts, top), y: top.y, length: top.h, per: view.w },
      { id: 'b', upright: true, x: gapX(pattern, cal), y: cal.y, length: cal.h, per: view.w },
    );
  }
  const share = clamp(CAL_SHARE + (l.cal || 0), 0.3, 0.85);
  // داخل بطاقة التقويم: التقويم يسار وكليم يمين حسب اتجاه العربية
  handles.push({ id: 'cal', upright: true, x: cal.x + cal.w * (1 - share), y: cal.y, length: cal.h, per: cal.w });
  return { top, charts, pattern, cal, share, handles };
}

export const MarqumBoard: React.FC<{ state: AppState; onUpdateState: (u: (prev: AppState) => AppState) => void }> = ({ state, onUpdateState }) => {
  const khatmah = computeKhatmahAnalytics(state);
  const done = khatmah.donePagesCount;
  const goal = state.dailyPagesGoal || DEFAULT_GOAL;
  const pct = (n: number) => ((n * 100) / 604).toFixed(1);
  const month = monthOf(state), points = readingPoints(state), favourites = favouriteHours(points);
  const tab = useMarqumTab();
  const [layouts, setLayouts] = useState(loadLayouts);

  const box = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0, phone: window.matchMedia('(max-width: 767px)').matches });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight, phone = window.matchMedia('(max-width: 767px)').matches;
      setSize((v) => (v.w === w && v.h === h && v.phone === phone ? v : { w, h, phone }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  const { phone } = size;
  const ready = size.w > 0 && size.h > 0;
  const view: View = phone ? phoneView(size.w, size.h) : ready ? solve(size.w, size.h) : PHONE;

  const tabs = MARQUM_TABS.map(([id, name, icon]) => ({ id, name, icon, on: tab === id }));
  const tabStyle = (on: boolean): React.CSSProperties => ({ border: 0, background: on ? '#dff5e7' : '#f2f2f2', color: on ? '#146c3a' : '#777' });

  const topCard = (W: number, H: number) => {
    const col = (W - 941.7) / 7, row = (H - 84) / 5, dy = (H - TOP.h) / 2, z = partsScale(W);
    return (
    <>
      {/* مكبرةً على الجوال: الكتاب فوق والمربعات تحته بعرضه (.mq-parts في index.css) */}
      <section className="mq-parts absolute left-0 top-0 pointer-events-none" style={{ width: W, height: H, ['--mq-parts' as string]: `translate(${43 - 936 * z}px, ${H - 29}px) scale(${z})` }}>
      <div className="absolute text-[20px] leading-[24px] text-[#666]" style={{ right: 23, top: 8 }}>الأجزاء</div>
      {PART_STARTS.map((start, i) => {
        const length = (i === 29 ? 605 : PART_STARTS[i + 1]) - start;
        const fill = (100 * Math.max(0, Math.min(length, done - start + 1))) / length;
        const background = fill >= 100 ? 'linear-gradient(to bottom left, #7ae18b, #45b955)'
          : fill > 0 ? `linear-gradient(to left, #7ae18b ${fill}%, #f2f2f2 ${Math.min(100, fill + 4)}%)` : '#f2f2f2';
        return (
          <div key={start} className="absolute grid place-items-center text-[17px] rounded-[3px]"
            style={{ left: 936 + (6 - (i % 7)) * col, top: 69 + Math.floor(i / 7) * row, width: col - 7.9, height: row - 14, background, color: fill >= 60 ? '#fff' : '#666' }}>{i + 1}</div>
        );
      })}
      </section>
      <div className="absolute rounded-full bg-[#f2f2f2] overflow-hidden" style={{ left: 68, top: 87, width: 797, height: 16 }}>
        <div className="h-full rounded-full" style={{ width: `${(done * 100) / 604}%`, background: '#45d35c' }} />
      </div>
      <div dir="ltr" className="font-bold text-[20px] leading-[24px] text-black">
        <span className="absolute" style={{ left: 763, width: 100, textAlign: 'right', top: 59 }}>{pct(done)}<small className="text-[13px]">%</small></span>
        <span className="absolute" style={{ left: 43, top: 59 }}>{pct(604 - done)}<small className="text-[13px]">%</small></span>
        <span dir="rtl" className="absolute" style={{ left: 763, width: 100, textAlign: 'right', top: 107 }}><small className="text-[15px]">ص</small>{done}</span>
        <span dir="rtl" className="absolute" style={{ left: 43, top: 107 }}><small className="text-[15px]">ص</small>{604 - done}</span>
      </div>
      <div className="absolute" dir="ltr" style={{ left: 56, top: 44 + dy }}><QuranBookFan completedPages={done} /></div>
      <div className="absolute flex items-center gap-[30px] leading-[1.3] text-[#555] whitespace-nowrap" style={{ left: 43, top: H - 54, fontSize: phone ? 28 : 22 }}>
        <span className="flex items-center gap-2"><i className="w-[32px] h-[20px]" style={{ background: 'linear-gradient(to left, #37996a, #97eeb4)' }} />مقروءة</span>
        <span className="flex items-center gap-2"><i className="w-[38px] h-[20px] bg-white" style={{ boxShadow: 'inset 0 0 0 1px #d5dcd7' }} />متبقية</span>
        <span className="flex items-center gap-2"><i className="w-[34px] h-[3px] bg-[#d0d0d0]" />بداية الجزء</span>
        <span className="flex items-center gap-2"><i className="w-[34px] h-[6px] bg-[#2a7a50]" />كل ١٠٠ صفحة</span>
      </div>
    </>
    );
  };

  const chartsCard = (W: number, H: number) => {
    const e = H - CHARTS.h, d = e * 0.45;
    return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" direction="ltr">
        <g direction="rtl" textAnchor="start" fill="#111">
          <text x={W - 30} y="42" fontSize="23">مؤشر القراءة الأسبوعي</text>
          <text x="150" y="38" fontSize="14" fontWeight="500">الهدف اليومي</text>
          <text x="66" y="38" fontSize="14" fill="#555">ص</text>
          <text x={W - 30} y={416 + d} fontSize="21">مؤشر القراءة الشهري</text>
          {([[352, '#2e9e5b', 'يساوي'], [246, '#df5526', 'أقل من'], [140, '#d4a017', 'أعلى من']] as const).map(([x, c, t]) => (
            <g key={t} fontSize="15"><circle cx={x} cy={412 + d} r="6" fill={c} /><text x={x - 11} y={410 + d} fill="#555">{t}</text><text x={x - 11} y={425 + d} fill="#555">الهدف</text></g>
          ))}
        </g>
        <Plot points={month.slice(-7)} goal={goal} x0={58} x1={W - 28} y70={102} y0={301 + d} r={7} font={13} />
        <Plot points={month} goal={goal} x0={58} x1={W - 28} y70={440 + d} y0={697 + e} r={4.5} font={10} />
      </svg>
      <input type="number" inputMode="numeric" min={1} max={604} aria-label="الهدف اليومي بالصفحات" value={state.dailyPagesGoal ?? DEFAULT_GOAL}
        onChange={(e) => {
          const n = Math.min(604, Math.max(0, Math.round(Number(e.target.value) || 0)));
          onUpdateState((prev) => ({ ...prev, dailyPagesGoal: n || undefined }));
        }}
        className="absolute bg-transparent focus:bg-[#f2f2f2] outline-none text-center text-[20px] text-[#444] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        style={{ left: 12, top: 16, width: 42, height: 34, padding: 0, border: 0 }} />
    </>
    );
  };

  const mode = phone ? 'phone' : 'wide';
  const layout = layouts[mode] || {};
  const custom = Object.keys(layout).length > 0;
  const save = (next: { phone?: Layout; wide?: Layout }) => {
    setLayouts(next);
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(next)); } catch { /* private window */ }
  };
  const cells = arrange(view, phone, layout);

  const drag = (h: (typeof cells.handles)[number]) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const from = h.upright ? e.clientX : e.clientY;
    const start = h.id === 'cal' ? cells.share - CAL_SHARE : layout[h.id] || 0;
    const move = (ev: PointerEvent) => {
      const px = (h.upright ? ev.clientX : ev.clientY) - from;
      let v = start + ((h.id === 'cal' ? -px : px) / view.s) / h.per;
      v = h.id === 'cal' ? clamp(v, 0.3 - CAL_SHARE, 0.85 - CAL_SHARE) : clamp(v, -0.75, 0.75);
      save({ ...layouts, [mode]: { ...layout, [h.id]: v } });
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const board = (
    <div dir="ltr" className="absolute top-0" style={{ left: view.x, width: view.w, height: view.h, transform: `scale(${view.s})`, transformOrigin: '0 0' }}>
      <Piece cell={cells.top} nw={TOP.w} nh={TOP.h} zoom={phone} tall={topTall}>{topCard}</Piece>
      <Piece cell={cells.charts} nw={CHARTS.w} nh={CHARTS.h} zoom>{chartsCard}</Piece>
      <Piece cell={cells.pattern} nw={PATTERN.w} nh={PATTERN.h} zoom>
        {(W, H) => {
          const wide = Math.min(W - PATTERN.w, 140), dy = (H - PATTERN.h) / 2;
          return (<>
        <div className="absolute" style={{ right: (W - PATTERN.w - wide) / 2, top: dy, width: 700, height: 788 }}><ReadingTimePattern points={points} /></div>
        <MiniTable title="ساعة القراءة المفضلة" width={208 + wide} top={180 + dy * 0.8} rows={favourites.hours} />
        <MiniTable title="متوسط مدة القراءة المفضلة" width={208 + wide} top={420 + dy * 1.2} rows={favourites.lengths} />
          </>);
        }}
      </Piece>
      <Piece cell={cells.cal}>
        {/* البطاقة قسمان: التقويم، وبجانبه نبذة كليم */}
        <div className="flex h-full">
          <div className="min-w-0 h-full" style={{ flex: `${cells.share} 1 0` }}><MarqumCalendar state={state} big={phone} /></div>
          <div className="min-w-0 h-full" style={{ flex: `${1 - cells.share} 1 0` }}><MarqumKaleem state={state} big={phone} /></div>
        </div>
      </Piece>
      {cells.handles.map((h) => {
        const thick = 16 / view.s, long = Math.min(h.length, 46 / view.s), thin = 4 / view.s;
        return (
          <div key={h.id} role="separator" aria-orientation={h.upright ? 'vertical' : 'horizontal'} aria-label="تغيير مقاس البطاقات"
            data-zoom-skip="" onPointerDown={drag(h)} onClick={(e) => e.stopPropagation()}
            className={`absolute z-10 grid place-items-center !bg-transparent ${h.upright ? 'cursor-col-resize' : 'cursor-row-resize'}`}
            style={{ touchAction: 'none', ...(h.upright
              ? { left: h.x - thick / 2, top: h.y, width: thick, height: h.length }
              : { left: h.x, top: h.y - thick / 2, width: h.length, height: thick }) }}>
            <span className="block rounded-full" style={{ width: h.upright ? thin : long, height: h.upright ? long : thin, background: '#b9c4bd' }} />
          </div>
        );
      })}
    </div>
  );

  const reset = custom && tab === 'khatmah' && (
    <button type="button" data-zoom-skip="" onClick={() => { const next = { ...layouts }; delete next[mode]; save(next); }}
      className="h-[30px] px-3 rounded-[7px] text-[12px] font-semibold cursor-pointer whitespace-nowrap" style={tabStyle(false)}>
      الرجوع للوضع الافتراضي
    </button>
  );

  return (
    <div className="mq-phone relative flex-1 min-h-0 min-w-0 flex flex-col">
      {phone ? (
        <div className="shrink-0 h-[14px] flex justify-center items-center" style={reset ? { height: 36 } : undefined}>{reset}</div>
      ) : (
        <div dir="rtl" className="absolute flex gap-[10px]" style={{ top: 10, right: 300 }} data-zoom-skip="">
          {tabs.map(({ id, name, icon, on }) => (
            <button key={id} type="button" aria-label={name} title={name} aria-pressed={on} onClick={() => setMarqumTab(id)}
              className="w-[56px] h-[32px] rounded-[7px] grid place-items-center" style={tabStyle(on)}><SectionIcon id={icon} /></button>
          ))}
          {reset}
        </div>
      )}
      <div ref={box} className={`relative flex-1 min-h-0 ${phone ? 'overflow-hidden' : 'mt-[52px] mx-[10px] mb-[10px] overflow-hidden'}`}>
        {tab === 'dhikr' ? <div className={phone ? 'px-[10px] h-full pb-[10px]' : 'h-full'}><MarqumDhikr state={state} /></div> : ready && (
          <div className="relative w-full" style={{ height: '100%', top: phone ? -95 * view.s : 0 }}>{board}</div>
        )}
      </div>
    </div>
  );
};
