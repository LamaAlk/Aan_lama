import { useState } from 'react';
import { Share2, X } from 'lucide-react';
import type { TasmeeReport } from '../utils/useTasmee';
import { SURAHS_META } from '../utils/quranData';

const toAr = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const stateLabel: Record<string, string> = { late: 'تأخرتِ فيها', helped: 'أكملها القارئ', prompted: 'أكملها القارئ', missed: 'تجاوزتِها', hidden: 'لم تُقرأ' };

function Meter({ label, value, note }: { label: string; value: number; note?: string }) {
  return <div className="space-y-1">
    <div className="flex items-baseline justify-between text-sm"><span>{label}</span><b className="text-lg tabular-nums">{toAr(value)}٪</b></div>
    <div className="h-2 rounded-full bg-[#EFECE5] dark:bg-[#2C2A26] overflow-hidden">
      <div className="h-full rounded-full bg-[#964112] dark:bg-[#C5A572]" style={{ width: Math.max(2, value) + '%' }} />
    </div>
    {note && <p className="text-[11px] text-[#686259] dark:text-[#A69E91]">{note}</p>}
  </div>;
}

/** The report after a voice recitation: how well it was memorised, and a first measure of fluency. */
export function TasmeeReportCard({ report, pages, onClose, onRetry }: {
  report: TasmeeReport; pages: string; onClose: () => void; onRetry: () => void;
}) {
  const minutes = Math.floor(report.seconds / 60), seconds = Math.round(report.seconds % 60);
  const [shared, setShared] = useState<string | null>(null);
  const surahName = (n: number) => SURAHS_META.find(s => s.number === n)?.name ?? '';
  const shareText = () => [
    `تقرير التسميع · ${pages} — كليم (آن)`,
    `${toAr(report.total)} كلمة في ${minutes ? toAr(minutes) + ' د ' : ''}${toAr(seconds)} ث · السرعة ${toAr(report.wordsPerMinute)} كلمة في الدقيقة`,
    `مدى الحفظ ${toAr(report.memorization)}٪ · الانسيابية ${toAr(report.fluency)}٪`,
    `بنفسك ${toAr(report.shown)} · مرات التوقف ${toAr(report.late)} · بمساعدة القارئ ${toAr(report.helped)} · متجاوزة ${toAr(report.missed)}`,
    ...(report.trouble.length ? ['مواضع التوقف والتعثر:', ...report.trouble.slice(0, 40).map(t => `• ${t.text} — ${stateLabel[t.state] ?? ''} (${surahName(t.surah)} ${toAr(t.ayah)})`)] : []),
  ].join('\n');
  const share = async () => {
    const text = shareText();
    try {
      if (navigator.share) { await navigator.share({ title: 'تقرير التسميع', text }); setShared('تمت المشاركة'); return; }
    } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); setShared('نُسخ التقرير — الصقيه حيث تريدين'); } catch { setShared('تعذّرت المشاركة'); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="تقرير التسميع">
      <div className="w-full max-w-md max-h-[90vh] overflow-auto rounded-2xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] p-5 space-y-4 text-right shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-alexandria font-semibold">تقرير التسميع · {pages}</h3>
            <p className="text-xs text-[#686259] dark:text-[#A69E91]">{toAr(report.total)} كلمة في {minutes ? toAr(minutes) + ' د ' : ''}{toAr(seconds)} ث · {toAr(report.wordsPerMinute)} كلمة في الدقيقة</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="p-1.5"><X size={18} /></button>
        </div>
        <Meter label="مدى الحفظ" value={report.memorization} note="الكلمات التي قلتِها بنفسك، مع خصم بسيط لما تأخرتِ فيه أو أكمله القارئ." />
        <Meter label="انسيابية القراءة" value={report.fluency} note="تقدير أولي من التوقفات والمساعدة. النسخة تحت التدريب، ولا تقيس أحكام التجويد بعد." />
        <div className="grid grid-cols-4 gap-2 text-center text-xs">
          {[['بنفسك', report.shown], ['بعد تأخر', report.late], ['بمساعدة', report.helped], ['متجاوزة', report.missed]].map(([label, n]) =>
            <div key={label as string} className="rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] py-2"><b className="block text-base tabular-nums">{toAr(n as number)}</b>{label}</div>)}
        </div>
        {report.trouble.length > 0 && <div className="space-y-1.5">
          <h4 className="text-sm font-semibold">مواضع للمراجعة</h4>
          <ul className="max-h-48 overflow-auto space-y-1 text-sm">
            {report.trouble.slice(0, 40).map((t, i) => <li key={i} className="flex items-center justify-between gap-2 border-b border-[#E5E1D8] dark:border-[#2C2A26] py-1">
              <span className="font-quran text-base">{t.text}</span>
              <span className="text-[11px] text-[#686259] dark:text-[#A69E91] whitespace-nowrap">{stateLabel[t.state] ?? ''} · {SURAHS_META.find(s => s.number === t.surah)?.name} {toAr(t.ayah)}</span>
            </li>)}
          </ul>
        </div>}
        <p className="text-[11px] rounded-lg bg-[#FFF4E5] dark:bg-[#3A2A14] text-[#7A4A12] dark:text-[#F0C68A] px-3 py-2">النسخة تحت التدريب: التعرّف على الصوت عام وليس مخصصًا للتلاوة، فقد يخطئ في بعض الكلمات.</p>
        <div className="flex gap-2">
          <button type="button" onClick={onRetry} className="flex-1 rounded-lg bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] py-2.5 text-sm font-semibold">إعادة التسميع</button>
          <button type="button" onClick={() => void share()} className="rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] px-3 py-2.5 text-sm inline-flex items-center gap-1.5"><Share2 size={14} /> مشاركة التقرير</button>
          <button type="button" onClick={onClose} className="rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] px-4 py-2.5 text-sm">تم</button>
        </div>
        {shared && <p role="status" className="text-[11px] text-center text-[#686259] dark:text-[#A69E91]">{shared}</p>}
      </div>
    </div>
  );
}
