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
  paintBoardSwatch,
} from '../scene/sahifaTextures';
import { BOARD_STICKER_PRESETS, drawBoardStrokeOnCanvas } from '../scene/boardBrushRenderer';
import {
  BOARD_USABLE_H,
  BOARD_USABLE_W,
  loadWallCardAssets,
  paintWallCard,
  wallCardAssetsIfReady,
  wallCardCanvasSize,
  wallCardDims,
  wallCardHasOwnFastener,
} from '../scene/boardPaper';

export interface Board2DScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** أبعاد سطح اللوحة ولوح الفلين (وحدات المشهد) لمطابقة مواضع الأوراق وأحجامها مع المشهد */
  surfaceW?: number;
  surfaceH?: number;
  boardW?: number;
  boardH?: number;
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

// Default board metrics when the scene has not reported them yet
const DEFAULT_SURFACE_W = 3.39;
const DEFAULT_SURFACE_H = 2.26;
const DEFAULT_BOARD_W = 3.45;
const DEFAULT_BOARD_H = 2.3;

/** Multiplier for horizontal canvas width ONLY when user explicitly activates horizontal scroll */
const HORIZONTAL_SCROLL_WIDTH_MULT = 2.35;

/** مقياس تحويل إحداثيات الورقة (-1..1) إلى نسبة من سطح اللوحة — مطابق لـ sahifaSceneBuilder */
interface BoardNormScale {
  x: number;
  y: number;
}

function cardNormToPct(
  x: number,
  y: number,
  sc: BoardNormScale
): { leftPct: number; topPct: number } {
  return {
    leftPct: (0.5 + x * sc.x) * 100,
    topPct: (0.5 - y * sc.y) * 100,
  };
}

/** ورقة اللوحة مرسومة بنفس خامتها في المشهد (صورة ورق + تسطير + نص) */
const BoardPaperCanvas: React.FC<{ card: WallBoardCard; withText: boolean }> = ({ card, withText }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const [w, h] = wallCardCanvasSize(card.kind);
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let alive = true;
    paintWallCard(ctx, card, w, h, withText, wallCardAssetsIfReady(card));
    loadWallCardAssets(card).then((assets) => {
      if (alive) paintWallCard(ctx, card, w, h, withText, assets);
    });
    return () => {
      alive = false;
    };
  }, [card, withText]);
  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full pointer-events-none select-none"
      style={{ filter: 'drop-shadow(0 3px 5px rgba(28, 20, 12, 0.32))' }}
    />
  );
};

const PIN_CSS: Record<WallBoardCard['pinColor'], string> = {
  brass: '#C9A356',
  crimson: '#A63C33',
  emerald: '#1F5E39',
  obsidian: '#262522',
};

function cardFontFamily(card: WallBoardCard): string {
  return card.textStyle === 'editorial'
    ? 'Amiri, "Noto Naskh Arabic", serif'
    : 'Alexandria, Tajawal, sans-serif';
}

function cardInk(card: WallBoardCard): string {
  if (card.kind === 'leather') return '#E8C680';
  if (card.kind === 'folder') return '#3E2A14';
  if (card.kind === 'note' || card.kind === 'tag')
    return (WALL_CARD_PALETTE[card.color] || WALL_CARD_PALETTE.cream).ink;
  return '#25211B';
}

/** عيّنة خامة الصفحة لزر التنقل */
const BoardSwatch: React.FC<{ page: number }> = ({ page }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(40 * dpr);
    c.height = Math.round(27 * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    paintBoardSwatch(ctx, page, 0, 0, c.width, c.height);
  }, [page]);
  return <canvas ref={canvasRef} className="block w-10 h-[27px] pointer-events-none" />;
};

