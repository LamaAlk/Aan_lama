/**
 * «استوديو تعديل العناصر والخامات» — the one editor for every element (replaces the old three-row materials panel).
 *  - Tabs on top: one per element (cover, paper, ribbon, stickers, notebooks, pin, threads, board, table, pad, calendar).
 *  - Right: which element, material colour/scale, size / move / rotate / flip / 3D tilt.
 *  - Centre: a close-up of the element (checkerboard), with zoom and reset; drop a material or picture on it.
 *  - Left: the library (ready textures + her own pictures), apply as material or as picture, remove background, feather.
 * Tabs that own a real surface (cover, paper, board, table, pad, calendar) write to the app; the others preview only.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Unlock, X } from 'lucide-react';
import { READY_TEXTURES } from '../utils/readyTextures';
import type { MaterialTarget } from '../utils/readyTextures';
import { setBoardStyle, useBoardStyle } from '../utils/boardStyle';
import { setFx, useFx, type FxKey } from '../utils/surfaceFx';
import { PLATE_TEMPLATES } from '../utils/plateTemplates';

export type StudioTarget = MaterialTarget | 'board' | 'wall' | 'pad';
/** What the notebook cover shows (name card, binding), read and written through the app's notebook. */
export interface CoverInfo {
  title: string;
  plateShape?: string;
  plateHidden?: boolean;
  plateBgHex?: string;
  plateBorderHex?: string;
  plateTextHex?: string;
  plateFontCss?: string;
  plateFontScalePct?: number;
  spineBgHex?: string;
  spineImageUrl?: string;
}
const PLATE_SHAPES: { id: string; label: string }[] = [
  { id: 'classic', label: 'كلاسيكية' },
  { id: 'rounded', label: 'مدوّرة' },
  { id: 'arch', label: 'قوس' },
  { id: 'oval', label: 'بيضاوية' },
  { id: 'chamfer', label: 'مشطوفة' },
  { id: 'tilted', label: 'مائلة' },
  ...PLATE_TEMPLATES.map((t) => ({ id: t.id as string, label: t.label })),
];
const PLATE_FONTS = [
  { label: 'الافتراضي', css: '' },
  { label: 'أميري الكلاسيكي', css: "'Amiri', serif" },
  { label: 'رقعة يدوي', css: "'Aref Ruqaa', 'Amiri', serif" },
  { label: 'كورمورانت فاخر', css: "'Cormorant Garamond', 'Amiri', serif" },
  { label: 'الإسكندرية الحديث', css: "'Alexandria', sans-serif" },
  { label: 'تجول متوازن', css: "'Tajawal', sans-serif" },
];
export interface StudioAdapter {
  getColor: (t: StudioTarget) => string;
  setColor: (t: StudioTarget, hex: string) => void;
  getCfg: (t: StudioTarget) => { imageUrl?: string; scalePct: number } | undefined;
  setImage: (t: StudioTarget, url: string | undefined) => void;
  setScale: (t: StudioTarget, pct: number) => void;
  upload: (t: StudioTarget, f: File) => Promise<string | undefined>;
  /** how the picture fills the surface: shrinking the material must TILE it (repeat), not leave one small picture */
  setFit: (t: StudioTarget, fit: 'cover' | 'repeat') => void;
  cover: { get: () => CoverInfo; set: (patch: Partial<CoverInfo>) => void; compress: (f: File) => Promise<string> };
}

interface Tab {
  id: string;
  name: string;
  icon: string;
  items: string[];
  target?: StudioTarget;
}

const TABS: Tab[] = [
  { id: 'cover', name: 'الغلاف', icon: '📕', items: ['غلاف الدفتر'], target: 'cover' },
  { id: 'paper', name: 'الورق', icon: '📄', items: ['ورق الدفتر'], target: 'paper' },
  { id: 'wall', name: 'الجدار', icon: '🧱', items: ['جدار الغرفة'], target: 'wall' },
  { id: 'ribbon', name: 'الشريط', icon: '🎗️', items: ['شريط الخطط', 'شريط العلامة'] },
  { id: 'sticker', name: 'الستيكرز', icon: '✨', items: ['ستيكر ١', 'ستيكر ٢'] },
  { id: 'notebook', name: 'الدفاتر', icon: '📓', items: ['الدفتر الحالي'], target: 'cover' },
  { id: 'pin', name: 'الدبوس', icon: '📌', items: ['دبوس اللوح'] },
  { id: 'thread', name: 'الخيوط', icon: '🧵', items: ['خيط الربط'] },
  { id: 'board', name: 'الصبورة', icon: '🖼️', items: ['الصبورة على الجدار'], target: 'board' },
  { id: 'table', name: 'الطاولة', icon: '🪑', items: ['سطح الطاولة'], target: 'workspace' },
  { id: 'pad', name: 'اللباد', icon: '🟫', items: ['لباد التقويم'], target: 'pad' },
  { id: 'calendar', name: 'التقويم', icon: '📅', items: ['ورق التقويم', 'إطار التقويم'], target: 'calendar_paper' },
];

