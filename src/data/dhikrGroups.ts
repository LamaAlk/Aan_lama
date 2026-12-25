/** أذكار المسبحتين (العادية والصوتية) في مجموعات، كما وضعتها لمى */
export interface GroupedDhikr { title: string; text: string; target: number; note?: string }
export interface DhikrGroup { name: string; items: GroupedDhikr[] }

const group = (name: string, items: Array<[text: string, target?: number, note?: string]>): DhikrGroup => ({
  name,
  items: items.map(([text, target = 100, note], i) => ({ title: `${name} ${i + 1}`, text, target, note })),
});

export const DHIKR_GROUPS: DhikrGroup[] = [
  group('التسبيح', [
    ['سبحان الله'],
    ['سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر', 33],
    ['سبحان الله وبحمده'],
    ['سبحان الله وبحمده، سبحان الله العظيم'],
    ['سبحان الله وبحمده عدد خلقه، ورضا نفسه، وزنة عرشه، ومداد كلماته'],
  ]),
  group('الاستغفار', [['أستغفر الله وأتوب إليه']]),
  group('التهليل', [
    ['لا إله إلا الله'],
    ['لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير'],
    ['لا إله إلا أنت سبحانك إني كنت من الظالمين'],
  ]),
  group('التحميد والتكبير', [['الحمد لله'], ['الله أكبر']]),
  group('الصلاة على النبي', [
    ['اللهم صل وسلم على نبينا محمد'],
    ['اللهم صل على محمد وعلى آل محمد، كما صليت على إبراهيم وعلى آل إبراهيم، إنك حميد مجيد، اللهم بارك على محمد وعلى آل محمد، كما باركت على إبراهيم وعلى آل إبراهيم، إنك حميد مجيد', 10, 'الصلاة الإبراهيمية'],
  ]),
  group('الحوقلة', [['لا حول ولا قوة إلا بالله']]),
];

const plain = (t: string) => t.replace(/[\u064B-\u065F\u0670]/g, '').replace(/[،,.]/g, ' ').replace(/\s+/g, ' ').trim();
/** الذكر نفسه ولو اختلف التشكيل أو الفواصل */
export const sameDhikr = (a: string, b: string) => plain(a) === plain(b);
/** اسم الذكر في الجدول، مثل «التسبيح 1» */
export const dhikrTitle = (text: string): string | undefined => {
  const d = DHIKR_GROUPS.flatMap((g) => g.items).find((i) => sameDhikr(i.text, text));
  return d && (d.note ? `${d.title} · ${d.note}` : d.title);
};
