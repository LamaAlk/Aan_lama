/** One page: the paper or PDF underneath, its text (for selection), and the marks drawn over it. */
import React, { useEffect, useRef, useState } from 'react';
import { addHead, dist, recognize, segDistance, shapePath, shapeSamples, type Pt } from './shapes';
import { newId, type BookMeta, type Item, type PenKind } from './store';
import type { OpenPdf } from './pdf';
import type { Tool } from './ToolWheel';

interface Props {
  book: BookMeta;
  page: number;
  pdf: OpenPdf | null;
  /** CSS width of the page. */
  width: number;
  /** height ÷ width */
  ratio: number;
  tool: Tool;
  pen: PenKind;
  color: string;
  size: number;
  items: Item[];
  onChange: (next: Item[]) => void;
}

const PEN: Record<PenKind, { scale: number; opacity: number; cap: 'round' | 'butt' }> = {
  pen: { scale: 1, opacity: 1, cap: 'round' },
  pencil: { scale: 0.8, opacity: 0.6, cap: 'round' },
  brush: { scale: 2.6, opacity: 0.85, cap: 'round' },
  marker: { scale: 6, opacity: 0.45, cap: 'butt' },
};

const line = (pts: Pt[]) => {
  if (pts.length < 3) return `M ${pts.map((p) => p.join(' ')).join(' L ')}${pts.length === 1 ? ' l 0.1 0' : ''}`;
  let d = `M ${pts[0].join(' ')}`;
  for (let i = 1; i < pts.length - 1; i++) {
    d += ` Q ${pts[i].join(' ')} ${(pts[i][0] + pts[i + 1][0]) / 2} ${(pts[i][1] + pts[i + 1][1]) / 2}`;
  }
  return `${d} L ${pts[pts.length - 1].join(' ')}`;
};

const hit = (item: Item, p: Pt, r: number) => {
  if (item.t === 'note') return false;
  if (item.t === 'hl') return item.rects.some(([x, y, w, h]) => p[0] >= x && p[0] <= x + w && p[1] >= y && p[1] <= y + h);
  const pts = item.t === 'stroke' ? item.pts : shapeSamples(item.shape);
  const reach = r + (item.t === 'stroke' ? (item.w * PEN[item.pen].scale) / 2 : item.w / 2);
  if (pts.length === 1) return dist(pts[0], p) <= reach;
  return pts.some((q, i) => i > 0 && segDistance(p, pts[i - 1], q) <= reach);
};

