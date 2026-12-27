/** مكان التصفح الحالي (الصفحة والقسم)، ليبقى كما هو عند الانتقال إلى وضعية الجوال والرجوع منها */
const PLACE = 'aan_place_v1', SWITCHED = 'aan_place_switch_v1';
const read = (): Record<string, unknown> => {
  try { return JSON.parse(sessionStorage.getItem(PLACE) || '{}') || {}; } catch { return {}; }
};
const switched = (() => {
  try { return Date.now() - Number(sessionStorage.getItem(SWITCHED) || 0) < 30000; } catch { return false; }
})();
const atOpen = switched ? read() : {};

/** يُستدعى قبل فتح وضعية الجوال أو الرجوع منها، وقبل زر تحديث الصفحة */
export const markPlaceSwitch = () => { try { sessionStorage.setItem(SWITCHED, String(Date.now())); } catch { /* private window */ } };
/** القيمة المحفوظة إن كان الفتح انتقالًا بين الوضعيتين، وإلا القيمة المعتادة */
export const keptPlace = <T,>(key: string, usual: T): T => (key in atOpen ? (atOpen[key] as T) : usual);
export const keepPlace = (key: string, value: unknown) => {
  try { sessionStorage.setItem(PLACE, JSON.stringify({ ...read(), [key]: value })); } catch { /* private window */ }
};
