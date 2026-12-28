/** بيانات المصحف وكليم والمسبحة الصوتية المحفوظة على الجهاز نفسه وليست في الحساب.
 *  عند الخروج تُحفظ جانبًا باسم صاحبها وتعود بدخوله، فلا يراها الزائر ولا حساب آخر. */
import { STORAGE_KEY } from './storage';
import { withoutReadings } from './khatmaSchedule';

/** أرقام القراءة والذكر: اللوحة الجانبية في المصحف ولوحة مرقوم */
const READINGS = [
  'mushaf_reading_stats_v1', 'mushaf_khatma_v1', 'mushaf_daily_plans_v1', 'mushaf_goals_v1', 'mushaf_recording_v1',
  'mushaf_dhikr_daily_v1', 'kaleem_recitation_reports_v1', 'kaleem_practice_v1',
];
const PERSONAL = [
  ...READINGS, 'mushaf_favorites_v1', 'mushaf_bookmarks_v1', 'kaleem_passage_v1', 'kaleem_supervisor_v2',
  'kaleem_calibration_v1', 'kaleem_voice_sabhah_prints_v1', 'aan_voice_sabhah_ready_v1', 'aan-profile-photo',
];
const SHELF = 'aan-kept:';
const ZEROED = 'aan-guest-zero-v1';

/** ينقل القيم واحدة واحدة: ما لم يُحفظ جانبًا لا يُمسح */
export function setAside(owner: string, keys = PERSONAL): void {
  for (const key of keys) {
    try {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      localStorage.setItem(`${SHELF}${owner}:${key}`, value);
      localStorage.removeItem(key);
    } catch (err) {
      console.error('Setting device data aside failed', err);
    }
  }
}

/** ما كتبته صفحة المصحف من ذاكرتها بعد النقل وقبل إعادة التحميل */
export function clearPersonal(): void {
  PERSONAL.forEach((key) => {
    try { localStorage.removeItem(key); } catch { /* storage blocked */ }
  });
}

/** يعيد بيانات صاحب الحساب إن حُفظت على هذا الجهاز. true: يلزم إعادة تحميل الصفحة */
export function bringBack(owner: string): boolean {
  try {
    const mine = PERSONAL.filter((key) => localStorage.getItem(`${SHELF}${owner}:${key}`) !== null);
    if (!mine.length) return false;
    setAside('guest');
    for (const key of mine) {
      localStorage.setItem(key, localStorage.getItem(`${SHELF}${owner}:${key}`)!);
      localStorage.removeItem(`${SHELF}${owner}:${key}`);
    }
    return true;
  } catch (err) {
    console.error('Bringing device data back failed', err);
    return false;
  }
}

/** مرة واحدة لكل جهاز، قبل بدء التطبيق: الزائر يبدأ من صفر، ونسخة مما كان تبقى على الجهاز */
export function zeroGuestOnce(): void {
  try {
    if (localStorage.getItem(ZEROED)) return;
    const signedIn = Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k));
    if (!signedIn && localStorage.getItem('RAQIM_GUEST_MODE_V1') === '1') {
      setAside('before-zero', READINGS);
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        localStorage.setItem(`${SHELF}before-zero:${STORAGE_KEY}`, raw);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutReadings(JSON.parse(raw))));
      }
    }
    localStorage.setItem(ZEROED, '1');
  } catch (err) {
    console.error('Zeroing the visitor data failed', err);
  }
}
