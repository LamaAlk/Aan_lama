/** جدول أخضر صغير فوق الصفحة: متوسط قراءتك، وكم بقي على نهاية السورة والقرآن. */
import React from 'react';
import { AlarmClock } from 'lucide-react';
import { formatClockArabic, toArabicDigits } from '../data/surahs';
import type { Pace } from '../utils/readAloud';

const WORDS_PER_PAGE = 128;

interface PaceStripProps {
  pace: Pace;
  pageWords: number;
  pagesShown: number;
  surahWordsLeft: number;
  quranWordsLeft: number;
  /** متوسط الصفحة من مدة المكوث، يُستعمل قبل أي قياس بالمايك */
  dwellSecondsPerPage: number;
  dwellIsMeasured: boolean;
}

/** دون الساعة بالدقائق، ومن ٦٠ دقيقة فأكثر ساعة:دقيقة */
const minutes = (seconds: number) => {
  const m = Math.ceil(seconds / 60);
  return m < 60 ? `${toArabicDigits(m)} د` : `${toArabicDigits(Math.floor(m / 60))}:${toArabicDigits(String(m % 60).padStart(2, '0'))} س`;
};

export const PaceStrip: React.FC<PaceStripProps> = ({ pace, pageWords, pagesShown, surahWordsLeft, quranWordsLeft, dwellSecondsPerPage, dwellIsMeasured }) => {
  const byMic = pace.words >= 5;
  // لا شيء مقاس (أول مرة أو بعد التصفير): كل الأرقام صفر حتى تتكوّن من قراءتك
  const pageSeconds = dwellIsMeasured ? dwellSecondsPerPage : 0;
  const perWord = byMic ? pace.ms / 1000 / pace.words : pageSeconds / WORDS_PER_PAGE;
  const thisPage = byMic ? perWord * pageWords : pageSeconds * pagesShown;
  const cells: [string, string][] = [
    [pagesShown > 1 ? 'متوسط قراءتك للصفحتين' : 'متوسط قراءتك لهذه الصفحة', pageWords ? formatClockArabic(thisPage) : '—'],
    ...(byMic
      ? ([
          ['متوسط الكلمة', `${toArabicDigits(perWord.toFixed(1)).replace('.', '٫')} ث`],
          ['متوسط الصفحة', formatClockArabic(perWord * WORDS_PER_PAGE)],
        ] as [string, string][])
      : []),
    ['باقي السورة', minutes(surahWordsLeft * perWord)],
    ['باقي القرآن', minutes(quranWordsLeft * perWord)],
  ];
  const source = byMic ? 'من قراءتك بالمايك' : dwellIsMeasured ? 'من مدة مكوثك في الصفحات' : 'تبدأ من صفر وتتكوّن من قراءتك';

  return (
    <div title={source} className="shrink-0 flex items-center justify-center gap-2 px-2 py-0.5 text-[#15803D] dark:text-[#4ADE80] tabular-nums leading-tight">
      <AlarmClock className="w-4 h-4 shrink-0" aria-hidden="true" />
      <table className="text-center border-separate border-spacing-x-3 border-spacing-y-0">
        <thead>
          <tr>{cells.map(([title]) => <th key={title} scope="col" className="text-[8px] font-medium opacity-80">{title}</th>)}</tr>
        </thead>
        <tbody>
          <tr>{cells.map(([title, value]) => <td key={title} className="text-[11px] font-bold">{value}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
};

export const PaceAlert: React.FC<{ shift: 'fast' | 'slow' | null }> = ({ shift }) =>
  shift && (
    <div role="status" className={`fixed top-2 right-2 z-50 max-w-[240px] rounded-xl bg-white dark:bg-[#23201B] px-3 py-2 text-[13px] font-extrabold text-center shadow-lg ${shift === 'fast' ? 'text-[#00C853]' : 'text-[#FF1744]'}`}>
      {shift === 'fast' ? 'لقد حصلت على تسجيل تسارع' : 'لقد حصلت على تسجيل تباطؤ'}
    </div>
  );
