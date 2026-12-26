/** المتابعة: التقرير والمشرف وجدولة التمرين لكل أقسام كليم. أزرارها في شريط «آن» (MushafFrame). */
import React, { useEffect, useState } from 'react';
import { EarIcon, EyeIcon, MouthIcon } from '../../components/SenseIcons';
import { TESTS } from '../../components/TestIcons';
import { formatClockArabic, SURAHS, toArabicDigits } from '../data/surahs';
import { periodStart, PRACTICE_EVENT, practiceTotals, type PracticeKind } from '../utils/practiceLog';
import { SchedulePopup, SupervisorPopup, useAanBridge, useSupervisor } from './KaleemExtras';
import { loadSavedReports } from './KaleemRecitationPanel';
import { loadPassage } from './VoiceMemoryPanel';

const icon = 'w-6 h-6';
const SECTIONS: Array<[PracticeKind, string, React.ReactNode]> = [
  ['memory', 'الذاكرة الصوتية', <EarIcon className={icon} />],
  ['visual', 'الذاكرة البصرية', <EyeIcon className={icon} />],
  ['echo', 'ذاكرة النطق', <MouthIcon className={icon} />],
  ...TESTS.map(({ kind, label, icon: src }): [PracticeKind, string, React.ReactNode] => [kind, `اختبار · ${label}`, <img src={src} alt="" className="block w-8 h-auto" />]),
];
const PERIODS: Array<[number, string]> = [[1, 'اليوم'], [7, '٧ أيام'], [30, '٣٠ يومًا']];
const sessions = (n: number) => (n === 1 ? 'جلسة' : n === 2 ? 'جلستان' : n <= 10 ? `${toArabicDigits(n)} جلسات` : `${toArabicDigits(n)} جلسة`);
const dateOf = (t: number) => new Date(t).toLocaleDateString('ar-SA-u-ca-gregory', { day: 'numeric', month: 'long' });

