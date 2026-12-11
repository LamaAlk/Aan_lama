/**
 * Aan_lama — one page of «مصحف المدينة ١٤٤١» (مجمع الملك فهد).
 *
 * The page is the Complex's own drawing, inlined as SVG: its grey frame removed, each surah header kept
 * as its frame only, and its text ink split so that every word is its own path (data-w="surah:ayah:word").
 * So everything that marks a word — finger tracking, selection — colours the word's ink itself, never a
 * rectangle over it. The ayah ends are drawn with the 1441 print's own marker (QCF4 glyphs).
 * Over the drawing lies an invisible text layer (one span per word, where the word is printed), so the
 * Quran can be selected, copied and found with the browser's search.
 *
 * Finger tracking (Lama's rule): the verses start 70% transparent. Where the finger is:
 *   the word under it and the two before it — black;
 *   the two after it — soft black;
 *   everything after those — stays light grey;
 *   everything passed and read before those — #165645.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SURAHS_META } from '../utils/quranData';
import frameLama from '../assets/mushaf/frame-lama.webp';
import { itemKey, loadLayout, loadMarkers, loadPageSvg, loadText, verseIndex, verseTokens, type Mushaf1441Layout, type PageLine } from '../utils/mushaf1441';

const AR = '٠١٢٣٤٥٦٧٨٩';
const toAr = (n: number) => String(n).replace(/\d/g, (d) => AR[Number(d)]);
const BASMALA = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ';
const READ = '#165645';
/** the same green, lighter, so it shows on the dark page */
const READ_DARK = '#3E9C83';
const MARKER = '#2C7A6E';
const SELECTED = '#1D6FD1';
/** Lama's frame: its proportions and where its inside starts (shares of its width / height) */
const FRAME = { aspect: 0.7578, inner: 0.7255, l: 0.0564, r: 0.0568, t: 0.0367, b: 0.037 };

/** A line of invisible text, stretched to the printed line's width so a selection covers the same words. */
function TextLine({ line, W, H, children, className = '' }: { line: PageLine; W: number; H: number; children: React.ReactNode; className?: string; key?: React.Key }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const a = outer.current, b = inner.current;
    if (!a || !b) return;
    const fit = () => { const w = b.offsetWidth; if (w > 0) setScale(a.clientWidth / w); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(a);
    let alive = true;
    void document.fonts.ready.then(() => { if (alive) fit(); });
    return () => { alive = false; ro.disconnect(); };
  }, []);
  const [y0, y1, x0, x1] = line;
  return (
    <div
      ref={outer}
      className={'raqim-m1441-line ' + className}
      style={{ top: (y0 / H) * 100 + '%', height: ((y1 - y0) / H) * 100 + '%', left: (x0 / W) * 100 + '%', width: ((x1 - x0) / W) * 100 + '%' }}
    >
      <span ref={inner} className="raqim-m1441-text" style={{ transform: 'scaleX(' + scale + ')', fontSize: ((y1 - y0) / H) * 100 * 0.5 + 'cqh' }}>
        {children}
      </span>
    </div>
  );
}

/** how a word looks in finger tracking */
export type FingerTone = 'ahead' | 'next' | 'now' | 'read' | 'done';

export interface Mushaf1441PageProps {
  page: number;
  isDark?: boolean;
  /** verse keys «surah:ayah» to mark (the verse opened from a card, or the chosen ones) */
  markedKeys?: Set<string>;
  selecting?: boolean;
  onVerseClick?: (verseKey: string) => void;
  onSurahClick?: (surah: number, e: React.MouseEvent) => void;
  /** finger tracking: the tone of each word (by itemKey) and what to do when the finger reaches one */
  finger?: { tone: (key: string) => FingerTone; onTouch: (key: string) => void };
}

