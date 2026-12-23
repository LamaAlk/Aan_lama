import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { PageFlip, FlipCorner } from 'page-flip';
import { MushafPageData, ReadingMode, ReadingTheme } from '../types/quran';
import {
  getPrimarySurahForPage,
  getSurahByNumber,
  toArabicDigits,
  TOTAL_MUSHAF_PAGES,
} from '../data/surahs';
import { getCachedPageSync } from '../services/quranApi';

export interface PageFlipRequest {
  direction: 'next' | 'prev';
  corner?: FlipCorner;
  isDouble: boolean;
  outgoingRightEl: HTMLElement | null;
  outgoingLeftEl: HTMLElement | null;
  incomingRightPage: MushafPageData | null;
  incomingRightPageNumber: number;
  incomingLeftPage: MushafPageData | null;
  incomingLeftPageNumber: number | null;
  fontSize: number;
  readingMode: ReadingMode;
  theme: ReadingTheme;
}

export interface PageFlipOverlayHandle {
  triggerFlip: (req: PageFlipRequest) => void;
}

interface PageFlipOverlayProps {
  rightPageNumber: number;
  leftPageNumber: number | null;
  isDouble: boolean;
  fontSize: number;
  readingMode: ReadingMode;
  theme: ReadingTheme;
  getOutgoingElements: () => {
    rightEl: HTMLElement | null;
    leftEl: HTMLElement | null;
  };
  /** Called silently when an interactive corner drag/click completes a page turn */
  onInteractiveFlipComplete: (direction: 'next' | 'prev') => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLiveComputedTextMetrics(sourceEl: HTMLElement | null): {
  fontSizePx: number | null;
  lineHeight: string | null;
} {
  if (!sourceEl) return { fontSizePx: null, lineHeight: null };
  const quranEl = sourceEl.querySelector<HTMLElement>('.font-quran');
  if (!quranEl) return { fontSizePx: null, lineHeight: null };
  const style = window.getComputedStyle(quranEl);
  const parsedFont = parseFloat(style.fontSize);
  return {
    fontSizePx: Number.isFinite(parsedFont) ? parsedFont : null,
    lineHeight: style.lineHeight || null,
  };
}

/**
 * Builds an exact visual match of a MushafPage sheet (20px header, narrow margins,
 * fitted typography, subtle curvature shading, and quiet page footer) for StPageFlip.
 */
function buildIncomingSheetElement(
  pageData: MushafPageData | null,
  pageNumber: number,
  side: 'single' | 'right' | 'left',
  fontSize: number,
  readingMode: ReadingMode,
  referenceEl: HTMLElement | null
): HTMLElement {
  const sheet = document.createElement('div');
  sheet.className =
    'mushaf-paper quran-sheet relative w-full h-full flex flex-col overflow-hidden select-none';
  sheet.setAttribute('dir', 'rtl');

  const curveClass =
    side === 'right'
      ? 'book-curve-right'
      : side === 'left'
      ? 'book-curve-left'
      : 'book-curve-single';

  const primarySurah = getPrimarySurahForPage(pageNumber);
  const juz = pageData?.juz ?? primarySurah.juz;

  const textColorClass =
    readingMode === 'full'
      ? 'text-[#181613] mono:text-black dark:text-[#EFE9DC]'
      : 'text-[#DDD9D0] mono:text-[#E2E2E2] dark:text-[#36332D]';

  const medallionColorClass =
    readingMode === 'full'
      ? 'text-[#8A6A3B] mono:text-black dark:text-[#D2B275]'
      : 'text-[#DDD9D0] mono:text-[#E2E2E2] dark:text-[#38352F]';

  let bodyHtml = '';
  if (pageData && pageData.ayahs.length > 0) {
    const parts: string[] = [];
    for (const ayah of pageData.ayahs) {
      if (ayah.numberInSurah === 1) {
        const surah = getSurahByNumber(ayah.surahNumber);
        const showBismillah = ayah.surahNumber !== 1 && ayah.surahNumber !== 9;
        parts.push(
          `<div class="my-1.5 select-none">
            <div class="flex items-center justify-between px-3 py-1 border-y border-[#D9CEB8] mono:border-neutral-300 dark:border-[#363129] bg-[#F5EFE2]/75 mono:bg-neutral-100/80 dark:bg-[#23201B]/80">
              <span class="text-[10px] font-medium text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">${escapeHtml(
                surah.revelationType
              )}</span>
              <span class="font-surah text-base font-bold text-[#1C1917] mono:text-black dark:text-[#F2ECE0]">﴿ ${escapeHtml(
                surah.name
              )} ﴾</span>
              <span class="text-[10px] font-medium text-[#7A6F5D] mono:text-neutral-500 dark:text-[#9E9484]">${toArabicDigits(
                surah.ayahCount
              )} آية</span>
            </div>
            ${
              showBismillah
                ? `<p class="font-quran text-center text-base text-[#3E3931] mono:text-neutral-800 dark:text-[#CFC7B8] mt-1 mb-0.5">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>`
                : ''
            }
          </div>`
        );
      }
      parts.push(
        `<span class="inline ${textColorClass}">${escapeHtml(
          ayah.text
        )} <span class="inline-block text-[0.72em] mx-0.5 ${medallionColorClass}">﴿${toArabicDigits(
          ayah.numberInSurah
        )}﴾</span> </span>`
      );
    }

    const liveMetrics = getLiveComputedTextMetrics(referenceEl);
    const approxChars = pageData.ayahs.reduce((sum, a) => sum + a.text.length, 0);
    const fallbackScale =
      approxChars > 950 ? 0.56 : approxChars > 720 ? 0.66 : approxChars > 480 ? 0.78 : 0.92;
    const basePx = liveMetrics.fontSizePx
      ? liveMetrics.fontSizePx
      : Math.max(13, Math.round(fontSize * fallbackScale));
    // Gentle adjustment if incoming page is much denser than current live page
    const previewFont =
      approxChars > 900 && basePx > 24 ? Math.round(basePx * 0.88) : Math.round(basePx);
    const previewLH = approxChars > 800 ? 1.65 : approxChars > 500 ? 1.85 : 2.05;

    bodyHtml = `<div class="font-quran text-justify [text-align-last:center] w-full" style="font-size:${previewFont}px;line-height:${previewLH};">${parts.join(
      ''
    )}</div>`;
  } else {
    bodyHtml = `<div class="flex-1 flex items-center justify-center text-xs text-[#8A7F6E] dark:text-[#9E9484]">صفحة ${toArabicDigits(
      pageNumber
    )}</div>`;
  }

  sheet.innerHTML = `
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 z-20 ${curveClass}"></div>
    <div class="relative z-10 shrink-0 h-[20px] px-2.5 sm:px-3.5 md:px-4">
      <div class="h-full flex items-center justify-between gap-2 border-b border-[#E7DFCF] mono:border-neutral-200 dark:border-[#2D2822] text-[6.5px] sm:text-[7px] leading-none text-[#786D5B] mono:text-neutral-500 dark:text-[#9E9484]">
        <span class="font-surah text-[7.5px] sm:text-[8.5px] leading-none font-bold text-[#3D372E] mono:text-neutral-900 dark:text-[#DFD7C8]">${escapeHtml(
          primarySurah.name
        )}</span>
        <div class="flex items-center gap-1.5 tabular-nums leading-none">
          <span>الجزء ${toArabicDigits(juz)}</span>
          <span>·</span>
          <span>صفحة ${toArabicDigits(pageNumber)}</span>
        </div>
      </div>
    </div>
    <div class="relative z-10 flex-1 min-h-0 overflow-hidden px-2.5 sm:px-3.5 md:px-4 py-1 flex flex-col justify-center">
      ${bodyHtml}
    </div>
    <div class="relative z-10 shrink-0 px-2.5 pb-1 pt-0 flex items-center justify-center">
      <div class="text-[10px] leading-tight text-[#8A7F6E] mono:text-neutral-500 dark:text-[#8E8475] tabular-nums">
        — ${toArabicDigits(pageNumber)} —
      </div>
    </div>
  `;

  return sheet;
}

function cloneLiveSheetElement(sourceEl: HTMLElement | null, fallbackPage: number): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className =
    'mushaf-paper quran-sheet relative w-full h-full flex flex-col overflow-hidden select-none';
  wrapper.setAttribute('dir', 'rtl');

