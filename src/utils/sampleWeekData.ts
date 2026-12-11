import { AppState, TimeScheduleConfig } from '../types';
import { buildPrayerWindowsForCity } from './cityPrayerTimes';
import { DEFAULT_DUA_PREFERENCES } from './pdfDuas';
import { buildBasicPlans } from './basicPlans';

/**
 * Clean, empty RAQIM operational template state.
 * Ships with zero embedded personal records, sessions, duas, dhikr, verses, or projects.
 * Owner-synced data is hydrated dynamically from IndexedDB (raqim_data_v1).
 */
export function createEmptyTemplateState(): AppState {
  const todayIso = new Date().toISOString().split('T')[0];

  const timeConfig: TimeScheduleConfig = {
    city: 'الرياض',
    prayerWindows: buildPrayerWindowsForCity('الرياض'),
    busySlots: [],
    availableSlots: [],
  };

  return {
    page: 1,
    logs: {},
    misbahas: [
      {
        id: 1,
        title: 'أستغفر الله',
        count: 0,
        goal: 100,
        dur: 0,
        period: 'يومي',
        planRef: 'يومي',
      },
    ],
    activeMisId: 1,
    ribbon: [],
    sessions: [],
    independentTasks: [],
    projects: buildBasicPlans({ timeConfig }),
    timeConfig,
    userName: 'آن',
    soundEnabled: true,
    favoriteSurahs: [],
    onboardingComplete: true,
    khatmaPlan: {
      targetDays: 30,
      startDate: todayIso,
      pagesPerDay: 20,
      estimatedMinutesPerDay: 30,
      sessionsPerDay: 5,
    },
    dhikrPlan: {
      title: 'الورد اليومي',
      dailyCountTarget: 100,
      sessionMaxMinutes: 10,
      speedPerMinute: 60,
      sessionsCount: 1,
      countPerSession: 100,
    },
    familyMembers: [],
    familyLogs: [],
    familyGroups: [],
    favoriteVerses: [],
    customDuas: [],
    customLibraryDhikr: [],
    customLibraryVerses: [],
    libraryDhikrTargets: {},
    libraryDhikrCounts: {},
    libraryDhikrDate: todayIso,
    libraryFavoriteIds: [],
    duaPreferences: DEFAULT_DUA_PREFERENCES,
    calendarPreferences: {
      fontFamily: "'Alexandria', sans-serif",
      fontSize: 12,
      textDarkness: 0.7,
    },
    theme: 'light',
  };
}

export function generateSampleWeekData(): AppState {
  return createEmptyTemplateState();
}

export function generateSampleRosaryGridState(): Record<string, Record<string, number>> {
  return {};
}
