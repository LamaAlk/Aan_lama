import { useEffect, useState } from 'react';
import type { StudioLightingId } from '../scene/StudioLighting';
import type { WindowLightSettings, WindowSkyId } from '../scene/WindowDaylight';
import type { StudioBeam, StudioLampId } from '../scene/StudioBeam';
import type { BinderRegionLook } from '../scene/BinderAtlas';
import type { ScreenMargins } from './screenFrame';
import { materialById, materialTile, type LibraryMaterial } from './materialLibrary';
import tableWoodHeight from '../assets/textures/table-warm-oak-height.webp';
import tableWood from '../assets/textures/table-warm-oak.webp';

/**
 * The named parts of the scene, and their single look. One store, one generated stylesheet:
 * nothing else in the code may paint these parts.
 */
export type PartKey =
  | 'notebook-cover'
  | 'notebook-paper'
  | 'notebook-binding'
  | 'calendar-paper'
  | 'calendar-leather'
  | 'whiteboard'
  | 'board-frame'
  | 'pins'
  | 'notes'
  | 'table'
  | 'wall';

export interface PartDef {
  key: PartKey;
  label: string;
  def: string;
  /** where the part is painted; empty = colour only (used as a default by the code) */
  sel: string;
  /** the part can take a picture, texture and shadow (else colour only) */
  surface: boolean;
  /** this part's space is set by screen margins */
  frame?: 'calendar' | 'timeline' | 'books' | 'notebook';
  view: 'top' | 'front';
  /** the library material it wears until one is chosen (see materialLibrary) */
  defMat?: string;
}

export const PARTS: PartDef[] = [
  { key: 'notebook-cover', label: 'غلاف الدفتر', def: '#1F6FE0', sel: '.cover-flat, .closed-book-page-edge, .front-cover', surface: true, frame: 'notebook', view: 'top' },
  { key: 'notebook-paper', label: 'ورق الدفتر', def: '#F8EFD9', sel: '[data-part="notebook-paper"], .paper-flat, .book-paper-block-left, .book-paper-block-right, .page-stack-left, .page-stack-right', surface: true, frame: 'notebook', view: 'top', defMat: 'paper-fine' },
  { key: 'notebook-binding', label: 'تجليدة الدفتر', def: '#E02020', sel: '[data-part="notebook-binding"], .stitched-leather-spine, .book-spine-valley-cradle', surface: true, frame: 'notebook', view: 'top' },
  { key: 'calendar-paper', label: 'ورق التقويم', def: '#F4EFE4', sel: '.calendar-backdrop-panel', surface: true, frame: 'calendar', view: 'top', defMat: 'paper-smooth' },
  { key: 'calendar-leather', label: 'جلد التقويم', def: '#8A3FD1', sel: '[data-part="calendar-leather"]', surface: true, frame: 'calendar', view: 'top' },
  { key: 'whiteboard', label: 'السبورة', def: '#00C2B8', sel: '[data-part="whiteboard"]', surface: true, view: 'front' },
  { key: 'board-frame', label: 'اطار السبورة', def: '#3A2A1C', sel: '[data-part="board-frame"]', surface: true, view: 'front', defMat: 'carved-dark' },
  { key: 'pins', label: 'الوان الدبابيس', def: '#B23A2E', sel: '', surface: false, view: 'front' },
  { key: 'notes', label: 'الملاحظات', def: '#E2E0DC', sel: '', surface: false, view: 'front' },
  { key: 'table', label: 'الطاولة', def: '#78634D', sel: '[data-part="table"]', surface: true, view: 'top' },
  { key: 'wall', label: 'الجدر', def: '#2FB34A', sel: '[data-part="wall"]', surface: true, view: 'front', defMat: 'plaster-warm' },
];

/** `parent`: the part the others in the group belong to (drawn nested under it); none = separate parts. */
export const PART_GROUPS: Array<{ label: string; tone: 'dark' | 'light' | 'blue'; keys: PartKey[]; parent?: PartKey }> = [
  { label: 'الدفتر', tone: 'dark', keys: ['notebook-cover', 'notebook-paper', 'notebook-binding'], parent: 'notebook-cover' },
  { label: 'التقويم', tone: 'light', keys: ['calendar-paper', 'calendar-leather'], parent: 'calendar-leather' },
  { label: 'السبورة', tone: 'dark', keys: ['whiteboard', 'board-frame', 'pins', 'notes'], parent: 'whiteboard' },
  { label: 'الغرفة', tone: 'blue', keys: ['table', 'wall'] },
];

