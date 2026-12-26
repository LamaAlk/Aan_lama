/** مشاركة بطاقة منشورًا للأصدقاء أو للعامة */
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import type { AyahFlowNode } from '../types';
import { listPostsOf, publishPost } from '../cloud/cloud';
import { useCloudSession } from '../cloud/CloudSession';
import { CARD_POST, cardText, packCard } from '../data/tahsinCard';

const Sheet: React.FC<{ label: string; onClose: () => void; children: React.ReactNode }> = ({ label, onClose, children }) => (
  <div role="dialog" aria-label={label} dir="rtl" onClick={onClose} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/35 p-3">
    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1A1917] text-[#1A1917] dark:text-[#F3EFE7] p-4 flex flex-col gap-2.5">
      <h2 className="text-sm font-bold font-alexandria text-center">{label}</h2>
      {children}
    </div>
  </div>
);

const main = 'h-10 rounded-full bg-[#15803D] text-white text-sm font-bold cursor-pointer disabled:opacity-50';
const soft = 'h-10 rounded-full bg-black/5 dark:bg-white/10 text-sm font-bold cursor-pointer';

export const CardShareDialog: React.FC<{ node: AyahFlowNode; onClose: () => void }> = ({ node, onClose }) => {
  const { profile } = useCloudSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const text = cardText(node);

  const share = async (visibility: 'friends' | 'public') => {
    if (!profile) return;
    setBusy(true);
    setDone('');
    try {
      // المشاركة مرة ثانية تحدّث المنشور نفسه
      const planId = `${CARD_POST}${node.id}`;
      const old = (await listPostsOf(profile.uid)).find((p) => p.planId === planId);
      await publishPost(profile, {
        id: old?.id,
        planId,
        planName: packCard(node),
        title: node.title,
        text,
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

  return createPortal(
    <Sheet label={`مشاركة «${node.title}»`} onClose={onClose}>
      {profile ? (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={main} disabled={busy} onClick={() => void share('friends')}>الأصدقاء</button>
          <button type="button" className={main} disabled={busy} onClick={() => void share('public')}>العامة</button>
        </div>
      ) : (
        <p className="text-xs text-center">المشاركة تحتاج حسابًا: ادخل بكودك أولًا.</p>
      )}
      {done && <p role="status" className="text-xs text-center font-bold">{done}</p>}
      <button type="button" className={soft} onClick={onClose}>رجوع</button>
    </Sheet>,
    document.body,
  );
};
