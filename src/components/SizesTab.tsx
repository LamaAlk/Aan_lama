import { useBoardStyle, setBoardStyle } from '../utils/boardStyle';
import React, { useEffect, useState } from 'react';
import type { ScreenMargins } from '../utils/screenFrame';
import {
  BOOKS_FRAME_DEFAULT,
  NOTEBOOK_FRAME_DEFAULT,
  CALENDAR_FRAME_DEFAULT,
  TIMELINE_FRAME_DEFAULT,
  useParts,
  type PartKey,
} from '../utils/partsStore';

/**
 * «الأحجام»: a see-through sheet the size of the screen, with every element's box drawn on it, and for the chosen
 * element the four margins (in % of the screen and in px) whose taking-off leaves the element — its size AND place.
 * Elements already defined by margins are drawn from their definition; the others are measured where they sit now
 * and their margins are worked out backwards.
 */

export type SizeItemId = 'notebook' | 'calendar' | 'timeline' | 'books' | 'board' | 'table' | 'wall';
type FrameKey = 'calendar' | 'timeline' | 'books' | 'notebook';

interface SizeItem {
  id: SizeItemId;
  label: string;
  color: string;
  view: 'top' | 'front';
  /** defined by margins in the parts store */
  frame?: FrameKey;
  /** else measured from the scene */
  sel?: string;
}

export const SIZE_ITEMS: SizeItem[] = [
  { id: 'notebook', label: 'الدفتر', color: '#7C4DFF', view: 'top', frame: 'notebook' },
  { id: 'calendar', label: 'التقويم', color: '#FF3B6B', view: 'top', frame: 'calendar' },
  { id: 'timeline', label: 'اللوح', color: '#FFB020', view: 'top', frame: 'timeline' },
  { id: 'books', label: 'الكتب الجانبية', color: '#3BA7FF', view: 'top', frame: 'books' },
  { id: 'board', label: 'السبورة', color: '#00C2B8', view: 'front', sel: '[data-board-box]' },
  { id: 'table', label: 'الطاولة', color: '#E0B800', view: 'top', sel: '[data-material-surface="workspace"]' },
  { id: 'wall', label: 'الجدار', color: '#2FB34A', view: 'front', sel: '[data-part="wall"]' },
];

const FRAME_DEFAULTS: Record<FrameKey, ScreenMargins> = {
  calendar: CALENDAR_FRAME_DEFAULT,
  timeline: TIMELINE_FRAME_DEFAULT,
  books: BOOKS_FRAME_DEFAULT,
  notebook: NOTEBOOK_FRAME_DEFAULT,
};

export const sizeItemForPart = (k: PartKey): SizeItemId =>
  k.startsWith('notebook') ? 'notebook' : k.startsWith('calendar') ? 'calendar' : k === 'table' ? 'table' : k === 'wall' ? 'wall' : 'board';

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}
interface Live {
  W: number;
  H: number;
  boxes: Partial<Record<SizeItemId, Box>>;
  layoutBoxes: Partial<Record<SizeItemId, Box>>;
}

/** The union of the boxes on screen of everything the selector matches (the studio itself left out). */
const measure = (sel: string): Box | undefined => {
  let l = Infinity;
  let t = Infinity;
  let r = -Infinity;
  let b = -Infinity;
  document.querySelectorAll(sel).forEach((el) => {
    if ((el as HTMLElement).closest('[data-scene-studio]')) return;
    const x = el.getBoundingClientRect();
    if (x.width < 2 || x.height < 2) return;
    l = Math.min(l, x.left);
    t = Math.min(t, x.top);
    r = Math.max(r, x.right);
    b = Math.max(b, x.bottom);
  });
  return l === Infinity ? undefined : { l, t, r, b };
};