export interface PartShadow {
  opacity: number; // 0..100
  size: number; // spread px
  blur: number;
  x: number;
  y: number;
  color: string;
}

export interface PartLook {
  /** a library material (id), or 'none' to wear only the colour; unset = the part's default material */
  mat?: string;
  /** a picture as the surface (data URL); it covers the material */
  img?: string;
  /** picture size in % of the part (smaller = more repeats) */
  scale?: number;
  textureResolution?: number;
  saturation?: number;
  contrast?: number;
  brightness?: number;
  repeatPattern?: { angle?: number; turn?: number; flipX?: boolean; flipY?: boolean; mirror?: boolean; overlap?: number; taper?: number; offset?: number };
  /** a texture read as shading, multiplied over the colour/picture */
  bump?: string;
  /** relief layer (normal map id from READY relief maps) that a ready cover brought with it */
  relief?: string;
  reliefDepth?: number;
  sheen?: number;
  rough?: number; // 0..100 grain
  sharp?: number; // 50..150 (contrast %)
  vignette?: number; // 0..80 px of darkened edges
  shadow?: PartShadow;
  cornerType?: 'sharp' | 'round' | 'bevel';
  frameWidth?: number;
  frameHeight?: number;
  frameThickness?: number;
  boardDepth?: number;
  radius?: number; // soft corners, px
}

export interface PartsState {
  studioLighting?: StudioLightingId | 'custom' | WindowSkyId;
  customStudioSky?: { id: string; name: string };
  studioBeams?: Partial<Record<StudioLampId, StudioBeam>>;
  studioBackground?: boolean;
  studioLightColor?: string;
  studioExposure?: number;
  studioSkyOpacity?: number;
  supplementalLighting?: boolean;
  windowLight?: Partial<WindowLightSettings>;
  lampOverrides?: Partial<Record<'board'|'floor'|'desk',boolean>>;
  binderLooks?: Record<number, BinderRegionLook>;
  colors: Record<string, string>;
  looks?: Record<string, PartLook>;
  frames?: { calendar?: ScreenMargins; timeline?: ScreenMargins; books?: ScreenMargins; notebook?: ScreenMargins };
  wallGapVh?: number;
  /** @deprecated kept so earlier saves still load */
  booksFrame?: ScreenMargins;
  showFrames?: boolean;
}

/** Defaults beyond the material itself (the material comes from each part's `defMat`). */
export const DEFAULT_PART_LOOKS: Partial<Record<PartKey, PartLook>> = {
  wall: { vignette: 12 },
  table: { img: tableWood, bump: tableWoodHeight, reliefDepth: 26, scale: 56, repeatPattern: { overlap: 18 } },
};

