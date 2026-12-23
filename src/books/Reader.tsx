/** An open book or notebook: one whole page on the screen, its tools and page turning. */
import { Eraser, MousePointer2, PenLine, Shapes, StickyNote, Undo2 } from 'lucide-react';
import { PageRail } from '../components/PageRail';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PageView } from './PageView';
import { ToolWheel, COLORS, type Tool } from './ToolWheel';
import { loadFile, loadMarks, saveMarks, saveMeta, type BookMeta, type Item, type PenKind } from './store';
import { openPdf, type OpenPdf } from './pdf';

export const Reader: React.FC<{ book: BookMeta; onClose: () => void }> = ({ book: initial, onClose }) => {
  const [book, setBook] = useState(initial);
  const [page, setPage] = useState(initial.lastPage || 1);
  const [pdf, setPdf] = useState<OpenPdf | null>(null);
  const [failed, setFailed] = useState('');
  const [zoom, setZoom] = useState(1);
  const [ratio, setRatio] = useState(Math.SQRT2);
  const [area, setArea] = useState<[number, number]>([0, 0]);
  const [marks, setMarks] = useState<{ page: number; items: Item[] } | null>(null);
  const [history, setHistory] = useState<{ undo: Item[][]; redo: Item[][] }>({ undo: [], redo: [] });
  const [tool, setTool] = useState<Tool>(initial.kind === 'pdf' ? 'select' : 'draw');
  const [pen, setPen] = useState<PenKind>('pen');
  const [color, setColor] = useState(COLORS[COLORS.length - 1]);
  const [size, setSize] = useState(3);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initial.kind !== 'pdf') return;
    let gone = false;
    let opened: OpenPdf | null = null;
    void (async () => {
      const data = await loadFile(initial.id);
      if (!data) throw new Error('missing file');
      opened = await openPdf(data);
      if (!gone) setPdf(opened);
    })().catch((err) => {
      console.error(err);
      if (!gone) setFailed('تعذّر فتح الملف');
    });
    return () => {
      gone = true;
      void opened?.doc.loadingTask.destroy();
    };
  }, [initial]);

  useEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setArea([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let gone = false;
    setMarks(null);
    setHistory({ undo: [], redo: [] });
    void loadMarks(initial.id, page).then((items) => !gone && setMarks({ page, items }));
    void pdf?.doc.getPage(page).then((pg) => {
      const v = pg.getViewport({ scale: 1 });
      if (!gone) setRatio(v.height / v.width);
    });
    void saveMeta({ ...book, lastPage: page });
    return () => {
      gone = true;
    };
  }, [initial.id, page, pdf, book]);

  const put = useCallback(
    (items: Item[]) => {
      setMarks({ page, items });
      void saveMarks(initial.id, page, items).catch(() => setFailed('امتلأت مساحة الجهاز: لم يُحفظ التعديل'));
    },
    [initial.id, page],
  );
  const change = (items: Item[]) => {
    if (!marks) return;
    setHistory((h) => ({ undo: [...h.undo.slice(-60), marks.items], redo: [] }));
    put(items);
  };
  const undo = () => {
    const back = history.undo[history.undo.length - 1];
    if (!back || !marks) return;
    setHistory({ undo: history.undo.slice(0, -1), redo: [...history.redo, marks.items] });
    put(back);
  };
  const redo = () => {
    const next = history.redo[history.redo.length - 1];
    if (!next || !marks) return;
    setHistory({ undo: [...history.undo, marks.items], redo: history.redo.slice(0, -1) });
    put(next);
  };

  const go = (n: number) => setPage(Math.max(1, Math.min(book.pages, n)));
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if ((e.target as HTMLElement).closest?.('input, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.stopPropagation(); // the app's own undo stays out of it while a book is open
      if (e.shiftKey) redo();
      else undo();
    } else if (e.key === 'ArrowLeft') go(page + 1);
    else if (e.key === 'ArrowRight') go(page - 1);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const fit = Math.max(120, Math.min(area[0] - 24, (area[1] - 16) / ratio));
  const width = area[0] ? Math.round(fit * zoom) : 0;

  const pickTool = (t: Tool) => {
    setTool(t);
    // on a book «التحديد بالقلم» is the highlighter; on a notebook it writes with the chosen pen
    const nextPen = t === 'draw' && initial.kind === 'pdf' ? 'marker' : pen;
    setPen(nextPen);
    if (t === 'draw' && nextPen === 'marker' && color === COLORS[6]) setColor(COLORS[1]);
  };
  const phone = window.matchMedia('(max-width: 767px)').matches;
  const railTools: Array<[Tool, string, React.ReactNode]> = [
    ['draw', 'القلم', <PenLine className="w-4 h-4" />],
    ['select', 'تحديد نص', <MousePointer2 className="w-4 h-4" />],
    ['shape', 'الرسم الهندسي', <Shapes className="w-4 h-4" />],
    ['text', 'ملاحظة', <StickyNote className="w-4 h-4" />],
    ['eraser', 'ممحاة', <Eraser className="w-4 h-4" />],
  ];

  return (
    <div className="bk-reader">
      {phone && (
        <PageRail label="أدوات المكتبة">
          <div className="flex items-center gap-0.5">
            {railTools.map(([id, label, icon]) => (
              <button key={id} type="button" aria-label={label} title={label} aria-pressed={tool === id} onClick={() => pickTool(id)}
                className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full cursor-pointer ${tool === id ? '!bg-white/30' : ''}`}>
                {icon}
              </button>
            ))}
            <button type="button" aria-label="تراجع" disabled={!history.undo.length} onClick={undo}
              className="w-7 h-7 shrink-0 flex items-center justify-center rounded-full cursor-pointer disabled:opacity-40"><Undo2 className="w-4 h-4" /></button>
          </div>
        </PageRail>
      )}
      <div className="bk-bar">
        <button type="button" onClick={onClose}>المكتبة</button>
        <span className="bk-title" dir="auto">{book.title}</span>
        <span className="bk-group">
          <button type="button" aria-label="الصفحة السابقة" disabled={page <= 1} onClick={() => go(page - 1)}>‹</button>
          <input aria-label="رقم الصفحة" inputMode="numeric" key={page} defaultValue={page}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={(e) => { const n = parseInt(e.target.value, 10); if (n) go(n); e.target.value = String(n ? Math.max(1, Math.min(book.pages, n)) : page); }} />
          <span>/ {book.pages}</span>
          <button type="button" aria-label="الصفحة التالية" disabled={page >= book.pages} onClick={() => go(page + 1)}>›</button>
          {book.kind === 'notebook' && (
            <button type="button" onClick={() => { setBook({ ...book, pages: book.pages + 1 }); setPage(book.pages + 1); }}>+ صفحة</button>
          )}
        </span>
        <span className="bk-group">
          <button type="button" aria-label="تصغير" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))}>−</button>
          <button type="button" aria-label="ملاءمة الصفحة" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="تكبير" disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, zoom + 0.5))}>+</button>
        </span>
      </div>
      <div ref={stage} className="bk-stage">
        {width > 0 && marks?.page === page && (initial.kind === 'notebook' || pdf) && (
          <PageView key={page} book={book} page={page} pdf={pdf} width={width} ratio={ratio} tool={tool} pen={pen} color={color}
            size={size} items={marks.items} onChange={change} />
        )}
        {(failed || (initial.kind === 'pdf' && !pdf)) && <p className="bk-status">{failed || 'جارٍ فتح الملف…'}</p>}
      </div>
      <ToolWheel tool={tool} pen={pen} color={color} size={size} canUndo={history.undo.length > 0} canRedo={history.redo.length > 0}
        onTool={pickTool}
        onPen={(p) => { setPen(p); if (p === 'marker' && color === COLORS[6]) setColor(COLORS[1]); }}
        onColor={setColor} onSize={setSize} onUndo={undo} onRedo={redo} />
    </div>
  );
};
