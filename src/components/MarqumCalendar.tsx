/* مرقوم — عارض التقويم. الإجازة خلفية بنفسجية فاتحة، وكل قراءة قرآن متصلة شكل بيضاوي أخضر زيتي،
   وكل ذكر شكل بيضاوي أزرق رمادي. النقر على اليوم يكبّره مستطيلاً بتفاصيله، الأقدم أولاً. */
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AppState } from '../types';
import { localDateString } from '../utils/quranLog';
import { practiceMinute, practiceOn } from '../utils/practiceSchedule';
import { HOLIDAY_KINDS, holidaysOn, nextHoliday, type Holiday } from '../utils/saudiHolidays';

const WEEK = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const HOLIDAY = '#e7defa', QURAN = '#6f8566', DHIKR = '#5d7085';
const JOIN_MS = 10 * 60 * 1000; // قراءتان بينهما أقل من عشر دقائق = قراءة متصلة واحدة

type Doing = { kind: 'quran' | 'dhikr'; title: string; from: number; to: number; sec: number; timeless?: boolean };

export function doingsByDay(state: AppState): Map<string, Doing[]> {
  const quran: Doing[] = [], all: Doing[] = [];
  (state.sessions || []).forEach((s) => {
    if (!s.startTime || !s.endTime) return;
    if (s.timeUnknown) { all.push({ kind: s.type === 'quran' ? 'quran' : 'dhikr', title: s.title, from: s.startTime, to: s.startTime, sec: 0, timeless: true }); return; }
    const it: Doing = { kind: s.type === 'quran' ? 'quran' : 'dhikr', title: s.type === 'quran' ? 'قراءة قرآن' : s.title || 'ذكر', from: s.startTime, to: Math.max(s.startTime, s.endTime), sec: s.durationSeconds || Math.round((s.endTime - s.startTime) / 1000) };
    (it.kind === 'quran' ? quran : all).push(it);
  });
  // سجل الصفحات: وقت الصفحة هو نهايتها
  Object.values(state.logs || {}).forEach((l: any) => {
    if (l?.timestamp) quran.push({ kind: 'quran', title: 'قراءة قرآن', from: l.timestamp - (l.dur || 0) * 1000, to: l.timestamp, sec: l.dur || 0 });
  });
  let last: Doing | null = null;
  quran.sort((a, b) => a.from - b.from).forEach((q) => {
    if (last && q.from - last.to < JOIN_MS && localDateString(new Date(q.from)) === localDateString(new Date(last.from))) {
      // ما تداخل لا يُحسب مرتين
      const extra = q.to - Math.max(q.from, last.to);
      if (extra > 0) last.sec += Math.min(q.sec, Math.round(extra / 1000));
      last.to = Math.max(last.to, q.to);
    } else {
      last = { ...q };
      all.push(last);
    }
  });
  const map = new Map<string, Doing[]>();
  all.sort((a, b) => a.from - b.from).forEach((d) => {
    const key = localDateString(new Date(d.from));
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(d);
  });
  return map;
}