// Retired defaults are never recovered from old bundle paths. Current oak maps remain untouched.
const retiredDefaultNames=new Set(['felt-dark','felt-light','cork','fibre-1','fibre-2','felt-dark-shade','felt-light-shade','cork-shade','fibre-1-shade','fibre-2-shade']);
const bundledLookImages:Record<string,string>={'table-warm-oak':tableWood,'table-warm-oak-height':tableWoodHeight};
function savedBundleName(value?:string){return value&&!/^(data:|blob:|https?:)/i.test(value)?value.match(/(?:^|\/)assets\/([^/]+)-[A-Za-z0-9_-]{8}\.webp(?:[?#].*)?$/)?.[1]:undefined}
function recoverBundledLookImage(value?:string):string|undefined{const name=savedBundleName(value);if(name&&retiredDefaultNames.has(name))return undefined;return name&&bundledLookImages[name]?bundledLookImages[name]:value}
const dropOldDefaults=(looks:Record<string,PartLook>={})=>{
 const out:Record<string,PartLook>={};
 for(const [key,saved] of Object.entries(looks))out[key]=saved&&{...saved,img:recoverBundledLookImage(saved.img),bump:recoverBundledLookImage(saved.bump)};
 return out;
};

export const BOOKS_FRAME_DEFAULT: ScreenMargins = { t: 6, r: 4, b: 6, l: 4 };
export const CALENDAR_FRAME_DEFAULT: ScreenMargins = { t: 10, r: 15, b: 20, l: 35 };
export const TIMELINE_FRAME_DEFAULT: ScreenMargins = { t: 15, r: 1.5, b: 4, l: 80 };
/** The open notebook (both pages): the area it may fill; it keeps its page shape inside it. */
export const NOTEBOOK_FRAME_DEFAULT: ScreenMargins = { t: 24, r: 20, b: 2, l: 24 };

const KEY = 'raqim_parts_v1';
const EVT = 'raqim-parts-change';

let cache: PartsState | null = null;
/** The room's lighting is fixed (Lama, Dec 2026): the light of her screenshot of 8 Dec — the golden window sky at
 *  111 % with its sky fully behind, and the board, floor and desk lamps on. Saved or written values are overridden. */
export const FIXED_LIGHTING: Partial<PartsState> = {
  studioLighting: 'window-golden', customStudioSky: undefined, studioBeams: {}, studioBackground: true,
  studioLightColor: undefined, studioExposure: 111, studioSkyOpacity: 100, windowLight: undefined,
  lampOverrides: { board: true, desk: true, floor: true }, supplementalLighting: undefined,
};
export const readParts = (): PartsState => {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as PartsState) : { colors: {}, looks: { ...DEFAULT_PART_LOOKS } };
  } catch {
    cache = { colors: {}, looks: { ...DEFAULT_PART_LOOKS } };
  }
  if (!cache.colors) cache.colors = {};
  cache.looks = {
    ...DEFAULT_PART_LOOKS,
    ...dropOldDefaults(cache.looks),
  };
  if (cache.booksFrame && !cache.frames?.books) cache.frames = { ...cache.frames, books: cache.booksFrame };
  Object.assign(cache, FIXED_LIGHTING);
  return cache;
};

export const partColor = (k: PartKey, s: PartsState = readParts()) => s.colors[k] || PARTS.find((p) => p.key === k)!.def;

const grain = (amt: number) =>
  `url("data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${(amt / 100).toFixed(2)} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`,
  )}")`;

const hexA = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
};

// ── material tiles: drawn in the background one at a time (high resolution takes a moment), kept as blob URLs ──
const tileUrls = new Map<string, string>();
const tileQueue = new Set<string>();
let tileTimer = 0;
const drawNextTile = () => {
  tileTimer = 0;
  const id = tileQueue.values().next().value as string | undefined;
  if (!id) return;
  tileQueue.delete(id);
  const mat = materialById(id);
  if (mat) {
    const data = materialTile(mat);
    void fetch(data)
      .then((r) => r.blob())
      .then((b) => {
        tileUrls.set(id, URL.createObjectURL(b));
        applyParts();
      })
      .catch(() => {
        tileUrls.set(id, data);
        applyParts();
      });
  }
  if (tileQueue.size) tileTimer = window.setTimeout(drawNextTile, 30);
};
/** The material's tile URL if drawn; otherwise it is queued and the sheet is rebuilt once it is ready. */
const tileOf = (mat: LibraryMaterial): string | undefined => {
  const hit = tileUrls.get(mat.id);
  if (hit) return hit;
  if (typeof window !== 'undefined') {
    tileQueue.add(mat.id);
    if (!tileTimer) tileTimer = window.setTimeout(drawNextTile, 30);
  }
  return undefined;
};

/** The material a part wears now: its chosen one, else its default; none when a picture covers it. */
export const partMaterial = (k: PartKey, s: PartsState = readParts()): LibraryMaterial | undefined => {
  const L = s.looks?.[k];
  if (L?.img || L?.mat === 'none') return undefined;
  return L?.mat ? materialById(L.mat) : undefined;
};


/** Derived repeat tiles; original images remain untouched. The same layout is used for shading maps. */
const repeatCache = new Map<string, string>();
const repeatPending = new Set<string>();
/** Encode off the main thread (toBlob) and hand out a blob: URL. toDataURL encoded a 4096-px
 *  table tile synchronously and froze the start of RAQIM for ~2 s on Lama's laptop. */
