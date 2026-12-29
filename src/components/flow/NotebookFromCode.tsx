/** خانة «إضافة دفتر من كود»: ينزل الدفتر المشارك نسخةً خاصة، بلا إضافة صاحبه */
import React, { useState } from 'react';
import { CloudError, fetchNotebook } from '../../cloud/cloud';
import { useCloudSession } from '../../cloud/CloudSession';
import { cleanNotebookCode, NOTEBOOK_CODE_LENGTH, type SharedNotebook } from '../../utils/notebookCode';

export function NotebookFromCode({ onNotebook }: { onNotebook: (book: SharedNotebook) => void }) {
  const { profile, user, setGuest } = useCloudSession();
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const code = cleanNotebookCode(raw);

  const add = async () => {
    if (busy) return;
    if (!profile) return;
    if (code.length !== NOTEBOOK_CODE_LENGTH) { setMsg('كود الدفتر من عشر خانات: أرقام وحروف.'); return; }
    setBusy(true);
    setMsg('');
    try {
      const book = await fetchNotebook(code);
      if (book) { onNotebook(book); return; }
      setMsg('لا يوجد دفتر بهذا الكود.');
    } catch (err) {
      setMsg(err instanceof CloudError ? err.message : 'تعذر تنزيل الدفتر. تلزم إعادة المحاولة.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="rounded-xl bg-[#F6F5F2] dark:bg-[#24211D] p-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <label htmlFor="notebook-code" className="block text-xs font-bold">إضافة دفتر من كود</label>
      <div className="flex gap-1.5">
        <input id="notebook-code" dir="ltr" value={raw} onChange={(e) => { setRaw(e.target.value); setMsg(''); }} placeholder="··········"
          autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          className="flex-1 min-w-0 rounded-full bg-white dark:bg-[#191816] px-3 py-2 text-center text-[16px] font-mono font-bold tracking-[.12em] uppercase focus:outline-none" />
        <button type="submit" disabled={busy || !code || !profile}
          className="shrink-0 rounded-full bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513] px-4 text-xs font-bold disabled:opacity-40 cursor-pointer">{busy ? 'لحظة…' : 'إضافة'}</button>
      </div>
      {!profile && (
        <p className="text-[11px] leading-5">
          إضافة دفتر من كود تحتاج حسابًا.
          {!user && <button type="button" onClick={() => setGuest(false)} className="mr-1.5 font-bold underline underline-offset-4 cursor-pointer">الدخول أو إنشاء حساب</button>}
        </p>
      )}
      {msg && <p role="status" className="text-[11px] leading-5">{msg}</p>}
    </form>
  );
}
