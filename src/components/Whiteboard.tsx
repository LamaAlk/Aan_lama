/**
 * «اللوح» — a felt pin-board under the desk books (the far side of the sahifa desk).
 *  - A dish in the corner always holds two pins: drag one out and another takes its place.
 *  - Tap a pin and a thread comes out of it and follows you; tap another pin (or anywhere on the
 *    board, which places a new pin there) and the thread is pinned, stretched straight.
 *  - Cards: «+ بطاقة» adds a card; pins dropped on a card stay on it when it moves.
 *  - Tap a pin, thread or card to select it: change its colour or remove it.
 *  - The pins dial (the fourth round dial) opens the pin settings: pin colours (Lama's palette), the
 *    thread colour (any colour), and every thread listed; it also adds a picture or a card.
 *  - Pictures lie on the board, under the paper cards and the pins.
 *  - The felt is always the dark one — a tap never changes it.
 * Everything is kept in the account; positions are shares of the board, so it fits any screen.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import { readBoardTable } from '../utils/boardTable';
import { WhiteboardData } from '../types';
import { generateProcedural } from '../utils/proceduralMaterials';
import { readyTextureById } from '../utils/readyTextures';
import { renderPushpin } from '../utils/pushpinRender';
import { readParts } from '../utils/partsStore';
import { useBoardStyle } from '../utils/boardStyle';
import { useFx } from '../utils/surfaceFx';

/** Lama's palette (Sherwin-Williams). */
const PIN_COLORS = [
  '#745745', // Grounded
  '#48423C', // Sealskin
  '#AF9781', // Mexican Sand
  '#EDECE6', // Pure White
  '#958C7F', // Studio Clay
  '#C3B9B6', // Studio Mauve
  '#573E3E', // Carnelian
  '#C3B9A9', // Shiitake
  '#6D6C62', // Thunderous
  '#BCB7AA', // Mindful Gray
  '#DCD8D0', // Drift of Mist
  '#896656', // Tanbark
];
/** The thread: a cool, deep red first. */
const THREAD_COLORS = ['#6E2635', '#D9D6D0', '#C9A04A', '#4A6B8A', '#5F7A55', '#1A1917', '#745745', '#AF9781'];
/** The first pins' colours, and what each one becomes in her palette. */
const OLD_PIN_COLORS: Record<string, string> = {
  '#C0392B': '#48423C',
  '#E3B23C': '#AF9781',
  '#2E86C1': '#6D6C62',
  '#27AE60': '#958C7F',
  '#F4F1EA': '#EDECE6',
  '#1A1917': '#48423C',
};
/** The felt's three tones; a tap on the empty board turns to the next. */
const TONES = ['#E9E2D2', '#CFCDC8', '#2B2826'];
const CARD_COLORS = ['#E2E0DC', '#FBF8F1', '#F6E7A8', '#CFE3F2', '#D8EED3', '#F3D3D0'];

type Sel = { kind: 'pin' | 'thread' | 'card'; id: string } | null;
const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const mix = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

/**
 * A real push-pin: Lama's half-profile turned around its axis, lit, and seen from above at its
 * lean, with its own soft shadow on the board (drawn once per look, then kept).
 * `lean` is how far it leans (0..1) and toward where (x, y). `lying` lays it down on its side.
 */
const PushPin: React.FC<{ color: string; lean?: { x: number; y: number }; size?: number; lifted?: boolean; lying?: number }> = ({
  color,
  lean = { x: 0, y: 0 },
  size = 15,
  lifted,
  lying,
}) => {
  const L = Math.min(1, Math.hypot(lean.x, lean.y));
  const angle = lying ?? Math.atan2(lean.y || 0.0001, lean.x || 0.0001);
  const tilt = lying != null ? 1.47 : 0.14 + L * 0.34; // radians: every pin leans a little, more near the edges
  const box = Math.round(size * 5.4);
  const src = React.useMemo(() => renderPushpin(color, tilt, angle, size, box), [color, tilt, angle, size, box]);
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      width={box}
      height={box}
      className="block select-none pointer-events-none"
      style={{
        // carried: it lifts toward you a little
        transform: lifted ? 'translate(-3px, -6px) scale(1.06)' : undefined,
        filter: lifted ? 'drop-shadow(5px 9px 6px rgba(0,0,0,0.35))' : undefined,
        transition: 'transform 120ms ease',
      }}
    />
  );
};

/** Pins lean away from the board's middle — more near the edges and corners. */
const leanAt = (x: number, y: number) => {
  const vx = (x - 0.5) * 2;
  const vy = (y - 0.5) * 2;
  const m = Math.min(1, Math.hypot(vx, vy));
  if (m < 0.04) return { x: 0, y: 0.12 }; // in the middle: a slight lean, as a hand pushes it
  return { x: (vx / Math.hypot(vx, vy)) * m, y: (vy / Math.hypot(vx, vy)) * m };
};

export const WB_EVENT = 'raqim:whiteboard';
export type WhiteboardRequest = { action: 'panel' | 'image' | 'card' | 'remove' };
export const requestWhiteboard = (r: WhiteboardRequest) => window.dispatchEvent(new CustomEvent(WB_EVENT, { detail: r }));

