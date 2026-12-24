import React, { useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { getSurahByNumber, SURAHS, toArabicDigits, TOTAL_MUSHAF_PAGES } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { Khatma, KhatmaDirection, nextKhatmaPage } from '../utils/khatma';
import { completedDays, DailyPlan, dayKey, dayOfPlan, nextPlanPage, planPageCount } from '../utils/plans';

export interface PlanProps {
  khatma: Khatma | null;
  onStartKhatma: (direction: KhatmaDirection) => void;
  onCancelKhatma: () => void;
  plans: DailyPlan[];
  onAddPlan: (plan: Pick<DailyPlan, 'title' | 'startPage' | 'endPage' | 'days'>) => void;
  onRemovePlan: (id: string) => void;
  onJump: (page: number) => void;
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
    if (!(count >= 1)) return setError('حددي المدة بالأيام');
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
        return setError('تعذّر تحميل الآيات، تأكدي من الاتصال');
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

/** The «تسجيل خطة» drop-down. `floating` lays it over the page; otherwise it opens in place. */
export const PlanMenu: React.FC<PlanProps & { floating?: boolean }> = (props) => {
  const { khatma, plans, floating } = props;
  const [view, setView] = useState<'closed' | 'menu' | 'khatma' | 'add'>('closed');
  const khatmaRunning = khatma !== null && khatma.finishedAt === null;

  const startKhatma = (direction: KhatmaDirection) => {
    setView('closed');
    props.onStartKhatma(direction);
    props.onJump(direction === 'start' ? 1 : TOTAL_MUSHAF_PAGES);
  };
  const startBaqarah = () => {
    const s = getSurahByNumber(2);
    setView('closed');
    props.onAddPlan({ title: BAQARAH, startPage: s.startPage, endPage: s.endPage, days: 30 });
    props.onJump(s.startPage);
  };

  return (
    <div className="relative text-right">
      <button
        type="button"
        aria-expanded={view !== 'closed'}
        onClick={() => setView(view === 'closed' ? 'menu' : 'closed')}
        className={`${solid} inline-flex items-center gap-1`}
      >
        تسجيل خطة
        <ChevronDown className="w-3 h-3" />
      </button>
      {view !== 'closed' && (
        <div className={`${floating ? 'absolute right-0 top-full mt-1 w-64 z-50' : 'mt-1 w-full'} rounded-xl overflow-hidden bg-white dark:bg-[#1E1B17] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.35)]`}>
          {view === 'menu' && (
            <>
              <button type="button" className={item} disabled={khatmaRunning} onClick={() => setView('khatma')}>الختمة</button>
              <button type="button" className={item} disabled={plans.some((p) => p.title === BAQARAH && dayOfPlan(p) <= p.days)} onClick={startBaqarah}>{BAQARAH}</button>
              <button type="button" className={`${item} flex items-center gap-1`} onClick={() => setView('add')}><Plus className="w-3 h-3" />إضافة هدف</button>
            </>
          )}
          {view === 'khatma' && (
            <>
              <button type="button" className={item} onClick={() => startKhatma('start')}>الختمة من البداية</button>
              <button type="button" className={item} onClick={() => startKhatma('end')}>الختمة من النهاية</button>
              <button type="button" className={`${item} !text-neutral-500`} onClick={() => setView('menu')}>رجوع</button>
            </>
          )}
          {view === 'add' && <AddGoalForm onAdd={props.onAddPlan} onClose={() => setView('closed')} />}
        </div>
      )}
    </div>
  );
};

const Row: React.FC<{ title: string; note: string; ratio: number; page: number | null; onJump: (p: number) => void; onCancel: () => void }> = ({ title, note, ratio, page, onJump, onCancel }) => {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="tabular-nums">
      <div className="flex items-center justify-between gap-1.5">
        <div className="min-w-0 leading-tight">
          <div className="text-[10.5px] font-bold text-[#1C1917] dark:text-[#F2ECE0] truncate">{title}</div>
          <div className="text-[8.5px] text-neutral-500 truncate">{note}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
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
      <div className="mt-0.5 w-full h-[3px] rounded-full bg-neutral-200 dark:bg-[#2D2821] overflow-hidden">
        <div className="h-full bg-[#15803D] dark:bg-[#4ADE80]" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
    </div>
  );
};

/** The registered plans and how far each has got; nothing when there are none. */
export const PlanList: React.FC<PlanProps> = (props) => {
  const { khatma, plans } = props;
  if (!khatma && plans.length === 0) return null;
  return (
    <div className="w-full max-h-[76px] overflow-y-auto space-y-1 text-right">
      {khatma && (
        <Row
          title={`الختمة ${toArabicDigits(khatma.number)}`}
          note={khatma.finishedAt !== null ? 'تمت الختمة' : `${toArabicDigits(khatma.done)} من ${toArabicDigits(TOTAL_MUSHAF_PAGES)} · ${khatma.direction === 'start' ? 'من البداية' : 'من النهاية'}`}
          ratio={khatma.done / TOTAL_MUSHAF_PAGES}
          page={khatma.finishedAt !== null ? null : nextKhatmaPage(khatma)}
          onJump={props.onJump}
          onCancel={props.onCancelKhatma}
        />
      )}
      {plans.map((p) => {
        const day = dayOfPlan(p);
        const over = day > p.days;
        const read = (p.log[dayKey()] ?? []).length;
        return (
          <Row
            key={p.id}
            title={p.title}
            note={over
              ? `انتهت المدة · أيام مكتملة ${toArabicDigits(completedDays(p))} من ${toArabicDigits(p.days)}`
              : `اليوم ${toArabicDigits(day)} من ${toArabicDigits(p.days)} · ${read >= planPageCount(p) ? 'تم ورد اليوم' : `قرأتِ ${toArabicDigits(read)} من ${toArabicDigits(planPageCount(p))} صفحة`}`}
            ratio={read / planPageCount(p)}
            page={over ? null : nextPlanPage(p)}
            onJump={props.onJump}
            onCancel={() => props.onRemovePlan(p.id)}
          />
        );
      })}
    </div>
  );
};
