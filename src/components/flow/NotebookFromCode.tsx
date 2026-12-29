/** «إضافة من كود»: ينزل الدفتر المشارك نسخةً خاصة، بلا إضافة صاحبه. يلزم حساب */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloudError, fetchNotebook } from '../../cloud/cloud';
import { useCloudSession } from '../../cloud/CloudSession';
import { cleanNotebookCode, NOTEBOOK_CODE_LENGTH, type SharedNotebook } from '../../utils/notebookCode';

export function NotebookFromCode({ onNotebook, onClose }: { onNotebook: (book: SharedNotebook) => void; onClose: () => void }) {
  const { profile, user, setGuest } = useCloudSession();
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const code = cleanNotebookCode(raw);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const add = async () => {
    if (busy) return;
    if (!profile) return;
    if (code.length !== NOTEBOOK_CODE_LENGTH) { setMsg('كود الدفتر من عشر خانات: أرقام وحروف.'); return; }
    setBusy(true);
    setMsg('');
    try {
      const book = await fetchNotebook(code);
      if (book) { onNotebook(book); onClose(); return; }
      setMsg('لا يوجد دفتر بهذا الكود.');
    } catch (err) {
      setMsg(err instanceof CloudError ? err.message : 'تعذر تنزيل الدفتر. تلزم إعادة المحاولة.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div role="dialog" aria-label="إضافة دفتر من كود" dir="rtl" onClick={onClose} className="fixed inset-0 z-[80] flex items-start justify-center bg-black/35 px-3 pt-[16vh]">
    <form onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1A1917] text-[#1A1917] dark:text-[#F3EFE7] font-tajawal p-4 space-y-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <label htmlFor="notebook-code" className="block text-center text-sm font-bold">إضافة دفتر من كود</label>
      <div className="flex gap-1.5">
        <input id="notebook-code" dir="ltr" value={raw} onChange={(e) => { setRaw(e.target.value); setMsg(''); }} placeholder="··········"
          autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          className="flex-1 min-w-0 rounded-full bg-[#F3F1EC] dark:bg-[#24211D] px-3 py-2 text-center text-[16px] font-mono font-bold tracking-[.12em] uppercase focus:outline-none" />
        <button type="submit" disabled={busy || !code || !profile}
          className="shrink-0 rounded-full bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513] px-4 text-xs font-bold disabled:opacity-40 cursor-pointer">{busy ? 'لحظة…' : 'إضافة'}</button>
      </div>
      {!profile && (
        <p className="text-[11px] leading-5">
          إضافة دفتر من كود تحتاج حسابًا.
          {!user && <button type="button" onClick={() => { onClose(); setGuest(false); }} className="mr-1.5 font-bold underline underline-offset-4 cursor-pointer">الدخول أو إنشاء حساب</button>}
        </p>
      )}
      {msg && <p role="status" className="text-[11px] leading-5">{msg}</p>}
    </form>
    </div>,
    document.body,
  );
}
