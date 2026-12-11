/**
 * «إضافة شريط»: leather straps, cut from the same picture as the plans strap, tucked into the book.
 * A section strap carries the section's name on its head; a page strap has a plain head.
 * Inside the book only the head shows above the pages, like a tab; the strap's body (with the
 * name written along it) lies over the pages only in its own section (or on its own page).
 * On the closed book every strap lies over the cover, full length, with its name.
 * Tap a head and it says its name; pull it up and the book opens there (set them up in «الأشرطة»).
 */
import React, { useEffect, useRef, useState } from 'react';
// the plans strap's leather band with its printed word taken off, so each strap carries its own name
import bandUrl from '../assets/brand/strap-band-plain.webp';
import { NotebookBookmark } from '../types';
import { StrapName, useStrapPull } from './StrapPull';
import { FONT_STACKS, StrapTint, letterLook, strapImgFilter, strapShadow } from './StrapLook';

export const NOTEBOOK_RIBBON_EVENT = 'raqim:notebook-ribbon';
/** Opens the straps manager (from the materials dial). */
export const RIBBONS_PANEL_EVENT = 'raqim:ribbons-panel';
export const requestRibbonsPanel = (anchor: { left: number; top: number }) =>
  window.dispatchEvent(new CustomEvent(RIBBONS_PANEL_EVENT, { detail: anchor }));
/** A notebook has at most this many pages (two per spread). */
export const MAX_NOTEBOOK_PAGES = 100;
export type NotebookRibbonAction = 'page' | 'section' | 'remove';
export const requestNotebookRibbon = (action: NotebookRibbonAction) =>
  window.dispatchEvent(new CustomEvent<NotebookRibbonAction>(NOTEBOOK_RIBBON_EVENT, { detail: action }));

/** Leather colours, taken in turn (the strap picture is red; the others are turned from it). */
export const RIBBON_COLORS = ['#8E2A2A', '#2F5D50', '#B08A3E', '#2E4A7A', '#6B4A8A', '#9A5B2E'];
export const TINT: Record<string, string> = {
  '#8E2A2A': 'none',
  '#2F5D50': 'hue-rotate(140deg) saturate(0.55) brightness(0.85)',
  '#B08A3E': 'hue-rotate(38deg) saturate(0.9) brightness(1.15)',
  '#2E4A7A': 'hue-rotate(215deg) saturate(0.7) brightness(0.9)',
  '#6B4A8A': 'hue-rotate(270deg) saturate(0.55) brightness(0.9)',
  '#9A5B2E': 'hue-rotate(20deg) saturate(0.85)',
};
/** Same proportions as the plans strap: the band is 424 of the 640-tall art, which is 0.57 of the book. */
const BAND_SHARE = 0.57 * (424 / 640);
/** How much of the head shows above the book (px). */
const HEAD_PX = 47;

/** Where a strap's body shows, as a mix (the old single choice is read as one). */
export const showSetOf = (b: NotebookBookmark) =>
  b.showSet ?? {
    cover: true,
    first: (b.show || 'cover-all') === 'cover-first',
    all: (b.show || 'cover-all') === 'cover-all' && b.kind !== 'page',
  };

export const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
export const nextSectionName = (list: NotebookBookmark[]) =>
  `قسم ${toAr(list.filter((b) => b.kind === 'section').length + 1)}`;

