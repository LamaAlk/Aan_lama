/**
 * فتح جزء من الرف: يبدأ بحجمه العادي ويكبر مع انفتاح الورق، حتى تقع ورقته اليسرى في موضع صفحة المصحف
 * والغلاف خارج الشاشة، وبعدها يظهر النص وباقي الأدوات وهي تصغر إلى مقاسها.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PART_STARTS } from '../../utils/khatmaSchedule';
import { FlowOpening } from './FlowOpening';
import { JUZ_EVENT, JUZ_NAMES, JuzFace } from './JuzShelf';
import './flow-leather.css';

/** الآيات تبدأ تظهر قبل نهاية الحركة بثانية */
const CHROME_MS = 1000;
/** مدة التقليب كله، وتستقر الصفحة في موضعها قبل نهايته بثانية ونصف */
const JUZ_MS = 3000, SETTLE_MS = JUZ_MS - 1500;
const EASE = 'cubic-bezier(.3,.6,.35,1)';

/** صفحة المصحف داخل إطاره، إن جهزت */
function mushafPage() {
  const frame = document.querySelector<HTMLIFrameElement>('iframe[title="المصحف وكليم"]');
  const page = frame?.contentDocument?.querySelector<HTMLElement>('.book-spread-shell');
  return frame && page && frame.offsetWidth && page.offsetWidth ? { frame, page } : null;
}

/** كل ما حول الصفحة: إخوتها وإخوة آبائها، في الإطار ثم في التطبيق */
function around(page: HTMLElement, frame: HTMLElement) {
  const list: HTMLElement[] = [];
  for (const start of [page, frame]) {
    for (let el = start; el.parentElement && el !== el.ownerDocument.body; el = el.parentElement) {
      for (const other of Array.from(el.parentElement.children) as HTMLElement[]) {
        if (other !== el && !/^(SCRIPT|STYLE|LINK)$/.test(other.tagName) && !other.hasAttribute('data-juz-arrival')) list.push(other);
      }
    }
  }
  return list;
}

