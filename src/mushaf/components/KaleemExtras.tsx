/** كليم's two bottom-bar popups: the supervisor who receives the report, and the practice schedule. */
import React, { useState } from 'react';

const SUPERVISOR_KEY = 'kaleem_supervisor_v1';
const SCHEDULE_KEY = 'kaleem_schedule_v1';
export type Supervisor = { name: string; phone: string };
export type Schedule = { at: string; repeat: 'once' | 'daily' | 'weekly' };

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}
function keep(key: string, value: unknown) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // private window: kept for this visit only
  }
}
export const loadSupervisor = () => load<Supervisor>(SUPERVISOR_KEY);
export const loadSchedule = () => load<Schedule>(SCHEDULE_KEY);

/** Arabic digits and a local 05… number become what wa.me expects. */
function waNumber(raw: string): string {
  const d = raw.replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/\D/g, '').replace(/^00/, '');
  return /^05\d{8}$/.test(d) ? `966${d.slice(1)}` : d;
}
export const whatsappLink = (s: Supervisor, text: string) => `https://wa.me/${s.phone}?text=${encodeURIComponent(text)}`;

const field = 'w-full h-10 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] px-3 text-sm text-right';
const main = 'w-full h-10 rounded-md bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer disabled:opacity-40';

function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label={title} onClick={onClose} className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[340px] rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] p-5 flex flex-col gap-3 shadow-2xl">
        <h2 className="text-base font-bold text-center">{title}</h2>
        {children}
        <button type="button" onClick={onClose} className="text-xs text-[#767B78] cursor-pointer">إغلاق</button>
      </div>
    </div>
  );
}

export function SupervisorPopup({ current, onClose, onSave }: { current: Supervisor | null; onClose: () => void; onSave: (s: Supervisor | null) => void }) {
  const [name, setName] = useState(current?.name ?? '');
  const [phone, setPhone] = useState(current?.phone ?? '');
  const number = waNumber(phone);
  const done = (s: Supervisor | null) => { keep(SUPERVISOR_KEY, s); onSave(s); onClose(); };
  return (
    <Popup title="تعيين مشرف" onClose={onClose}>
      <input className={field} placeholder="اسم المشرف" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={field} placeholder="رقم الواتساب 05…" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <p className="text-xs text-[#767B78] text-center leading-5">يُرسل له التقرير بالواتساب من نافذة التقرير.</p>
      <button type="button" className={main} disabled={!name.trim() || number.length < 9} onClick={() => done({ name: name.trim(), phone: number })}>حفظ</button>
      {current && <button type="button" className="text-xs text-[#B91C1C] cursor-pointer" onClick={() => done(null)}>إزالة المشرف</button>}
    </Popup>
  );
}

/** A calendar file: the phone's own calendar does the reminding, even when the site is closed. */
function calendarFile(s: Schedule, passage: string) {
  const stamp = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
  };
  const start = new Date(s.at);
  const rule = s.repeat === 'once' ? [] : [`RRULE:FREQ=${s.repeat === 'daily' ? 'DAILY' : 'WEEKLY'}`];
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//aan//kaleem//AR', 'BEGIN:VEVENT', `UID:kaleem-${Date.now()}@aan`,
    `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + 15 * 60000))}`, ...rule,
    `SUMMARY:تمرين كليم — ${passage}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:تمرين كليم', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kaleem-practice.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SchedulePopup({ current, passage, onClose, onSave }: { current: Schedule | null; passage: string; onClose: () => void; onSave: (s: Schedule | null) => void }) {
  const [at, setAt] = useState(current?.at ?? '');
  const [repeat, setRepeat] = useState<Schedule['repeat']>(current?.repeat ?? 'daily');
  const save = () => {
    const s: Schedule = { at, repeat };
    keep(SCHEDULE_KEY, s);
    onSave(s);
    calendarFile(s, passage);
    onClose();
  };
  return (
    <Popup title="جدولة التمرين" onClose={onClose}>
      <input type="datetime-local" className={field} value={at} onChange={(e) => setAt(e.target.value)} />
      <select className={field} value={repeat} onChange={(e) => setRepeat(e.target.value as Schedule['repeat'])}>
        <option value="once">مرة واحدة</option>
        <option value="daily">كل يوم</option>
        <option value="weekly">كل أسبوع</option>
      </select>
      <p className="text-xs text-[#767B78] text-center leading-5">ينزل ملف موعد، افتحيه ليضاف إلى تقويم جهازك وينبهك.</p>
      <button type="button" className={main} disabled={!at} onClick={save}>إضافة إلى التقويم</button>
      {current && <button type="button" className="text-xs text-[#B91C1C] cursor-pointer" onClick={() => { keep(SCHEDULE_KEY, null); onSave(null); onClose(); }}>إلغاء الجدولة</button>}
    </Popup>
  );
}
