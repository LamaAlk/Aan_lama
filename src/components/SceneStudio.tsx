import { ModelLibrary } from './ModelLibrary';
import { BinderAtlasEditor } from './BinderAtlasEditor';
import { BookDesignStudio } from './BookDesignStudio';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff } from 'lucide-react';
import { MARGIN_LABELS, type ScreenMargins } from '../utils/screenFrame';
import {
  BOOKS_FRAME_DEFAULT,
  NOTEBOOK_FRAME_DEFAULT,
  CALENDAR_FRAME_DEFAULT,
  DEFAULT_PART_LOOKS,
  PARTS,
  PART_GROUPS,
  TIMELINE_FRAME_DEFAULT,
  partColor,
  readParts,
  resetParts,
  resetPartSurface,
  useParts,
  writeLook,
  writeParts,
  type PartKey,
  type PartShadow,
} from '../utils/partsStore';
import { SIZE_ITEMS, SizesOverlay, SizesPanel, sizeItemForPart, useLiveSizes, type SizeItemId } from './SizesTab';
import { LightingStudio, useLamps } from './LightingStudio';
import { MaterialPicker } from './MaterialPicker';
import type { MaterialCategory } from '../utils/materialLibrary';

/** Which library shelves suit each part first. */
const PREFER: Partial<Record<PartKey, MaterialCategory[]>> = {
  'notebook-cover': ['leather', 'wood'],
  'notebook-binding': ['leather'],
  'notebook-paper': ['paper'],
  'calendar-paper': ['paper'],
  'calendar-leather': ['leather', 'wood'],
  whiteboard: ['wood', 'paper'],
  'board-frame': ['frame', 'wood'],
  table: ['wood', 'leather'],
  wall: ['wall', 'wood'],
};

/**
 * «ستديو» (admin): edits the scene's parts live — each part's one colour, its surface (picture, texture
 * read as shading, grain, sharpness, darkened edges, shadow), and the space of the elements that have one
 * (margins taken off the screen). Everything is written to the parts store: the single definition.
 */

type StudioTab = 'coords' | 'texture' | 'addons' | 'sizes' | 'lighting' | 'motion' | 'bookdesign' | 'decoration' | 'libraries' | 'lightedit';

type FrameKey = 'calendar' | 'timeline' | 'books' | 'notebook';
const FRAME_DEFAULTS: Record<FrameKey, ScreenMargins> = {
  calendar: CALENDAR_FRAME_DEFAULT,
  timeline: TIMELINE_FRAME_DEFAULT,
  books: BOOKS_FRAME_DEFAULT,
  notebook: NOTEBOOK_FRAME_DEFAULT,
};
const FRAME_LABELS: Record<FrameKey, string> = { calendar: 'التقويم', timeline: 'اللوح الزمني', books: 'الكتب الجانبية', notebook: 'الدفتر' };
const FRAME_COLORS: Record<FrameKey, string> = { calendar: '#FF3B6B', timeline: '#FFB020', books: '#3BA7FF', notebook: '#7C4DFF' };

const SHADOW_DEFAULT: PartShadow = { opacity: 40, size: 0, blur: 10, x: 0, y: 0, color: '#000000' };

/** Pictures are shrunk before they are kept, so the store stays small. */
const readPicture = (file: File, max = 1024): Promise<string> =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image'));
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/webp', 0.86));
      };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });

const Card: React.FC<{ title?: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="bg-white/90 border border-white/70 rounded-2xl px-3 py-3 shadow-sm flex flex-col gap-[7px]">
    {title && <div className="text-[12px] font-bold text-[#1f2937]">{title}</div>}
    {children}
  </div>
);

const Row: React.FC<{ label: React.ReactNode; children: React.ReactNode }> = ({ label, children }) => (
  <label className="flex items-center justify-between gap-2 text-[12px] text-[#374151]">
    <span>{label}</span>
    {children}
  </label>
);

const Num: React.FC<{ value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; w?: number }> = ({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 0.5,
  w = 85,
}) => (
  <input
    type="number"
    value={Number.isFinite(value) ? value : 0}
    min={min}
    max={max}
    step={step}
    onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
    style={{ width: w }}
    className="px-1.5 py-[3px] border border-[#d1d5db] rounded text-[12px] text-center"
  />
);

const Slider: React.FC<{ value: number; onChange: (v: number) => void; min: number; max: number; step?: number }> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
}) => (
  <input
    type="range"
    min={min}
    max={max}
    step={step}
    value={value}
    onChange={(e) => onChange(Number(e.target.value))}
    className="w-[110px] accent-[#16865b] cursor-pointer"
  />
);

