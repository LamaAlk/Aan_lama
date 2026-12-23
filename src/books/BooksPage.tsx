/** «الكتب والدفاتر»: the shelf of imported PDFs and notebooks. */
import { FilePlus2, FileUp } from 'lucide-react';
import { PageRail } from '../components/PageRail';
import React, { useEffect, useRef, useState } from 'react';
import { Reader } from './Reader';
import { listBooks, newId, removeBook, saveFile, saveMeta, type BookMeta, type PaperKind } from './store';
import { openPdf } from './pdf';
import './books.css';

const PAPERS: Array<{ id: PaperKind; label: string }> = [
  { id: 'lines', label: 'مسطّر' },
  { id: 'grid', label: 'مربعات' },
  { id: 'dots', label: 'منقّط' },
  { id: 'blank', label: 'أبيض' },
];

async function importPdf(file: File): Promise<BookMeta> {
  const data = await file.arrayBuffer();
  const { doc } = await openPdf(data);
  try {
    const first = await doc.getPage(1);
    const viewport = first.getViewport({ scale: 260 / first.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await first.render({ canvas, viewport }).promise;
    const meta: BookMeta = {
      id: newId(), kind: 'pdf', title: file.name.replace(/\.pdf$/i, ''), createdAt: Date.now(),
      pages: doc.numPages, lastPage: 1, thumb: canvas.toDataURL('image/jpeg', 0.75),
    };
    await saveFile(meta.id, data);
    await saveMeta(meta);
    return meta;
  } finally {
    void doc.loadingTask.destroy();
  }
}

export const BooksPage: React.FC = () => {
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [open, setOpen] = useState<BookMeta | null>(null);
  const [busy, setBusy] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const reload = () => listBooks().then(setBooks).catch(() => setBusy('تعذّر الوصول إلى تخزين الجهاز'));

  useEffect(() => {
    if (!open) void reload();
  }, [open]);

  const onFiles = async (files: FileList | null) => {
    const list = Array.from(files || []);
    let last: BookMeta | null = null;
    for (const file of list) {
      setBusy(`جارٍ استيراد «${file.name}»…`);
      try {
        last = await importPdf(file);
      } catch (err) {
        console.error(err);
        setBusy(`تعذّر استيراد «${file.name}»`);
        await reload();
        return;
      }
    }
    setBusy('');
    if (list.length === 1 && last) setOpen(last);
    else await reload();
  };

  const newNotebook = async (paper: PaperKind) => {
    const meta: BookMeta = {
      id: newId(), kind: 'notebook', paper, createdAt: Date.now(), pages: 1, lastPage: 1,
      title: `دفتر ${books.filter((b) => b.kind === 'notebook').length + 1}`,
    };
    await saveMeta(meta);
    setChoosing(false);
    setOpen(meta);
  };

  if (open) return <div className="bk" dir="rtl"><Reader book={open} onClose={() => setOpen(null)} /></div>;

  return (
    <div className="bk" dir="rtl">
      {window.matchMedia('(max-width: 767px)').matches && (
        <PageRail label="أدوات المكتبة">
          <div className="flex items-center gap-0.5">
            <button type="button" aria-label="استيراد PDF" onClick={() => input.current?.click()} className="w-7 h-7 flex items-center justify-center rounded-full cursor-pointer"><FileUp className="w-4 h-4" /></button>
            <button type="button" aria-label="دفتر جديد" onClick={() => setChoosing(!choosing)} className="w-7 h-7 flex items-center justify-center rounded-full cursor-pointer"><FilePlus2 className="w-4 h-4" /></button>
          </div>
        </PageRail>
      )}
      <div className="bk-bar">
        <span className="bk-title">المكتبة</span>
        <button type="button" className="bk-main" onClick={() => input.current?.click()}>استيراد PDF</button>
        <button type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>دفتر جديد</button>
        {choosing && PAPERS.map((p) => <button key={p.id} type="button" onClick={() => void newNotebook(p.id)}>{p.label}</button>)}
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden
          onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
      </div>
      {busy && <p className="bk-status" role="status">{busy}</p>}
      <div className="bk-shelf">
        {books.map((b) => (
          <div key={b.id} className="bk-card">
            <button type="button" className={`bk-cover ${b.kind === 'notebook' ? `bk-paper-${b.paper}` : ''}`} onClick={() => setOpen(b)} aria-label={b.title}>
              {b.thumb && <img src={b.thumb} alt="" />}
            </button>
            <span dir="auto">{b.title}</span>
            <button type="button" className="bk-del"
              onClick={() => {
                if (deleting !== b.id) return setDeleting(b.id);
                void removeBook(b.id).then(reload);
              }}
              onBlur={() => setDeleting(null)}>
              {deleting === b.id ? 'تأكيد الحذف' : 'حذف'}
            </button>
          </div>
        ))}
        {!books.length && !busy && <p className="bk-status">استوردي ملف PDF أو أنشئي دفتراً</p>}
      </div>
    </div>
  );
};
