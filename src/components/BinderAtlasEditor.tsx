import { useEffect, useRef, useState } from 'react';
import {
  BINDER_REGION_SELECT, binderColorUrl, binderMaskUrl, binderRegionDefaults, binderRegions, type BinderRegionLook,
} from '../scene/BinderAtlas';
import { readParts, useParts, writeParts } from '../utils/partsStore';

const channels = [
  ['roughness', 'الخشونة', 1],
  ['metalness', 'المعدنية', 1],
  ['relief', 'قوة التضاريس', 2],
] as const;

export function BinderAtlasEditor() {
  const [region, setRegion] = useState(0);
  const details = useRef<HTMLDetailsElement>(null);
  const mask = useRef<CanvasRenderingContext2D | null>(null);
  const highlight = useRef<HTMLCanvasElement>(null);
  const [maskReady, setMaskReady] = useState(false);
  const parts = useParts();
  const look = { ...binderRegionDefaults, ...parts.binderLooks?.[region] };

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx?.drawImage(image, 0, 0);
      mask.current = ctx;
      setMaskReady(ctx !== null);
    };
    image.src = binderMaskUrl;
    const select = (event: Event) => {
      const index: unknown = (event as CustomEvent).detail;
      if (typeof index !== 'number' || !binderRegions[index]) return;
      setRegion(index);
      if (details.current) details.current.open = true;
    };
    window.addEventListener(BINDER_REGION_SELECT, select);
    return () => {
      image.onload = null;
      window.removeEventListener(BINDER_REGION_SELECT, select);
    };
  }, []);

  useEffect(() => {
    const source = mask.current;
    const target = highlight.current;
    if (!maskReady || !source || !target) return;
    target.width = source.canvas.width;
    target.height = source.canvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    const input = source.getImageData(0, 0, target.width, target.height);
    const output = ctx.createImageData(target.width, target.height);
    for (let i = 0; i < input.data.length; i += 4) {
      if (input.data[i] === region + 1) output.data.set([46, 242, 181, 125], i);
    }
    ctx.putImageData(output, 0, 0);
  }, [maskReady, region]);

  function patch(value: BinderRegionLook) {
    const current = readParts().binderLooks;
    writeParts({ binderLooks: { ...current, [region]: { ...current?.[region], ...value } } });
  }

  return <details ref={details} className="rounded-lg border p-2">
    <summary className="cursor-pointer text-sm font-semibold">خامة مجسّم الـBinder</summary>
    <div className="mt-2 grid gap-2 text-xs">
      <button type="button" aria-label="إغلاق محرر الخامة" className="sticky top-0 z-10 ms-auto flex h-7 w-7 items-center justify-center rounded-md text-lg" onClick={()=>{if(details.current)details.current.open=false}}>×</button>
      <div className="relative w-full max-w-72">
      <img src={binderColorUrl} alt="أطلس خامة الدفتر. انقري على المنطقة أو اختاريها من القائمة."
        className="aspect-square w-full max-w-72 cursor-crosshair rounded object-contain"
        onClick={event => {
          const ctx = mask.current;
          if (!ctx) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          const x = Math.floor((event.clientX - bounds.left) / bounds.width * ctx.canvas.width);
          const y = Math.floor((event.clientY - bounds.top) / bounds.height * ctx.canvas.height);
          if (x < 0 || y < 0 || x >= ctx.canvas.width || y >= ctx.canvas.height) return;
          const index = ctx.getImageData(x, y, 1, 1).data[0] - 1;
          if (binderRegions[index]) setRegion(index);
        }} />
      <canvas ref={highlight} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      </div>
      <label className="flex items-center justify-between gap-2">منطقة الخامة
        <select aria-label="منطقة خامة الدفتر" value={region} onChange={event => setRegion(Number(event.target.value))}>
          {binderRegions.map((item, index) => <option key={item.start} value={index}>{item.label}</option>)}
        </select>
      </label>
      <label className="flex items-center justify-between gap-2">تلوين
        <input type="color" value={look.tint} onChange={event => patch({ tint: event.target.value })} />
      </label>
      {channels.map(([key, label, max]) => <label key={key} className="flex items-center justify-between gap-2">
        {label}<input type="range" min={0} max={max} step={.01} value={look[key]}
          onChange={event => patch({ [key]: Number(event.target.value) })} />
      </label>)}
      <button type="button" className="self-start rounded border px-2 py-1" onClick={() => {
        const next = { ...readParts().binderLooks };
        delete next[region];
        writeParts({ binderLooks: next });
      }}>استعادة الخامة الأصلية لهذه المنطقة</button>
    </div>
  </details>;
}