const Hint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[10px] text-[#6b7280] leading-relaxed border-t border-dashed border-[#e5e7eb] pt-1.5">{children}</div>
);

const FileBtn: React.FC<{ onFile: (f: File) => void; label?: string }> = ({ onFile, label = 'اختيار صورة' }) => (
  <label className="mini-btn cursor-pointer bg-[#f3f4f6] border border-[#d1d5db] px-2 py-1 rounded text-[11px] hover:bg-[#e5e7eb]">
    {label}
    <input
      type="file"
      accept="image/*"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) onFile(f);
        e.target.value = '';
      }}
    />
  </label>
);

const MiniBtn: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className="bg-[#f3f4f6] border border-[#d1d5db] px-2 py-1 rounded text-[11px] hover:bg-[#e5e7eb] cursor-pointer"
  >
    {children}
  </button>
);

/** Margins (and the move/size fields that work through them) for one element's space. */
const FrameCard: React.FC<{ frame: FrameKey; view: 'top' | 'front' }> = ({ frame, view }) => {
  const parts = useParts();
  const m = parts.frames?.[frame] ?? FRAME_DEFAULTS[frame];
  const set = (n: ScreenMargins) => writeParts({ frames: { ...readParts().frames, [frame]: n } });
  const margin = (k: keyof ScreenMargins, v: number) => {
    const opposite = { l: "r", r: "l", t: "b", b: "t" } as const;
    set({ ...m, [k]: Math.max(0, Math.min(95 - m[opposite[k]], v)) });
  };
  const w = Math.max(5, 100 - m.l - m.r);
  const h = Math.max(5, 100 - m.t - m.b);
  const axis = view === 'top' ? 'X' : 'H';
  return (
    <>
      <Card title={`نسبة الهامش — ${FRAME_LABELS[frame]}`}>
        {MARGIN_LABELS.map(([k, label]) => (
          <Row key={k} label={`من ال${label === 'أعلى' ? 'اعلى' : label === 'أسفل' ? 'اسفل' : label}`}>
            <span className="flex items-center gap-1.5">
              <Slider value={m[k]} min={0} max={90} step={0.5} onChange={(v) => margin(k, v)} />
              <Num value={m[k]} w={58} max={90} onChange={(v) => margin(k, v)} />
            </span>
          </Row>
        ))}
        <Hint>
          الشاشة كاملة هي المرجع: يُطرح من كل جهة النسبة المكتوبة، والباقي هو حجم العنصر وموضعه. الحجم الآن {w.toFixed(1)}% ×{' '}
          {h.toFixed(1)}%.
        </Hint>
      </Card>
      <Card title="الموضع :">
        <Row label="Y">
          <Num
            value={m.t}
            min={0}
            max={90}
            onChange={(v) => {
              const t = Math.max(0, Math.min(100 - h, v));
              set({ ...m, t, b: 100 - h - t });
            }}
          />
        </Row>
        <Row label={axis}>
          <Num
            value={m.l}
            min={0}
            max={90}
            onChange={(v) => {
              const l = Math.max(0, Math.min(100 - w, v));
              set({ ...m, l, r: 100 - w - l });
            }}
          />
        </Row>
        <Hint>
          * اذا منظور أمامي H<br />* اذا منظور رأسي X<br />
          تحريك الموضع ينقل العنصر بدون ما يغيّر حجمه.
        </Hint>
      </Card>
      <Card title="الأبعاد (٪ من الشاشة)">
        <Row label="العرض">
          <Num value={w} min={5} max={100} onChange={(v) => set({ ...m, r: Math.max(0, 100 - m.l - v) })} />
        </Row>
        <Row label="الطول">
          <Num value={h} min={5} max={100} onChange={(v) => set({ ...m, b: Math.max(0, 100 - m.t - v) })} />
        </Row>
      </Card>
    </>
  );
};

