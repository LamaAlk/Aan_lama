/**
 * شريط المتصفح على الجوال يأخذ من ارتفاع الشاشة، فكان أسفل الصفحات يختفي خلفه.
 * هنا يُرسم التطبيق كأنه بملء الشاشة ثم يُصغَّر كله بنسبة واحدة ليظهر كاملًا في المساحة المتاحة.
 * التصغير من وسم viewport نفسه، فتبقى القياسات والنقر والإطارات الداخلية متوافقة.
 */
const SMALLEST = 0.7;

export function fitScreen() {
  const root = document.documentElement;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const touch = window.self === window.top && window.matchMedia('(pointer: coarse)').matches;
  let applied = '';
  const fit = () => {
    // لوحة المفاتيح تنقص الارتفاع أيضًا، ولا يتغير الحجم أثناء الكتابة
    if (touch && document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return;
    if (touch && meta) {
      const { width: a, height: b } = window.screen, tall = window.innerHeight >= window.innerWidth;
      const w = tall ? Math.min(a, b) : Math.max(a, b), h = tall ? Math.max(a, b) : Math.min(a, b);
      // نسبة الارتفاع إلى العرض لا تتغير بالتصغير، فمنها يُعرف الارتفاع الظاهر الحقيقي
      const scale = Math.max(SMALLEST, Math.min(1, ((window.innerHeight / window.innerWidth) * w) / h));
      const s = scale.toFixed(3);
      const next = scale > 0.985
        ? 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
        : `width=${Math.round(w / scale)}, initial-scale=${s}, minimum-scale=${s}, maximum-scale=${s}, user-scalable=no, viewport-fit=cover`;
      if (next !== applied) { applied = next; meta.content = next; }
    }
    // 100vh في متصفحات الجوال أطول من الظاهر، فالارتفاع من النافذة نفسها
    root.style.setProperty('--app-h', `${window.innerHeight}px`);
  };
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => window.setTimeout(fit, 300));
  document.addEventListener('focusout', () => window.setTimeout(fit, 300));
}
