/** أيقونات الدفتر على شريطه العلوي، وقائمة القارئ على جنب */
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import icons from '../../assets/flow/strap-icons.webp';
import { inkOn } from './FlowLayers';

export type Rotation = 'ayah' | 'rep' | 'card' | '';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** سطر بارتفاع ٢٠ بكسل في تجويفه (FlowBook) تنزل منه خياراته، ويُطوى بالاختيار أو بالضغط خارجه */
function Drop({ label, off, children }: { label: string; off?: boolean; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, [open]);
  return (
    <div ref={box} dir="rtl" className="relative shrink-0 font-tajawal" style={{ fontSize: 10, height: 20, zIndex: open ? 2 : 1 }}>
      <button type="button" disabled={off} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}
        className="w-full h-full px-2 flex items-center justify-between gap-1 cursor-pointer disabled:cursor-default disabled:opacity-35">
        <span className="min-w-0 truncate">{label}</span>
        <ChevronDown className={`w-3 h-3 shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && !off && (
        <div className="aan-index absolute top-[23px] left-0 min-w-[max(100%,130px)] max-h-[220px] overflow-y-auto overscroll-contain rounded bg-black text-white shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

const row = (key: string, text: string, onClick: () => void, icon: React.ReactNode, on?: boolean, disabled?: boolean) => (
  <button key={key} type="button" aria-pressed={on} onClick={onClick} disabled={disabled} title={text}
    className={`w-full h-5 px-1.5 flex items-center gap-1.5 text-right cursor-pointer disabled:opacity-30 active:text-[#2F6F6A] ${on ? 'text-[#2F6F6A]' : ''}`}>
    {icon && <span aria-hidden="true" className="w-5 shrink-0 grid place-items-center">{icon}</span>}
    <span className="min-w-0 truncate">{text}</span>
  </button>
);

export const ReciterDrop: React.FC<{ reciters: { id: string; nameAr: string }[]; selected: string; onPick: (id: string) => void; off?: boolean }> = ({ reciters, selected, onPick, off }) => (
  <Drop off={off} label={reciters.find((r) => r.id === selected)?.nameAr ?? 'القارئ'}>
    {(close) => reciters.map((r) => row(r.id, r.nameAr, () => { onPick(r.id); close(); }, null, r.id === selected))}
  </Drop>
);
/** أيقونة بارزة ومحكوكة في الجلد، رسمها بارتفاع ٨ ومساحة لمسها أوسع. الصفوف: للجلد الداكن، للفاتح، والمضغوط أخضر */
const ICONS = ['close', 'play', 'stop', 'loop', 'voice', 'one', 'page', 'rep'] as const;
/** توزيع القرّاء برسمات لمى: بطاقات مكدسة ومايك أو مايكان */
const MODES: { id: Rotation; label: string; short: string; icon: (typeof ICONS)[number] }[] = [
  { id: '', label: 'قارئ واحد لكل الصفحات', short: 'قارئ واحد', icon: 'one' },
  { id: 'card', label: 'قارئ لكل صفحة', short: 'لكل صفحة', icon: 'page' },
  { id: 'rep', label: 'قارئ لكل كرّة', short: 'لكل كرّة', icon: 'rep' },
];
/** لون المضغوط: خط الأيقونة نفسه أخضر */
const GREEN = '#2F6F6A';
const Icon = ({ name, row: r, on }: { name: (typeof ICONS)[number]; row: number; on?: boolean }) => {
  const i = ICONS.indexOf(name), size = i > 4 ? 16 : 12.8;
  if (on) {
    const mask = `url(${icons}) ${(i / 7) * 100}% 0% / 800% 300%`;
    return <span aria-hidden="true" className="block" style={{ width: size, height: size, backgroundColor: GREEN, mask, WebkitMask: mask }} />;
  }
  return <span aria-hidden="true" className="block" style={{ width: size, height: size, backgroundImage: `url(${icons})`, backgroundSize: '800% 300%', backgroundPosition: `${(i / 7) * 100}% ${r * 50}%` }} />;
};

export const FlowStrap: React.FC<{
  /** في الدفتر ما يُتلى */
  audio: boolean;
  /** الورقة المفتوحة من القرآن؛ في الأدعية والأذكار تختفي أزرار التلاوة وتبقى شرطة الإغلاق */
  enabled: boolean;
  playing: boolean;
  onStart: () => void;
  onReciter: () => void;
  looped: boolean;
  onLoop: () => void;
  onClose: () => void;
  rotation: Rotation;
  /** فارغ: قارئ واحد */
  onRotation: (mode: Rotation) => void;
  /** لون الغلاف */
  color: string;
  /** الآيباد: بين الأيقونة وأختها ٩٠ واسمها جنبها على الشريط. الجوال: موزعة على عرضه واسمها تحتها */
  wide?: boolean;
}> = ({ audio, enabled, playing, onStart, onReciter, looped, onLoop, onClose, rotation, onRotation, color, wide }) => {
  const base = inkOn(color) === '#f3efe7' ? 0 : 1;
  /** شرح الأداة يظهر من أول اللمس ويبقى قليلًا بعده؛ وبالماوس عند المرور (flow-leather.css) */
  const [tip, setTip] = useState(''), hide = useRef(0);
  useEffect(() => () => window.clearTimeout(hide.current), []);
  const tell = (name: string) => { window.clearTimeout(hide.current); setTip(name); hide.current = window.setTimeout(() => setTip(''), 2000); };
  const [down, setDown] = useState('');
  // أزرار التلاوة متقاربة (بينها ٨ بكسل)، وأزرار توزيع القرّاء أوسع وأسماؤها فوقها
  const btn = (label: string, short: string, name: (typeof ICONS)[number], onClick: () => void, on?: boolean) => (
    <button type="button" aria-label={label} aria-pressed={on} onClick={onClick} onPointerDown={(e) => { setDown(label); if (e.pointerType !== 'mouse') tell(name === 'stop' ? 'play' : name); }} onPointerUp={() => setDown('')} onPointerLeave={() => setDown('')} onPointerCancel={() => setDown('')}
      style={{ ...(short ? (wide ? { width: 90 } : { flex: '0 1 52px', minWidth: 0, ...(name === 'one' ? { marginRight: 'auto' } : {}) }) : { flex: '0 1 24px', minWidth: 20 }), height: 33 }} className={`aan-tool relative cursor-pointer transition-[filter] duration-100 active:brightness-75 ${wide ? 'flex items-center gap-[5px]' : 'grid place-items-center'}`}>
      <span className="grid place-items-center shrink-0" style={{ width: 16 }}><Icon name={name} row={base} on={on || down === label} /></span>
      {/* الأربع الأولى رموزها واضحة: بلا نصوص. الاسم لتوزيع القرّاء فقط */}
      {!short ? null : (
        <span aria-hidden="true" className={`whitespace-nowrap font-tajawal ${wide ? 'pt-px' : 'absolute left-1/2 -translate-x-1/2 -top-[3px]'} ${on ? 'font-bold' : ''}`}
          style={{ fontSize: wide ? 10.5 : 'min(9px, 2.3vw)', lineHeight: wide ? '15px' : '11px', color: on || down === label ? GREEN : base ? '#5E564B' : '#E9E2D5' }}>{short}</span>
      )}
      <span aria-hidden="true" data-on={tip === (name === 'stop' ? 'play' : name) || undefined} className={`aan-tip font-tajawal ${wide || name === 'close' ? 'right-0' : name === 'rep' ? 'left-0' : 'left-1/2 -translate-x-1/2'}`} style={{ top: wide ? 29 : 40 }}>{label}</span>
    </button>
  );
  return (
    <>
      {btn('إغلاق الدفتر', '', 'close', onClose)}
      {audio && enabled && <>
        {btn(playing ? 'إيقاف التلاوة' : 'تشغيل التلاوة', '', playing ? 'stop' : 'play', onStart)}
        {btn('تكرار مستمر', '', 'loop', onLoop, looped)}
        {btn('صوت القارئ', '', 'voice', onReciter)}
        {MODES.map((m) => <React.Fragment key={m.icon}>{btn(m.label, m.short, m.icon, () => onRotation(m.id), m.id === rotation)}</React.Fragment>)}
      </>}
    </>
  );
};