export const SceneStudio: React.FC<{ open: boolean; onClose: () => void; lightingRequest?: number }> = ({ open, onClose, lightingRequest }) => {
  const parts = useParts();
  const [sel, setSel] = useState<PartKey>('notebook-cover');
  const [tab, setTab] = useState<StudioTab>('texture');
  const [sizeSel, setSizeSel] = useState<SizeItemId>('notebook');
  // picking a part at the top also picks its element in «الأحجام»
  useEffect(() => setSizeSel(sizeItemForPart(sel)), [sel]);
  useEffect(() => {
    const mapping: Record<string, PartKey> = {table:'table',wall:'wall',board:'whiteboard','board-frame':'board-frame','board-surface':'whiteboard',notebook:'notebook-cover',books:'notebook-cover',calendar:'calendar-paper'};
    const select = (event: Event) => {
      const id = (event as CustomEvent).detail;
      if (id === 'binder-sample') setTab('texture');
      if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(mapping,id)) setSel(mapping[id]);
    };
    window.addEventListener('raqim:scene-selection',select);
    return () => window.removeEventListener('raqim:scene-selection',select);
  }, []);
  const [peek, setPeek] = useState(false);
  const [note, setNote] = useState('');
  const part = PARTS.find((p) => p.key === sel)!;
  const group = PART_GROUPS.find((g) => g.keys.includes(sel))!;
  const look = parts.looks?.[sel] || {};
  const shadow = look.shadow ?? SHADOW_DEFAULT;

  // outline the selected part on the live scene while the studio is open
  useEffect(() => {
    if (!open || (tab !== 'texture' && tab !== 'addons')) return;
    const tag = document.createElement('style');
    tag.id = 'raqim-studio-sel';
    tag.textContent = part.sel ? `${part.sel} { outline: 2px solid #facc15 !important; outline-offset: 2px; }` : '';
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [open, part.sel, tab]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);

  const saved = (ok: boolean) => setNote(ok ? '' : 'الصورة كبيرة على الحفظ: طُبّقت الحين لكنها ما بتبقى بعد إعادة التحميل.');
  const setColor = (v: string) => writeParts({ colors: { ...readParts().colors, [sel]: v } });
  const setShadow = (p: Partial<PartShadow>) => saved(writeLook(sel, { shadow: { ...shadow, ...p } }));

  const frames = useMemo(
    () =>
      (Object.keys(FRAME_DEFAULTS) as FrameKey[]).map((k) => ({
        k,
        m: parts.frames?.[k] ?? FRAME_DEFAULTS[k],
      })),
    [parts.frames],
  );

  if (!open || typeof document === 'undefined') return null;
  return <SceneStudioBody {...{ parts, sel, setSel, tab, setTab, sizeSel, setSizeSel, peek, setPeek, note, part, group, look, shadow, saved, setColor, setShadow, frames, onClose }} />;
};

