/**
 * عمود الأدوات في دفتر الجوال بتقسيمة لمى (٢٠٢٦/١٢/٢٧). المقاسات من رسمها بالبكسل على شاشة عرضها ٣٩٠
 * وورقة ارتفاعها ٣٨٢ (docs/notebook-layout.md): kx يحوّلها لعرض العمود، وky لارتفاع الورقة.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { inkOn } from './FlowLayers';
import type { Rotation } from './FlowStrap';

export interface PanelGeo { kx: number; ky: number }

const MODES: { id: Rotation; label: string }[] = [
  { id: '', label: 'قارئ واحد' },
  { id: 'card', label: 'لكل صفحة قارئ' },
  { id: 'rep', label: 'لكل كرة قارئ' },
];

/** رموز بمقاسها المرسوم تمامًا */
const Glyph = ({ w, h, children, box }: { w: number; h: number; box: string; children: React.ReactNode }) => (
  <svg width={w} height={h} viewBox={box} preserveAspectRatio="none" fill="currentColor" aria-hidden="true" className="block">{children}</svg>
);
const SHUFFLE = <path d="M0 1h3l8 10h3V8.5L19 12l-5 3.5V13h-4L2 3H0zM0 13v-2h2l2.500-3 1.600 2L3 13zM8 4l2-3h4V-1.500L19 2l-5 3.500V3h-3L9.500 6z" />;
const LOOP = <path d="M1 7V2h13V0l5 3.500L14 7V4.500H3.500V7zM18 11v5H5v2.500L0 15l5-3.500V13.500h10.500V11z" />;
const speaker = (plus: boolean) => <><path d="M0 3h3l5-3v11L3 8H0z" /><path d={plus ? 'M10 5h2V3h1.500v2h2v1.500h-2v2H12v-2h-2z' : 'M10.500 5h4v1.500h-4z'} /></>;

