/** شجرة الذكر: تنمو حتى 1000، ثم تثمر حتى 10000. لكل مئة مرحلة، ولكل مئة بعد الألف ثمرة */
export const TREE_FULL = 1000;
export const TREE_FRUITS_FULL = 10000;
export const FRUITS = 90;

/** كل تسبيحة مئة ورقة: العدد وبجانبه صفران. 1 ← 100، و10 ← 1000، و100 ← 10000، و1000 ← 100000 */
export const LEAVES_PER_DHIKR = 100;
/** في كل غصين مرسوم 25 ورقة، فكل تسبيحة أربعة أغصان مورقة */
export const LEAVES_PER_SPRAY = 25;
export const SPRAYS = (TREE_FULL * LEAVES_PER_DHIKR) / LEAVES_PER_SPRAY;
export const SPRAYS_PER_DHIKR = LEAVES_PER_DHIKR / LEAVES_PER_SPRAY;

/** حجم الشجرة: يكبر درجة مع كل عشرة أضعاف */
export const growth = (n: number) => {
  if (n < 1) return 0.3 * Math.max(0, n);
  const zeros = Math.log10(Math.min(n, TREE_FULL));
  return zeros <= 2 ? 0.3 + 0.15 * zeros : 0.6 + 0.4 * (zeros - 2);
};

/** معاينة المشرفة: عمر الشجرة كله في دقيقة. يعيد العدد عند الثانية t */
export const PREVIEW_SECONDS = 60;
export function previewCount(t: number): number {
  const leg = (a: number, b: number, from: number, to: number) => from + (to - from) * Math.min(1, Math.max(0, (t - a) / (b - a)));
  return Math.round(t < 2 ? leg(1, 1.1, 0, 1) : t < 7 ? leg(2, 7, 1, 10) : t < 17 ? leg(7, 17, 10, 100) : t < 38 ? leg(17, 38, 100, TREE_FULL) : leg(38, 58, TREE_FULL, TREE_FRUITS_FULL));
}

const STAGES = ['', 'شجرة فتية', 'أفرع ممتدة', 'أفرع عالية', 'ظلال', 'براعم', 'أول الزهر', 'إزهار', 'إزهار كامل', 'ربيع', 'على كل فرع شجرة'];
const ar = (n: number) => n.toLocaleString('ar-SA');

export function treeStage(n: number): { name: string; leaves: string } {
  const leaves = `${ar(Math.round(Math.max(0, n) * LEAVES_PER_DHIKR))} ورقة`;
  if (n < TREE_FULL) return { name: n < 1 ? 'بذرة' : n < 10 ? 'نبتة' : n < 100 ? 'شتلة' : STAGES[Math.floor(n / 100)], leaves };
  const fruits = Math.min(FRUITS, Math.floor((n - TREE_FULL) / 100));
  return {
    name: fruits >= FRUITS ? 'اكتمل الثمر' : fruits > 0 ? `الثمرة ${ar(fruits)}` : STAGES[10],
    leaves,
  };
}

/** مراحل لمى الخمس: المستخدم يحدد أقصى عدد ضغطات فقط، والمراحل تُحسب منه.
 * at = نصيب المرحلة من الأقصى، tree = حجمها في المشهد (عند الأقصى 10000 يتطابقان) */
export const TREE_STAGES = [
  { name: 'نبتة', at: 0.001, tree: 10 },
  { name: 'شتلة', at: 0.01, tree: 100 },
  { name: 'براعم', at: 0.05, tree: 500 },
  { name: 'مكتملة', at: 0.1, tree: TREE_FULL },
  { name: 'مثمرة', at: 1, tree: TREE_FRUITS_FULL },
] as const;
export const TREE_MAX_MIN = 100;
export const TREE_MAX_MAX = 1_000_000;

export const stagePresses = (max: number) => TREE_STAGES.map((s, i) => Math.max(i + 1, Math.round(max * s.at)));

/** يحوّل بين سلّم وسلّم، خطًّا بين كل مرحلتين */
function between(n: number, from: readonly number[], to: readonly number[]) {
  let a = 0, b = 0;
  for (let i = 0; i < from.length; i++) {
    if (n <= from[i]) return b + ((n - a) / (from[i] - a)) * (to[i] - b);
    a = from[i];
    b = to[i];
  }
  return b;
}
const SIZES = TREE_STAGES.map((s) => s.tree);
export const toTree = (presses: number, max: number) => between(Math.max(0, presses), stagePresses(max), SIZES);
export const fromTree = (tree: number, max: number) => Math.round(between(tree, SIZES, stagePresses(max)));

/** حروف الذكر بلا تشكيل ولا مسافات */
export const dhikrLetters = (text: string) => (text.match(/[\u0621-\u063A\u0641-\u064A\u0671-\u06D3]/g) ?? []).length;
