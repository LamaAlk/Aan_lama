/**
 * فتح جزء من الرف: يُفتح غلافه بحركة الدفتر، ثم تكمل ورقته حركتها حتى تأخذ مكان صفحة المصحف،
 * وبعدها تظهر الأشرطة وما حول الصفحة وهي تصغر إلى مقاسها.
 */
import React, { useEffect, useRef, useState } from 'react';
import { PART_STARTS } from '../../utils/khatmaSchedule';
import { FlowOpening } from './FlowOpening';
import { JUZ_ART, JUZ_EVENT, JuzFace } from './JuzShelf';
import './flow-leather.css';

const GROW_MS = 800, CHROME_MS = 700;
const EASE = 'cubic-bezier(.3,.7,.2,1)';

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

export function JuzArrival({ onOpenPage }: { onOpenPage: (page: number) => void }) {
  const [juz, setJuz] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);
  const overlay = useRef<HTMLDivElement>(null), book = useRef<HTMLDivElement>(null);
  const open = useRef(onOpenPage);
  open.current = onOpenPage;

  useEffect(() => {
    const on = (e: Event) => { setOpened(false); setJuz((e as CustomEvent<number>).detail); };
    window.addEventListener(JUZ_EVENT, on);
    return () => window.removeEventListener(JUZ_EVENT, on);
  }, []);

  // المصحف يُجهَّز تحت الغطاء من أول الحركة
  useEffect(() => { if (juz !== null) open.current(PART_STARTS[juz]); }, [juz]);

  useEffect(() => {
    if (juz === null || !opened) return;
    const running: Animation[] = [];
    let timer = 0, tries = 0;
    /** لا يظهر شريط تمرير من التكبير أثناء الحركة */
    const held: Array<[HTMLElement, string]> = [];
    const still = (start: HTMLElement) => {
      for (let el = start.parentElement; el; el = el.parentElement) { held.push([el, el.style.overflow]); el.style.overflow = 'hidden'; }
    };
    const release = () => { held.splice(0).reverse().forEach(([el, was]) => { el.style.overflow = was; }); };
    const done = () => { running.forEach((a) => a.cancel()); release(); setJuz(null); };
    const arrive = () => {
      const found = mushafPage(), from = book.current?.getBoundingClientRect();
      if (!found || !from) {
        if (++tries > 40) done(); else timer = window.setTimeout(arrive, 100);
        return;
      }
      const { frame, page } = found;
      const f = frame.getBoundingClientRect(), k = f.width / frame.offsetWidth, r = page.getBoundingClientRect();
      const dx = (from.left - f.left) / k - r.left, dy = (from.top - f.top) / k - r.top;
      const sx = from.width / k / r.width, sy = from.height / k / r.height;
      still(page);
      still(frame);
      // ما حول الصفحة يبقى مخفيًا حتى تستقر، ثم يظهر وهو يصغر
      around(page, frame).forEach((el) => running.push(el.animate([{ opacity: 0, scale: '1.18' }, { opacity: 1, scale: '1' }], { duration: CHROME_MS, delay: GROW_MS, easing: EASE, fill: 'both' })));
      running.push(page.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: GROW_MS, easing: EASE, fill: 'both' }));
      if (overlay.current) running.push(overlay.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }));
      timer = window.setTimeout(done, GROW_MS + CHROME_MS);
    };
    arrive();
    return () => { window.clearTimeout(timer); running.forEach((a) => a.cancel()); release(); };
  }, [juz, opened]);

  if (juz === null) return null;
  const w = Math.round(Math.min(280, window.innerWidth * 0.7)), h = Math.round(w / JUZ_ART);
  return (
    <div ref={overlay} data-juz-arrival className="fixed inset-0 z-[80] grid place-items-center bg-[#77736c]">
      <div ref={book} className="relative" style={{ width: w, height: h }}>
        <FlowOpening w={w} h={h} spread={false} color="#f4f1ea" title="" count={0} thick={8} flap={0} plain
          face={<JuzFace i={juz} w={w} />} left={<div className="flow-sheet absolute inset-0" />} right={null}
          onDone={() => setOpened(true)} />
        {opened && <div className="flow-sheet absolute inset-0" />}
      </div>
    </div>
  );
}