const encodeTile = (canvas: HTMLCanvasElement, type: string, quality: number | undefined, done: (url: string) => void) => {
  try { canvas.toBlob(blob => done(blob ? URL.createObjectURL(blob) : canvas.toDataURL(type, quality)), type, quality); }
  catch { done(canvas.toDataURL(type, quality)); }
};
export const repeatTile = (source: string, pattern: PartLook['repeatPattern'], resolution?: number, tone?: Pick<PartLook,'saturation'|'contrast'|'brightness'>, preserveAspect = false): { url: string; factor: number } => {
  const patterned = !!pattern && Object.values(pattern).some(Boolean);
  const filter = `saturate(${tone?.saturation??100}%) contrast(${tone?.contrast??100}%) brightness(${tone?.brightness??100}%)`;
  const adjusted = [tone?.saturation,tone?.contrast,tone?.brightness].some(v=>v!==undefined&&v!==100);
  if (!patterned && !resolution && !adjusted) return { url: source, factor: 1 };
  pattern = pattern || {};
  const key = JSON.stringify([source, pattern, resolution, filter, preserveAspect]);
  const hit = repeatCache.get(key);
  if (hit) return { url: hit, factor: patterned ? 2 : 1 };
  if (!repeatPending.has(key)) {
    repeatPending.add(key);
    const image = new Image();
    image.onload = () => {
      try {
        const defaultLimit = preserveAspect ? 1024 : 4096;
        const n = resolution ? Math.min(4096, Math.max(256, resolution)) : Math.min(defaultLimit, Math.max(image.naturalWidth, image.naturalHeight));
        if (!patterned) {
          const canvas = document.createElement('canvas');
          const ratio = n / Math.max(image.naturalWidth, image.naturalHeight);
          canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio)); canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
          const context=canvas.getContext('2d')!; context.filter=filter; context.drawImage(image, 0, 0, canvas.width, canvas.height);
          encodeTile(canvas, 'image/png', undefined, url => {
            if (repeatCache.size >= 24) repeatCache.delete(repeatCache.keys().next().value!);
            repeatCache.set(key, url); repeatPending.delete(key); applyParts(); window.dispatchEvent(new Event('raqim-repeat-tile-ready'));
          });
          return;
        }
        const period = n * 2;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = period;
        const ctx = canvas.getContext('2d')!;
        const tile = document.createElement('canvas');
        tile.width = tile.height = n * 2;
        const t = tile.getContext('2d')!;
        const overlap = Math.max(0, Math.min(.45, (pattern.overlap || 0) / 100));
        const taper = Math.max(0, Math.min(.6, (pattern.taper || 0) / 100));
        const angle = (pattern.angle || 0) * Math.PI / 180;
        for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
          const parity = (row + col) % 2;
          t.clearRect(0, 0, n * 2, n * 2);
          t.save();
          t.filter=filter;
          t.translate(n, n);
          t.rotate(angle + parity * (pattern.turn || 0) * Math.PI / 180);
          t.scale((pattern.flipX ? -1 : 1) * (pattern.mirror && col ? -1 : 1), (pattern.flipY ? -1 : 1) * (pattern.mirror && row ? -1 : 1));
          const size = n * (1 + overlap) * (1 - parity * taper);
          // Cover the cell even when the source motif is rotated or reduced.
          const cover = Math.max(size, n * (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))));
          t.drawImage(image, -cover / 2, -cover / 2, cover, cover);
          if (taper) {
            const small = Math.max(1, size);
            t.drawImage(image, -small / 2, -small / 2, small, small);
          }
          t.restore();
          const extent = n * (1 + overlap);
          if (overlap) {
            t.globalCompositeOperation = 'destination-in';
            for (const horizontal of [true, false]) {
              const start = n - extent / 2, end = n + extent / 2;
              const g = horizontal ? t.createLinearGradient(start, 0, end, 0) : t.createLinearGradient(0, start, 0, end);
              g.addColorStop(0, 'transparent'); g.addColorStop(overlap / 2, 'black');
              g.addColorStop(1 - overlap / 2, 'black'); g.addColorStop(1, 'transparent');
              t.fillStyle = g; t.fillRect(0, 0, n * 2, n * 2);
            }
            t.globalCompositeOperation = 'source-over';
          }
          const x = col * n + n / 2 + row * n * (pattern.offset || 0) / 100;
          const y = row * n + n / 2;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
            ctx.drawImage(tile, x - n + dx * period, y - n + dy * period);
        }
        let atlas = canvas;
        if (preserveAspect && image.naturalWidth !== image.naturalHeight) {
          atlas = document.createElement('canvas');
          const scale = period / Math.max(image.naturalWidth, image.naturalHeight);
          atlas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          atlas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          atlas.getContext('2d')!.drawImage(canvas, 0, 0, atlas.width, atlas.height);
        }
        const webp = preserveAspect && !!tone;
        encodeTile(atlas, webp ? 'image/webp' : 'image/png', webp ? .88 : undefined, url => {
          if (repeatCache.size >= 24) repeatCache.delete(repeatCache.keys().next().value!);
          repeatCache.set(key, url); repeatPending.delete(key);
          applyParts();
          window.dispatchEvent(new Event('raqim-repeat-tile-ready'));
        });
      } catch { repeatPending.delete(key); }
    };
    image.onerror = () => repeatPending.delete(key);
    image.src = source;
  }
  return { url: source, factor: 1 };
};