/** Layout dimensions exclude CSS camera transforms; coordinates are relative to the layout root. */
const measureLayout = (sel:string): Box|undefined => {
  const elements=Array.from(document.querySelectorAll<HTMLElement>(sel)).filter(el=>!el.closest('[data-scene-studio]')&&el.offsetWidth>0&&el.offsetHeight>0);
  if(!elements.length)return undefined;
  const el=elements.reduce((a,b)=>a.offsetWidth*a.offsetHeight>=b.offsetWidth*b.offsetHeight?a:b);
  let l=0,t=0;let node:HTMLElement|null=el;
  while(node){l+=node.offsetLeft;t+=node.offsetTop;node=node.offsetParent as HTMLElement|null;}
  return {l,t,r:l+el.offsetWidth,b:t+el.offsetHeight};
};

const fromMargins = (m: ScreenMargins, W: number, H: number): Box => ({
  l: (m.l / 100) * W,
  t: (m.t / 100) * H,
  r: W - (m.r / 100) * W,
  b: H - (m.b / 100) * H,
});

/** The screen and every element's box, kept live (resize, camera moves, edits). */
export function useLiveSizes(): Live {
  const parts = useParts();
  const read = (): Live => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const boxes: Live['boxes'] = {};
    const layoutBoxes: Live['layoutBoxes'] = {};
    for (const it of SIZE_ITEMS) {
      const box = it.frame ? fromMargins(parts.frames?.[it.frame] ?? FRAME_DEFAULTS[it.frame], W, H) : it.sel ? measure(it.sel) : undefined;
      if (box) boxes[it.id] = box;
      const layout=it.frame?box:it.sel?measureLayout(it.sel):undefined;
      if(layout)layoutBoxes[it.id]=layout;
    }
    return { W, H, boxes, layoutBoxes };
  };
  const [live, setLive] = useState<Live>(read);
  useEffect(() => {
    let last = '';
    const tick = () => {
      const next = read();
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setLive(next);
      }
    };
    tick();
    const id = window.setInterval(tick, 400);
    window.addEventListener('resize', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', tick);
    };
  }, [parts.frames]); // eslint-disable-line react-hooks/exhaustive-deps
  return live;
}

const pct = (n: number) => `${Math.round(n * 10) / 10}%`;
const px = (n: number) => `${Math.round(n)}px`;

/** The margins (in % of the screen) that leave exactly this box. */
const marginsOf = (box: Box, W: number, H: number): ScreenMargins => ({
  t: (box.t / H) * 100,
  b: ((H - box.b) / H) * 100,
  l: (box.l / W) * 100,
  r: ((W - box.r) / W) * 100,
});

const hatch = (c: string) => `repeating-linear-gradient(45deg, ${c}55 0 6px, ${c}18 6px 12px)`;