export const PageView: React.FC<Props> = (props) => {
  const { book, page, pdf, width, ratio, tool, pen, color, size, items, onChange } = props;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const live = useRef<Pt[] | null>(null);
  const erased = useRef<Item[] | null>(null);
  const sawPen = useRef(false);
  const [draft, setDraft] = useState<Pt[] | null>(null);
  const [preview, setPreview] = useState<Item[] | null>(null);
  const [picked, setPicked] = useState<{ rects: Array<[number, number, number, number]>; text: string; x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const moving = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const height = width * ratio;
  const H = 1000 * ratio;
  const shown = preview || items;
  // dark ink is for writing: highlights and notes take the light yellow instead
  const soft = color === '#3d3d3d' ? '#f9dfa8' : color;
  const drawing = tool === 'draw' || tool === 'shape' || tool === 'eraser';

  useEffect(() => {
    if (!pdf || !width) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let layer: { cancel: () => void } | null = null;
    void (async () => {
      const pg = await pdf.doc.getPage(page);
      if (cancelled || !canvas.current || !textLayer.current) return;
      const scale = width / pg.getViewport({ scale: 1 }).width;
      const viewport = pg.getViewport({ scale });
      // sharp on high-density screens, within what a phone or iPad can hold in a canvas
      const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12e6 / (viewport.width * viewport.height)));
      const c = canvas.current;
      const next = document.createElement('canvas');
      next.width = Math.floor(viewport.width * density);
      next.height = Math.floor(viewport.height * density);
      task = pg.render({ canvas: next, viewport, transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0] });
      await task!.promise;
      if (cancelled) return;
      c.width = next.width;
      c.height = next.height;
      c.getContext('2d')!.drawImage(next, 0, 0);
      const host = textLayer.current;
      host.replaceChildren();
      host.style.setProperty('--total-scale-factor', String(scale));
      const tl = new pdf.pdfjs.TextLayer({ textContentSource: pg.streamTextContent(), container: host, viewport });
      layer = tl;
      await tl.render();
    })().catch((err) => {
      if (!cancelled) console.error('PDF page failed', err);
    });
    return () => {
      cancelled = true;
      task?.cancel();
      layer?.cancel();
    };
  }, [pdf, page, width]);

  useEffect(() => {
    setPicked(null);
    setEditing(null);
  }, [page, tool]);

  const toPage = (x: number, y: number): Pt => {
    const r = box.current!.getBoundingClientRect();
    return [Math.round(((x - r.left) / r.width) * 10000) / 10, Math.round(((y - r.top) / r.width) * 10000) / 10];
  };

  const erase = (p: Pt) => {
    const from = erased.current!;
    const next = from.filter((it) => !hit(it, p, (size * 3 * 1000) / width));
    if (next.length !== from.length) {
      erased.current = next;
      setPreview(next);
    }
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('.bk-note, .bk-pick')) return;
    if (e.pointerType === 'pen') sawPen.current = true;
    // once a pencil is in use, a resting palm or finger does not draw
    if (sawPen.current && e.pointerType === 'touch') return;
    if (tool === 'text') {
      e.preventDefault();
      const [x, y] = toPage(e.clientX, e.clientY);
      const id = newId();
      onChange([...items, { id, t: 'note', x: Math.min(x, 760), y: Math.min(y, H - 90), color: soft, text: '' }]);
      setEditing(id);
      return;
    }
    if (!drawing || live.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toPage(e.clientX, e.clientY);
    live.current = [p];
    if (tool === 'eraser') {
      erased.current = items;
      erase(p);
    } else setDraft([p]);
  };

  const move = (e: React.PointerEvent) => {
    if (!live.current) return;
    const many = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() || [];
    (many.length ? many : [e.nativeEvent]).forEach((ev) => {
      const p = toPage(ev.clientX, ev.clientY);
      const last = live.current![live.current!.length - 1];
      if (dist(p, last) < 1) return;
      live.current!.push(p);
      if (tool === 'eraser') erase(p);
    });
    if (tool !== 'eraser') setDraft(live.current.slice());
  };

  const up = () => {
    const pts = live.current;
    live.current = null;
    setDraft(null);
    if (!pts) return;
    if (tool === 'eraser') {
      if (erased.current && erased.current !== items) onChange(erased.current);
      erased.current = null;
      setPreview(null);
    } else if (tool === 'shape') {
      const prev = items[items.length - 1];
      if (prev?.t === 'shape') {
        const headed = addHead(prev.shape, pts);
        if (headed) return onChange([...items.slice(0, -1), { ...prev, shape: headed }]);
      }
      const shape = recognize(pts);
      if (shape) onChange([...items, { id: newId(), t: 'shape', color, w: size * 1.4, shape }]);
    } else {
      onChange([...items, { id: newId(), t: 'stroke', pen, color, w: size * 1.4, pts }]);
    }
  };

  // selected PDF text → offer to highlight or copy it
  const pickText = () => {
    if (tool !== 'select' || !pdf) return;
    window.setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !box.current || !textLayer.current?.contains(sel.anchorNode)) return setPicked(null);
      const r = box.current.getBoundingClientRect();
      const k = 1000 / r.width;
      const rects = Array.from(sel.getRangeAt(0).getClientRects())
        .filter((c) => c.width > 1 && c.height > 1 && c.width < r.width * 0.99)
        .map((c) => [(c.left - r.left) * k, (c.top - r.top) * k, c.width * k, c.height * k] as [number, number, number, number]);
      if (!rects.length) return setPicked(null);
      const last = rects[rects.length - 1];
      setPicked({ rects, text: sel.toString(), x: last[0] + last[2] / 2, y: last[1] + last[3] });
    }, 0);
  };
  const clearPick = () => {
    window.getSelection()?.removeAllRanges();
    setPicked(null);
  };
  const setNote = (id: string, patch: { text?: string; x?: number; y?: number }) =>
    onChange(items.map((it) => (it.id === id && it.t === 'note' ? { ...it, ...patch } : it)));

  return (
    <div ref={box} className={`bk-page bk-tool-${tool} ${book.kind === 'notebook' ? `bk-paper-${book.paper}` : ''}`}
      style={{ width, height }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerUpCapture={pickText}>
      {pdf && <canvas ref={canvas} className="bk-canvas" />}
      <svg className="bk-ink" viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none">
        {shown.map((it) => {
          if (it.t === 'hl') return it.rects.map(([x, y, w, h], i) => <rect key={it.id + i} x={x} y={y} width={w} height={h} fill={it.color} opacity={0.45} />);
          if (it.t === 'stroke') {
            const k = PEN[it.pen];
            return <path key={it.id} d={line(it.pts)} fill="none" stroke={it.color} strokeWidth={it.w * k.scale} strokeOpacity={k.opacity} strokeLinecap={k.cap} strokeLinejoin="round" />;
          }
          if (it.t === 'shape') return <path key={it.id} d={shapePath(it.shape)} fill="none" stroke={it.color} strokeWidth={it.w} strokeLinecap="round" strokeLinejoin="round" />;
          return null;
        })}
        {draft && (
          <path d={line(draft)} fill="none" stroke={color} strokeWidth={size * 1.4 * (tool === 'draw' ? PEN[pen].scale : 1)}
            strokeOpacity={tool === 'draw' ? PEN[pen].opacity : 0.7} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      {pdf && <div ref={textLayer} className="bk-text" />}
      {shown.map((it) =>
        it.t !== 'note' ? null : (
          <div key={it.id} className="bk-note" style={{ left: `${it.x / 10}%`, top: `${(it.y / H) * 100}%`, background: it.color }}>
            {editing === it.id ? (
              <textarea autoFocus dir="auto" defaultValue={it.text} aria-label="نص الملاحظة"
                onBlur={(e) => {
                  const text = e.target.value.trim();
                  setEditing(null);
                  if (text) setNote(it.id, { text });
                  else onChange(items.filter((x) => x.id !== it.id));
                }} />
            ) : (
              <p dir="auto"
                onPointerDown={(e) => {
                  if (tool === 'eraser') return onChange(items.filter((x) => x.id !== it.id));
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const p = toPage(e.clientX, e.clientY);
                  moving.current = { id: it.id, dx: p[0] - it.x, dy: p[1] - it.y };
                  e.currentTarget.dataset.moved = '';
                }}
                onPointerMove={(e) => {
                  const m = moving.current;
                  if (!m) return;
                  const p = toPage(e.clientX, e.clientY);
                  const x = Math.max(0, Math.min(940, p[0] - m.dx));
                  const y = Math.max(0, Math.min(H - 40, p[1] - m.dy));
                  if (!e.currentTarget.dataset.moved && Math.hypot(x - it.x, y - it.y) < 5) return;
                  e.currentTarget.dataset.moved = '1';
                  setPreview(items.map((n) => (n.id === m.id && n.t === 'note' ? { ...n, x, y } : n)));
                }}
                onPointerUp={(e) => {
                  if (!moving.current) return;
                  moving.current = null;
                  if (e.currentTarget.dataset.moved && preview) onChange(preview);
                  else setEditing(it.id);
                  setPreview(null);
                }}>
                {it.text}
              </p>
            )}
          </div>
        ),
      )}
      {picked && (
        <div className="bk-pick" style={{ left: `${picked.x / 10}%`, top: `${(picked.y / H) * 100}%` }}>
          <button type="button" onClick={() => { onChange([...items, { id: newId(), t: 'hl', color: soft, rects: picked.rects }]); clearPick(); }}>تظليل</button>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(picked.text); clearPick(); }}>نسخ</button>
          <button type="button" onClick={() => {
            onChange([...items, { id: newId(), t: 'hl', color: soft, rects: picked.rects }, { id: newId(), t: 'note', x: Math.min(picked.x, 760), y: Math.min(picked.y + 12, H - 90), color: soft, text: picked.text }]);
            clearPick();
          }}>ملاحظة</button>
        </div>
      )}
    </div>
  );
};
