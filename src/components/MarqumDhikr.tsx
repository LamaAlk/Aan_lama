/* صفحة الذكر: عدد التكرار فقط، ومصادرها ذكر فلو والمسبحة العادية والمسبحة الصوتية. */
import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark } from 'lucide-react';
import type { AppState, MisbahaItem } from '../types';
import { pressesOf, treeOf } from '../data/dhikrGroups';
import { treeStage } from '../utils/dhikrTree';
import { todayKey } from '../utils/flowProgress';
import { localDateString } from '../utils/quranLog';
import { voiceToday } from '../utils/voiceDhikr';

const ar = (n: number) => n.toLocaleString('ar-SA', { useGrouping: false });

type Row = { name: string; count: number };
const total = (rows: Row[]) => rows.reduce((a, r) => a + r.count, 0);

function sabhah(state: AppState): Row[] {
  const today = [todayKey(), localDateString(new Date()), new Date().toISOString().split('T')[0]];
  const map = new Map<string, number>();
  (state.sessions || []).forEach((s) => {
    if ((s.type === 'dhikr' || s.type === 'misbaha') && s.count && today.includes(s.date)) map.set(s.title, (map.get(s.title) || 0) + s.count);
  });
  return Array.from(map, ([name, count]) => ({ name, count }));
}

const voice = (): Row[] => {
  const n = voiceToday();
  return n ? [{ name: 'تكرار بالصوت', count: n }] : [];
};

/* البطاقة المقروءة اليوم تُحسب بعدد تكرارها */
function flow(state: AppState): Row[] {
  const today = todayKey();
  return (state.ayahFlow?.nodes || [])
    .map((n) => ({ name: n.title || 'ملف', count: n.items.reduce((a, it) => a + (it.doneOn === today ? it.repetitions || 1 : 0), 0) }))
    .filter((r) => r.count > 0);
}

/* صور الأشجار ثلاثية الأبعاد: تُرسم مرة لكل حجم وتبقى حتى إغلاق الصفحة */
const pictures = new Map<string, string>();
const sizeKey = (n: number) => String(n < 100 ? Math.round(n) : Number(n.toPrecision(2)));
function useTreePictures(sizes: number[]) {
  const [, redraw] = useState(0);
  const wanted = Array.from(new Set(sizes.map(sizeKey))).join(',');
  useEffect(() => {
    const missing = wanted.split(',').filter((k) => k && !pictures.has(k));
    if (!missing.length) return;
    let live = true;
    void import('../utils/dhikrTreeScene').then(async ({ createDhikrTree }) => {
      if (!live) return;
      const scene = createDhikrTree(document.createElement('canvas'), 0, () => false, () => null, false);
      for (const k of missing) {
        if (!live) break;
        pictures.set(k, scene.still(Number(k), 360, 330));
        redraw((n) => n + 1);
        await new Promise((ok) => setTimeout(ok, 16));
      }
      scene.dispose();
    }).catch(() => { /* الجهاز لا يدعم الرسم ثلاثي الأبعاد: تبقى الأسماء والأعداد */ });
    return () => { live = false; };
  }, [wanted]);
  return (n: number) => pictures.get(sizeKey(n));
}

