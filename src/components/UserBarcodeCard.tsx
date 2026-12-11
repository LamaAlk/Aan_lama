import React, { useEffect, useState } from 'react';
import { Copy, Check, Download, QrCode } from 'lucide-react';
import {
  downloadUserBarcodeCardPng,
  generateUserQrDataUrl,
  getLinearBarcodeBars,
} from '../utils/userCodeAuth';

interface UserBarcodeCardProps {
  code: string;
  name: string;
  isDark?: boolean;
  compact?: boolean;
}

export const UserBarcodeCard: React.FC<UserBarcodeCardProps> = ({
  code,
  name,
  isDark = false,
  compact = false,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (!code) return;
    generateUserQrDataUrl(code, name || code, '#1D1D1F', '#FFFFFF')
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(console.error);
    return () => {
      active = false;
    };
  }, [code, name]);

  const bars = getLinearBarcodeBars(code);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadCard = async () => {
    setDownloading(true);
    try {
      await downloadUserBarcodeCardPng(code, name || code, isDark);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="bg-[#F4F4F6] dark:bg-[#24232D] rounded-2xl p-4 text-center space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-alexandria font-bold opacity-80">
          <QrCode className="w-3.5 h-3.5" />
          <span>بطاقة كودي</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] text-[11px] font-alexandria font-bold cursor-pointer hover:opacity-85"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
        </button>
      </div>

      <div>
        <div className="text-sm font-alexandria font-bold">{name || 'آن'}</div>
        <div
          dir="ltr"
          className="inline-block mt-1 px-3 py-1 rounded-lg bg-[#FFFFFF] dark:bg-[#1D1C24] font-mono text-xs font-bold tracking-wider select-all"
        >
          {code}
        </div>
      </div>

      <div className="flex flex-col items-center justify-center">
        <div className="p-2 bg-[#FFFFFF] rounded-2xl inline-block">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={name || code}
              className={`${compact ? 'w-32 h-32' : 'w-40 h-40'} object-contain block`}
            />
          ) : (
            <div
              className={`${compact ? 'w-32 h-32' : 'w-40 h-40'} bg-[#E8E8ED] animate-pulse rounded-xl`}
            />
          )}
        </div>

        <div className="mt-2 px-3 py-1 bg-[#FFFFFF] rounded-lg inline-flex items-center justify-center gap-[1px]">
          {bars.map((w, idx) => (
            <span
              key={idx}
              style={{ width: `${w * 2}px` }}
              className={`h-5 block ${idx % 2 === 0 ? 'bg-[#1D1D1F]' : 'bg-[#FFFFFF]'}`}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={handleDownloadCard}
        disabled={downloading}
        className="w-full py-2 px-4 bg-[#E6E2F0] text-[#454448] dark:bg-[#2F2B3B] dark:text-[#EFEBF7] rounded-xl text-xs font-alexandria font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-60"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{downloading ? 'جاري التجهيز...' : 'حفظ كصورة QR'}</span>
      </button>
    </div>
  );
};