const clock = (ms: number) => { const d = new Date(ms), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const minuteClock = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const lasted = (sec: number) => {
  if (sec < 60) return `${Math.max(1, Math.round(sec))} ثانية`;
  const m = Math.round(sec / 60), h = Math.floor(m / 60);
  return h ? `${h} ساعة${m % 60 ? ` و${m % 60} دقيقة` : ''}` : `${m} دقيقة`;
};
const noon = (key: string) => new Date(`${key}T12:00:00`);
const dayName = (key: string) => { const d = noon(key); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const between = (a: string, b: string) => Math.round((noon(b).getTime() - noon(a).getTime()) / 86400000);
const daysAr = (n: number) => (n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يومًا`);
const holidayRange = (h: Holiday) => (h.from === h.to ? `${dayName(h.from)}، يوم واحد` : `من ${dayName(h.from)} إلى ${dayName(h.to)}، ${daysAr(between(h.from, h.to) + 1)}`);

const Oval: React.FC<{ color: string; w: number; h: number }> = ({ color, w, h }) => (
  <i className="block shrink-0 rounded-full" style={{ width: w, height: h, background: color }} />
);

export const MarqumCalendar: React.FC<{ state: AppState; big?: boolean }> = ({ state, big }) => {
  const now = new Date();
  const today = localDateString(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  /* اليوم المفتوح، وموضعه حتى يكبر من مكانه */
  const [open, setOpen] = useState<{ key: string; origin: string } | null>(null);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!open) { setGrown(false); return; }
    const t = window.setTimeout(() => setGrown(true), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  const doings = useMemo(() => doingsByDay(state), [state.sessions, state.logs]);

  const y = month.getFullYear(), m = month.getMonth();
  const blanks = month.getDay(), count = new Date(y, m + 1, 0).getDate();
  const rows = Math.ceil((blanks + count) / 7);
  const move = (by: number) => setMonth(new Date(y, m + by, 1));
  const next = nextHoliday(today);
  const label = (h: Holiday) => `${h.name} (${HOLIDAY_KINDS[h.kind]}${h.expected ? '، متوقع' : ''})`;
  const max = big ? 8 : 4;

  const openDay = (e: React.MouseEvent<HTMLButtonElement>, key: string) => {
    const el = e.currentTarget, root = el.offsetParent as HTMLElement;
    setOpen({ key, origin: `${((el.offsetLeft + el.offsetWidth / 2) / root.offsetWidth) * 100}% ${((el.offsetTop + el.offsetHeight / 2) / root.offsetHeight) * 100}%` });
  };

  const dayDoings = open ? doings.get(open.key) || [] : [];
  const dayHolidays = open ? holidaysOn(open.key) : [];
  const practice = state.kaleemSchedule;
  const dayPractice = open && practice && practiceOn(practice, open.key) ? practice : null;
  const dayTasks = open ? state.dayPlans?.[open.key] || [] : [];

  return (
    <div dir="rtl" className="relative w-full h-full flex flex-col px-[30px] py-[14px] text-[#222]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 shrink-0 mb-1">
        <button type="button" aria-label="الشهر السابق" className="p-2 bg-[#f2f2f2] rounded-full" onClick={() => move(-1)}><ChevronRight size={big ? 56 : 26} /></button>
        <button type="button" className="font-bold" style={{ fontSize: big ? 44 : 34, lineHeight: 1.3 }} title="العودة إلى اليوم"
          onClick={() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1))}>{MONTHS[m]} {y}</button>
        <span className="flex items-center gap-[26px] text-[#555]" style={{ fontSize: big ? 28 : 22 }}>
          {([['إجازة', HOLIDAY], ['قرآن', QURAN], ['ذكر', DHIKR]] as const).map(([name, color]) => (
            <span key={name} className="flex items-center gap-[9px]"><Oval color={color} w={big ? 44 : 32} h={big ? 22 : 15} />{name}</span>
          ))}
        </span>
        <button type="button" aria-label="الشهر التالي" className="p-2 bg-[#f2f2f2] rounded-full" onClick={() => move(1)}><ChevronLeft size={big ? 56 : 26} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 shrink-0 mb-1.5 text-center text-[#666]" style={{ fontSize: big ? 38 : 26, lineHeight: 1.25 }}>
        {WEEK.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5 flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const key = localDateString(new Date(y, m, i + 1, 12));
          const list = doings.get(key) || [], off = holidaysOn(key);
          // نهاية الأسبوع في السعودية: الجمعة والسبت
          const weekend = (blanks + i) % 7 >= 5;
          const tasks = (state.dayPlans?.[key]?.length || 0) + (practiceOn(practice, key) ? 1 : 0);
          return (
            <button key={key} type="button" onClick={(e) => openDay(e, key)}
              aria-label={`${i + 1} ${MONTHS[m]}، ${list.length} قراءة وذكر، ${tasks} مهمة${off.map((h) => `، إجازة ${label(h)}`).join('')}`}
              className="grid place-items-center leading-none overflow-hidden"
              style={{ fontSize: big ? 46 : 34, background: off.length ? HOLIDAY : weekend ? '#fafafa' : '#f2f2f2', color: '#333', gridTemplateColumns: '100%' }}>
              <span className="relative w-full h-full grid place-items-center">
                {key === today ? <span className="grid place-items-center w-[1.4em] h-[1.4em] rounded-full bg-[#1a1a1a] text-white font-bold">{i + 1}</span> : i + 1}
                {list.length > 0 && (
                  <span className="absolute flex flex-wrap content-center gap-[5px]"
                    style={big ? { insetInline: 8, bottom: 8, justifyContent: 'center' } : { left: 4, top: 0, bottom: 0, width: 28 }}>
                    {list.slice(0, max).map((d, k) => <Oval key={k} color={d.kind === 'quran' ? QURAN : DHIKR} w={big ? 40 : 26} h={big ? 20 : 11} />)}
                  </span>
                )}
                {tasks > 0 && <i className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#1a1a1a]" />}
              </span>
            </button>
          );
        })}
      </div>
      <div className={`shrink-0 mt-2 ${big ? '' : 'truncate'}`} style={{ fontSize: big ? 40 : 26, lineHeight: 1.35 }}>
        {next && <><b>الإجازة القادمة: </b>{label(next)} {dayName(next.from)}<span className="text-[#666]"> · {between(today, next.from) === 1 ? 'غدًا' : `المتبقي ${daysAr(between(today, next.from))}`}</span></>}
      </div>

      {open && (
        <section role="region" aria-label={`تفاصيل ${dayName(open.key)}`} className="absolute inset-0 z-10 flex flex-col text-[#222]"
          style={{ background: dayHolidays.length ? HOLIDAY : '#f2f2f2', padding: big ? '34px 46px' : '20px 34px', fontSize: big ? 50 : 28, lineHeight: 1.45,
            transformOrigin: open.origin, transform: grown ? 'none' : 'scale(.14)', opacity: grown ? 1 : 0.3, transition: 'transform .28s cubic-bezier(.25,.8,.25,1), opacity .2s' }}>
          <div className="flex items-center justify-between shrink-0">
            <b style={{ fontSize: big ? 66 : 38 }}>{WEEK[noon(open.key).getDay()]} {dayName(open.key)}</b>
            <button type="button" aria-label="إغلاق اليوم" className="rounded-full bg-white" style={{ padding: big ? 16 : 8 }} onClick={() => setOpen(null)}><X size={big ? 76 : 30} /></button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto mt-2">
            {dayDoings.length === 0 && <p className="text-[#666]">لا توجد قراءة ولا ذكر مسجل في هذا اليوم.</p>}
            {dayDoings.map((d, i) => (
              <div key={i} className="flex items-center gap-x-[18px] flex-wrap" style={{ paddingBlock: big ? 10 : 4 }}>
                <Oval color={d.kind === 'quran' ? QURAN : DHIKR} w={big ? 70 : 42} h={big ? 34 : 20} />
                <b>{d.title}</b>
                {d.timeless ? <span className="text-[#555]">الوقت والمدة غير مسجلين</span> : <>
                  <span>المدة {lasted(d.sec)}</span>
                  <span className="text-[#555]">البداية {clock(d.from)}</span>
                  <span className="text-[#555]">النهاية {clock(d.to)}</span>
                </>}
              </div>
            ))}
            {dayPractice && (
              <p className="flex gap-[16px] mt-2"><b className="shrink-0">{minuteClock(practiceMinute(dayPractice))}</b><span className="truncate">تمرين كليم · {dayPractice.passage}</span></p>
            )}
            {dayTasks.length > 0 && <>
              <p className="mt-2"><b>خطة اليوم</b></p>
              <div className={big ? '' : 'grid grid-cols-2 gap-x-[40px]'}>
                {[...dayTasks].sort((a, b) => a.from - b.from).map((t) => {
                  const done = t.done || (t.toPage !== undefined && (state.page || 0) >= t.toPage);
                  return (
                    <p key={t.id} className="flex gap-[16px]" style={{ color: done ? QURAN : undefined }}>
                      <span dir="rtl" className="shrink-0">{minuteClock(t.from)} – {minuteClock(t.to)}</span>
                      <span className="truncate">{t.title}{done ? ' ✓' : ''}</span>
                    </p>
                  );
                })}
              </div>
            </>}
          </div>
          {dayHolidays.length > 0 && (
            <div className="shrink-0 mt-2">
              {dayHolidays.map((h) => <p key={h.kind + h.name}><b>إجازة {h.name}</b> · {HOLIDAY_KINDS[h.kind]} · {holidayRange(h)}{h.expected ? ' · متوقعة حسب الرؤية' : ''}</p>)}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
