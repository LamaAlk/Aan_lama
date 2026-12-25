/** شجرة الذكر: تنمو حتى 1000، ثم تثمر حتى 10000. لكل مئة مرحلة، ولكل مئة بعد الألف ثمرة */
export const TREE_FULL = 1000;
export const TREE_FRUITS_FULL = 10000;
export const FRUITS = 90;

const STAGES = ['بذرة', 'نبتة', 'ورقات', 'شتلة', 'أغصان', 'شجيرة', 'ظلال', 'براعم', 'إزهار', 'إزهار كامل', 'شجرة مكتملة'];
const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

export function treeStage(n: number): { name: string; progress: string } {
  if (n < TREE_FULL) return { name: STAGES[Math.floor(Math.max(0, n) / 100)], progress: `${ar(n)} من ${ar(TREE_FULL)}` };
  const fruits = Math.min(FRUITS, Math.floor((n - TREE_FULL) / 100));
  return {
    name: fruits >= FRUITS ? 'اكتمل الثمر' : fruits > 0 ? `الثمرة ${ar(fruits)}` : STAGES[10],
    progress: n >= TREE_FRUITS_FULL ? ar(n) : `${ar(n)} من ${ar(TREE_FRUITS_FULL)}`,
  };
}
