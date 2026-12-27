/** إيميل لمى بارزًا من الجلد كأسماء الدفاتر، والنقر ينسخه: سطر على الرف، وهامش أسفل كل دفتر مفتوح. */
import React, { useEffect, useRef, useState } from 'react';
import { useLeatherText } from './LeatherText';

const EMAIL = 'lama.alkalbi@outlook.sa';

function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(EMAIL); } catch { return; }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };
  return { copied, copy };
}

export function EmailLine({ left, width, bottom }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
}) {
  const t = useLeatherText()(EMAIL, 14, width - 40, '#f5f5f4', true);
  const { copied, copy } = useCopy();
  return (
    <div className="aan-bk absolute flex flex-col items-center pointer-events-none" style={{ left, width, top: bottom - 46, '--d': '.5s' } as React.CSSProperties}>
      <div role="status" className="h-[18px] font-alexandria text-[11px] font-bold text-[#2f2f2f]">{copied ? '✓ تم النسخ' : ''}</div>
      <button type="button" onClick={copy} aria-label={`نسخ ${EMAIL}`} dir="ltr" className="pointer-events-auto cursor-pointer px-2 py-1">
        {t ? <img src={t.url} alt={EMAIL} draggable={false} className="block max-w-none" style={{ width: t.w, height: t.h, marginBlock: -t.pad * 0.5 }} />
          : <span className="text-[12px] text-[#333]">{EMAIL}</span>}
      </button>
    </div>
  );
}

/** ارتفاع هامش الإيميل أسفل جلد الدفتر المفتوح */
export const EMAIL_FOOT = 15;

/** الإيميل وسط هامش الدفتر السفلي؛ وبعد نسخه تحل العلامة مكانه لحظة */
export function EmailFoot({ width, color, light }: { width: number; color: string; light: boolean }) {
  const t = useLeatherText()(EMAIL, 9.5, width - 20, color, light);
  const { copied, copy } = useCopy();
  return (
    <button type="button" onClick={copy} aria-label={`نسخ ${EMAIL}`} dir="ltr" className="relative block mx-auto px-3 cursor-pointer" style={{ height: EMAIL_FOOT, color: light ? '#1c1a16' : '#f3efe7' }}>
      <span className="grid place-items-center h-full" style={{ visibility: copied ? 'hidden' : undefined }}>
        {t ? <img src={t.url} alt={EMAIL} draggable={false} className="block max-w-none" style={{ width: t.w, height: t.h, marginBlock: -t.pad }} />
          : <span style={{ fontSize: 9, lineHeight: `${EMAIL_FOOT}px` }}>{EMAIL}</span>}
      </span>
      <span role="status" dir="rtl" className="absolute inset-0 grid place-items-center font-tajawal font-bold whitespace-nowrap" style={{ fontSize: 10, lineHeight: `${EMAIL_FOOT}px` }}>{copied ? '✓ تم النسخ' : ''}</span>
    </button>
  );
}
