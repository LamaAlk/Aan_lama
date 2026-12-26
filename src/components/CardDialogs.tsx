/** نافذتا البطاقة: تعديل نسختك الخاصة، ومشاركتها منشورًا للأصدقاء أو للعامة */
import React, { useState } from 'react';
import type { CustomDuaItem } from '../types';
import { listPostsOf, publishPost } from '../cloud/cloud';
import { useCloudSession } from '../cloud/CloudSession';

const Sheet: React.FC<{ label: string; onClose: () => void; children: React.ReactNode }> = ({ label, onClose, children }) => (
  <div role="dialog" aria-label={label} dir="rtl" onClick={onClose} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/35 p-3">
    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md max-h-full overflow-y-auto rounded-3xl bg-white dark:bg-[#1A1917] text-[#1A1917] dark:text-[#F3EFE7] p-4 flex flex-col gap-2.5">
      <h2 className="text-sm font-bold font-alexandria text-center">{label}</h2>
      {children}
    </div>
  </div>
);

const field = 'w-full rounded-xl bg-black/5 dark:bg-white/10 px-3 py-2 text-sm outline-none';
const main = 'h-10 rounded-full bg-[#15803D] text-white text-sm font-bold cursor-pointer disabled:opacity-50';
const soft = 'h-10 rounded-full bg-black/5 dark:bg-white/10 text-sm font-bold cursor-pointer disabled:opacity-50';

export const CardEditDialog: React.FC<{ dua: CustomDuaItem; onSave: (next: CustomDuaItem) => void; onClose: () => void }> = ({ dua, onSave, onClose }) => {
  const [title, setTitle] = useState(dua.title);
  const [text, setText] = useState(dua.text);
  return (
    <Sheet label="تعديل البطاقة" onClose={onClose}>
      <input aria-label="عنوان البطاقة" value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
      <textarea aria-label="نص البطاقة" value={text} onChange={(e) => setText(e.target.value)} rows={12} className={`${field} leading-7`} />
      <p className="text-[11px] text-center opacity-70">تعديلك خاص بك، ولا يغيّر البطاقة عند غيرك.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={main} disabled={!text.trim()} onClick={() => onSave({ ...dua, title: title.trim() || dua.title, text: text.trim() })}>حفظ</button>
        <button type="button" className={soft} onClick={onClose}>رجوع</button>
      </div>
    </Sheet>
  );
};

export const CardShareDialog: React.FC<{ dua: CustomDuaItem; onClose: () => void }> = ({ dua, onClose }) => {
  const { profile } = useCloudSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const share = async (visibility: 'friends' | 'public') => {
    if (!profile) return;
    setBusy(true);
    setDone('');
    try {
      // المشاركة مرة ثانية تحدّث المنشور نفسه
      const planId = `card:${dua.id}`;
      const old = (await listPostsOf(profile.uid)).find((p) => p.planId === planId);
      await publishPost(profile, {
        id: old?.id,
        planId,
        title: dua.title,
        text: dua.text,
        imageDataUrl: dua.imageUrl,
        flags: [],
        visibility,
        dateStr: new Date().toISOString().slice(0, 10),
      });
      setDone(visibility === 'friends' ? 'نُشرت للأصدقاء في منشوراتك' : 'نُشرت للعامة في منشوراتك');
    } catch (err) {
      setDone(err instanceof Error ? err.message : 'تعذرت المشاركة');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet label={`مشاركة «${dua.title}»`} onClose={onClose}>
      {profile ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={main} disabled={busy} onClick={() => void share('friends')}>الأصدقاء</button>
          <button type="button" className={main} disabled={busy} onClick={() => void share('public')}>العامة</button>
        </div>
      ) : (
        <p className="text-xs text-center">المشاركة تحتاج حسابًا: ادخل بكودك أولًا.</p>
      )}
      {dua.text.length > 4000 && <p className="text-[11px] text-center text-[#B42318]">النص طويل: يُنشر أول ٤٠٠٠ حرف.</p>}
      {done && <p role="status" className="text-xs text-center font-bold">{done}</p>}
      <button type="button" className={soft} onClick={onClose}>رجوع</button>
    </Sheet>
  );
};
