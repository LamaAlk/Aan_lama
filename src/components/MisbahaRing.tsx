import React, { useEffect, useLayoutEffect, useRef } from 'react';
import type { DhikrTreeScene } from '../utils/dhikrTreeScene';
import { treeStage } from '../utils/dhikrTree';

const BEADS = 33;

/** حلقة المسبحة (العادية والصوتية): الخرز حولها، وشجرة الذكر ثلاثية الأبعاد داخلها، والعدد تحت الشجرة */
export const MisbahaRing: React.FC<{
  label: string;
  count: number;
  goal: number;
  /** كل ما سُبّح بهذا الذكر، لا يصفّره زر التصفير */
  tree: number;
  onTap: () => void;
  /** سطر صغير تحت العدد */
  note?: React.ReactNode;
  /** أحمر أثناء تدريب البصمة، وأخضر لحظة العد بالصوت */
  tone?: 'red' | 'green';
  className?: string;
}> = ({ label, count, goal, tree, onTap, note, tone, className = '' }) => {
  const box = useRef<HTMLSpanElement>(null);
  const scene = useRef<DhikrTreeScene | null>(null);
  const treeRef = useRef(tree);
  treeRef.current = tree;

  useEffect(() => {
    let live = true;
    // لوحة جديدة لكل تشغيل: سياق الرسم المحرَّر لا يُستعمل ثانية
    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    box.current?.appendChild(canvas);
    void import('../utils/dhikrTreeScene').then(({ createDhikrTree }) => {
      if (!live) return;
      try {
        scene.current = createDhikrTree(canvas, treeRef.current, () => document.documentElement.classList.contains('dark'));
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
  }, []);
  useEffect(() => { scene.current?.set(tree); }, [tree]);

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
      <span className="aan-sky pointer-events-none absolute inset-[10%] rounded-full overflow-hidden" aria-hidden="true">
        <span className="aan-rays absolute inset-0" />
        <span ref={box} className="absolute inset-0" />
        <span className="aan-rays aan-rays-front absolute inset-0" />
      </span>
      <span className="absolute inset-x-0 bottom-[8.5%] flex flex-col items-center leading-none">
        <b className="text-[1.65rem] leading-none tabular-nums text-[#1A1917] dark:text-[#F3EFE7]">{count}</b>
        <span className="mt-1 text-xs leading-4 tabular-nums text-[#6E675C] dark:text-[#A59D90]">{note ?? `/ ${goal}`}</span>
      </span>
    </button>
  );
};

/** اسم مرحلة الشجرة وما بلغته؛ يظهر الاسم الجديد بحركة عند كل مئة */
export const TreeStage: React.FC<{ tree: number }> = ({ tree }) => {
  const { name, progress } = treeStage(tree);
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(name);
  useLayoutEffect(() => {
    if (shown.current === name) return;
    shown.current = name;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.35)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [name]);
  return (
    <p dir="rtl" aria-live="polite" className="shrink-0 flex items-center justify-center gap-2 text-sm leading-6">
      <b ref={ref} className="inline-block text-[#4d7a2a] dark:text-[#a9d07f]">{name}</b>
      <span className="text-xs tabular-nums text-[#6E675C] dark:text-[#A59D90]">{progress}</span>
    </p>
  );
};