/* أشجار الأذكار: ثلاث في كل صفحة، والسحب إلى اليمين يعرض البقية */
const Trees: React.FC<{ state: AppState }> = ({ state }) => {
  const saved = state.savedMisbahaIds || [];
  const all = useMemo(() => (state.misbahas || []).filter((m) => pressesOf(m) > 0)
    .sort((x, y) => Number(saved.includes(y.id)) - Number(saved.includes(x.id)) || treeOf(y) - treeOf(x)), [state.misbahas, state.savedMisbahaIds]);
  const picture = useTreePictures(all.map(treeOf));
  const [page, setPage] = useState(0);
  const pages: MisbahaItem[][] = [];
  for (let i = 0; i < all.length; i += 3) pages.push(all.slice(i, i + 3));
  return (
    <section className="shrink-0 rounded-md bg-[#f7f7f7] py-3">
      <div className="flex justify-between items-baseline px-3">
        <b>الأشجار</b>
        <span className="tabular-nums"><b className="text-2xl">{ar(all.length)}</b> <span className="text-sm">{ar(all.reduce((n, m) => n + pressesOf(m), 0))} ضغطة</span></span>
      </div>
      {all.length === 0 ? <p className="px-3 text-sm text-[#666]">تظهر هنا شجرة لكل ذكر بعد أول ضغطة في المسبحة.</p> : (
        <div dir="rtl" className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none]"
          onScroll={(e) => setPage(Math.round(Math.abs(e.currentTarget.scrollLeft) / Math.max(1, e.currentTarget.clientWidth)))}>
          {pages.map((three, i) => (
            <div key={i} className="w-full shrink-0 snap-start grid grid-cols-3 px-1">
              {three.map((m) => {
                const src = picture(treeOf(m));
                return (
                  <figure key={m.id} className="min-w-0 m-0 px-1 text-center">
                    <div className="h-[clamp(84px,17dvh,150px)] flex items-end justify-center">
                      {src && <img src={src} alt={`شجرة ${m.title}: ${treeStage(treeOf(m)).name}`} draggable={false} className="max-w-full max-h-full object-contain [mask-image:linear-gradient(90deg,transparent,#000_22%,#000_78%,transparent)]" />}
                    </div>
                    <figcaption>
                      <span className="block truncate text-sm leading-6 font-bold" title={m.title}>{saved.includes(m.id) && <Bookmark aria-label="محفوظ" className="inline-block w-3.5 h-3.5 align-[-2px] ml-1 fill-current" />}{m.title}</span>
                      <span className="block truncate text-xs leading-5 tabular-nums">{treeStage(treeOf(m)).name} · {ar(pressesOf(m))}</span>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {pages.length > 1 && (
        <div className="flex justify-center gap-1.5 pt-2" aria-label={`صفحة ${ar(page + 1)} من ${ar(pages.length)}`}>
          {pages.map((_, i) => <span key={i} className={`w-1.5 h-1.5 rounded-full ${i === page ? 'bg-[#222]' : 'bg-[#c9c9c9]'}`} />)}
        </div>
      )}
    </section>
  );
};

const Source: React.FC<{ title: string; rows: Row[] }> = ({ title, rows }) => (
  <section className="flex-1 min-w-[180px] min-h-0 flex flex-col rounded-md bg-[#f7f7f7] p-3">
    <div className="flex justify-between items-baseline mb-2"><b>{title}</b><b className="text-2xl tabular-nums">{ar(total(rows))}</b></div>
    <div className="min-h-0 overflow-y-auto">
      {rows.length === 0 && <p className="text-[13px] text-[#888]">لا يوجد تكرار اليوم.</p>}
      {rows.map((r) => (
        <div key={r.name} className="flex justify-between gap-3 py-1 text-[14px]"><span className="truncate">{r.name}</span><b className="tabular-nums">{ar(r.count)}</b></div>
      ))}
    </div>
  </section>
);

export const MarqumDhikr: React.FC<{ state: AppState }> = ({ state }) => {
  const a = flow(state), b = sabhah(state), c = voice();
  return (
    <div dir="rtl" className="h-full flex flex-col gap-3 bg-white text-[#222] rounded-[3px] p-4 overflow-hidden" data-zoom-skip="">
      <div className="text-center">
        <div className="text-[13px] text-[#666]">تكرار اليوم</div>
        <b className="text-5xl tabular-nums">{ar(total(a) + total(b) + total(c))}</b>
      </div>
      <Trees state={state} />
      <div className="flex-1 min-h-0 flex flex-wrap gap-3">
        <Source title="ذكر فلو" rows={a} />
        <Source title="المسبحة العادية" rows={b} />
        <Source title="المسبحة الصوتية" rows={c} />
      </div>
    </div>
  );
};
