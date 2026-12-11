/**
 * The far side of the sahifa desk: three free books in a pile — a square one, a tall one and a wide one.
 * Drag the top book aside and let go: it slides to the bottom of the pile and the next one comes up.
 * Double-click (or «فتح») opens the top book to write in it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NotebookIdentity } from './NotebookIdentity';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { A5_PAGE_RATIO, DeskBook, DeskBookShape } from '../types';
import { NOTEBOOK_FRAME_DEFAULT, readParts, useParts } from '../utils/partsStore';
import { fitBox } from '../utils/screenFrame';
import { playPaperRustleSound } from './ProjectNotebookView';
import { playSettle, RubHandle } from '../utils/deskSounds';
import { PatternLayer } from './PatternLayer';
import { generateProcedural } from '../utils/proceduralMaterials';
import {
  DESK_BOOK_MATERIAL_EVENT,
  DeskBookMaterialDrop,
  READY_COVERS,
  READY_TEXTURES,
  readyCoverById,
  readyTextureById,
} from '../utils/readyTextures';


/** The books are bound in cloth, in Lama's palette (unless she lays another material on one). */
export const BOOK_CLOTH_COLORS: Record<string, string> = {
  'desk-square': '#745745', // Grounded
  'desk-portrait': '#573E3E', // Carnelian
  'desk-landscape': '#6D6C62', // Thunderous
};
const materialOf = (b: DeskBook) => b;
const clothOf = (b: DeskBook) => !b.coverPicture && !b.coverTexture && !b.coverImageUrl;

/** Cover look: colour, then a picture, then a lit texture blended over it. */
export const coverStyle = (b: DeskBook): React.CSSProperties => {
  const m = materialOf(b);
  const pic = m.coverImageUrl || readyCoverById(m.coverPicture)?.url;
  return {
    backgroundColor: b.color,
    backgroundImage: pic ? `url(${pic})` : `linear-gradient(135deg, ${b.color}, ${b.color}DD)`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
};
const CoverTexture: React.FC<{ book: DeskBook }> = ({ book }) => {
  const tex = readyTextureById(materialOf(book).coverTexture);
  return (
    <>
      {clothOf(book) && (
        // book cloth: the weave laid over the book's colour
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-[inherit] pointer-events-none"
          style={{ backgroundImage: `url(${generateProcedural('cloth', '#808080', 256)})`, backgroundSize: '128px', mixBlendMode: 'overlay', opacity: 0.85 }}
        />
      )}
      {tex && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-[inherit] pointer-events-none"
          style={{ backgroundImage: `url(${tex.shade})`, backgroundSize: '320px', mixBlendMode: 'soft-light', opacity: 0.95 }}
        />
      )}
      <PatternLayer kind={book.coverPattern} className="rounded-[inherit]" />
    </>
  );
};

/** The rule: a book is never opened from its shorter measure. The binding runs along the longer
 *  measure — a wide book (the width is the longer measure) opens from its width, bottom to top;
 *  a tall or square book opens to the left, bound along its height. */
const ruleDir = (shape: DeskBookShape): 'up' | 'left' => (SHAPE[shape].ratio > 1 ? 'up' : 'left');
/** Which way this book opens: her choice, or the rule. */
const openDirOf = (b: DeskBook): 'up' | 'left' | 'right' => {
  const rule = ruleDir(b.shape);
  // never from the shorter measure: a wide book always opens upward; the others only sideways
  if (rule === 'up') return 'up';
  return b.openDir === 'right' ? 'right' : 'left';
};
const opensUpBook = (b: DeskBook) => openDirOf(b) === 'up';
const OPEN_DIR_LABEL = { up: 'لفوق', left: 'لليسار', right: 'لليمين' } as const;

/** Width ÷ height of each book. All three share the sahifa notebook's height. */
const SHAPE: Record<DeskBookShape, { ratio: number; label: string }> = {
  square: { ratio: 1, label: 'مربّع' },
  portrait: { ratio: 1 / 1.5, label: 'مستطيل بالطول' },
  landscape: { ratio: 1.5, label: 'مستطيل بالعرض' },
};

/** The sahifa notebook's height on this screen: its margins, with the A5 page shape kept inside (as ProjectNotebookView). */
const notebookHeight = () => {
  if (typeof window === 'undefined') return 480;
  const m = readParts().frames?.notebook ?? NOTEBOOK_FRAME_DEFAULT;
  return fitBox(m, window.innerWidth, window.innerHeight, 2 / A5_PAGE_RATIO).h;
};

