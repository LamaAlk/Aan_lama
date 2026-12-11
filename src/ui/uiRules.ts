/**
 * «وضع تحرير الأدوات»: who sees what, decided by the admin on the screen itself.
 *
 * Three levels carry a mark, each found on the page as it is drawn (nothing hand-listed):
 *  - زر   (button): a button on a side rail
 *  - لوحة (panel):  a block of a popup window that holds tools
 *  - أداة (tool):   a labelled button inside a popup window
 * A mark is one of: none (everyone, visitors too) · red (admin only) · grey (admin and members, never visitors).
 * The mark of a button or a panel covers what is inside it, because hiding it hides its contents.
 *
 * The rules live in storage key RAQIM_UI_RULES_V1, which is one of the desk-look keys: the admin's
 * rules are published with her look and every device wears them (see publicLookBoot.ts).
 * Hiding is done by one stylesheet keyed on the role written on <html data-raqim-role>, so nothing
 * flickers in and out and no component needs to know about it.
 */

export type UiMark = 'red' | 'grey';
export type UiRole = 'admin' | 'member' | 'guest';
export const UI_RULES_KEY = 'RAQIM_UI_RULES_V1';
export const UI_EDIT_EVENT = 'raqim:ui-edit-change';

const RAILS = 'aside[aria-label="الشريط الجانبي"], [aria-label="مجموعات أدوات مسطور"]';
const WINDOWS = '.raqim-popup-glass, [role="dialog"]';

