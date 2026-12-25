import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { formatClockArabic, getSurahByNumber, SURAHS, toArabicDigits, TOTAL_MUSHAF_PAGES } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { Khatma, KhatmaDirection, nextKhatmaPage } from '../utils/khatma';
import { DailyPlan, dayKey, dayOfPlan, nextPlanPage, planPageCount } from '../utils/plans';

export interface PlanProps {
  khatma: Khatma | null;
  onStartKhatma: (direction: KhatmaDirection) => void;
  onCancelKhatma: () => void;
  plans: DailyPlan[];
  onAddPlan: (plan: Pick<DailyPlan, 'title' | 'startPage' | 'endPage' | 'days'>) => void;
  onRemovePlan: (id: string) => void;
  onJump: (page: number) => void;
  /** Her current recording and what was already added to each plan. */
  recordSeconds: number;
  recorded: Record<string, { seconds: number; words: number; pages: number }>;
  onAddRecord: (planId: string) => void;
}

const solid = 'rounded-lg bg-[#15803D] dark:bg-[#2E7D4F] text-white text-[11px] font-semibold px-3 py-1 cursor-pointer disabled:opacity-40';
const item = 'w-full text-right px-3 py-2 text-[11.5px] font-semibold text-[#1C1917] dark:text-[#F2ECE0] hover:bg-neutral-100 dark:hover:bg-[#2B2720] cursor-pointer disabled:opacity-40 disabled:cursor-default';
const field = 'rounded-md bg-neutral-100 dark:bg-[#2B2720] text-[#1C1917] dark:text-[#F2ECE0] text-[12px] px-2 py-1 min-w-0';

const BAQARAH = 'سورة البقرة يومياً لمدة شهر';

