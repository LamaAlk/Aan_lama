import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import type { DhikrTreeScene } from '../utils/dhikrTreeScene';
import { PREVIEW_SECONDS, previewCount, treeStage } from '../utils/dhikrTree';

const BEADS = 33;

/** حلقة المسبحة (العادية والصوتية): الخرز حولها والعدد داخلها */
export const MisbahaRing: React.FC<{
  label: string;
  count: number;
  goal: number;
  onTap: () => void;
  /** سطر صغير تحت العدد */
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
        <span className="mt-1 text-xs leading-4 tabular-nums text-[#6E675C] dark:text-[#A59D90]">{note ?? `/ ${goal}`}</span>
      </span>
    </button>
  );
};

/** اسم مرحلة الشجرة وما بلغته؛ يظهر الاسم الجديد بحركة عند كل مئة */
const TreeStage: React.FC<{ tree: number; presses: number }> = ({ tree, presses }) => {
  const { name, leaves } = treeStage(tree);
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(name);
  useLayoutEffect(() => {
    if (shown.current === name) return;
    shown.current = name;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.35)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [name]);
  return (
    <p dir="rtl" aria-live="polite" className="shrink-0 flex items-baseline justify-center gap-2 text-sm leading-5">
      <b ref={ref} className="inline-block">{name}</b>
      <span className="tabular-nums">{presses.toLocaleString('ar-SA')} ضغطة</span>
      <span className="tabular-nums opacity-75">{leaves}</span>
    </p>
  );
};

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
  useEffect(() => {
    if (!playing) return;
    const began = performance.now();
    const id = window.setInterval(() => {
      const t = (performance.now() - began) / 1000;
      setPreview(t >= PREVIEW_SECONDS ? null : previewCount(t));
    }, 100);
    return () => window.clearInterval(id);
  }, [playing]);
  return { tree: preview ?? real, presses: preview ?? presses, playing, hidden, hide,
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
      <span className="aan-rays absolute inset-0" />
      <span ref={box} className="absolute inset-0" />
      <span className="aan-rays aan-rays-front absolute inset-0" />
    </div>
  );
};

export type TreePreview = ReturnType<typeof useTreePreview>;

/** ترتيب المسبحتين فوق المشهد: الشجرة تأخذ ما بقي من الارتفاع، واسم الذكر والدائرة والقائمة في أسفل الشاشة */
export const MisbahaStage: React.FC<{ preview: TreePreview; heading: React.ReactNode; children: React.ReactNode }> = ({ preview, heading, children }) => (
  <div className={`${preview.hidden ? '[&>:first-child]:mt-auto [&>:last-child]:mt-auto ' : ''}w-full md:w-auto h-full md:h-auto md:flex-1 min-w-0 md:min-h-0 shrink-0 md:shrink flex flex-col items-center gap-1.5`}>
    {!preview.hidden && (
      <>
        <div data-tree-slot="" className="relative w-full flex-1 min-h-[150px] md:min-h-0" />
        <TreeStage tree={preview.tree} presses={preview.presses} />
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