export const Mushaf1441Page: React.FC<Mushaf1441PageProps> = ({ page, isDark, markedKeys, selecting, onVerseClick, onSurahClick, finger }) => {
  const [svg, setSvg] = useState<string | null>(null);
  const [layout, setLayout] = useState<Mushaf1441Layout | null>(null);
  const [text, setText] = useState<string[] | null>(null);
  const [markers, setMarkers] = useState<Record<string, [string, number[]]> | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const stageRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setSvg(null);
    setFailed(false);
    Promise.all([loadPageSvg(page), loadLayout(), loadText(), loadMarkers()])
      .then(([s, l, t, m]) => {
        if (!alive) return;
        // two pages sit in one document: give each page's clip paths their own ids, or the second page's
        // text would be clipped by the first page's shapes (and vanish)
        const pre = 'm1441p' + page + '-';
        const own = s.replace(/\sid="([^"]+)"/g, ' id="' + pre + '$1"').replace(/url\(#([^)]+)\)/g, 'url(#' + pre + '$1)').replace(/href="#([^"]+)"/g, 'href="#' + pre + '$1"');
        setSvg(own); setLayout(l); setText(t); setMarkers(m);
      })
      .catch(() => { if (alive) setFailed(true); });
    // the neighbours, so turning the page is instant
    for (const n of [page + 2, page + 3]) if (n <= 604) void loadPageSvg(n).catch(() => undefined);
    return () => { alive = false; };
  }, [page]);

  const W = layout?.w || 510.236;
  const H = layout?.h || 729.448;
  const lines = useMemo(() => layout?.pages[page - 1] || [], [layout, page]);
  /** Lama's frame (frame-lama.webp) goes round the page; the page shows the box of the drawing that fills the
   *  frame's inside: the text's height, and the width the frame's proportions give, centred on the text */
  const [ty0, ty1, tcx] = page <= 2 ? [175, 480, 254] : page % 2 ? [86, 643, 223.5] : [86, 643, 285.5];
  const ch = ty1 - ty0, cw = ch * FRAME.inner;
  const cx0 = tcx - cw / 2, cy0 = ty0;

  const tokenCache = useRef(new Map<number, string[]>());
  const tokensOf = (s: number, a: number) => {
    const k = verseIndex(s, a);
    let t = tokenCache.current.get(k);
    if (!t) { t = verseTokens(text?.[k] || ''); tokenCache.current.set(k, t); }
    return t;
  };

  /** each word's [left, right] on the drawing (measured from its ink), and the line it sits on */
  const wordBoxes = useMemo(() => {
    const out: Array<{ key: string; wkey: string; x0: number; x1: number; y0: number; y1: number; end: number }> = [];
    for (const line of lines) {
      const [y0, y1, lx0, lx1, c, boxes] = line;
      if (!Array.isArray(c)) continue;
      const w = lx1 - lx0;
      c.forEach((it, j) => {
        const b = boxes?.[j] || [lx1 - it[4] * w, lx1 - it[3] * w];
        out.push({ key: itemKey(page, it), wkey: it[0] + ':' + it[1] + ':' + it[2], x0: b[0], x1: b[1], y0, y1, end: it[2] < 0 ? it[1] : 0 });
      });
    }
    return out;
  }, [lines, page]);

  /** colour each word's own ink: finger tones, then the selection on top */
  useEffect(() => {
    const root = inkRef.current;
    if (!root || !svg) return;
    const paint = (el: SVGElement, fill: string | null, opacity: number) => {
      el.style.fill = fill || '';
      el.style.opacity = opacity === 1 ? '' : String(opacity);
    };
    const toneFill = (wkey: string): [string | null, number] => {
      if (selected.has(wkey) || markedKeys?.has(wkey.split(':').slice(0, 2).join(':'))) return [SELECTED, 1];
      if (!finger) return [null, 1];
      const t = finger.tone(page + '|' + wkey.replace(/:(-?\d+)$/, '|$1'));
      if (t === 'ahead') return [null, 0.3];
      if (t === 'next') return [null, 0.6];
      if (t === 'read' || t === 'done') return [isDark ? READ_DARK : READ, 1];
      return [null, 1];
    };
    root.querySelectorAll<SVGElement>('[data-w]').forEach((el) => { const [f, o] = toneFill(el.getAttribute('data-w') || ''); paint(el, f, o); });
    root.querySelectorAll<SVGElement>('[data-m]').forEach((el) => { const [f, o] = toneFill(el.getAttribute('data-m') || ''); paint(el, f || MARKER, o); });
  });

  /** the selection, word by word: the words of the invisible layer inside it colour their own ink */
  useEffect(() => {
    const onSel = () => {
      const layer = layerRef.current;
      const sel = window.getSelection();
      const next = new Set<string>();
      if (layer && sel && sel.rangeCount && !sel.isCollapsed) {
        layer.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => { if (sel.containsNode(el, true)) next.add(el.dataset.k!); });
      }
      setSelected((old) => (old.size === next.size && [...next].every((k) => old.has(k)) ? old : next));
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  /** the word under the finger: the finger rests just under the line it reads, so look a little above it first */
  const touchAt = (clientX: number, clientY: number) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box || !finger) return;
    const x = ((clientX - box.left) / box.width) * W;
    const y = ((clientY - box.top) / box.height) * H;
    for (const dy of [0.5, 0, 0.95]) {
      for (const b of wordBoxes) {
        const yy = y - dy * (b.y1 - b.y0);
        if (yy >= b.y0 && yy <= b.y1 && x >= b.x0 && x <= b.x1) { finger.onTouch(b.key); return; }
      }
    }
  };

  return (
    <div className="raqim-m1441-fit">
      <div className="raqim-m1441-frame" style={{ aspectRatio: String(FRAME.aspect), ['--r' as string]: String(FRAME.aspect) } as React.CSSProperties}>
      <img src={frameLama} alt="" draggable={false} className="raqim-m1441-frame-img" />
      <div
        className={'raqim-m1441-page' + (isDark ? ' is-dark' : '') + (finger ? ' is-finger' : '')}
        style={{ left: FRAME.l * 100 + '%', right: FRAME.r * 100 + '%', top: FRAME.t * 100 + '%', bottom: FRAME.b * 100 + '%' }}
        aria-label={'صفحة ' + page}
        onPointerDown={finger ? (e) => touchAt(e.clientX, e.clientY) : undefined}
        onPointerMove={finger ? (e) => { if (e.pointerType === 'mouse' || e.buttons) touchAt(e.clientX, e.clientY); } : undefined}
      >
        <div ref={stageRef} className="raqim-m1441-stage" style={{ left: (-cx0 / cw) * 100 + '%', top: (-cy0 / ch) * 100 + '%', width: (W / cw) * 100 + '%', height: (H / ch) * 100 + '%' }}>
          {!svg && !failed && <div className="raqim-m1441-wait" />}
          {failed && <p className="raqim-m1441-failed">تعذّر تحميل الصفحة</p>}
          <div ref={inkRef} className="raqim-m1441-ink" aria-hidden="true">
            {svg && <div className="raqim-m1441-svg" dangerouslySetInnerHTML={{ __html: svg }} />}
            {svg && markers && (
              <svg className="raqim-m1441-svg-over" viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none">
                {wordBoxes.filter((b) => b.end).map((b) => {
                  const m = markers[String(b.end)];
                  if (!m) return null;
                  const [d, [xMin, yMin, xMax, yMax]] = m;
                  const s = (b.x1 - b.x0) / (xMax - xMin);
                  const cy = (b.y0 + b.y1) / 2;
                  return <path key={b.key} data-m={b.wkey} d={d} fill={MARKER}
                    transform={'translate(' + (b.x0 - xMin * s) + ',' + (cy + ((yMin + yMax) / 2) * s) + ') scale(' + s + ',' + -s + ')'} />;
                })}
              </svg>
            )}
          </div>

          {svg && text && (
            <div ref={layerRef} className="raqim-m1441-layer" dir="rtl">
              {lines.map((line, i) => {
                const c = line[4];
                if (!Array.isArray(c)) {
                  if ('h' in c) {
                    const name = SURAHS_META.find((m) => m.number === c.h)?.name || '';
                    return (
                      <TextLine key={i} line={line} W={W} H={H} className="is-head">
                        <span role="button" tabIndex={0} onClick={(e) => onSurahClick?.(c.h, e)}>سُورَةُ {name}</span>
                      </TextLine>
                    );
                  }
                  return <TextLine key={i} line={line} W={W} H={H}>{BASMALA}</TextLine>;
                }
                return (
                  <TextLine key={i} line={line} W={W} H={H}>
                    {c.map((it, j) => {
                      const verse = it[0] + ':' + it[1];
                      const k = verse + ':' + it[2];
                      const mark = markedKeys?.has(verse) ? ' is-marked' : '';
                      const click = selecting && onVerseClick ? () => onVerseClick(verse) : undefined;
                      const word = it[2] < 0 ? '﴿' + toAr(it[1]) + '﴾' : tokensOf(it[0], it[1])[it[2]] || '';
                      return (
                        <React.Fragment key={j}>
                          {j > 0 && ' '}
                          <span data-k={k} data-verse-key={verse} className={(it[2] < 0 ? 'raqim-m1441-end' : 'raqim-m1441-w') + mark + (click ? ' is-pick' : '')} onClick={click}>{word}</span>
                        </React.Fragment>
                      );
                    })}
                  </TextLine>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
