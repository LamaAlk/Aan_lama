import React, { useEffect, useState } from 'react';
import { Award, BookOpen, Shield, X, Check } from 'lucide-react';
import { AppState, SessionRecord } from '../types';
import { getJuzForPage, getSurahForPage } from '../utils/quranData';

interface ManualEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDateStr?: string;
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}

type EntryKind = 'quran' | 'adhkar' | 'misbaha';

export const ManualEntryModal: React.FC<ManualEntryModalProps> = ({
  isOpen,
  onClose,
  initialDateStr,
  state,
  onUpdateState,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [kind, setKind] = useState<EntryKind>('quran');
  const [dateStr, setDateStr] = useState<string>(initialDateStr || todayStr);
  const [timeStr, setTimeStr] = useState<string>(() => {
    const n = new Date();
    return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
  });

  // Quran manual entry state
  const [fromPage, setFromPage] = useState<number>(state.page || 1);
  const [toPage, setToPage] = useState<number>(Math.min(604, (state.page || 1) + 3));
  const [durationMins, setDurationMins] = useState<number>(10);
  const [timeUnknown, setTimeUnknown] = useState<boolean>(false);
  const [updateBookmarkPos, setUpdateBookmarkPos] = useState<boolean>(true);

  // Adhkar state
  const [adhkarPeriod, setAdhkarPeriod] = useState<'morning' | 'evening' | 'both'>('morning');

  // Misbaha state
  const [dhikrTitle, setDhikrTitle] = useState<string>('استغفار');
  const [dhikrCount, setDhikrCount] = useState<number>(100);
  const [dhikrMins, setDhikrMins] = useState<number>(5);

  useEffect(() => {
    if (isOpen) {
      setDateStr(initialDateStr || new Date().toISOString().split('T')[0]);
      setFromPage(state.page || 1);
      setToPage(Math.min(604, (state.page || 1) + 3));
    }
  }, [isOpen, initialDateStr, state.page]);

  if (!isOpen) return null;

  const safeFrom = Math.max(1, Math.min(604, Math.min(fromPage, toPage)));
  const safeTo = Math.max(1, Math.min(604, Math.max(fromPage, toPage)));
  const pagesCount = safeTo - safeFrom + 1;
  const startSurah = getSurahForPage(safeFrom);
  const endSurah = getSurahForPage(safeTo);
  const juzNum = getJuzForPage(safeTo);

  const buildTimestamp = (dStr: string, tStr: string): number => {
    const [y, m, d] = dStr.split('-').map(Number);
    const [hh, mm] = tStr.split(':').map(Number);
    const dt = new Date(y || 2026, (m || 1) - 1, d || 1, hh || 12, mm || 0, 0, 0);
    return dt.getTime();
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const startMs = buildTimestamp(dateStr, timeStr);

    if (kind === 'quran') {
      const durSec = Math.max(60, Math.round(durationMins * 60));
      const perPageSec = Math.max(15, Math.round(durSec / pagesCount));
      const surahLabel =
        startSurah.number === endSurah.number
          ? `سورة ${startSurah.name}`
          : `${startSurah.name} – ${endSurah.name}`;

      const newSession: SessionRecord = {
        id: `manual_q_${Date.now()}`,
        type: 'quran',
        title: `${surahLabel} (${pagesCount} ص)`,
        details: `قراءة ورقية يدوية · ص ${safeFrom}–${safeTo}`,
        page: safeTo,
        startPoint: safeFrom,
        endPoint: safeTo,
        planRefId: state.projects?.[0]?.id || 'proj_khatma_10',
        entrySource: 'manual',
        startTime: startMs,
        endTime: startMs + durSec * 1000,
        durationSeconds: durSec,
        date: dateStr,
      };

      if (timeUnknown) {
        // لا وقت ولا مدة مخترعة: تُحسب الصفحات ليومها فقط
        const at = dateStr === new Date().toLocaleDateString('en-CA') ? buildTimestamp(dateStr, '00:01') : buildTimestamp(dateStr, '12:00');
        Object.assign(newSession, { title: `قراءة قرآن · ص ${safeFrom}–${safeTo} · ${surahLabel}`, timeUnknown: true, startTime: at, endTime: at, durationSeconds: 0 });
      }

      onUpdateState((prev) => {
        const nextLogs = { ...(prev.logs || {}) };
        if (!timeUnknown) for (let p = safeFrom; p <= safeTo; p++) {
          nextLogs[p] = {
            dur: perPageSec,
            date: dateStr,
            timestamp: startMs + (p - safeFrom) * perPageSec * 1000,
          };
        }

        const nextProjects = (prev.projects || []).map((proj) => {
          if (!proj.id.includes('khatma')) return proj;
          return {
            ...proj,
            tasks: proj.tasks.map((task) => {
              if (task.taskType === 'khatma') {
                const updatedCount = Math.min(
                  task.totalProjectTarget || 604,
                  task.completedCount + pagesCount
                );
                return {
                  ...task,
                  completedCount: updatedCount,
                  isDone: updatedCount >= (task.totalProjectTarget || 604),
                };
              }
              return task;
            }),
          };
        });

        return {
          ...prev,
          page: updateBookmarkPos ? Math.max(prev.page, safeTo) : prev.page,
          logs: nextLogs,
          sessions: [newSession, ...(prev.sessions || [])],
          projects: nextProjects,
        };
      });
      onClose();
      return;
    }

    if (kind === 'adhkar') {
      const periodsToAdd: ('morning' | 'evening')[] =
        adhkarPeriod === 'both' ? ['morning', 'evening'] : [adhkarPeriod];

      const created: SessionRecord[] = periodsToAdd.map((p, idx) => {
        const [y, m, d] = dateStr.split('-').map(Number);
        const dt = new Date(y || 2026, (m || 1) - 1, d || 1, p === 'morning' ? 7 : 16, 30, 0, 0);
        const ts = dt.getTime();
        return {
          id: `manual_w_${p}_${Date.now()}_${idx}`,
          type: 'wird',
          title: p === 'morning' ? 'أذكار الصباح كاملة' : 'أذكار المساء كاملة',
          details: p === 'morning' ? 'محصّن (إدخال يدوي)' : 'يوم محصّن (إدخال يدوي)',
          count: 100,
          startPoint: 0,
          endPoint: 100,
          planRefId: 'proj_muhassan',
          entrySource: 'manual',
          startTime: ts,
          endTime: ts + 600000,
          durationSeconds: 600,
          date: dateStr,
        };
      });

      onUpdateState((prev) => ({
        ...prev,
        sessions: [...created, ...(prev.sessions || [])],
        independentTasks: (prev.independentTasks || []).map((t) => {
          if (
            dateStr === todayStr &&
            t.id === 'ind_morning_adhkar' &&
            periodsToAdd.includes('morning')
          ) {
            return { ...t, completedToday: Math.max(1, t.completedToday) };
          }
          if (
            dateStr === todayStr &&
            t.id === 'ind_evening_adhkar' &&
            periodsToAdd.includes('evening')
          ) {
            return { ...t, completedToday: Math.max(1, t.completedToday) };
          }
          return t;
        }),
      }));
      onClose();
      return;
    }

    // Misbaha / Dhikr manual entry
    const durSec = Math.max(60, Math.round(dhikrMins * 60));
    const countVal = Math.max(1, Math.round(dhikrCount));
    const newSession: SessionRecord = {
      id: `manual_m_${Date.now()}`,
      type: 'misbaha',
      title: dhikrTitle,
      details: `${dhikrTitle} (${countVal} مرة · إدخال يدوي)`,
      count: countVal,
      startPoint: 0,
      endPoint: countVal,
      planRefId: 'ind_general_dhikr',
      entrySource: 'manual',
      startTime: startMs,
      endTime: startMs + durSec * 1000,
      durationSeconds: durSec,
      date: dateStr,
    };

    onUpdateState((prev) => ({
      ...prev,
      sessions: [newSession, ...(prev.sessions || [])],
      misbahas: (prev.misbahas || []).map((m) =>
        m.title.includes(dhikrTitle) || (dhikrTitle === 'استغفار' && m.title.includes('استغفر'))
          ? { ...m, count: m.count + countVal }
          : m
      ),
    }));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1C1B22]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-2xl p-4 shadow-2xl space-y-3.5 text-[#49494A] dark:text-[#F4F4F6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold font-alexandria">تسجيل قراءة يدوية</h2>
            <p className="text-[10px] text-[#6A6A70] dark:text-[#C9C3D8]">
              للقراءة من المصحف الورقي أو الأذكار اليومية
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-[#EEEEF0] dark:bg-[#282631] flex items-center justify-center cursor-pointer hover:opacity-80"
            aria-label="إغلاق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Entry Type Selector */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#EEEEF0] dark:bg-[#282631]">
          {(
            [
              { id: 'quran', label: 'القرآن', icon: <BookOpen className="w-3 h-3" /> },
              { id: 'adhkar', label: 'الأذكار', icon: <Shield className="w-3 h-3" /> },
              { id: 'misbaha', label: 'المسبحة', icon: <Award className="w-3 h-3" /> },
            ] as { id: EntryKind; label: string; icon: React.ReactNode }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              className={`h-8 rounded-lg text-[11px] font-alexandria font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                kind === item.id
                  ? 'bg-[#E4EFEA] dark:bg-[#24322B] text-[#444846] dark:text-[#EFF6F3]'
                  : 'text-[#6A6A70] dark:text-[#C9C3D8]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          {/* Date & Time Row */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8] block mb-1">
                التاريخ
              </label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-[11px] font-mono focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8] block mb-1">
                الوقت
              </label>
              <input
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                required
                className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-[11px] font-mono focus:outline-none"
              />
            </div>
          </div>

          {kind === 'quran' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8] block mb-1">
                    من صفحة
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={fromPage}
                    onChange={(e) => setFromPage(Math.max(1, Math.min(604, Number(e.target.value) || 1)))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8] block mb-1">
                    إلى صفحة
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={toPage}
                    onChange={(e) => setToPage(Math.max(1, Math.min(604, Number(e.target.value) || 1)))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono font-bold focus:outline-none"
                  />
                </div>
              </div>

              {/* Instant Surah / Juz Summary */}
              <div className="px-3 py-1.5 rounded-xl bg-[#EFF6F3] dark:bg-[#282631] flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#484A49] dark:text-[#EFF6F3]">
                  {startSurah.name}
                  {endSurah.number !== startSurah.number ? ` ← ${endSurah.name}` : ''} · ج {juzNum}
                </span>
                <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-[#E4EFEA] text-[#444846] dark:bg-[#24322B] dark:text-[#EFF6F3]">
                  {pagesCount} ص
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8]">
                    المدة (بالدقائق)
                  </label>
                  <div className="flex gap-1">
                    {[5, 10, 20, 30].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDurationMins(m)}
                        className={`px-2 py-0.5 rounded-md text-[9px] font-mono cursor-pointer ${
                          durationMins === m
                            ? 'bg-[#E4EFEA] dark:bg-[#24322B] text-[#444846] dark:text-[#EFF6F3] font-bold'
                            : 'bg-[#EEEEF0] dark:bg-[#282631]'
                        }`}
                      >
                        {m}د
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={durationMins}
                  onChange={(e) => setDurationMins(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono font-bold focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-[11px] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={updateBookmarkPos}
                  onChange={(e) => setUpdateBookmarkPos(e.target.checked)}
                  className="accent-[#444846] w-3.5 h-3.5 rounded"
                />
                <span>تحديث علامة توقف الختمة إلى ص {safeTo}</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] cursor-pointer select-none">
                <input type="checkbox" checked={timeUnknown} onChange={(e) => setTimeUnknown(e.target.checked)} className="accent-[#444846] w-3.5 h-3.5 rounded" />
                <span>لا أعرف الوقت والمدة</span>
              </label>
            </>
          )}

          {kind === 'adhkar' && (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'morning', label: 'أذكار الصباح' },
                  { id: 'evening', label: 'أذكار المساء' },
                  { id: 'both', label: 'الصباح والمساء' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAdhkarPeriod(opt.id)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-alexandria font-semibold cursor-pointer ${
                    adhkarPeriod === opt.id
                      ? 'bg-[#E6E2F0] text-[#454448] dark:bg-[#2F2B3B] dark:text-[#EFEBF7]'
                      : 'bg-[#EFEBF7] dark:bg-[#282631] text-[#48474A] dark:text-[#D5CFE3]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {kind === 'misbaha' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {['استغفار', 'سبحان الله', 'الحمد لله', 'الله أكبر', 'الصلاة على النبي'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDhikrTitle(d)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-alexandria cursor-pointer ${
                      dhikrTitle === d
                        ? 'bg-[#E3ECF7] text-[#44474A] dark:bg-[#242F3D] dark:text-[#EDF3FA] font-semibold'
                        : 'bg-[#EDF3FA] dark:bg-[#282631] text-[#47494B] dark:text-[#C8D5E5]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8] block mb-1">
                    العدد
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={dhikrCount}
                    onChange={(e) => setDhikrCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-medium text-[#5C5B66] dark:text-[#C9C3D8] block mb-1">
                    المدة (د)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={dhikrMins}
                    onChange={(e) => setDhikrMins(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono font-bold focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex gap-1.5">
                {[100, 300, 500, 1000].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDhikrCount(c)}
                    className={`flex-1 py-1 rounded-lg text-[10px] font-mono cursor-pointer ${
                      dhikrCount === c
                        ? 'bg-[#E3ECF7] text-[#44474A] dark:bg-[#242F3D] dark:text-[#EDF3FA] font-bold'
                        : 'bg-[#EDF3FA] dark:bg-[#282631] text-[#47494B] dark:text-[#C8D5E5]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          <button
            type="submit"
            className="w-full h-9 rounded-xl bg-[#E4EFEA] dark:bg-[#24322B] text-[#444846] dark:text-[#EFF6F3] font-alexandria font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 transition-opacity"
          >
            <Check className="w-3.5 h-3.5" />
            <span>حفظ في السجل</span>
          </button>
        </form>
      </div>
    </div>
  );
};
