/** عنوان الورقة في نطاقه أعلى الصفحة: يظهر في كل الأوراق ويُعدَّل بالنقر */
import React, { useState } from 'react';

/** ما يُعرض إن لم يُسمَّ: أول ثلاث كلمات ثم نقاط */
export function autoTitle(text: string): string {
  const words = text.replace(/[«»]/g, '').trim().split(/\s+/).filter(Boolean);
  return words.length > 3 ? `${words.slice(0, 3).join(' ')}…` : words.join(' ');
}

export const PageTitle: React.FC<{ title: string; onSave: (t: string) => void }> = ({ title, onSave }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const style = 'w-full text-center font-alexandria font-bold text-[#1B1A18] dark:text-[#F3EFE7]';
  const save = () => {
    if (draft !== null && draft.trim() !== title) onSave(draft.trim());
    setDraft(null);
  };
  return draft === null ? (
    <button type="button" dir="rtl" title="تعديل العنوان" onClick={() => setDraft(title)} className={`${style} truncate cursor-text`} style={{ fontSize: 15 }}>{title}</button>
  ) : (
    <input autoFocus dir="rtl" aria-label="عنوان الصفحة" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') setDraft(null); }}
      className={`${style} bg-transparent border-b border-current/30 focus:outline-none select-text`} style={{ fontSize: 15 }} />
  );
};
