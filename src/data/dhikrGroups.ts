import type { CustomDhikrGroup, MisbahaItem } from '../types';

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

/** المجموعات الأصلية ومعها المضاف من المستخدم؛ الاسم نفسه يعني الإضافة إلى المجموعة نفسها */
export function withCustomGroups(custom: CustomDhikrGroup[] = []): Array<DhikrGroup & { own: boolean; builtIn: number }> {
  const add = (name: string, from: number, items: CustomDhikrGroup['items']) => items.map((d, i) => ({ title: `${name} ${from + i + 1}`, text: d.text, target: d.target }));
  const extra = (name: string) => custom.find((c) => c.name === name)?.items ?? [];
  return [
    ...DHIKR_GROUPS.map((g) => ({ name: g.name, items: [...g.items, ...add(g.name, g.items.length, extra(g.name))], own: false, builtIn: g.items.length })),
    ...custom.filter((c) => !DHIKR_GROUPS.some((g) => g.name === c.name)).map((c) => ({ name: c.name, items: add(c.name, 0, c.items), own: true, builtIn: 0 })),
  ];
}

const letters = (t: string) => (plain(t).match(/[\u0621-\u064A\u0671]/g) || []).length;
const LETTERS = DHIKR_GROUPS.flatMap((g) => g.items).map((d) => letters(d.text));
const FEWEST = Math.min(...LETTERS), MOST = Math.max(...LETTERS);
/** سرعة نمو الشجرة مع كل ضغطة: أقصر ذكر في القائمة 1 (100٪)، وتزيد بنسبة حروف الذكر حتى أطولها. لا تُعرض في التطبيق */
export const dhikrSpeed = (text: string) => Math.min(MOST, Math.max(FEWEST, letters(text))) / FEWEST;
/** كل الضغطات على هذا الذكر، لا يصفّرها زر التصفير */
export const pressesOf = (m: MisbahaItem) => m.tree ?? m.count;
/** ما بلغته شجرته */
export const treeOf = (m: MisbahaItem) => pressesOf(m) * dhikrSpeed(m.title);
