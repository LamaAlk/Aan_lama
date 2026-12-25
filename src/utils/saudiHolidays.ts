/* إجازات 1448هـ (2026–2027) لعارض التقويم في مرقوم. تُحدَّث كل عام دراسي.
   الرسمية: مواعيد القطاع الخاص حسب أم القرى، والعيدان متوقعان حتى إعلان الرؤية.
   المدارس: تقويم مكة والمدينة وجدة والطائف (يختلف عن بقية المناطق).
   الجامعة: جامعة طيبة، من مصدر طلابي غير رسمي. */
export type HolidayKind = 'official' | 'school' | 'university';
export type Holiday = { kind: HolidayKind; name: string; from: string; to: string; expected?: boolean };

export const HOLIDAY_KINDS: Record<HolidayKind, { name: string; color: string }> = {
  official: { name: 'رسمية', color: '#d0453a' },
  school: { name: 'المدارس', color: '#0070C0' },
  university: { name: 'الجامعة', color: '#8a5cc0' },
};

const LIST: Holiday[] = [
  { kind: 'official', name: 'عيد الفطر', from: '2027-03-09', to: '2027-03-12', expected: true },
  { kind: 'official', name: 'عيد الأضحى', from: '2027-05-15', to: '2027-05-18', expected: true },
  { kind: 'school', name: 'اليوم الوطني', from: '2026-09-23', to: '2026-09-26' },
  { kind: 'school', name: 'إجازة إضافية', from: '2026-10-23', to: '2026-10-25' },
  { kind: 'school', name: 'الخريف', from: '2026-11-20', to: '2026-11-28' },
  { kind: 'school', name: 'منتصف العام', from: '2027-01-08', to: '2027-01-16' },
  { kind: 'school', name: 'يوم التأسيس', from: '2027-02-19', to: '2027-02-22' },
  { kind: 'school', name: 'عيد الفطر', from: '2027-02-26', to: '2027-03-13' },
  { kind: 'school', name: 'عيد الأضحى', from: '2027-04-30', to: '2027-05-22' },
  { kind: 'school', name: 'نهاية العام', from: '2027-07-02', to: '2027-08-28' },
  { kind: 'university', name: 'اليوم الوطني', from: '2026-09-23', to: '2026-09-26' },
  { kind: 'university', name: 'الخريف', from: '2026-11-19', to: '2026-11-28' },
  { kind: 'university', name: 'منتصف العام', from: '2027-01-07', to: '2027-01-16' },
  { kind: 'university', name: 'يوم التأسيس', from: '2027-02-18', to: '2027-02-22' },
  { kind: 'university', name: 'عيد الفطر', from: '2027-02-25', to: '2027-03-13' },
  { kind: 'university', name: 'عيد الأضحى', from: '2027-05-06', to: '2027-05-22' },
];

/** اليومان الوطنيان ثابتان ميلاديًا كل عام. */
const fixed = (year: number): Holiday[] => [
  { kind: 'official', name: 'يوم التأسيس', from: `${year}-02-22`, to: `${year}-02-22` },
  { kind: 'official', name: 'اليوم الوطني', from: `${year}-09-23`, to: `${year}-09-23` },
];

export const holidaysOn = (day: string): Holiday[] =>
  [...fixed(Number(day.slice(0, 4))), ...LIST].filter((h) => h.from <= day && day <= h.to);

/** أقرب إجازة تبدأ بعد هذا اليوم. */
export const nextHoliday = (day: string): Holiday | undefined => {
  const year = Number(day.slice(0, 4));
  return [...fixed(year), ...fixed(year + 1), ...LIST].filter((h) => h.from > day).sort((a, b) => a.from.localeCompare(b.from))[0];
};