const reliefCache = new Map<string,string>();
const reliefPending = new Set<string>();
function reliefTile(source:string, depth:number):string|undefined {
 const key=source+'|'+depth; if(reliefCache.has(key))return reliefCache.get(key);
 if(reliefPending.has(key))return; reliefPending.add(key);
 const img=new Image(); img.onload=()=>{try{
 const c=document.createElement('canvas');const ratio=Math.min(1,1024/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));
 const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0,c.width,c.height);const src=ctx.getImageData(0,0,c.width,c.height);const dst=ctx.createImageData(c.width,c.height);
 const h=(x:number,y:number)=>{const i=(((y+c.height)%c.height)*c.width+(x+c.width)%c.width)*4;return (.2126*src.data[i]+.7152*src.data[i+1]+.0722*src.data[i+2])/255};
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;const slope=(h(x-1,y)-h(x+1,y)+h(x,y-1)-h(x,y+1))*depth/100;const v=Math.round(128+127*Math.max(-1,Math.min(1,slope)));dst.data[i]=dst.data[i+1]=dst.data[i+2]=v;dst.data[i+3]=src.data[i+3];}
 ctx.putImageData(dst,0,0);if(reliefCache.size>=24)reliefCache.delete(reliefCache.keys().next().value!);reliefCache.set(key,c.toDataURL('image/png'));applyParts();
 }finally{reliefPending.delete(key)}};img.onerror=()=>reliefPending.delete(key);img.src=source;
}
/** The one stylesheet the parts are painted from. */
export const buildPartsCss = (s: PartsState = readParts()): string => {
  const out: string[] = [];
  for (const p of PARTS) {
    if (!p.sel) continue;
    const L = s.looks?.[p.key] || {};
    const d: string[] = [`background-color: var(--part-${p.key}) !important`];
    const layers: string[] = [];
    const sizes: string[] = [];
    const blends: string[] = [];
    // the material is the bottom layer, sized in the scene (vmin), never by the box it lies on
    const mat = partMaterial(p.key, s);
    const matUrl = mat && tileOf(mat);
    if (L.rough) {
      layers.push(grain(L.rough));
      sizes.push('160px 160px');
      blends.push('multiply');
    }
    if (L.sheen) {
      layers.push('linear-gradient(135deg, rgba(255,255,255,'+(L.sheen/400)+'), transparent 42%, transparent 65%, rgba(255,255,255,'+(L.sheen/500)+'))');
      sizes.push('100% 100%'); blends.push('soft-light');
    }
    if (L.bump && (L.reliefDepth ?? 50)>0) {
      const tile = repeatTile(L.bump, L.repeatPattern, L.textureResolution, undefined, p.key === 'table');
      const relief=reliefTile(tile.url,L.reliefDepth??50);
      if(relief){layers.push(`url("${relief}")`);sizes.push(`${(L.scale ?? 100) * tile.factor}%`);blends.push('soft-light');}
    }
    if (L.img) {
      const tile = repeatTile(L.img, L.repeatPattern, L.textureResolution, L, p.key === 'table');
      layers.push(`url("${tile.url}")`);
      sizes.push(`${(L.scale ?? 100) * tile.factor}%`);
      blends.push('normal');
    } else if (mat && matUrl) {
      const tile = repeatTile(matUrl, L.repeatPattern, L.textureResolution, L, p.key === 'table');
      layers.push(`url("${tile.url}")`);
      sizes.push(`${Math.round(mat.tileVmin * tile.factor * ((L.scale ?? 100) / 100) * 100) / 100}vmin`);
      blends.push('normal');
    }
    d.push(`background-image: ${layers.length ? layers.join(', ') : 'none'} !important`);
    if (!layers.length) d.push('background-size: auto !important', 'background-repeat: no-repeat !important', 'background-blend-mode: normal !important');
    if (layers.length) {
      d.push(`background-size: ${sizes.join(', ')} !important`, 'background-repeat: repeat !important', `background-blend-mode: ${blends.join(', ')} !important`);
    }
    const shadows: string[] = [];
    if (L.shadow) {
      const sh = L.shadow;
      shadows.push(`${sh.x}px ${sh.y}px ${sh.blur}px ${sh.size}px ${hexA(sh.color, sh.opacity / 100)}`);
    }
    if (L.vignette) shadows.push(`inset 0 0 ${L.vignette}px rgba(0,0,0,0.85)`);
    if (shadows.length) d.push(`box-shadow: ${shadows.join(', ')} !important`);
    if (L.sharp && L.sharp !== 100) d.push(`filter: contrast(${L.sharp}%) !important`);
    if (L.cornerType === 'sharp') d.push('border-radius: 0 !important','clip-path: none !important');
    else if (L.cornerType === 'bevel') {
      const n = Math.max(0,Math.min(50,L.radius ?? 12));
      d.push('border-radius: 0 !important',`clip-path: polygon(${n}px 0, calc(100% - ${n}px) 0, 100% ${n}px, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, ${n}px 100%, 0 calc(100% - ${n}px), 0 ${n}px) !important`);
    } else if (L.radius != null || L.cornerType === 'round') d.push(`border-radius: ${L.radius ?? 12}px !important`, 'clip-path: none !important');
    if (p.key === 'whiteboard' && L.boardDepth != null) out.push(`[data-board-box] { --board-depth: ${Math.max(0,Math.min(100,L.boardDepth))}px; }`);
    if (p.key === 'board-frame') {
      if (L.frameWidth != null) out.push(`[data-board-box] { width: ${L.frameWidth}% !important; }`);
      if (L.frameHeight != null) out.push(`[data-board-box] { height: ${L.frameHeight}% !important; }`);
      if (L.frameThickness != null) out.push(`[data-board-box] { --board-frame-w: ${L.frameThickness}px !important; }`);
    }
    out.push(`${p.sel} { ${d.join('; ')}; }`);
  }
  return out.join('\n');
};