const Report: React.FC<{ onClose: () => void; onPickSupervisor: () => void; onOpenQuranPage: (page: number) => void }> = ({ onClose, onPickSupervisor, onOpenQuranPage }) => {
  const bridge = useAanBridge();
  const [uid] = useSupervisor();
  const supervisor = bridge?.friends.find((f) => f.uid === uid) ?? null;
  const [days, setDays] = useState(7);
  const [open, setOpen] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [, redraw] = useState(0);
  useEffect(() => {
    const onLog = () => redraw((n) => n + 1);
    window.addEventListener(PRACTICE_EVENT, onLog);
    return () => window.removeEventListener(PRACTICE_EVENT, onLog);
  }, []);
  const totals = practiceTotals(days);
  const reports = loadSavedReports().filter((r) => r.createdAt >= periodStart(days));
  const empty = !Object.keys(totals).length && !reports.length;
  const all = Object.values(totals).reduce((s, t) => s + (t?.s ?? 0), 0);

  const text = () => [
    'تقرير المتابعة · كليم',
    `المدة: ${PERIODS.find((p) => p[0] === days)?.[1]}`,
    `مجموع وقت التمرين: ${formatClockArabic(all)}`,
    '',
    ...SECTIONS.map(([k, name]) => { const t = totals[k]; return `${name}: ${t ? `${sessions(t.n)}، ${formatClockArabic(t.s)}` : 'لا يوجد'}`; }),
    ...(reports.length ? ['', 'التلاوات:'] : []),
    ...reports.flatMap((r) => [
      `${dateOf(r.createdAt)} · ${r.passageLabel}: الطلاقة ${toArabicDigits(r.fluencyPct)}٪، التوقف ${toArabicDigits(r.stopCount)}، التعثر ${toArabicDigits(r.stumbleCount)}`,
      ...r.issues.slice(0, 12).map((i) => `- ${i.type === 'stop' ? 'توقف' : 'تعثر'}: «${i.wordText}» ${i.surahName}، آية ${toArabicDigits(i.ayahNumber)}`),
    ]),
  ].join('\n');
  const send = async () => {
    if (!bridge || !supervisor) return;
    setSending(true);
    try {
      await bridge.sendReport(supervisor.uid, text());
      setNote(`وصل التقرير إلى تنبيهات ${supervisor.name}`);
    } catch {
      setNote('تعذّر إرسال التقرير. تلزم إعادة المحاولة بعد التحقق من الاتصال.');
    } finally { setSending(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text()); setNote('تم نسخ التقرير'); } catch { setNote('تعذّر النسخ من هذا المتصفح'); }
  };
  const button = 'h-11 rounded-md text-sm font-semibold cursor-pointer disabled:opacity-40';

  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="التقرير" onClick={onClose} className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2.5">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[440px] max-h-full flex flex-col rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] text-right">
        <div className="shrink-0 p-4 pb-2 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">التقرير</h2>
          <div role="group" aria-label="مدة التقرير" className="flex gap-1">
            {PERIODS.map(([d, name]) => (
              <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
                className={`h-8 px-2.5 rounded-md text-[12px] font-semibold cursor-pointer ${days === d ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`}>{name}</button>
            ))}
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pb-3">
          {SECTIONS.map(([k, name, pic]) => {
            const t = totals[k];
            return (
              <div key={k} className={`flex items-center gap-2.5 h-9 text-[13px] ${t ? '' : 'opacity-40'}`}>
                <span className="shrink-0 w-8 flex items-center justify-center">{pic}</span>
                <span className="flex-1 min-w-0 truncate font-semibold">{name}</span>
                {t ? <><span className="text-[12px]">{sessions(t.n)}</span><span className="w-12 text-left font-bold tabular-nums">{formatClockArabic(t.s)}</span></> : <span>—</span>}
              </div>
            );
          })}
          {reports.length > 0 && <h3 className="mt-3 text-[13px] font-bold leading-8 text-[#2F6F6A] dark:text-[#8FC7BF]">التلاوات</h3>}
          {reports.map((r) => (
            <div key={r.id} className="mb-1.5 rounded-md bg-[#F1F1F1] dark:bg-[#23201B] text-[12px]">
              <button type="button" aria-expanded={open === r.id} disabled={!r.issues.length} onClick={() => setOpen(open === r.id ? '' : r.id)} className="w-full p-2.5 text-right cursor-pointer disabled:cursor-default">
                <span className="flex justify-between gap-2"><b className="truncate">{r.passageLabel}</b><span className="shrink-0 text-[#767B78]">{dateOf(r.createdAt)}</span></span>
                <span className="mt-1 flex flex-wrap gap-x-3">
                  <span>الطلاقة {toArabicDigits(r.fluencyPct)}٪</span>
                  <span className="text-[#DC2626]">التوقف {toArabicDigits(r.stopCount)}</span>
                  <span className="text-[#EA580C]">التعثر {toArabicDigits(r.stumbleCount)}</span>
                  {r.issues.length > 0 && <span className="ms-auto text-[#2F6F6A] dark:text-[#8FC7BF] font-semibold">{open === r.id ? 'إخفاء الكلمات' : 'عرض الكلمات'}</span>}
                </span>
              </button>
              {open === r.id && (
                <div className="px-2.5 pb-2.5">
                  {r.issues.map((i) => (
                    <button key={i.id} type="button" title="فتح الموضع في المصحف" onClick={() => { onClose(); onOpenQuranPage(i.pageNumber); }}
                      className="w-full min-h-9 flex items-center gap-2 text-right cursor-pointer">
                      <span className={`shrink-0 w-2 h-2 rounded-full ${i.type === 'stop' ? 'bg-[#DC2626]' : 'bg-[#EA580C]'}`} />
                      <span className="font-quran text-base">{i.wordText}</span>
                      <span className="ms-auto text-[#767B78]">{i.surahName} · آية {toArabicDigits(i.ayahNumber)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {empty && <p className="py-3 text-[13px] text-center text-[#767B78]">لا يوجد تمرين في هذه المدة. يُحسب التمرين في كل أقسام كليم تلقائيًا.</p>}
        </div>
        {note && <p role="status" className="shrink-0 px-4 pb-2 text-[12px] text-center text-[#2F6F6A] dark:text-[#8FC7BF]">{note}</p>}
        <div className="shrink-0 p-3 pt-0 grid grid-cols-[1fr_auto_auto] gap-2">
          {supervisor
            ? <button type="button" disabled={empty || sending} onClick={() => void send()} className={`${button} min-w-0 px-2 truncate bg-[#2F6F6A] text-white`}>{sending ? 'جارٍ الإرسال…' : `إرسال إلى ${supervisor.name}`}</button>
            : <button type="button" onClick={onPickSupervisor} className={`${button} px-2 bg-[#2F6F6A] text-white`}>تعيين مشرف لإرسال التقرير</button>}
          <button type="button" disabled={empty} onClick={() => void copy()} className={`${button} px-4 bg-[#F1F1F1] dark:bg-[#23201B]`}>نسخ</button>
          <button type="button" onClick={onClose} className={`${button} px-4 bg-[#F1F1F1] dark:bg-[#23201B]`}>إغلاق</button>
        </div>
      </div>
    </div>
  );
};

export const KaleemFollowUp: React.FC<{ onOpenQuranPage: (page: number) => void }> = ({ onOpenQuranPage }) => {
  const [popup, setPopup] = useState<'' | 'report' | 'supervisor' | 'schedule'>('');
  const bridge = useAanBridge();
  const [uid, setUid] = useSupervisor();
  useEffect(() => {
    const onTool = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== 'aan:kaleem-tool') return;
      const t = e.data.tool;
      if (t === 'report' || t === 'supervisor' || t === 'schedule') setPopup(t);
    };
    window.addEventListener('message', onTool);
    return () => window.removeEventListener('message', onTool);
  }, []);
  const close = () => setPopup('');
  if (popup === 'report') return <Report onClose={close} onPickSupervisor={() => setPopup('supervisor')} onOpenQuranPage={onOpenQuranPage} />;
  if (popup === 'supervisor') return <SupervisorPopup bridge={bridge} current={bridge?.friends.find((f) => f.uid === uid) ?? null} onSave={setUid} onClose={close} />;
  if (popup === 'schedule') {
    const p = loadPassage();
    return <SchedulePopup bridge={bridge} passage={`${SURAHS.find((s) => s.number === p.surah)?.name} ${toArabicDigits(p.from)}–${toArabicDigits(p.to)}`} onClose={close} />;
  }
  return null;
};
