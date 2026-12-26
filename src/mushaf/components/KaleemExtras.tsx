/** كليم's two follow-up popups: the supervisor who receives the report, and the practice schedule. */
import React, { useEffect, useState } from 'react';
import { AAN_BRIDGE_EVENT, readAanBridge, type AanBridge, type AanPerson } from '../../utils/aanBridge';
import type { PracticeSchedule } from '../../utils/practiceSchedule';
import { SURAHS, toArabicDigits } from '../data/surahs';
import { PassageFields, type Passage } from './KaleemOptions';

const SUPERVISOR_KEY = 'kaleem_supervisor_v2';

/** «آن» around this page: the added people, the inside sending and the practice time. */
export function useAanBridge(): AanBridge | null {
  const [bridge, setBridge] = useState(readAanBridge);
  useEffect(() => {
    const read = () => setBridge(readAanBridge());
    read();
    let host: Window;
    try {
      host = window.parent;
      host.addEventListener(AAN_BRIDGE_EVENT, read);
    } catch {
      return;
    }
    return () => host.removeEventListener(AAN_BRIDGE_EVENT, read);
  }, []);
  return bridge;
}

function loadSupervisor(): string {
  try {
    return localStorage.getItem(SUPERVISOR_KEY) || '';
  } catch {
    return '';
  }
}

const SUPERVISOR_EVENT = 'kaleem-supervisor';
/** المشرف واحد لكل أقسام كليم */
export function useSupervisor(): [string, (uid: string) => void] {
  const [uid, setUid] = useState(loadSupervisor);
  useEffect(() => {
    const onChange = (e: Event) => setUid(String((e as CustomEvent).detail));
    window.addEventListener(SUPERVISOR_EVENT, onChange);
    return () => window.removeEventListener(SUPERVISOR_EVENT, onChange);
  }, []);
  return [uid, (next) => window.dispatchEvent(new CustomEvent(SUPERVISOR_EVENT, { detail: next }))];
}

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

/** المشرف واحد من المضافين في الحساب، والتقرير يصله في تنبيهاته داخل «آن». */
export function SupervisorPopup({ bridge, current, onClose, onSave }: { bridge: AanBridge | null; current: AanPerson | null; onClose: () => void; onSave: (uid: string) => void }) {
  const done = (uid: string) => {
    try {
      if (uid) localStorage.setItem(SUPERVISOR_KEY, uid);
      else localStorage.removeItem(SUPERVISOR_KEY);
    } catch {
      // private window: kept for this visit only
    }
    onSave(uid);
    onClose();
  };
  const people = bridge?.friends ?? [];
  return (
    <Popup title="تعيين مشرف" onClose={onClose}>
      {!bridge?.signedIn ? (
        <p className="text-sm text-center leading-7">يلزم تسجيل الدخول لاختيار مشرف من المضافين.</p>
      ) : people.length === 0 ? (
        <p className="text-sm text-center leading-7">لا يوجد مضافون بعد. الإضافة بالكود من قائمة البروفايل، «إضافة صديق».</p>
      ) : (
        <>
          <div className="flex flex-col gap-2 max-h-[260px] overflow-y-auto">
            {people.map((p) => {
              const on = p.uid === current?.uid;
              return (
                <button key={p.uid} type="button" aria-pressed={on} onClick={() => done(p.uid)}
                  className={`w-full h-11 shrink-0 rounded-md px-3 flex items-center justify-between text-sm cursor-pointer ${on ? 'bg-[#2F6F6A] text-white font-semibold' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>
                  <span className="truncate">{p.name}</span>
                  <span dir="ltr" className="font-mono text-xs opacity-70">{p.code}</span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[#767B78] text-center leading-5">يصل التقرير داخل آن، في تنبيهات المشرف.</p>
        </>
      )}
      {current && <button type="button" className="text-xs text-[#B91C1C] cursor-pointer" onClick={() => done('')}>إزالة المشرف</button>}
    </Popup>
  );
}

const two = (n: number) => String(n).padStart(2, '0');

/** الموعد يضاف إلى تقويم مرقوم، وتنبيهه في قائمة البروفايل. لا ملفات ولا تقويم الجهاز. */
export function SchedulePopup({ bridge, start, onClose }: { bridge: AanBridge | null; start: Passage; onClose: () => void }) {
  const current = bridge?.schedule ?? null;
  const [at, setAt] = useState(() => {
    if (current) return current.at;
    const d = new Date(Date.now() + 3600000);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:00`;
  });
  const [repeat, setRepeat] = useState<PracticeSchedule['repeat']>(current?.repeat ?? 'daily');
  const [passage, setPassage] = useState(start);
  const surah = SURAHS.find((s) => s.number === passage.surah) ?? SURAHS[0];
  const label = `${surah.name} ${toArabicDigits(passage.from)}–${toArabicDigits(passage.to)}`;
  const [day, time] = [at.slice(0, 10), at.slice(11, 16)];
  return (
    <Popup title="جدولة التمرين" onClose={onClose}>
      {/* التمرين مقطع محدد من القرآن: السورة ثم من آية إلى آية */}
      <div className="flex items-center gap-3 text-sm"><span className="w-12 shrink-0">التمرين</span>
        <div className="flex-1 min-w-0 flex items-center justify-between gap-1 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] p-1">
          <PassageFields passage={passage} onChange={setPassage} />
        </div>
      </div>
      <label className="flex items-center gap-3 text-sm"><span className="w-12 shrink-0">اليوم</span>
        <input type="date" dir="ltr" className={field} value={day} onChange={(e) => setAt(`${e.target.value}T${time}`)} /></label>
      <label className="flex items-center gap-3 text-sm"><span className="w-12 shrink-0">الوقت</span>
        <input type="time" dir="ltr" className={field} value={time} onChange={(e) => setAt(`${day}T${e.target.value}`)} /></label>
      <label className="flex items-center gap-3 text-sm"><span className="w-12 shrink-0">التكرار</span>
        <select className={field} value={repeat} onChange={(e) => setRepeat(e.target.value as PracticeSchedule['repeat'])}>
          <option value="once">مرة واحدة</option>
          <option value="daily">كل يوم</option>
          <option value="weekly">كل أسبوع</option>
        </select></label>
      <p className="text-xs text-[#767B78] text-center leading-5">يظهر الموعد في تقويم مرقوم، وتنبيهه في قائمة البروفايل.</p>
      <button type="button" className={main} disabled={!bridge || !day || !time}
        onClick={() => { bridge?.setSchedule({ at: `${day}T${time}`, repeat, passage: label, createdAt: Date.now() }); onClose(); }}>إضافة إلى الداشبورد</button>
      {current && <button type="button" className="text-xs text-[#B91C1C] cursor-pointer" onClick={() => { bridge?.setSchedule(null); onClose(); }}>إلغاء الجدولة</button>}
    </Popup>
  );
}
