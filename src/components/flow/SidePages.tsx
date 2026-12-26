/**
 * لمى: البطاقة لا يزيد طولها على عرضها. النص الأطول من صفحة يُمرَّر للأسفل،
 * وما يملأ صفحتين فأكثر ينقسم صفحات تُقلَّب جانبيًا (سحب أو سهمان).
 */
import React, { useLayoutEffect, useRef, useState } from 'react';

const GAP = 24;
/** ما تأخذه البطاقة حول النص: اللسان والأزرار وشريط الصفحات */
const CHROME = 100;

export const SidePages: React.FC<{ lineHeight: number; children: React.ReactNode }> = ({ lineHeight, children }) => {
  const box = useRef<HTMLDivElement>(null);
  const full = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, scroll: 0 });
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const startX = useRef<number | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !full.current) return;
      // offsetWidth لا يتأثر بتكبير اللوحة
      const w = box.current.offsetWidth;
      const h = Math.max(3, Math.floor((w - CHROME) / lineHeight)) * lineHeight;
      const tall = full.current.offsetHeight;
      setSize({ w, h: tall >= 2 * h ? h : 0, scroll: tall > h + 2 && tall < 2 * h ? h : 0 });
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (box.current) watch.observe(box.current);
    if (full.current) watch.observe(full.current);
    return () => watch.disconnect();
  }, [lineHeight]);

  useLayoutEffect(() => {
    const n = size.h && flow.current ? Math.max(1, Math.round((flow.current.scrollWidth + GAP) / (size.w + GAP))) : 1;
    setPages(n);
    setPage((p) => Math.min(p, n - 1));
  }, [size, children]);

  const go = (step: number) => setPage((p) => Math.max(0, Math.min(pages - 1, p + step)));
  const paged = size.h > 0;

  return (
    <div ref={box} className="relative w-full min-w-0">
      <div ref={full} aria-hidden="true" className="invisible absolute inset-x-0 top-0 pointer-events-none select-none">{children}</div>
      <div
        data-flow-scroll={paged || size.scroll ? 'true' : undefined}
        className={`relative ${size.scroll ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'}`}
        style={paged ? { height: size.h, touchAction: 'pan-y' } : size.scroll ? { maxHeight: size.scroll } : undefined}
        onPointerDown={paged ? (e) => { e.stopPropagation(); startX.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }
          : size.scroll ? (e) => e.stopPropagation() : undefined}
        onPointerUp={paged ? (e) => {
          if (startX.current === null) return;
          const moved = e.clientX - startX.current;
          startX.current = null;
          // النص عربي: الصفحة التالية على اليسار، فتُسحب إلى اليمين
          if (Math.abs(moved) > 24) go(moved > 0 ? 1 : -1);
        } : undefined}
      >
        <div
          ref={flow}
          dir="rtl"
          style={paged ? { height: size.h, columnWidth: size.w, columnGap: GAP, columnFill: 'auto', transform: `translateX(${page * (size.w + GAP)}px)`, transition: 'transform .25s ease' } : undefined}
        >
          {children}
        </div>
      </div>
      {paged && pages > 1 && (
        <div dir="rtl" data-flow-scroll="true" onPointerDown={(e) => e.stopPropagation()} className="h-5 flex items-center justify-center gap-3 text-[11px] font-sans tabular-nums text-[#6E6A63] dark:text-[#B8B0A2]">
          <button type="button" aria-label="الصفحة السابقة" disabled={page === 0} onClick={() => go(-1)} className="w-6 h-5 cursor-pointer disabled:opacity-25">›</button>
          <span>{page + 1} / {pages}</span>
          <button type="button" aria-label="الصفحة التالية" disabled={page === pages - 1} onClick={() => go(1)} className="w-6 h-5 cursor-pointer disabled:opacity-25">‹</button>
        </div>
      )}
    </div>
  );
};
