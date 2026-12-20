/**
 * خطوط مسطور: تُستخدم في مشهد المكتب (على الورق، الدفتر، …).
 * - خط عام للمشهد كله، ويمكن تغيير خط عنصر بعينه بشكل خاص.
 * - منفصلة تماماً عن خط الإعدادات وخط الأدعية.
 * عند بناء صفحة مسطور: import './fonts.css' ثم القائمة أدناه.
 */
export interface MastoorFont {
  id: string;
  label: string;
  cssValue: string;
  weights: number[];
}

export const MASTOOR_FONTS: MastoorFont[] = [
  { id: 'kufam', label: 'كوفام', cssValue: "'Kufam', sans-serif", weights: [400, 500, 600, 700, 800, 900] },
  { id: 'madinet_albat', label: 'مدينة البط', cssValue: "'Madinet Al-Bat', sans-serif", weights: [400] },
  { id: 'foda', label: 'فودة', cssValue: "'Foda', sans-serif", weights: [400] },
  { id: 'faseh', label: 'فصيح', cssValue: "'DG Faseh', sans-serif", weights: [400, 700] },
  { id: 'digi_cholak', label: 'ديجي شولاك', cssValue: "'Digi Cholak', sans-serif", weights: [400] },
  { id: 'khat_yadawi', label: 'خط يدي', cssValue: "'Khat Yadawi', sans-serif", weights: [400] },
];