/** The open studio (split out so the live size reader only runs while it is open). */
const SceneStudioBody: React.FC<{
  parts: ReturnType<typeof useParts>;
  sel: PartKey;
  setSel: (k: PartKey) => void;
  tab: StudioTab;
  setTab: (t: StudioTab) => void;
  sizeSel: SizeItemId;
  setSizeSel: (id: SizeItemId) => void;
  peek: boolean;
  setPeek: React.Dispatch<React.SetStateAction<boolean>>;
  note: string;
  part: (typeof PARTS)[number];
  group: (typeof PART_GROUPS)[number];
  look: NonNullable<ReturnType<typeof useParts>['looks']>[string];
  shadow: PartShadow;
  saved: (ok: boolean) => void;
  setColor: (v: string) => void;
  setShadow: (p: Partial<PartShadow>) => void;
  frames: Array<{ k: FrameKey; m: ScreenMargins }>;
  onClose: () => void;
}> = ({ parts, sel, setSel, tab, setTab, sizeSel, setSizeSel, peek, setPeek, note, part, group, look, shadow, saved, setColor, setShadow, frames, onClose }) => {
  const live = useLiveSizes();
  const lamps = useLamps();
  const [lampSel,setLampSel]=useState('');
  const [panel,setPanel]=useState({x:Math.max(8,window.innerWidth-780),y:52});
  const panelDrag=React.useRef<{x:number;y:number;left:number;top:number}|null>(null);

  const panelWidth = Math.min(760, Math.max(1, live.W - 16));
  const panelHeight = Math.min(680, Math.max(1, live.H - 65));
  const safeLeft = Math.max(8, Math.min(panel.x, live.W - panelWidth - 8));
  const safeTop = Math.max(44, Math.min(panel.y, live.H - panelHeight - 8));

  const tone = { dark: 'bg-[#4b5563]', light: 'bg-[#9ca3af]', blue: 'bg-[#334155]' } as const;

  const thumb = (k: PartKey) => {
    const L = parts.looks?.[k];
    return {
      backgroundColor: partColor(k, parts),
      backgroundImage: L?.img ? `url("${L.img}")` : undefined,
      backgroundSize: 'cover',
    } as React.CSSProperties;
  };

  return createPortal(
    <div dir="rtl" data-scene-studio="" className="fixed inset-0 z-[10000] pointer-events-none font-[system-ui]" style={{ color: '#1f2937' }}>
      <style>{`[data-scene-studio] {font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;} [data-scene-studio] header,[data-scene-studio] aside {backdrop-filter:blur(70px);-webkit-backdrop-filter:blur(70px);} [data-scene-studio] button,[data-scene-studio] select,[data-scene-studio] input:not([type=range]):not([type=checkbox]):not([type=color]):not([type=file]) {border-radius:10px;} [data-scene-studio] input[type=range]{accent-color:#007aff;} [data-scene-studio] input[type=checkbox]{appearance:none;width:32px;height:19px;border-radius:20px;background:#c7c7cc;position:relative;flex-shrink:0;vertical-align:middle;cursor:pointer;} [data-scene-studio] input[type=checkbox]:checked{background:#34c759;} [data-scene-studio] input[type=checkbox]::after{content:"";position:absolute;left:2px;top:2px;width:15px;height:15px;border-radius:50%;background:white;box-shadow:0 1px 3px #0003;} [data-scene-studio] input[type=checkbox]:checked::after{left:15px;} [data-scene-studio] :focus-visible{outline:2px solid #007aff;outline-offset:2px;} [data-scene-studio] button:disabled{opacity:.45;} `}</style>
      {!peek && tab === 'sizes' && !lampSel && <SizesOverlay live={live} sel={sizeSel} />}
      {!peek && tab !== 'sizes' && parts.showFrames && (
        <div className="absolute inset-0" aria-hidden="true">
          {frames.map(({ k, m }) => (
            <div
              key={k}
              className="absolute rounded-md"
              style={{
                left: `${m.l}vw`,
                top: `${m.t}vh`,
                width: `${Math.max(5, 100 - m.l - m.r)}vw`,
                height: `${Math.max(5, 100 - m.t - m.b)}vh`,
                border: `2px dashed ${FRAME_COLORS[k]}`,
                background: `${FRAME_COLORS[k]}12`,
              }}
            >
              <span className="absolute top-1 right-1 text-[11px] font-bold px-1.5 py-0.5 rounded text-white" style={{ background: FRAME_COLORS[k] }}>
                {FRAME_LABELS[k]}
              </span>
            </div>
          ))}
        </div>
      )}

      {peek && <button type="button" title="استعادة الاستديو" onClick={()=>setPeek(false)} className="pointer-events-auto absolute right-4 top-4 w-12 h-12 rounded-full flex items-center justify-center border border-white/40" style={{backdropFilter:'blur(70px)',boxShadow:'inset 0 0 18px #0004'}}><Eye className="w-5 h-5"/></button>}
      {!peek && (
        <>
          {/* right: the inspector */}
          <aside className="pointer-events-auto absolute flex flex-col bg-transparent rounded-2xl border border-[#d1d5db] overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.18)]" style={{left:safeLeft,top:safeTop,width:panelWidth,height:panelHeight,maxWidth:`calc(100vw - ${safeLeft+8}px)`,maxHeight:`calc(100dvh - ${safeTop+8}px)`,resize:'both',direction:'ltr',boxShadow:'inset 0 0 36px rgba(0,0,0,.25), 0 10px 30px rgba(0,0,0,.12)'}}>
            <div style={{cursor:'move',touchAction:'none',padding:'8px 12px',background:'transparent',color:'inherit',textAlign:'center',direction:'rtl'}} onPointerDown={e=>{panelDrag.current={x:e.clientX,y:e.clientY,left:safeLeft,top:safeTop};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{const d=panelDrag.current;if(d)setPanel({x:Math.max(0,Math.min(window.innerWidth-100,d.left+e.clientX-d.x)),y:Math.max(44,Math.min(window.innerHeight-50,d.top+e.clientY-d.y))})}} onPointerUp={()=>panelDrag.current=null} onPointerCancel={()=>panelDrag.current=null}>⠿ الاستديو — {part.label}</div>
      {/* top bar: the parts in their groups */}
      <header className="pointer-events-auto shrink-0 h-[44px] bg-transparent border-b border-[#e5e7eb] flex items-center px-3 gap-[18px] overflow-x-auto">
        {(tab === 'texture' || tab === 'addons' || tab === 'libraries') && PART_GROUPS.map((g) => (
          <div key={g.label} className="flex gap-[2px]" title={g.label}>
            {g.keys.map((k) => {
              const p = PARTS.find((x) => x.key === k)!;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSel(k)}
                  className={`${tone[g.tone]} text-white text-[12px] px-3.5 py-[7px] rounded-[3px] whitespace-nowrap cursor-pointer ${
                    sel === k ? 'outline outline-2 outline-[#00e676] font-bold' : ''
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        ))}
        {tab !== 'texture' && tab !== 'addons' && tab !== 'libraries' && <strong className="text-sm">{tab === 'sizes' ? 'الحجم — العناصر الكاملة' : tab === 'motion' ? 'تحريك — العناصر والمجموعات' : tab === 'decoration' ? 'الزينة' : tab === 'bookdesign' ? 'تصميم الكتب' : tab === 'lighting' ? 'الإضاءة' : tab === 'lightedit' ? 'تحرير الاستديو الضوئي' : 'الإحداثيات'}</strong>}
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setPeek((v) => !v)}
          className="h-8 px-2.5 rounded-md bg-[#f3f4f6] border border-[#d1d5db] text-[11px] flex items-center gap-1 cursor-pointer"
          title="إخفاء الألواح لرؤية المشهد كاملاً"
        >
          {peek ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {peek ? 'إظهار الألواح' : 'رؤية المشهد'}
        </button>
        <button type="button" onClick={onClose} className="w-8 h-8 rounded-md hover:bg-[#f3f4f6] flex items-center justify-center cursor-pointer" title="إغلاق الستديو">
          <X className="w-4 h-4" />
        </button>
      </header>


            <div dir="rtl" className="flex flex-1 min-h-0">
            <div className="w-[52px] shrink-0 bg-transparent border-l border-[#d1d5db] flex flex-col pt-2 gap-1 overflow-y-auto">
              {(
                [
                  ['texture', 'الخامات'],
                  ['libraries', 'المكتبات'],
                  ['decoration', 'الزينة'],
                  
                  ['sizes', 'الحجم'],
                  ['motion', 'التحريك'],
                  ['coords', 'الإحداثيات'],
                  ['addons', 'الإضافات'],
                  
                  ['bookdesign', 'تصميم الكتب'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={tab === k}
                  onClick={() => setTab(k)}
                  className={`px-1 py-3 text-[10px] font-semibold rounded-lg mx-1 cursor-pointer ${
                    tab === k ? 'bg-white text-[#007aff] shadow-sm' : 'text-[#55555d] hover:bg-white/60'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            <div className="flex-1 p-2.5 overflow-y-auto flex flex-col gap-2.5">
              <div className="text-[12.5px] font-bold">
                {tab === 'texture' || tab === 'addons' ? `${group.label} ← ${part.label}` : tab === 'sizes' ? 'اختيار العنصر الكامل' : tab === 'motion' ? 'تحديد مجموعة التحريك' : tab === 'decoration' ? 'الزينة الحرة وأشرطة الأقسام' : tab === 'bookdesign' ? 'تحرير الغلاف والصفحات' : tab === 'libraries' ? `خامات ${part.label}` : tab === 'lightedit' ? 'معاينة وتوجيه الضوء' : 'مصادر الإضاءة'}
              </div>

              {tab === 'texture' && <BinderAtlasEditor />}

              {tab === 'coords' && (
                <>
                  <Card>
                    <Row label="إظهار المساحات على الشاشة">
                      <input
                        type="checkbox"
                        checked={!!parts.showFrames}
                        onChange={(e) => writeParts({ showFrames: e.target.checked })}
                        className="w-4 h-4 accent-[#007aff]"
                      />
                    </Row>
                  </Card>
                  {part.frame ? (
                    <FrameCard frame={part.frame} view={part.view} />
                  ) : part.key === 'wall' ? (
                    <Card title="الجدار">
                      <Row label="فجوة الظل عن الطاولة (أسفل) ٪">
                        <span className="flex items-center gap-1.5">
                          <Slider
                            value={parts.wallGapVh ?? 2.5}
                            min={0}
                            max={12}
                            step={0.5}
                            onChange={(v) => writeParts({ wallGapVh: v })}
                          />
                          <Num value={parts.wallGapVh ?? 2.5} w={50} max={12} onChange={(v) => writeParts({ wallGapVh: v })} />
                        </span>
                      </Row>
                      <Hint>يمين ويسار وأعلى: كامل بلا طرح.</Hint>
                    </Card>
                  ) : (
                    <Card>
                      <Hint>«{part.label}» يتبع عنصره ويأخذ مكانه منه، فما له هوامش مستقلة.</Hint>
                    </Card>
                  )}
                  <div className="text-[11px] font-bold text-[#6b7280] mt-1">مساحات العناصر الأخرى</div>
                  {(['notebook', 'timeline', 'books'] as FrameKey[])
                    .filter((k) => k !== part.frame)
                    .map((k) => (
                      <FrameCard key={k} frame={k} view="top" />
                    ))}
                </>
              )}

              {tab === 'texture' && (
                <div className="grid grid-cols-2 gap-2 items-start">
                  <Card title="الخامة :">
                    <MiniBtn onClick={() => { if (window.confirm("تصفير خامة وستايل العنصر المحدد فقط؟ لن تتغير أبعاده أو بياناته.")) saved(resetPartSurface(sel)); }}>تصفير النموذج</MiniBtn>
                    <Row label="او لون :">
                      <span className="flex items-center gap-1.5">
                        <input
                          type="text"
                          dir="ltr"
                          value={partColor(sel, parts)}
                          onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value.trim()) && setColor(e.target.value.trim())}
                          className="w-[74px] px-1 py-[3px] border border-[#d1d5db] rounded text-[11px] font-mono text-center"
                        />
                        <input type="color" value={partColor(sel, parts)} onChange={(e) => setColor(e.target.value)} className="w-8 h-7 cursor-pointer" />
                      </span>
                    </Row>
                    {part.surface ? (
                      <>
                        <Row label="صورة :">
                          <span className="flex gap-1">
                            <FileBtn onFile={async (f) => saved(writeLook(sel, { img: await readPicture(f, sel === 'table' ? 2048 : 1024) }))} />
                            {look.img && <MiniBtn onClick={() => writeLook(sel, { img: undefined })}>حذف</MiniBtn>}
                          </span>
                        </Row>
                        <Row label={sel === 'table' ? 'التكرار الاتجاهي حسب أسطح المجسم' : 'تصغير مع تكرار الصورة وتكبير'}>
                          <Slider value={look.scale ?? 100} min={10} max={150} onChange={(v) => writeLook(sel, { scale: v })} />
                        </Row>
                        <Card title="نمط تكرار الخامة">
                          {([
                            ['angle', 'تدوير الصورة', 360],
                            ['turn', 'تدوير النسخ بالتناوب', 360],
                            ['overlap', sel === 'table' ? 'تداخل وتضاؤل حواف التكرار' : 'تداخل وتلاشي الحواف', 45],
                            ['taper', 'تضاؤل النسخ بالتناوب', 60],
                            ['offset', 'إزاحة الصفوف', 100],
                          ] as const).map(([key, label, max]) => (
                            <Row key={key} label={label}>
                              <Slider value={look.repeatPattern?.[key] ?? (sel === 'table' && key === 'overlap' ? 18 : 0)} min={0} max={max} onChange={(v) => saved(writeLook(sel, { repeatPattern: { ...look.repeatPattern, [key]: v } }))} />
                              <span>{look.repeatPattern?.[key] ?? (sel === 'table' && key === 'overlap' ? 18 : 0)}</span>
                            </Row>
                          ))}
                          {([['flipX', 'عكس أفقي'], ['flipY', 'عكس عمودي'], ['mirror', 'عكس متناوب كالمرآة']] as const).map(([key, label]) => (
                            <Row key={key} label={label}>
                              <input type="checkbox" checked={!!look.repeatPattern?.[key]} onChange={(e) => saved(writeLook(sel, { repeatPattern: { ...look.repeatPattern, [key]: e.target.checked } }))} />
                            </Row>
                          ))}
                          <Row label="اختر الدقة التي تظهر عليها الخامة"><select value={look.textureResolution ?? 0} onChange={e => saved(writeLook(sel, { textureResolution: Number(e.target.value) || undefined }))}>{[[0,sel === 'table' ? 'تلقائية (2K)' : 'أصلية'],[256,'256 — منخفضة'],[512,'512 — متوسطة'],[1024,'1024 — عالية'],[2048,'2048 — 2K'],[4096,'4096 — 4K']].map(([v,label]) => <option key={v} value={v}>{label}</option>)}</select></Row>
                          <MiniBtn onClick={() => saved(writeLook(sel, { repeatPattern: sel === 'table' ? { overlap: 0 } : undefined }))}>تكرار عادي — تصفير النمط</MiniBtn>
                          <Hint>{sel === 'table' ? 'تتبع عروق الخشب اتجاه السطح وتمتزج عند الحواف وحول الأدراج.' : 'يمكن الجمع بين خيارات التكرار.'}</Hint>
                          {sel === 'table' && <MiniBtn onClick={() => {
                            const current = readParts();
                            const colors = { ...current.colors };
                            delete colors.table;
                            saved(writeParts({ colors, looks: { ...current.looks, table: DEFAULT_PART_LOOKS.table! } }));
                          }}>استعادة خشب المجسم</MiniBtn>}
                        </Card>
                      </>
                    ) : (
                      <Hint>
                        {sel === 'pins'
                          ? 'لون الدبوس الجديد اللي يطلع من الصحن.'
                          : sel === 'notes'
                            ? 'لون الملاحظة الجديدة على السبورة.'
                            : 'لون إطار السبورة.'}
                      </Hint>
                    )}
                  </Card>

                  {part.surface && (
                    <div className="flex flex-col gap-3">
                        <Card title="ألوان الخامة">
                          {([['saturation','التشبع'],['contrast','التباين'],['brightness','السطوع']] as const).map(([key,label])=><Row key={key} label={label}><Slider value={look[key]??100} min={0} max={200} onChange={v=>saved(writeLook(sel,{[key]:v}))}/><span>{look[key]??100}%</span></Row>)}
                          <MiniBtn onClick={()=>saved(writeLook(sel,{saturation:100,contrast:100,brightness:100}))}>استعادة ألوان الخامة الأصلية</MiniBtn>
                        </Card>
                      <Card title="خامة الملمس :">
                        <Row label="خريطة تضاريس (بدون لون) :">
                          <span className="flex gap-1">
                            <FileBtn onFile={async (f) => saved(writeLook(sel, { bump: await readPicture(f, sel === 'table' ? 2048 : 768) }))} />
                            {look.bump && <MiniBtn onClick={() => writeLook(sel, { bump: undefined })}>حذف</MiniBtn>}
                          </span>
                        </Row>
                      </Card>
                      <Card>
                        <Row label="عمق / سماكة التضاريس"><Slider value={look.reliefDepth??50} min={0} max={200} onChange={v=>saved(writeLook(sel,{reliefDepth:v}))}/><span>{look.reliefDepth??50}</span></Row>
                        <Row label="التأثير الوبري"><Slider value={look.sheen??0} min={0} max={100} onChange={v=>saved(writeLook(sel,{sheen:v}))}/><span>{look.sheen??0}</span></Row>
                        <Row label="خشونة الملمس :">
                          <Slider value={look.rough ?? 0} min={0} max={100} onChange={(v) => writeLook(sel, { rough: v })} />
                        </Row>
                        <Row label="دقة الصورة :">
                          <Slider value={look.sharp ?? 100} min={50} max={150} onChange={(v) => writeLook(sel, { sharp: v })} />
                        </Row>
                        <Row label="تغميق الحواف :">
                          <Slider value={look.vignette ?? 0} min={0} max={80} onChange={(v) => writeLook(sel, { vignette: v })} />
                        </Row>
                      </Card>
                      <Card title="الظل :">
                        <Row label="الشفافية :">
                          <Slider value={shadow.opacity} min={0} max={100} onChange={(v) => setShadow({ opacity: v })} />
                        </Row>
                        <Row label="الحجم :">
                          <Slider value={shadow.size} min={-30} max={50} onChange={(v) => setShadow({ size: v })} />
                        </Row>
                        <Row label="الضبابية :">
                          <Slider value={shadow.blur} min={0} max={80} onChange={(v) => setShadow({ blur: v })} />
                        </Row>
                        <Row label="إزاحة يمين يسار :">
                          <Slider value={shadow.x} min={-80} max={80} onChange={(v) => setShadow({ x: v })} />
                        </Row>
                        <Row label="إزاحة فوق تحت :">
                          <Slider value={shadow.y} min={-80} max={80} onChange={(v) => setShadow({ y: v })} />
                        </Row>
                        <Row label="اللون">
                          <input type="color" value={shadow.color} onChange={(e) => setShadow({ color: e.target.value })} className="w-8 h-7 cursor-pointer" />
                        </Row>
                        {look.shadow && (
                          <div>
                            <MiniBtn onClick={() => writeLook(sel, { shadow: undefined })}>بدون ظل</MiniBtn>
                          </div>
                        )}
                      </Card>
                    </div>
                  )}
                </div>
              )}

              {tab === 'addons' && (
                <>
                  <ModelLibrary />
                  {part.surface ? (
                    <Card>
                      <Row label="إزالة خلفية (الصورة والملمس)">
                        <MiniBtn onClick={() => writeLook(sel, { img: undefined, bump: undefined, rough: 0 })}>تطبيق</MiniBtn>
                      </Row>
                      <Row label="نوع الزاوية"><select value={look.cornerType ?? (look.radius ? 'round' : '')} onChange={e=>saved(writeLook(sel,{cornerType:e.target.value as 'sharp'|'round'|'bevel',radius:look.radius??12}))}><option value="" disabled>اختر نوع الزاوية</option><option value="sharp">حادة</option><option value="round">بيضاوية</option><option value="bevel">مشطوفة</option></select></Row>
                      <Row label="مقدار الزاوية (px)"><Slider value={look.radius??12} min={0} max={50} onChange={v=>saved(writeLook(sel,{radius:v,cornerType:look.cornerType==='bevel'?'bevel':'round'}))}/><span>{look.radius??12}</span></Row>
                      {sel==='whiteboard'&&<Row label="سماكة السبورة — العمق Z (px)"><Slider value={look.boardDepth??20} min={0} max={100} onChange={v=>saved(writeLook(sel,{boardDepth:v}))}/><span>{look.boardDepth??20}</span></Row>}
                      {sel==='board-frame'&&<Card title="أبعاد إطار السبورة">
                        {([['frameWidth','عرض الإطار (%)',100,200],['frameHeight','ارتفاع الإطار (%)',100,200],['frameThickness','سماكة الإطار (px)',12,80]] as const).map(([key,label,def,max])=><Row key={key} label={label}><Slider value={look[key]??def} min={key==='frameThickness'?0:10} max={max} onChange={v=>saved(writeLook(sel,{[key]:v}))}/><span>{look[key]??def}</span></Row>)}
                        <MiniBtn onClick={()=>saved(writeLook(sel,{frameWidth:undefined,frameHeight:undefined,frameThickness:undefined}))}>استعادة أبعاد الإطار</MiniBtn>
                      </Card>}
                      <Row label="إرجاع هذا الجزء لافتراضيه">
                        <MiniBtn
                          onClick={() => {
                            const s = readParts();
                            const looks = { ...s.looks };
                            delete looks[sel];
                            const colors = { ...s.colors };
                            delete colors[sel];
                            writeParts({ looks, colors });
                          }}
                        >
                          تطبيق
                        </MiniBtn>
                      </Row>
                    </Card>
                  ) : (
                    <Card>
                      <Hint>«{part.label}» لون فقط.</Hint>
                    </Card>
                  )}
                  <Card>
                    <Hint>
                      إضافة صورة أو نص فوق جزء، وإزالة لون معيّن من الصورة، وتحميل خط: ما زالت غير موجودة في هذا الستديو.
                    </Hint>
                  </Card>
                  <MiniBtn
                    onClick={() => {
                      if (window.confirm('إرجاع كل الأجزاء والمساحات لافتراضيها؟')) resetParts();
                    }}
                  >
                    إرجاع كل شيء لافتراضيه
                  </MiniBtn>
                </>
              )}

              {tab === 'libraries' && <Card title="مكتبة الخامات">
                <MaterialPicker
                  value={look.mat}
                  def={undefined}
                  prefer={PREFER[sel]}
                  onPick={id => saved(writeLook(sel, { mat: id, img: undefined }))}
                />
              </Card>}
               {tab === 'bookdesign' && <BookDesignStudio key="design" />}
               {tab === 'decoration' && <BookDesignStudio key="decoration" decoration />}
              {tab === 'sizes' && <><select className="border rounded p-2" value={lampSel?'lamp:'+lampSel:sizeSel} onChange={e=>{const v=e.target.value;if(v.startsWith('lamp:'))setLampSel(v.slice(5));else{setLampSel('');setSizeSel(v as SizeItemId)}}}>{SIZE_ITEMS.map(i=><option key={i.id} value={i.id}>{i.label}</option>)}{lamps.map((l,i)=><option key={l.id} value={'lamp:'+l.id}>مصباح {i+1}</option>)}</select>{lampSel?<LightingStudio mode="sizes" selectedId={lampSel}/>:<>{SIZE_ITEMS.find(i=>i.id===sizeSel)?.frame&&<FrameCard frame={SIZE_ITEMS.find(i=>i.id===sizeSel)!.frame!} view={SIZE_ITEMS.find(i=>i.id===sizeSel)!.view}/>}<SizesPanel live={live} sel={sizeSel} onSel={setSizeSel}/></>}</>}

              {note && <div className="text-[11px] text-[#b91c1c] bg-[#fef2f2] rounded-md px-2 py-1.5">{note}</div>}
            </div>
          </div>
          {/* left: surface layers only for surface commands */}
          {(tab === 'texture' || tab === 'addons') && <aside className="shrink-0 border-t border-[#d1d5db] bg-white/80 p-2 flex gap-3 items-center overflow-x-auto" dir="rtl">
            <div className="text-[11px] font-bold text-[#55555d]">{group.label}</div>
            {(group.parent ? [group.parent, ...group.keys.filter((k) => k !== group.parent)] : group.keys).map((k) => {
              const p = PARTS.find((x) => x.key === k)!;
              const nested = !!group.parent && k !== group.parent;
              return (
                <div key={k} className={nested ? 'pr-2 border-r border-[#d1d5db]' : ''}>
                  <button type="button" onClick={() => setSel(k)} className="flex items-center gap-2 w-full text-right cursor-pointer">
                    <span
                      className={`w-[56px] h-[56px] rounded-md border-2 shrink-0 ${sel === k ? 'border-[#00e676] shadow-[0_0_0_2px_rgba(0,230,118,0.3)]' : 'border-[#374151]'}`}
                      style={thumb(k)}
                    />
                    <span className="text-[11px] text-[#374151] leading-tight">{p.label}</span>
                  </button>
                </div>
              );
            })}
          </aside>}
          </aside>

        </>
      )}
    </div>,
    document.body,
  );
};
