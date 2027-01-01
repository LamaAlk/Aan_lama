/** «مشاركة»: ينسخ رابط «آن» الرئيسي، فلا يظهر شريط العنوان في وضع ملء الشاشة. */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2 } from 'lucide-react';

const APP_LINK = 'https://aan-lama.web.app/';

export const ShareLinkButton: React.FC<{ className: string; color?: string }> = ({ className, color }) => {
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(''), 2500);
    return () => window.clearTimeout(t);
  }, [note]);
  const copy = () => {
    const done = () => setNote('نُسخ رابط «آن»');
    const failed = () => setNote(APP_LINK);
    if (navigator.clipboard) navigator.clipboard.writeText(APP_LINK).then(done, failed);
    else failed();
  };
  return (
    <>
      <button type="button" aria-label="مشاركة: نسخ رابط آن" title="مشاركة: نسخ رابط آن" onClick={copy} className={className}>
        <Share2 size={17} color={color} aria-hidden="true" />
      </button>
      {note && createPortal(
        <div role="status" dir="auto" className="fixed top-16 left-1/2 -translate-x-1/2 z-[70] rounded-full bg-[#1A1917] text-white text-[13px] font-semibold px-4 py-2 whitespace-nowrap select-all">{note}</div>,
        document.body
      )}
    </>
  );
};