const FOCUS_TAB: Record<string, string> = { notebook: 'cover', timeline: 'board', calendar: 'calendar', workspace: 'table' };

const CSS_TEX = [
  { id: 'tex-cork', label: 'فلين', style: { backgroundImage: 'radial-gradient(#8B5A2B 15%, transparent 16%), radial-gradient(#A0522D 15%, transparent 16%)', backgroundColor: '#C19A6B', backgroundSize: '24px 24px' } },
  { id: 'tex-paper', label: 'ورق مقوى', style: { backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.04) 0 1px, transparent 1px 4px)', backgroundColor: '#FAF7F0' } },
  { id: 'tex-leather', label: 'جلد داكن', style: { backgroundImage: 'radial-gradient(rgba(0,0,0,0.2) 1px, transparent 0)', backgroundColor: '#4A3525', backgroundSize: '12px 12px' } },
  { id: 'tex-fabric', label: 'قماش كتان', style: { backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.08) 50%, transparent 50%), linear-gradient(rgba(255,255,255,0.08) 50%, transparent 50%)', backgroundColor: '#3B4D59', backgroundSize: '14px 14px' } },
] as const;

type Pose = { scale: number; x: number; y: number; rot: number; flipX: 1 | -1; flipY: 1 | -1; tiltX: number; tiltY: number };
const POSE0: Pose = { scale: 1, x: 0, y: 0, rot: 0, flipX: 1, flipY: 1, tiltX: 0, tiltY: 0 };

const lbl = 'text-[11px] text-[#57534E] flex justify-between mb-[3px] font-alexandria';
const card = 'bg-white border border-[#E5E0D8] rounded-[14px] p-3 flex flex-col gap-2.5';
const miniBtn = 'px-2.5 py-1.5 bg-[#F3F0EA] border border-[#D6CFC5] rounded-lg text-[11px] font-semibold cursor-pointer hover:bg-[#E5E0D8]';

