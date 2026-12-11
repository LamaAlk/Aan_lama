import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Columns2, Crop, Eraser, FileUp, Hand, ImagePlus, Link2, Pen, Plus, Rows2, SquareDashed, Trash2, Type, Users, X } from 'lucide-react';
import {
  compressImageDataUrl, currentUid, downloadDocPdf, listDocMembers, loadSharedDoc, mergeSharedDoc, removeDocMember,
  renameSharedDoc, setDocMember, uploadDocPdf, watchSharedDoc,
  type SharedDocData, type SharedDocMember, type SharedDocMeta,
} from '../cloud/cloud';
import { useCloudSession } from '../cloud/CloudSession';
import { openPdf, type PdfDoc } from '../utils/pdfRender';

/**
 * «الملخصات» and «الدفتر المشترك»: a PDF beside (or above) a notebook, shared with friends.
 * Everything drawn or written is stored as maps of items keyed by id, and every change is sent as a
 * small patch the server merges key by key, so friends editing different things never overwrite
 * each other. Changes from others arrive live.
 */
type Page = { order: number } | null;
type Item = { page: string; x: number; y: number; w: number; h: number; kind: 'text' | 'image'; text?: string; src?: string; color?: string } | null;
type Stroke = { target: 'pdf' | 'nb'; page: string; color: string; width: number; pts: number[] } | null;
type Doc = { pages: Record<string, Page>; items: Record<string, Item>; strokes: Record<string, Stroke>; layout?: 'side' | 'stack'; linked?: boolean };
type Tool = 'hand' | 'pen' | 'eraser' | 'select' | 'text';

const COLORS = ['#1a1917', '#b42318', '#1d5b78', '#2e7d32', '#c5a572'];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).slice(0, 12);
const asDoc = (d: SharedDocData): Doc => ({
  pages: (d.pages as Doc['pages']) || {},
  items: (d.items as Doc['items']) || {},
  strokes: (d.strokes as Doc['strokes']) || {},
  layout: (d.layout as Doc['layout']) || 'side',
  linked: d.linked !== false,
});
/** The same merge the server makes: maps key by key, anything else replaced. */
function merge(base: Doc, patch: Partial<Record<keyof Doc, unknown>>): Doc {
  const out: any = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = { ...out[k], ...(v as object) };
    else out[k] = v;
  }
  return out;
}
const pathOf = (pts: number[]) => pts.reduce((s, v, i) => s + (i % 2 ? `,${v.toFixed(4)}` : `${i ? ' L' : 'M'}${v.toFixed(4)}`), '');