const readRules = (): Record<string, UiMark> => {
  try {
    const v = JSON.parse(localStorage.getItem(UI_RULES_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
let rules = readRules();

/** The steady part of a label: "فتح المصحف (ص 12)" → "فتح المصحف", "الحساب: لمى" → "الحساب". */
const stable = (s: string) => s.split(/[:(—\-|]/)[0].replace(/\s+/g, ' ').trim().slice(0, 60);
const labelOf = (el: Element) =>
  stable(el.getAttribute('aria-label') || el.getAttribute('data-tip') || el.getAttribute('title') || '');

let lastRailLabel = '';
let lastRailAt = 0;

const windowName = (win: Element): string => {
  const own = labelOf(win);
  if (own) return own;
  const known = win.getAttribute('data-ui-win');
  if (known) return known;
  if (lastRailLabel && performance.now() - lastRailAt < 2500) return lastRailLabel;
  // the first heading whose words do not change (a month or a page number would)
  for (const h of win.querySelectorAll('h1,h2,h3,h4,span,p')) {
    if (h.closest('button')) continue;
    const t = stable(h.textContent || '');
    if (t.length > 1 && !/[0-9٠-٩]/.test(t)) return t;
  }
  return 'نافذة';
};

/** The blocks of a window: step through single wrappers, then each child that holds a button. */
const panelsOf = (win: Element): Element[] => {
  let box: Element = win;
  for (let i = 0; i < 4; i++) {
    const kids = [...box.children].filter((k) => k.querySelector('button'));
    if (kids.length === 1 && kids[0].children.length > 1 && !kids[0].matches('button')) box = kids[0];
    else break;
  }
  return [...box.children].filter(
    (k) =>
      !k.matches('button') &&
      [...k.querySelectorAll('button')].some((b) => {
        const l = labelOf(b) || stable(b.textContent || '');
        return l && !/^(إغلاق|×)/.test(l);
      })
  );
};

const panelName = (panel: Element, index: number) => {
  const heading = [...panel.querySelectorAll('h1,h2,h3,h4,span,p,div')].find(
    (n) => n.children.length === 0 && (n.textContent || '').trim().length > 1 && !n.closest('button')
  );
  const t = stable(heading?.textContent || '');
  // a heading with numbers in it (a month, a page) changes; the block's place does not
  return t && !/[0-9٠-٩]/.test(t) ? t : `#${index + 1}`;
};

function tag(el: Element, id: string, level: 'btn' | 'pnl' | 'tool') {
  if (el.getAttribute('data-ui-id') !== id) el.setAttribute('data-ui-id', id);
  if (el.getAttribute('data-ui-level') !== level) el.setAttribute('data-ui-level', level);
  const mark = rules[id];
  if (mark) {
    if (el.getAttribute('data-ui-mark') !== mark) el.setAttribute('data-ui-mark', mark);
  } else if (el.hasAttribute('data-ui-mark')) el.removeAttribute('data-ui-mark');
}

function scan() {
  for (const rail of document.querySelectorAll(RAILS)) {
    for (const b of rail.querySelectorAll('button')) {
      if (b.closest(WINDOWS)) continue;
      const l = labelOf(b);
      if (l) tag(b, 'btn:' + l, 'btn');
    }
  }
  for (const win of document.querySelectorAll(WINDOWS)) {
    if (win.parentElement?.closest(WINDOWS)) continue;
    const name = windowName(win);
    if (!win.getAttribute('data-ui-win')) win.setAttribute('data-ui-win', name);
    panelsOf(win).forEach((p, i) => tag(p, `pnl:${name}/${panelName(p, i)}`, 'pnl'));
    for (const b of win.querySelectorAll('button')) {
      const l = labelOf(b) || stable(b.textContent || '');
      if (!l || /^(إغلاق|×)/.test(l)) continue;
      tag(b, `tool:${name}/${l}`, 'tool');
    }
  }
}

let queued = false;
const queueScan = () => {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    scan();
  });
};

const STYLE = `
html[data-raqim-role="member"] [data-ui-mark="red"],
html[data-raqim-role="guest"] [data-ui-mark="red"],
html[data-raqim-role="guest"] [data-ui-mark="grey"] { display: none !important; }
html[data-ui-edit] [data-ui-id] { outline: 1px dashed rgba(120,110,95,.45); outline-offset: 1px; }
html[data-ui-edit] [data-ui-mark="red"] { outline: 2px solid #D93A2B !important; }
html[data-ui-edit] [data-ui-mark="grey"] { outline: 2px solid #8E8A84 !important; }
html[data-ui-edit] [data-ui-id]:not(.absolute):not(.fixed):not(.sticky) { position: relative; }
html[data-ui-edit] [data-ui-id]::after {
  content: ''; position: absolute; top: -3px; left: -3px; width: 11px; height: 11px; border-radius: 50%;
  background: #fff; border: 1.5px solid #8E8A84; z-index: 5; pointer-events: none; box-sizing: border-box;
}
html[data-ui-edit] [data-ui-mark="red"]::after { background: #D93A2B; border-color: #fff; }
html[data-ui-edit] [data-ui-mark="grey"]::after { background: #8E8A84; border-color: #fff; }
html[data-ui-edit] [data-ui-level="pnl"]::after { width: 13px; height: 13px; border-radius: 3px; }
`;

const CORNER = 14;
/** In edit mode a click on the top-left corner of a marked element changes its mark instead of acting. */
function onClickCapture(e: MouseEvent) {
  if (!document.documentElement.hasAttribute('data-ui-edit')) return;
  const path = e.composedPath().filter((n): n is Element => n instanceof Element && n.hasAttribute('data-ui-id'));
  const hit = path.find((el) => {
    const r = el.getBoundingClientRect();
    return e.clientX - r.left <= CORNER && e.clientY - r.top <= CORNER && e.clientX >= r.left - 4 && e.clientY >= r.top - 4;
  });
  if (!hit) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  const id = hit.getAttribute('data-ui-id')!;
  const next: UiMark | undefined = !rules[id] ? 'red' : rules[id] === 'red' ? 'grey' : undefined;
  const all = { ...readRules() };
  if (next) all[id] = next;
  else delete all[id];
  rules = all;
  try {
    localStorage.setItem(UI_RULES_KEY, JSON.stringify(all));
  } catch {
    /* storage blocked */
  }
  scan();
}

const swallowCorner = (e: Event) => {
  if (!document.documentElement.hasAttribute('data-ui-edit')) return;
  const pe = e as PointerEvent;
  const path = pe.composedPath().filter((n): n is Element => n instanceof Element && n.hasAttribute('data-ui-id'));
  if (
    path.some((el) => {
      const r = el.getBoundingClientRect();
      return pe.clientX - r.left <= CORNER && pe.clientY - r.top <= CORNER && pe.clientX >= r.left - 4 && pe.clientY >= r.top - 4;
    })
  ) {
    e.stopPropagation();
    e.stopImmediatePropagation();
  }
};

let installed = false;
export function installUiRules() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  if (!document.documentElement.dataset.raqimRole) document.documentElement.dataset.raqimRole = 'guest';
  const style = document.createElement('style');
  style.id = 'raqim-ui-rules';
  style.textContent = STYLE;
  document.head.appendChild(style);
  document.addEventListener(
    'pointerdown',
    (e) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (b && b.closest(RAILS) && !b.closest(WINDOWS)) {
        lastRailLabel = labelOf(b);
        lastRailAt = performance.now();
      }
      swallowCorner(e);
    },
    true
  );
  document.addEventListener('mousedown', swallowCorner, true);
  document.addEventListener('click', onClickCapture, true);
  new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('storage', (e) => {
    if (e.key === UI_RULES_KEY) {
      rules = readRules();
      scan();
    }
  });
  scan();
}

/** The role this device shows the page as (the admin may preview the other two in edit mode). */
let realRole: UiRole = 'guest';
let preview: UiRole | null = null;
export function setUiRole(role: UiRole) {
  realRole = role;
  if (role !== 'admin') {
    preview = null;
    setUiEdit(false);
  }
  document.documentElement.dataset.raqimRole = preview ?? role;
}
export function previewUiRole(role: UiRole | null) {
  if (realRole !== 'admin') return;
  preview = role;
  document.documentElement.dataset.raqimRole = role ?? realRole;
  window.dispatchEvent(new Event(UI_EDIT_EVENT));
}
export const uiPreviewRole = () => preview;

export const isUiEdit = () => document.documentElement.hasAttribute('data-ui-edit');
export function setUiEdit(on: boolean) {
  if (on && realRole !== 'admin') return;
  if (on) document.documentElement.setAttribute('data-ui-edit', '');
  else {
    document.documentElement.removeAttribute('data-ui-edit');
    if (preview) {
      preview = null;
      document.documentElement.dataset.raqimRole = realRole;
    }
  }
  window.dispatchEvent(new Event(UI_EDIT_EVENT));
}

/** How many marks of each kind are set (for the edit bar). */
export function uiMarkCounts() {
  const r = readRules();
  const v = Object.values(r);
  return { red: v.filter((x) => x === 'red').length, grey: v.filter((x) => x === 'grey').length };
}
export function clearUiMarks() {
  rules = {};
  try {
    localStorage.setItem(UI_RULES_KEY, '{}');
  } catch {
    /* storage blocked */
  }
  scan();
}
