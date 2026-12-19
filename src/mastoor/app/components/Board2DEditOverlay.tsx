import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Link2, X } from 'lucide-react';
import type {
  WallBoardCard,
  WallBoardStroke,
  WallBoardThread,
  WallCardColor,
  WallCardKind,
} from '../types/sahifa';
import type { BoardEditorToolState } from './LeftUsageSidebar';
import { WALL_CARD_PALETTE } from '../data/sahifaData';
import {
  BOARD_PAGE_SPECS,
  WHITEBOARD_TEMPLATE_CROP,
  WHITEBOARD_TEMPLATE_URL,
} from '../scene/sahifaTextures';
import {
  BOARD_STICKER_PRESETS,
  drawBoardStickerOnCanvas,
  drawBoardStrokeOnCanvas,
} from '../scene/boardBrushRenderer';

export interface Board2DScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Board2DEditOverlayProps {
  boardRect: Board2DScreenRect | null;
  activeBoardPage: number;
  cards: WallBoardCard[];
  threads: WallBoardThread[];
  strokes: WallBoardStroke[];
  isNoirTheme: boolean;
  editorState: BoardEditorToolState;
  onUpdateEditorState: (patch: Partial<BoardEditorToolState>) => void;
  selectedCardId: string | null;
  onSelectCardId: (cardId: string | null) => void;
  onSelectBoardPage: (page: number) => void;
  onUpdateCard: (cardId: string, patch: Partial<WallBoardCard>) => void;
  onDeleteCard: (cardId: string) => void;
  onToggleThread: (fromCardId: string, toCardId: string, color?: string) => void;
  onAddStroke: (stroke: Omit<WallBoardStroke, 'id'>) => void;
  onDeleteStroke: (strokeId: string) => void;
  onUndoStroke: (boardPage: number) => void;
  onExit2DMode: () => void;
}

const CARD_COLORS: WallCardColor[] = ['cream', 'sand', 'sage', 'blush', 'lavender', 'sky'];

// Exact normalized mapping matching sahifaSceneBuilder.ts (usableW = boardW*0.74, usableH = boardH*0.64)
const NORM_X_SCALE = 0.74 / 1.96;
const NORM_Y_SCALE = 0.64 / 1.96;

/** Multiplier for horizontal canvas width ONLY when user explicitly activates horizontal scroll */
const HORIZONTAL_SCROLL_WIDTH_MULT = 2.35;

function cardNormToPct(x: number, y: number): { leftPct: number; topPct: number } {
  return {
    leftPct: (0.5 + x * NORM_X_SCALE) * 100,
    topPct: (0.5 - y * NORM_Y_SCALE) * 100,
  };
}

function getCardTextClasses(card: WallBoardCard): {
  alignCls: string;
  titleSizeCls: string;
  bodySizeCls: string;
  styleCls: string;
} {
  const alignCls =
    card.textAlign === 'center'
      ? 'text-center'
      : card.textAlign === 'left'
        ? 'text-left'
        : 'text-right';

  const titleSizeCls =
    card.textSize === 'lg'
      ? 'text-sm'
      : card.textSize === 'sm'
        ? 'text-[11px]'
        : 'text-xs';

  const bodySizeCls =
    card.textSize === 'lg'
      ? 'text-xs'
      : card.textSize === 'sm'
        ? 'text-[10px]'
        : 'text-[11px]';

  const styleCls =
    card.textStyle === 'editorial'
      ? 'font-serif italic'
      : card.textStyle === 'bold'
        ? 'font-display font-extrabold tracking-tight'
        : 'font-display';

  return { alignCls, titleSizeCls, bodySizeCls, styleCls };
}

let cachedCroppedTemplateUrl: string | null = null;