export const Whiteboard: React.FC<{
  data?: WhiteboardData;
  onChange: (next: WhiteboardData) => void;
  /** Where the light comes from (the sahifa's light angle): it sweeps across the board and sets the way shadows fall. */
  lightAngleDeg?: number;
  /** Only the board that is in view answers the dials' requests (pin colours, picture, card, remove). */
  listening?: boolean;
  /** No felt and no frame: paper and pictures pinned straight onto the wall. */
  bare?: boolean;
  /** show the pins to take from (upright) even in the bare wall board */
  pins?: boolean;
}> = ({ data, onChange, lightAngleDeg = 45, listening = true, bare = false, pins = false }) => {
  const listenRef = useRef(listening);
  listenRef.current = listening;
  // the light's direction: shadows fall away from it
  const lr = (lightAngleDeg * Math.PI) / 180;
  const shX = Math.round(-Math.cos(lr) * 5);
  const shY = Math.round(Math.sin(lr) * 5) || 4;
  const board = data || { pins: [], threads: [], cards: [] };
  // the old bright pins (red and the rest) are dressed in her palette, once
  useEffect(() => {
    const oldPin = data?.pins?.some((p) => OLD_PIN_COLORS[p.color.toUpperCase()]);
    const oldThread = data?.threads?.some((t) => t.color.toUpperCase() === '#D9D6D0' && !data.threadV);
    if (!data || (!oldPin && !oldThread)) return;
    onChange({
      ...data,
      pins: data.pins.map((p) => ({ ...p, color: OLD_PIN_COLORS[p.color.toUpperCase()] || p.color })),
      // the old pale thread becomes the deep cool red, once
      threads: data.threadV ? data.threads : data.threads.map((t) => (t.color.toUpperCase() === '#D9D6D0' ? { ...t, color: '#6E2635' } : t)),
      threadV: 1,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 1000, h: 600 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const bStyle = useBoardStyle();
  const edgeK = useFx('board').edge / 100;
  const tone = 1; // her light-grey felt (the black felt is gone; she dresses the board from the dial)
  // her dark felt (a ready texture), large — not a tiny repeat
  const felt = React.useMemo(
    () => readyTextureById('felt-light')?.url || (typeof document !== 'undefined' ? generateProcedural('nap', TONES[tone]) : ''),
    [tone]
  );
  const lightBoard = tone < 2;
  const [pinMenu, setPinMenu] = useState(false);
  const [tableOpen,setTableOpen]=useState(false);
  const [postEdit,setPostEdit]=useState(false);const [postText,setPostText]=useState('');const [postLight,setPostLight]=useState(50);const [postTilt,setPostTilt]=useState(0);const [postSize,setPostSize]=useState(20);const [postWeight,setPostWeight]=useState(400);
  const [tableRows,setTableRows]=useState<string[][]>([]);
  const [tableColumns,setTableColumns]=useState<number[]>([]);
  const [groupColumn,setGroupColumn]=useState(-1);
  const [textLimit,setTextLimit]=useState(160);
  const [tableError,setTableError]=useState('');
  const [layoutOpen,setLayoutOpen]=useState(false);
  const [layout,setLayout]=useState(()=>localStorage.getItem('raqim.board.layout')||'none');
  const [ink,setInk]=useState(()=>localStorage.getItem('raqim.board.ink')||'#625c54');
  const [spacing,setSpacing]=useState(32);
  const [lineWidth,setLineWidth]=useState(1);
  const [inkOpacity,setInkOpacity]=useState(.55);
  const patternId=React.useId().replace(/:/g,'');
  useEffect(()=>{localStorage.setItem('raqim.board.layout',layout);localStorage.setItem('raqim.board.ink',ink)},[layout,ink]);
  const fileRef = useRef<HTMLInputElement>(null);
  const actRef = useRef<{ addCard: () => void; remove: () => void }>({ addCard: () => {}, remove: () => {} });
  useEffect(() => {
    const on = (e: Event) => {
      if (!listenRef.current) return;
      const a = (e as CustomEvent<WhiteboardRequest>).detail?.action;
      if (a === 'panel') setPinMenu((v) => !v);
      else if (a === 'image') fileRef.current?.click();
      else if (a === 'card') actRef.current.addCard();
      else if (a === 'remove') actRef.current.remove();
    };
    window.addEventListener(WB_EVENT, on);
    return () => window.removeEventListener(WB_EVENT, on);
  }, []);

  const [sel, setSel] = useState<Sel>(null);
  const [pinColor, setPinColor] = useState(() => readParts().colors['pins'] || PIN_COLORS[1]);
  const [threadColor, setThreadColor] = useState(THREAD_COLORS[0]);
  /** A thread on its way: from this pin to the pointer. */
  const [pending, setPending] = useState<{ from: string; x: number; y: number } | null>(null);
  /** A pin or card being moved, or a new pin from the dish. */
  const [moving, setMoving] = useState<{
    kind: 'pin' | 'card' | 'new';
    id: string;
    x: number;
    y: number;
    moved: boolean;
    offX?: number;
    offY?: number;
  } | null>(null);
  /** A press that moved or tapped a pin/card must not also count as a tap on the board. */
  const handled = useRef(false);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const cardAt = (x: number, y: number) =>
    [...board.cards].reverse().find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  /** Where a pin really is (pins on a card ride with it). */
  const pinPos = (id: string) => {
    const p = board.pins.find((q) => q.id === id);
    if (!p) return null;
    const c = p.cardId ? board.cards.find((k) => k.id === p.cardId) : null;
    return c ? { x: c.x + p.x * c.w, y: c.y + p.y * c.h } : { x: p.x, y: p.y };
  };
  const placePin = (x: number, y: number, color: string) => {
    const c = cardAt(x, y);
    const pin = c
      ? { id: uid('pin'), color, cardId: c.id, x: (x - c.x) / c.w, y: (y - c.y) / c.h }
      : { id: uid('pin'), color, x, y };
    return pin;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPending(null);
        setSel(null);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !(e.target as HTMLElement)?.closest?.('textarea,input')) remove();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const removeItem = (item: { kind: 'pin' | 'thread' | 'card'; id: string }) => {
    if (item.kind === 'pin')
      onChange({
        ...board,
        pins: board.pins.filter((p) => p.id !== item.id),
        threads: board.threads.filter((t) => t.a !== item.id && t.b !== item.id),
      });
    if (item.kind === 'thread') onChange({ ...board, threads: board.threads.filter((t) => t.id !== item.id) });
    if (item.kind === 'card') {
      const gone = new Set(board.pins.filter((p) => p.cardId === item.id).map((p) => p.id));
      onChange({
        ...board,
        cards: board.cards.filter((c) => c.id !== item.id),
        pins: board.pins.filter((p) => !gone.has(p.id)),
        threads: board.threads.filter((t) => !gone.has(t.a) && !gone.has(t.b)),
      });
    }
    setSel(null);
  };
  const remove = () => {
    if (sel) removeItem(sel);
  };
  /** The trash can: anything dragged and let go over it is deleted. */
  const trashRef = useRef<HTMLDivElement>(null);
  const overTrash = (x: number, y: number) => {
    const r = trashRef.current?.getBoundingClientRect();
    return !!r && x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12;
  };
  const [trashHot, setTrashHot] = useState(false);
  const recolor = (hex: string) => {
    if (!sel) return;
    if (sel.kind === 'pin') onChange({ ...board, pins: board.pins.map((p) => (p.id === sel.id ? { ...p, color: hex } : p)) });
    if (sel.kind === 'thread') onChange({ ...board, threads: board.threads.map((t) => (t.id === sel.id ? { ...t, color: hex } : t)) });
    if (sel.kind === 'card') onChange({ ...board, cards: board.cards.map((c) => (c.id === sel.id ? { ...c, color: hex } : c)) });
  };

  // ── pointer: moving things, finishing threads ──
  const onBoardMove = (e: React.PointerEvent) => {
    if (pending) {
      const p = local(e);
      setPending({ ...pending, x: p.x, y: p.y });
    }
    if (moving) {
      const p = local(e);
      setMoving({ ...moving, x: p.x, y: p.y, moved: true });
      setTrashHot(moving.kind !== 'new' && overTrash(e.clientX, e.clientY));
    }
  };
  const onBoardUp = (e: React.PointerEvent) => {
    if (!moving) return;
    handled.current = true;
    const p = local(e);
    if (moving.moved && (moving.kind === 'pin' || moving.kind === 'card') && overTrash(e.clientX, e.clientY)) {
      removeItem({ kind: moving.kind, id: moving.id });
      setMoving(null);
      setTrashHot(false);
      return;
    }
    setTrashHot(false);
    const inside = p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
    if (moving.kind === 'new') {
      if (inside && moving.moved) {
        const pin = placePin(p.x, p.y, pinColor);
        onChange({ ...board, pins: [...board.pins, pin] });
        setSel({ kind: 'pin', id: pin.id });
      }
    } else if (moving.kind === 'pin') {
      if (moving.moved && inside) {
        const moved = placePin(p.x, p.y, '');
        onChange({
          ...board,
          pins: board.pins.map((q) => (q.id === moving.id ? { ...q, x: moved.x, y: moved.y, cardId: moved.cardId } : q)),
        });
      } else if (!moving.moved) tapPin(moving.id);
    } else if (moving.kind === 'card' && moving.moved) {
      const c = board.cards.find((k) => k.id === moving.id);
      if (c)
        onChange({
          ...board,
          cards: board.cards.map((k) =>
            k.id === c.id
              ? { ...k, x: Math.max(0, Math.min(1 - k.w, p.x - (moving.offX ?? 0))), y: Math.max(0, Math.min(1 - k.h, p.y - (moving.offY ?? 0))) }
              : k
          ),
        });
    }
    setMoving(null);
  };
  const tapPin = (id: string) => {
    if (pending && pending.from !== id) {
      const exists = board.threads.some((t) => (t.a === pending.from && t.b === id) || (t.b === pending.from && t.a === id));
      if (!exists) onChange({ ...board, threads: [...board.threads, { id: uid('th'), a: pending.from, b: id, color: threadColor }] });
      setPending(null);
      return;
    }
    if (pending?.from === id) {
      setPending(null);
      return;
    }
    const at = pinPos(id)!;
    setSel({ kind: 'pin', id });
    setPending({ from: id, x: at.x, y: at.y });
  };
  /** Tap on the board itself: finishes a thread with a new pin there, or clears the selection. */
  const onBoardClick = (e: React.MouseEvent) => {
    if (handled.current) {
      handled.current = false;
      return;
    }
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.wbFelt) return;
    if (pending) {
      const p = local(e);
      const pin = placePin(p.x, p.y, pinColor);
      onChange({
        ...board,
        pins: [...board.pins, pin],
        threads: [...board.threads, { id: uid('th'), a: pending.from, b: pin.id, color: threadColor }],
      });
      setPending(null);
      return;
    }
    if (sel || pinMenu) {
      setSel(null);
      setPinMenu(false);
      return;
    }
    // nothing chosen: nothing changes (the felt stays as it is)
  };

  actRef.current.addCard = () => addCard();
  actRef.current.remove = () => remove();
  const addCard = () => {
    const n = board.cards.length;
    const card = { id: uid('card'), x: 0.18 + (n % 5) * 0.12, y: 0.12 + (n % 3) * 0.16, w: 0.13, h: 0.2, text: '', color: readParts().colors['notes'] || CARD_COLORS[0] };
    onChange({ ...board, cards: [...board.cards, card] });
    setSel({ kind: 'card', id: card.id });
  };

  /** A picture from her device, made light enough to keep, laid on the board under everything. */
  const addImage = (file: File) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 900;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', 0.84);
        const w = 0.26;
        const h = Math.min(0.7, (w * box.w * (img.height / img.width)) / box.h);
        const card = { id: uid('img'), x: 0.37, y: Math.max(0.03, 0.5 - h / 2), w, h, text: '', color: '#FFFFFF', url };
        onChange({ ...board, cards: [card, ...board.cards] });
        setSel({ kind: 'card', id: card.id });
      };
      img.src = String(r.result);
    };
    r.readAsDataURL(file);
  };
  // pictures lie under the paper cards
  const layered = [...board.cards.filter((c) => c.url), ...board.cards.filter((c) => !c.url)];

  const px = (v: number, axis: 'x' | 'y') => v * (axis === 'x' ? box.w : box.h);
  const selColor =
    sel?.kind === 'pin'
      ? board.pins.find((p) => p.id === sel.id)?.color
      : sel?.kind === 'thread'
        ? board.threads.find((t) => t.id === sel.id)?.color
        : sel?.kind === 'card'
          ? board.cards.find((c) => c.id === sel.id)?.color
          : undefined;
  const selCard = sel?.kind === 'card' ? board.cards.find((c) => c.id === sel.id) : undefined;

  return (
    <div className="absolute inset-0" dir="rtl" style={{ ['--board-frame-w' as string]: 'inherit', transformStyle:'preserve-3d' }}>
      {/* the frame: a real band of wood (it wears a material, carved Arabic wood by default), its width
          a share of the screen; the felt sits recessed inside it */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{transformStyle:'preserve-3d'}}>
        {(['top','bottom','left','right'] as const).map(side=>{
          const horizontal=side==='top'||side==='bottom';
          const depth='var(--board-depth, 20px)';
          const pos:React.CSSProperties=horizontal?{left:0,right:0,height:depth,[side]:0,transformOrigin:side==='top'?'top':'bottom',transform:side==='top'?'rotateX(-90deg)':'rotateX(90deg)'}:{top:0,bottom:0,width:depth,[side]:0,transformOrigin:side==='left'?'left':'right',transform:side==='left'?'rotateY(90deg)':'rotateY(-90deg)'};
          return <div key={side} style={{position:'absolute',...pos,backgroundColor:'var(--part-board-frame, #3A2A1C)',filter:'brightness(.72)'}}/>;
        })}
      </div>
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{containerType:'size',filter:'drop-shadow(0 5px 6px rgba(0,0,0,.35))'}}>
        {(['top','right','bottom','left'] as const).map((side,i)=>{
          const w='var(--board-frame-w, 40px)';
          const horizontal=i%2===0;
          const clip=horizontal?'polygon(0 0,100% 0,calc(100% - '+w+') 100%,'+w+' 100%)':'polygon(0 0,100% 0,100% 100%,0 100%)';
          const shape=side==='top'?clip:side==='bottom'?'polygon('+w+' 0,calc(100% - '+w+') 0,100% 100%,0 100%)':side==='left'?'polygon(0 0,100% '+w+',100% calc(100% - '+w+'),0 100%)':'polygon(0 '+w+',100% 0,100% 100%,0 calc(100% - '+w+'))';
          const pos:React.CSSProperties=horizontal?{left:0,right:0,height:w,[side]:0}:{top:0,bottom:0,width:w,[side]:0};
          return <div key={side} style={{position:'absolute',...pos,clipPath:shape,overflow:'hidden'}}>
            <div data-part="board-frame" style={{position:'absolute',left:'50%',top:'50%',width:horizontal?'100cqw':'100cqh',height:w,transform:'translate(-50%,-50%) rotate('+(i*90)+'deg)',backgroundColor:'var(--part-board-frame, #3A2A1C)',borderRadius:0}}/>
          </div>;
        })}
      </div>
      {!bare&&<div style={{position:'absolute',right:0,top:'var(--board-frame-w, 40px)',bottom:'var(--board-frame-w, 40px)',width:'var(--board-frame-w, 40px)',display:'flex',flexDirection:'column',alignItems:'center',gap:6,zIndex:30}} onPointerDown={e=>e.stopPropagation()}>
        {([{label:'منشور مضاء',symbol:'✦',action:()=>{setPostText('');setPostEdit(true)}},{label:'إضافة ملاحظة',symbol:'＋',action:()=>addCard()},{label:'إضافة صورة',symbol:'▧',action:()=>fileRef.current?.click()},{label:'استيراد جدول',symbol:'▤',action:()=>setTableOpen(v=>!v)},{label:'مكتبة التخطيط',symbol:'▦',action:()=>setLayoutOpen(v=>!v)},{label:'الدبابيس والخيوط',symbol:'●',action:()=>setPinMenu(v=>!v)},{label:'حذف المحدد',symbol:'×',action:()=>remove()}]).map(a=><button key={a.label} type="button" title={a.label} aria-label={a.label} onClick={a.action} style={{color:'#fff',background:'#0004',border:'1px solid #ffffff30',borderRadius:5,width:'85%',minHeight:26}}>{a.symbol}</button>)}
        {tableOpen&&<div dir="rtl" style={{position:'absolute',right:'100%',top:0,width:300,maxHeight:420,overflow:'auto',padding:12,background:'#f6f4ef',color:'#34312e',borderRadius:10,boxShadow:'0 4px 18px #0004',display:'grid',gap:8}}>
          <strong>استيراد جدول</strong><input type="file" accept=".csv,.tsv,.xlsx" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const rows=await readBoardTable(f);setTableRows(rows);setTableColumns((rows[0]||[]).map((_,i)=>i));setGroupColumn(-1);setTableError('')}catch{setTableError('تعذر قراءة الجدول');setTableRows([])}}}/>
          {tableError&&<span>{tableError}</span>}
          {tableRows.length>0&&<><span>الأعمدة الظاهرة</span>{tableRows[0].map((v,i)=><label key={i}><input type="checkbox" checked={tableColumns.includes(i)} onChange={e=>setTableColumns(old=>e.target.checked?[...old,i]:old.filter(n=>n!==i))}/>{v||'عمود '+(i+1)}</label>)}
          <label>التصنيف حسب <select value={groupColumn} onChange={e=>setGroupColumn(+e.target.value)}><option value={-1}>بدون تصنيف</option>{tableRows[0].map((v,i)=><option key={i} value={i}>{v||'عمود '+(i+1)}</option>)}</select></label>
          <label>حد الأحرف <input type="number" min="10" max="2000" value={textLimit} onChange={e=>setTextLimit(Math.max(10,Math.min(2000,+e.target.value)))}/></label>
          <small>معاينة: {tableRows.slice(1,4).map(row=>tableColumns.map(i=>row[i]||'').join(' | ').slice(0,textLimit)).join(' / ')}</small>
          <button disabled={!tableColumns.length||tableRows.length<2} onClick={()=>{const rows=tableRows.slice(1);if(groupColumn>=0)rows.sort((a,b)=>(a[groupColumn]||'').localeCompare(b[groupColumn]||''));const groups=[...new Set(rows.map(row=>row[groupColumn]||''))];const cols=Math.ceil(Math.sqrt(rows.length));const nr=Math.ceil(rows.length/cols);const cards=rows.map((row,i)=>({id:uid('card'),x:(i%cols)/cols+.01/cols,y:Math.floor(i/cols)/nr+.01/nr,w:.94/cols,h:.94/nr,text:tableColumns.map(j=>(tableRows[0][j]||'')+': '+(row[j]||'')).join('\n').slice(0,textLimit),color:CARD_COLORS[(groupColumn<0?i:groups.indexOf(row[groupColumn]||''))%CARD_COLORS.length]}));onChange({...board,cards:[...board.cards,...cards]});setTableOpen(false)}}>إضافة {tableRows.length-1} بطاقة</button></>}
          <button onClick={()=>setTableOpen(false)}>إغلاق</button>
        </div>}
        {postEdit&&<div dir="rtl" style={{position:'absolute',right:'100%',top:0,width:'min(280px,70vw)',padding:12,background:'#f6f4ef',color:'#34312e',zIndex:50,display:'grid',gap:8}}><strong>استديو المنشور</strong><div style={{minHeight:100,padding:16,background:'radial-gradient(ellipse at '+postLight+'% 35%, #f5dfb3, #38332c 85%)',color:'#fff8e8',display:'grid',placeItems:'center'}}><span style={{fontFamily:'cursive',fontSize:postSize,fontWeight:postWeight,transform:'skewX('+postTilt+'deg)',whiteSpace:'pre-wrap'}}>{postText||'اكتب هنا'}</span></div><textarea value={postText} onChange={e=>setPostText(e.target.value)} placeholder="نص المنشور"/><label>موضع الضوء <input type="range" min="0" max="100" value={postLight} onChange={e=>setPostLight(+e.target.value)}/></label><label>ميل الخط <input type="range" min="-20" max="20" value={postTilt} onChange={e=>setPostTilt(+e.target.value)}/></label><label>الحجم <input type="range" min="12" max="40" value={postSize} onChange={e=>setPostSize(+e.target.value)}/></label><label>السماكة <input type="range" min="100" max="900" step="100" value={postWeight} onChange={e=>setPostWeight(+e.target.value)}/></label><button disabled={!postText.trim()} onClick={()=>{const card={id:uid('card'),x:.25,y:.25,w:.5,h:.35,text:postText,color:'#38332c',postStyle:{light:postLight,tilt:postTilt,size:postSize,weight:postWeight}};onChange({...board,cards:[...board.cards,card]});setPostEdit(false)}}>تثبيت على السبورة</button><button onClick={()=>setPostEdit(false)}>إلغاء</button></div>}
        {layoutOpen&&<div dir="rtl" style={{position:'absolute',right:'100%',top:0,width:220,padding:12,background:'#f6f4ef',color:'#34312e',borderRadius:10,boxShadow:'0 4px 18px #0004',display:'grid',gap:8}}>
          <strong>مكتبة التخطيط</strong><select value={layout} onChange={e=>setLayout(e.target.value)}>{[['none','بلا تخطيط'],['grid','مربعات'],['dots','نقاط'],['lines','سطور'],['radial','دوائر شعاعية'],['quadrants','مصفوفة رباعية']].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>
          <label>لون القلم <input type="color" value={ink} onChange={e=>setInk(e.target.value)}/></label><label>التباعد <input type="range" min="8" max="100" value={spacing} onChange={e=>setSpacing(+e.target.value)}/></label><label>السماكة <input type="range" min=".5" max="5" step=".5" value={lineWidth} onChange={e=>setLineWidth(+e.target.value)}/></label><label>الشفافية <input type="range" min=".05" max="1" step=".05" value={inkOpacity} onChange={e=>setInkOpacity(+e.target.value)}/></label><button onClick={()=>setLayoutOpen(false)}>إغلاق</button>
        </div>}
      </div>}
      {/* the felt board */}
      <div data-part="whiteboard"
        ref={ref}
        data-wb-felt="1"
        onClick={onBoardClick}
        onPointerMove={onBoardMove}
        onPointerUp={onBoardUp}
        className="absolute rounded-[3px] overflow-hidden transition-[background-color] duration-300"
        style={{
          inset: 'var(--board-frame-w, 40px)',
          backgroundColor: 'var(--part-whiteboard)',
          backgroundImage: 'none',
          backgroundSize: `${Math.round(11 * bStyle.scalePct)}px`,
          // recessed into the frame: shadow under its top and left inner edges
          boxShadow: bare
            ? 'inset 0 2px 5px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(0,0,0,0.25)'
            : 'inset 0 3px 7px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(0,0,0,0.3)',
          cursor: pending ? 'crosshair' : undefined,
        }}
      >
        {/* the felt is a touch deeper in the middle, lighter toward its edges */}
        <span
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none ${bare ? 'hidden' : ''}`}
          style={{
            background: `radial-gradient(ellipse 72% 70% at 50% 50%, rgba(0,0,0,${(lightBoard ? 0.13 : 0.3) * edgeK}) 0%, rgba(0,0,0,${
              (lightBoard ? 0.05 : 0.12) * edgeK
            }) 55%, rgba(0,0,0,0) 100%)`,
          }}
        />
        {layout!=='none'&&!bare&&<svg aria-hidden="true" className="absolute inset-0 pointer-events-none" width="100%" height="100%" style={{opacity:inkOpacity}} stroke={ink} strokeWidth={lineWidth} fill="none">
          <defs><pattern id={patternId} width={spacing} height={spacing} patternUnits="userSpaceOnUse">{layout==='dots'?<circle cx={spacing/2} cy={spacing/2} r={lineWidth} fill={ink} stroke="none"/>:<path d={layout==='lines'?'M0 0H'+spacing:'M0 '+spacing+'V0H'+spacing}/>}</pattern></defs>
          {['grid','dots','lines'].includes(layout)&&<rect width="100%" height="100%" fill={'url(#'+patternId+')'} stroke="none"/>}
          {layout==='quadrants'&&<><path d={'M'+box.w/2+' 0V'+box.h+' M0 '+box.h/2+'H'+box.w}/></>}
          {layout==='radial'&&<g transform={'translate('+box.w/2+' '+box.h/2+')'}>{Array.from({length:Math.floor(Math.min(box.w,box.h)/2/spacing)},(_,i)=><circle key={i} r={(i+1)*spacing}/>)}{Array.from({length:12},(_,i)=><path key={i} d={'M0 0H'+Math.min(box.w,box.h)/2} transform={'rotate('+i*30+')'}/>)}</g>}
        </svg>}
        {/* cards */}
        {layered.map((c) => {
          const post=(c as typeof c & {postStyle?:{light:number;tilt:number;size:number;weight:number}}).postStyle;
          const live = moving?.kind === 'card' && moving.id === c.id && moving.moved;
          const x = live ? Math.max(0, Math.min(1 - c.w, moving!.x - (moving!.offX ?? 0))) : c.x;
          const y = live ? Math.max(0, Math.min(1 - c.h, moving!.y - (moving!.offY ?? 0))) : c.y;
          const on = sel?.kind === 'card' && sel.id === c.id;
          return (
            <div
              key={c.id}
              data-wb="card"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).tagName === 'TEXTAREA') return;
                e.stopPropagation();
                const p = local(e);
                setSel({ kind: 'card', id: c.id });
                setMoving({ kind: 'card', id: c.id, x: p.x, y: p.y, moved: false, offX: p.x - c.x, offY: p.y - c.y });
                ref.current?.setPointerCapture?.(e.pointerId);
              }}
              onClick={(e) => e.stopPropagation()}
              className={`absolute ${c.url ? '' : 'p-[6%]'} cursor-grab active:cursor-grabbing ${on ? 'ring-2 ring-[#C5A572]' : ''}`}
              style={{
                left: px(x, 'x'),
                top: px(y, 'y'),
                width: px(c.w, 'x'),
                height: px(c.h, 'y'),
                background: c.url ? `center / cover no-repeat url(${c.url})` : post ? 'radial-gradient(ellipse at '+post.light+'% 35%, #e5cda0, #38332c 85%)' : c.color,
                boxShadow: live
                  ? `${shX * 2}px ${shY * 3}px 18px rgba(0,0,0,0.5)`
                  : `${shX}px ${shY}px 9px rgba(0,0,0,0.42), ${Math.round(shX / 3)}px ${Math.round(shY / 3)}px 2px rgba(0,0,0,0.35)`,
              }}
            >
              {!c.url && <textarea aria-label="نص البطاقة" value={c.text||''} onChange={e=>onChange({...board,cards:board.cards.map(b=>b.id===c.id?{...b,text:e.target.value}:b)})} onPointerDown={e=>e.stopPropagation()} style={{position:'absolute',inset:'8%',width:'84%',height:'84%',resize:'none',background:'transparent',color:post?'#fff8e8':'#34312e',fontFamily:post?'cursive':undefined,fontSize:post?.size||14,fontWeight:post?.weight||400,transform:post?'skewX('+post.tilt+'deg)':undefined,textAlign:'center',border:0}}/>}
              {!c.url && (
                // a photo-card's pressed inner border: the paper has a frame and a wider foot
                <span aria-hidden="true" className="absolute pointer-events-none border border-black/10" style={{ inset: '4% 4% 15% 4%', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.5)' }} />
              )}
            </div>
          );
        })}

        {/* threads, stretched straight between their pins */}
        <svg className="absolute inset-0 w-full h-full overflow-visible" style={{ pointerEvents: 'none' }}>
          {board.threads.map((t) => {
            const a = movingPos(t.a) || pinPos(t.a);
            const b = movingPos(t.b) || pinPos(t.b);
            if (!a || !b) return null;
            const on = sel?.kind === 'thread' && sel.id === t.id;
            return (
              <g key={t.id}>
                <line x1={px(a.x, 'x')} y1={px(a.y, 'y') + 2} x2={px(b.x, 'x')} y2={px(b.y, 'y') + 2} stroke="rgba(0,0,0,0.45)" strokeWidth={2} />
                <line
                  x1={px(a.x, 'x')}
                  y1={px(a.y, 'y')}
                  x2={px(b.x, 'x')}
                  y2={px(b.y, 'y')}
                  stroke={t.color}
                  strokeWidth={on ? 2.6 : 1.6}
                  strokeLinecap="round"
                />
                {/* a wide clear line to tap */}
                <line
                  data-wb="thread"
                  x1={px(a.x, 'x')}
                  y1={px(a.y, 'y')}
                  x2={px(b.x, 'x')}
                  y2={px(b.y, 'y')}
                  stroke="transparent"
                  strokeWidth={12}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSel({ kind: 'thread', id: t.id });
                  }}
                />
              </g>
            );
          })}
          {pending &&
            (() => {
              const a = pinPos(pending.from);
              if (!a) return null;
              return (
                <line
                  x1={px(a.x, 'x')}
                  y1={px(a.y, 'y')}
                  x2={px(pending.x, 'x')}
                  y2={px(pending.y, 'y')}
                  stroke={threadColor}
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  strokeLinecap="round"
                />
              );
            })()}
        </svg>

        {/* pins */}
        {board.pins.map((p) => {
          const at = movingPos(p.id) || pinPos(p.id);
          if (!at) return null;
          const on = sel?.kind === 'pin' && sel.id === p.id;
          const lifted = moving?.kind === 'pin' && moving.id === p.id && moving.moved;
          return (
            <button
              key={p.id}
              type="button"
              data-wb="pin"
              aria-label="دبوس — اضغطي يطلع منه خيط، واسحبيه يتحرك"
              onPointerDown={(e) => {
                e.stopPropagation();
                const q = local(e);
                setMoving({ kind: 'pin', id: p.id, x: q.x, y: q.y, moved: false });
                ref.current?.setPointerCapture?.(e.pointerId);
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer"
              style={{
                left: px(at.x, 'x'),
                top: px(at.y, 'y'),
                zIndex: 5,
                // the chosen pin glows softly
                filter: on ? 'brightness(1.12)' : undefined,
              }}
            >
              <PushPin color={p.color} lean={leanAt(at.x, at.y)} lifted={lifted} />
            </button>
          );
        })}

        {/* the new pin on its way from the dish */}
        {moving?.kind === 'new' && moving.moved && (
          <span className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ left: px(moving.x, 'x'), top: px(moving.y, 'y'), zIndex: 6 }}>
            <PushPin color={pinColor} lean={leanAt(moving.x, moving.y)} lifted />
          </span>
        )}

        {/* two pins lying side by side in the bottom-left corner: take one and another lies there */}
        {(!bare || pins) && <div
          data-wb="dish"
          className="absolute left-3 bottom-2 flex flex-row items-end gap-3"
          style={{ zIndex: 7 }}
          title="اسحبي دبوس — يطلع غيره مكانه"
        >
          {[0, 1].map((i) => (
            <button
              key={i}
              type="button"
              aria-label="دبوس جديد — اسحبيه على اللوح"
              onPointerDown={(e) => {
                e.stopPropagation();
                const q = local(e);
                setMoving({ kind: 'new', id: String(i), x: q.x, y: q.y, moved: false });
                ref.current?.setPointerCapture?.(e.pointerId);
              }}
              className="cursor-grab active:cursor-grabbing"
            >
              <PushPin color={pinColor} {...(bare ? { lean: { x: 0, y: 0 }, size: 22 } : { lying: 0, size: 13 })} />
            </button>
          ))}
        </div>}
      </div>


      {/* the floating trash can: drag a pin, card or picture onto it to delete it (only the board in view shows it) */}
      {listening &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={trashRef}
            data-wb="trash"
            aria-label="سلة المهملات — اسحبي أي شيء عليها ليُحذف"
            title="سلة المهملات — اسحبي أي شيء عليها ليُحذف"
            className={`hidden sm:flex fixed right-[150px] bottom-6 z-[46] w-14 h-14 rounded-full items-center justify-center pointer-events-none transition-all duration-150 backdrop-blur-md ring-1 ring-white/20 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.6)] ${
              trashHot ? 'bg-[#9A2626] text-white scale-125 shadow-[0_0_0_5px_rgba(154,38,38,0.35)]' : 'bg-black/60 text-[#F3EFE6]/85'
            }`}
          >
            <Trash2 className="w-6 h-6" />
          </div>,
          document.body
        )}

      {/* the board's bar: pin settings, card colour, remove, picture, card, push the books aside */}
      <div className="absolute top-[18px] right-[24px] flex items-center gap-2 pointer-events-auto" data-wb="bar">
        <div className="relative flex items-center gap-1.5">
          {selCard && !selCard.url && (
            <div className="flex items-center gap-1.5 rounded-full bg-[#1A1917]/80 px-2 py-1">
              <span className="text-[10px] font-alexandria text-[#F3EFE6]/80 ml-1">لون البطاقة</span>
              {CARD_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => recolor(c)}
                  aria-label={`لون ${c}`}
                  aria-pressed={selColor === c}
                  className={`w-4 h-4 rounded-full border border-white/25 cursor-pointer ${selColor === c ? 'ring-2 ring-[#C5A572]' : ''}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}
          {sel && (
            <button
              type="button"
              onClick={remove}
              aria-label="شيلي المحدد"
              title="شيلي المحدد"
              className="w-7 h-7 rounded-full bg-[#1A1917]/80 flex items-center justify-center text-[#F3B4AE] hover:bg-[#1A1917] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) addImage(f);
                  e.target.value = '';
                  
                }}
              />
          {pinMenu && (
            <div
              className="absolute top-0 right-0 z-30 w-[260px] rounded-2xl bg-[#1A1917]/95 border border-white/10 shadow-2xl p-3 space-y-3 text-[#F3EFE6] font-alexandria"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: 'صورة', icon: <ImageIcon className="w-4 h-4" />, on: () => fileRef.current?.click() },
                  {
                    label: 'بطاقة',
                    icon: <Plus className="w-4 h-4" />,
                    on: () => {
                      addCard();
                      setPinMenu(false);
                    },
                  },
                ].map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={a.on}
                    className="h-14 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center justify-center gap-1 text-[10px] cursor-pointer"
                  >
                    {a.icon}
                    {a.label}
                  </button>
                ))}
              </div>
              <div>
                <p className="text-[10px] text-[#F3EFE6]/70 mb-1.5">{sel?.kind === 'pin' ? 'لون الدبوس المحدد' : 'لون الدبابيس'}</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {PIN_COLORS.map((c) => {
                    const cur = sel?.kind === 'pin' ? selColor : pinColor;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setPinColor(c);
                          if (sel?.kind === 'pin') recolor(c);
                        }}
                        aria-label={`لون ${c}`}
                        aria-pressed={cur === c}
                        className={`w-7 h-7 rounded-full border border-white/20 cursor-pointer ${cur === c ? 'ring-2 ring-[#C5A572]' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-[10px] text-[#F3EFE6]/70 mb-1.5">{sel?.kind === 'thread' ? 'لون الخيط المحدد' : 'لون الخيط الجديد'}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {THREAD_COLORS.map((c) => {
                    const cur = sel?.kind === 'thread' ? selColor : threadColor;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => (sel?.kind === 'thread' ? recolor(c) : setThreadColor(c))}
                        aria-label={`لون الخيط ${c}`}
                        aria-pressed={cur === c}
                        className={`w-5 h-2 rounded-full cursor-pointer ${cur === c ? 'ring-2 ring-[#C5A572]' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    );
                  })}
                  <label className="relative w-6 h-6 rounded-full cursor-pointer overflow-hidden border border-white/30" title="أي لون">
                    <span className="absolute inset-0" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} />
                    <input
                      type="color"
                      aria-label="لون الخيط — أي لون"
                      value={(sel?.kind === 'thread' ? selColor : threadColor) || '#D9D6D0'}
                      onChange={(e) => (sel?.kind === 'thread' ? recolor(e.target.value) : setThreadColor(e.target.value))}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
              {board.threads.length > 0 && (
                <div>
                  <p className="text-[10px] text-[#F3EFE6]/70 mb-1.5">الخيوط — اختاري خيط تلوّنينه</p>
                  <div className="flex flex-wrap gap-1.5 max-h-[96px] overflow-auto">
                    {board.threads.map((t, k) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSel({ kind: 'thread', id: t.id })}
                        aria-pressed={sel?.kind === 'thread' && sel.id === t.id}
                        className={`h-6 px-2 rounded-full text-[10px] flex items-center gap-1 cursor-pointer border ${
                          sel?.kind === 'thread' && sel.id === t.id ? 'border-[#C5A572] bg-white/10' : 'border-white/15'
                        }`}
                      >
                        <span className="w-4 h-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                        خيط {k + 1}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {pending && (
        <p className={`absolute bottom-3 inset-x-0 text-center text-[10px] pointer-events-none ${lightBoard ? 'text-[#1A1917]/70' : 'text-[#F3EFE6]/80'}`}>
          اضغطي على دبوس ثاني، أو على أي مكان في اللوح يحط دبوس ويثبت الخيط · Esc يلغي
        </p>
      )}
    </div>
  );

  /** While a pin is being dragged, where it is now. */
  function movingPos(id: string) {
    if (moving?.kind === 'pin' && moving.id === id && moving.moved) return { x: moving.x, y: moving.y };
    return null;
  }
};
