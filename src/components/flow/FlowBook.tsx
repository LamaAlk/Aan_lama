/**
 * كتاب الملف المفتوح في ذكر فلو: كل بطاقة ورقة، والتقليب بمحرك تقليب المصحف نفسه (StPageFlip)
 * وبالاتجاه نفسه: السحب إلى اليمين يفتح التالية. النص الطويل يُقسم على أوراق متتابعة فلا تمرير داخل الورقة.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PageFlip } from 'page-flip';
import { BinderBar, BinderRings, Holes } from './FlowBinder';
import { BOOK_RATIO, DEFAULT_COVER, NOTEBOOK_W, inkOn, smoothBackground } from './FlowLayers';
import { FlowOpening, OPEN_MS } from './FlowOpening';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
/** مساحة النص في الورقة: العنوان ١٥٪، الإعدادات ٧٪ وتحتها ٧ بكسل، وعلى الجانبين الهوامش وقوسا الآية */
const textWidth = (w: number) => Math.round(w * 0.79) - 38;
const textHeight = (h: number) => Math.floor((h - 7) * 0.78) - 8;
const FLIP_MS = 1400;
/** مساحة الغلاف يسار الدفتر، وارتفاع حاوية الفهرس */
const STRAP = 150, LIST_H = 150, ROW_H = 34;
/** كم تسبق الورقةُ الإصبعَ */
const GAIN = 1.8;

export interface BookCard {
  key: string;
  /** اسمها في فهرس الدفتر */
  label: string;
  /** ما قرئ من تكرار البطاقة اليوم؛ بلا شيء للملاحظة */
  count?: { n: number; total: number };
  text: string;
  textClass: string;
  lineHeight: number;
  /** نص بعد البطاقة في أوراق مستقلة، مثل الفضل */
  extra?: string;
  render: (p: { chunk: string; first: boolean; last: boolean; isExtra: boolean }) => React.ReactNode;
}

/** تقسيم النص على أوراق حسب ما تسعه الورقة فعلًا */
function split(text: string, cls: string, lineHeight: number, w: number, h: number, size?: number): string[] {
  const words = text.trim().split(/[ \n\t]+/).filter(Boolean);
  if (words.length < 6) return [text];
  const p = document.createElement('p');
  p.dir = 'rtl';
  p.className = cls;
  p.style.cssText = `position:fixed;top:0;left:-9999px;visibility:hidden;width:${w}px;line-height:${lineHeight}px`;
  if (size) p.style.fontSize = `${size}px`;
  document.body.appendChild(p);
  const room = Math.max(2, Math.floor(h / lineHeight)) * lineHeight + 2;
  const out: string[] = [];
  let at = 0;
  while (at < words.length) {
    let lo = 1, hi = words.length - at;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      p.textContent = words.slice(at, at + mid).join(' ');
      if (p.offsetHeight <= room) lo = mid; else hi = mid - 1;
    }
    // رقم الآية لا يبدأ ورقة
    while (at + lo < words.length && /^[﴿۝]/.test(words[at + lo]) && lo > 1) lo -= 1;
    out.push(words.slice(at, at + lo).join(' '));
    at += lo;
  }
  p.remove();
  return out;
}

type Turn = { to: number; dir: 'next' | 'prev'; drag: boolean };
type Point = { x: number; y: number };
interface FlipInside {
  calc: { getPosition(): Point } | null;
  animateFlippingTo(from: Point, to: Point, turned: boolean): void;
}