/** Compact live-rendered sticker canvas preview for placed 2D stickers */
const StickerGraphic: React.FC<{ stickerKey?: string; size: number }> = ({ stickerKey, size }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawBoardStickerOnCanvas(ctx, stickerKey, size * 0.5, size * 0.5, size * 0.44);
  }, [stickerKey, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${size}px`, height: `${size}px` }}
      className="block pointer-events-none select-none"
    />
  );
};

export const Board2DEditOverlay: React.FC<Board2DEditOverlayProps> = ({
  boardRect,
  activeBoardPage,
  cards,
  threads,
  strokes,
  isNoirTheme,
  editorState,
  onUpdateEditorState,
  selectedCardId,
  onSelectCardId,
  onSelectBoardPage,
  onUpdateCard,
  onDeleteCard,
  onToggleThread,
  onAddStroke,
  onDeleteStroke,
  onUndoStroke,
  onExit2DMode,
}) => {
  const { tool, brush: activeBrush, inkColor, strokeWidth, strokeOpacity, horizontalScrollEnabled } =
    editorState;

  const [scrollFrac, setScrollFrac] = useState<number>(0);
  const [isPanningBoard, setIsPanningBoard] = useState<boolean>(false);
  const [croppedTemplateUrl, setCroppedTemplateUrl] = useState<string | null>(
    cachedCroppedTemplateUrl
  );

  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [pointerNorm, setPointerNorm] = useState<[number, number] | null>(null);
  const [draftPoints, setDraftPoints] = useState<[number, number][] | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingCardRef = useRef<{
    cardId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const panningBoardRef = useRef<{
    startClientX: number;
    startScrollLeft: number;
  } | null>(null);
  const drawingActiveRef = useRef<boolean>(false);
  const erasingActiveRef = useRef<boolean>(false);

  // Prepare clean cropped whiteboard template (removes screenshot letterbox & sidebar once)
  useEffect(() => {
    if (cachedCroppedTemplateUrl || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
      const sx = Math.round(img.naturalWidth * WHITEBOARD_TEMPLATE_CROP.sxFrac);
      const sy = Math.round(img.naturalHeight * WHITEBOARD_TEMPLATE_CROP.syFrac);
      const sw = Math.round(img.naturalWidth * WHITEBOARD_TEMPLATE_CROP.swFrac);
      const sh = Math.round(img.naturalHeight * WHITEBOARD_TEMPLATE_CROP.shFrac);
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      try {
        cachedCroppedTemplateUrl = canvas.toDataURL('image/png');
        setCroppedTemplateUrl(cachedCroppedTemplateUrl);
      } catch {
        setCroppedTemplateUrl(WHITEBOARD_TEMPLATE_URL);
      }
    };
    img.src = WHITEBOARD_TEMPLATE_URL;
  }, []);

  const pageCards = useMemo(
    () => cards.filter((c) => (c.boardPage ?? 1) === activeBoardPage),
    [cards, activeBoardPage]
  );

  const pageCardMap = useMemo(() => {
    const map = new Map<string, WallBoardCard>();
    pageCards.forEach((c) => map.set(c.id, c));
    return map;
  }, [pageCards]);

  const pageThreads = useMemo(
    () => threads.filter((t) => pageCardMap.has(t.fromCardId) && pageCardMap.has(t.toCardId)),
    [threads, pageCardMap]
  );

  const pageStrokes = useMemo(
    () => strokes.filter((s) => (s.boardPage ?? 1) === activeBoardPage),
    [strokes, activeBoardPage]
  );

  useEffect(() => {
    onSelectCardId(null);
    setEditingCardId(null);
    setConnectSourceId(null);
    setDraftPoints(null);
  }, [activeBoardPage, onSelectCardId]);

  useEffect(() => {
    if (tool !== 'connect') {
      setConnectSourceId(null);
    }
  }, [tool]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!horizontalScrollEnabled && vp) {
      vp.scrollLeft = 0;
      setScrollFrac(0);
    }
  }, [horizontalScrollEnabled]);

  const syncScrollFrac = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const maxScroll = Math.max(1, vp.scrollWidth - vp.clientWidth);
    setScrollFrac(Math.max(0, Math.min(1, vp.scrollLeft / maxScroll)));
  }, []);

  const scrollToFraction = useCallback((frac: number) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
    const clamped = Math.max(0, Math.min(1, frac));
    vp.scrollLeft = clamped * maxScroll;
    setScrollFrac(clamped);
  }, []);

  const stepHorizontalScroll = useCallback(
    (deltaFrac: number) => {
      const vp = viewportRef.current;
      if (!vp || !horizontalScrollEnabled) return;
      const maxScroll = Math.max(1, vp.scrollWidth - vp.clientWidth);
      const next = Math.max(0, Math.min(maxScroll, vp.scrollLeft + deltaFrac * vp.clientWidth));
      vp.scrollTo({ left: next, behavior: 'smooth' });
      setScrollFrac(next / maxScroll);
    },
    [horizontalScrollEnabled]
  );

  // Escape / Delete / Ctrl+Z keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') {
          setEditingCardId(null);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (connectSourceId) {
          setConnectSourceId(null);
        } else if (selectedCardId) {
          onSelectCardId(null);
        } else {
          onExit2DMode();
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCardId) {
        onDeleteCard(selectedCardId);
        onSelectCardId(null);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onUndoStroke(activeBoardPage);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeBoardPage,
    connectSourceId,
    onDeleteCard,
    onExit2DMode,
    onSelectCardId,
    onUndoStroke,
    selectedCardId,
  ]);

  const baseW = Math.max(280, Math.round(boardRect?.width || 700));
  const stageW = horizontalScrollEnabled
    ? Math.round(baseW * HORIZONTAL_SCROLL_WIDTH_MULT)
    : baseW;
  const stageH = Math.max(240, Math.round(boardRect?.height || 600));

  // Crisp HiDPI Canvas live stroke renderer for all 6 pen brush types
  useEffect(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(stageW * dpr);
    const targetH = Math.round(stageH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stageW, stageH);

    const widthScale = Math.max(0.7, stageW / 760);
    for (const s of pageStrokes) {
      drawBoardStrokeOnCanvas(ctx, s, stageW, stageH, widthScale);
    }

    if (draftPoints && draftPoints.length >= 2) {
      drawBoardStrokeOnCanvas(
        ctx,
        {
          id: '__draft__',
          boardPage: activeBoardPage,
          color: inkColor,
          width: strokeWidth,
          opacity: strokeOpacity,
          brush: activeBrush,
          points: draftPoints,
        },
        stageW,
        stageH,
        widthScale
      );
    }
  }, [
    activeBoardPage,
    activeBrush,
    draftPoints,
    inkColor,
    pageStrokes,
    stageH,
    stageW,
    strokeOpacity,
    strokeWidth,
  ]);

  const clientToBoardNorm = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const el = stageRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) return null;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
      return [Math.max(-0.99, Math.min(0.99, nx)), Math.max(-0.99, Math.min(0.99, ny))];
    },
    []
  );

  const eraseStrokeAt = useCallback(
    (nx: number, ny: number) => {
      const threshold = 0.055;
      for (const s of pageStrokes) {
        for (const [px, py] of s.points) {
          if (Math.hypot(px - nx, py - ny) < threshold) {
            onDeleteStroke(s.id);
            return;
          }
        }
      }
    },
    [onDeleteStroke, pageStrokes]
  );

  const handleViewportWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!horizontalScrollEnabled) return;
      const vp = viewportRef.current;
      if (!vp) return;
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      vp.scrollLeft += delta;
      syncScrollFrac();
    },
    [horizontalScrollEnabled, syncScrollFrac]
  );

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const norm = clientToBoardNorm(e.clientX, e.clientY);
      if (!norm) return;

      if (tool === 'draw') {
        e.currentTarget.setPointerCapture(e.pointerId);
        drawingActiveRef.current = true;
        onSelectCardId(null);
        setEditingCardId(null);
        setDraftPoints([norm]);
        return;
      }

      if (tool === 'eraser') {
        e.currentTarget.setPointerCapture(e.pointerId);
        erasingActiveRef.current = true;
        eraseStrokeAt(norm[0], norm[1]);
        return;
      }

      if (tool === 'select') {
        onSelectCardId(null);
        setEditingCardId(null);
        if (horizontalScrollEnabled && viewportRef.current) {
          e.currentTarget.setPointerCapture(e.pointerId);
          panningBoardRef.current = {
            startClientX: e.clientX,
            startScrollLeft: viewportRef.current.scrollLeft,
          };
          setIsPanningBoard(true);
        }
      } else if (tool === 'connect') {
        setConnectSourceId(null);
      }
    },
    [clientToBoardNorm, eraseStrokeAt, horizontalScrollEnabled, onSelectCardId, tool]
  );

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (panningBoardRef.current && viewportRef.current && horizontalScrollEnabled) {
        const dx = e.clientX - panningBoardRef.current.startClientX;
        viewportRef.current.scrollLeft = panningBoardRef.current.startScrollLeft - dx;
        syncScrollFrac();
        return;
      }

      const norm = clientToBoardNorm(e.clientX, e.clientY);
      if (!norm) return;

      if (tool === 'connect' && connectSourceId) {
        setPointerNorm(norm);
      }

      if (drawingActiveRef.current) {
        setDraftPoints((prev) => {
          if (!prev || prev.length === 0) return [norm];
          const last = prev[prev.length - 1];
          if (Math.hypot(norm[0] - last[0], norm[1] - last[1]) < 0.004) return prev;
          return [...prev, norm];
        });
        return;
      }

      if (erasingActiveRef.current) {
        eraseStrokeAt(norm[0], norm[1]);
      }
    },
    [
      clientToBoardNorm,
      connectSourceId,
      eraseStrokeAt,
      horizontalScrollEnabled,
      syncScrollFrac,
      tool,
    ]
  );

  const handleStagePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (panningBoardRef.current) {
        panningBoardRef.current = null;
        setIsPanningBoard(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }
      if (drawingActiveRef.current) {
        drawingActiveRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (draftPoints && draftPoints.length >= 2) {
          onAddStroke({
            boardPage: activeBoardPage,
            color: inkColor,
            width: strokeWidth,
            opacity: strokeOpacity,
            brush: activeBrush,
            points: draftPoints,
          });
        }
        setDraftPoints(null);
      }
      if (erasingActiveRef.current) {
        erasingActiveRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    },
    [activeBoardPage, activeBrush, draftPoints, inkColor, onAddStroke, strokeOpacity, strokeWidth]
  );

  const handleCardPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, card: WallBoardCard) => {
      if (tool === 'draw' || tool === 'eraser') return;
      e.stopPropagation();

      if (tool === 'connect') {
        if (!connectSourceId) {
          setConnectSourceId(card.id);
          onSelectCardId(card.id);
        } else if (connectSourceId === card.id) {
          setConnectSourceId(null);
        } else {
          onToggleThread(connectSourceId, card.id, '#1F1C18');
          setConnectSourceId(null);
        }
        return;
      }

      if (editingCardId === card.id) return;

      onSelectCardId(card.id);
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingCardRef.current = {
        cardId: card.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: card.x,
        origY: card.y,
        moved: false,
      };
    },
    [connectSourceId, editingCardId, onSelectCardId, onToggleThread, tool]
  );

  const handleCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, card: WallBoardCard) => {
      const drag = draggingCardRef.current;
      if (!drag || drag.cardId !== card.id || !stageRef.current) return;
      e.stopPropagation();
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) return;
      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dxPx, dyPx) < 3) return;
      drag.moved = true;

      const dxNorm = dxPx / (rect.width * NORM_X_SCALE);
      const dyNorm = -dyPx / (rect.height * NORM_Y_SCALE);
      const nextX = Math.max(-1.12, Math.min(1.12, drag.origX + dxNorm));
      const nextY = Math.max(-1.02, Math.min(1.02, drag.origY + dyNorm));
      onUpdateCard(card.id, { x: nextX, y: nextY });
    },
    [onUpdateCard]
  );

  const handleCardPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingCardRef.current) return;
    draggingCardRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  // Zero backdrop-filter over WebGL — solid tactile studio surfaces
  const shellBg = isNoirTheme
    ? 'bg-[#121214] border-[#2A2B30] text-[#EFEAE0]'
    : 'bg-[#F5F0E6] border-[#D5C9B6] text-[#231F1A]';
  const topIdleBtn = isNoirTheme
    ? 'bg-transparent text-[#CFC8BC] border-transparent hover:bg-[#1E1F24] hover:text-[#FFF8EE]'
    : 'bg-transparent text-[#4B4339] border-transparent hover:bg-[#E7DFD1] hover:text-[#1C1814]';

  const stageCursor =
    tool === 'draw'
      ? 'cursor-crosshair'
      : tool === 'eraser'
        ? 'cursor-cell'
        : tool === 'connect'
          ? 'cursor-pointer'
          : horizontalScrollEnabled
            ? isPanningBoard
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : 'cursor-default';

  const isWhiteboardTemplatePage = activeBoardPage === 2;
  const isDrawingTool = tool === 'draw' || tool === 'eraser';

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none" dir="rtl">
      {/* TOP-CENTER: NUMBERS ONLY (1..5) WITH ZERO BACKGROUND («الأزرار فوق بدون خلفية فقط أرقام») */}
      <nav
        aria-label="صفحات اللوح"
        className="pointer-events-auto fixed top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-5"
      >
        {BOARD_PAGE_SPECS.map((spec) => {
          const active = spec.page === activeBoardPage;
          return (
            <button
              key={spec.page}
              type="button"
              onClick={() => onSelectBoardPage(spec.page)}
              aria-current={active ? 'page' : undefined}
              title={spec.subtitle}
              className={`relative bg-transparent border-0 p-1 font-mono text-base sm:text-lg tabular-nums leading-none cursor-pointer transition-colors ${
                active
                  ? isNoirTheme
                    ? 'text-[#E56320] font-extrabold'
                    : 'text-[#C9A356] font-extrabold'
                  : 'text-[#F5EFE4]/75 hover:text-[#FFFBF4] font-medium'
              }`}
              style={{
                textShadow: '0 1px 4px rgba(0, 0, 0, 0.72)',
              }}
            >
              {spec.numeral}
              {active && (
                <span
                  aria-hidden="true"
                  className={`block mx-auto mt-1 h-[2px] w-4 rounded-full ${
                    isNoirTheme ? 'bg-[#E56320]' : 'bg-[#C9A356]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* EXACT PROJECTED 9:6 2D BOARD VIEWPORT (locked 100% width by default; horizontally scrollable ONLY when user enables horizontalScrollEnabled!) */}
      {boardRect && (
        <div
          ref={viewportRef}
          dir="ltr"
          onWheel={handleViewportWheel}
          onScroll={syncScrollFrac}
          className={`pointer-events-auto fixed ${
            horizontalScrollEnabled
              ? 'overflow-x-auto overflow-y-hidden'
              : 'overflow-hidden'
          }`}
          style={{
            left: `${boardRect.left}px`,
            top: `${boardRect.top}px`,
            width: `${boardRect.width}px`,
            height: `${boardRect.height}px`,
            scrollbarWidth: 'none',
          }}
        >
          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            className={`relative h-full ${stageCursor}`}
            style={{
              width: `${stageW}px`,
              height: `${stageH}px`,
              touchAction: horizontalScrollEnabled ? 'pan-x' : 'none',
              backgroundColor:
                isWhiteboardTemplatePage && horizontalScrollEnabled ? '#F9FAF8' : 'transparent',
            }}
          >
            {/* PAGE 2 (WHITE BOARD): EMBEDDED CROPPED VISUAL TEMPLATE MODEL */}
            {isWhiteboardTemplatePage && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[#F9FAF8] p-2">
                {croppedTemplateUrl ? (
                  <img
                    src={croppedTemplateUrl}
                    alt="نموذج اللوحة البيضاء"
                    draggable={false}
                    className={`w-full h-full select-none ${
                      horizontalScrollEnabled ? 'object-fill' : 'object-contain'
                    }`}
                  />
                ) : (
                  <img
                    src={WHITEBOARD_TEMPLATE_URL}
                    alt="نموذج اللوحة البيضاء"
                    draggable={false}
                    className="w-full h-full object-contain select-none"
                  />
                )}
              </div>
            )}

            {/* Layer 1: Crisp Vector Connector Lines with Dot Endpoints */}
            <svg
              viewBox={`0 0 ${stageW} ${stageH}`}
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            >
              {pageThreads.map((thr) => {
                const from = pageCardMap.get(thr.fromCardId);
                const to = pageCardMap.get(thr.toCardId);
                if (!from || !to) return null;
                const p1 = cardNormToPct(from.x, from.y);
                const p2 = cardNormToPct(to.x, to.y);
                const x1 = (p1.leftPct / 100) * stageW;
                const y1 = (p1.topPct / 100) * stageH;
                const x2 = (p2.leftPct / 100) * stageW;
                const y2 = (p2.topPct / 100) * stageH;
                const strokeCol = thr.color || '#1F1C18';
                return (
                  <g key={thr.id}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={strokeCol}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                    <circle cx={x1} cy={y1} r={5} fill="#FFFFFF" stroke={strokeCol} strokeWidth={2} />
                    <circle cx={x1} cy={y1} r={2.5} fill={strokeCol} />
                    <circle cx={x2} cy={y2} r={5} fill="#FFFFFF" stroke={strokeCol} strokeWidth={2} />
                    <circle cx={x2} cy={y2} r={2.5} fill={strokeCol} />
                  </g>
                );
              })}

              {tool === 'connect' &&
                connectSourceId &&
                pointerNorm &&
                pageCardMap.has(connectSourceId) && (() => {
                  const src = pageCardMap.get(connectSourceId)!;
                  const p1 = cardNormToPct(src.x, src.y);
                  const x1 = (p1.leftPct / 100) * stageW;
                  const y1 = (p1.topPct / 100) * stageH;
                  const x2 = (pointerNorm[0] * 0.5 + 0.5) * stageW;
                  const y2 = (-pointerNorm[1] * 0.5 + 0.5) * stageH;
                  return (
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#1F1C18"
                      strokeWidth={1.8}
                      strokeDasharray="6 5"
                    />
                  );
                })()}
            </svg>

            {/* Layer 2: Interactive Draggable & Inline-Editable Board Additions */}
            {pageCards.map((card) => {
              const pal = WALL_CARD_PALETTE[card.color] || WALL_CARD_PALETTE.cream;
              const pos = cardNormToPct(card.x, card.y);
              const isSelected = selectedCardId === card.id;
              const isEditing = editingCardId === card.id;
              const isConnectSrc = connectSourceId === card.id;
              const kind: WallCardKind = card.kind || 'note';
              const { alignCls, titleSizeCls, bodySizeCls, styleCls } = getCardTextClasses(card);

              const isSticker = kind === 'sticker';
              const isTag = kind === 'tag';
              const stickerSizePx = Math.max(66, Math.round(baseW * 0.13));
              const cardWidthPx = isSticker
                ? stickerSizePx
                : Math.max(
                    isTag ? 120 : 148,
                    Math.round(baseW * (isTag ? 0.2 : 0.255))
                  );

              let containerBg = pal.bg;
              let containerBorder = `1.5px solid ${pal.border}`;
              let containerRadius = '8px';
              if (kind === 'photo') {
                containerBg = '#FFFFFF';
              } else if (kind === 'paper') {
                containerBg = '#FCFBF7';
                containerBorder = '1.5px solid #D9D2C4';
                containerRadius = '3px';
              } else if (kind === 'notebook') {
                containerBg = '#F2EBE0';
                containerBorder = '1.5px solid #B7A286';
                containerRadius = '6px';
              } else if (kind === 'folder') {
                containerBg = '#DFBC8C';
                containerBorder = '1.5px solid #A88250';
                containerRadius = '6px';
              } else if (kind === 'leather') {
                containerBg = '#3B2216';
                containerBorder = '1.5px solid #6E4731';
                containerRadius = '6px';
              } else if (isSticker) {
                containerBg = 'transparent';
                containerBorder = 'none';
                containerRadius = '999px';
              }

              return (
                <div
                  key={card.id}
                  dir="rtl"
                  onPointerDown={(e) => handleCardPointerDown(e, card)}
                  onPointerMove={(e) => handleCardPointerMove(e, card)}
                  onPointerUp={handleCardPointerUp}
                  onPointerCancel={handleCardPointerUp}
                  onDoubleClick={(e) => {
                    if (isDrawingTool || tool === 'connect' || isSticker) return;
                    e.stopPropagation();
                    onSelectCardId(card.id);
                    setEditingCardId(card.id);
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 transition-shadow ${
                    isDrawingTool ? 'pointer-events-none' : 'pointer-events-auto'
                  } ${
                    isSticker
                      ? isSelected || isConnectSrc
                        ? 'ring-2 ring-[#E56320] z-20'
                        : 'z-15'
                      : isSelected || isConnectSrc
                        ? 'ring-2 ring-[#26221D] shadow-[0_14px_28px_-8px_rgba(0,0,0,0.36)] z-20'
                        : 'shadow-[0_6px_16px_-6px_rgba(0,0,0,0.24)] z-10'
                  } ${
                    tool === 'connect'
                      ? 'cursor-pointer'
                      : isEditing
                        ? 'cursor-text'
                        : 'cursor-grab active:cursor-grabbing'
                  }`}
                  style={{
                    left: `${pos.leftPct}%`,
                    top: `${pos.topPct}%`,
                    width: `${cardWidthPx}px`,
                    backgroundColor: containerBg,
                    border: containerBorder,
                    borderRadius: containerRadius,
                    transform: `translate(-50%, -50%) rotate(${(card.rotation || 0).toFixed(3)}rad)`,
                  }}
                >
                  {/* Floating Card Action Bar when selected */}
                  {isSelected && !isDrawingTool && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className={`absolute -top-10 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-lg border shadow-lg whitespace-nowrap z-30 ${shellBg}`}
                    >
                      {(kind === 'note' || kind === 'tag') &&
                        CARD_COLORS.map((colKey) => {
                          const sw = WALL_CARD_PALETTE[colKey];
                          return (
                            <button
                              key={colKey}
                              type="button"
                              onClick={() => onUpdateCard(card.id, { color: colKey })}
                              title={sw.label}
                              className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                                card.color === colKey
                                  ? 'scale-120 border-[#1C1917]'
                                  : 'border-black/20'
                              }`}
                              style={{ backgroundColor: sw.bg }}
                            />
                          );
                        })}

                      {isSticker &&
                        BOARD_STICKER_PRESETS.slice(0, 5).map((st) => (
                          <button
                            key={st.key}
                            type="button"
                            onClick={() =>
                              onUpdateCard(card.id, { stickerKey: st.key, title: st.label })
                            }
                            title={st.label}
                            className={`w-4 h-4 rounded-full border cursor-pointer ${
                              card.stickerKey === st.key
                                ? 'scale-120 border-white'
                                : 'border-black/20'
                            }`}
                            style={{ backgroundColor: st.bg }}
                          />
                        ))}

                      <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateEditorState({ tool: 'connect' });
                          setConnectSourceId(card.id);
                        }}
                        title="ربط هذا العنصر"
                        className="p-1 rounded hover:bg-black/10 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCard(card.id);
                          onSelectCardId(null);
                        }}
                        title="حذف"
                        className="p-1 rounded text-red-500 hover:bg-red-500/15 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* CARD VISUAL BODY BY KIND */}
                  {isSticker ? (
                    <div className="flex items-center justify-center">
                      <StickerGraphic stickerKey={card.stickerKey} size={stickerSizePx} />
                    </div>
                  ) : kind === 'photo' ? (
                    <div className="p-1.5">
                      {card.imageDataUrl ? (
                        <img
                          src={card.imageDataUrl}
                          alt={card.title}
                          draggable={false}
                          className="w-full h-24 object-cover rounded-[4px] bg-[#ECE7DF]"
                        />
                      ) : (
                        <div className="w-full h-24 rounded-[4px] bg-[#ECE7DF] flex items-center justify-center text-[#787063] text-xs font-display">
                          صورة
                        </div>
                      )}
                      {isEditing ? (
                        <input
                          type="text"
                          value={card.title}
                          autoFocus
                          onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                          onBlur={() => setEditingCardId(null)}
                          className={`mt-1.5 w-full bg-transparent ${titleSizeCls} ${styleCls} ${alignCls} font-bold text-[#25211B] focus:outline-none border-b border-black/25`}
                        />
                      ) : (
                        <div
                          className={`mt-1.5 ${titleSizeCls} ${styleCls} ${alignCls} font-bold text-[#25211B] truncate`}
                        >
                          {card.title}
                        </div>
                      )}
                    </div>
                  ) : kind === 'paper' ? (
                    <div
                      className={`relative px-3 py-2.5 pr-4 ${alignCls}`}
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(to bottom, transparent 0px, transparent 19px, rgba(94,126,162,0.22) 19px, rgba(94,126,162,0.22) 20px)',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 bottom-1.5 right-2.5 w-px bg-[#C4625C]/45"
                      />
                      {isEditing ? (
                        <div className="flex flex-col gap-1">
                          <input
                            type="text"
                            value={card.title}
                            autoFocus
                            onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                            className={`w-full bg-transparent ${titleSizeCls} ${styleCls} ${alignCls} font-bold text-[#25211B] focus:outline-none`}
                          />
                          <textarea
                            rows={3}
                            value={card.body}
                            onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                            onBlur={() => setEditingCardId(null)}
                            className={`w-full bg-transparent ${bodySizeCls} ${styleCls} ${alignCls} text-[#3B3630] leading-[20px] resize-none focus:outline-none`}
                          />
                        </div>
                      ) : (
                        <div>
                          <div
                            className={`${titleSizeCls} ${styleCls} font-bold text-[#25211B] truncate`}
                          >
                            {card.title}
                          </div>
                          <p
                            className={`mt-1 ${bodySizeCls} ${styleCls} text-[#3B3630] leading-[20px] line-clamp-4 whitespace-pre-wrap`}
                          >
                            {card.body}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : kind === 'notebook' ? (
                    <div className={`relative flex min-h-[96px] overflow-hidden rounded-[5px] ${alignCls}`}>
                      <div className="w-4 shrink-0 bg-[#4B3222] border-l border-dashed border-[#C9A356]" />
                      <div className="flex-1 p-2.5 pl-4 bg-[#F7F1E6]">
                        {isEditing ? (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={card.title}
                              autoFocus
                              onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                              className={`w-full bg-transparent ${titleSizeCls} ${styleCls} ${alignCls} font-bold text-[#3A2618] focus:outline-none border-b border-[#C9A356]/50`}
                            />
                            <textarea
                              rows={2}
                              value={card.body}
                              onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                              onBlur={() => setEditingCardId(null)}
                              className={`w-full bg-transparent ${bodySizeCls} ${styleCls} ${alignCls} text-[#57483A] resize-none focus:outline-none`}
                            />
                          </div>
                        ) : (
                          <div className="border border-[#C9A356]/60 bg-[#FCF9F2] p-1.5 rounded-[3px]">
                            <div
                              className={`${titleSizeCls} ${styleCls} font-bold text-[#3A2618] truncate`}
                            >
                              {card.title}
                            </div>
                            <p
                              className={`mt-0.5 ${bodySizeCls} ${styleCls} text-[#57483A] line-clamp-3`}
                            >
                              {card.body}
                            </p>
                          </div>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 left-2 w-1.5 bg-[#2B221B]"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-2.5 h-3 bg-[#8F2937]"
                      />
                    </div>
                  ) : kind === 'folder' ? (
                    <div className={`relative pt-2 ${alignCls}`}>
                      <span
                        aria-hidden="true"
                        className="absolute -top-3 right-2 w-16 h-3 rounded-t-md bg-[#D9B684] border-t border-x border-[#A88250]"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 left-3 right-20 h-2 bg-[#FCFBF6] border-t border-x border-[#D5CCBC]"
                      />
                      <div className="mx-2 mb-2 p-2 rounded-[4px] bg-[#FAF5EA] border border-[#C4A576]">
                        {isEditing ? (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={card.title}
                              autoFocus
                              onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                              className={`w-full bg-transparent ${titleSizeCls} ${styleCls} ${alignCls} font-bold text-[#4A341C] focus:outline-none border-b border-[#C4A576]`}
                            />
                            <textarea
                              rows={2}
                              value={card.body}
                              onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                              onBlur={() => setEditingCardId(null)}
                              className={`w-full bg-transparent ${bodySizeCls} ${styleCls} ${alignCls} text-[#5F4B35] resize-none focus:outline-none`}
                            />
                          </div>
                        ) : (
                          <>
                            <div
                              className={`${titleSizeCls} ${styleCls} font-bold text-[#4A341C] truncate`}
                            >
                              {card.title}
                            </div>
                            <p
                              className={`mt-0.5 ${bodySizeCls} ${styleCls} text-[#5F4B35] line-clamp-3`}
                            >
                              {card.body}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  ) : kind === 'leather' ? (
                    <div className={`p-1.5 ${alignCls}`}>
                      <div className="p-2 rounded-[4px] border border-dashed border-[#C79B59]/85 bg-[#331D13]/40">
                        {isEditing ? (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={card.title}
                              autoFocus
                              onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                              className={`w-full bg-transparent ${titleSizeCls} ${styleCls} ${alignCls} font-bold text-[#E8C680] focus:outline-none border-b border-[#C79B59]/45`}
                            />
                            <textarea
                              rows={2}
                              value={card.body}
                              onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                              onBlur={() => setEditingCardId(null)}
                              className={`w-full bg-transparent ${bodySizeCls} ${styleCls} ${alignCls} text-[#E6D6BC] resize-none focus:outline-none`}
                            />
                          </div>
                        ) : (
                          <>
                            <div
                              className={`${titleSizeCls} ${styleCls} font-bold text-[#E8C680] truncate`}
                            >
                              {card.title}
                            </div>
                            <p
                              className={`mt-1 ${bodySizeCls} ${styleCls} text-[#E6D6BC] line-clamp-3`}
                            >
                              {card.body}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  ) : kind === 'tag' ? (
                    <div className={`px-3 py-2 ${card.textAlign ? alignCls : 'text-center'}`}>
                      {isEditing ? (
                        <input
                          type="text"
                          value={card.title}
                          autoFocus
                          onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                          onBlur={() => setEditingCardId(null)}
                          className={`w-full bg-transparent ${card.textAlign ? alignCls : 'text-center'} ${
                            card.textSize === 'lg'
                              ? 'text-base'
                              : card.textSize === 'sm'
                                ? 'text-xs'
                                : 'text-sm'
                          } ${styleCls} font-bold focus:outline-none`}
                          style={{ color: pal.ink }}
                        />
                      ) : (
                        <div
                          className={`${
                            card.textSize === 'lg'
                              ? 'text-base'
                              : card.textSize === 'sm'
                                ? 'text-xs'
                                : 'text-sm'
                          } ${styleCls} font-bold truncate`}
                          style={{ color: pal.ink }}
                        >
                          {card.title}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Sticky Note ('note') */
                    <div className={`overflow-hidden rounded-[6px] ${alignCls}`}>
                      <div className="h-1.5 w-full" style={{ backgroundColor: pal.accent }} />
                      <div className="px-2.5 py-2">
                        {isEditing ? (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={card.title}
                              autoFocus
                              onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                              className={`w-full bg-transparent ${titleSizeCls} ${styleCls} ${alignCls} font-bold focus:outline-none border-b border-black/15`}
                              style={{ color: pal.accent }}
                            />
                            <textarea
                              rows={3}
                              value={card.body}
                              onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                              onBlur={() => setEditingCardId(null)}
                              className={`w-full bg-transparent ${bodySizeCls} ${styleCls} ${alignCls} resize-none focus:outline-none leading-relaxed`}
                              style={{ color: pal.ink }}
                            />
                          </div>
                        ) : (
                          <>
                            <div
                              className={`${titleSizeCls} ${styleCls} font-bold truncate`}
                              style={{ color: pal.accent }}
                            >
                              {card.title}
                            </div>
                            <p
                              className={`mt-1 ${bodySizeCls} ${styleCls} leading-relaxed line-clamp-4 whitespace-pre-wrap`}
                              style={{ color: pal.ink }}
                            >
                              {card.body}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Layer 3: High-DPI Freehand Pen Brush Canvas Layer */}
            <canvas
              ref={inkCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
            />
          </div>
        </div>
      )}

      {/* OPT-IN HORIZONTAL SCROLL CONTROLS (VISIBLE ONLY WHEN USER ACTIVATES HORIZONTAL SCROLL!) */}
      {horizontalScrollEnabled && boardRect && (
        <div
          className={`pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-[0_12px_30px_-10px_rgba(0,0,0,0.45)] ${shellBg}`}
        >
          <button
            type="button"
            onClick={() => stepHorizontalScroll(-0.35)}
            title="تمرير لليسار"
            className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${topIdleBtn}`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div
            onPointerDown={(e) => {
              const track = e.currentTarget.getBoundingClientRect();
              const frac = (e.clientX - track.left) / Math.max(1, track.width);
              scrollToFraction(frac);
            }}
            className={`relative w-36 sm:w-52 h-2 rounded-full cursor-pointer ${
              isNoirTheme ? 'bg-[#2A2B30]' : 'bg-[#DDD3C3]'
            }`}
          >
            <div
              className={`absolute top-0 bottom-0 rounded-full ${
                isNoirTheme ? 'bg-[#E56320]' : 'bg-[#26211C]'
              }`}
              style={{
                width: `${Math.round((1 / HORIZONTAL_SCROLL_WIDTH_MULT) * 100)}%`,
                left: `${Math.round(scrollFrac * (1 - 1 / HORIZONTAL_SCROLL_WIDTH_MULT) * 100)}%`,
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => stepHorizontalScroll(0.35)}
            title="تمرير لليمين"
            className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${topIdleBtn}`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
