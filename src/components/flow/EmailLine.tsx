/** سطر إيميل لمى على الرف: بارز من الجلد كأسماء الدفاتر، والنقر ينسخه. */
import React, { useEffect, useRef, useState } from 'react';
import { useLeatherText } from './LeatherText';

const EMAIL = 'lama.alkalbi@outlook.sa';

export function EmailLine({ left, width, bottom }: {
  left: number; width: number;
  /** سطح الرف */
  bottom: number;
}) {
  const t = useLeatherText()(EMAIL, 14, width - 40, '#f5f5f4', true);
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
    <div className="aan-bk absolute flex flex-col items-center pointer-events-none" style={{ left, width, top: bottom - 46, '--d': '.5s' } as React.CSSProperties}>
      <div role="status" className="h-[18px] font-alexandria text-[11px] font-bold text-[#2f2f2f]">{copied ? '✓ تم النسخ' : ''}</div>
      <button type="button" onClick={copy} aria-label={`نسخ ${EMAIL}`} dir="ltr" className="pointer-events-auto cursor-pointer px-2 py-1">
        {t ? <img src={t.url} alt={EMAIL} draggable={false} className="block max-w-none" style={{ width: t.w, height: t.h, marginBlock: -t.pad * 0.5 }} />
          : <span className="text-[12px] text-[#333]">{EMAIL}</span>}
      </button>
    </div>
  );
}