/** Surah (whole or some ayahs) and a number of days. */
const AddGoalForm: React.FC<{ onAdd: PlanProps['onAddPlan']; onClose: () => void }> = ({ onAdd, onClose }) => {
  const [surahNumber, setSurahNumber] = useState(2);
  const [byAyahs, setByAyahs] = useState(false);
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('10');
  const [days, setDays] = useState('30');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const surah = getSurahByNumber(surahNumber);

  const save = async () => {
    const count = parseInt(days, 10);
    if (!(count >= 1)) return setError('تحديد المدة بالأيام');
    let title = `سورة ${surah.name.replace(/^سورة\s+/, '')}`;
    let startPage = surah.startPage;
    let endPage = surah.endPage;
    if (byAyahs) {
      const a = parseInt(from, 10);
      const b = parseInt(to, 10);
      if (!(a >= 1 && b >= a && b <= surah.ayahCount)) {
        return setError(`الآيات من ١ إلى ${toArabicDigits(surah.ayahCount)}`);
      }
      setBusy(true);
      try {
        const ayahs = await fetchSurahAyahRange(surahNumber, a, b, []);
        if (ayahs.length !== b - a + 1) throw new Error('incomplete');
        startPage = ayahs[0].page;
        endPage = ayahs[ayahs.length - 1].page;
      } catch {
        setBusy(false);
        return setError('تعذّر تحميل الآيات، يلزم التحقق من الاتصال');
      }
      title += ` (${toArabicDigits(a)}–${toArabicDigits(b)})`;
    }
    onAdd({ title, startPage, endPage, days: count });
    onClose();
  };

  return (
    <div className="p-2.5 space-y-2 text-right text-[11px] text-[#1C1917] dark:text-[#F2ECE0]">
      <div className="font-bold">هدف يومي</div>
      <select aria-label="السورة" className={`${field} w-full`} value={surahNumber} onChange={(e) => { setSurahNumber(Number(e.target.value)); setError(''); }}>
        {SURAHS.map((s) => (
          <option key={s.number} value={s.number}>{toArabicDigits(s.number)}. {s.name}</option>
        ))}
      </select>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1 cursor-pointer"><input type="radio" checked={!byAyahs} onChange={() => setByAyahs(false)} />السورة كاملة</label>
        <label className="flex items-center gap-1 cursor-pointer"><input type="radio" checked={byAyahs} onChange={() => setByAyahs(true)} />آيات</label>
      </div>
      {byAyahs && (
        <div className="flex items-center gap-1.5">
          <span>من</span>
          <input aria-label="من آية" inputMode="numeric" className={`${field} w-14`} value={from} onChange={(e) => setFrom(e.target.value)} />
          <span>إلى</span>
          <input aria-label="إلى آية" inputMode="numeric" className={`${field} w-14`} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <span>المدة</span>
        <input aria-label="المدة بالأيام" inputMode="numeric" className={`${field} w-14`} value={days} onChange={(e) => setDays(e.target.value)} />
        <span>يوم</span>
      </div>
      {error && <div className="text-red-600">{error}</div>}
      <div className="flex gap-1.5">
        <button type="button" className={solid} disabled={busy} onClick={save}>{busy ? 'لحظة...' : 'حفظ الهدف'}</button>
        <button type="button" className="text-neutral-500 px-2 cursor-pointer" onClick={onClose}>رجوع</button>
      </div>
    </div>
  );
};

const percent = (ratio: number) => {
  const v = Math.min(100, ratio * 100);
  return v > 0 && v < 1 ? '<١٪' : `${toArabicDigits(Math.floor(v))}٪`;
};

const Row: React.FC<{ title: string; note: string; ratio: number; page: number | null; onJump: (p: number) => void; onCancel: () => void; recorded?: { seconds: number; words: number; pages: number }; onAddRecord?: () => void }> = ({ title, note, ratio, page, onJump, onCancel, recorded, onAddRecord }) => {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="px-3 py-1.5 tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 leading-tight">
          <div className="text-[11.5px] font-bold truncate">{title}</div>
          <div className="text-[9px] text-neutral-500 truncate">{note}</div>
          {recorded && (
            <div className="text-[9px] text-neutral-500 truncate">
              التسجيلات: {formatClockArabic(recorded.seconds)} · {toArabicDigits(recorded.pages)} صفحة · {toArabicDigits(recorded.words)} كلمة
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[13px] font-bold text-[#15803D] dark:text-[#4ADE80]">{percent(ratio)}</span>
          {onAddRecord && <button type="button" className={`${solid} !text-[10px] !px-2 !py-0.5`} onClick={onAddRecord}>+ التسجيلة</button>}
          {page !== null && <button type="button" className={`${solid} !text-[10px] !px-2 !py-0.5`} onClick={() => onJump(page)}>متابعة</button>}
          <button
            type="button"
            className="text-[9px] text-neutral-500 px-1 cursor-pointer"
            onClick={() => (confirming ? (setConfirming(false), onCancel()) : setConfirming(true))}
            onBlur={() => setConfirming(false)}
          >
            {confirming ? 'تأكيد الإلغاء' : 'إلغاء'}
          </button>
        </div>
      </div>
      <div className="mt-1 w-full h-[3px] rounded-full bg-neutral-200 dark:bg-[#2D2821] overflow-hidden">
        <div className="h-full bg-[#15803D] dark:bg-[#4ADE80]" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
    </div>
  );
};

/** «تسجيل خطة»: the saved plans, each with how much of it is done, then the ways to add one. */
export const PlanSheet: React.FC<PlanProps & { onClose: () => void }> = (props) => {
  const { khatma, plans, onClose } = props;
  const [view, setView] = useState<'menu' | 'khatma' | 'add'>('menu');
  const khatmaRunning = khatma !== null && khatma.finishedAt === null;

  const jump = (page: number) => {
    onClose();
    props.onJump(page);
  };
  const startKhatma = (direction: KhatmaDirection) => {
    props.onStartKhatma(direction);
    jump(direction === 'start' ? 1 : TOTAL_MUSHAF_PAGES);
  };
  const startBaqarah = () => {
    const s = getSurahByNumber(2);
    props.onAddPlan({ title: BAQARAH, startPage: s.startPage, endPage: s.endPage, days: 30 });
    jump(s.startPage);
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/30" onClick={onClose}>
      <div
        dir="rtl"
        role="dialog"
        aria-label="تسجيل خطة"
        onClick={(e) => e.stopPropagation()}
        className="absolute top-2 left-2 right-2 mx-auto max-w-sm max-h-[85%] overflow-y-auto rounded-2xl bg-white dark:bg-[#1E1B17] text-[#1C1917] dark:text-[#F2ECE0] shadow-2xl text-right"
      >
        <div className="flex items-center justify-between px-3 pt-2">
          <span className="text-[13px] font-bold">تسجيل خطة</span>
          <button type="button" aria-label="إغلاق" className="w-6 h-6 inline-flex items-center justify-center cursor-pointer" onClick={onClose}><X className="w-4 h-4" /></button>
        </div>
        {view === 'menu' && (
          <>
            {(khatma || plans.length > 0) && (
              <div className="pb-1">
                <div className="px-3 pt-1 text-[9.5px] text-neutral-500">الخطط المحفوظة</div>
                {khatma && (
                  <Row
                    title={`الختمة ${toArabicDigits(khatma.number)}`}
                    note={khatma.finishedAt !== null ? 'تمت الختمة' : `${toArabicDigits(khatma.done)} من ${toArabicDigits(TOTAL_MUSHAF_PAGES)} · ${khatma.direction === 'start' ? 'من البداية' : 'من النهاية'}`}
                    ratio={khatma.done / TOTAL_MUSHAF_PAGES}
                    page={khatma.finishedAt !== null ? null : nextKhatmaPage(khatma)}
                    onJump={jump}
                    onCancel={props.onCancelKhatma}
                    recorded={props.recorded[`khatma-${khatma.number}`]}
                    onAddRecord={props.recordSeconds > 0 && khatma.finishedAt === null ? () => props.onAddRecord(`khatma-${khatma.number}`) : undefined}
                  />
                )}
                {plans.map((p) => {
                  const day = dayOfPlan(p);
                  const over = day > p.days;
                  const total = planPageCount(p);
                  const today = (p.log[dayKey()] ?? []).length;
                  const all = (Object.values(p.log) as number[][]).reduce((sum, pages) => sum + pages.length, 0);
                  return (
                    <Row
                      key={p.id}
                      title={p.title}
                      note={over ? 'انتهت المدة' : `اليوم ${toArabicDigits(day)} من ${toArabicDigits(p.days)} · ${today >= total ? 'تم ورد اليوم' : `ورد اليوم ${toArabicDigits(today)} من ${toArabicDigits(total)} صفحة`}`}
                      ratio={all / (total * p.days)}
                      page={over ? null : nextPlanPage(p) ?? p.startPage}
                      onJump={jump}
                      onCancel={() => props.onRemovePlan(p.id)}
                      recorded={props.recorded[p.id]}
                      onAddRecord={props.recordSeconds > 0 && !over ? () => props.onAddRecord(p.id) : undefined}
                    />
                  );
                })}
              </div>
            )}
            <div className="border-t border-neutral-200 dark:border-[#2E2922]">
              <button type="button" className={item} disabled={khatmaRunning} onClick={() => setView('khatma')}>الختمة</button>
              <button type="button" className={item} disabled={plans.some((p) => p.title === BAQARAH && dayOfPlan(p) <= p.days)} onClick={startBaqarah}>{BAQARAH}</button>
              <button type="button" className={`${item} flex items-center gap-1`} onClick={() => setView('add')}><Plus className="w-3 h-3" />إضافة هدف</button>
            </div>
          </>
        )}
        {view === 'khatma' && (
          <>
            <button type="button" className={item} onClick={() => startKhatma('start')}>الختمة من البداية</button>
            <button type="button" className={item} onClick={() => startKhatma('end')}>الختمة من النهاية</button>
            <button type="button" className={`${item} !text-neutral-500`} onClick={() => setView('menu')}>رجوع</button>
          </>
        )}
        {view === 'add' && <AddGoalForm onAdd={props.onAddPlan} onClose={() => setView('menu')} />}
      </div>
    </div>,
    document.body
  );
};