export const applyParts = (s: PartsState = readParts()) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  for (const p of PARTS) root.setProperty(`--part-${p.key}`, partColor(p.key, s));
  let tag = document.getElementById('raqim-parts-css') as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'raqim-parts-css';
    document.head.appendChild(tag);
  }
  tag.textContent = buildPartsCss(s);
};
/** old name */
export const applyPartColors = applyParts;

export const writeParts = (patch: Partial<PartsState>): boolean => {
  const next = { ...readParts(), ...patch, ...FIXED_LIGHTING };
  cache = next;
  let saved = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    saved = false; // too big (pictures) or blocked: it still applies for this visit
  }
  applyParts(next);
  window.dispatchEvent(new Event(EVT));
  return saved;
};

export const writeLook = (k: PartKey, patch: Partial<PartLook>) => {
  const s = readParts();
  const previous = s.looks?.[k] || {};
  const replacesSurface = Object.prototype.hasOwnProperty.call(patch, 'mat') || Object.prototype.hasOwnProperty.call(patch, 'img');
  const base = replacesSurface ? {} : previous;
  return writeParts({ looks: { ...s.looks, [k]: { ...base, ...patch } } });
};

/** Reset only the selected surface; keep its geometry and all other parts intact. */
export const resetPartSurface = (k: PartKey) => {
  const s = readParts();
  const colors = { ...s.colors };
  delete colors[k];
  return writeParts({ colors, looks: { ...s.looks, [k]: { mat: 'none' } } });
};

export const resetParts = () => writeParts({ colors: {}, looks: {}, frames: {}, booksFrame: undefined, wallGapVh: undefined });

export function useParts(): PartsState {
  const [s, set] = useState(readParts);
  useEffect(() => {
    const on = () => set({ ...readParts() });
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return s;
}
