import React, { useEffect, useRef, useState } from 'react';
import { onLoadProgress, trackPromise } from '../scene/loadProgress';

// صفحة التحميل: نسبة مئوية وخط تقدّم عادي إلى أن تكتمل كل عناصر المشهد
export const SceneLoadingOverlay: React.FC<{ background: string }> = ({ background }) => {
  const [pct, setPct] = useState(0);
  const [complete, setComplete] = useState(false);
  const [gone, setGone] = useState(false);
  const shownRef = useRef(0);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      trackPromise(document.fonts.ready);
    }
    let settleTimer = 0;
    const off = onLoadProgress((done, total) => {
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = 0;
      }
      const raw = total > 0 ? Math.floor((done / total) * 100) : 0;
      // لا ترجع النسبة للخلف عند ظهور مهام جديدة، ولا تصل 100 قبل الاكتمال الفعلي
      shownRef.current = Math.max(shownRef.current, Math.min(99, raw));
      setPct(shownRef.current);
      if (total > 0 && done >= total) {
        settleTimer = window.setTimeout(() => {
          setPct(100);
          setComplete(true);
        }, 250);
      }
    });
    return () => {
      off();
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, []);

  useEffect(() => {
    if (!complete) return;
    const t = window.setTimeout(() => setGone(true), 450);
    return () => clearTimeout(t);
  }, [complete]);

  if (gone) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 transition-opacity duration-[400ms]"
      style={{ background, opacity: complete ? 0 : 1, pointerEvents: complete ? 'none' : 'auto' }}
      dir="rtl"
    >
      <div
        className="tabular-nums text-[#ECE7DC] text-2xl"
        style={{ fontFamily: 'system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif', fontWeight: 400 }}
      >
        {pct}%
      </div>
      <div className="w-56 h-[2px] bg-[#ECE7DC]/15 overflow-hidden">
        <div
          className="h-full bg-[#ECE7DC] transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