  if (sourceEl) {
    const clone = sourceEl.cloneNode(true) as HTMLElement;
    clone.style.width = '100%';
    clone.style.height = '100%';
    clone.style.position = 'relative';
    clone.style.pointerEvents = 'none';
    wrapper.appendChild(clone);
  } else {
    wrapper.innerHTML = `<div class="flex-1 flex items-center justify-center text-xs text-[#8A7F6E]">صفحة ${toArabicDigits(
      fallbackPage
    )}</div>`;
  }

  return wrapper;
}

type SessionMode = 'idle' | 'hover' | 'drag' | 'programmatic';

/**
 * Full StPageFlip (https://nodlik.github.io/StPageFlip/) 3D interactive page-turning engine.
 * Supports:
 * 1. Live corner hover curl (`showCorner`) revealing the real next/previous Quran page underneath.
 * 2. Real-time mouse & touch dragging across the entire spread (`startUserTouch`/`userMove`/`userStop`)
 *    with physical bending, dynamic inner/outer fold shadows, spring-back on early release, and full flip on commit.
 * 3. Silky programmatic 3D flips from navigation buttons, slider, and keyboard arrows.
 * Works natively in true RTL Arabic reading order for both single-page and two-page spreads.
 */
export const PageFlipOverlay = forwardRef<PageFlipOverlayHandle, PageFlipOverlayProps>(
  (
    {
      rightPageNumber,
      leftPageNumber,
      isDouble,
      fontSize,
      readingMode,
      getOutgoingElements,
      onInteractiveFlipComplete,
    },
    ref
  ) => {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const mountRef = useRef<HTMLDivElement | null>(null);
    const pageFlipRef = useRef<PageFlip | null>(null);
    const hostElRef = useRef<HTMLDivElement | null>(null);

    const sessionModeRef = useRef<SessionMode>('idle');
    const centerStartIdxRef = useRef<number>(0);
    const pendingFlipDirRef = useRef<'next' | 'prev' | null>(null);
    const hasLeftHoverFoldRef = useRef<boolean>(false);
    const isPortraitSessionRef = useRef<boolean>(false);
    const pointerDragMetaRef = useRef<{
      pointerId: number | null;
      startX: number;
      startY: number;
      moved: number;
      side: 'left' | 'right';
      corner: FlipCorner;
    }>({
      pointerId: null,
      startX: 0,
      startY: 0,
      moved: 0,
      side: 'left',
      corner: 'bottom',
    });

    const finishTimerRef = useRef<number | null>(null);
    const startTimerRef = useRef<number | null>(null);
    const [isCanvasActive, setIsCanvasActive] = useState(false);

    // Keep latest callback in ref so StPageFlip event listener never reads a stale closure
    const onCommitRef = useRef(onInteractiveFlipComplete);
    useEffect(() => {
      onCommitRef.current = onInteractiveFlipComplete;
    }, [onInteractiveFlipComplete]);

    const clearTimers = useCallback(() => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (startTimerRef.current !== null) {
        window.clearTimeout(startTimerRef.current);
        startTimerRef.current = null;
      }
    }, []);

    const closeSession = useCallback(() => {
      clearTimers();
      const committedDir = pendingFlipDirRef.current;
      const mode = sessionModeRef.current;
      pendingFlipDirRef.current = null;
      hasLeftHoverFoldRef.current = false;
      sessionModeRef.current = 'idle';
      pointerDragMetaRef.current.pointerId = null;
      setIsCanvasActive(false);

      if (committedDir && mode !== 'programmatic') {
        onCommitRef.current(committedDir);
      }
    }, [clearTimers]);

    useEffect(() => {
      return () => {
        clearTimers();
        if (pageFlipRef.current) {
          try {
            pageFlipRef.current.destroy();
          } catch {
            // ignore cleanup errors
          }
          pageFlipRef.current = null;
        }
        hostElRef.current = null;
      };
    }, [clearTimers]);

    const getLocalPos = useCallback((clientX: number, clientY: number) => {
      const el = hostElRef.current ?? stageRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
      };
    }, []);

    const mountOrUpdateDeck = useCallback(
      (deck: HTMLElement[], startPageIdx: number, doubleMode: boolean, flippingTime: number) => {
        const mount = mountRef.current;
        const stage = stageRef.current;
        if (!mount || !stage) return null;

        const rect = stage.getBoundingClientRect();
        const totalWidth = Math.max(240, Math.round(rect.width));
        const totalHeight = Math.max(260, Math.round(rect.height));
        const pageWidth = doubleMode ? Math.max(120, Math.floor(totalWidth / 2)) : totalWidth;
        const hostWidth = doubleMode ? pageWidth * 2 : pageWidth;

        centerStartIdxRef.current = startPageIdx;
        isPortraitSessionRef.current = !doubleMode;
        pendingFlipDirRef.current = null;

        const existing = pageFlipRef.current;
        const hostEl = hostElRef.current;

        if (!existing || !hostEl || !mount.contains(hostEl)) {
          mount.innerHTML = '';
          const host = document.createElement('div');
          host.style.width = `${hostWidth}px`;
          host.style.height = `${totalHeight}px`;
          host.style.position = 'relative';
          host.style.direction = 'ltr';
          mount.appendChild(host);
          hostElRef.current = host;

          const instance = new PageFlip(host, {
            width: pageWidth,
            height: totalHeight,
            size: 'fixed',
            minWidth: pageWidth,
            maxWidth: pageWidth,
            minHeight: totalHeight,
            maxHeight: totalHeight,
            startPage: startPageIdx,
            drawShadow: true,
            maxShadowOpacity: 0.62,
            flippingTime,
            usePortrait: !doubleMode,
            autoSize: false,
            showCover: false,
            useMouseEvents: false, // Driven directly by our unified RTL pointer controller
            showPageCorners: true,
            disableFlipByClick: false,
            mobileScrollSupport: false,
            startZIndex: 10,
          });

          instance.on('flip', (e) => {
            const newIdx = Number(e.data);
            if (Number.isNaN(newIdx)) return;
            if (newIdx < centerStartIdxRef.current) {
              pendingFlipDirRef.current = 'next';
            } else if (newIdx > centerStartIdxRef.current) {
              pendingFlipDirRef.current = 'prev';
            }
          });

          instance.on('changeState', (e) => {
            if (e.data === 'read' && sessionModeRef.current !== 'idle') {
              // In drag mode, keep open only while pointer is still held down
              if (sessionModeRef.current === 'drag' && pointerDragMetaRef.current.pointerId !== null) {
                return;
              }
              closeSession();
            }
          });

          instance.loadFromHTML(deck);
          instance.update();
          instance.turnToPage(startPageIdx);
          pageFlipRef.current = instance;
          return instance;
        }

        // Reuse the single persistent PageFlip instance cleanly (no rAF leaks)
        hostEl.style.width = `${hostWidth}px`;
        hostEl.style.height = `${totalHeight}px`;
        hostEl.style.minWidth = `${hostWidth}px`;
        hostEl.style.minHeight = `${totalHeight}px`;

        const settings = existing.getSettings();
        settings.width = pageWidth;
        settings.height = totalHeight;
        settings.minWidth = pageWidth;
        settings.maxWidth = pageWidth;
        settings.minHeight = totalHeight;
        settings.maxHeight = totalHeight;
        settings.usePortrait = !doubleMode;
        settings.startPage = startPageIdx;
        settings.flippingTime = flippingTime;
        settings.showPageCorners = true;

        existing.updateFromHtml(deck);
        existing.update();
        existing.turnToPage(startPageIdx);
        return existing;
      },
      [closeSession]
    );

    /** Builds a 3-spread RTL deck [next, current, prev] so BOTH corners are live simultaneously */
    const buildInteractiveDeck = useCallback(() => {
      const { rightEl, leftEl } = getOutgoingElements();
      const step = isDouble ? 2 : 1;
      const maxStart = isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES;
      const canGoNext = rightPageNumber < maxStart;
      const canGoPrev = rightPageNumber > 1;

      const deck: HTMLElement[] = [];
      let startIdx = 0;

      if (isDouble) {
        if (canGoNext) {
          const nextRightNum = Math.min(maxStart, rightPageNumber + step);
          const nextLeftNum = Math.min(TOTAL_MUSHAF_PAGES, nextRightNum + 1);
          deck.push(
            buildIncomingSheetElement(
              getCachedPageSync(nextLeftNum),
              nextLeftNum,
              'left',
              fontSize,
              readingMode,
              leftEl ?? rightEl
            ),
            buildIncomingSheetElement(
              getCachedPageSync(nextRightNum),
              nextRightNum,
              'right',
              fontSize,
              readingMode,
              rightEl
            )
          );
          startIdx = 2;
        }

        deck.push(
          cloneLiveSheetElement(leftEl, leftPageNumber ?? rightPageNumber + 1),
          cloneLiveSheetElement(rightEl, rightPageNumber)
        );

        if (canGoPrev) {
          const prevRightNum = Math.max(1, rightPageNumber - step);
          const prevLeftNum = Math.min(TOTAL_MUSHAF_PAGES, prevRightNum + 1);
          deck.push(
            buildIncomingSheetElement(
              getCachedPageSync(prevLeftNum),
              prevLeftNum,
              'left',
              fontSize,
              readingMode,
              leftEl ?? rightEl
            ),
            buildIncomingSheetElement(
              getCachedPageSync(prevRightNum),
              prevRightNum,
              'right',
              fontSize,
              readingMode,
              rightEl
            )
          );
        }
      } else {
        if (canGoNext) {
          const nextNum = Math.min(TOTAL_MUSHAF_PAGES, rightPageNumber + 1);
          deck.push(
            buildIncomingSheetElement(
              getCachedPageSync(nextNum),
              nextNum,
              'single',
              fontSize,
              readingMode,
              rightEl
            )
          );
          startIdx = 1;
        }

        deck.push(cloneLiveSheetElement(rightEl, rightPageNumber));

        if (canGoPrev) {
          const prevNum = Math.max(1, rightPageNumber - 1);
          deck.push(
            buildIncomingSheetElement(
              getCachedPageSync(prevNum),
              prevNum,
              'single',
              fontSize,
              readingMode,
              rightEl
            )
          );
        }
      }

      return { deck, startIdx };
    }, [getOutgoingElements, isDouble, rightPageNumber, leftPageNumber, fontSize, readingMode]);

    // Programmatic flip (Next/Prev buttons, slider, keyboard arrows)
    useImperativeHandle(
      ref,
      () => ({
        triggerFlip(req: PageFlipRequest) {
          const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          if (prefersReducedMotion) return;

          clearTimers();

          const flippingTime = 800;
          const corner: FlipCorner = req.corner ?? 'bottom';

          let deck: HTMLElement[];
          let startPageIdx: number;

          if (req.isDouble) {
            const outRight = cloneLiveSheetElement(
              req.outgoingRightEl,
              req.incomingRightPageNumber
            );
            const outLeft = cloneLiveSheetElement(
              req.outgoingLeftEl,
              req.incomingLeftPageNumber ?? req.incomingRightPageNumber + 1
            );
            const inRight = buildIncomingSheetElement(
              req.incomingRightPage,
              req.incomingRightPageNumber,
              'right',
              req.fontSize,
              req.readingMode,
              req.outgoingRightEl
            );
            const inLeft = buildIncomingSheetElement(
              req.incomingLeftPage,
              req.incomingLeftPageNumber ?? req.incomingRightPageNumber + 1,
              'left',
              req.fontSize,
              req.readingMode,
              req.outgoingLeftEl ?? req.outgoingRightEl
            );

            if (req.direction === 'next') {
              deck = [inLeft, inRight, outLeft, outRight];
              startPageIdx = 2;
            } else {
              deck = [outLeft, outRight, inLeft, inRight];
              startPageIdx = 0;
            }
          } else {
            const outSingle = cloneLiveSheetElement(
              req.outgoingRightEl,
              req.incomingRightPageNumber
            );
            const inSingle = buildIncomingSheetElement(
              req.incomingRightPage,
              req.incomingRightPageNumber,
              'single',
              req.fontSize,
              req.readingMode,
              req.outgoingRightEl
            );

            if (req.direction === 'next') {
              deck = [inSingle, outSingle];
              startPageIdx = 1;
            } else {
              deck = [outSingle, inSingle];
              startPageIdx = 0;
            }
          }

          sessionModeRef.current = 'programmatic';
          setIsCanvasActive(true);

          const instance = mountOrUpdateDeck(deck, startPageIdx, req.isDouble, flippingTime);
          if (!instance) {
            closeSession();
            return;
          }

          startTimerRef.current = window.setTimeout(() => {
            const pf = pageFlipRef.current;
            if (!pf || sessionModeRef.current !== 'programmatic') return;
            try {
              pf.update();
              pf.turnToPage(startPageIdx);
              if (req.direction === 'next') {
                pf.flipPrev(corner);
              } else {
                pf.flipNext(corner);
              }
            } catch {
              closeSession();
            }
          }, 20);

          finishTimerRef.current = window.setTimeout(() => {
            if (sessionModeRef.current === 'programmatic') {
              closeSession();
            }
          }, flippingTime + 280);
        },
      }),
      [clearTimers, closeSession, mountOrUpdateDeck]
    );

    const maxStart = isDouble ? TOTAL_MUSHAF_PAGES - 1 : TOTAL_MUSHAF_PAGES;
    const canGoNext = rightPageNumber < maxStart;
    const canGoPrev = rightPageNumber > 1;

    // Live interactive hover corner peel (just like https://nodlik.github.io/StPageFlip/)
    const handleCornerHoverEnter = (
      side: 'left' | 'right',
      corner: FlipCorner,
      e: React.PointerEvent
    ) => {
      if (e.pointerType !== 'mouse') return;
      if (sessionModeRef.current !== 'idle') return;
      if (side === 'left' && !canGoNext) return;
      if (side === 'right' && !canGoPrev) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReducedMotion) return;

      clearTimers();
      const { deck, startIdx } = buildInteractiveDeck();
      sessionModeRef.current = 'hover';
      setIsCanvasActive(true);

      const pf = mountOrUpdateDeck(deck, startIdx, isDouble, 800);
      if (!pf) {
        closeSession();
        return;
      }

      const clientX = e.clientX;
      const clientY = e.clientY;
      startTimerRef.current = window.setTimeout(() => {
        if (sessionModeRef.current !== 'hover' || !pageFlipRef.current) return;
        const pos = getLocalPos(clientX, clientY);
        try {
          pageFlipRef.current.update();
          pageFlipRef.current.turnToPage(startIdx);
          if (!isDouble && side === 'left') {
            // Portrait-mode left corner peek in RTL: fold gently inward from left edge
            const stageH = stageRef.current?.clientHeight ?? 500;
            hasLeftHoverFoldRef.current = true;
            pageFlipRef.current.getFlipController().fold({
              x: Math.max(24, Math.min(68, pos.x + 28)),
              y: corner === 'top' ? Math.max(18, Math.min(72, pos.y)) : Math.min(stageH - 18, Math.max(stageH - 72, pos.y)),
            });
          } else {
            hasLeftHoverFoldRef.current = false;
            pageFlipRef.current.userMove(pos, false);
          }
        } catch {
          closeSession();
        }
      }, 18);
    };

    // Start live 3D page grab & drag from any corner or edge
    const handleCornerPointerDown = (
      side: 'left' | 'right',
      corner: FlipCorner,
      e: React.PointerEvent
    ) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (side === 'left' && !canGoNext) return;
      if (side === 'right' && !canGoPrev) return;

      e.stopPropagation();
      clearTimers();

      if (sessionModeRef.current === 'idle') {
        const { deck, startIdx } = buildInteractiveDeck();
        const pf = mountOrUpdateDeck(deck, startIdx, isDouble, 800);
        if (!pf) return;
      }

      sessionModeRef.current = 'drag';
      hasLeftHoverFoldRef.current = false;
      setIsCanvasActive(true);

      pointerDragMetaRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: 0,
        side,
        corner,
      };

      const stage = stageRef.current;
      if (stage) {
        try {
          stage.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      }

      const pos = getLocalPos(e.clientX, e.clientY);
      const pf = pageFlipRef.current;
      if (pf) {
        try {
          pf.startUserTouch(pos);
        } catch {
          closeSession();
        }
      }
    };

    // Unified stage pointer move (handles both live hover-corner follow AND full-book 3D page dragging)
    const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const pf = pageFlipRef.current;
      if (!pf) return;

      if (sessionModeRef.current === 'drag' && pointerDragMetaRef.current.pointerId === e.pointerId) {
        e.stopPropagation();
        const dist = Math.hypot(
          e.clientX - pointerDragMetaRef.current.startX,
          e.clientY - pointerDragMetaRef.current.startY
        );
        if (dist > pointerDragMetaRef.current.moved) {
          pointerDragMetaRef.current.moved = dist;
        }
        const pos = getLocalPos(e.clientX, e.clientY);
        try {
          pf.userMove(pos, e.pointerType !== 'mouse');
        } catch {
          // ignore
        }
        return;
      }

      if (sessionModeRef.current === 'hover' && e.pointerType === 'mouse') {
        const pos = getLocalPos(e.clientX, e.clientY);
        const stageRect = stageRef.current?.getBoundingClientRect();
        if (!stageRect) return;

        // Check if cursor moved outside the corner zone -> release hover curl smoothly
        const cornerZoneW = 112;
        const cornerZoneH = 112;
        const inLeftCorner =
          canGoNext && pos.x <= cornerZoneW && (pos.y <= cornerZoneH || pos.y >= stageRect.height - cornerZoneH);
        const inRightCorner =
          canGoPrev &&
          pos.x >= stageRect.width - cornerZoneW &&
          (pos.y <= cornerZoneH || pos.y >= stageRect.height - cornerZoneH);

        if (!inLeftCorner && !inRightCorner) {
          try {
            if (hasLeftHoverFoldRef.current) {
              hasLeftHoverFoldRef.current = false;
              pf.getFlipController().stopMove();
            } else {
              pf.userMove({ x: stageRect.width / 2, y: stageRect.height / 2 }, false);
            }
          } catch {
            closeSession();
          }
          finishTimerRef.current = window.setTimeout(() => {
            if (sessionModeRef.current === 'hover') {
              closeSession();
            }
          }, 420);
          return;
        }

        try {
          if (hasLeftHoverFoldRef.current && isPortraitSessionRef.current) {
            pf.getFlipController().fold({
              x: Math.max(18, Math.min(92, pos.x + 18)),
              y: pos.y,
            });
          } else {
            pf.userMove(pos, false);
          }
        } catch {
          // ignore
        }
      }
    };

    // Pressing down directly on the already-curled hover corner immediately starts dragging!
    const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (sessionModeRef.current !== 'hover') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const pos = getLocalPos(e.clientX, e.clientY);
      const stageRect = stageRef.current?.getBoundingClientRect();
      if (!stageRect) return;

      const side: 'left' | 'right' = pos.x < stageRect.width / 2 ? 'left' : 'right';
      const corner: FlipCorner = pos.y < stageRect.height / 2 ? 'top' : 'bottom';
      if (side === 'left' && !canGoNext) return;
      if (side === 'right' && !canGoPrev) return;

      handleCornerPointerDown(side, corner, e);
    };

    const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (sessionModeRef.current !== 'drag' || pointerDragMetaRef.current.pointerId !== e.pointerId) {
        return;
      }

      e.stopPropagation();
      const stage = stageRef.current;
      if (stage) {
        try {
          stage.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }

      const { moved, side, corner } = pointerDragMetaRef.current;
      pointerDragMetaRef.current.pointerId = null;

      const pf = pageFlipRef.current;
      if (!pf) {
        closeSession();
        return;
      }

      const pos = getLocalPos(e.clientX, e.clientY);
      try {
        if (moved < 10) {
          // Crisp single click on corner: trigger full silky 3D StPageFlip turn
          pf.userStop(pos, true);
          if (side === 'left') {
            pf.flipPrev(corner);
          } else {
            pf.flipNext(corner);
          }
        } else {
          // Dragged by hand: the leaf follows the finger, and once it is past a third of the way it
          // carries on to the end by itself; otherwise it goes back.
          let carried = false;
          const fc = pf.getFlipController() as any;
          const at = fc?.calc?.getPosition?.();
          const rect = fc?.getBoundsRect?.();
          if (at && rect && at.x < rect.pageWidth * 0.4 && typeof fc.animateFlippingTo === 'function') {
            pf.userStop(pos, true);
            fc.animateFlippingTo(at, { x: -rect.pageWidth, y: fc.calc.getCorner() === 'bottom' ? rect.height : 0 }, true);
            carried = true;
          }
          if (!carried) pf.userStop(pos, false);
        }
      } catch {
        closeSession();
      }

      // Safety net so the overlay never gets stuck if an animation callback is skipped
      finishTimerRef.current = window.setTimeout(() => {
        if (sessionModeRef.current === 'drag') {
          closeSession();
        }
      }, 1150);
    };

    const handleStagePointerLeave = () => {
      if (sessionModeRef.current !== 'hover') return;
      const pf = pageFlipRef.current;
      const stageRect = stageRef.current?.getBoundingClientRect();
      if (pf && stageRect) {
        try {
          if (hasLeftHoverFoldRef.current) {
            hasLeftHoverFoldRef.current = false;
            pf.getFlipController().stopMove();
          } else {
            pf.userMove({ x: stageRect.width / 2, y: stageRect.height / 2 }, false);
          }
        } catch {
          closeSession();
        }
      }
      finishTimerRef.current = window.setTimeout(() => {
        if (sessionModeRef.current === 'hover') {
          closeSession();
        }
      }, 420);
    };

    const isNormalMode = readingMode === 'full';

    return (
      <div
        ref={stageRef}
        dir="ltr"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onPointerLeave={handleStagePointerLeave}
        className={`absolute inset-0 z-40 overflow-hidden select-none ${
          isCanvasActive ? 'pointer-events-auto cursor-grabbing' : 'pointer-events-none'
        }`}
      >
        {/* StPageFlip Imperative 3D Rendering Host (isolated from React's DOM diffing) */}
        <div
          ref={mountRef}
          aria-hidden="true"
          className={`absolute inset-0 transition-opacity duration-100 ${
            isCanvasActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Interactive StPageFlip Corner & Edge Hot-Zones (when idle) */}
        {!isCanvasActive && (
          <>
            {/* LEFT SIDE -> NEXT PAGE (RTL) */}
            {canGoNext && (
              <>
                <button
                  type="button"
                  aria-label="اسحب أو انقر الزاوية السفلية اليسرى لتقليب الصفحة التالية"
                  title="اسحب أو انقر لتقليب الصفحة التالية"
                  onPointerEnter={(e) => handleCornerHoverEnter('left', 'bottom', e)}
                  onPointerDown={(e) => handleCornerPointerDown('left', 'bottom', e)}
                  className="pointer-events-auto absolute bottom-0 left-0 w-24 h-24 cursor-grab active:cursor-grabbing touch-none bg-transparent focus-visible:outline-none"
                />
                <button
                  type="button"
                  aria-label="اسحب أو انقر الزاوية العلوية اليسرى لتقليب الصفحة التالية"
                  title="اسحب أو انقر لتقليب الصفحة التالية"
                  onPointerEnter={(e) => handleCornerHoverEnter('left', 'top', e)}
                  onPointerDown={(e) => handleCornerPointerDown('left', 'top', e)}
                  className="pointer-events-auto absolute top-0 left-0 w-20 h-20 cursor-grab active:cursor-grabbing touch-none bg-transparent focus-visible:outline-none"
                />
                {isNormalMode && (
                  <div
                    aria-hidden="true"
                    onPointerDown={(e) =>
                      handleCornerPointerDown(
                        'left',
                        e.clientY < (stageRef.current?.getBoundingClientRect().top ?? 0) + (stageRef.current?.clientHeight ?? 600) / 2
                          ? 'top'
                          : 'bottom',
                        e
                      )
                    }
                    className="pointer-events-auto absolute top-20 bottom-24 left-0 w-9 cursor-grab active:cursor-grabbing touch-none"
                  />
                )}
              </>
            )}

            {/* RIGHT SIDE -> PREVIOUS PAGE (RTL) */}
            {canGoPrev && (
              <>
                <button
                  type="button"
                  aria-label="اسحب أو انقر الزاوية السفلية اليمنى للعودة للصفحة السابقة"
                  title="اسحب أو انقر للعودة للصفحة السابقة"
                  onPointerEnter={(e) => handleCornerHoverEnter('right', 'bottom', e)}
                  onPointerDown={(e) => handleCornerPointerDown('right', 'bottom', e)}
                  className="pointer-events-auto absolute bottom-0 right-0 w-24 h-24 cursor-grab active:cursor-grabbing touch-none bg-transparent focus-visible:outline-none"
                />
                <button
                  type="button"
                  aria-label="اسحب أو انقر الزاوية العلوية اليمنى للعودة للصفحة السابقة"
                  title="اسحب أو انقر للعودة للصفحة السابقة"
                  onPointerEnter={(e) => handleCornerHoverEnter('right', 'top', e)}
                  onPointerDown={(e) => handleCornerPointerDown('right', 'top', e)}
                  className="pointer-events-auto absolute top-0 right-0 w-20 h-20 cursor-grab active:cursor-grabbing touch-none bg-transparent focus-visible:outline-none"
                />
                {isNormalMode && (
                  <div
                    aria-hidden="true"
                    onPointerDown={(e) =>
                      handleCornerPointerDown(
                        'right',
                        e.clientY < (stageRef.current?.getBoundingClientRect().top ?? 0) + (stageRef.current?.clientHeight ?? 600) / 2
                          ? 'top'
                          : 'bottom',
                        e
                      )
                    }
                    className="pointer-events-auto absolute top-20 bottom-24 right-0 w-9 cursor-grab active:cursor-grabbing touch-none"
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    );
  }
);

PageFlipOverlay.displayName = 'PageFlipOverlay';
