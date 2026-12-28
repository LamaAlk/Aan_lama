import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, Settings } from 'lucide-react';
import type { DhikrTreeScene } from '../utils/dhikrTreeScene';
import {
  PREVIEW_SECONDS, TREE_MAX_MAX, TREE_MAX_MIN, TREE_STAGES, dhikrLetters, fromTree, previewCount, stagePresses, toTree, treeStage,
} from '../utils/dhikrTree';

const BEADS = 33;

/** حلقة المسبحة (العادية والصوتية): الخرز حولها والعدد داخلها */
export const MisbahaRing: React.FC<{
  label: string;
  count: number;
  goal: number;
  onTap: () => void;
  /** سطر صغير تحت العدد (أثناء تدريب البصمة فقط) */
  note?: React.ReactNode;
  /** أحمر أثناء تدريب البصمة، وأخضر لحظة العد بالصوت */
  tone?: 'red' | 'green';
  className?: string;
}> = ({ label, count, goal, onTap, note, tone, className = '' }) => {
  const cycle = Math.max(1, Math.min(BEADS, goal));
  const lit = count === 0 ? 0 : count % cycle || cycle;
  const done = count === 0 ? 0 : (count % goal || goal) / goal;
  const line = 2 * Math.PI * 95;

  return (
    <button type="button" onClick={onTap} aria-label={label}
      className={`relative shrink-0 rounded-full cursor-pointer select-none focus:outline-none active:scale-[0.985] transition-transform ${className}`}>
      <svg viewBox="14 14 232 232" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <circle cx="130" cy="130" r="108" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.5" />
        {Array.from({ length: BEADS }, (_, i) => {
          const a = (i / BEADS) * Math.PI * 2 - Math.PI / 2, on = i < lit;
          return <circle key={i} cx={130 + Math.cos(a) * 108} cy={130 + Math.sin(a) * 108} r={i === lit - 1 ? 7 : on ? 6 : 4.8} fill="currentColor" fillOpacity={on ? 1 : 0.16} />;
        })}
        <circle cx="130" cy="130" r="95" fill="none" stroke="currentColor" strokeOpacity="0.07" strokeWidth="3" />
        <circle cx="130" cy="130" r="95" fill="none" strokeWidth="3" strokeLinecap="round" transform="rotate(-90 130 130)"
          stroke={tone === 'red' ? '#DC2626' : tone === 'green' ? '#22C55E' : '#7d9a4a'} strokeOpacity={done === 0 && !tone ? 0 : 1}
          strokeDasharray={line} strokeDashoffset={tone ? 0 : line * (1 - done)} style={{ transition: 'stroke-dashoffset 140ms ease-out' }} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <b className="text-4xl leading-none tabular-nums text-[#1A1917] dark:text-[#F3EFE7]">{count}</b>
        {note && <span className="mt-1 text-xs leading-4 tabular-nums text-[#6E675C] dark:text-[#A59D90]">{note}</span>}
      </span>
    </button>
  );
};

const MAX_KEY = 'misbaha_tree_max_v1';
const clampMax = (n: number) => Math.min(TREE_MAX_MAX, Math.max(TREE_MAX_MIN, Math.round(n)));
const ar = (n: number) => n.toLocaleString('ar-SA');

/** صور ثابتة لحجم الشجرة في كل مرحلة */
function useStageShots(open: boolean) {
  const [shots, setShots] = useState<string[]>([]);
  useEffect(() => {
    if (!open || shots.length) return;
    let live = true;
    void import('../utils/dhikrTreeScene').then(({ createDhikrTree }) => {
      if (!live) return;
      try {
        const scene = createDhikrTree(document.createElement('canvas'), 0, () => false, () => null, false);
        setShots(TREE_STAGES.map((s) => scene.still(s.tree, 120, 132)));
        scene.dispose();
      } catch {
        // الجهاز لا يدعم الرسم ثلاثي الأبعاد: تبقى الأعداد وحدها
      }
    }).catch(() => {});
    return () => { live = false; };
  }, [open, shots.length]);
  return shots;
}