/** The see-through sheet over the scene. */
export const SizesOverlay: React.FC<{ live: Live; sel: SizeItemId }> = ({ live, sel }) => {
  const { W, H, boxes } = live;
  const cur = SIZE_ITEMS.find((i) => i.id === sel)!;
  const box = boxes[sel];
  const tag = (text: string, style: React.CSSProperties) => (
    <span
      className="absolute text-[11px] font-bold px-1.5 py-0.5 rounded bg-white/90 text-[#111827] whitespace-nowrap shadow"
      style={{ transform: 'translate(-50%, -50%)', ...style }}
    >
      {text}
    </span>
  );
  return (
    <div className="absolute inset-0" aria-hidden="true" style={{ background: 'rgba(15,23,42,0.18)' }}>
      {/* the screen itself */}
      <div className="absolute inset-0 border-[3px] border-dashed border-white/80" />
      <span className="absolute left-3 bottom-3 text-[12px] font-bold px-2 py-1 rounded bg-[#111827] text-white" dir="ltr">
        الشاشة الحالية: {W} × {H} px
      </span>

      {/* every element's box */}
      {SIZE_ITEMS.map((it) => {
        const b = boxes[it.id];
        if (!b) return null;
        const on = it.id === sel;
        return (
          <div
            key={it.id}
            className="absolute rounded-sm"
            style={{
              left: b.l,
              top: b.t,
              width: b.r - b.l,
              height: b.b - b.t,
              border: `${on ? 3 : 1.5}px dashed ${it.color}`,
              background: on ? `${it.color}22` : 'transparent',
              opacity: on ? 1 : 0.55,
            }}
          >
            <span className="absolute top-1 right-1 text-[11px] font-bold px-1.5 py-0.5 rounded text-white" style={{ background: it.color }}>
              {it.label}
            </span>
          </div>
        );
      })}

      {/* the chosen element's four margins: what is taken off the screen */}
      {box && (
        <>
          <div className="absolute" style={{ left: box.l, width: box.r - box.l, top: 0, height: Math.max(0, box.t), background: hatch(cur.color) }} />
          <div className="absolute" style={{ left: box.l, width: box.r - box.l, top: box.b, height: Math.max(0, H - box.b), background: hatch(cur.color) }} />
          <div className="absolute" style={{ top: box.t, height: box.b - box.t, left: 0, width: Math.max(0, box.l), background: hatch(cur.color) }} />
          <div className="absolute" style={{ top: box.t, height: box.b - box.t, left: box.r, width: Math.max(0, W - box.r), background: hatch(cur.color) }} />
          {(() => {
            const m = marginsOf(box, W, H);
            const cx = (box.l + box.r) / 2;
            const cy = (box.t + box.b) / 2;
            return (
              <>
                {tag(`↓ الأعلى ${pct(m.t)} · ${px(box.t)}`, { left: cx, top: Math.max(14, box.t / 2) })}
                {tag(`↑ الأسفل ${pct(m.b)} · ${px(H - box.b)}`, { left: cx, top: Math.min(H - 14, (box.b + H) / 2) })}
                {tag(`→ اليسار ${pct(m.l)} · ${px(box.l)}`, { left: Math.max(60, box.l / 2), top: cy })}
                {tag(`← اليمين ${pct(m.r)} · ${px(W - box.r)}`, { left: Math.min(W - 60, (box.r + W) / 2), top: cy })}
                {tag(`${cur.label}: ${px(box.r - box.l)} × ${px(box.b - box.t)}`, { left: cx, top: cy })}
              </>
            );
          })()}
        </>
      )}
    </div>
  );
};

const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode }> = ({ k, v }) => (
  <div className="flex items-center justify-between text-[12px] text-[#374151] py-[3px] border-b border-[#f3f4f6] last:border-0">
    <span>{k}</span>
    <span dir="ltr" className="font-mono text-[11.5px] text-[#111827]">
      {v}
    </span>
  </div>
);
const Head: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="bg-[#a3a3a3] text-white text-[12px] font-bold px-2 py-1 rounded-sm mt-1">{children}</div>
);

