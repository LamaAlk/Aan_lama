/**
 * «شرح التطبيق»: her scroll-driven guide (public/guide, also a page of its own at /guide/), over the app.
 * Opened from the profile's tab, the pages' names, and «استكشاف» on the sign-in screen.
 */
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

declare const __BUILD_ID__: string;
export type GuideSection = 'flow' | 'kaleem' | 'misbaha' | 'marqum';
const OPEN = 'raqim:open-guide';
export const openGuide = (section?: GuideSection) => window.dispatchEvent(new CustomEvent(OPEN, { detail: section }));

export const AanGuide: React.FC = () => {
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const open = (e: Event) => setAt((e as CustomEvent<string | undefined>).detail || '');
    const message = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data === 'aan:guide-close') setAt(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setAt(null); };
    window.addEventListener(OPEN, open);
    window.addEventListener('message', message);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener(OPEN, open);
      window.removeEventListener('message', message);
      window.removeEventListener('keydown', key);
    };
  }, []);
  if (at === null) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="شرح التطبيق" className="fixed inset-0 z-[95] bg-gradient-to-b from-white to-[#e4e4e7]">
      <iframe title="شرح التطبيق" src={`./guide/view.html?v=${__BUILD_ID__}${at ? `#${at}` : ''}`} className="mx-auto block h-full border-0"
        // على الشاشات الواسعة تنعرض بوضع الجوال
        style={{ width: window.innerWidth / window.innerHeight > 0.62 && window.innerWidth > 560 ? 'min(100vw, calc(100dvh * .516), 480px)' : '100%' }}
        onLoad={(e) => e.currentTarget.contentWindow?.focus()} />
      <button type="button" aria-label="إغلاق الشرح" title="إغلاق" onClick={() => setAt(null)}
        className="absolute left-3 grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-black/5 text-[#1A1917] hover:bg-black/10"
        style={{ top: 'max(12px, env(safe-area-inset-top))' }}>
        <X className="h-5 w-5" />
      </button>
    </div>
  );
};