let cachedCroppedTemplateUrl: string | null = null;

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

  const surfaceW = boardRect?.surfaceW ?? DEFAULT_SURFACE_W;
  const surfaceH = boardRect?.surfaceH ?? DEFAULT_SURFACE_H;
  const boardWU = boardRect?.boardW ?? DEFAULT_BOARD_W;
  const boardHU = boardRect?.boardH ?? DEFAULT_BOARD_H;
  const normScale = useMemo<BoardNormScale>(
    () => ({
      x: ((BOARD_USABLE_W / 2) * boardWU) / surfaceW,
      y: ((BOARD_USABLE_H / 2) * boardHU) / surfaceH,
    }),
    [boardWU, boardHU, surfaceW, surfaceH]
  );
  const normScaleRef = useRef(normScale);
  normScaleRef.current = normScale;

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

      const sc = normScaleRef.current;
      const dxNorm = dxPx / (rect.width * sc.x);
      const dyNorm = -dyPx / (rect.height * sc.y);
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
      {/* أعلى الوسط: صفحات اللوحة بخاماتها */}
      <nav
        aria-label="صفحات اللوح"
        className="pointer-events-auto fixed top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3"
      >
        {BOARD_PAGE_SPECS.map((spec) => {
          const active = spec.page === activeBoardPage;
          return (
            <button
              key={spec.page}
              type="button"
              onClick={() => onSelectBoardPage(spec.page)}
              aria-current={active ? 'page' : undefined}
              aria-label={spec.subtitle}
              title={spec.subtitle}
              className={`relative bg-transparent border-0 p-0.5 cursor-pointer transition-[opacity,transform] ${
                active ? 'opacity-100 scale-110' : 'opacity-60 hover:opacity-90'
              }`}
              style={{ filter: 'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.55))' }}
            >
              <BoardSwatch page={spec.page} />
              <span
                aria-hidden="true"
                className={`block mx-auto mt-1 h-[2px] w-4 rounded-full ${
                  active ? (isNoirTheme ? 'bg-[#E56320]' : 'bg-[#C9A356]') : 'bg-transparent'
                }`}
              />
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
                const p1 = cardNormToPct(from.x, from.y, normScale);
                const p2 = cardNormToPct(to.x, to.y, normScale);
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
                  const p1 = cardNormToPct(src.x, src.y, normScale);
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
              const pos = cardNormToPct(card.x, card.y, normScale);
              const isSelected = selectedCardId === card.id;
              const isEditing = editingCardId === card.id;
              const isConnectSrc = connectSourceId === card.id;
              const kind: WallCardKind = card.kind || 'note';
              const isSticker = kind === 'sticker';
              // نفس حجم الورقة في المشهد بالضبط
              const [dimW, dimH] = wallCardDims(kind);
              const cardWidthPx = Math.round((dimW / surfaceW) * baseW);
              const cardHeightPx = Math.round((dimH / surfaceH) * stageH);
              const pinTopPct = (0.045 / dimH) * 100;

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
                  className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                    isDrawingTool ? 'pointer-events-none' : 'pointer-events-auto'
                  } ${isSelected || isConnectSrc ? 'z-20' : 'z-10'} ${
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
                    height: `${cardHeightPx}px`,
                    transform: `translate(-50%, -50%) rotate(${(card.rotation || 0).toFixed(3)}rad)${
                      isSelected || isConnectSrc ? ' scale(1.03)' : ''
                    }`,
                    transition: 'transform 120ms ease-out',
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

                  <BoardPaperCanvas card={card} withText={!isEditing} />

                  {!wallCardHasOwnFastener(kind) && (
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none"
                      style={{
                        top: `${pinTopPct}%`,
                        width: `${Math.max(9, Math.round(cardWidthPx * 0.075))}px`,
                        height: `${Math.max(9, Math.round(cardWidthPx * 0.075))}px`,
                        background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.75), ${PIN_CSS[card.pinColor] || PIN_CSS.brass} 45%, rgba(0,0,0,0.55) 100%)`,
                        boxShadow: '1px 3px 4px rgba(0,0,0,0.38)',
                      }}
                    />
                  )}

                  {isEditing && !isSticker && (
                    <div
                      className="absolute inset-0 flex flex-col gap-1 px-[9%] pt-[12%] pb-[6%]"
                      style={{ fontFamily: cardFontFamily(card), textAlign: card.textAlign || 'right' }}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        value={card.title}
                        autoFocus
                        onChange={(e) => onUpdateCard(card.id, { title: e.target.value })}
                        onBlur={kind === 'photo' || kind === 'tag' ? () => setEditingCardId(null) : undefined}
                        className={`w-full bg-transparent font-bold focus:outline-none ${
                          kind === 'photo' ? 'mt-auto' : ''
                        }`}
                        style={{ color: cardInk(card), fontSize: `${Math.max(11, cardWidthPx * 0.07)}px` }}
                      />
                      {kind !== 'photo' && kind !== 'tag' && (
                        <textarea
                          value={card.body}
                          onChange={(e) => onUpdateCard(card.id, { body: e.target.value })}
                          onBlur={() => setEditingCardId(null)}
                          className="w-full flex-1 bg-transparent resize-none focus:outline-none leading-snug"
                          style={{ color: cardInk(card), fontSize: `${Math.max(10, cardWidthPx * 0.054)}px` }}
                        />
                      )}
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
