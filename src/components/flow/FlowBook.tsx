/**
 * كتاب الملف المفتوح في ذكر فلو: كل بطاقة ورقة، والتقليب بمحرك تقليب المصحف نفسه (StPageFlip)
 * وبالاتجاه نفسه: السحب إلى اليمين يفتح التالية. النص الطويل يُقسم على أوراق متتابعة فلا تمرير داخل الورقة.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PageFlip } from 'page-flip';
import { BinderBar, BinderRings, Holes } from './FlowBinder';
import { EMAIL_FOOT, EmailFoot } from './EmailLine';
import { FlowIndex } from './FlowIndex';
import { LEATHERS, LeatherRecess } from './FlowLeather';
import { BOOK_RATIO, DEFAULT_COVER, NOTEBOOK_W, inkOn, smoothBackground } from './FlowLayers';
import { FlowOpening, OPEN_MS } from './FlowOpening';
import { FlowRiffle, riffleTime } from './FlowRiffle';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
/** مساحة النص في الورقة: العنوان ١٥٪، الإعدادات ٧٪ وتحتها ٧ بكسل، وعلى الجانبين الهوامش وقوسا الآية */
const textWidth = (w: number) => Math.round(w * 0.79) - 38;
const textHeight = (h: number) => Math.floor((h - 7) * 0.78) - 34;
const FLIP_MS = 1400;
/** مساحة الغلاف يسار الدفتر، وارتفاع حاوية الفهرس */
const STRAP_W = 150, TABS_W = 16;
/** أقسام الدفتر بنوع محتواها، بترتيبها على طرف الورق */
const TABS = [
  { name: 'قرآن', groups: ['سور', 'آيات'], ink: '#2f6a58' },
  { name: 'دعاء', groups: ['أدعية'], ink: '#a8712f' },
  { name: 'ذكر', groups: ['ذكر'], ink: '#46627f' },
];
/** سطرا الكود واسم المحرر أسفل الفهرس */
const FOOT_H = 44;
/** كم تسبق الورقةُ الإصبعَ */
const GAIN = 1.8;

