/**
 * مرقوم: a click on a card brings it to the middle, big, and hides the others. Inside the big card
 * everything works as usual (its filters too); a click on the empty space sends it back smoothly.
 */
import React, { useEffect, useRef } from 'react';

export function MarqumZoom({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const zoomed = useRef<{ card: HTMLElement; restore: () => void } | null>(null);

  /** The outermost tile under the pointer: rounded, filled, and big enough to be a card. */
  const cardAt = (target: HTMLElement) => {
    let found: HTMLElement | null = null;
    for (let el: HTMLElement | null = target; el && el !== root.current; el = el.parentElement) {
      if (el.hasAttribute('data-zoom-skip') || el.offsetWidth < 90 || el.offsetHeight < 60) continue;
      const s = getComputedStyle(el);
      if (parseFloat(s.borderTopLeftRadius) >= 3 && s.backgroundColor !== 'rgba(0, 0, 0, 0)') found = el;
    }
    return found;
  };

  const open = (card: HTMLElement) => {
    const box = root.current!.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    const parentScale = r.width / card.offsetWidth || 1;
    // البطاقة لا تُدار أبدًا. العريضة لها ترتيب طولي للجوال (data-zoom-tall="عرض,ارتفاع") تأخذه وهي مكبرة
    const phone = box.width < 768;
    const [tallW, tallH] = (phone && card.dataset.zoomTall ? card.dataset.zoomTall.split(',') : []).map(Number);
    const w = tallW ? tallW * parentScale : r.width, h = tallH ? tallH * parentScale : r.height;
    const k = Math.min((box.width * (phone ? 0.95 : 0.86)) / w, (box.height * (phone ? 0.96 : 0.82)) / h, 3.5);
    const dx = (box.left + box.width / 2 - (r.left + w / 2)) / parentScale;
    const dy = (box.top + box.height / 2 - (r.top + h / 2)) / parentScale;
    const undo: Array<() => void> = [];
    const set = (el: HTMLElement, style: Partial<CSSStyleDeclaration>) => {
      const before = el.getAttribute('style');
      el.setAttribute('data-zoom-anim', '');
      Object.assign(el.style, style);
      undo.push(() => {
        for (const key of Object.keys(style)) (el.style as any)[key] = '';
        if (before) el.setAttribute('style', before);
      });
    };
    // a `display: contents` wrapper has no box of its own, so what has to fade is what it holds
    const hide = (el: HTMLElement) => {
      if (getComputedStyle(el).display === 'contents') (Array.from(el.children) as HTMLElement[]).forEach(hide);
      else set(el, { opacity: '0', pointerEvents: 'none' });
    };
    for (let el: HTMLElement = card; el !== root.current && el.parentElement; el = el.parentElement) {
      for (const other of Array.from(el.parentElement.children) as HTMLElement[]) {
        if (other !== el) hide(other);
      }
      if (el !== card) {
        const before = el.style.overflow;
        el.style.overflow = 'visible';
        undo.push(() => { el.style.overflow = before; });
      }
    }
    card.setAttribute('data-zoom-on', '');
    set(card, { transform: `translate(${dx}px, ${dy}px) scale(${k})`, ...(tallW ? { width: `${tallW}px`, height: `${tallH}px` } : {}), position: getComputedStyle(card).position === 'static' ? 'relative' : '', zIndex: '30' });
    zoomed.current = {
      card,
      restore: () => {
        card.removeAttribute('data-zoom-on');
        card.style.transform = '';
        if (tallW) { card.style.width = `${r.width / parentScale}px`; card.style.height = `${r.height / parentScale}px`; }
        const done = () => undo.forEach((f) => f());
        window.setTimeout(done, 460);
      },
    };
  };

  const close = () => {
    zoomed.current?.restore();
    zoomed.current = null;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onClickCapture = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (!root.current?.contains(target)) return;
    const now = zoomed.current;
    if (now) {
      if (now.card.contains(target) && now.card.isConnected) return;
      e.stopPropagation();
      e.preventDefault();
      close();
      return;
    }
    // one click on a small card only enlarges it, wherever it lands; its buttons work once it is big
    if (target.closest('[data-zoom-skip]')) return;
    const card = cardAt(target);
    if (!card) return;
    e.stopPropagation();
    e.preventDefault();
    open(card);
  };

  return (
    <div ref={root} onClickCapture={onClickCapture} className={`marqum-zoom ${className}`}>
      {children}
    </div>
  );
}