export const FlowBook: React.FC<{ cards: BookCard[]; activeKey?: string; onEmptyClick?: () => void; className?: string; title: string; color?: string;  onCard?: (key: string) => void;
  /** أزرار الشريط الجلدي؛ وجوده يضع ظهر الجلد خلف الدفتر */
  strap?: React.ReactNode;
  /** على الغلاف فوق الفهرس وتحته */
  above?: React.ReactNode;
  below?: React.ReactNode }> = ({ cards, activeKey, onEmptyClick, className = '', title, color = DEFAULT_COVER, onCard, strap, above, below }) => {
  const strapped = !!strap;
  const box = useRef<HTMLDivElement>(null), mount = useRef<HTMLDivElement>(null), live = useRef<HTMLDivElement>(null), next = useRef<HTMLDivElement>(null);
  /** wide: يتسع المكان لورقتين متقابلتين؛ وعلى الجوال ورقة واحدة */
  const [size, setSize] = useState({ w: 0, h: 0, wide: false });
  const [fonts, setFonts] = useState(0);
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [opening, setOpening] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      // بالعرض (اللوح): صفحتان. بالطول: صفحة واحدة بمقاس الدفتر المغلق نفسه
      const wide = window.innerWidth > window.innerHeight && el.clientWidth >= 560;
      const w = Math.floor(wide
        ? Math.min(440, (el.clientWidth - (strapped ? STRAP * 2 : 0)) / 2.1, (el.clientHeight - 28) * BOOK_RATIO)
        : Math.min(NOTEBOOK_W, el.clientWidth - 16, strapped ? window.innerWidth - STRAP - 13 : Infinity, (el.clientHeight - 28) * BOOK_RATIO)), h = Math.round(w / BOOK_RATIO);
      setSize((s) => (s.w === w && s.h === h && s.wide === wide ? s : { w, h, wide }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    void document.fonts?.ready.then(() => setFonts(1));
    return () => ro.disconnect();
  }, [strapped]); // eslint-disable-line react-hooks/exhaustive-deps

  const stamp = cards.map((c) => `${c.key}:${c.text}:${c.extra ?? ''}`).join('|');
  /** ورقة ضيقة (الجوال): خط أصغر وهوامش أقل */
  const small = size.w > 0 && size.w <= 230;
  const parts = useMemo(() => (size.w ? cards.map((c) => ({
    text: split(c.text, c.textClass, small ? 30 : c.lineHeight, textWidth(size.w), textHeight(size.h), small ? 15 : undefined),
    extra: c.extra ? split(c.extra, 'font-alexandria text-[15px]', small ? 28 : 30, textWidth(size.w), textHeight(size.h), small ? 14 : undefined) : [],
  })) : []), [stamp, size, fonts]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardPages = parts.flatMap((p, i) => {
    const c = cards[i];
    if (!c) return [];
    return [...p.text.map((chunk) => ({ chunk, isExtra: false })), ...p.extra.map((chunk) => ({ chunk, isExtra: true }))]
      .map((x, n, all) => ({ key: c.key, id: `${c.key}#${n}`, node: () => c.render({ ...x, first: n === 0, last: n === all.length - 1 }) }));
  });
  // أول الدفتر فهرسه: اسم الملف وقائمة أوراقه، على ما يلزم من الصفحات دون تمرير
  const perIndex = Math.max(3, Math.floor((size.h - 75) / 34));
  const indexCount = cardPages.length ? Math.ceil(cards.length / perIndex) : 0;
  const jump = useRef<(key: string) => void>(() => undefined);
  const pages = [...Array.from({ length: indexCount }, (_, n) => ({
    key: '', id: `index#${n}`,
    node: (): React.ReactNode => (
      <div dir="rtl" className="h-full flex flex-col py-[5px] font-alexandria text-[#1B1A18] dark:text-[#F3EFE7]" style={{ paddingInline: size.w * 0.11 }}>
        <h3 className="shrink-0 truncate text-center font-bold" style={{ fontSize: 18 }}>{title}</h3>
        <p className="shrink-0 text-center opacity-60 mb-3" style={{ fontSize: 11 }}>الفهرس</p>
        {cards.slice(n * perIndex, (n + 1) * perIndex).map((c, i) => (
          <button key={c.key} type="button" onClick={() => jump.current(c.key)} className="shrink-0 h-[34px] flex items-center gap-2 text-right cursor-pointer" style={{ fontSize: 13 }}>
            <span className="min-w-0 truncate">{c.label}</span>
            <span aria-hidden="true" className="flex-1 border-b border-dotted border-current opacity-25" />
            <span className="tabular-nums opacity-60">{toAr(n * perIndex + i + 1)}</span>
          </button>
        ))}
      </div>
    ),
  })), ...cardPages];
  const count = pages.length;
  /** سماكة رصّة الورق: حافة لكل ورقة حقيقية في الدفتر، ولا تتجاوز بروز الجلد */
  const thick = Math.min(10, count * 1.6), leaf = count ? thick / count : 0;
  const stack = [...Array.from({ length: count }, (_, i) => {
    const y = +((i + 1) * leaf).toFixed(2), light = +(y - Math.min(0.6, leaf * 0.4)).toFixed(2);
    return `-${light}px ${light}px 0 #efebe2, -${y}px ${y}px 0 #a9a296`;
  }), `-${thick}px ${thick + 2}px 9px rgba(0,0,0,.35)`, '0 22px 38px rgba(0,0,0,.34)'].join(', ');
  const spread = size.wide, step = spread ? 2 : 1;
  /** أول ورقة في الفتحة التي فيها الورقة i */
  const open = (i: number) => i - (i % step);
  const at = open(Math.min(index, Math.max(0, count - 1)));

  // تبقى الورقة نفسها مفتوحة بعد نقل البطاقات أو حذفها أو تغير المقاس
  const shown = useRef('');
  const ids = pages.map((p) => p.id).join('|');
  useLayoutEffect(() => {
    const i = pages.findIndex((p) => p.id === shown.current);
    if (shown.current && i >= 0 && open(i) !== at) setIndex(open(i));
    setTurn(null);
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pages[at]) shown.current = pages[at].id; }, [at, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (target: number, drag = false) => {
    if (target < 0) return;
    const to = open(target);
    if (turn || to === at || to < 0 || to >= count) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setIndex(to); return; }
    setTurn({ to, dir: to > at ? 'next' : 'prev', drag });
  };
  const goRef = useRef(go);
  goRef.current = go;
  jump.current = (key) => go(pages.findIndex((p) => p.key === key));
  const visible = pages.slice(at, at + step);
  const current = (visible.find((p) => p.key && p.key === activeKey) ?? visible.find((p) => p.key))?.key ?? cards[0]?.key;
  // التلاوة تفتح ورقة ما يُتلى
  useEffect(() => {
    if (!activeKey || visible.some((p) => p.key === activeKey)) return;
    goRef.current(pages.findIndex((p) => p.key === activeKey));
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** بطاقة الورقة المفتوحة، وفارغة في صفحات الفهرس */
  const shownKey = visible.some((p) => p.key) ? current ?? '' : '';
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = list.current, row = el?.querySelector<HTMLElement>('[data-on]');
    if (el && row) el.scrollTo({ top: row.offsetTop - (el.clientHeight - row.offsetHeight) / 2, behavior: 'smooth' });
  }, [shownKey, size.h, strapped]);

  const flip = useRef<PageFlip | null>(null);
  const finger = useRef<{ id: number; x: number; y: number; t: number; dx: number; dy: number; on: boolean; up: boolean } | null>(null);
  const release = useRef<() => void>(() => undefined);
  const follow = useRef<() => void>(() => undefined);

  useLayoutEffect(() => {
    const place = mount.current;
    if (!turn || !place || !live.current || !next.current) return;
    const { w, h } = size, { dir, drag, to } = turn;
    const W = spread ? w * 2 : w;
    // في الورقة الواحدة: المحرك كعبه يسار، فيُعكس كله ويُعكس محتوى الورقة ليبقى مقروءًا، فيصير الكعب يمينًا
    const mirror = !spread, fwd = mirror ? dir === 'next' : dir === 'prev';
    const copy = (el: Element, right = false) => {
      const sheet = document.createElement('div');
      if (mirror) sheet.innerHTML = `<div class="flow-sheet absolute inset-0" style="transform:scaleX(-1)">${el.innerHTML}</div>`;
      else { sheet.className = right ? 'flow-sheet flow-sheet-r' : 'flow-sheet'; sheet.innerHTML = el.innerHTML; }
      return sheet;
    };
    const host = document.createElement('div');
    host.style.cssText = `width:${W}px;height:${h}px;position:relative;direction:ltr;${mirror ? 'transform:scaleX(-1)' : ''}`;
    place.appendChild(host);
    // في الفتحة: الورقة اليسرى ثم اليمنى
    const both = (el: HTMLElement) => (spread ? [copy(el.children[0]), copy(el.children[1], true)] : [copy(el)]);
    const out = both(live.current), into = both(next.current), start = fwd ? 0 : step;
    let begun = false, turned = false, over = false;
    const finish = () => {
      if (over) return;
      over = true;
      if (turned) setIndex(to);
      setTurn(null);
    };
    const pf = new PageFlip(host, {
      width: w, height: h, size: 'fixed', minWidth: w, maxWidth: w, minHeight: h, maxHeight: h, startPage: start,
      drawShadow: true, maxShadowOpacity: 1, flippingTime: FLIP_MS, usePortrait: !spread, autoSize: false, showCover: false,
      useMouseEvents: false, showPageCorners: false, disableFlipByClick: false, mobileScrollSupport: false, startZIndex: 10,
    });
    pf.on('flip', () => { if (begun) turned = true; });
    pf.on('changeState', (e) => { if (begun && e.data === 'read') finish(); });
    // ظهر الورقة المقلوبة (في الورقة الواحدة): ورق منعكس بلا نص، وثقوبه جهة السستة
    const own = new Set<Node>([...out, ...into]);
    const backs = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => {
      if (n instanceof HTMLElement && n.classList.contains('stf__item') && !own.has(n)) n.classList.add('flow-back');
    })));
    if (!spread) backs.observe(host, { childList: true, subtree: true });
    pf.loadFromHTML(fwd ? [...out, ...into] : [...into, ...out]);
    // في الرجوع تكون الورقة المقلوبة هي السابقة نفسها: يظهر نصها حين تكاد تستقر
    let frame = 0;
    const settle = () => {
      const calc = (pf.getFlipController() as unknown as { calc: { getFlippingProgress(): number } | null }).calc;
      into[0].classList.toggle('flow-back', !!calc && calc.getFlippingProgress() < 85);
      frame = requestAnimationFrame(settle);
    };
    if (!spread && !fwd) settle();
    pf.update();
    pf.turnToPage(start);
    flip.current = pf;

    const point = (): Point => {
      const dx = finger.current?.dx ?? 0, dy = finger.current?.dy ?? 0;
      const x = dir === 'next' ? Math.min(W - 4, Math.max(8, dx * GAIN)) : Math.max(8, Math.min(W - 8, W + dx * GAIN));
      return { x: mirror ? W - x : x, y: Math.max(h * 0.5, Math.min(h - 6, h - 6 - Math.abs(dx) * 0.3 + dy * GAIN)) };
    };
    follow.current = () => { if (begun && !over && drag) pf.userMove(point(), true); };
    release.current = () => {
      if (!begun || over) return;
      const f = finger.current, far = Math.abs(f?.dx ?? 0), quick = far > 10 && performance.now() - (f?.t ?? 0) < 450;
      const right = dir === 'next' ? (f?.dx ?? 0) > 0 : (f?.dx ?? 0) < 0;
      const inside = pf.getFlipController() as unknown as FlipInside;
      finger.current = null;
      const commit = right && (quick || far > w * 0.12);
      const from = inside.calc?.getPosition();
      if (!from) { turned = commit; finish(); return; }
      inside.animateFlippingTo(from, { x: commit ? -w : w, y: h }, commit);
    };
    const timer = window.setTimeout(() => {
      begun = true;
      if (drag) {
        const edge = (by: number) => ({ x: fwd ? W - by : by, y: h - 6 });
        pf.startUserTouch(edge(6));
        pf.userMove(edge(14), true);
        follow.current();
        if (!finger.current || finger.current.up) release.current();
      } else if (fwd) pf.flipNext('bottom');
      else pf.flipPrev('bottom');
    }, 20);
    // لا تعلق الورقة في منتصفها مهما حدث
    const guard = drag ? 0 : window.setTimeout(() => { turned = true; finish(); }, FLIP_MS + 700);
    return () => {
      over = true;
      window.clearTimeout(timer);
      backs.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(guard);
      flip.current = null;
      follow.current = release.current = () => undefined;
      try { pf.destroy(); } catch { /* أُزيلت من قبل */ }
      place.innerHTML = '';
    };
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement;
    if (e.button !== 0 || turn || t.closest('button,input,a,[data-rep-popover]')) return;
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, dy: 0, on: false, up: false };
  };
  const move = (e: React.PointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId || f.up) return;
    f.dx = e.clientX - f.x;
    f.dy = e.clientY - f.y;
    if (!f.on) {
      if (Math.abs(f.dx) < 3 || Math.abs(f.dx) < Math.abs(e.clientY - f.y)) return;
      f.on = true;
      const to = at + (f.dx > 0 ? step : -step);
      if (to < 0 || to >= count) { finger.current = null; return; }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      go(to, true);
    } else follow.current();
  };
  const up = (e: React.PointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId) return;
    if (!f.on) { finger.current = null; return; }
    f.up = true;
    release.current();
  };

  useEffect(() => { if (current) onCard?.(current); }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  /** الثقوب في جهة الكعب: يمين الورقة الواحدة، وفي الفتحة يسار اليمنى ويمين اليسرى */
  const page = (i: number) => (
    <>{pages[i]?.node() ?? null}<Holes side={spread && i % 2 === 0 ? 'left' : 'right'} w={size.w} /></>
  );
  const u = size.w / 15;
  const numbers = [...new Set(visible.filter((p) => p.key).map((p) => cards.findIndex((c) => c.key === p.key) + 1))];
  const where = numbers.length ? `${numbers.map(toAr).join('–')} / ${toAr(cards.length)}` : 'الفهرس';
  /** الورقتان اليسرى واليمنى (الأولى في القراءة العربية)، أو ورقة واحدة */
  const sheets = (from: number) => (spread
    ? <><div className="flow-sheet absolute inset-y-0 left-0" style={{ width: size.w }}>{page(from + 1)}</div><div className="flow-sheet flow-sheet-r absolute inset-y-0 right-0" style={{ width: size.w }}>{page(from)}</div></>
    : page(from));
  return (
    <div ref={box} className={`w-full h-full min-h-0 flex flex-col items-center justify-center ${className}`}
      onClick={(e) => { if (e.target === e.currentTarget) onEmptyClick?.(); }}>
      {size.h > 0 && (
        <div dir="ltr" className={`relative flex flex-col items-center ${spread ? '' : 'aan-open-slide'}`}
          style={{ width: size.w * step, '--slide': `${Math.max(0, (window.innerWidth - size.w) / 2 - 6)}px`, '--open-ms': `${OPEN_MS}ms` } as React.CSSProperties}>
          {strapped && (
            <>
              <div aria-hidden="true" className="aan-strap-in absolute" style={{ left: -STRAP, right: spread ? -9 : 0, top: -10, height: size.h + 20, borderRadius: 10, zIndex: -1, boxShadow: '0 18px 34px rgba(0,0,0,.45), 0 3px 8px rgba(0,0,0,.35)', ...smoothBackground(color) }} />
              <div className="aan-strap-in absolute top-0 flex items-center justify-center gap-1.5" style={{ left: -STRAP, width: STRAP, height: size.h, color: inkOn(color) }}>
                {/* العناوين والفهرس: الورقة المفتوحة في وسط الحاوية */}
                <div className="w-[100px] h-full min-h-0 flex flex-col items-center justify-center gap-1.5">
                {above}
                <nav ref={list} dir="rtl" aria-label="الفهرس" className="aan-index relative w-[100px] shrink-0 overflow-y-auto overscroll-contain rounded-lg bg-black/20 font-alexandria"
                  style={{ height: LIST_H, paddingBlock: (LIST_H - ROW_H) / 2 }}>
                  {[{ key: '', label: 'الفهرس', count: undefined }, ...cards].map((c) => {
                    const on = c.key === shownKey, done = !!c.count && c.count.n >= c.count.total;
                    return (
                      <button key={c.key || 'index'} type="button" data-on={on || undefined} aria-current={on ? 'page' : undefined} title={c.label}
                        onClick={() => (c.key ? jump.current(c.key) : go(0))} style={{ height: ROW_H }}
                        className={`w-full px-1 flex flex-col items-center justify-center leading-tight cursor-pointer ${on ? 'bg-white/90 text-[#1B1A18]' : ''}`}>
                        <span className="w-full truncate text-center" style={{ fontSize: 10.5 }}>{c.label}</span>
                        {c.count && (
                          <span className={`tabular-nums font-bold ${done ? (on ? 'text-[#12813A]' : 'text-[#4ADE80]') : 'opacity-70'}`} style={{ fontSize: 10 }}>
                            <bdi dir="ltr">{toAr(c.count.n)}/{toAr(c.count.total)}</bdi>{done && ' ✓'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
                {below}
                </div>
                {strap}
              </div>
            </>
          )}
          <div role="group" aria-roledescription="كتاب" aria-label={`البطاقة ${where}`} tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(at + step); if (e.key === 'ArrowRight') go(at - step); }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            className="flow-book relative shrink-0 focus:outline-none" style={{ width: size.w * step, height: size.h, touchAction: 'pan-y', userSelect: 'none', visibility: opening ? 'hidden' : undefined, '--stack': stack } as React.CSSProperties}>
            {/* الغلاف مفتوحًا تحت الورقتين */}
            {spread && !strapped && <div aria-hidden="true" className="absolute" style={{ inset: '-8px -9px -12px', borderRadius: 10, zIndex: -1, boxShadow: '0 18px 34px rgba(0,0,0,.55), 0 3px 8px rgba(0,0,0,.45)', ...smoothBackground(color) }} />}
            <BinderBar x={spread ? size.w : size.w + u * 0.45} w={size.w} h={size.h} />
            <BinderRings w={size.w} from={spread ? size.w - u * 0.95 : size.w - u * 0.95} to={spread ? size.w + u * 0.95 : size.w + u * 1.45} />
            <div ref={live} className={`${spread ? '' : 'flow-sheet '}absolute inset-0`} style={{ zIndex: 1 }}>{sheets(at)}</div>
            {turn && <div ref={next} aria-hidden="true" className={`${spread ? '' : 'flow-sheet '}absolute inset-0 invisible`}>{sheets(turn.to)}</div>}
            <div ref={mount} aria-hidden="true" className={`absolute inset-0 z-20 ${turn ? '' : 'hidden'}`} style={{ clipPath: 'inset(-16px 0)' }} />
          </div>
          {opening && (
            <FlowOpening w={size.w} h={size.h} spread={spread} color={color} title={title} count={cards.length} thick={thick}
              left={page(spread ? at + 1 : at)} right={spread ? page(at) : null} onDone={() => setOpening(false)} />
          )}
        </div>
      )}
    </div>
  );
};
