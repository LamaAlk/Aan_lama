/**
 * Beta: Lama's «مُعِين التَّرْتِيل» app (repo LamaAlk/trtil), opened inside RAQIM.
 *   quran  → «القرآن بصوتك»: its reading mode (recite and it follows you)
 *   dhikr  → «المسبحة الصوتية» (under training): its dhikr mode
 * The app is bundled as-is and shown in a frame that may use the microphone.
 */
import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { getTarteelHtml } from '../assets/tarteel/tarteelHtml';

export type TarteelMode = 'quran' | 'dhikr';

const TITLES: Record<TarteelMode, { title: string; badge: string }> = {
  quran: { title: 'كليم', badge: 'تجريبي' },
  dhikr: { title: 'المسبحة الصوتية', badge: 'تحت التدريب' },
};

/** The tab inside مُعِين التَّرْتِيل that each entry opens. */
const TAB_LABEL: Record<TarteelMode, string> = {
  quran: 'وضع القراءة',
  dhikr: 'وضع الذكر',
};

export const TarteelOverlay: React.FC<{ mode: TarteelMode | null; onClose: () => void }> = ({ mode, onClose }) => {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  /** Once the app has drawn, switch it to the requested mode. */
  const pickTab = () => {
    if (!mode) return;
    const want = TAB_LABEL[mode];
    let tries = 0;
    const tick = () => {
      const doc = frameRef.current?.contentDocument;
      const tabs = doc ? (Array.from(doc.querySelectorAll('button[role="tab"]')) as HTMLButtonElement[]) : [];
      const btn = tabs.find((b) => b.textContent?.trim() === want);
      if (btn) {
        if (btn.getAttribute('aria-selected') !== 'true') btn.click();
        return;
      }
      if (++tries < 40) window.setTimeout(tick, 150);
    };
    tick();
  };

  if (!mode) return null;
  const t = TITLES[mode];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`${t.title} — ${t.badge}`}
      className="fixed inset-0 z-[85] flex flex-col bg-[#F6F4EF] dark:bg-[#141311]"
    >
      <div className="h-10 shrink-0 flex items-center gap-2 px-3 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق والرجوع إلى محفوظ"
          title="رجوع إلى محفوظ"
          className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-[#1A1917] dark:text-[#F3EFE6]"
        >
          <X className="w-4 h-4" />
        </button>
        <span className="text-sm font-alexandria font-bold text-[#57534E] dark:text-[#CFC8BC]">{t.title}</span>
        <span className="text-[10px] font-alexandria font-semibold px-2 py-0.5 rounded-full bg-[#E7E5E4] text-[#78716C] dark:bg-[#2C2A26] dark:text-[#A8A29E]">
          {t.badge}
        </span>
        <span className="ms-auto text-[10px] text-[#A8A29E]">من مُعِين التَّرْتِيل</span>
      </div>
      <iframe
        key={mode}
        ref={frameRef}
        title={t.title}
        srcDoc={getTarteelHtml()}
        onLoad={pickTab}
        allow="microphone; autoplay; clipboard-write"
        className="flex-1 w-full border-0 bg-white"
      />
    </div>
  );
};