const useNotebookHeight = () => {
  const parts = useParts();
  const [h, setH] = useState(notebookHeight);
  useEffect(() => {
    const on = () => setH(notebookHeight());
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [parts.frames?.notebook]);
  return h;
};

/** Where each layer of the pile rests (a slightly untidy stack), as a share of the book height. */
const REST = [
  { x: 0, y: 0, r: -1.5 },
  { x: 0.035, y: 0.02, r: 2 },
  { x: -0.03, y: 0.04, r: -3 },
];

export const DEFAULT_DESK_BOOKS: DeskBook[] = [
  { id: 'desk-square', shape: 'square', title: '', color: BOOK_CLOTH_COLORS['desk-square'], pages: ['', ''] },
  { id: 'desk-portrait', shape: 'portrait', title: '', color: BOOK_CLOTH_COLORS['desk-portrait'], pages: ['', ''] },
  { id: 'desk-landscape', shape: 'landscape', title: '', color: BOOK_CLOTH_COLORS['desk-landscape'], pages: ['', ''] },
];

const SEND_AWAY_PX = 110;

export const DeskBooks: React.FC<{
  shelfMode?:boolean;
  books: DeskBook[] | undefined;
  onChange: (books: DeskBook[]) => void;
  onBookOptions?: (id: string) => void;
  isDark: boolean;
  /** Paper and leather sounds (follows the notebook's sound setting). */
  soundOn?: boolean;
  /** The books put away on the shelf at the bottom, small, leaving the board free. */
  shelved?: boolean;
  onUnshelve?: () => void;
  /** Dragged to the left: the books move aside. */
  onShelve?: () => void;
}> = ({ shelfMode=false, books: booksProp, onChange, onBookOptions, isDark, soundOn = true, shelved = false, onUnshelve, onShelve }) => {
  const books = booksProp && booksProp.length ? booksProp : DEFAULT_DESK_BOOKS;
  useEffect(() => {
    if (!booksProp?.length || booksProp.every((b) => b.clothV === 1)) return;
    onChange(
      booksProp.map((b) =>
        b.clothV === 1
          ? b
          : {
              ...b,
              coverPicture: undefined,
              coverTexture: undefined,
              coverImageUrl: undefined,
              color: BOOK_CLOTH_COLORS[b.id] || b.color,
              clothV: 1,
            }
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booksProp]);
  const fullH = useNotebookHeight();const H=shelfMode?Math.min(fullH,Math.max(110,window.innerWidth*.38)):fullH;
  const sizeOf = (shape: DeskBookShape) => ({ w: Math.round(H * SHAPE[shape].ratio), h: Math.round(H) });
  const rub = useRef<RubHandle | null>(null);
  const lastMove = useRef<{ x: number; y: number; t: number } | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  const start = useRef<{ x: number; y: number; id: string } | null>(null);
  const lastTap = useRef<{ id: string; x: number; y: number; time: number } | null>(null);

  const [identityId,setIdentityId]=useState<string|null>(null);
  const identityBook=books.find(b=>b.id===identityId);
  const identityPanel=identityBook?createPortal(<React.Fragment key={identityBook.id}><NotebookIdentity book={identityBook} onChange={b=>onChange(books.map(x=>x.id===b.id?b:x))} onClose={()=>setIdentityId(null)}/></React.Fragment>,document.body):null;
  const identityButton=createPortal(<button className="fixed bottom-20 right-4 z-[90] rounded-lg bg-[#534438] text-white px-3 py-2 shadow" onClick={()=>setIdentityId(openId||books[0].id)}>هوية الدفتر</button>,document.body);
  const top = books[0];

  const sendTopToBottom = () => {
    if (books.length < 2) return;
    onChange([...books.slice(1), books[0]]);
  };

  const onDown = (e: React.PointerEvent, id: string) => {
    if (id !== top.id || e.button !== 0 || (e.target as HTMLElement).closest('button,input')) return;
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* not a live pointer */
    }
    start.current = { x: e.clientX, y: e.clientY, id };
    lastMove.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    rub.current?.stop();
    // (no rubbing sound while dragging — she asked for quiet)
    setDrag({ id, dx: 0, dy: 0 });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    e.stopPropagation();
    const now = performance.now();
    if (lastMove.current) {
      const dt = Math.max(1, now - lastMove.current.t);
      const speed = Math.hypot(e.clientX - lastMove.current.x, e.clientY - lastMove.current.y) / dt;
      rub.current?.update(speed);
    }
    lastMove.current = { x: e.clientX, y: e.clientY, t: now };
    setDrag({ id: start.current.id, dx: e.clientX - start.current.x, dy: e.clientY - start.current.y });
  };
  const onUp = (e: React.PointerEvent) => {
    if (!start.current) return;
    e.stopPropagation();
    const d = drag;
    start.current = null;
    lastMove.current = null;
    setDrag(null);
    if (d && onShelve && d.dx < -SEND_AWAY_PX && Math.abs(d.dx) > Math.abs(d.dy) * 1.4) {
      // pulled to the left: all the books move aside
      rub.current?.stop();
      rub.current = null;
      playSettle(soundOn);
      onShelve();
    } else if (d && Math.hypot(d.dx, d.dy) > SEND_AWAY_PX) {
      // slide under the pile: drop its layer first, then move it to the end
      rub.current?.update(1.2);
      setLeaving(d.id);
      window.setTimeout(() => {
        rub.current?.stop();
        rub.current = null;
        playSettle(soundOn);
        sendTopToBottom();
        setLeaving(null);
      }, 300);
    } else {
      rub.current?.stop();
      rub.current = null;
    }
  };

  useEffect(() => () => rub.current?.stop(), []);

  // a swatch from the materials folder, let go on one of the books: that book wears it
  const booksRef = useRef(books);
  booksRef.current = books;
  useEffect(() => {
    const on = (e: Event) => {
      const { bookId, item, url } = (e as CustomEvent<DeskBookMaterialDrop>).detail;
      const list = booksRef.current;
      const b = list.find((x) => x.id === bookId);
      if (!b) return;
      // a picture or a texture replaces what the book wore; a clear layer lies over it
      const next: DeskBook =
        item.kind === 'pattern'
          ? { ...b, coverPattern: item.id === 'none' ? undefined : (item.id as DeskBook['coverPattern']) }
          : item.kind === 'cover'
          ? url
            ? { ...b, coverImageUrl: url, coverPicture: undefined, coverTexture: undefined } // one of her own pictures
            : { ...b, coverPicture: item.id, coverImageUrl: undefined, coverTexture: undefined }
          : { ...b, coverTexture: item.id, coverPicture: undefined, coverImageUrl: undefined };
      playSettle(soundOn);
      onChange(list.map((x) => (x.id === bookId ? next : x)));
    };
    window.addEventListener(DESK_BOOK_MATERIAL_EVENT, on);
    return () => window.removeEventListener(DESK_BOOK_MATERIAL_EVENT, on);
  }, [onChange, soundOn]);

  // ── Opening in place ────────────────────────────────────────────────
  // The opened book never leaves its spot in the pile, never changes size and keeps its tilt.
  // Its front cover swings over on the spine (the book's right edge) and lands on the table.
  // The swing is a spring (mass ∝ the cover's size); the cover cannot pass through the table, so it
  // bumps softly when it lands. If the open spread does not fit the screen, the *view* steps back
  // (the whole desk scales together), the book itself is not resized.
  const rootRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ w: number; h: number }>({ w: 1000, h: 640 });
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const read = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, []);

  const [swing, setSwing] = useState(0); // 0 = closed, 1 = cover lying open on the table
  const swingRef = useRef({ x: 0, v: 0, target: 0, raf: 0, landed: true });
  const runSwing = (target: 0 | 1, mass: number, onRest?: () => void) => {
    const s = swingRef.current;
    cancelAnimationFrame(s.raf);
    s.target = target;
    s.landed = false;
    const k = 120; // stiffness
    const c = 2 * Math.sqrt(k * mass) * 0.62; // under-damped: it accelerates, then settles
    let last = performance.now();
    const step = (now: number) => {
      let dt = Math.min(0.1, (now - last) / 1000); // real time, even on a slow device
      last = now;
      // integrate in small sub-steps for stability
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240);
        const a = (-k * (s.x - s.target) - c * s.v) / mass;
        s.v += a * h;
        s.x += s.v * h;
        // the table (x = 1) and the page block (x = 0) stop the cover: a soft, heavy bump
        if (s.x > 1 || s.x < 0) {
          s.x = s.x > 1 ? 1 : 0;
          if (!s.landed && Math.abs(s.v) > 0.25) playSettle(soundOn);
          s.landed = true;
          s.v = -s.v * 0.18;
        }
        dt -= h;
      }
      setSwing(s.x);
      if (Math.abs(s.v) < 0.01 && Math.abs(s.x - s.target) < 0.001) {
        s.x = s.target;
        s.v = 0;
        setSwing(s.x);
        onRest?.();
        return;
      }
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(swingRef.current.raf), []);

  const open = books.find((b) => b.id === openId) || null;
  const massOf = (b: DeskBook) => 0.75 + 0.35 * SHAPE[b.shape].ratio;
  const openBook = (id: string) => {
    if (openId) return;
    const b = books.find((x) => x.id === id);
    if (!b) return;
    rub.current?.stop();
    playPaperRustleSound(soundOn);
    swingRef.current.x = 0;
    swingRef.current.v = 0;
    setSwing(0);
    setOpenId(id);
    setClosingId(null);
    runSwing(1, massOf(b));
  };
  const closeBook = (then?: () => void) => {
    if (!open || closingId) return;
    playPaperRustleSound(soundOn);
    setClosingId(open.id);
    runSwing(0, massOf(open), () => {
      setClosingId(null);
      setOpenId(null);
      then?.();
    });
  };
  /** Pull the open book up: it closes and goes to the back of the pile. */
  const upStart = useRef<{ y: number; x: number } | null>(null);
  const sendBack = () => {
    const list = booksRef.current;
    if (list.length < 2) return;
    playSettle(soundOn);
    onChange([...list.slice(1), list[0]]);
  };
  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBook();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The camera: centre the open spread and step back only if it would not fit.
  const camera = (() => {
    if (!open) return { s: 1, tx: 0, ty: 0 };
    const layer = books.findIndex((b) => b.id === open.id);
    const rs = REST[Math.min(Math.max(layer, 0), REST.length - 1)];
    const { w, h } = sizeOf(open.shape);
    const rad = (rs.r * Math.PI) / 180;
    const dirOpen = openDirOf(open);
    const up = dirOpen === 'up';
    const side = dirOpen === 'right' ? 1 : -1; // where the open cover lies
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // spread centre: the spine — half a cover right of the book's centre (or above it, for the tall
    // book that opens upward) — in the book's tilt
    const fx = rs.x * H + (up ? (h / 2) * sin : side * (w / 2) * cos);
    const fy = rs.y * H + (up ? -(h / 2) * cos : side * (w / 2) * sin);
    const sw = up ? w : 2 * w; // the open spread
    const sh = up ? 2 * h : h;
    const bw = sw * Math.abs(cos) + sh * Math.abs(sin);
    const bh = sw * Math.abs(sin) + sh * Math.abs(cos);
    // room kept free above (the page's top bar + the book's own bar) and below (page turning)
    const TOP = 104;
    const BOTTOM = 52;
    const fitted = Math.min(1, Math.max(1, room.w - 24) / bw, Math.max(1, room.h - TOP - BOTTOM) / bh);
    const p = Math.max(0, Math.min(1, swing));
    const s = 1 + (fitted - 1) * p;
    const cy = (TOP - BOTTOM) / 2;
    return { s, tx: -fx * s * p, ty: (cy - fy * s) * p };
  })();
  const uiOn = !!open && !closingId && swing > 0.6;

  // The pushed-aside pile's paper edge: as tall as the screen, flush against the side rail (it is
  // drawn outside the desk card, which would otherwise clip it short)
  const railRight = typeof document !== 'undefined' ? Math.max(40, ...Array.from(document.querySelectorAll('aside')).map((el) => el.getBoundingClientRect()).filter((r) => r.left < 8).map((r) => r.right)) : 40;
  const shelfEdge =
    shelved && !openId && typeof document !== 'undefined'
      ? createPortal(
          <button
            type="button"
            aria-label="رجّعي الكتب"
            title="رجّعي الكتب مكانها"
            onClick={() => onUnshelve?.()}
            className="fixed top-0 bottom-0 z-[34] cursor-pointer"
            style={{
              left: railRight,
              width: 9,
              background: `linear-gradient(90deg, ${books[0]?.color || '#6B5B4A'} 0 2px, #D9D4C8 2px 3px, #F1EEE6 3px 5px, #D9D4C8 5px 6px, #F1EEE6 6px 8px, rgba(0,0,0,0.25) 8px 9px)`,
              boxShadow: '2px 0 6px rgba(0,0,0,0.35)',
            }}
          />,
          document.body
        )
      : null;

  if(shelfMode&&!open)return <div ref={rootRef} style={{display:'flex',alignItems:'end',gap:5,minHeight:150,overflowX:'auto',padding:'8px 4px 0'}}>{identityButton}{identityPanel}{books.map((b,i)=><div key={b.id} className="relative"><button onContextMenu={e=>{if(onBookOptions){e.preventDefault();onBookOptions(b.id)}}} onClick={()=>openBook(b.id)} style={{...coverStyle(b),position:'relative',width:36,flexShrink:0,height:110+(i%3)*12,borderRadius:'3px 2px 2px 3px',boxShadow:'inset 4px 0 5px #0004,2px 2px 4px #0005',color:'#fff5df',writingMode:'vertical-rl',padding:6}}>{b.title||'دفتر '+(i+1)}</button>
    {onBookOptions && <button type="button" className="absolute inset-x-0 top-0 rounded-t bg-black/55 text-white" aria-label={`خيارات ${b.title || 'دفتر '+(i+1)}`} onClick={()=>onBookOptions(b.id)}>⋯</button>}</div>)}</div>;
  return (
    <div ref={rootRef} dir="rtl" className="absolute inset-0 select-none overflow-hidden pointer-events-none" style={shelfMode?{position:"fixed",zIndex:100,background:"#40372e",pointerEvents:"auto"}:undefined}>{identityButton}{identityPanel}
      {shelfEdge}
      <p
        className="absolute bottom-3 inset-x-0 text-center text-[10px] text-[#8A8378] dark:text-[#9A9285] pointer-events-none transition-opacity duration-300"
        style={{ opacity: open || shelved ? 0 : 1 }}
      >
        اسحب الكتاب اللي فوق على جنب ينزل تحت الكومة · ضغطتين تفتحه
      </p>

      {/* The pile (the whole scene moves together when the view steps back) */}
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: 0,
          height: 0,
          transform: `translate(${camera.tx}px, ${camera.ty}px) scale(${camera.s})`,
          transformOrigin: '0 0',
        }}
      >
        {books
          .map((b, layer) => ({ b, layer }))
          .reverse() // draw the bottom first
          .map(({ b, layer }) => {
            const size = sizeOf(b.shape);
            const restShare = REST[Math.min(layer, REST.length - 1)];
            // pushed aside: the books keep their size and slide off to the left, straight,
            // until only a sliver (2%) of each one's edge is left on the board
            const onShelf = shelved && !openId;
            const rest = onShelf
              ? {
                  // fully off the card: the shelf edge is drawn full-screen beside the rail instead
                  x: -room.w / 2 - size.w / 2 - 40,
                  y: restShare.y * H,
                  r: 0,
                }
              : { x: restShare.x * H, y: restShare.y * H, r: restShare.r };
            const isTop = layer === 0;
            const isOpen = openId === b.id;
            const dragging = drag?.id === b.id;
            const isLeaving = leaving === b.id;
            const dx = dragging ? drag!.dx : 0;
            const dy = dragging ? drag!.dy : 0;
            const canTouch = isTop && !openId && !onShelf;
            return (
              <div
                key={b.id}
                data-desk-book={b.id}
                data-desk-book-title={b.title}
                role={canTouch ? 'button' : undefined}
                tabIndex={canTouch ? 0 : -1}
                aria-label={canTouch ? `${b.title} — اسحبه على جنب أو اضغط مرتين لفتحه` : b.title}
                onPointerDown={(e) => {
                  if (canTouch) onDown(e, b.id);
                  else if (isOpen && !closingId && !(e.target as HTMLElement).closest?.('textarea,input,button,[contenteditable]')) upStart.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerMove={onMove}
                onPointerUp={(e) => {
                  if (isOpen && upStart.current) {
                    const dy = e.clientY - upStart.current.y;
                    const dx = e.clientX - upStart.current.x;
                    upStart.current = null;
                    // pulled up: close it and send it to the back
                    if (dy < -70 && Math.abs(dy) > Math.abs(dx)) closeBook(sendBack);
                    return;
                  }
                  const first = start.current;
                  if (e.pointerType === 'touch' && first?.id === b.id && Math.hypot(e.clientX - first.x, e.clientY - first.y) < 8) {
                    const tap = lastTap.current;
                    if (tap?.id === b.id && e.timeStamp - tap.time < 340 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 22) {
                      lastTap.current = null;
                      openBook(b.id);
                    } else {
                      lastTap.current = { id: b.id, x: e.clientX, y: e.clientY, time: e.timeStamp };
                    }
                  } else {
                    lastTap.current = null;
                  }
                  onUp(e);
                }}
                onPointerCancel={onUp}
                onContextMenu={(e) => {
                  if (!onBookOptions || (e.target as HTMLElement).closest('textarea,input')) return;
                  e.preventDefault();
                  onBookOptions(b.id);
                }}
                onDoubleClick={(e) => {
                  if (!onShelf && !(e.target as HTMLElement).closest('button,input,textarea')) openBook(b.id);
                }}
                onClick={() => onShelf && onUnshelve?.()}
                onKeyDown={(e) => {
                  if (!canTouch) return;
                  if (e.key === 'Enter') openBook(b.id);
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    playSettle(soundOn);
                    sendTopToBottom();
                  }
                }}
                title={onShelf ? 'رجّعي الكتب مكانها' : undefined}
                className={`absolute rounded-[6px] pointer-events-auto ${canTouch ? 'cursor-grab active:cursor-grabbing' : onShelf ? 'cursor-pointer' : ''}`}
                style={{
                  width: size.w,
                  height: size.h,
                  left: -size.w / 2,
                  top: -size.h / 2,
                  zIndex: isLeaving ? 0 : isOpen ? 20 : 10 - layer,
                  transform: `translate(${rest.x + dx}px, ${rest.y + dy - (isOpen ? 18 : 0)}px) rotate(${rest.r + (dragging ? dx / 40 : 0)}deg)`,
                  transition: dragging ? 'none' : 'transform 520ms cubic-bezier(0.22,1,0.36,1)',
                  ...coverStyle(b),
                  boxShadow: dragging
                    ? '0 26px 40px -14px rgba(0,0,0,0.45)'
                    : '0 10px 22px -10px rgba(0,0,0,0.4), 0 2px 4px rgba(0,0,0,0.15)',
                  touchAction: 'none',
                  // the cover hinges on the spine: look at it from straight above the spine
                  perspective: isOpen ? Math.round(size.h * 3.2) : undefined,
                  perspectiveOrigin: isOpen
                    ? opensUpBook(b)
                      ? '50% 0px'
                      : openDirOf(b) === 'right'
                        ? `${size.w}px 50%`
                        : '0px 50%'
                    : undefined,
                }}
              >
                <CoverTexture book={b} />
                {onBookOptions && !onShelf && <button type="button" aria-label={`خيارات ${b.title || 'الكتاب ' + (layer + 1)}`}
                  className="absolute right-2 top-0 z-10 min-h-7 min-w-9 rounded-b-md bg-black/55 px-2 text-white"
                  onPointerDown={e => e.stopPropagation()} onClick={e => {
                    e.stopPropagation();
                    onBookOptions(b.id);
                  }}>⋯</button>}
                {/* pages showing at the fore-edge (left) and the spine (right) — an Arabic book */}
                {opensUpBook(b) ? (
                  // bound at the top: the pages show at the bottom edge
                  <span
                    aria-hidden="true"
                    className="absolute left-1.5 right-1.5 -bottom-[3px] h-[5px] rounded-b-sm bg-[repeating-linear-gradient(to_right,#F4EFE6_0_2px,#D9D1C3_2px_3px)]"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`absolute top-1.5 bottom-1.5 w-[5px] bg-[repeating-linear-gradient(to_bottom,#F4EFE6_0_2px,#D9D1C3_2px_3px)] ${
                      openDirOf(b) === 'right' ? '-left-[3px] rounded-l-sm' : '-right-[3px] rounded-r-sm'
                    }`}
                  />
                )}
                {isOpen ? (
                  <OpenInPlace
                    book={b}
                    w={size.w}
                    h={size.h}
                    x={swing}
                    settled={!closingId && swing >= 0.999}
                    onChange={(next) => onChange(books.map((o) => (o.id === next.id ? next : o)))}
                  />
                ) : (
                  <CoverFace
                    book={b}
                    showOpen={isTop && !dragging && !openId}
                    onOpen={() => openBook(b.id)}
                    onDir={(d) => onChange(books.map((o) => (o.id === b.id ? { ...o, openDir: d } : o)))}
                  />
                )}
              </div>
            );
          })}
      </div>

      {/* Screen-space controls, above and below the open book — never over it */}
      {open && (
        <div
          className="absolute top-[58px] inset-x-0 z-30 flex flex-wrap items-center justify-center gap-2 px-4 transition-opacity duration-300"
          style={{ opacity: uiOn ? 1 : 0, pointerEvents: uiOn ? 'auto' : 'none' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2">
            <input
              value={open.title}
              onChange={(e) => onChange(books.map((b) => (b.id === open.id ? { ...b, title: e.target.value.slice(0, 40) } : b)))}
              aria-label="اسم الكتاب"
              className="h-7 px-3 rounded-full bg-white/90 dark:bg-[#24211D] text-[12px] font-alexandria font-bold text-center text-[#1A1917] dark:text-[#F3EFE6] border border-[#E5E1D8] dark:border-[#2C2A26] outline-none"
            />
            <button
              type="button"
              onClick={() => closeBook()}
              aria-label="إغلاق الكتاب"
              className="w-7 h-7 rounded-full bg-white/90 dark:bg-[#24211D] flex items-center justify-center cursor-pointer border border-[#E5E1D8] dark:border-[#2C2A26]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {open && (
        <SpreadNav
          book={open}
          visible={uiOn}
          soundOn={soundOn}
          onChange={(next) => onChange(books.map((b) => (b.id === next.id ? next : b)))}
        />
      )}
    </div>
  );
};

