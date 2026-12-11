import { Lock, Unlock } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { deskLensRange } from '../scene/CameraManager';
import type { CameraAxis, CameraField, CameraTransform } from '../scene/SceneManager';

const axes = [
  { key: 'z', color: '#8fcaff' },
  { key: 'y', color: '#93dfa0' },
  { key: 'x', color: '#ff9f98' },
] as const;
const fields = ['position', 'rotation'] as const;
const display = (value: number) => String(Number(value.toFixed(2)));

function parseNumber(input: string) {
  const normalized = input.trim().replace(/[٠-٩۰-۹]/g, digit =>
    String(digit.charCodeAt(0) - (digit.charCodeAt(0) >= 0x6f0 ? 0x6f0 : 0x660)),
  ).replace(/[٫,]/g, '.').replace(/−/g, '-');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function CameraInput({ value, name, inputMode = 'text', onCommit }: { value: number; name: string; inputMode?: 'text' | 'decimal'; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancel = useRef(false);
  return <input
    type="text" inputMode={inputMode} autoComplete="off" spellCheck={false}
    aria-label={name} value={draft ?? display(value)}
    className="min-w-0 rounded-md border border-[#ab9178]/70 bg-[#372b23] px-3 py-1 text-center font-mono text-xs text-[#fff1da] focus-visible:outline-2 focus-visible:outline-current"
    onFocus={event => event.currentTarget.select()}
    onChange={event => setDraft(event.currentTarget.value)}
    onBlur={event => {
      if (!cancel.current && draft !== null) {
        const next = parseNumber(event.currentTarget.value);
        if (next !== null) onCommit(next);
      }
      cancel.current = false;
      setDraft(null);
    }}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancel.current = event.key === 'Escape';
        event.currentTarget.blur();
      }
    }}
  />;
}

export function DeskCameraFields({ read, onChange, unit, embedded = false, locks=[], onToggleLock }: {
  read: () => CameraTransform;
  onChange: (field: CameraField, axis: CameraAxis, value: number) => void;
  unit: string;
  embedded?: boolean;
  locks?: readonly string[];
  onToggleLock?: (key:string)=>void;
}) {
  const reader = useRef(read);
  reader.current = read;
  const [pose, setPose] = useState(read);
  const refresh = () => setPose(previous => {
    const next = reader.current();
    return fields.every(field => axes.every(({ key }) => display(next[field][key]) === display(previous[field][key]))) ? previous : next;
  });

  useEffect(() => {
    let timer: number | undefined;
    const syncVisibility = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
      if (!document.hidden) { refresh(); timer = window.setInterval(refresh, 100); }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => { if (timer !== undefined) window.clearInterval(timer); document.removeEventListener('visibilitychange', syncVisibility); };
  }, []);

  return (
    <div data-sahifa-dial="" dir="ltr" role="group" aria-label="إحداثيات الكاميرا"
      className={`pointer-events-auto grid max-w-[calc(100%-24px)] grid-cols-[auto_minmax(4.25rem,5.5rem)_minmax(4.25rem,5.5rem)] items-center gap-0.5 p-1 text-[#fff1da] ${embedded
        ? 'max-w-full'
        : 'absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))] z-[16] rounded-lg border border-[#a48768]/60 bg-[#211913]/95 sm:left-[max(56px,env(safe-area-inset-left))]'}`}
      onPointerDown={event => event.stopPropagation()}
    >
      <span aria-hidden="true" />
      <span dir="rtl" className="text-center text-[10px]">الموضع ({unit})</span>
      <span dir="rtl" className="text-center text-[10px]">الدوران (°)</span>
      {axes.map(({ key, color }) => (
        <div key={key} className="contents" style={{ color }}>
          <span className="px-1 text-center font-mono text-sm">{embedded && key === 'z' ? 'H' : key.toUpperCase()}</span>
          {fields.map(field => (
            <Fragment key={field}><div className="relative grid"><CameraInput value={pose[field][key]}
              name={`${field === 'position' ? 'موضع' : 'دوران'} ${embedded && key === 'z' ? 'H' : key.toUpperCase()}`}
              onCommit={value => {
                if(!locks.includes(`${field}.${key}`))onChange(field, key, value);
                refresh();
              }}
            />{onToggleLock&&<button type="button" className="absolute bottom-0 right-0 rounded p-0.5 bg-[#372b23]" aria-label={`${locks.includes(`${field}.${key}`)?'فتح':'قفل'} ${field} ${key}`} aria-pressed={locks.includes(`${field}.${key}`)} onClick={()=>onToggleLock(`${field}.${key}`)}>{locks.includes(`${field}.${key}`)?<Lock size={12}/>:<Unlock size={12}/>}</button>}</div></Fragment>
          ))}
        </div>
      ))}
    </div>
  );
}

export function DeskLensField({ read, manual, onChange, locked=false, onToggleLock }: {
  read: () => number;
  manual: number | null;
  locked?: boolean;
  onToggleLock?: ()=>void;
  onChange: (value: number | null) => void;
}) {
  const reader = useRef(read);
  reader.current = read;
  const [effective, setEffective] = useState(read);
  useEffect(() => {
    if (manual !== null) return;
    const refresh = () => setEffective(reader.current());
    let timer: number | undefined;
    const syncVisibility = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
      if (!document.hidden) { refresh(); timer = window.setInterval(refresh, 100); }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => { if (timer !== undefined) window.clearInterval(timer); document.removeEventListener('visibilitychange', syncVisibility); };
  }, [manual]);

  return (
    <fieldset className="grid gap-0.5 rounded-lg border border-[#a48768]/50 p-1">
      <legend className="px-1">البعد البؤري (مم)</legend>
      <div dir="ltr" className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <CameraInput inputMode="decimal" name="البعد البؤري (مم)" value={manual ?? effective} onCommit={value => {if(!locked)onChange(value)}} />
        <button type="button" aria-pressed={manual === null} disabled={locked} onClick={() => onChange(null)}>تلقائي</button>
      </div>
      {onToggleLock&&<button type="button" className="justify-self-end" aria-label="قفل البعد البؤري" aria-pressed={locked} onClick={onToggleLock}>{locked?<Lock size={13}/>:<Unlock size={13}/>}</button>}
      <small className="text-[#e6ceb0]">من {deskLensRange.min} إلى {deskLensRange.max} مم</small>
    </fieldset>
  );
}