export const ElementStudio: React.FC<{
  focus: string;
  adapter: StudioAdapter;
  onClose: () => void;
}> = ({ focus, adapter, onClose }) => {
  const [tabId, setTabId] = useState(FOCUS_TAB[focus] || (TABS.some((t) => t.id === focus) ? focus : 'cover'));
  const tab = TABS.find((t) => t.id === tabId) || TABS[0];
  const [instance, setInstance] = useState(tab.items[0]);
  const [mode, setMode] = useState<'material' | 'image'>('material');
  const [bgRemoved, setBgRemoved] = useState(false);
  const [feather, setFeather] = useState(0);
  const [pose, setPose] = useState<Pose>(POSE0);
  const [texScale, setTexScale] = useState(100);
  const [localMat, setLocalMat] = useState<{ cls?: string; url?: string; color?: string }>({ cls: 'tex-cork' });
  const [overlay, setOverlay] = useState<string | undefined>();
  const [uploads, setUploads] = useState<{ id: string; url: string; name: string }[]>([]);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // the panel stays mounted when another dial icon is pressed: follow it to its own tab
  useEffect(() => {
    setTabId(FOCUS_TAB[focus] || (TABS.some((t) => t.id === focus) ? focus : 'cover'));
  }, [focus]);
  const [narrow, setNarrow] = useState(typeof window !== 'undefined' && window.innerWidth < 860);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < 860);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  useEffect(() => {
    setInstance(tab.items[0]);
    setPose(POSE0);
    setOverlay(undefined);
    setBgRemoved(false);
    setFeather(0);
  }, [tabId]); // eslint-disable-line react-hooks/exhaustive-deps

  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;
  const bs = useBoardStyle();
  const cov = adapter.cover.get();
  const fxKey: FxKey | undefined = tabId === 'wall' ? 'wall' : tabId === 'board' ? 'board' : tabId === 'table' ? 'table' : tabId === 'pad' ? 'pad' : undefined;
  const fx = useFx(fxKey || 'wall');
  const [localEdge, setLocalEdge] = useState(0);
  const edge = fxKey ? fx.edge : localEdge;
  const setEdge = (v: number) => (fxKey ? setFx(fxKey, { edge: v }) : setLocalEdge(v));
  const isBoard = tab.target === 'board';
  // the board's size on the wall right now (px), until she types her own
  const measured = (() => {
    const el = typeof document !== 'undefined' ? (document.querySelector('[data-board-box]') as HTMLElement | null) : null;
    return { w: el?.offsetWidth || 900, h: el?.offsetHeight || 600 };
  })();
  const boardW = bs.wPx ?? measured.w;
  const boardH = bs.hPx ?? measured.h;
  const target = tab.target;
  const cfg = target ? adapter.getCfg(target) : undefined;
  const color = target ? adapter.getColor(target) : localMat.color || '#C19A6B';

  const applyUrl = (url: string) => {
    if (mode === 'image') {
      setOverlay(url);
      return;
    }
    if (target) adapter.setImage(target, url);
    else setLocalMat({ url });
  };
  const applyClass = (cls: string) => {
    if (target) adapter.setImage(target, undefined);
    setLocalMat({ cls });
  };
  const onFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const url = String(ev.target?.result || '');
        setUploads((u) => [{ id: `${Date.now()}${Math.random()}`, url, name: f.name.slice(0, 10) }, ...u]);
        if (mode === 'material' && target) {
          void adapter.upload(target, f);
        } else applyUrl(url);
      };
      reader.readAsDataURL(f);
    });
  };

  const stageBg: React.CSSProperties = useMemo(() => {
    const url = (target && cfg?.imageUrl) || localMat.url;
    if (url) return { backgroundImage: `url(${url})`, backgroundSize: texScale === 100 ? 'cover' : `${texScale * 3.4}px`, backgroundColor: color };
    const c = CSS_TEX.find((x) => x.id === localMat.cls);
    if (target && !cfg?.imageUrl) return { backgroundColor: color };
    return c ? { ...c.style } : { backgroundColor: color };
  }, [target, cfg?.imageUrl, localMat, texScale, color]);

  const mask = feather > 0 ? `radial-gradient(ellipse at center, black ${100 - feather * 1.5}%, transparent 100%)` : 'none';
  const transform = `translate(${pose.x}px, ${pose.y}px) rotate(${pose.rot}deg) scale(${pose.scale * pose.flipX}, ${pose.scale * pose.flipY}) rotateX(${pose.tiltX}deg) rotateY(${pose.tiltY}deg)`;
  const upd = (p: Partial<Pose>) => setPose((s) => ({ ...s, ...p }));

  const hex = /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : '#c19a6b';

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#FAF9F6] text-[#3C3026]" dir="rtl">
      <div className="bg-white border-b border-[#E5E0D8] px-4 py-2.5 flex items-center justify-between gap-2.5 shrink-0">
        <div role="tablist" className="flex items-center gap-1.5 overflow-x-auto pb-1 flex-1 [scrollbar-width:none]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tabId}
              onClick={() => setTabId(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                t.id === tabId ? 'bg-[#964112] text-white' : 'bg-[#F3F0EA] text-[#57534E] hover:bg-[#E5E0D8]'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.name}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="إغلاق الخامات" className="w-8 h-8 rounded-full bg-[#F3F0EA] text-[#57534E] cursor-pointer flex items-center justify-center shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className={`grid flex-1 min-h-0 ${narrow ? 'overflow-y-auto' : 'overflow-hidden'}`}
        style={{ gridTemplateColumns: narrow ? '1fr' : 'minmax(220px,300px) 1fr minmax(200px,260px)', gridAutoRows: narrow ? 'min-content' : undefined }}
      >
        {/* right: controls */}
        <div className="border-l border-[#E5E0D8] p-3.5 overflow-y-auto flex flex-col gap-3 [scrollbar-width:thin]">
          {(tab.id === 'cover' || tab.id === 'notebook') && (
            <div className={card} data-cover-card="">
              <div className="text-xs font-bold text-[#964112] border-b border-[#F0ECE4] pb-1">بطاقة الاسم والتجليدة</div>
              <div>
                <span className={lbl}>اسم الدفتر</span>
                <input
                  type="text"
                  value={cov.title}
                  onChange={(e) => adapter.cover.set({ title: e.target.value })}
                  className="w-full bg-[#FAF9F6] border border-[#D6CFC5] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className={lbl}>الخط</span>
                  <select
                    value={cov.plateFontCss || ''}
                    onChange={(e) => adapter.cover.set({ plateFontCss: e.target.value || undefined })}
                    className="w-full bg-[#FAF9F6] border border-[#D6CFC5] rounded-lg px-2 py-1.5 text-xs outline-none"
                  >
                    {PLATE_FONTS.map((f) => (
                      <option key={f.label} value={f.css}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={lbl}>شكل البطاقة</span>
                  <select
                    value={cov.plateHidden ? '__none' : cov.plateShape || 'classic'}
                    onChange={(e) => (e.target.value === '__none' ? adapter.cover.set({ plateHidden: true }) : adapter.cover.set({ plateHidden: false, plateShape: e.target.value }))}
                    className="w-full bg-[#FAF9F6] border border-[#D6CFC5] rounded-lg px-2 py-1.5 text-xs outline-none"
                  >
                    {PLATE_SHAPES.map((sh) => (
                      <option key={sh.id} value={sh.id}>
                        {sh.label}
                      </option>
                    ))}
                    <option value="__none">بدون بطاقة</option>
                  </select>
                </div>
              </div>
              <div>
                <div className={lbl}>
                  <span>حجم الاسم</span>
                  <strong>{cov.plateFontScalePct ?? 100}%</strong>
                </div>
                <input type="range" min={50} max={220} value={cov.plateFontScalePct ?? 100} onChange={(e) => adapter.cover.set({ plateFontScalePct: +e.target.value })} className="w-full accent-[#964112]" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([['plateBgHex', 'خلفية البطاقة', '#F3EBDD'], ['plateBorderHex', 'إطارها', '#8B6F47'], ['plateTextHex', 'لون الاسم', '#2C241D']] as const).map(([k, t, d]) => (
                  <label key={k} className="text-[10px] text-[#57534E]">
                    {t}
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(cov[k] || '') ? (cov[k] as string) : d}
                      onChange={(e) => adapter.cover.set({ [k]: e.target.value })}
                      className="w-full h-8 border border-[#D6CFC5] rounded-lg cursor-pointer bg-transparent mt-0.5"
                    />
                  </label>
                ))}
              </div>
              <div className="border-t border-[#F0ECE4] pt-2 grid grid-cols-[1fr_auto] gap-2 items-end">
                <label className="text-[10px] text-[#57534E]">
                  خلفية التجليدة (الكعب الجانبي)
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(cov.spineBgHex || '') ? (cov.spineBgHex as string) : '#3A2616'}
                    onChange={(e) => adapter.cover.set({ spineBgHex: e.target.value })}
                    className="w-full h-8 border border-[#D6CFC5] rounded-lg cursor-pointer bg-transparent mt-0.5"
                  />
                </label>
                <label className={`${miniBtn} h-8 flex items-center`}>
                  صورة
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void adapter.cover.compress(f).then((url) => adapter.cover.set({ spineImageUrl: url }));
                    }}
                  />
                </label>
              </div>
              {cov.spineImageUrl && (
                <button type="button" className={miniBtn} onClick={() => adapter.cover.set({ spineImageUrl: undefined })}>
                  إزالة صورة التجليدة
                </button>
              )}
            </div>
          )}
          <div className={card}>
            <div className={lbl}>
              <span className="font-bold text-[#7D6A54]">تغميق الحواف (تدرّج)</span>
              <strong>{edge}%</strong>
            </div>
            <input type="range" min={0} max={100} value={edge} onChange={(e) => setEdge(+e.target.value)} className="w-full accent-[#964112]" />
          </div>
          <div className={card}>
            <span className={`${lbl} font-bold text-[#7D6A54]`}>العنصر المحدد (في حال التكرار):</span>
            <select value={instance} onChange={(e) => setInstance(e.target.value)} className="w-full bg-[#FAF9F6] border border-[#D6CFC5] rounded-lg px-2.5 py-1.5 text-xs outline-none">
              {tab.items.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </div>
          <div className={card}>
            <div className="text-xs font-bold text-[#964112] border-b border-[#F0ECE4] pb-1">إعدادات الخامة واللون</div>
            <div>
              <span className={lbl}>خامة لونية أساسية:</span>
              <input
                type="color"
                value={hex}
                onChange={(e) => (target ? adapter.setColor(target, e.target.value) : setLocalMat({ color: e.target.value }))}
                className="w-full h-8 border border-[#D6CFC5] rounded-lg cursor-pointer bg-transparent"
              />
            </div>
            <div>
              <div className={lbl}>
                <span>تصغير / تكبير الخامة</span>
                <strong>{target && cfg ? cfg.scalePct : texScale}%</strong>
              </div>
              <input
                type="range"
                min={20}
                max={200}
                value={target && cfg ? cfg.scalePct : texScale}
                onChange={(e) => {
                  const v = +e.target.value;
                  setTexScale(v);
                  if (target) {
                    adapter.setScale(target, v);
                    // smaller than the surface → the material repeats; full size → it covers
                    window.requestAnimationFrame(() => adapterRef.current.setFit(target, v < 100 ? 'repeat' : 'cover'));
                  }
                }}
                className="w-full accent-[#964112]"
              />
            </div>
          </div>
          <div className={card}>
            <div className="text-xs font-bold text-[#964112] border-b border-[#F0ECE4] pb-1">التحكم بالعنصر الكامل والزوايا 3D</div>
            {isBoard ? (
              <div>
                <div className={lbl}>
                  <span>حجم الصبورة على الجدار (بكسل)</span>
                  <strong>{bs.lock ? 'النسبة 6:4 مقفلة' : 'حر'}</strong>
                </div>
                <div className="flex items-end gap-2" dir="ltr">
                  <label className="flex-1 text-[10px] text-[#57534E]">
                    العرض
                    <input
                      type="number"
                      min={200}
                      max={4000}
                      value={boardW}
                      onChange={(e) => {
                        const w = Math.max(100, Math.round(+e.target.value || 0));
                        setBoardStyle(bs.lock ? { wPx: w, hPx: Math.round((w * 4) / 6) } : { wPx: w, hPx: boardH });
                      }}
                      className="w-full mt-0.5 bg-[#FAF9F6] border border-[#D6CFC5] rounded-lg px-2 py-1.5 text-xs outline-none tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setBoardStyle({ lock: !bs.lock, wPx: boardW, hPx: boardH })}
                    aria-label={bs.lock ? 'فك القفل' : 'قفل النسبة'}
                    aria-pressed={bs.lock}
                    title={bs.lock ? 'النسبة مقفلة 6:4 — اضغطي لفكها' : 'النسبة حرة — اضغطي لقفلها'}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 ${
                      bs.lock ? 'bg-[#964112] text-white border-[#964112]' : 'bg-[#F3F0EA] text-[#57534E] border-[#D6CFC5]'
                    }`}
                  >
                    {bs.lock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <label className="flex-1 text-[10px] text-[#57534E]">
                    الارتفاع
                    <input
                      type="number"
                      min={150}
                      max={4000}
                      value={boardH}
                      onChange={(e) => {
                        const h = Math.max(100, Math.round(+e.target.value || 0));
                        setBoardStyle(bs.lock ? { hPx: h, wPx: Math.round((h * 6) / 4) } : { hPx: h, wPx: boardW });
                      }}
                      className="w-full mt-0.5 bg-[#FAF9F6] border border-[#D6CFC5] rounded-lg px-2 py-1.5 text-xs outline-none tabular-nums"
                    />
                  </label>
                </div>
                <button type="button" onClick={() => setBoardStyle({ wPx: undefined, hPx: undefined, sizePct: 100, lock: true })} className={`${miniBtn} mt-2 w-full`}>
                  الحجم التلقائي (يملأ الجدار)
                </button>
              </div>
            ) : (
            <div>
              <div className={lbl}>
                <span>الحجم (Size)</span>
                <strong>{Math.round(pose.scale * 100)}%</strong>
              </div>
              <input
                type="range"
                min={isBoard ? 40 : 50}
                max={isBoard ? 100 : 150}
                value={Math.round(pose.scale * 100)}
                onChange={(e) => (isBoard ? setBoardStyle({ sizePct: +e.target.value }) : upd({ scale: +e.target.value / 100 }))}
                className="w-full accent-[#964112]"
              />
            </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className={lbl}>تحريك (X)</span>
                <input type="range" min={-100} max={100} value={pose.x} onChange={(e) => upd({ x: +e.target.value })} className="w-full accent-[#964112]" />
              </div>
              <div>
                <span className={lbl}>تحريك (Y)</span>
                <input type="range" min={-100} max={100} value={pose.y} onChange={(e) => upd({ y: +e.target.value })} className="w-full accent-[#964112]" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className={lbl}>
                  <span>الدوران</span>
                  <strong>{pose.rot}°</strong>
                </div>
                <input type="range" min={-180} max={180} value={pose.rot} onChange={(e) => upd({ rot: +e.target.value })} className="w-full accent-[#964112]" />
              </div>
              <div className="flex gap-1 pt-3.5">
                <button type="button" className={miniBtn} onClick={() => upd({ flipX: (pose.flipX * -1) as 1 | -1 })}>
                  ⇄ قلب
                </button>
                <button type="button" className={miniBtn} onClick={() => upd({ flipY: (pose.flipY * -1) as 1 | -1 })}>
                  ⇅ قلب
                </button>
              </div>
            </div>
            <div className="border-t border-[#F0ECE4] pt-2">
              <div className={lbl}>
                <strong className="text-[#7D6A54]">زوايا ثلاثية الأبعاد (3D)</strong>
                <span className="text-[#964112]">للشريط</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className={lbl}>
                    <span>استمالة X</span>
                    <span>{pose.tiltX}°</span>
                  </div>
                  <input type="range" min={-45} max={45} value={pose.tiltX} onChange={(e) => upd({ tiltX: +e.target.value })} className="w-full accent-[#964112]" />
                </div>
                <div>
                  <div className={lbl}>
                    <span>استمالة Y</span>
                    <span>{pose.tiltY}°</span>
                  </div>
                  <input type="range" min={-45} max={45} value={pose.tiltY} onChange={(e) => upd({ tiltY: +e.target.value })} className="w-full accent-[#964112]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* centre: close-up stage */}
        <div
          className={`relative flex items-center justify-center overflow-hidden ${narrow ? 'min-h-[280px] order-first' : ''} ${over ? 'outline-dashed outline-[3px] outline-[#964112] -outline-offset-[10px] bg-[#FDF8F3]' : ''}`}
          style={{
            perspective: 1200,
            backgroundColor: '#fff',
            backgroundImage:
              'linear-gradient(45deg,#DDE1E7 25%,transparent 25%),linear-gradient(-45deg,#DDE1E7 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#DDE1E7 75%),linear-gradient(-45deg,transparent 75%,#DDE1E7 75%)',
            backgroundSize: '18px 18px',
            backgroundPosition: '0 0,0 9px,9px -9px,-9px 0',
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const type = e.dataTransfer.getData('type');
            const val = e.dataTransfer.getData('val');
            if (type === 'class') applyClass(val);
            else if (type === 'url' && val) applyUrl(val);
          }}
        >
          <div className="absolute top-3 right-3 flex gap-1.5 z-20">
            {(['+', '-'] as const).map((s) => (
              <button
                key={s}
                type="button"
                title={s === '+' ? 'تكبير' : 'تصغير'}
                onClick={() => upd({ scale: Math.min(2, Math.max(0.4, +(pose.scale + (s === '+' ? 0.15 : -0.15)).toFixed(2))) })}
                className="w-8 h-8 rounded-[9px] border border-[#D6CFC5] bg-white text-base font-bold cursor-pointer shadow hover:bg-[#F3F0EA]"
              >
                {s}
              </button>
            ))}
          </div>
          <div
            data-studio-stage=""
            className="relative flex items-center justify-center overflow-hidden rounded-[14px] border border-black/10 shadow-[0_18px_40px_rgba(0,0,0,0.25)]"
            style={{ width: 340, height: 220, transform, WebkitMaskImage: mask, maskImage: mask, transition: 'transform 0.05s linear', ...stageBg }}
          >
            {edge > 0 && (
              <span
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{ background: `radial-gradient(ellipse 72% 70% at 50% 50%, rgba(0,0,0,0) 38%, rgba(18,10,4,${(0.7 * edge) / 100}) 100%)` }}
              />
            )}
            {overlay && <img src={overlay} alt="صورة مضافة" className="max-w-[75%] max-h-[75%] object-contain pointer-events-none" style={{ mixBlendMode: bgRemoved ? 'multiply' : 'normal' }} />}
            <span className="absolute bottom-2 right-2 bg-black/55 text-white text-[10.5px] px-2 py-[3px] rounded-md">{instance}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPose(POSE0);
              setOverlay(undefined);
              setFeather(0);
            }}
            className="absolute bottom-3.5 right-3.5 bg-white/90 px-3 py-1.5 rounded-[10px] border border-[#DED8CE] shadow text-[11px] font-semibold cursor-pointer"
          >
            إعادة ضبط
          </button>
        </div>

        {/* left: library */}
        <aside aria-label="مكتبة الخامات" className="border-r border-[#E5E0D8] bg-white p-3.5 flex flex-col gap-2.5 overflow-y-auto [scrollbar-width:thin]">
          <div className="text-xs font-bold text-[#964112]">مكتبة الخامات والصور</div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full flex items-center justify-center gap-1.5 p-2 bg-[#FAF0E6] border-[1.5px] border-dashed border-[#964112] text-[#964112] rounded-xl text-xs font-bold cursor-pointer hover:bg-[#F5E2D0]"
          >
            ➕ إضافة خامة / صورة / ملصق
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
          <div>
            <span className={lbl}>عند السحب والإفلات على العنصر:</span>
            <div className="flex bg-[#F3F0EA] p-[3px] rounded-[9px] gap-[3px]">
              {([['material', 'تطبيق كخامة'], ['image', 'وضع كصورة']] as const).map(([m, t]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`flex-1 text-center p-[5px] text-[10.5px] font-semibold rounded-[7px] cursor-pointer ${mode === m ? 'bg-white text-[#964112] shadow-sm' : 'text-[#57534E]'}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="bg-[#FAF9F6] border border-[#E5E0D8] rounded-xl p-2.5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setBgRemoved((v) => !v)}
              className={`w-full p-[7px] text-white rounded-lg text-[11px] font-semibold cursor-pointer ${bgRemoved ? 'bg-[#15803D]' : 'bg-[#3C3026]'}`}
            >
              {bgRemoved ? '✓ تم إزالة الخلفية' : '🪄 إزالة الخلفية (تلقائي)'}
            </button>
            <div>
              <div className={lbl}>
                <span>تنعيم الحواف (Edge Feathering)</span>
                <strong>{feather}px</strong>
              </div>
              <input type="range" min={0} max={30} value={feather} onChange={(e) => setFeather(+e.target.value)} className="w-full accent-[#964112]" />
            </div>
          </div>
          <span className={lbl}>اسحب وأفلت في الوسط أو انقر:</span>
          <div className="grid grid-cols-2 gap-2">
            {CSS_TEX.map((c) => (
              <div
                key={c.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('type', 'class');
                  e.dataTransfer.setData('val', c.id);
                }}
                onClick={() => applyClass(c.id)}
                className="border border-[#E5E0D8] rounded-[10px] p-[5px] bg-[#FAF9F6] cursor-grab flex flex-col items-center gap-1 text-[10.5px] select-none hover:border-[#964112]"
              >
                <div className="w-full h-12 rounded-[7px] border border-black/10" style={c.style} />
                <span>{c.label}</span>
              </div>
            ))}
            {[...uploads.map((u) => ({ id: u.id, label: u.name, url: u.url })), ...READY_TEXTURES.map((t) => ({ id: t.id, label: t.label, url: t.url }))].map((t) => (
              <div
                key={t.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('type', 'url');
                  e.dataTransfer.setData('val', t.url);
                }}
                onClick={() => applyUrl(t.url)}
                className="border border-[#E5E0D8] rounded-[10px] p-[5px] bg-[#FAF9F6] cursor-grab flex flex-col items-center gap-1 text-[10.5px] select-none hover:border-[#964112]"
              >
                <div className="w-full h-12 rounded-[7px] border border-black/10 bg-cover bg-center" style={{ backgroundImage: `url(${t.url})` }} />
                <span>{t.label}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