/** The inspector side: the principle, the element picker, and the chosen element's numbers. */
export const SizesPanel: React.FC<{ live: Live; sel: SizeItemId; onSel: (id: SizeItemId) => void }> = ({ live, sel, onSel }) => {
  const boardStyle = useBoardStyle();
  const { W, H, layoutBoxes } = live;
  const it = SIZE_ITEMS.find((i) => i.id === sel)!;
  const box = layoutBoxes[sel];
  const m = box ? marginsOf(box, W, H) : undefined;
  // the worked example from the notebook sketch, on this screen
  const ex = { t: 20, b: 5, l: 20, r: 30 };
  return (
    <>
      <div className="bg-white border border-[#d1d5db] rounded-lg px-3 py-2.5 flex flex-col gap-1.5 text-[11.5px] leading-relaxed text-[#374151]">
        <div className="text-[12px] font-bold text-[#1f2937]">المبدأ: الحجم بتعريف الهوامش العكسية</div>
        <p>
          ما نكتب للعنصر عرضًا وطولًا ثابتين بالبكسل. نبدأ من <b>الشاشة كاملة</b>، ونكتب كم نترك فاضي من كل جهة كنسبة من
          الشاشة. اللي يبقى بعد طرح الهوامش هو العنصر نفسه: <b>حجمه وموضعه معًا</b>.
        </p>
        <div dir="ltr" className="font-mono text-[11px] bg-[#f9fafb] rounded px-2 py-1 text-[#111827]">
          W = 100% − L − R &nbsp;·&nbsp; H = 100% − T − B<br />X = L &nbsp;·&nbsp; Y = T
        </div>
        <p>
          مثال الدفتر على شاشتك الحالية ({W}×{H}): أعلى {ex.t}% = {px((ex.t / 100) * H)}، أسفل {ex.b}% = {px((ex.b / 100) * H)}، يسار {ex.l}% ={' '}
          {px((ex.l / 100) * W)}، يمين {ex.r}% = {px((ex.r / 100) * W)} ← الدفتر {px(((100 - ex.l - ex.r) / 100) * W)} ×{' '}
          {px(((100 - ex.t - ex.b) / 100) * H)}، يبدأ عند X = {px((ex.l / 100) * W)}، Y = {px((ex.t / 100) * H)}.
        </p>
        <p>لأن كل الأرقام نسب، نفس التعريف يعطي نفس التكوين على أي شاشة.</p>
      </div>

      <div className="flex flex-wrap gap-1">
        {SIZE_ITEMS.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => onSel(x.id)}
            className={`text-[11px] px-2 py-1 rounded border cursor-pointer ${x.id === sel ? 'text-white font-bold' : 'bg-white text-[#374151]'}`}
            style={x.id === sel ? { background: x.color, borderColor: x.color } : { borderColor: `${x.color}88` }}
          >
            {x.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#d1d5db] rounded-lg px-3 py-2.5 flex flex-col">
        <div className="text-[12px] font-bold text-[#1f2937] mb-1">
          {it.label} <span className="font-normal text-[#6b7280]">— {it.view === 'top' ? 'منظور رأسي' : 'منظور أمامي'}</span>
        </div>
        <div className={`text-[10.5px] rounded px-2 py-1 mb-1 ${it.frame ? 'bg-[#ecfdf5] text-[#047857]' : 'bg-[#fffbeb] text-[#92400e]'}`}>
          {it.frame
            ? 'معرّف بالهوامش (القاعدة). للتعديل: تبويب الاحداثيات.'
            : 'قياس التخطيط الأصلي قبل تحويلات الكاميرا؛ النسب مرجعية للشاشة وليست هوامش محفوظة.'}
        </div>
        {sel==='board' && <><Head>تحرير هوامش السبورة (أفقي %، رأسي px)</Head>{([['marginTop','الأعلى',100],['marginBottom','الأسفل',10],['marginRight','اليمين %',10],['marginLeft','اليسار %',10]] as const).map(([key,label,def])=><label key={key} className="flex items-center justify-between gap-2 py-1">{label}<input className="border rounded w-20 p-1" type="number" min={0} max={key==='marginLeft'||key==='marginRight'?49:500} value={boardStyle[key]??def} onChange={e=>setBoardStyle({[key]:Math.max(0,Math.min(key==='marginLeft'||key==='marginRight'?49:500,Number(e.target.value)||0))})}/></label>)}<button className="border rounded p-1" onClick={()=>setBoardStyle({marginTop:10,marginBottom:10,marginLeft:10,marginRight:10})}>إعادة الهوامش</button></>}
        {box && m ? (
          <>
            <Head>الحجم</Head>
            <Row k="العرض" v={`${px(box.r - box.l)} · ${pct(100 - m.l - m.r)}`} />
            <Row k="الطول" v={`${px(box.b - box.t)} · ${pct(100 - m.t - m.b)}`} />
            <Head>الإحداثيات</Head>
            <Row k="X (أفقي)" v={`${px(box.l)} · ${pct(m.l)}`} />
            <Row k="Y (رأسي)" v={`${px(box.t)} · ${pct(m.t)}`} />
            <Head>{it.frame ? "تعريف الحجم والموضع من نسبة الهوامش" : "المسافات المرجعية للشاشة (ليست إعدادات محفوظة)"}</Head>
            <Row k="الأعلى" v={`${pct(m.t)} · ${px(box.t)}`} />
            <Row k="الأسفل" v={`${pct(m.b)} · ${px(H - box.b)}`} />
            <Row k="اليمين" v={`${pct(m.r)} · ${px(W - box.r)}`} />
            <Row k="اليسار" v={`${pct(m.l)} · ${px(box.l)}`} />
          </>
        ) : (
          <div className="text-[11px] text-[#6b7280]">غير ظاهر في المنظور الحالي — بدّلي المنظور ليظهر.</div>
        )}
      </div>
    </>
  );
};