/** إعدادات الشجرة: أقصى مدى يحدده المستخدم، ومنه خمس مراحل بعدد ضغطاتها وحروفها */
export const TreeSettings: React.FC<{ preview: TreePreview; text: string }> = ({ preview: { presses, max, setMax }, text }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(max));
  useEffect(() => setDraft(String(max)), [max, open]);
  const shots = useStageShots(open);
  const letters = dhikrLetters(text);
  const needs = stagePresses(max);
  const next = needs.findIndex((n) => presses < n);
  const current = next === -1 ? needs.length - 1 : next - 1;
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label="إعدادات الشجرة" title="إعدادات الشجرة" onClick={() => setOpen(true)}
        className="w-7 h-8 max-md:w-6 shrink-0 rounded-md flex items-center justify-center cursor-pointer text-[#1A1917]"><Settings className="w-[18px] h-[18px]" /></button>
      {open && createPortal(
        <div role="dialog" aria-label="إعدادات الشجرة" dir="rtl" onClick={() => setOpen(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/25 p-3">
          <div onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] max-h-full overflow-y-auto rounded-3xl bg-white dark:bg-[#1A1917] p-3 text-[#1A1917] dark:text-[#F3EFE7] flex flex-col gap-1.5">
            <label className="flex items-center justify-between gap-2 text-sm font-bold">
              <span>أقصى مدى (ضغطة)</span>
              <input type="text" inputMode="numeric" value={draft} onFocus={(e) => e.target.select()}
                onChange={(e) => setDraft(e.target.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, ''))}
                onBlur={() => { const v = Number(draft) > 0 ? clampMax(Number(draft)) : max; setMax(v); setDraft(String(v)); }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                className="w-28 h-9 rounded-xl bg-black/5 dark:bg-white/10 text-center tabular-nums outline-none" />
            </label>
            <ol className="flex flex-col gap-1">
              {TREE_STAGES.map((s, i) => (
                <li key={s.name} aria-current={i === current ? 'step' : undefined}
                  className={`flex items-center gap-2 rounded-2xl px-2 ${i === current ? 'bg-[#15803D]/12' : ''}`}>
                  {shots[i] ? <img src={shots[i]} alt="" draggable={false} className="w-12 h-[52px] object-contain shrink-0" /> : <span className="w-12 h-[52px] shrink-0" />}
                  <b className="flex-1 text-sm">{s.name}</b>
                  <span className="text-left text-xs leading-5 tabular-nums">
                    <span className="block font-bold">{ar(needs[i])} ضغطة</span>
                    <span className="block opacity-70">{ar(needs[i] * letters)} حرف</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-center text-xs tabular-nums opacity-75">بلغت {ar(presses)} ضغطة · {ar(presses * letters)} حرف</p>
            <button type="button" onClick={() => setOpen(false)} className="self-center h-8 px-6 rounded-full bg-[#15803D] text-white text-sm font-bold cursor-pointer">رجوع</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

/** وقت التسريع تظهر الأعداد تحت الشجرة */
const TreeStage: React.FC<{ tree: number; presses: number }> = ({ tree, presses }) => (
  <div dir="rtl" className="shrink-0 flex items-center justify-center gap-2 text-sm leading-5">
    <span className="tabular-nums">{ar(presses)} ضغطة</span>
    <span className="tabular-nums opacity-75">{treeStage(tree).leaves}</span>
  </div>
);

const HIDDEN_KEY = 'misbaha_no_tree_v1';
/** تسريع مراحل الشجرة كلها في دقيقة (لا يغيّر العدد المحفوظ)، وإخفاء الشجرة */
export function useTreePreview(real: number, presses: number) {
  const [preview, setPreview] = useState<number | null>(null);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; } });
  const hide = (on: boolean) => {
    setHidden(on);
    if (on) setPreview(null);
    try { localStorage.setItem(HIDDEN_KEY, on ? '1' : '0'); } catch { /* private window */ }
  };
  const playing = preview !== null;
  const [max, setMaxState] = useState(() => { try { return clampMax(Number(localStorage.getItem(MAX_KEY)) || 10000); } catch { return 10000; } });
  const setMax = (n: number) => {
    setMaxState(n);
    try { localStorage.setItem(MAX_KEY, String(n)); } catch { /* private window */ }
  };
  useEffect(() => {
    if (!playing) return;
    const began = performance.now();
    const id = window.setInterval(() => {
      const t = (performance.now() - began) / 1000;
      setPreview(t >= PREVIEW_SECONDS ? null : previewCount(t));
    }, 100);
    return () => window.clearInterval(id);
  }, [playing]);
  return { tree: preview ?? toTree(real, max), presses: preview === null ? presses : fromTree(preview, max), max, setMax, playing, hidden, hide,
    toggle: () => { if (hidden) hide(false); setPreview(playing ? null : 0); } };
}

/** مشهد الشجرة ثلاثي الأبعاد بملء الشاشة خلف صفحة التسبيح. الشجرة تقف حيث العنصر [data-tree-slot] */
export const TreeBackdrop: React.FC<{ preview: TreePreview; id: number }> = ({ preview: { tree, presses, playing, hidden }, id }) => {
  const box = useRef<HTMLSpanElement>(null);
  const scene = useRef<DhikrTreeScene | null>(null);
  const treeRef = useRef(tree);
  treeRef.current = tree;
  useEffect(() => {
    if (hidden) return;
    let live = true;
    // لوحة جديدة لكل تشغيل: سياق الرسم المحرَّر لا يُستعمل ثانية
    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    box.current?.appendChild(canvas);
    void import('../utils/dhikrTreeScene').then(({ createDhikrTree }) => {
      if (!live) return;
      try {
        scene.current = createDhikrTree(canvas, treeRef.current, () => document.documentElement.classList.contains('dark'),
          () => document.querySelector('[data-tree-slot]')?.getBoundingClientRect() ?? null);
        canvas.dataset.ready = '1';
      } catch {
        // الجهاز لا يدعم الرسم ثلاثي الأبعاد: تبقى المسبحة تعمل بالعدد
      }
    }).catch(() => {});
    return () => {
      live = false;
      scene.current?.dispose();
      scene.current = null;
      canvas.remove();
    };
  }, [hidden]);
  useEffect(() => { scene.current?.set(tree); }, [tree]);
  // تنكمش وتتمدد عند كل مئة ضغطة على الذكر نفسه
  const was = useRef({ id, playing, presses });
  useEffect(() => {
    const w = was.current;
    was.current = { id, playing, presses };
    if (w.id === id && w.playing === playing && Math.floor(presses / 100) > Math.floor(w.presses / 100)) scene.current?.pulse();
  }, [id, playing, presses]);
  return (
    <div className="aan-sky fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <span ref={box} className="absolute inset-0" />
    </div>
  );
};

export type TreePreview = ReturnType<typeof useTreePreview>;

/** ترتيب المسبحتين فوق المشهد: الشجرة تأخذ ما بقي من الارتفاع، واسم الذكر والدائرة والقائمة في أسفل الشاشة */
export const MisbahaStage: React.FC<{ preview: TreePreview; onTap: () => void; heading: React.ReactNode; children: React.ReactNode }> = ({ preview, onTap, heading, children }) => (
  <div className={`${preview.hidden ? '[&>:first-child]:mt-auto [&>:last-child]:mt-auto ' : ''}w-full md:w-auto h-full md:h-auto md:flex-1 min-w-0 md:min-h-0 shrink-0 md:shrink flex flex-col items-center gap-1.5`}>
    {!preview.hidden && (
      <>
        {/* الضغط على الشجرة تسبيحة، كالضغط على الدائرة */}
        <div className="relative w-full flex-1 min-h-[150px] md:min-h-0 flex flex-col">
          <div data-tree-slot="" onClick={onTap} className="mt-2 w-full flex-1 cursor-pointer select-none touch-manipulation" />
        </div>
        {preview.playing && <TreeStage tree={preview.tree} presses={preview.presses} />}
      </>
    )}
    {heading}
    {children}
  </div>
);

/** الدائرة، وعن يمينها مايك يفتح التسبيح بالصوت أو يغلقه */
export const RingWithMic: React.FC<{ voice: boolean; live?: boolean; onVoice: () => void; children: React.ReactNode }> = ({ voice, live, onVoice, children }) => (
  <div className="relative w-full flex justify-center">
    {children}
    <button type="button" aria-label="التسبيح بالصوت" aria-pressed={voice} title={voice ? 'إغلاق التسبيح بالصوت' : 'التسبيح بالصوت'} onClick={onVoice}
      className={`absolute top-1/2 -translate-y-1/2 right-[max(10px,calc(50%-165px))] w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-colors ${live ? 'bg-[#DC2626] text-white' : voice ? 'bg-[#1A1917] text-white dark:bg-[#F3EFE7] dark:text-[#1A1917]' : 'bg-white/75 dark:bg-white/15'}`}>
      <Mic className="w-6 h-6" />
    </button>
  </div>
);
