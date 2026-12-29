/** مشاركة دفتر: بكود لمن معه الكود، أو منشورًا للأصدقاء أو للعامة */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AyahFlowNode } from '../types';
import { listPostsOf, publishPost, shareNotebook, stopSharingNotebook } from '../cloud/cloud';
import { useCloudSession } from '../cloud/CloudSession';
import { CARD_POST, cardText, packCard } from '../data/tahsinCard';
import { greyOf } from './flow/FlowLayers';
import { newNotebookCode, packNotebook } from '../utils/notebookCode';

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

/** أسفل فهرس الدفتر: كوده لمن يشاركه، واسم من حرّره */
export const NotebookFoot: React.FC<{ node: AyahFlowNode; onShare: () => void }> = ({ node, onShare }) => {
  const { profile } = useCloudSession();
  const by = node.by || (node.shareCode ? profile?.name : '');
  return (
    <div dir="rtl" className="h-full flex flex-col items-center justify-end text-center">
      <button type="button" onClick={onShare} className="h-6 px-2 font-bold cursor-pointer whitespace-nowrap" style={{ fontSize: 11 }}>
        {node.shareCode ? <>كود الدفتر: <span dir="ltr" className="font-mono tracking-wider">{node.shareCode}</span></> : 'مشاركة الدفتر بكود'}
      </button>
      {by && <p className="w-full truncate opacity-70" style={{ fontSize: 10.5, lineHeight: 1.7 }}>حُرر بواسطة: {by}</p>}
    </div>
  );
};

export const CardShareDialog: React.FC<{
  node: AyahFlowNode;
  /** اسم الدفتر كما يظهر */
  name: string;
  onCode: (code: string | undefined) => void;
  onClose: () => void;
}> = ({ node, name, onCode, onClose }) => {
  const { profile } = useCloudSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const text = cardText(node);

  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true);
    setDone('');
    try { await fn(); } catch (err) { setDone(err instanceof Error ? err.message : 'تعذرت المشاركة'); } finally { setBusy(false); }
  };
  const sendable = node.items.some((it) => it.kind !== 'note');
  const upload = async (code: string) => { if (profile) await shareNotebook(profile, code, packNotebook({ ...node, color: greyOf(node.color, node.id) }, name, node.by || profile.name)); };
  const makeCode = () => attempt(async () => {
    const code = newNotebookCode();
    await upload(code);
    onCode(code);
  });
  /** النسخ أولًا (المتصفح يشترط أن يكون مع النقر)، ثم يُرفع آخر محتوى للدفتر */
  const copyCode = (code: string) => {
    void navigator.clipboard.writeText(code).then(() => setCopied(true), () => setDone('تعذر النسخ: الضغط المطوّل على الكود يحدده'));
    if (sendable) void attempt(() => upload(code));
  };
  const stopCode = (code: string) => attempt(async () => {
    if (profile) await stopSharingNotebook(profile.uid, code);
    onCode(undefined);
    setDone('أُوقف الكود. من أنزل الدفتر تبقى نسخته عنده');
  });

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
    <Sheet label={`مشاركة «${name}»`} onClose={onClose}>
      {profile ? (
        <>
        {node.shareCode ? (
          <div className="rounded-2xl bg-black/5 dark:bg-white/10 p-3 flex flex-col items-center gap-2">
            <span className="text-xs">كود الدفتر</span>
            <strong dir="ltr" className="font-mono text-2xl tracking-[.14em] select-all">{node.shareCode}</strong>
            <button type="button" className={`${main} w-full`} onClick={() => copyCode(node.shareCode!)}>{copied ? '✓ تم النسخ' : 'نسخ الكود'}</button>
            <p className="text-[11px] leading-5 text-center opacity-70">يُضاف من محفوظ ← «إضافة من كود»، ويلزم حساب. النسخ يرفع آخر تعديل على الدفتر، والملاحظات لا تُشارك.</p>
            <button type="button" disabled={busy} className="text-[11px] opacity-60 cursor-pointer px-3 py-1" onClick={() => void stopCode(node.shareCode!)}>إيقاف الكود</button>
          </div>
        ) : (
          <button type="button" className={main} disabled={busy || !sendable} onClick={() => void makeCode()}>{busy ? 'لحظة…' : 'إنشاء كود للدفتر'}</button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={main} disabled={busy} onClick={() => void share('friends')}>الأصدقاء</button>
          <button type="button" className={main} disabled={busy} onClick={() => void share('public')}>العامة</button>
        </div>
        </>
      ) : (
        <p className="text-xs text-center">المشاركة تحتاج حسابًا: يلزم الدخول بالكود أولًا.</p>
      )}
      {done && <p role="status" className="text-xs text-center font-bold">{done}</p>}
      <button type="button" className={soft} onClick={onClose}>رجوع</button>
    </Sheet>,
    document.body,
  );
};