export function SummaryStudio({ docId, onClose }: { docId: string; onClose: () => void }) {
  const session = useCloudSession();
  const [meta, setMeta] = useState<SharedDocMeta | null>(null);
  const [doc, setDoc] = useState<Doc>({ pages: {}, items: {}, strokes: {} });
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'loading' | 'saved' | 'saving' | 'offline'>('loading');
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [pdfBusy, setPdfBusy] = useState('');
  const [members, setMembers] = useState<SharedDocMember[] | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<string | null>(null);
  const pending = useRef<Record<string, any>>({});
  const timer = useRef(0);
  const me = useRef<string | null>(null);
  const pdfPane = useRef<HTMLDivElement>(null);
  const nbPane = useRef<HTMLDivElement>(null);
  const canEdit = meta?.role === 'owner' || meta?.role === 'edit';

  // ── load, then follow live changes ──
  useEffect(() => {
    let alive = true;
    let stop = () => {};
    (async () => {
      try {
        me.current = await currentUid();
        const { meta: m, data } = await loadSharedDoc(docId);
        if (!alive) return;
        setMeta(m);
        let d = asDoc(data);
        if (!Object.values(d.pages).some(Boolean)) {
          const first = uid();
          d = merge(d, { pages: { [first]: { order: 1 } } });
          if (m.role !== 'view') pending.current = { pages: { [first]: { order: 1 } } };
        }
        setDoc(d);
        setStatus('saved');
        stop = watchSharedDoc(docId, (incoming) => {
          // keep what this device has not sent yet on top of what arrived
          setDoc(merge(asDoc(incoming), pending.current as any));
        });
        if (Object.keys(pending.current).length) flushSoon();
      } catch (e) {
        if (alive) { setError(e instanceof Error ? e.message : String(e)); setStatus('offline'); }
      }
    })();
    return () => { alive = false; stop(); window.clearTimeout(timer.current); void flush(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const flush = useCallback(async () => {
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    setStatus('saving');
    try {
      await mergeSharedDoc(docId, patch);
      setStatus(Object.keys(pending.current).length ? 'saving' : 'saved');
    } catch (e) {
      pending.current = merge(patch as any, pending.current as any) as any; // try again with the next change
      setStatus('offline');
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [docId]);
  const flushSoon = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 500);
  }, [flush]);
  /** Applies a change here at once and queues it for the friends. */
  const change = useCallback((patch: Partial<Record<keyof Doc, unknown>>) => {
    if (!canEdit) return;
    setDoc((d) => merge(d, patch));
    pending.current = merge(pending.current as any, patch) as any;
    flushSoon();
  }, [canEdit, flushSoon]);

  // ── the PDF ──
  useEffect(() => {
    if (!meta?.pdfPath) return;
    let alive = true;
    let opened: PdfDoc | null = null;
    setPdfBusy('جارٍ فتح الملف…');
    downloadDocPdf(meta.pdfPath).then(openPdf).then((d) => {
      opened = d;
      if (alive) { setPdf(d); setPdfBusy(''); } else d.destroy();
    }).catch((e) => { if (alive) setPdfBusy('تعذّر فتح الملف: ' + (e instanceof Error ? e.message : String(e))); });
    return () => { alive = false; opened?.destroy(); };
  }, [meta?.pdfPath]);

  const choosePdf = async (file: File | undefined) => {
    if (!file || !meta) return;
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) { setPdfBusy('اختاري ملف PDF'); return; }
    setPdfBusy('جارٍ رفع الملف…');
    try {
      const path = await uploadDocPdf(meta.id, file);
      setMeta({ ...meta, pdfPath: path + '?' + Date.now(), pdfName: file.name });
    } catch (e) { setPdfBusy(e instanceof Error ? e.message : String(e)); }
  };

  const pages = useMemo(() => (Object.entries(doc.pages) as [string, Page][]).filter((e): e is [string, NonNullable<Page>] => !!e[1]).sort((a, b) => a[1].order - b[1].order).map(([id]) => id), [doc.pages]);
  const targetPage = activePage && pages.includes(activePage) ? activePage : pages[pages.length - 1];
  const addPage = () => {
    const id = uid();
    change({ pages: { [id]: { order: (pages.length ? Math.max(...pages.map((p) => (doc.pages[p] as NonNullable<Page>).order)) : 0) + 1 } } });
    setActivePage(id);
  };
  const addImage = async (src: string, page = targetPage) => {
    if (!page) return;
    const small = await compressImageDataUrl(src, 900, 0.78);
    const img = await new Promise<HTMLImageElement>((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = small; });
    const w = .6, h = Math.min(.6, w * (img.naturalHeight / img.naturalWidth) / 1.414);
    change({ items: { [uid()]: { page, x: .2, y: .15, w, h, kind: 'image', src: small } } });
  };

  // ── linked scrolling (the book and the notebook move together) ──
  const syncing = useRef(false);
  const onScroll = (from: 'pdf' | 'nb') => {
    if (!doc.linked || syncing.current) return;
    const a = from === 'pdf' ? pdfPane.current : nbPane.current, b = from === 'pdf' ? nbPane.current : pdfPane.current;
    if (!a || !b) return;
    const ratio = a.scrollTop / Math.max(1, a.scrollHeight - a.clientHeight);
    syncing.current = true;
    b.scrollTop = ratio * (b.scrollHeight - b.clientHeight);
    requestAnimationFrame(() => { syncing.current = false; });
  };

  const isSummary = meta?.kind === 'summary';
  const layout = doc.layout || 'side';
  const statusText = { loading: 'جارٍ التحميل…', saved: 'محفوظ ومتزامن', saving: 'جارٍ الحفظ…', offline: 'غير متصل — سيُحفظ عند عودة الاتصال' }[status];

  return (
    <div className="fixed inset-0 z-[120] flex flex-col bg-[#ede8de] text-[#1a1917]" dir="rtl" role="dialog" aria-modal="true" aria-label={meta?.title || 'الملخص'}>
      <header className="flex flex-wrap items-center gap-2 border-b border-black/10 bg-[#211d19] px-3 py-2 text-white">
        <button type="button" className="sum-btn" aria-label="إغلاق" onClick={onClose}><X size={18} /></button>
        <input className="min-w-[8rem] flex-1 bg-transparent text-base font-bold outline-none placeholder:text-white/50" value={meta?.title || ''} placeholder="عنوان الملخص"
          disabled={meta?.role !== 'owner'} onChange={(e) => meta && setMeta({ ...meta, title: e.target.value })}
          onBlur={() => meta && void renameSharedDoc(meta.id, meta.title).catch(() => undefined)} aria-label="العنوان" />
        <span className="text-xs text-white/70" role="status">{meta?.role === 'view' ? 'للاطلاع فقط' : statusText}</span>
        {canEdit && <div role="toolbar" aria-label="الأدوات" className="flex flex-wrap items-center gap-1">
          {([['hand', 'تحريك', <Hand key="h" size={17} />], ['pen', 'قلم', <Pen key="p" size={17} />], ['eraser', 'ممحاة', <Eraser key="e" size={17} />],
            ['text', 'نص', <Type key="t" size={17} />], ...(isSummary ? [['select', 'تحديد من الملف إلى الدفتر', <SquareDashed key="s" size={17} />]] : [])] as [Tool, string, React.ReactNode][]).map(([id, label, icon]) =>
            <button key={id} type="button" className="sum-btn" aria-pressed={tool === id} title={label} aria-label={label} onClick={() => setTool(id)}>{icon}</button>)}
          {tool === 'pen' && COLORS.map((c) => <button key={c} type="button" aria-label={'لون ' + c} aria-pressed={color === c} onClick={() => setColor(c)}
            className="h-6 w-6 rounded-full border-2" style={{ background: c, borderColor: color === c ? '#fff' : 'transparent' }} />)}
          <label className="sum-btn cursor-pointer" title="صورة وقص" aria-label="إضافة صورة وقصّها"><ImagePlus size={17} />
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const r = new FileReader(); r.onload = () => setCropSrc(String(r.result)); r.readAsDataURL(f); } }} /></label>
        </div>}
        {isSummary && <div className="flex items-center gap-1">
          <button type="button" className="sum-btn" aria-pressed={layout === 'side'} title="جنب بعض" aria-label="جنب بعض" onClick={() => change({ layout: 'side' })}><Columns2 size={17} /></button>
          <button type="button" className="sum-btn" aria-pressed={layout === 'stack'} title="تحت بعض" aria-label="تحت بعض" onClick={() => change({ layout: 'stack' })}><Rows2 size={17} /></button>
          <button type="button" className="sum-btn" aria-pressed={!!doc.linked} title="تحريك الدفتر والكتاب معًا" aria-label="تحريك الدفتر والكتاب معًا" onClick={() => change({ linked: !doc.linked })}><Link2 size={17} /></button>
        </div>}
        <button type="button" className="sum-btn gap-1 px-2" onClick={() => meta && void listDocMembers(meta.id).then(setMembers).catch((e) => setError(String(e?.message || e)))}><Users size={17} /><span className="text-xs">المشاركة</span></button>
      </header>
      <style>{`.sum-btn{display:inline-flex;align-items:center;justify-content:center;min-width:36px;height:36px;border-radius:10px;color:#fff}
        .sum-btn:hover{background:rgba(255,255,255,.12)}.sum-btn[aria-pressed=true]{background:#c5a572;color:#211d19}
        .sum-sheet{background:#fffdf8 repeating-linear-gradient(to bottom,transparent 0,transparent calc(4.2% - 1px),#d9e3ec calc(4.2% - 1px),#d9e3ec 4.2%);}`}</style>
      {error && <div role="alert" className="bg-[#fde8e6] px-3 py-1.5 text-sm text-[#7a1d14]">{error} <button type="button" className="underline" onClick={() => setError('')}>إخفاء</button></div>}

      <div className={'grid min-h-0 flex-1 gap-2 p-2 ' + (!isSummary ? 'grid-cols-1' : layout === 'side' ? 'grid-cols-1 md:grid-cols-2' : 'grid-rows-2')}>
        {isSummary && <section aria-label="ملف PDF" ref={pdfPane} onScroll={() => onScroll('pdf')} className="relative min-h-0 overflow-auto rounded-xl bg-[#d6cfc2] p-3">
          {!pdf && <div className="grid h-full place-items-center text-center">
            <div className="space-y-3">
              <p className="text-sm">{pdfBusy || (meta?.pdfPath ? '' : 'لم يُضف ملف بعد')}</p>
              {canEdit && <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#211d19] px-4 py-2.5 font-bold text-white"><FileUp size={18} /> استيراد ملف PDF
                <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { void choosePdf(e.target.files?.[0]); e.target.value = ''; }} /></label>}
            </div>
          </div>}
          {pdf && <>
            {canEdit && <label className="sticky top-0 z-10 mb-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/80 px-2 py-1 text-xs"><FileUp size={14} /> {meta?.pdfName || 'استبدال الملف'}
              <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { void choosePdf(e.target.files?.[0]); e.target.value = ''; }} /></label>}
            {Array.from({ length: pdf.pages }, (_, i) => <PdfSheet key={i} pdf={pdf} n={i + 1} tool={canEdit ? tool : 'hand'} color={color}
              strokes={doc.strokes} onStroke={(s) => change({ strokes: { [uid()]: s } })} onErase={(id) => change({ strokes: { [id]: null } })}
              onCrop={(src) => void addImage(src)} />)}
          </>}
        </section>}

        <section aria-label="الدفتر" ref={nbPane} onScroll={() => onScroll('nb')} className="min-h-0 overflow-auto rounded-xl bg-[#cfc6b6] p-3">
          {pages.map((id, i) => <NotebookSheet key={id} id={id} index={i + 1} active={id === targetPage} onActivate={() => setActivePage(id)}
            tool={canEdit ? tool : 'hand'} color={color} doc={doc} change={change} canEdit={canEdit}
            onDelete={pages.length > 1 && canEdit ? () => {
              const patch: any = { pages: { [id]: null }, items: {}, strokes: {} };
              for (const [k, v] of Object.entries(doc.items) as [string, Item][]) if (v?.page === id) patch.items[k] = null;
              for (const [k, v] of Object.entries(doc.strokes) as [string, Stroke][]) if (v?.target === 'nb' && v.page === id) patch.strokes[k] = null;
              change(patch);
            } : undefined} />)}
          {canEdit && <button type="button" onClick={addPage} className="mx-auto mt-2 flex items-center gap-1 rounded-xl bg-[#211d19] px-4 py-2 text-sm font-bold text-white"><Plus size={16} /> صفحة جديدة</button>}
        </section>
      </div>

      {cropSrc && <CropDialog src={cropSrc} onCancel={() => setCropSrc(null)} onDone={(out) => { setCropSrc(null); void addImage(out); }} />}
      {members && meta && <MembersDialog meta={meta} members={members} friends={session.friends} onClose={() => setMembers(null)}
        onChange={async (fn) => { try { await fn(); setMembers(await listDocMembers(meta.id)); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } }} />}
    </div>
  );
}

