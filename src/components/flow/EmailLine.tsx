/** إيميل لمى بخط تجوال مضغوطًا في هامش الغلاف الداخلي أسفل كل دفتر مفتوح، والنقر ينسخه. */
import React, { useEffect, useRef, useState } from 'react';

const EMAIL = 'lama.alkalbi@outlook.sa';
/** ارتفاع هامش الإيميل أسفل جلد الدفتر المفتوح */
export const EMAIL_FOOT = 15;

/** وسط الهامش؛ وبعد نسخه تحل العلامة مكانه لحظة */
export function EmailFoot({ light }: { light: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(EMAIL); } catch { return; }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button type="button" onClick={copy} aria-label={`نسخ ${EMAIL}`} className={`lt-press ${light ? 'lt-press-light' : ''} block mx-auto px-3 cursor-pointer font-tajawal font-medium whitespace-nowrap`}
      style={{ height: EMAIL_FOOT, fontSize: 10, lineHeight: `${EMAIL_FOOT}px`, letterSpacing: '.02em', color: light ? '#1c1a16' : '#f3efe7' }}>
      <span role="status" dir={copied ? 'rtl' : 'ltr'}>{copied ? '✓ تم النسخ' : EMAIL}</span>
    </button>
  );
}
