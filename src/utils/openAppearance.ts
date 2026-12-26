/** طلب فتح «إعدادات المظهر والخط» من خارج صفحة ذكر فلو (من البروفايل) */
export const APPEARANCE_EVENT = 'aan:open-appearance';
let wanted = false;

export function requestAppearance() {
  wanted = true;
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

export function takeAppearanceRequest() {
  const w = wanted;
  wanted = false;
  return w;
}