/** Pointer drawing on a sheet: returns handlers that build a stroke in sheet fractions. */
function useDraw(enabled: boolean, onDone: (pts: number[]) => void) {
  const [live, setLive] = useState<number[] | null>(null);
  const pts = useRef<number[]>([]);
  const at = (e: React.PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  return {
    live,
    handlers: enabled ? {
      onPointerDown: (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); pts.current = at(e); setLive(pts.current); },
      onPointerMove: (e: React.PointerEvent) => { if (!pts.current.length) return; pts.current = [...pts.current, ...at(e)]; setLive(pts.current); },
      onPointerUp: () => { if (pts.current.length >= 4) onDone(pts.current); pts.current = []; setLive(null); },
    } : {},
  };
}

function StrokeLayer({ list, live, color, ratio, erasing, onErase }: { list: [string, NonNullable<Stroke>][]; live: number[] | null; color: string; ratio: number; erasing: boolean; onErase: (id: string) => void }) {
  return <svg viewBox={`0 0 1 ${ratio}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
    <g transform={`scale(1 ${ratio})`}>
      {list.map(([id, s]) => <path key={id} d={pathOf(s.pts)} fill="none" stroke={s.color} strokeWidth={s.width} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"
        style={erasing ? { pointerEvents: 'stroke', cursor: 'pointer' } : undefined} onPointerDown={erasing ? (e) => { e.stopPropagation(); onErase(id); } : undefined} />)}
      {live && <path d={pathOf(live)} fill="none" stroke={color} strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  </svg>;
}

function PdfSheet({ pdf, n, tool, color, strokes, onStroke, onErase, onCrop }: {
  key?: React.Key; pdf: PdfDoc; n: number; tool: Tool; color: string; strokes: Doc['strokes'];
  onStroke: (s: NonNullable<Stroke>) => void; onErase: (id: string) => void; onCrop: (src: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(1.414);
  const [sel, setSel] = useState<number[] | null>(null);
  const page = String(n);
  useEffect(() => {
    let alive = true, shown = false;
    const el = box.current;
    if (!el) return;
    const draw = () => void pdf.page(n).then((p) => { if (!alive || !canvas.current) return; setRatio(p.height / p.width); return p.render(canvas.current, el.clientWidth); });
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !shown) { shown = true; draw(); } }, { rootMargin: '600px' });
    io.observe(el);
    const ro = new ResizeObserver(() => { if (shown) draw(); });
    ro.observe(el);
    return () => { alive = false; io.disconnect(); ro.disconnect(); };
  }, [pdf, n]);
  const { live, handlers } = useDraw(tool === 'pen', (pts) => onStroke({ target: 'pdf', page, color, width: 3, pts }));
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const selHandlers = tool === 'select' ? {
    onPointerDown: (e: React.PointerEvent) => { box.current!.setPointerCapture(e.pointerId); const p = at(e); setSel([...p, ...p]); },
    onPointerMove: (e: React.PointerEvent) => { if (sel) setSel([sel[0], sel[1], ...at(e)]); },
    onPointerUp: () => {
      if (sel && canvas.current) {
        const [x0, y0, x1, y1] = [Math.min(sel[0], sel[2]), Math.min(sel[1], sel[3]), Math.max(sel[0], sel[2]), Math.max(sel[1], sel[3])];
        if (x1 - x0 > .02 && y1 - y0 > .01) {
          const c = canvas.current, out = document.createElement('canvas');
          out.width = Math.round((x1 - x0) * c.width); out.height = Math.round((y1 - y0) * c.height);
          out.getContext('2d')?.drawImage(c, x0 * c.width, y0 * c.height, out.width, out.height, 0, 0, out.width, out.height);
          onCrop(out.toDataURL('image/png'));
        }
      }
      setSel(null);
    },
  } : {};
  const list = (Object.entries(strokes) as [string, Stroke][]).filter((e): e is [string, NonNullable<Stroke>] => !!e[1] && e[1].target === 'pdf' && e[1].page === page);
  return <div ref={box} className="relative mx-auto mb-3 w-full max-w-[900px] bg-white shadow" style={{ aspectRatio: `1 / ${ratio}`, touchAction: tool === 'hand' ? 'auto' : 'none', cursor: tool === 'select' ? 'crosshair' : undefined }}
    {...handlers} {...selHandlers}>
    <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label={'صفحة ' + n} />
    <StrokeLayer list={list} live={live} color={color} ratio={ratio} erasing={tool === 'eraser'} onErase={onErase} />
    {sel && <div className="absolute border-2 border-dashed border-[#1d5b78] bg-[#1d5b78]/10" style={{ left: `${Math.min(sel[0], sel[2]) * 100}%`, top: `${Math.min(sel[1], sel[3]) * 100}%`, width: `${Math.abs(sel[2] - sel[0]) * 100}%`, height: `${Math.abs(sel[3] - sel[1]) * 100}%` }} />}
    <span className="absolute bottom-1 left-2 text-[11px] text-black/40">{n}</span>
  </div>;
}

function NotebookSheet({ id, index, active, onActivate, tool, color, doc, change, canEdit, onDelete }: {
  key?: React.Key; id: string; index: number; active: boolean; onActivate: () => void; tool: Tool; color: string; doc: Doc;
  change: (p: Partial<Record<keyof Doc, unknown>>) => void; canEdit: boolean; onDelete?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { live, handlers } = useDraw(tool === 'pen', (pts) => change({ strokes: { [uid()]: { target: 'nb', page: id, color, width: 3, pts } } }));
  const items = (Object.entries(doc.items) as [string, Item][]).filter((e): e is [string, NonNullable<Item>] => !!e[1] && e[1].page === id);
  const strokes = (Object.entries(doc.strokes) as [string, Stroke][]).filter((e): e is [string, NonNullable<Stroke>] => !!e[1] && e[1].target === 'nb' && e[1].page === id);
  const drag = useRef<{ id: string; mode: 'move' | 'size'; x: number; y: number; item: NonNullable<Item> } | null>(null);
  const [moving, setMoving] = useState<{ id: string; item: NonNullable<Item> } | null>(null);
  const startDrag = (e: React.PointerEvent, itemId: string, item: NonNullable<Item>, mode: 'move' | 'size') => {
    if (!canEdit || (tool !== 'hand' && tool !== 'text')) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: itemId, mode, x: e.clientX, y: e.clientY, item };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, r = box.current?.getBoundingClientRect();
    if (!d || !r) return;
    const dx = (e.clientX - d.x) / r.width, dy = (e.clientY - d.y) / r.height;
    const item = d.mode === 'move' ? { ...d.item, x: Math.min(.95, Math.max(-.05, d.item.x + dx)), y: Math.min(.97, Math.max(0, d.item.y + dy)) }
      : { ...d.item, w: Math.max(.08, d.item.w + dx), h: Math.max(.04, d.item.h + dy) };
    setMoving({ id: d.id, item });
  };
  const endDrag = () => { if (drag.current && moving) change({ items: { [moving.id]: moving.item } }); drag.current = null; setMoving(null); };
  const addText = (e: React.PointerEvent) => {
    if (tool !== 'text' || !canEdit || e.target !== e.currentTarget) return;
    const r = box.current!.getBoundingClientRect();
    change({ items: { [uid()]: { page: id, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: .5, h: .06, kind: 'text', text: '', color } } });
  };
  return <div className="mx-auto mb-3 w-full max-w-[820px]">
    <div className="mb-1 flex items-center justify-between text-xs text-black/60">
      <button type="button" onClick={onActivate} className={active ? 'font-bold text-[#1d5b78]' : ''}>صفحة {index}{active ? ' · الصور والمقاطع تُضاف هنا' : ''}</button>
      {onDelete && <button type="button" aria-label={'حذف الصفحة ' + index} onClick={onDelete} className="rounded p-1 hover:bg-black/10"><Trash2 size={14} /></button>}
    </div>
    <div ref={box} className="sum-sheet relative w-full shadow" style={{ aspectRatio: '1 / 1.414', touchAction: tool === 'hand' ? 'auto' : 'none', outline: active ? '2px solid #c5a572' : undefined }}
      onPointerDownCapture={onActivate} {...handlers} onPointerDown={(e) => { (handlers as any).onPointerDown?.(e); addText(e); }} onPointerMove={(e) => { (handlers as any).onPointerMove?.(e); onMove(e); }}
      onPointerUp={(e) => { (handlers as any).onPointerUp?.(e); endDrag(); }}>
      {items.map(([itemId, saved]) => {
        const it = moving?.id === itemId ? moving.item : saved;
        return <div key={itemId} className="group absolute" style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: `${it.w * 100}%`, height: it.kind === 'image' ? `${it.h * 100}%` : undefined, minHeight: it.kind === 'text' ? `${it.h * 100}%` : undefined }}
          onPointerDown={(e) => { if (tool === 'eraser' && canEdit) { e.stopPropagation(); change({ items: { [itemId]: null } }); } else if (tool === 'hand') startDrag(e, itemId, saved, 'move'); }}
          onPointerMove={onMove} onPointerUp={endDrag}>
          {it.kind === 'image' ? <img src={it.src} alt="" draggable={false} className="h-full w-full select-none object-contain" />
            : <div contentEditable={canEdit && tool !== 'eraser'} suppressContentEditableWarning dir="auto" className="h-full w-full whitespace-pre-wrap break-words rounded px-1 text-[clamp(12px,1.6vw,17px)] leading-relaxed outline-none focus:bg-[#fff6dc]/70"
              style={{ color: it.color }} onBlur={(e) => { const text = e.currentTarget.innerText; if (text !== saved.text) change({ items: { [itemId]: text.trim() ? { ...saved, text } : null } }); }}
              onPointerDown={(e) => { if (tool === 'text') e.stopPropagation(); }}>{saved.text}</div>}
          {canEdit && tool === 'hand' && <span aria-hidden="true" onPointerDown={(e) => startDrag(e, itemId, saved, 'size')} className="absolute -bottom-1.5 -left-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-[#1d5b78] opacity-0 group-hover:opacity-100" />}
        </div>;
      })}
      <StrokeLayer list={strokes} live={live} color={color} ratio={1.414} erasing={tool === 'eraser' && canEdit} onErase={(sid) => change({ strokes: { [sid]: null } })} />
    </div>
  </div>;
}

function CropDialog({ src, onCancel, onDone }: { src: string; onCancel: () => void; onDone: (out: string) => void }) {
  const img = useRef<HTMLImageElement>(null);
  const [sel, setSel] = useState<number[] | null>(null);
  const at = (e: React.PointerEvent) => { const r = img.current!.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const finish = () => {
    const i = img.current;
    if (!i) return;
    const [x0, y0, x1, y1] = sel && Math.abs(sel[2] - sel[0]) > .02 ? [Math.min(sel[0], sel[2]), Math.min(sel[1], sel[3]), Math.max(sel[0], sel[2]), Math.max(sel[1], sel[3])] : [0, 0, 1, 1];
    const c = document.createElement('canvas');
    c.width = Math.round((x1 - x0) * i.naturalWidth); c.height = Math.round((y1 - y0) * i.naturalHeight);
    c.getContext('2d')?.drawImage(i, x0 * i.naturalWidth, y0 * i.naturalHeight, c.width, c.height, 0, 0, c.width, c.height);
    onDone(c.toDataURL('image/png'));
  };
  return <div className="fixed inset-0 z-[130] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="قص الصورة">
    <div className="max-h-full w-[min(92vw,720px)] space-y-3 rounded-2xl bg-white p-4" dir="rtl">
      <p className="flex items-center gap-2 font-bold"><Crop size={18} /> اسحبي على الجزء الذي تريدينه، أو أضيفي الصورة كاملة</p>
      <div className="relative select-none" style={{ touchAction: 'none' }}
        onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const p = at(e); setSel([...p, ...p]); }}
        onPointerMove={(e) => { if (sel && e.buttons) setSel([sel[0], sel[1], ...at(e)]); }}>
        <img ref={img} src={src} alt="" draggable={false} className="mx-auto max-h-[60vh] w-auto" />
        {sel && <div className="pointer-events-none absolute border-2 border-dashed border-[#1d5b78] bg-[#1d5b78]/15" style={{ left: `${Math.min(sel[0], sel[2]) * 100}%`, top: `${Math.min(sel[1], sel[3]) * 100}%`, width: `${Math.abs(sel[2] - sel[0]) * 100}%`, height: `${Math.abs(sel[3] - sel[1]) * 100}%` }} />}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-xl border px-4 py-2">إلغاء</button>
        <button type="button" onClick={finish} className="rounded-xl bg-[#211d19] px-4 py-2 font-bold text-white">{sel ? 'قص وإضافة' : 'إضافة كاملة'}</button>
      </div>
    </div>
  </div>;
}

function MembersDialog({ meta, members, friends, onClose, onChange }: {
  meta: SharedDocMeta; members: SharedDocMember[]; friends: { uid: string; code: string; name: string }[];
  onClose: () => void; onChange: (fn: () => Promise<void>) => void;
}) {
  const owner = meta.role === 'owner';
  const free = friends.filter((f) => !members.some((m) => m.uid === f.uid));
  return <div className="fixed inset-0 z-[130] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="المشاركة">
    <div className="w-[min(92vw,460px)] space-y-3 rounded-2xl bg-white p-4" dir="rtl">
      <div className="flex items-center justify-between"><p className="font-bold">المشاركة</p><button type="button" aria-label="إغلاق" onClick={onClose}><X size={18} /></button></div>
      <p className="text-sm text-black/60">{owner ? 'أضيفي صديقاتك، واختاري لكل وحدة: تعديل أو اطلاع.' : 'هذا الملخص مشترك معك.'}</p>
      <ul className="space-y-1">
        {members.length === 0 && <li className="text-sm text-black/50">لا أحد بعد.</li>}
        {members.map((m) => <li key={m.uid} className="flex items-center gap-2 rounded-lg bg-black/5 px-2 py-1.5 text-sm">
          <span className="flex-1">{m.name || m.code} <span className="text-black/40">{m.code}</span></span>
          {owner ? <>
            <select value={m.role} aria-label={'صلاحية ' + (m.name || m.code)} className="rounded border px-1 py-0.5" onChange={(e) => onChange(() => setDocMember(meta.id, m, e.target.value as 'edit' | 'view'))}>
              <option value="edit">تعديل</option><option value="view">اطلاع</option>
            </select>
            <button type="button" aria-label={'إزالة ' + (m.name || m.code)} onClick={() => onChange(() => removeDocMember(meta.id, m.uid))}><Trash2 size={15} /></button>
          </> : <span>{m.role === 'edit' ? 'تعديل' : 'اطلاع'}</span>}
        </li>)}
      </ul>
      {owner && <div className="space-y-1">
        <p className="text-xs font-bold text-black/60">إضافة من الأصدقاء</p>
        {free.length === 0 && <p className="text-sm text-black/50">{friends.length ? 'كل صديقاتك مضافات.' : 'أضيفي أصدقاء من الحساب أولًا (بالكود).'}</p>}
        {free.map((f) => <div key={f.uid} className="flex items-center gap-2 text-sm">
          <span className="flex-1">{f.name || f.code} <span className="text-black/40">{f.code}</span></span>
          <button type="button" className="rounded-lg bg-[#211d19] px-2 py-1 text-white" onClick={() => onChange(() => setDocMember(meta.id, f, 'edit'))}>تعديل</button>
          <button type="button" className="rounded-lg border px-2 py-1" onClick={() => onChange(() => setDocMember(meta.id, f, 'view'))}>اطلاع</button>
        </div>)}
      </div>}
    </div>
  </div>;
}
