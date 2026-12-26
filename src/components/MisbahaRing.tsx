import React, { useEffect, useRef, useState } from 'react';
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

const SIZES = [30, 100, 1000];

/** صور ثابتة لحجم الشجرة عند 30 و100 و1000 ضغطة */
function useSizeShots(open: boolean) {
  const [shots, setShots] = useState<string[]>([]);
  useEffect(() => {
    if (!open || shots.length) return;
    let live = true;
    void import('../utils/dhikrTreeScene').then(({ createDhikrTree }) => {
      if (!live) return;
      try {
        const scene = createDhikrTree(document.createElement('canvas'), 0, () => false, () => null, false);
        setShots(SIZES.map((n) => scene.still(n, 240, 264)));
        scene.dispose();
      } catch {
        // الجهاز لا يدعم الرسم ثلاثي الأبعاد: تبقى الأعداد وحدها
      }
    }).catch(() => {});
    return () => { live = false; };
  }, [open, shots.length]);
  return shots;
}

/** علامة التعجب: ما بلغته الشجرة وأحجامها، مخفية حتى لا تشغل المسبّح. ووقت التسريع تظهر الأعداد وحدها */
const TreeStage: React.FC<{ tree: number; presses: number; playing: boolean }> = ({ tree, presses, playing }) => {
  const [open, setOpen] = useState(false);
  const shots = useSizeShots(open);
  return (
    <div dir="rtl" className="relative shrink-0 flex items-center justify-center gap-2 text-sm leading-5">
      {open && (
        <div className="absolute bottom-full mb-2 inset-x-0 mx-auto w-[min(340px,94vw)] z-20 flex justify-center gap-1 rounded-2xl bg-white/90 dark:bg-[#1A1917]/90 p-2">
          {SIZES.map((n, i) => (
            <figure key={n} className="flex-1 min-w-0 text-center">
              {shots[i] ? <img src={shots[i]} alt="" draggable={false} className="w-full aspect-[10/11] object-contain" /> : <span className="block w-full aspect-[10/11]" />}
              <figcaption className="text-xs tabular-nums">{n.toLocaleString('ar-SA')} ضغطة</figcaption>
            </figure>
          ))}
        </div>
      )}
      <button type="button" aria-label="الضغطات والورق وأحجام الشجرة" aria-expanded={open} onClick={() => setOpen(!open)}
        className="w-6 h-6 rounded-full flex items-center justify-center bg-white/60 dark:bg-white/15 font-bold cursor-pointer">!</button>
      {(open || playing) && <>
        <span className="tabular-nums">{presses.toLocaleString('ar-SA')} ضغطة</span>
        <span className="tabular-nums opacity-75">{treeStage(tree).leaves}</span>
      </>}
    </div>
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
export const MisbahaStage: React.FC<{ preview: TreePreview; onTap: () => void; heading: React.ReactNode; children: React.ReactNode }> = ({ preview, onTap, heading, children }) => (
  <div className={`${preview.hidden ? '[&>:first-child]:mt-auto [&>:last-child]:mt-auto ' : ''}w-full md:w-auto h-full md:h-auto md:flex-1 min-w-0 md:min-h-0 shrink-0 md:shrink flex flex-col items-center gap-1.5`}>
    {!preview.hidden && (
      <>
        {/* الضغط على الشجرة تسبيحة، كالضغط على الدائرة */}
        <div data-tree-slot="" onClick={onTap} className="relative w-full flex-1 min-h-[150px] md:min-h-0 cursor-pointer select-none touch-manipulation" />
        <TreeStage tree={preview.tree} presses={preview.presses} playing={preview.playing} />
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
