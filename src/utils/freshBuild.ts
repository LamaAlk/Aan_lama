/** نُشرت نسخة جديدة والصفحة مفتوحة على القديمة: ملفات أقسامها المؤجلة (كمشهد الشجرة) لم تعد على الموقع.
 *  عند تعذّر تحميل ملف منها تُحدَّث الصفحة على النسخة الجديدة ويبقى القسم المفتوح نفسه. */
import { keepPlace, markPlaceSwitch } from './place';

const TRIED = 'aan_fresh_build_v1';

export function followNewBuild() {
  const own = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.split('/').pop();
  window.addEventListener('vite:preloadError', async () => {
    try {
      if (!own || Date.now() - Number(sessionStorage.getItem(TRIED) || 0) < 60000) return;
      // بلا اتصال، أو النسخة نفسها: لا فائدة من التحديث
      const page = await fetch(window.location.pathname, { cache: 'no-store' });
      if (!page.ok || (await page.text()).includes(own)) return;
      sessionStorage.setItem(TRIED, String(Date.now()));
      keepPlace('refresh', true);
      markPlaceSwitch();
      window.location.reload();
    } catch { /* بلا اتصال */ }
  });
}
