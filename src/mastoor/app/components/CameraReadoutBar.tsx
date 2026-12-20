import React, { useEffect, useRef, useState } from 'react';
import type { CameraReadout, CameraStation } from './Sahifa3DCanvas';

// مربع رقمي: يعرض القيمة الحية، ويحرَّر بالكتابة أو بسهمي فوق/تحت (Shift ×10، Alt ×0.1)
const NumField: React.FC<{
  label: string;
  title: string;
  value: number;
  step: number;
  decimals: number;
  onCommit: (v: number) => void;
}> = ({ label, title, value, step, decimals, onCommit }) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraftState] = useState('');
  // القيمة الحالية في مرجع حتى تتراكم ضغطات السهم السريعة بدقة
  const draftRef = useRef('');
  const setDraft = (v: string) => {
    draftRef.current = v;
    setDraftState(v);
  };
  const shown = value.toFixed(decimals);

  useEffect(() => {
    if (!focused) setDraft(shown);
  }, [shown, focused]);

  const commitText = (text: string) => {
    const v = parseFloat(text.replace(',', '.'));
    if (Number.isFinite(v)) onCommit(v);
  };

  return (
    <label className="flex flex-col items-center leading-none" title={title}>
      <span className="text-[9px] opacity-60 mb-0.5">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        dir="ltr"
        value={focused ? draft : shown}
        onFocus={(e) => {
          setFocused(true);
          setDraft(shown);
          e.currentTarget.select();
        }}
        onBlur={() => {
          commitText(draftRef.current);
          setFocused(false);
        }}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
            const base = parseFloat(draftRef.current);
            const cur = Number.isFinite(base) ? base : value;
            const next = cur + (e.key === 'ArrowUp' ? 1 : -1) * step * mult;
            const txt = next.toFixed(decimals);
            setDraft(txt);
            onCommit(parseFloat(txt));
          } else if (e.key === 'Enter') {
            commitText(draftRef.current);
            e.currentTarget.blur();
          } else {
            e.stopPropagation();
          }
        }}
        className="w-[46px] h-6 px-1 text-[11px] text-center tabular-nums bg-black/25 rounded-[3px] outline-none focus:bg-black/45"
      />
    </label>
  );
};

export const CameraReadoutBar: React.FC<{
  cam: CameraReadout | null;
  onSet: (patch: Partial<CameraReadout>) => void;
  stations: CameraStation[];
  onSaveStation: () => void;
  onGoStation: (st: CameraStation) => void;
  btnClass: string;
  vertical?: boolean;
}> = ({ cam, onSet, stations, onSaveStation, onGoStation, btnClass, vertical }) => {
  if (!cam) return null;
  const setPos = (i: number, v: number) => {
    const pos = [...cam.pos] as [number, number, number];
    pos[i] = v;
    onSet({ pos });
  };
  const setRot = (i: number, v: number) => {
    const rot = [...cam.rot] as [number, number, number];
    rot[i] = v;
    onSet({ rot });
  };
  return (
    <div className={vertical ? 'flex flex-col items-stretch gap-1.5' : 'flex items-end gap-1.5'} role="group" aria-label="بيانات الكاميرا">
      <NumField label="القرب" title="مدى القرب من نقطة النظر" value={cam.dist} step={0.05} decimals={2} onCommit={(v) => onSet({ dist: v })} />
      <span className="w-1" />
      <NumField label="X" title="موضع الكاميرا X" value={cam.pos[0]} step={0.05} decimals={2} onCommit={(v) => setPos(0, v)} />
      <NumField label="Y" title="موضع الكاميرا Y" value={cam.pos[1]} step={0.05} decimals={2} onCommit={(v) => setPos(1, v)} />
      <NumField label="Z" title="موضع الكاميرا Z" value={cam.pos[2]} step={0.05} decimals={2} onCommit={(v) => setPos(2, v)} />
      <span className="w-1" />
      <NumField label="زاوية X" title="رفع وخفض النظر (درجة)" value={cam.rot[0]} step={1} decimals={1} onCommit={(v) => setRot(0, v)} />
      <button
        type="button"
        onClick={() => onSet({ rot: [cam.rot[0], 0, 0] })}
        title="تصفير زاويتي Y وZ"
        className={`h-8 px-2 text-[11px] whitespace-nowrap cursor-pointer ${btnClass}`}
      >
        تصفير Y وZ
      </button>
      <span className="w-1" />
      <button
        type="button"
        onClick={onSaveStation}
        title="حفظ موضع الكاميرا الحالي كمحطة"
        className={`h-8 px-2 text-[11px] whitespace-nowrap cursor-pointer ${btnClass}`}
      >
        حفظ المحطة
      </button>
      <div
        className={vertical ? 'flex flex-wrap items-center gap-1 px-1 py-1 bg-black/20 rounded-[3px]' : 'flex items-center gap-1 max-w-[180px] overflow-x-auto h-8 px-1 bg-black/20 rounded-[3px]'}
        aria-label="المحطات المحفوظة"
      >
        {stations.length === 0 ? (
          <span className="text-[10px] opacity-50 px-1 whitespace-nowrap">لا محطات</span>
        ) : (
          stations.map((st, i) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onGoStation(st)}
              title={st.name}
              className="shrink-0 w-6 h-6 rounded-full text-[10px] tabular-nums bg-white/10 hover:bg-white/25 cursor-pointer"
            >
              {i + 1}
            </button>
          ))
        )}
      </div>
    </div>
  );
};
