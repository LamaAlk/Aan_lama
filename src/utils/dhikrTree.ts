/** شجرة الذكر: تنمو حتى 1000، ثم تثمر حتى 10000. لكل مئة مرحلة، ولكل مئة بعد الألف ثمرة */
export const TREE_FULL = 1000;
export const TREE_FRUITS_FULL = 10000;
export const FRUITS = 90;

/** عند 30 شتلة، وعند 100 شجرة كثيفة، ثم تطول الأفرع حتى 1000 فيصير على كل فرع شجرة */
export const SAPLING = 30;
export const growth = (n: number) =>
  n <= SAPLING ? 0.3 * (Math.max(0, n) / SAPLING) ** 0.85
    : n <= 100 ? 0.3 + 0.2 * ((n - SAPLING) / 70)
    : Math.min(1, 0.5 + 0.5 * ((n - 100) / (TREE_FULL - 100)) ** 0.85);

/** معاينة المشرفة: عمر الشجرة كله في دقيقة. يعيد العدد عند الثانية t */
export const PREVIEW_SECONDS = 60;
export function previewCount(t: number): number {
  const leg = (a: number, b: number, from: number, to: number) => from + (to - from) * Math.min(1, Math.max(0, (t - a) / (b - a)));
  return Math.round(t < 7 ? leg(0, 7, 0, 30) : t < 14 ? leg(7, 14, 30, 100) : t < 38 ? leg(14, 38, 100, TREE_FULL) : leg(38, 58, TREE_FULL, TREE_FRUITS_FULL));
}

const STAGES = ['', 'شجرة فتية', 'أفرع ممتدة', 'أفرع عالية', 'ظلال', 'براعم', 'أول الزهر', 'إزهار', 'إزهار كامل', 'ربيع', 'على كل فرع شجرة'];
const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

export function treeStage(n: number): { name: string; progress: string } {
  if (n < TREE_FULL) return { name: n < 1 ? 'بذرة' : n < SAPLING ? 'نبتة' : n < 100 ? 'شتلة' : STAGES[Math.floor(n / 100)], progress: `${ar(n)} من ${ar(TREE_FULL)}` };
  const fruits = Math.min(FRUITS, Math.floor((n - TREE_FULL) / 100));
  return {
    name: fruits >= FRUITS ? 'اكتمل الثمر' : fruits > 0 ? `الثمرة ${ar(fruits)}` : STAGES[10],
    progress: n >= TREE_FRUITS_FULL ? ar(n) : `${ar(n)} من ${ar(TREE_FRUITS_FULL)}`,
  };
}
