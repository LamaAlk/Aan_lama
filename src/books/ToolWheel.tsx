/** The half-wheel of tools (Lama's reference): colours on the outer arc, tools inside, the centre moves it. */
import React, { useRef, useState } from 'react';
import type { PenKind } from './store';

export type Tool = 'select' | 'draw' | 'shape' | 'text' | 'eraser';
export const COLORS = ['#f8b4b4', '#f9dfa8', '#c5e86c', '#6fdcc0', '#6f9bff', '#c9c9c9', '#3d3d3d'];
const PENS: Array<{ id: PenKind; label: string; d: string }> = [
  { id: 'pencil', label: 'رصاص', d: 'M9 30V14l7-11 7 11v16M9 14h14' },
  { id: 'marker', label: 'تحديد', d: 'M10 30V16h12v14M13 16V5l6-3v14' },
  { id: 'brush', label: 'فرشاة', d: 'M11 30V20h10v10M11 20c-2-8 5-10 5-17 0 7 7 9 5 17' },
  { id: 'pen', label: 'قلم', d: 'M11 30V15l5-13 5 13v15M16 2v13' },
];
const ICONS = {
  marker: 'M4 20h6l10-10-6-6L4 14v6zM12 6l6 6M14 20h7',
  eraser: 'M8 20 3 15 14 4l7 7-9 9H8zM9 9l7 7M12 20h9',
  select: 'M6 3l12 9-6 1-3 6-3-16z',
  shape: 'M4 4h16v16H4zM9 15l3-6 3 6H9z',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  move: 'M12 3v18M3 12h18M12 3 9 6m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3',
  undo: 'M9 7H5V3M5 7c2-2 4-3 7-3a8 8 0 1 1-7.5 10',
  redo: 'M15 7h4V3M19 7c-2-2-4-3-7-3a8 8 0 1 0 7.5 10',
  size: 'M5 7h14M5 12h14M5 17h14',
};
const Icon: React.FC<{ d: string }> = ({ d }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const at = (deg: number, r: number): React.CSSProperties => ({
  left: 160 + r * Math.cos((deg * Math.PI) / 180),
  top: 160 - r * Math.sin((deg * Math.PI) / 180),
});

interface Props {
  tool: Tool;
  pen: PenKind;
  color: string;
  size: number;
  canUndo: boolean;
  canRedo: boolean;
  onTool: (t: Tool) => void;
  onPen: (p: PenKind) => void;
  onColor: (c: string) => void;
  onSize: (n: number) => void;
  onUndo: () => void;
  onRedo: () => void;
}

export const ToolWheel: React.FC<Props> = (p) => {
  const [offset, setOffset] = useState<[number, number]>([0, 0]);
  const [sizes, setSizes] = useState(false);
  const [open, setOpen] = useState(() => !window.matchMedia('(max-width: 767px)').matches);
  const drag = useRef<[number, number] | null>(null);
  const tools: Array<{ id: Tool; icon: string; label: string; deg: number }> = [
    { id: 'draw', icon: ICONS.marker, label: 'التحديد بالقلم', deg: 180 },
    { id: 'eraser', icon: ICONS.eraser, label: 'ممحاة', deg: 135 },
    { id: 'select', icon: ICONS.select, label: 'تحديد نص', deg: 90 },
    { id: 'shape', icon: ICONS.shape, label: 'الرسم الهندسي', deg: 45 },
    { id: 'text', icon: ICONS.text, label: 'ملاحظة نصية', deg: 0 },
  ];
  return (
    <div className="bk-wheel" style={{ transform: `translate(${offset[0]}px, ${offset[1]}px)` }}>
      {sizes && open && (
        <div className="bk-sizes">
          <div className="bk-sizes-row">
            <span>السماكة</span>
            <i style={{ background: p.color, width: 8 + p.size * 2, height: 8 + p.size * 2 }} />
          </div>
          <input type="range" min={1} max={12} value={p.size} aria-label="السماكة" onChange={(e) => p.onSize(Number(e.target.value))} />
          <div className="bk-sizes-row">
            {PENS.map((x) => (
              <button key={x.id} type="button" title={x.label} aria-label={x.label} aria-pressed={p.pen === x.id}
                onClick={() => { p.onPen(x.id); p.onTool('draw'); }}>
                <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d={x.d} /></svg>
              </button>
            ))}
          </div>
        </div>
      )}
      {open && <div className="bk-arc" aria-hidden="true" />}
      {open && tools.map((t) => (
        <button key={t.id} type="button" className="bk-w" style={at(t.deg, 72)} title={t.label} aria-label={t.label}
          aria-pressed={p.tool === t.id} onClick={() => p.onTool(t.id)}>
          <Icon d={t.icon} />
        </button>
      ))}
      {open && (
        <label className="bk-w bk-dot bk-custom" style={at(180, 130)} title="لون آخر">
          <input type="color" aria-label="لون آخر" value={p.color} onChange={(e) => p.onColor(e.target.value)} />
        </label>
      )}
      {open && COLORS.map((c, i) => (
        <button key={c} type="button" className="bk-w bk-dot" style={at(157.5 - i * 22.5, 130)} aria-label={`لون ${c}`}
          aria-pressed={p.color === c} onClick={() => p.onColor(c)}>
          <i style={{ background: c }} />
        </button>
      ))}
      {open && (
        <button type="button" className="bk-w bk-dot" style={at(0, 130)} title="السماكة ونوع القلم" aria-label="السماكة ونوع القلم"
          aria-pressed={sizes} onClick={() => setSizes(!sizes)}>
          <Icon d={ICONS.size} />
        </button>
      )}
      <button type="button" className="bk-w bk-centre" style={at(0, 0)} aria-label="حرّك لوحة الأدوات، أو اضغط لطيّها" title="السحب للتحريك · الضغط للطي"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX - offset[0], e.clientY - offset[1]]; e.currentTarget.dataset.moved = ''; }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const next: [number, number] = [e.clientX - drag.current[0], e.clientY - drag.current[1]];
          if (Math.hypot(next[0] - offset[0], next[1] - offset[1]) > 2) e.currentTarget.dataset.moved = '1';
          if (e.currentTarget.dataset.moved) setOffset(next);
        }}
        onPointerUp={(e) => { drag.current = null; if (!e.currentTarget.dataset.moved) setOpen(!open); }}>
        <Icon d={ICONS.move} />
      </button>
      <button type="button" className="bk-w bk-history" style={{ left: 112, top: 204 }} disabled={!p.canUndo} onClick={p.onUndo} aria-label="تراجع" title="تراجع"><Icon d={ICONS.undo} /></button>
      <button type="button" className="bk-w bk-history" style={{ left: 208, top: 204 }} disabled={!p.canRedo} onClick={p.onRedo} aria-label="إعادة" title="إعادة"><Icon d={ICONS.redo} /></button>
    </div>
  );
};