export const NotebookRibbons: React.FC<{
  bookmarks: NotebookBookmark[];
  /** Spread ids in book order. */
  spreadIds: string[];
  activeSpreadId?: string;
  /** A ribbon just added as a section: open its name for typing. */
  renameId?: string | null;
  onRenamed?: () => void;
  onJump: (spreadIndex: number) => void;
  onChange: (next: NotebookBookmark[]) => void;
  /** The book is closed: the straps lie over its cover (the right half). */
  onCover?: boolean;
  /** The book's key light, so raised and pressed lettering is lit like the leather. */
  lightAngleDeg?: number;
}> = ({ bookmarks, spreadIds, activeSpreadId, renameId, onRenamed, onJump, onChange, onCover = false, lightAngleDeg = 45 }) => {
  useEffect(() => {
    bookmarks.forEach((b) => ensureStrapFont(b.fontName, b.fontUrl));
  }, [bookmarks]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!renameId) return;
    const b = bookmarks.find((x) => x.id === renameId);
    if (!b) return;
    setEditing(b.id);
    setDraft(b.label || '');
    onRenamed?.();
  }, [renameId, bookmarks, onRenamed]);
  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  // in book order; straps of pages that no longer exist are left out
  const placed = bookmarks
    .map((b) => ({ b, idx: spreadIds.indexOf(b.spreadId) }))
    .filter((x) => x.idx >= 0)
    // on the closed cover only the straps that are set to show there
    .filter((x) => !onCover || showSetOf(x.b).cover)
    .sort((a, z) => a.idx - z.idx);
  if (!placed.length) return null;
  const activeIdx = activeSpreadId ? spreadIds.indexOf(activeSpreadId) : -1;
  const sections = placed.filter((p) => p.b.kind === 'section');
  /** Does this strap's body lie over the open spread? (its section, by its own rule) */
  const isHome = (p: (typeof placed)[number]) => {
    const set = showSetOf(p.b);
    if (p.b.kind === 'page') return p.idx === activeIdx;
    if (set.first && p.idx === activeIdx) return true;
    return set.all && activeIdx >= p.idx && activeIdx <= sectionEndSpread(p.b, p.idx, sections.map((q) => q.idx));
  };

  // Heads along the top edge, first ones on the right (an Arabic book), clear of the plans strap
  // in the middle: right page 90% → 60%, then the left page 40% → 10% (from the left edge).
  const n = placed.length;
  const slot = (i: number) => {
    const own = placed[i].b.xPct;
    if (onCover) {
      // the closed cover is the right half of the book
      if (own != null) return 50 + own / 2;
      return 92 - i * Math.min(7, 34 / Math.max(1, n));
    }
    return own ?? defaultSlot(i, n);
  };

  const commitName = (id: string) => {
    const name = draft.trim().slice(0, 24);
    onChange(bookmarks.map((b) => (b.id === id ? { ...b, label: name || b.label } : b)));
    setEditing(null);
  };

  return (
    <div
      className={`notebook-ribbons absolute inset-0 z-[24] pointer-events-none ${onCover ? 'on-cover' : ''}`}
      dir="rtl"
    >
      {placed.map((p, i) => {
        const { b, idx } = p;
        const section = b.kind === 'section';
        const home = onCover || isHome(p);
        return (
          <div
            key={b.id}
            className={`notebook-ribbon group ${home ? 'is-home' : ''}`}
            style={{
              left: `${slot(i)}%`,
              // her own picture is a whole strap (head, body and end); the leather is the band alone
              height: `${(b.imageUrl ? 0.57 : BAND_SHARE) * ((b.scalePct ?? 100) / 100) * 100}%`,
              top: -45 + (b.yNudgePx ?? 0),
              filter: strapShadow(b.depthPct, home),
              // raised by Y: more of the head shows above the book, so it never looks cut off
              ['--strap-head' as string]: `${Math.max(8, 47 - (b.yNudgePx ?? 0))}px`,
            } as React.CSSProperties}
          >
            <div className="relative h-full" style={{ transform: editorTransform(b) }}>
              <img
                src={b.imageUrl || bandUrl}
                alt=""
                draggable={false}
                className="block h-full w-auto select-none pointer-events-none"
                style={{ filter: strapImgFilter(b.colorHex, b.imageUrl ? 'none' : TINT[b.color] || 'none') }}
              />
              <StrapTint src={b.imageUrl || bandUrl} colorHex={b.colorHex} glossPct={b.glossPct} className="inset-0" />
              {b.overUrl && (
                <img
                  src={b.overUrl}
                  alt=""
                  draggable={false}
                  className="absolute left-1/2 top-[38%] w-[70%] -translate-x-1/2 select-none pointer-events-none"
                />
              )}
            </div>
            {/* the head: tap says its name, pull it up to open the book there */}
            <StrapHead
              name={section ? b.label || 'قسم' : `صفحة ${toAr(idx * 2 + 1)}`}
              current={home}
              headPx={Math.max(8, HEAD_PX - (b.yNudgePx ?? 0))}
              onPull={() => onJump(idx)}
            />
            {/* the name, written along the strap from its head down its body */}
            {(section || b.text) && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-[6px] bottom-[10%] flex justify-center overflow-hidden pointer-events-none font-bold leading-none whitespace-nowrap"
                // written along the strap (turned on its side), like «الخطط» on the plans strap
                style={{
                  writingMode: 'vertical-rl',
                  textOrientation: 'sideways',
                  fontSize: b.textSize ?? 12,
                  fontFamily: b.textFont === 'custom' && b.fontName ? `'${b.fontName}', ${FONT_STACKS.default}` : FONT_STACKS[b.textFont && b.textFont !== 'custom' ? b.textFont : 'default'],
                  ...letterLook(b.textStyle, lightAngleDeg),
                }}
              >
                {b.text ?? b.label}
              </span>
            )}
            {editing === b.id && (
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => commitName(b.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitName(b.id);
                  if (e.key === 'Escape') setEditing(null);
                }}
                aria-label="اسم القسم"
                className="absolute left-1/2 -translate-x-1/2 w-28 h-7 px-2 rounded-full bg-white dark:bg-[#24211D] text-[11px] text-center font-alexandria outline-none border border-[#C5A572] shadow-lg pointer-events-auto"
                style={{ top: -40 }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

/** The ribbon editor's size, move, turn and tilt for a strap's picture. */
export const editorTransform = (b: NotebookBookmark) =>
  `translate(${b.imgDx ?? 0}px, ${b.imgDy ?? 0}px) rotate(${b.imgRot ?? 0}deg) skewY(${b.imgTilt ?? 0}deg) scale(${(b.imgScaleX ?? 100) / 100}, ${(b.imgScaleY ?? 100) / 100})`;

/** Teach the page a font she loaded for a strap (once per name). */
const loadedFonts = new Set<string>();
export const ensureStrapFont = (name?: string, url?: string) => {
  if (!name || !url || loadedFonts.has(name) || typeof FontFace === 'undefined') return;
  loadedFonts.add(name);
  new FontFace(name, `url(${url})`)
    .load()
    .then((f) => document.fonts.add(f))
    .catch(() => loadedFonts.delete(name));
};

/** Where a strap's head sits along the top of the book when she has not placed it:
 *  first ones on the right (an Arabic book), clear of the plans strap in the middle. */
export const defaultSlot = (i: number, n: number) => {
  const step = Math.min(7.5, 60 / Math.max(1, n));
  const onRight = Math.ceil(n / 2);
  return i < onRight ? 90 - i * step : 40 - (i - onRight) * step;
};

/** Last spread of a section: her «to page» if set, else just before the next section, else the end. */
export const sectionEndSpread = (b: NotebookBookmark, startIdx: number, sectionStarts: number[]) => {
  if (b.toPage && b.toPage > 0) return Math.max(startIdx, Math.ceil(b.toPage / 2) - 1);
  const next = sectionStarts.find((q) => q > startIdx);
  return next != null ? next - 1 : Number.MAX_SAFE_INTEGER;
};

/** A strap's head: the part above the book. It lifts as she pulls it up. */
const StrapHead: React.FC<{ name: string; current: boolean; headPx: number; onPull: () => void }> = ({
  name,
  current,
  headPx,
  onPull,
}) => {
  const { pull, showName, handlers } = useStrapPull(onPull);
  return (
    <>
      <button
        type="button"
        {...handlers}
        title={name}
        aria-label={`${name} — اسحبيه لفوق يفتح`}
        aria-current={current ? 'page' : undefined}
        className="absolute inset-x-0 top-0 pointer-events-auto cursor-grab active:cursor-grabbing touch-none"
        style={{ height: headPx - 4 }}
      />
      <StrapName show={showName} name={name} />
      <PullLift px={pull} />
    </>
  );
};

/** While she pulls, the whole strap rises with her finger (and sways a hair, like cloth); let go and it eases back
 *  with a small overshoot instead of snapping. */
const PullLift: React.FC<{ px: number }> = ({ px }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const strap = ref.current?.parentElement;
    if (!strap) return;
    strap.style.transition = px > 0 ? 'none' : 'translate 420ms cubic-bezier(.3,1.45,.5,1), rotate 420ms cubic-bezier(.3,1.45,.5,1)';
    strap.style.translate = px > 0 ? `0 ${-px}px` : '0 0';
    strap.style.rotate = px > 0 ? `${Math.min(2.2, px * 0.07)}deg` : '0deg';
    strap.style.transformOrigin = '50% 0%';
  }, [px]);
  return <span ref={ref} hidden />;
};
