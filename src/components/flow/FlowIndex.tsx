/** فهرس الغلاف: أقسام تُطوى (سور، آيات، ذكر، أدعية) حسب الموجود، بأسمائها بلا أرقام صفحات */
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const GROUPS = ['سور', 'آيات', 'ذكر', 'أدعية', 'ملاحظات'];
/** الذكر: ما يبدأ بتسبيح أو تحميد أو تهليل أو تكبير أو استغفار أو صلاة على النبي؛ وما سواه دعاء */
export const isZikr = (text: string) =>
  /^(سبحان|الحمد لله|لا اله|لا إله|الله اكبر|الله أكبر|استغفر|أستغفر|لا حول|بسم الله|اللهم صل)/.test(text.replace(/[\u064B-\u065F\u0670]/g, '').replace(/^[\s«"(]+/, ''));

/** الاسم بلا أرقام الآيات التي بين القوسين */
const bare = (label: string) => label.replace(/\s*\([^()]*\)\s*$/, '') || label;

export interface IndexCard { key: string; label: string; group: string; count?: { n: number; total: number } }

export function FlowIndex({ cards, shownKey, height, onPick }: { cards: IndexCard[]; shownKey: string; height: number; onPick: (key: string) => void }) {
  const [folded, setFolded] = useState<string[]>([]);
  const list = useRef<HTMLElement>(null);
  const shownGroup = cards.find((c) => c.key === shownKey)?.group;
  useEffect(() => { if (shownGroup) setFolded((f) => f.filter((g) => g !== shownGroup)); }, [shownKey, shownGroup]);
  useEffect(() => {
    const el = list.current, row = el?.querySelector<HTMLElement>('[data-on]');
    if (el && !shownKey) el.scrollTo({ top: 0, behavior: 'smooth' });
    else if (el && row) el.scrollTo({ top: row.offsetTop - (el.clientHeight - row.offsetHeight) / 2, behavior: 'smooth' });
  }, [shownKey, folded.length, height]);
  // السحب بالفأرة يمرّر كالإصبع، ولا يُحسب ضغطًا على السطر
  const drag = useRef({ y: 0, top: 0, on: false, moved: false });
  const dragProps = {
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') drag.current = { y: e.clientY, top: list.current?.scrollTop ?? 0, on: true, moved: false }; },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d.on || !list.current) return;
      if (!(e.buttons & 1)) { d.on = false; return; }
      if (Math.abs(e.clientY - d.y) > 4) d.moved = true;
      if (d.moved) list.current.scrollTop = d.top - (e.clientY - d.y);
    },
    onPointerUp: () => { drag.current.on = false; },
    onClickCapture: (e: React.MouseEvent) => { if (drag.current.moved) { e.stopPropagation(); e.preventDefault(); drag.current.moved = false; } },
  };
  const rowClass = (on: boolean) => `w-full px-1.5 flex items-center justify-between gap-1 cursor-pointer ${on ? 'bg-black text-white' : ''}`;
  return (
    <nav ref={list} {...dragProps} dir="rtl" aria-label="الفهرس" className="aan-index relative w-full shrink-0 overflow-y-auto overscroll-contain rounded-[7px] font-tajawal" style={{ height, fontSize: 9 }}>
      {GROUPS.map((g) => {
        const items = cards.map((c) => ({ c })).filter((x) => x.c.group === g);
        if (!items.length) return null;
        const open = !folded.includes(g);
        return (
          <React.Fragment key={g}>
            <button type="button" aria-expanded={open} onClick={() => setFolded((f) => (open ? [...f, g] : f.filter((x) => x !== g)))}
              className="w-full h-6 px-1.5 flex items-center justify-between gap-1 cursor-pointer bg-black/25 font-bold">
              <span className="flex items-center gap-0.5"><ChevronDown className={`w-3 h-3 ${open ? '' : 'rotate-90'}`} />{g}</span>
            </button>
            {open && items.map(({ c }) => {
              const on = c.key === shownKey, done = !!c.count && c.count.n >= c.count.total;
              return (
                <button key={c.key} type="button" data-on={on || undefined} aria-current={on ? 'page' : undefined} title={c.label} onClick={() => onPick(c.key)} className={`${rowClass(on)} h-6`}>
                  <span className="min-w-0 truncate">{bare(c.label)}</span>
                  {done && <span className="shrink-0 text-[#4ADE80]">✓</span>}
                </button>
              );
            })}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