/** The closed book's front: title, spine and the «فتح» button. */
const CoverFace: React.FC<{
  book: DeskBook;
  showOpen: boolean;
  onOpen: () => void;
  onDir?: (d: 'up' | 'left' | 'right') => void;
}> = ({ book, showOpen, onOpen, onDir }) => (
  <>
    {opensUpBook(book) ? (
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[14px] rounded-t-[6px] bg-black/20" />
    ) : openDirOf(book) === 'right' ? (
      <span aria-hidden="true" className="absolute top-0 bottom-0 right-0 w-[14px] rounded-r-[6px] bg-black/20" />
    ) : (
      <span aria-hidden="true" className="absolute top-0 bottom-0 left-0 w-[14px] rounded-l-[6px] bg-black/20" />
    )}
    {book.title && !['كتاب مربّع', 'كتاب طولي', 'كتاب عرضي'].includes(book.title) && (
      <span className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]">
        <span className="block text-[#F4EFE6] font-alexandria font-bold text-[18px] leading-snug drop-shadow-sm">{book.title}</span>
      </span>
    )}
    {showOpen && (
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onOpen}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 h-6 px-3 rounded-full bg-[#F4EFE6]/90 text-[#1A1917] text-[10px] font-alexandria font-semibold cursor-pointer hover:bg-white"
      >
        فتح
      </button>
    )}
    {showOpen && onDir && (
      <div
        role="radiogroup"
        aria-label="اتجاه فتح الكتاب"
        className="absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-full bg-black/45 p-0.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {(['right', 'up', 'left'] as const).map((d) => {
          const on = openDirOf(book) === d;
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onDir(d)}
              title={`يفتح ${OPEN_DIR_LABEL[d]}`}
              aria-label={`يفتح ${OPEN_DIR_LABEL[d]}`}
              className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer text-[12px] leading-none ${
                on ? 'bg-[#F4EFE6] text-[#1A1917]' : 'text-[#F4EFE6]/85 hover:bg-white/15'
              }`}
            >
              {d === 'up' ? '↑' : d === 'left' ? '←' : '→'}
            </button>
          );
        })}
      </div>
    )}
  </>
);

const PAPER: React.CSSProperties = {
  background: '#FBF8F1',
  backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 25px, rgba(120,100,80,0.18) 25px 26px)',
  backgroundPosition: '0 14px',
};
const PAGE_TEXT = 'p-4 text-[13px] leading-[26px] text-[#2A2520] whitespace-pre-wrap break-words';

const pagesOf = (book: DeskBook) => {
  const spread = book.spread ?? 0;
  const p = [...book.pages];
  while (p.length < (spread + 1) * 2) p.push('');
  return { spread, pages: p };
};

/**
 * The open book, drawn inside the book itself (same place, size and tilt).
 * Book frame: the closed book is [0, w]; the spine is its right edge (x = w).
 * x = 0…1 is how far the front cover has swung over (0 closed, 1 lying on the table at [w, 2w]).
 */
const OpenInPlace: React.FC<{
  book: DeskBook;
  w: number;
  h: number;
  x: number;
  settled: boolean;
  onChange: (b: DeskBook) => void;
}> = ({ book, w, h, x, settled, onChange }) => {
  const { spread, pages } = pagesOf(book);
  const setPage = (i: number, text: string) => {
    const next = [...pages];
    next[i] = text;
    onChange({ ...book, pages: next, spread });
  };
  const a = Math.max(0, Math.min(1, x)) * Math.PI; // cover angle from the page block
  const lift = Math.sin(a); // 0 lying flat … 1 standing up
  // Where the cover's shadow falls on the paper/table: under its footprint, spreading as it rises.
  const G = 6; // board margin around the paper
  const rightIdx = spread * 2; // RTL: the first page of the spread is on the right
  const leftIdx = spread * 2 + 1;

  if (opensUpBook(book)) {
    // Bound at the top: the cover swings up over the top edge and lies above the book.
    // Book frame: the closed book is [0, h] down; the open cover lies on [-h, 0].
    const footY = h * Math.cos(a); // the cover's far edge, projected on the table
    const shTop = Math.min(0, footY);
    const shH = Math.abs(footY);
    return (
      <>
        {/* lower page, lying on the back cover */}
        <textarea
          value={pages[leftIdx] || ''}
          onChange={(e) => setPage(leftIdx, e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={`صفحة ${leftIdx + 1}`}
          tabIndex={settled ? 0 : -1}
          className={`absolute resize-none border-0 outline-none rounded-b-[4px] ${PAGE_TEXT}`}
          style={{ left: G, top: 0, width: w - 2 * G, height: h - G, ...PAPER, boxShadow: 'inset 0 14px 16px -12px rgba(0,0,0,0.22)' }}
        />
        {shH > 0.5 && (
          <span
            aria-hidden="true"
            className="absolute pointer-events-none rounded-[6px]"
            style={{
              left: 8 + 6 * lift,
              width: w - 6 + 4 * lift,
              top: shTop + (footY < 0 ? 4 : 0),
              height: Math.max(0, shH - (footY < 0 ? 8 : 0)),
              background: 'rgba(20,12,6,1)',
              opacity: (0.34 - 0.2 * lift) * Math.min(1, shH / 30),
              filter: `blur(${3 + 18 * lift}px)`,
              transform: `translate(${10 * lift}px, ${(footY < 0 ? -1 : 1) * 10 * lift}px)`,
            }}
          />
        )}
        {settled && (
          <div
            className="absolute rounded-t-[6px]"
            style={{ left: 0, top: -h, width: w, height: h, ...coverStyle(book) }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <CoverTexture book={book} />
            <textarea
              value={pages[rightIdx] || ''}
              onChange={(e) => setPage(rightIdx, e.target.value)}
              aria-label={`صفحة ${rightIdx + 1}`}
              placeholder={rightIdx === 0 ? 'اكتب هنا…' : ''}
              className={`absolute resize-none border-0 outline-none rounded-t-[4px] ${PAGE_TEXT}`}
              style={{ left: G, top: G, width: w - 2 * G, height: h - G, ...PAPER, boxShadow: 'inset 0 -14px 16px -12px rgba(0,0,0,0.22)' }}
            />
          </div>
        )}
        {!settled && (
          <div
            aria-hidden="true"
            className="absolute pointer-events-none"
            style={{
              left: 0,
              top: 0,
              width: w,
              height: h,
              transformOrigin: 'center top',
              transformStyle: 'preserve-3d',
              transform: `rotateX(${x * 180}deg)`,
            }}
          >
            <div className="absolute inset-0 rounded-[6px] overflow-hidden" style={{ ...coverStyle(book), backfaceVisibility: 'hidden' }}>
              <CoverTexture book={book} />
              <CoverFace book={book} showOpen={false} onOpen={() => undefined} />
              <span className="absolute inset-0 bg-black" style={{ opacity: 0.28 * lift }} />
            </div>
            <div
              className="absolute inset-0 rounded-[6px] overflow-hidden"
              style={{ ...coverStyle(book), backfaceVisibility: 'hidden', transform: 'rotateX(180deg)' }}
            >
              <CoverTexture book={book} />
              <div
                className={`absolute rounded-t-[4px] ${PAGE_TEXT}`}
                style={{ left: G, top: G, width: w - 2 * G, height: h - G, ...PAPER, boxShadow: 'inset 0 -14px 16px -12px rgba(0,0,0,0.22)' }}
              >
                {pages[rightIdx] || ''}
              </div>
              <span className="absolute inset-0 bg-black" style={{ opacity: 0.22 * lift }} />
            </div>
          </div>
        )}
      </>
    );
  }

  // Bound on one side: the cover swings over that edge and lies beside the book.
  // Left: the spine is the left edge, the open cover lies on [-w, 0]; right: mirrored, on [w, 2w].
  const right = openDirOf(book) === 'right';
  const hinge = right ? w : 0;
  const farX = right ? w - w * Math.cos(a) : w * Math.cos(a); // the cover's far edge on the table
  const shL = Math.min(hinge, farX);
  const shW = Math.abs(farX - hinge);
  const outward = right ? farX > w : farX < 0; // the cover is past upright, over the table
  // in an Arabic spread the right page comes first
  const lyingIdx = right ? leftIdx : rightIdx; // the page on the back cover
  const coverIdx = right ? rightIdx : leftIdx; // the page inside the turned cover
  const spineShadow = (towardRight: boolean) => `inset ${towardRight ? -14 : 14}px 0 16px -12px rgba(0,0,0,0.22)`;
  return (
    <>
      {/* the page lying on the back cover */}
      <textarea
        value={pages[lyingIdx] || ''}
        onChange={(e) => setPage(lyingIdx, e.target.value)}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={`صفحة ${lyingIdx + 1}`}
        placeholder={lyingIdx === 0 ? 'اكتب هنا…' : ''}
        tabIndex={settled ? 0 : -1}
        className={`absolute resize-none border-0 outline-none ${right ? 'rounded-l-[4px]' : 'rounded-r-[4px]'} ${PAGE_TEXT}`}
        style={{ left: right ? G : 0, top: G, width: w - G, height: h - 2 * G, ...PAPER, boxShadow: spineShadow(right) }}
      />

      {/* the cover's shadow: soft and wide while it is lifted, sharp once it lies flat */}
      {shW > 0.5 && (
        <span
          aria-hidden="true"
          className="absolute pointer-events-none rounded-[6px]"
          style={{
            left: shL + (outward && !right ? 4 : 0),
            width: Math.max(0, shW - (outward ? 8 : 0)),
            top: 8 + 6 * lift,
            height: h - 6 + 4 * lift,
            background: 'rgba(20,12,6,1)',
            opacity: (0.34 - 0.2 * lift) * Math.min(1, shW / 30),
            filter: `blur(${3 + 18 * lift}px)`,
            transform: `translate(${(outward === right ? 1 : -1) * 10 * lift}px, ${10 * lift}px)`,
          }}
        />
      )}

      {/* once the cover lies on the table, its inside is a real page to write on */}
      {settled && (
        <div
          className={`absolute ${right ? 'rounded-r-[6px]' : 'rounded-l-[6px]'}`}
          style={{ left: right ? w : -w, top: 0, width: w, height: h, ...coverStyle(book) }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <CoverTexture book={book} />
          <textarea
            value={pages[coverIdx] || ''}
            onChange={(e) => setPage(coverIdx, e.target.value)}
            aria-label={`صفحة ${coverIdx + 1}`}
            placeholder={coverIdx === 0 ? 'اكتب هنا…' : ''}
            className={`absolute resize-none border-0 outline-none ${right ? 'rounded-r-[4px]' : 'rounded-l-[4px]'} ${PAGE_TEXT}`}
            style={{ left: right ? 0 : G, top: G, width: w - G, height: h - 2 * G, ...PAPER, boxShadow: spineShadow(!right) }}
          />
        </div>
      )}

      {/* the front cover, hinged on the spine */}
      {!settled && (
        <div
          aria-hidden="true"
          className="absolute pointer-events-none"
          style={{
            left: 0,
            top: 0,
            width: w,
            height: h,
            transformOrigin: right ? 'right center' : 'left center',
            transformStyle: 'preserve-3d',
            transform: `rotateY(${(right ? 1 : -1) * x * 180}deg)`,
          }}
        >
          {/* outside: the cover with its title; it darkens as it turns away from the light */}
          <div className="absolute inset-0 rounded-[6px] overflow-hidden" style={{ ...coverStyle(book), backfaceVisibility: 'hidden' }}>
            <CoverTexture book={book} />
            <CoverFace book={book} showOpen={false} onOpen={() => undefined} />
            <span className="absolute inset-0 bg-black" style={{ opacity: 0.28 * lift }} />
          </div>
          {/* inside: the board with the other page of the spread */}
          <div
            className="absolute inset-0 rounded-[6px] overflow-hidden"
            style={{ ...coverStyle(book), backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <CoverTexture book={book} />
            <div
              className={`absolute ${right ? 'rounded-r-[4px]' : 'rounded-l-[4px]'} ${PAGE_TEXT}`}
              style={{ left: right ? 0 : G, top: G, width: w - G, height: h - 2 * G, ...PAPER, boxShadow: spineShadow(!right) }}
            >
              {pages[coverIdx] || ''}
            </div>
            <span className="absolute inset-0 bg-black" style={{ opacity: 0.22 * lift }} />
          </div>
        </div>
      )}
    </>
  );
};

/** Turn the pages of the open book (below it, on the screen). */
const SpreadNav: React.FC<{ book: DeskBook; visible: boolean; soundOn: boolean; onChange: (b: DeskBook) => void }> = ({
  book,
  visible,
  soundOn,
  onChange,
}) => {
  const { spread, pages } = pagesOf(book);
  const lastSpread = Math.max(0, Math.ceil(pages.length / 2) - 1);
  const goTo = (s: number) => {
    playPaperRustleSound(soundOn);
    onChange({ ...book, pages, spread: Math.max(0, s) });
  };
  return (
    <div
      className="absolute bottom-3 inset-x-0 z-30 flex items-center justify-center gap-2 text-[11px] text-[#57534E] dark:text-[#CFC8BC] transition-opacity duration-300"
      style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => goTo(spread - 1)}
        disabled={spread === 0}
        aria-label="الصفحتان السابقتان"
        className="w-7 h-7 rounded-full bg-white/90 dark:bg-[#24211D] flex items-center justify-center cursor-pointer disabled:opacity-40"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
      <span>
        {spread * 2 + 1}–{spread * 2 + 2}
      </span>
      <button
        type="button"
        onClick={() => goTo(spread + 1)}
        aria-label={spread >= lastSpread ? 'صفحتان جديدتان' : 'الصفحتان التاليتان'}
        className="w-7 h-7 rounded-full bg-white/90 dark:bg-[#24211D] flex items-center justify-center cursor-pointer"
      >
        {spread >= lastSpread ? <Plus className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};


/** Pick this book's own cover material. */
const MaterialPicker: React.FC<{ book: DeskBook; onChange: (b: DeskBook) => void }> = ({ book, onChange }) => {
  const m = materialOf(book);
  const set = (patch: Partial<DeskBook>) =>
    onChange({ ...book, coverPicture: undefined, coverTexture: undefined, coverImageUrl: undefined, ...patch });
  const chip = 'w-6 h-6 rounded-md cursor-pointer border shrink-0 bg-cover bg-center';
  const ring = (on: boolean) => (on ? 'border-[#C5A572] ring-2 ring-[#C5A572]/60' : 'border-white/60');
  return (
    <div
      dir="rtl"
      role="group"
      aria-label="خامة غلاف الكتاب"
      className="flex items-center gap-1 px-2 py-1 rounded-full bg-black/55 backdrop-blur-sm max-w-[95%] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <label className={`${chip} ${ring(false)} relative overflow-hidden`} title="لون الغلاف" style={{ background: book.color }}>
        <input
          type="color"
          value={book.color}
          onChange={(e) => onChange({ ...book, color: e.target.value })}
          className="absolute inset-0 opacity-0 cursor-pointer"
          aria-label="لون الغلاف"
        />
      </label>
      <span className="w-px h-4 bg-white/25 mx-0.5" />
      {READY_COVERS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => set({ coverPicture: c.id })}
          title={c.label}
          aria-label={`خلفية: ${c.label}`}
          aria-pressed={m.coverPicture === c.id}
          className={`${chip} ${ring(m.coverPicture === c.id)}`}
          style={{ backgroundImage: `url(${c.url})` }}
        />
      ))}
      <span className="w-px h-4 bg-white/25 mx-0.5" />
      {READY_TEXTURES.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => set({ coverTexture: t.id })}
          title={t.label}
          aria-label={`ملمس: ${t.label}`}
          aria-pressed={m.coverTexture === t.id}
          className={`${chip} ${ring(m.coverTexture === t.id)}`}
          style={{ backgroundImage: `url(${t.shade})`, backgroundColor: book.color, backgroundBlendMode: 'soft-light' }}
        />
      ))}
      <span className="w-px h-4 bg-white/25 mx-0.5" />
      <label
        className={`${chip} ${ring(!!m.coverImageUrl)} flex items-center justify-center text-white text-[13px] leading-none`}
        title="صورة من جهازك"
        style={m.coverImageUrl ? { backgroundImage: `url(${m.coverImageUrl})` } : undefined}
      >
        {!m.coverImageUrl && '+'}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="صورة غلاف من جهازك"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const fr = new FileReader();
            fr.onload = async () => {
              const raw = String(fr.result || '');
              const small = raw;
              set({ coverImageUrl: small });
            };
            fr.readAsDataURL(f);
          }}
        />
      </label>
    </div>
  );
};
