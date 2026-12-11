import { AppState, PrayerTimeWindow, ProjectPlan, SessionRecord } from '../types';

export interface CityPreset {
  name: string;
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export const CITY_PRAYER_PRESETS: CityPreset[] = [
  { name: 'الرياض', fajr: '04:45', sunrise: '06:10', dhuhr: '11:50', asr: '15:10', maghrib: '17:25', isha: '18:55' },
  { name: 'مكة المكرمة', fajr: '05:10', sunrise: '06:33', dhuhr: '12:15', asr: '15:35', maghrib: '17:52', isha: '19:22' },
  { name: 'المدينة المنورة', fajr: '05:05', sunrise: '06:30', dhuhr: '12:12', asr: '15:30', maghrib: '17:46', isha: '19:16' },
  { name: 'جدة', fajr: '05:13', sunrise: '06:36', dhuhr: '12:18', asr: '15:38', maghrib: '17:55', isha: '19:25' },
  { name: 'الدمام', fajr: '04:32', sunrise: '05:57', dhuhr: '11:36', asr: '14:56', maghrib: '17:10', isha: '18:40' },
  { name: 'أبها', fajr: '05:06', sunrise: '06:26', dhuhr: '12:08', asr: '15:28', maghrib: '17:48', isha: '19:18' },
  { name: 'تبوك', fajr: '05:15', sunrise: '06:42', dhuhr: '12:20', asr: '15:32', maghrib: '17:44', isha: '19:14' },
  { name: 'القاهرة', fajr: '04:50', sunrise: '06:18', dhuhr: '11:55', asr: '15:02', maghrib: '17:15', isha: '18:35' },
  { name: 'دبي', fajr: '05:02', sunrise: '06:28', dhuhr: '12:10', asr: '15:28', maghrib: '17:42', isha: '19:12' },
  { name: 'الكويت', fajr: '04:38', sunrise: '06:04', dhuhr: '11:42', asr: '14:55', maghrib: '17:08', isha: '18:38' },
  { name: 'عمّان', fajr: '04:55', sunrise: '06:22', dhuhr: '12:00', asr: '15:08', maghrib: '17:20', isha: '18:45' },
];

export function timeStrToDecimalHour(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  return h + m / 60;
}

export function getCitySunriseHour(cityName: string, fajrHourFallback?: number): number {
  const clean = (cityName || '').trim();
  const preset =
    CITY_PRAYER_PRESETS.find((c) => c.name === clean || clean.includes(c.name));
  if (preset) return timeStrToDecimalHour(preset.sunrise);
  if (typeof fajrHourFallback === 'number') return fajrHourFallback + 1.4;
  return timeStrToDecimalHour(CITY_PRAYER_PRESETS[0].sunrise);
}

export function addMinutesToTimeStr(hhmm: string, minsToAdd: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const totalMins = (parseInt(hStr || '0', 10) * 60 + parseInt(mStr || '0', 10) + minsToAdd) % (24 * 60);
  const hh = Math.floor(totalMins / 60);
  const mm = totalMins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Generates 5 prayer windows, each strictly 30 minutes (نصف ساعة لكل فترة صلاة)
 */
export function buildPrayerWindowsForCity(cityName: string): PrayerTimeWindow[] {
  const clean = cityName.trim();
  const preset =
    CITY_PRAYER_PRESETS.find((c) => c.name === clean || clean.includes(c.name)) ||
    CITY_PRAYER_PRESETS[0];

  const entries = [
    { name: 'fajr', label: 'صلاة الفجر (30 د)', startTime: preset.fajr },
    { name: 'dhuhr', label: 'صلاة الظهر (30 د)', startTime: preset.dhuhr },
    { name: 'asr', label: 'صلاة العصر (30 د)', startTime: preset.asr },
    { name: 'maghrib', label: 'صلاة المغرب (30 د)', startTime: preset.maghrib },
    { name: 'isha', label: 'صلاة العشاء (30 د)', startTime: preset.isha },
  ];

  return entries.map((e) => {
    const endTime = addMinutesToTimeStr(e.startTime, 30);
    return {
      name: e.name,
      label: e.label,
      startTime: e.startTime,
      endTime,
      startHour: timeStrToDecimalHour(e.startTime),
      endHour: timeStrToDecimalHour(endTime),
    };
  });
}

export interface ProjectPerformanceSummary {
  projectId: string;
  projectName: string;
  durationDays: number;
  recurrence: 'daily' | 'weekly';
  overallPct: number;
  isComplete: boolean;
  totalDailyLoad: number;
  totalCompletedUnits: number;
  totalTargetUnits: number;
  completedTasksCount: number;
  totalTasksCount: number;
  onTimeCompliancePct: number;
}

export function computeProjectPerformance(
  project: ProjectPlan,
  sessions: SessionRecord[]
): ProjectPerformanceSummary {
  const tasks = project.tasks || [];
  let sumTaskPct = 0;
  let completedTasksCount = 0;
  let totalCompletedUnits = 0;
  let totalTargetUnits = 0;
  let totalDailyLoad = 0;

  tasks.forEach((t) => {
    const target = Math.max(1, t.totalProjectTarget || t.dailyTarget * project.durationDays);
    const done = Math.min(target, t.completedCount || 0);
    const pct = Math.round((done / target) * 100);
    sumTaskPct += pct;
    if (done >= target || t.isDone) completedTasksCount += 1;
    totalCompletedUnits += done;
    totalTargetUnits += target;
    totalDailyLoad += t.dailyTarget;
  });

  const overallPct = tasks.length > 0 ? Math.round(sumTaskPct / tasks.length) : 0;
  const isComplete = tasks.length > 0 && completedTasksCount === tasks.length;

  // Linked sessions for this project
  const linkedSessions = sessions.filter((s) => s.planRefId === project.id);
  const onTimeCompliancePct =
    linkedSessions.length > 0 ? Math.min(100, 75 + linkedSessions.length * 4) : overallPct;

  return {
    projectId: project.id,
    projectName: project.name,
    durationDays: project.durationDays,
    recurrence: project.recurrence,
    overallPct,
    isComplete,
    totalDailyLoad,
    totalCompletedUnits,
    totalTargetUnits,
    completedTasksCount,
    totalTasksCount: tasks.length,
    onTimeCompliancePct,
  };
}

export function computePeriodPerformance(
  state: AppState,
  fromDate: string,
  toDate: string
) {
  const sessions = (state.sessions || []).filter(
    (s) => s.date >= fromDate && s.date <= toDate
  );

  const quranSessions = sessions.filter((s) => s.type === 'quran');
  const dhikrSessions = sessions.filter((s) => s.type === 'misbaha' || s.type === 'dhikr' || s.type === 'wird');

  const totalMinutes = Math.round(
    sessions.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / 60
  );
  const totalPages = quranSessions.reduce((acc, s) => {
    if (typeof s.endPoint === 'number' && typeof s.startPoint === 'number' && s.endPoint >= s.startPoint) {
      return acc + (s.endPoint - s.startPoint + 1);
    }
    return acc + (s.page ? 1 : 0);
  }, 0);
  const totalDhikr = dhikrSessions.reduce((acc, s) => acc + (s.count || 0), 0);

  const d1 = new Date(fromDate);
  const d2 = new Date(toDate);
  const daysSpan = Math.max(1, Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  const activeDaysSet = new Set(sessions.map((s) => s.date));
  const consistencyPct = Math.min(100, Math.round((activeDaysSet.size / daysSpan) * 100));

  const pagesPerMin = totalMinutes > 0 ? (totalPages / totalMinutes).toFixed(2) : '0.00';

  return {
    daysSpan,
    activeDays: activeDaysSet.size,
    consistencyPct,
    sessionsCount: sessions.length,
    totalMinutes,
    totalPages,
    totalDhikr,
    pagesPerMin,
    sessions,
  };
}
