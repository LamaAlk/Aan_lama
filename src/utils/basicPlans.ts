/**
 * The basic plans every new account (and every first visit) starts with:
 * morning adhkar at 6:00 and evening adhkar at 18:00 (10 minutes each), and a Quran
 * khatma whose total time comes from the reader's average time per page. All editable.
 */
import { AppState, ProjectPlan } from '../types';
import { timeStrToDecimalHour } from './cityPrayerTimes';

const DEFAULT_SECONDS_PER_PAGE = 60; // until there is reading history (604 pages ≈ 10 hours)
const KHATMA_DAYS = 30;

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The basic plans every new account starts with. All of them are editable.
 * @param secondsPerPage the reader's average time per page (defaults to one minute)
 */
export function buildBasicPlans(state: Pick<AppState, 'timeConfig'>, secondsPerPage = DEFAULT_SECONDS_PER_PAGE): ProjectPlan[] {
  const today = new Date().toISOString().slice(0, 10);
  const fajr = state.timeConfig?.prayerWindows?.find((p) => p.name === 'fajr');
  const afterFajr = fajr ? Math.min(23, timeStrToDecimalHour(fajr.startTime) + 0.5) : 5.25;

  const totalHours = Math.round(((604 * secondsPerPage) / 3600) * 10) / 10;
  const khatmaDailyHours = Math.max(0.25, Math.round((totalHours / KHATMA_DAYS) * 4) / 4);

  const nb = (startHour: number, title: string): ProjectPlan['notebook'] => ({
    cover: 'cowhide',
    paperStyle: 'ruled',
    deskBg: 'taupe',
    spreads: [],
    timelineEntriesByDate: {},
    defaultStartHour: startHour,
    coverTitle: title,
  });

  const dhikrPlan = (id: string, name: string, startHour: number, color: ProjectPlan['colorTheme']): ProjectPlan => ({
    id,
    name,
    description: '10 دقائق يوميًا',
    projectCategory: 'daily_dhikr',
    recurrence: 'daily',
    durationDays: 365,
    dailyHours: 10 / 60,
    startDate: today,
    endDate: addDays(today, 364),
    isComplete: false,
    isActivated: true,
    colorTheme: color,
    tasks: [
      {
        id: `${id}_t1`,
        projectId: id,
        title: name,
        taskType: 'text',
        dailyTarget: 1,
        totalProjectTarget: 365,
        completedCount: 0,
        isDone: false,
      },
    ],
    notebook: nb(startHour, name),
  });

  return [
    dhikrPlan('basic_morning_adhkar', 'أذكار الصباح', 6, 'cream'),
    dhikrPlan('basic_evening_adhkar', 'أذكار المساء', 18, 'lavender'),
    {
      id: 'basic_khatma',
      name: 'ختمة القرآن',
      description: `الإجمالي ≈ ${totalHours} ساعات حسب متوسط قراءتك للصفحة (${Math.round(secondsPerPage)} ث)`,
      projectCategory: 'khatma',
      recurrence: 'daily',
      durationDays: KHATMA_DAYS,
      dailyHours: khatmaDailyHours,
      startPage: 1,
      currentPage: 1,
      targetPages: 604,
      startDate: today,
      endDate: addDays(today, KHATMA_DAYS - 1),
      isComplete: false,
      isActivated: true,
      colorTheme: 'mint',
      tasks: [
        {
          id: 'basic_khatma_t1',
          projectId: 'basic_khatma',
          title: 'ختمة القرآن',
          taskType: 'khatma',
          dailyTarget: Math.ceil(604 / KHATMA_DAYS),
          totalProjectTarget: 604,
          completedCount: 0,
          isDone: false,
        },
      ],
      notebook: nb(afterFajr, 'ختمة القرآن'),
    },
  ];
}
