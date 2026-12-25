/**
 * The bar shown while the admin is in «وضع تحرير الأدوات»: how to mark, what each colour means,
 * a preview of the page as a member or as a visitor, and the way out.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { clearUiMarks, isUiEdit, previewUiRole, setUiEdit, uiMarkCounts, uiPreviewRole, UI_EDIT_EVENT, type UiRole } from '../ui/uiRules';

const Dot: React.FC<{ c: string; ring?: string }> = ({ c, ring = '#fff' }) => (
  <span className="inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c, border: `1.5px solid ${ring}` }} />
);

export const UiEditBar: React.FC = () => {
  const [on, setOn] = useState(isUiEdit());
  const [counts, setCounts] = useState(uiMarkCounts());
  const [view, setView] = useState<UiRole | null>(uiPreviewRole());
  useEffect(() => {
    const sync = () => {
      setOn(isUiEdit());
      setView(uiPreviewRole());
      setCounts(uiMarkCounts());
    };
    window.addEventListener(UI_EDIT_EVENT, sync);
    // counts follow each corner click
    const t = window.setInterval(sync, 800);
    return () => {
      window.removeEventListener(UI_EDIT_EVENT, sync);
      window.clearInterval(t);
    };
  }, []);
  if (!on) return null;
  const chip = (role: UiRole | null, label: string) => (
    <button
      type="button"
      onClick={() => previewUiRole(role)}
      className={`rounded-md px-2 py-0.5 text-[11px] ${view === role ? 'bg-[#1A1917] text-white dark:bg-white dark:text-[#1A1917]' : 'bg-black/5 dark:bg-white/10'}`}
    >
      {label}
    </button>
  );
  return createPortal(
    <div
      dir="rtl"
      data-ui-skip
      className="fixed bottom-3 left-1/2 z-[2147483000] flex -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6]/95 px-3 py-2 text-[11px] text-[#1A1917] shadow-2xl backdrop-blur dark:border-[#2C2A26] dark:bg-[#191816]/95 dark:text-[#F3EFE7]"
      style={{ maxWidth: 'calc(100vw - 24px)' }}
    >
      <b className="text-xs">وضع تحرير الأدوات</b>
      <span className="opacity-75">النقر على الزاوية العليا اليسرى لأي زر أو لوحة أو أداة</span>
      <span className="flex items-center gap-1"><Dot c="#fff" ring="#8E8A84" /> للجميع</span>
      <span className="flex items-center gap-1"><Dot c="#D93A2B" /> للأدمن فقط ({counts.red})</span>
      <span className="flex items-center gap-1"><Dot c="#8E8A84" /> ممنوع على الزائر ({counts.grey})</span>
      <span className="flex items-center gap-1">
        معاينة: {chip(null, 'أدمن')} {chip('member', 'مسجّلة')} {chip('guest', 'زائر')}
      </span>
      <button
        type="button"
        className="rounded-md px-2 py-0.5 text-[11px] text-[#B23A2B] hover:bg-black/5"
        onClick={() => {
          if (window.confirm('مسح كل العلامات؟ يرجع كل شي يظهر للجميع.')) clearUiMarks();
        }}
      >
        مسح العلامات
      </button>
      <button type="button" className="rounded-md bg-[#1A1917] px-2.5 py-1 text-[11px] text-white dark:bg-white dark:text-[#1A1917]" onClick={() => setUiEdit(false)}>
        خروج
      </button>
    </div>,
    document.body
  );
};