/** صورة ساكنة للمكتبة كما هي الآن، تبقى خلف الحركة بينما يُجهَّز المصحف تحتها */
function snapshot() {
  const root = document.getElementById('root');
  if (!root) return null;
  const box = root.getBoundingClientRect(), node = root.cloneNode(true) as HTMLElement;
  const from = Array.from(root.querySelectorAll<HTMLElement>('*')), to = Array.from(node.querySelectorAll<HTMLElement>('*'));
  // مواضع تمرير الرفوف كما تركتها
  const scrolls = from.flatMap((el, n) => (el.scrollLeft || el.scrollTop ? [[to[n], el.scrollLeft, el.scrollTop] as const] : []));
  node.querySelectorAll('iframe,script,audio,video').forEach((el) => el.remove());
  Object.assign(node.style, { position: 'absolute', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  return { node, scrolls };
}

export function JuzArrival({ onOpenPage }: { onOpenPage: (page: number) => void }) {
  const [juz, setJuz] = useState<{ page: number; name: string } | null>(null);
  /** موضع صفحة المصحف على الشاشة؛ الحركة تُرسم بمقاسه */
  const [spot, setSpot] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [opened, setOpened] = useState(false);
  const overlay = useRef<HTMLDivElement>(null);
  const behind = useRef<ReturnType<typeof snapshot>>(null);
  const backdrop = useCallback((host: HTMLDivElement | null) => {
    const shot = behind.current;
    if (!host || !shot) return;
    host.appendChild(shot.node);
    shot.scrolls.forEach(([el, x, y]) => { el.scrollLeft = x; el.scrollTop = y; });
  }, []);
  const open = useRef(onOpenPage);
  open.current = onOpenPage;

  useEffect(() => {
    const on = (e: Event) => { behind.current = snapshot(); setSpot(null); setOpened(false); const d = (e as CustomEvent<number | { page: number; name: string }>).detail; setJuz(typeof d === 'number' ? { page: PART_STARTS[d], name: JUZ_NAMES[d] } : d); };
    window.addEventListener(JUZ_EVENT, on);
    return () => window.removeEventListener(JUZ_EVENT, on);
  }, []);

  // يُجهَّز المصحف تحت الغطاء، ويُقاس موضع صفحته بعد أن يثبت
  useEffect(() => {
    if (juz === null) return;
    open.current(juz.page);
    let timer = 0, tries = 0, last = '';
    const measure = () => {
      const found = mushafPage();
      if (found) {
        const { frame, page } = found;
        const f = frame.getBoundingClientRect(), k = f.width / frame.offsetWidth, r = page.getBoundingClientRect();
        const exact = [f.left + r.left * k, f.top + r.top * k, r.width * k, r.height * k], now = exact.map(Math.round);
        if (now.join() === last) {
          // مقاسات الصفحة كما هي بكسورها، لتنطبق الورقة عليها تمامًا
          const [left, top, width, height] = exact;
          // في العرض الواسع صفحتان متجاورتان: الحركة بمقاس اليسرى
          setSpot({ left, top, width: width > height ? width / 2 : width, height });
          return;
        }
        last = now.join();
      }
      if (++tries > 100) setJuz(null); else timer = window.setTimeout(measure, 100);
    };
    measure();
    return () => window.clearTimeout(timer);
  }, [juz]);

  useEffect(() => {
    if (!spot) return;
    const t = window.setTimeout(() => setOpened(true), JUZ_MS - CHROME_MS);
    return () => window.clearTimeout(t);
  }, [spot]);

  // يظهر النص وما حوله وهو يصغر إلى مقاسه، وتتلاشى الورقة المتحركة فوقه حتى تنتهي الحركة
  useEffect(() => {
    if (!opened) return;
    const found = mushafPage();
    if (!found) { setJuz(null); return; }
    const { frame, page } = found;
    const running: Animation[] = [];
    /** لا يظهر شريط تمرير من التكبير أثناء الحركة */
    const held: Array<[HTMLElement, string]> = [];
    for (const start of [page, frame]) {
      for (let el = start.parentElement; el; el = el.parentElement) { held.push([el, el.style.overflow]); el.style.overflow = 'hidden'; }
    }
    const release = () => { held.splice(0).reverse().forEach(([el, was]) => { el.style.overflow = was; }); };
    // الشريطان العلوي والسفلي ثابتان: لا يكبَّران ولا يُخفيان، تتلاشى فوقهما صورة المكتبة فقط
    [page, ...around(page, frame).filter((el) => !el.matches('aside, .raqim-topbar') && !el.querySelector('.raqim-topbar'))].forEach((el) => running.push(el.animate([{ opacity: 0, scale: '1.18' }, { opacity: 1, scale: '1' }], { duration: CHROME_MS, easing: EASE, fill: 'both' })));
    if (overlay.current) running.push(overlay.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CHROME_MS, easing: 'ease-in', fill: 'forwards' }));
    const timer = window.setTimeout(() => { running.forEach((a) => a.cancel()); release(); setJuz(null); }, CHROME_MS);
    return () => { window.clearTimeout(timer); running.forEach((a) => a.cancel()); release(); };
  }, [opened]);

  if (juz === null) return null;
  return (
    <div ref={overlay} data-juz-arrival className="fixed inset-0 z-[80] overflow-hidden">
      <div ref={backdrop} data-juz-backdrop inert className="absolute inset-0 z-0 isolate bg-[#F6F4EF] dark:bg-[#141311]" />
      {/* يبدأ بحجمه العادي ويكبر ٥٠٪ مع انفتاح الورق حتى يطابق الصفحة */}
      {spot && (
        /* لا يغطي الكتاب الشريطين: يُقص عند حدي صفحة المصحف */
        <div className="absolute inset-0 z-10" style={{ clipPath: `inset(${spot.top - 2}px 0 ${Math.max(0, window.innerHeight - spot.top - spot.height - 4)}px 0)` }}>
        <div className="absolute" style={{ ...spot, animation: `aan-juz-grow ${SETTLE_MS}ms cubic-bezier(.4,0,.3,1) both` }}>
          <FlowOpening w={spot.width} h={spot.height} spread={false} ms={JUZ_MS} color="#f4f1ea" title="" count={0} thick={8} flap={0} plain
            face={<JuzFace name={juz.name} w={spot.width} />} left={<div className="flow-sheet absolute inset-0" />} right={null}
            onDone={() => {}} />
        </div>
        </div>
      )}
    </div>
  );
}
