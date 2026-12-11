import React, { useEffect, useState } from 'react';
import { BookOpen, FileText, NotebookPen, Plus, Trash2, X } from 'lucide-react';
import { createSharedDoc, deleteSharedDoc, listSharedDocs, uploadDocPdf, type SharedDocKind, type SharedDocMeta } from '../cloud/cloud';
import { useCloudSession } from '../cloud/CloudSession';
import { SummaryStudio } from './SummaryStudio';

/** «الملخصات والمشاركة»: my summaries and shared notebooks, and those friends shared with me. */
export const OPEN_SHARED_DOCS_EVENT = 'raqim:open-shared-docs';

export function SharedDocsHub({ onClose }: { onClose: () => void }) {
  const session = useCloudSession();
  const [docs, setDocs] = useState<SharedDocMeta[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const signedIn = !!session.user;

  const refresh = () => listSharedDocs().then(setDocs).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  useEffect(() => { if (signedIn) void refresh(); }, [signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async (kind: SharedDocKind, file?: File) => {
    setBusy(kind === 'summary' ? 'جارٍ إنشاء الملخص…' : 'جارٍ إنشاء الدفتر…');
    setError('');
    try {
      const title = kind === 'summary' ? (file?.name.replace(/\.pdf$/i, '') || 'ملخص جديد') : 'دفتر مشترك';
      const doc = await createSharedDoc(kind, title, {});
      if (file) await uploadDocPdf(doc.id, file);
      setOpen(doc.id);
      void refresh();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); }
  };

  if (open) return <SummaryStudio docId={open} onClose={() => { setOpen(null); void refresh(); }} />;
  const mine = (docs || []).filter((d) => d.role === 'owner');
  const shared = (docs || []).filter((d) => d.role !== 'owner');
  const row = (d: SharedDocMeta) => <li key={d.id} className="flex items-center gap-2 rounded-xl bg-black/[.04] px-3 py-2">
    <button type="button" className="flex flex-1 items-center gap-2 text-start" onClick={() => setOpen(d.id)}>
      {d.kind === 'summary' ? <FileText size={18} /> : <NotebookPen size={18} />}
      <span className="flex-1"><b className="block">{d.title || (d.kind === 'summary' ? 'ملخص' : 'دفتر مشترك')}</b>
        <span className="text-xs text-black/50">{d.kind === 'summary' ? 'ملخص · PDF ودفتر' : 'دفتر مشترك'}{d.role === 'view' ? ' · اطلاع' : d.role === 'edit' ? ' · تعديل' : ''}</span></span>
    </button>
    {d.role === 'owner' && (confirm === d.id
      ? <span className="flex items-center gap-1 text-xs"><button type="button" className="rounded bg-[#b42318] px-2 py-1 text-white" onClick={() => { setConfirm(null); void deleteSharedDoc(d).then(refresh).catch((e) => setError(String(e?.message || e))); }}>حذف نهائي</button><button type="button" className="rounded border px-2 py-1" onClick={() => setConfirm(null)}>تراجع</button></span>
      : <button type="button" aria-label={'حذف ' + d.title} className="rounded p-1.5 hover:bg-black/10" onClick={() => setConfirm(d.id)}><Trash2 size={15} /></button>)}
  </li>;

  return <div className="fixed inset-0 z-[110] grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="الملخصات والمشاركة" onClick={onClose}>
    <div className="max-h-[90dvh] w-[min(94vw,560px)] space-y-4 overflow-auto rounded-2xl bg-[#faf8f3] p-5 text-[#1a1917]" dir="rtl" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">الملخصات والمشاركة</h2><button type="button" aria-label="إغلاق" onClick={onClose}><X size={20} /></button></div>
      {!session.configured || !signedIn ? <p className="text-sm">المشاركة تحتاج حسابًا. سجّلي الدخول بالكود من زر الحساب، ثم افتحي هذه النافذة من جديد.</p> : <>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#211d19] px-4 py-3 font-bold text-white"><Plus size={18} /> ملخص جديد من PDF
            <input type="file" accept="application/pdf,.pdf" hidden disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void create('summary', f); }} /></label>
          <button type="button" disabled={!!busy} onClick={() => void create('notebook')} className="flex items-center gap-2 rounded-xl border border-[#211d19] px-4 py-3 font-bold"><BookOpen size={18} /> دفتر مشترك جديد</button>
        </div>
        <p className="text-xs text-black/55">الملخص يفتح ملف PDF ودفترًا جنب بعض أو تحت بعض، ويتحركان معًا. تضيفين صديقاتك بصلاحية تعديل أو اطلاع، وتظهر تعديلات الكل مباشرة.</p>
        {busy && <p role="status" className="text-sm">{busy}</p>}
        {error && <p role="alert" className="rounded-lg bg-[#fde8e6] px-3 py-2 text-sm text-[#7a1d14]">{error}</p>}
        {docs === null && !error && <p className="text-sm text-black/50">جارٍ التحميل…</p>}
        {docs && <>
          <section><h3 className="mb-1 text-sm font-bold">ملخصاتي ودفاتري</h3>{mine.length ? <ul className="space-y-1.5">{mine.map(row)}</ul> : <p className="text-sm text-black/50">لا شيء بعد.</p>}</section>
          <section><h3 className="mb-1 text-sm font-bold">مشترك معي</h3>{shared.length ? <ul className="space-y-1.5">{shared.map(row)}</ul> : <p className="text-sm text-black/50">لم تشاركك صديقة شيئًا بعد.</p>}</section>
        </>}
      </>}
    </div>
  </div>;
}
