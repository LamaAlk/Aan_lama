/**
 * فتح جزء من الرف: يُفتح غلافه بحركة الدفتر، ثم تتقدم ورقته اليسرى الفارغة إلى الشاشة وتكبر
 * حتى تساوي صفحة المصحف، وبعدها يظهر النص وباقي الأدوات وهي تصغر إلى مقاسها.
 */
import React, { useEffect, useRef, useState } from 'react';
import { PART_STARTS } from '../../utils/khatmaSchedule';
import { FlowOpening } from './FlowOpening';
import { JUZ_ART, JUZ_EVENT, JuzFace } from './JuzShelf';
import './flow-leather.css';

const GROW_MS = 850, CHROME_MS = 700;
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
  const cover = useRef<HTMLDivElement>(null), paper = useRef<HTMLDivElement>(null);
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
        if (++tries > 100) done(); else timer = window.setTimeout(arrive, 100);
        return;
      }
      const { frame, page } = found;
      const f = frame.getBoundingClientRect(), k = f.width / frame.offsetWidth, r = page.getBoundingClientRect();
      // مكان صفحة المصحف على الشاشة
      const to = { left: f.left + r.left * k, top: f.top + r.top * k, width: r.width * k, height: r.height * k };
      still(page);
      still(frame);
      // ١) الورقة اليسرى وحدها تتقدم إلى الشاشة وتكبر، وهي فارغة، حتى يساوي عرضها عرض الصفحة
      if (cover.current) running.push(cover.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }));
      if (paper.current) running.push(paper.current.animate([
        { transformOrigin: '0 0', transform: 'none' },
        { transformOrigin: '0 0', transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`, boxShadow: 'none' },
      ], { duration: GROW_MS, easing: EASE, fill: 'forwards' }));
      if (overlay.current) {
        running.push(overlay.current.animate([{ backgroundColor: '#77736c' }, { backgroundColor: '#f4f1ea' }], { duration: GROW_MS, fill: 'forwards' }));
        running.push(overlay.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: GROW_MS, fill: 'forwards' }));
      }
      // ٢) ثم يظهر النص وما حوله وهو يصغر إلى مقاسه
      [page, ...around(page, frame)].forEach((el) => running.push(el.animate([{ opacity: 0, scale: '1.18' }, { opacity: 1, scale: '1' }], { duration: CHROME_MS, delay: GROW_MS, easing: EASE, fill: 'both' })));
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
        <div ref={cover} className="absolute inset-0">
          <FlowOpening w={w} h={h} spread={false} color="#f4f1ea" title="" count={0} thick={8} flap={0} plain
            face={<JuzFace i={juz} w={w} />} left={<div className="flow-sheet absolute inset-0" />} right={null}
            onDone={() => setOpened(true)} />
        </div>
        {opened && <div ref={paper} className="flow-sheet absolute inset-0 z-40" style={{ boxShadow: '0 14px 30px rgba(0,0,0,.35)' }} />}
      </div>
    </div>
  );
}