export function FlowPanel({ geo, color, audio, enabled, playing, onStart, looped, onLoop, shuffled, onShuffle, onVolume, rotation, onRotation, reciters, reciter, onReciter, onClose }: {
  geo: PanelGeo;
  color: string;
  audio: boolean;
  enabled: boolean;
  playing: boolean;
  onStart: () => void;
  looped: boolean;
  onLoop: () => void;
  shuffled: boolean;
  onShuffle: () => void;
  /** خطوة: موجبة ترفع وسالبة تخفض */
  onVolume: (step: number) => void;
  rotation: Rotation;
  onRotation: (mode: Rotation) => void;
  reciters: { id: string; nameAr: string }[];
  reciter: string;
  onReciter: (id: string) => void;
  onClose: () => void;
}) {
  const { kx, ky } = geo;
  const ink = inkOn(color), light = ink !== '#f3efe7';
  const field = light ? 'rgba(0,0,0,.07)' : 'rgba(0,0,0,.42)';
  const [open, setOpen] = useState<'mode' | 'voice' | ''>('');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!(e.target as Element).closest?.('[data-flow-drop]')) setOpen(''); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, [open]);

  /** زر رمزه في مركز (cx, ١٠٫٧) ومساحة لمسه أوسع من رسمه */
  const tool = (label: string, cx: number, width: number, onClick: () => void, glyph: React.ReactNode, on?: boolean, off?: boolean) => (
    <button type="button" aria-label={label} title={label} aria-pressed={on} disabled={off} onClick={onClick}
      className="pointer-events-auto absolute grid place-items-center cursor-pointer disabled:opacity-35 disabled:cursor-default active:opacity-60"
      style={{ left: (cx - width / 2) * kx, width: width * kx, top: 10.7 * ky - 12, height: 24, color: on ? '#3f9a90' : ink }}>{glyph}</button>
  );
  const field_ = (id: 'mode' | 'voice', label: string, top: number, off?: boolean) => (
    <button type="button" data-flow-drop aria-haspopup="true" aria-expanded={open === id} disabled={off} onClick={() => setOpen(open === id ? '' : id)}
      className="pointer-events-auto absolute flex items-center justify-end gap-[3px] font-tajawal cursor-pointer disabled:opacity-35"
      style={{ left: 5.8 * kx, width: 99.8 * kx, top: top * ky, height: 15 * ky, borderRadius: 1.5, paddingRight: 3, fontSize: 8 * kx, color: ink, background: field, border: '1px solid rgba(0,0,0,.6)' }}>
      <span dir="rtl" className="min-w-0 truncate">{label}</span>
      <ChevronDown className="shrink-0" style={{ width: 11, height: 11 }} />
    </button>
  );
  const list = (top: number, width: number, rows: { id: string; label: string; on: boolean; pick: () => void }[]) => (
    <div data-flow-drop dir="rtl" className="aan-index pointer-events-auto absolute z-10 overflow-y-auto overscroll-contain bg-[#161616] text-white shadow-lg font-tajawal"
      style={{ left: 5.8 * kx, width: width * kx, top: top * ky, maxHeight: 180 * ky, fontSize: 8.5 * kx }}>
      {rows.map((r) => (
        <button key={r.id} type="button" role="checkbox" aria-checked={r.on} onClick={() => { r.pick(); setOpen(''); }}
          className="w-full flex items-center gap-[6px] px-[5px] text-right cursor-pointer" style={{ height: 16 * ky }}>
          <span aria-hidden="true" className="shrink-0" style={{ width: 6, height: 6, background: r.on ? '#3f9a90' : '#5a5a5a' }} />
          <span className="min-w-0 truncate">{r.label}</span>
        </button>
      ))}
    </div>
  );
  const off = !audio || !enabled;
  return (
    <div ref={root} className="absolute inset-0 pointer-events-none">
      <button type="button" aria-label="إغلاق الدفتر" title="إغلاق الدفتر" onClick={onClose} className="pointer-events-auto absolute grid place-items-center cursor-pointer" style={{ right: 3.5, width: 24, top: -20, height: 22, color: ink }}>
        <span className="block" style={{ width: 5, height: 1, background: 'currentColor' }} />
      </button>
      {audio && <>
        {tool('ترتيب عشوائي', 13.4, 17.6, onShuffle, <Glyph w={7} h={5.6} box="0 -2 19 18">{SHUFFLE}</Glyph>, shuffled, off)}
        {tool('تكرار مستمر', 31.1, 17.6, onLoop, <Glyph w={7} h={7} box="0 0 19 18.5">{LOOP}</Glyph>, looped, off)}
        {tool(playing ? 'إيقاف التلاوة' : 'تشغيل التلاوة', 60.1, 24, onStart, playing
          ? <Glyph w={9} h={11.3} box="0 0 9 11"><path d="M0 0h3v11H0zM6 0h3v11H6z" /></Glyph>
          : <Glyph w={9} h={11.3} box="0 0 9 11"><path d="M0 0l9 5.500L0 11z" /></Glyph>, playing, off)}
        {tool('خفض الصوت', 84.8, 17.2, () => onVolume(-0.2), <Glyph w={7.5} h={5.8} box="0 0 15.5 11">{speaker(false)}</Glyph>, undefined, off)}
        {tool('رفع الصوت', 102, 17.2, () => onVolume(0.2), <Glyph w={9} h={5.8} box="0 0 15.5 11">{speaker(true)}</Glyph>, undefined, off)}
        {field_('mode', 'القائمة التنوع الصوتي', 27.5, off)}
        {field_('voice', 'القائمة الصوتية', 46.5, off)}
        {open === 'mode' && !off && list(62.5, 99.8, MODES.map((m) => ({ id: m.id || 'one', label: m.label, on: rotation === m.id, pick: () => onRotation(m.id) })))}
        {open === 'voice' && !off && list(62.5, 142, reciters.map((r) => ({ id: r.id, label: r.nameAr, on: reciter === r.id, pick: () => onReciter(r.id) })))}
      </>}
    </div>
  );
}
