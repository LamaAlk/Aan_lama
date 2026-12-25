/** شجرة الذكر: تنمو حتى 1000، ثم تثمر حتى 10000. لكل مئة مرحلة، ولكل مئة بعد الألف ثمرة */
export const TREE_FULL = 1000;
export const TREE_FRUITS_FULL = 10000;
export const FRUITS = 90;

/** عند 30 تصير البذرة شتلة لها أغصان، ثم يكتمل النمو عند 1000 */
export const SAPLING = 30;
export const growth = (n: number) =>
  n <= SAPLING ? 0.3 * (Math.max(0, n) / SAPLING) ** 0.85 : Math.min(1, 0.3 + 0.7 * ((n - SAPLING) / (TREE_FULL - SAPLING)) ** 0.75);

const STAGES = ['', 'أغصان', 'شجيرة', 'شجرة فتية', 'ظلال', 'براعم', 'أول الزهر', 'إزهار', 'إزهار كامل', 'ربيع', 'شجرة مكتملة'];
const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

export function treeStage(n: number): { name: string; progress: string } {
  if (n < TREE_FULL) return { name: n < 1 ? 'بذرة' : n < SAPLING ? 'نبتة' : n < 100 ? 'شتلة' : STAGES[Math.floor(n / 100)], progress: `${ar(n)} من ${ar(TREE_FULL)}` };
  const fruits = Math.min(FRUITS, Math.floor((n - TREE_FULL) / 100));
  return {
    name: fruits >= FRUITS ? 'اكتمل الثمر' : fruits > 0 ? `الثمرة ${ar(fruits)}` : STAGES[10],
    progress: n >= TREE_FRUITS_FULL ? ar(n) : `${ar(n)} من ${ar(TREE_FRUITS_FULL)}`,
  };
}