export interface BookCard {
  key: string;
  /** اسمها في فهرس الدفتر */
  label: string;
  /** قسمها في فهرس الغلاف */
  group: string;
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
  // يُقاس بخط الورقة نفسه وإلا فاض آخر سطر
  p.style.setProperty('font-family', "'Amiri Quran', 'KFGQPC Uthmanic Script HAFS', 'Amiri', serif", 'important');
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
  strap?: (wide: boolean, geo: { kx: number; ky: number }) => React.ReactNode;
  /** على الغلاف فوق الفهرس وتحته */
  above?: React.ReactNode;
  /** السبحة أسفل الشريط، تأخذ عرضها منه */
  below?: (width: number) => React.ReactNode;
  /** أسفل صفحات الفهرس */
  foot?: React.ReactNode;
  /** دائرتا لون الجلد أسفل يسار الغلاف */
  onColor?: (color: string) => void;
  /** يُغلق الآن: تعود حركة الفتح للخلف ثم يُنادى onClosed */
  closing?: boolean;
  onClosed?: () => void }> = ({ cards, activeKey, onEmptyClick, className = '', title, color = DEFAULT_COVER, onCard, strap, above, below, foot, onColor, closing, onClosed }) => {
  const strapped = !!strap;
  const box = useRef<HTMLDivElement>(null), mount = useRef<HTMLDivElement>(null), live = useRef<HTMLDivElement>(null), next = useRef<HTMLDivElement>(null);
  /** wide: يتسع المكان لورقتين متقابلتين؛ وعلى الجوال ورقة واحدة */
  const [size, setSize] = useState({ w: 0, h: 0, wide: false, slide: 0, strap: STRAP_W + TABS_W, zone: TABS_W });
  /** عرض الطيّة الجلدية: عمود الأدوات ثم موضع ألسنة الأقسام. على الجوال العمود نحو ربع الشاشة، والباقي للورقة */
  const STRAP = size.strap;
  const [fonts, setFonts] = useState(0);
  const [index, setIndex] = useState(0);
  /** قفزة إلى ورقة بعيدة: to وجهتها، وpast ما انقلب منها حتى الآن */
  const [jumping, setJumping] = useState<{ to: number; past: number } | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [opening, setOpening] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** حركة الفتح أو عكسها عند الإغلاق */
  const moving = opening || !!closing;
  useEffect(() => { if (closing && window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClosed?.(); }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      // اللوح طولًا وعرضًا: صفحتان والدفتر بطيّته في وسط المكان. الجوال: صفحة واحدة
      const wide = (strapped || window.innerWidth > window.innerHeight) && el.clientWidth >= 560;
      const phone = window.innerWidth <= 640, side = phone ? Math.max(88, Math.min(118, Math.round(window.innerWidth * 0.27))) : STRAP_W;
      const zone = TABS_W, strap = side + zone;
      const w = Math.floor(wide
        ? Math.min(440, strapped ? (el.clientWidth - strap - 9) / 2 : el.clientWidth / 2.1, (el.clientHeight - (strapped ? 58 : 28)) * BOOK_RATIO)
        : Math.min(strapped && window.innerWidth <= 640 ? Infinity : NOTEBOOK_W, el.clientWidth - 16, strapped ? window.innerWidth - strap : Infinity, (el.clientHeight - (strapped ? 58 : 28)) * BOOK_RATIO)), h = Math.round(w / BOOK_RATIO);
      // على الجوال: الشريط والورقة يملآن عرض الشاشة من حافتها لحافتها
      const at = el.getBoundingClientRect(), slide = wide ? (strap - 9) / 2 : Math.max(0, window.innerWidth - (at.left + at.width / 2 + w / 2) - (strapped ? 0 : 6));
      setSize((s) => (s.w === w && s.h === h && s.wide === wide && s.slide === slide && s.strap === strap && s.zone === zone ? s : { w, h, wide, slide, strap, zone }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    void document.fonts?.ready.then(() => setFonts(1));
    return () => ro.disconnect();
  }, [strapped]); // eslint-disable-line react-hooks/exhaustive-deps

  const stamp = cards.map((c) => `${c.key}:${c.text}:${c.extra ?? ''}`).join('|');
  /** ورقة ضيقة (الجوال): خط أصغر وهوامش أقل */
  const small = size.w > 0 && size.w <= 272;
  const parts = useMemo(() => (size.w ? cards.map((c) => ({
    text: split(c.text, c.textClass, small ? 26 : c.lineHeight, textWidth(size.w), textHeight(size.h), small ? 13 : undefined),
    extra: c.extra ? split(c.extra, 'font-alexandria text-[13px]', small ? 26 : 28, textWidth(size.w), textHeight(size.h), small ? 12 : undefined) : [],
  })) : []), [stamp, size, fonts]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardPages = parts.flatMap((p, i) => {
    const c = cards[i];
    if (!c) return [];
    return [...p.text.map((chunk) => ({ chunk, isExtra: false })), ...p.extra.map((chunk) => ({ chunk, isExtra: true }))]
      .map((x, n, all) => ({ key: c.key, id: `${c.key}#${n}`, node: () => c.render({ ...x, first: n === 0, last: n === all.length - 1 }) }));
  });
  // أول الدفتر فهرسه: اسم الملف وقائمة أوراقه، على ما يلزم من الصفحات دون تمرير
  const perIndex = Math.max(3, Math.floor((size.h - 92 - (foot ? FOOT_H : 0)) / 34));
  const indexCount = cardPages.length ? Math.ceil(cards.length / perIndex) : 0;
  const jump = useRef<(key: string) => void>(() => undefined);
  const pages = [...Array.from({ length: indexCount }, (_, n) => ({
    key: '', id: `index#${n}`,
    node: (): React.ReactNode => (
      <div dir="rtl" className="aan-toc h-full flex flex-col py-[5px] font-tajawal text-[#1B1A18] dark:text-[#F3EFE7]" style={{ paddingInline: size.w * 0.11 }}>
        <h3 className="shrink-0 truncate text-center font-bold" style={{ fontSize: 18, lineHeight: 2 }}>{title}</h3>
        <p className="shrink-0 text-center opacity-60 mb-3" style={{ fontSize: 11 }}>الفهرس</p>
        {cards.slice(n * perIndex, (n + 1) * perIndex).map((c, i) => (
          <button key={c.key} type="button" onClick={() => jump.current(c.key)} className="shrink-0 h-[34px] flex items-center gap-2 text-right cursor-pointer" style={{ fontSize: 13 }}>
            <span className="min-w-0 truncate" style={{ lineHeight: 2.2 }}>{c.label}</span>
            <span aria-hidden="true" className="flex-1 border-b border-dotted border-current opacity-25" />
            <span className="tabular-nums opacity-60">{toAr(n * perIndex + i + 1)}</span>
          </button>
        ))}
        {foot && (!size.wide || n === indexCount - 1) && <div className="mt-auto shrink-0" style={{ height: FOOT_H }}>{foot}</div>}
      </div>
    ),
  })), ...cardPages];
  const count = pages.length;
  const spread = size.wide, step = spread ? 2 : 1;
  /** أول ورقة في الفتحة التي فيها الورقة i */
  const open = (i: number) => i - (i % step);
  const at = open(Math.min(index, Math.max(0, count - 1)));
  /** رصّة الورق: حافة لكل ورقة باقية تحت المفتوحة، فتنقص مع التقليب حتى تنتهي؛ وفي الفتحة تنتقل المقلوبة إلى اليمين.
      لا تتجاوز الرصّة بروز الجلد (١٠) في الدفاتر الكبيرة. thick: سماكة الدفتر كله، ثابتة */
  const total = Math.max(0, Math.ceil(count / step) - 1);
  /** الدفتر الذي أوراقه أقل من عشرين: عمق ورقه ٨ بكسل ثابتة */
  const slim = count < 20, thick = slim ? 8 : Math.min(10, total), leaf = total ? thick / total : 0;
  const read = Math.floor(at / step) + (jumping ? Math.sign(jumping.to - at) * jumping.past : 0), left = Math.max(0, total - read), edgeW = slim ? thick : +(left * leaf).toFixed(2);
  /** حواف الورق بعمق deep: ورقة كل بكسل */
  const pile = (deep: number, dir: number) => Array.from({ length: Math.round(deep) }, (_, i) => {
    const one = deep / Math.round(deep), y = +((i + 1) * one).toFixed(2), light = +(y - one * 0.4).toFixed(2);
    return `${dir * light}px ${light}px 0 #efebe2, ${dir * y}px ${y}px 0 #a9a296`;
  });
  const stack = [...pile(edgeW, -1), ...(spread ? pile(Math.min(thick, read * leaf), 1) : []), `-${edgeW}px ${edgeW + 2}px 6px rgba(0,0,0,.3)`, '0 22px 38px rgba(0,0,0,.34)'].join(', ');
  /** ألسنة الأقسام على طرف الورق: لكل نوع محتوى لسان يفتح أول أوراقه */
  const tabs = TABS.map((t) => ({ ...t, page: pages.findIndex((p) => t.groups.includes(cards.find((c) => c.key === p.key)?.group ?? '')) })).filter((t) => t.page >= 0);

  // تبقى الورقة نفسها مفتوحة بعد نقل البطاقات أو حذفها أو تغير المقاس
  const shown = useRef('');
  const ids = pages.map((p) => p.id).join('|');
  useLayoutEffect(() => {
    const i = pages.findIndex((p) => p.id === shown.current);
    if (shown.current && i >= 0 && open(i) !== at) setIndex(open(i));
    setTurn(null);
    setJumping(null);
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pages[at]) shown.current = pages[at].id; }, [at, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  /** far: قفزة من لسان أو فهرس، تنقلب فيها الأوراق متلاحقة مهما كان عددها */
  const go = (target: number, drag = false, far = false) => {
    if (target < 0) return;
    const to = open(target);
    if (turn || jumping || to === at || to < 0 || to >= count) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setIndex(to); return; }
    if (!drag && (far || Math.abs(to - at) > step)) { setJumping({ to, past: 0 }); return; }
    setTurn({ to, dir: to > at ? 'next' : 'prev', drag });
  };
  // الأوراق تنقص من طرف وتزيد في الآخر مع كل ورقة تنقلب، ثم تُفتح الوجهة
  const target = jumping?.to;
  useEffect(() => {
    if (target === undefined) return;
    const leaves = Math.abs(target - at) / step, { n, gap, total } = riffleTime(leaves);
    const steps = Array.from({ length: n - 1 }, (_, i) => window.setTimeout(() => setJumping((j) => j && { ...j, past: Math.round(((i + 1) * leaves) / n) }), 320 + i * gap));
    const end = window.setTimeout(() => { setIndex(target); setJumping(null); }, total);
    return () => { steps.forEach(window.clearTimeout); window.clearTimeout(end); };
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  const goRef = useRef(go);
  goRef.current = go;
  jump.current = (key) => go(pages.findIndex((p) => p.key === key), false, true);
  // مع بدء القفزة تصير الوجهة هي الحالية، فلا يذهب العدّ إلى البطاقة السابقة والأوراق تنقلب
  const here = jumping?.to ?? at, visible = pages.slice(here, here + step);
  const current = (visible.find((p) => p.key && p.key === activeKey) ?? visible.find((p) => p.key))?.key ?? cards[0]?.key;
  // التلاوة تفتح ورقة ما يُتلى
  useEffect(() => {
    if (!activeKey || visible.some((p) => p.key === activeKey)) return;
    goRef.current(pages.findIndex((p) => p.key === activeKey));
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** بطاقة الورقة المفتوحة، وفارغة في صفحات الفهرس */
  const shownKey = visible.some((p) => p.key) ? current ?? '' : '';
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
  /** السبحة والفهرس بعرض واحد وهامش ١٠ من جانبي الشريط الظاهر؛ وجه السبحة ٩٤٪ من مربعها، وما زاد من ظلها يُقص عند طرف الجلد */
  const strip = STRAP - size.zone - thick, face = strip - 20, box100 = face / 0.94, tallyTop = size.h - box100 * 0.97;
  /** ألسنة الأقسام خارجة من طرف الورق، تلحقه كلما نقص */
  const tongues = tabs.map((t, i) => {
    const on = t.groups.includes(cards.find((c) => c.key === shownKey)?.group ?? '');
    return (
      <button key={t.name} type="button" aria-label={`قسم ${t.name}`} title={t.name} aria-current={on || undefined} onClick={() => go(t.page, false, true)}
        className="absolute cursor-pointer" style={{ left: -edgeW - size.zone + 2, top: 12 + i * 40, width: size.zone - 1, height: 40, zIndex: 0 }}>
        <span className="aan-tab font-tajawal" style={{ background: t.ink, filter: on ? 'brightness(1.25)' : 'brightness(.82)' }}>{t.name}</span>
      </button>
    );
  });
  /** تجويف الفهرس: هامشه ١٠ من جانبي الطيّة، وارتفاعه ٦٠٪ منها أو ما تتركه القائمتان والسبحة، وبينه وبين السبحة ١٠ */
  /** دفتر الجوال بتقسيمة لمى (docs/notebook-layout.md): kx لعرض العمود وky لارتفاع الورقة */
  const tall = strapped && !spread, kx = STRAP / 121, ky = size.h / 382, lip = tall ? 16 : 29;
  const nookEnd = tall ? 301 * ky : size.h - face - 10;
  const nook = tall ? { w: 99 * kx, h: 219 * ky } : { w: face, h: Math.min(Math.round((size.h + 25) * 0.6), nookEnd - 54) };
  const nookTop = nookEnd - nook.h, nookLeft = tall ? 6 * kx : 10;
  /** فوق الفهرس تجويف قائمة القارئ: ارتفاعه ٢٠ وبينهما ١٠ */
  const light = !!LEATHERS[color]?.light;
  const hollow = <>
    {above && !tall && <div className="absolute" style={{ left: 10, top: -48, width: face, height: 20 }}><LeatherRecess slim light={light} /></div>}
    <div className="absolute" style={{ left: nookLeft, top: 0, width: nook.w, height: nook.h }}><LeatherRecess light={light} /></div>
  </>;
  /** وجه العداد: عرضه ٧٤ من ١٢١ في تقسيمة الجوال */
  const boxW = tall ? (74 * kx) / 0.94 : box100;
  const tallyAt = tall ? 308 * ky - boxW * 0.03 : tallyTop;
  const tally = below && (
    <div className="absolute overflow-hidden" style={{ left: 0, top: 0, width: tall ? 93 * kx : strip, height: boxW * 1.12 }}>
      <div className="absolute" style={{ left: (tall ? 12.8 * kx : 10) - boxW * 0.03, top: boxW * 0.06 }}>{below(boxW)}</div>
    </div>
  );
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
        <div dir="ltr" className={`relative flex flex-col items-center ${spread && !strapped ? '' : 'aan-open-slide'}`}
          style={{ width: size.w * step, '--slide': `${size.slide}px`, '--open-ms': `${OPEN_MS}ms` } as React.CSSProperties}>
          {strapped && (
            <>
              <div aria-hidden="true" className="aan-strap-in absolute" style={{ left: -STRAP, right: spread ? -9 : 0, top: -lip, height: size.h + 10 + EMAIL_FOOT + lip, borderRadius: spread ? 10 : '10px 0 0 10px', zIndex: -1, boxShadow: '0 18px 34px rgba(0,0,0,.45), 0 3px 8px rgba(0,0,0,.35)', visibility: moving ? 'hidden' : undefined, ...smoothBackground(color) }} />
              {tall ? (
                <div dir="ltr" className="aan-strap-in absolute pointer-events-none" style={{ left: -STRAP, width: STRAP + size.w, top: 0, height: size.h, zIndex: 40, visibility: moving ? 'hidden' : undefined }}>
                  {strap?.(false, { kx, ky })}
                  {/* ألسنة الأقسام أفقية على رأس الورقة، أولها القرآن من اليمين */}
                  {TABS.map((t, i) => {
                    const k = size.w / 269, first = tabs.find((x) => x.name === t.name);
                    const on = t.groups.includes(cards.find((c) => c.key === shownKey)?.group ?? '');
                    return (
                      <button key={t.name} type="button" aria-label={`قسم ${t.name}`} aria-current={on || undefined} disabled={!first} onClick={() => first && go(first.page, false, true)}
                        className="pointer-events-auto absolute flex items-end cursor-pointer disabled:cursor-default" style={{ right: [31, 92, 146][i] * k, width: [60, 52, 52][i] * k, top: -18, height: 18 }}>
                        <span dir="rtl" className={`block w-full text-center font-tajawal whitespace-nowrap ${on ? 'font-bold' : ''}`}
                          style={{ height: 12.5, lineHeight: '12.5px', fontSize: 8.5, color: first ? '#2b2926' : '#8d877c', background: 'linear-gradient(180deg,#f3f0ea,#d9d4ca)', borderRadius: '0 2px 0 0', clipPath: 'polygon(6px 0,100% 0,100% 100%,0 100%,0 6px)' }}>{['القــرآن الكريم', 'الأدعــية', 'الذكـــــر'][i]}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div dir="rtl" className="aan-strap-in absolute flex" style={{ right: 0, top: -24, zIndex: 40, color: inkOn(color), visibility: moving ? 'hidden' : undefined }}>
                    {strap?.(true, { kx, ky })}
                  </div>
                  <div className="aan-strap-in absolute flex flex-col gap-[10px]" style={{ left: -STRAP + 10, width: face, top: nookTop - 48, zIndex: 40, color: inkOn(color), visibility: moving ? 'hidden' : undefined }}>{above}</div>
                </>
              )}
              <div className="absolute" style={{ left: -STRAP, top: nookTop, visibility: moving ? 'hidden' : undefined }}>
                {hollow}
                {/* العنوان فوق الحاوية، يمين، بلا خلفية */}
                <button type="button" dir="rtl" onClick={() => go(0, false, true)} className="aan-toc aan-strap-in absolute text-right font-tajawal font-bold cursor-pointer" style={{ ...(tall ? { left: 68 * kx - 30, width: 60, top: -12, height: 12, textAlign: 'center', fontSize: 11 * kx, lineHeight: '12px' } : { left: 10, top: -22, width: face, height: 20, paddingRight: 2, fontSize: 12, lineHeight: '20px' }), color: light ? '#000000' : inkOn(color) }}>الفهرس</button>
                <div className="aan-strap-in absolute" style={{ left: nookLeft + 3, top: 3, width: nook.w - 6, color: inkOn(color) }}>
                  <FlowIndex cards={cards} shownKey={shownKey} height={nook.h - 6} onPick={(key) => (key ? jump.current(key) : go(0, false, true))} />
                </div>
              </div>
              {/* السبحة أسفل اللسان، وتنفتح معه (FlowOpening) */}
              {below && <div className="absolute" style={{ left: -STRAP, top: tallyAt - boxW * 0.06, visibility: moving ? 'hidden' : undefined }}>{tally}</div>}
              {/* هامش سفلي فيه إيميل لمى */}
              <div className="aan-strap-in absolute" style={{ left: -STRAP, right: spread ? -9 : 0, top: size.h + 10, zIndex: 40, visibility: moving ? 'hidden' : undefined }}>
                <EmailFoot light={light} />
              </div>
              {/* ألوان الجلد: حبّات بيضاوية عمودية في الممر بين الفهرس والورق، فوق السبحة */}
              {onColor && (
                <div dir="ltr" className="aan-strap-in absolute flex flex-col items-center" style={{ left: -STRAP + (tall ? 89 * kx : 10 + face), width: tall ? 20 * kx : STRAP - 10 - face - edgeW, top: tall ? 315 * ky : Math.round(size.h * 0.76) - 36, visibility: moving ? 'hidden' : undefined }}>
                  {Object.entries(LEATHERS).map(([hex, l]) => (
                    <button key={hex} type="button" aria-label={l.name} title={l.name} aria-pressed={color === hex} onClick={() => onColor(hex)} className="grid place-items-center cursor-pointer" style={{ width: 20, height: tall ? 18 * ky : 24 }}>
                      <span className="block rounded-full" style={{ width: 8, height: tall ? 16 * ky : 19, backgroundColor: hex, backgroundImage: `linear-gradient(90deg,rgba(255,255,255,.3),rgba(255,255,255,0) 45%,rgba(0,0,0,.28)),url(${l.img})`, backgroundSize: 'auto,60px',
                        boxShadow: `${color === hex ? '0 0 0 1.5px #C79A4B,' : ''}0 1px 2px rgba(0,0,0,.6),0 0 1px ${light ? 'rgba(90,72,54,.6)' : 'rgba(255,255,255,.4)'}` }} />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <div role="group" aria-roledescription="كتاب" aria-label={`البطاقة ${where}`} tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(at + step); if (e.key === 'ArrowRight') go(at - step); }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            className="flow-book relative shrink-0 focus:outline-none" style={{ width: size.w * step, height: size.h, touchAction: 'pan-y', userSelect: 'none', visibility: moving ? 'hidden' : undefined, '--stack': stack } as React.CSSProperties}>
            {!tall && tongues}
            {/* الغلاف مفتوحًا تحت الورقتين */}
            {spread && !strapped && <div aria-hidden="true" className="absolute" style={{ inset: '-8px -9px -12px', borderRadius: 10, zIndex: -1, boxShadow: '0 18px 34px rgba(0,0,0,.55), 0 3px 8px rgba(0,0,0,.45)', ...smoothBackground(color) }} />}
            <BinderBar x={spread ? size.w : size.w + u * 0.45} w={size.w} h={size.h} />
            <BinderRings w={size.w} from={spread ? size.w - u * 0.95 : size.w - u * 0.95} to={spread ? size.w + u * 0.95 : size.w + u * 1.45} />
            <div ref={live} className={`${spread ? '' : 'flow-sheet '}absolute inset-0`} style={{ zIndex: 1, visibility: jumping ? 'hidden' : undefined }}>{sheets(at)}</div>
            {jumping && !moving && (() => {
              const back = jumping.to < at, a = back ? jumping.to : at, z = back ? at : jumping.to;
              const sheet = (i: number, side?: boolean) => <div className={`flow-sheet ${side ? 'flow-sheet-r' : ''} absolute inset-0`}>{page(i)}</div>;
              return <FlowRiffle key={jumping.to} w={size.w} spread={spread} leaves={(z - a) / step} back={back} base={sheet(spread ? z + 1 : z)} first={sheet(spread ? a + 1 : a)} last={sheet(z, true)} right={sheet(a, true)}
                label={(f) => { const p = pages[Math.round(a + f * (z - a))]; return cards.find((c) => c.key === p?.key)?.label ?? ''; }} />;
            })()}
            {turn && <div ref={next} aria-hidden="true" className={`${spread ? '' : 'flow-sheet '}absolute inset-0 invisible`}>{sheets(turn.to)}</div>}
            <div ref={mount} aria-hidden="true" className={`absolute inset-0 z-20 ${turn ? '' : 'hidden'}`} style={{ clipPath: 'inset(-16px 0)' }} />
          </div>
          {moving && (
            <FlowOpening w={size.w} h={size.h} spread={spread} color={color} title={title} count={cards.length} thick={thick}
              left={page(spread ? at + 1 : at)} right={spread ? page(at) : null} side={tall ? null : tongues} closing={closing} onDone={() => (closing ? onClosed?.() : setOpening(false))} flap={strapped ? STRAP : 0} lip={lip} foot={10 + EMAIL_FOOT}
              onFlap={strapped ? <><div className="absolute left-0" style={{ top: nookTop + lip }}>{hollow}</div>{below && <div className="absolute left-0" style={{ top: tallyAt - boxW * 0.06 + lip }}>{tally}</div>}</> : null} />
          )}
        </div>
      )}
    </div>
  );
};
