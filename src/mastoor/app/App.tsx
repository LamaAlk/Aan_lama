import type { CameraReadout, CameraStation } from './components/Sahifa3DCanvas';
import { CameraReadoutBar } from './components/CameraReadoutBar';
import { SceneLoadingOverlay } from './components/SceneLoadingOverlay';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FolderOpen, Trash2, Workflow } from 'lucide-react';
import { useSahifaState } from './hooks/useSahifaState';
import {
  MAX_DESK_BOOKS,
  createDefaultPaperFolioState,
  createDefaultWaraqFlowState,
  getTodayIso,
} from './data/sahifaData';
import { EPHEMERA_CATALOG, type EphemeraAssetDef } from './data/ephemeraCatalog';
import {
  getDetectedScreenCount,
  getProceduralPreviewDataUrl,
} from './scene/ephemeraEngine';
import type {
  CameraPresetId,
  CameraProximityLevel,
  CoverMaterial,
  JournalLayoutType,
  JournalLeatherSkin,
  JournalSizeCode,
  PlanAccentColor,
  RenderQualityPreset,
  SahifaBook,
  StudioEphemeraHostType,
  StudioLightingPreset,
  WallBoardCard,
  WallCardColor,
  WallCardKind,
} from './types/sahifa';
import {
  Sahifa3DCanvas,
  isFrontBoardEditCamera,
  type DeskBookDragState,
  type PageFlipRequest,
  type SahifaCanvasBridge,
  type SheetStatusEvent,
} from './components/Sahifa3DCanvas';
import { EphemeraInspector } from './components/EphemeraInspector';
import {
  Board2DEditOverlay,
  type Board2DScreenRect,
} from './components/Board2DEditOverlay';
import { PaperFolio2DOverlay } from './components/PaperFolio2DOverlay';
import type { QuickSceneZoneId } from './components/QuickSceneNavBar';
import { BottomSceneBar } from './components/BottomSceneBar';
import {
  BOARD_INK_SWATCHES,
  LeftUsageSidebar,
  type BoardEditorToolState,
  type UsagePrimarySection,
} from './components/LeftUsageSidebar';
import { WaraqFlowModal } from './components/WaraqFlowModal';
import type {
  ClickZone,
  EphemeraSurfaceHit,
  InteractiveMeta,
} from './scene/sahifaSceneBuilder';
import {
  exportBrownBinderZip,
  exportSingleLeatherBookZip,
} from './utils/bookExporter';

function getBookSwatchColor(book: SahifaBook): string {
  switch (book.leatherSkin) {
    case 'croc_oxblood':
      return '#581820';
    case 'espresso_supple':
      return '#3C251C';
    case 'hornback_cognac':
      return '#7A4223';
    case 'croc_forest':
      return '#1F4533';
    case 'obsidian_wrinkled':
      return '#282624';
    case 'pony_cowhide':
      return '#7B4E2D';
    case 'pony_zebra':
      return '#D6CFC0';
    case 'pony_dalmatian':
      return '#EFEAE0';
    case 'croc_cowhide_split':
      return '#4B281B';
    case 'espresso_ribbon_charms':
      return '#261A16';
    case 'croc_burgundy_pearls':
      return '#6A1224';
    case 'traveler_distressed_pen':
      return '#462C20';
    case 'wrap_flap_laced_pen':
      return '#5B3E2E';
    case 'deckle_grimoire_strap':
      return '#523728';
    case 'crisscross_buffalo_wrap':
      return '#6B4229';
    default:
      break;
  }
  switch (book.coverMaterial) {
    case 'damask':
      return '#1F4533';
    case 'rose':
      return '#581820';
    case 'obsidian':
      return '#282624';
    case 'fawn':
      return '#7A4223';
    case 'linen':
      return '#C6B79F';
    case 'leather':
    default:
      return '#4B281B';
  }
}

function isPointInsideElement(el: HTMLElement | null, x: number, y: number, pad = 10): boolean {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}

function formatHostHitLabel(hit: EphemeraSurfaceHit | null, books: SahifaBook[]): string {
  if (!hit) return 'اسحب نحو السبورة أو الدفتر أو الطاولة';
  switch (hit.hostType) {
    case 'board':
      return 'السبورة الجدارية';
    case 'book_cover': {
      const b = books.find((bk) => bk.id === hit.hostBookId);
      return `غلاف «${b?.name || 'الدفتر'}»`;
    }
    case 'book_page': {
      const b = books.find((bk) => bk.id === hit.hostBookId);
      return `ورقة «${b?.name || 'الدفتر'}»`;
    }
    case 'binder_cover':
      return 'غلاف الدفتر البني';
    case 'binder_page':
      return 'ورقة الدفتر البني';
    case 'desk':
    default:
      return 'سطح الطاولة';
  }
}

const DEFAULT_BOARD_EDITOR: BoardEditorToolState = {
  tool: 'select',
  brush: 'ink',
  inkColor: BOARD_INK_SWATCHES[0].hex,
  strokeWidth: 3.8,
  strokeOpacity: 0.96,
  horizontalScrollEnabled: false,
};

const CAMERA_STATIONS_KEY = 'mastoor_camera_stations_v1';

export default function App() {
  const sahifa = useSahifaState();
  const todayIso = getTodayIso();
  const now = new Date();

  const [viewYear] = useState(now.getFullYear());
  const [viewMonth] = useState(now.getMonth());
  const [selectedDate] = useState(todayIso);

  // Studio Camera, Open-Desk Rig & Scene State
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [cameraProximity, setCameraProximity] = useState<CameraProximityLevel>(2);
  const [cameraRequestNonce, setCameraRequestNonce] = useState(0);
  const [lensFov, setLensFov] = useState<number>(38);
  const [activeBookId, setActiveBookId] = useState<string>(
    () => sahifa.state.deskBookIds[0] || sahifa.state.books[0]?.id || 'book_khatma'
  );
  const [folioOpen, setFolioOpen] = useState(true);
  const [binderFolded, setBinderFolded] = useState(false);
  const [stationBookId, setStationBookId] = useState<string | null>(null);
  const [focusedFlipTarget, setFocusedFlipTarget] = useState<'binder' | string>('binder');
  const [editorialFocusTarget, setEditorialFocusTarget] = useState<
    'binder' | 'calendar' | 'board' | string
  >('binder');
  const [sheetStatus, setSheetStatus] = useState<{ sheet: number; total: number; label: string }>({
    sheet: 1,
    total: 100,
    label: 'الدفتر البني',
  });
  const [pageFlipRequest, setPageFlipRequest] = useState<PageFlipRequest>({
    nonce: 0,
    direction: 1,
    target: 'binder',
  });
  const [hoveredMeta, setHoveredMeta] = useState<InteractiveMeta | null>(null);
  const [board2DRect, setBoard2DRect] = useState<Board2DScreenRect | null>(null);
  const [dockOpen, setDockOpen] = useState(true);

  // Left Usage Sidebar + Shared 2D Board Editing State
  const [usageSidebarSection, setUsageSidebarSection] = useState<UsagePrimarySection | null>(null);
  const [boardEditor, setBoardEditor] = useState<BoardEditorToolState>(DEFAULT_BOARD_EDITOR);
  const [selectedBoardCardId, setSelectedBoardCardId] = useState<string | null>(null);

  const [ephemeraTargetHost, setEphemeraTargetHost] = useState<StudioEphemeraHostType>('board');
  const [selectedEphemeraId, setSelectedEphemeraId] = useState<string | null>(null);
  const [detectedScreenCounts, setDetectedScreenCounts] = useState<Record<string, number>>({});
  const [lightStudioOpen, setLightStudioOpen] = useState(false);
  const [waraqFlowOpen, setWaraqFlowOpen] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);

  // Bidirectional Drag-and-Drop Refs & Live Drag Overlays
  const canvasBridgeRef = useRef<SahifaCanvasBridge | null>(null);
  const usagePanelDropRef = useRef<HTMLDivElement | null>(null);
  const usageRailBtnRef = useRef<HTMLButtonElement | null>(null);
  const returnDropZoneRef = useRef<HTMLDivElement | null>(null);

  const [deskBookDrag, setDeskBookDrag] = useState<DeskBookDragState>({
    active: false,
    bookId: null,
    clientX: 0,
    clientY: 0,
  });

  const [libraryDrag, setLibraryDrag] = useState<{
    book: SahifaBook;
    clientX: number;
    clientY: number;
    overDesk: boolean;
  } | null>(null);

  const [ephemeraDrag, setEphemeraDrag] = useState<{
    asset: EphemeraAssetDef;
    clientX: number;
    clientY: number;
    hit: EphemeraSurfaceHit | null;
  } | null>(null);

  const deskBookSet = useMemo(() => new Set(sahifa.state.deskBookIds), [sahifa.state.deskBookIds]);

  const deskBooks = useMemo(
    () =>
      sahifa.state.deskBookIds
        .map((id) => sahifa.state.books.find((b) => b.id === id))
        .filter((b): b is SahifaBook => Boolean(b))
        .slice(0, MAX_DESK_BOOKS),
    [sahifa.state.books, sahifa.state.deskBookIds]
  );

  const libraryBooks = useMemo(
    () => sahifa.state.books.filter((b) => !deskBookSet.has(b.id)),
    [sahifa.state.books, deskBookSet]
  );

  const activeBook = useMemo(() => {
    return (
      sahifa.state.books.find((b) => b.id === activeBookId) ||
      deskBooks[0] ||
      sahifa.state.books[0]
    );
  }, [activeBookId, deskBooks, sahifa.state.books]);

  const selectedEphemeraItem = useMemo(
    () =>
      selectedEphemeraId
        ? sahifa.state.ephemeraItems.find((it) => it.id === selectedEphemeraId) || null
        : null,
    [sahifa.state.ephemeraItems, selectedEphemeraId]
  );

  const activeBoardPage = sahifa.state.preferences.activeBoardPage ?? 1;

  const pageStrokesCount = useMemo(
    () => (sahifa.state.wallStrokes || []).filter((s) => (s.boardPage ?? 1) === activeBoardPage).length,
    [activeBoardPage, sahifa.state.wallStrokes]
  );

  const selectedBoardCard = useMemo(
    () =>
      selectedBoardCardId
        ? sahifa.state.wallCards.find((c) => c.id === selectedBoardCardId) || null
        : null,
    [sahifa.state.wallCards, selectedBoardCardId]
  );

  const catalogPreviews = useMemo(() => {
    const map: Record<string, string> = {};
    for (const asset of EPHEMERA_CATALOG) {
      map[asset.id] = asset.src || getProceduralPreviewDataUrl(asset.id) || '';
    }
    return map;
  }, []);

  const isNoir = sahifa.state.preferences.lightingPreset === 'noir';
  const isEvening = sahifa.state.preferences.lightingPreset === 'evening';
  const isBoardFrontEdit = isFrontBoardEditCamera(cameraPreset, cameraProximity);
  const currentRenderQuality: RenderQualityPreset =
    sahifa.state.preferences.renderQuality === 'edit' ? 'edit' : 'high';
  const deskIsFull = deskBooks.length >= MAX_DESK_BOOKS;

  // Automatically reveal Editing Tools panel on the left whenever entering Board Front View
  useEffect(() => {
    if (isBoardFrontEdit) {
      setUsageSidebarSection((prev) => prev ?? 'edit');
    }
  }, [isBoardFrontEdit]);

  const handleUpdateBoardEditor = useCallback((patch: Partial<BoardEditorToolState>) => {
    setBoardEditor((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleEphemeraScreensDetected = useCallback((assetId: string, count: number) => {
    setDetectedScreenCounts((prev) =>
      prev[assetId] === count ? prev : { ...prev, [assetId]: count }
    );
  }, []);

  const focusCamera = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    setCameraRequestNonce((n) => n + 1);
    if (preset === 'calendar') {
      setEditorialFocusTarget('calendar');
    } else if (preset === 'notebook') {
      setEditorialFocusTarget('binder');
    } else if (preset === 'board') {
      setEditorialFocusTarget('board');
    } else if (preset === 'board2d' || preset === 'front') {
      setEditorialFocusTarget('board');
      setLightStudioOpen(false);
      setSelectedEphemeraId(null);
      setUsageSidebarSection('edit');
    } else if (preset === 'folio2d') {
      setEditorialFocusTarget('calendar');
      setFolioOpen(true);
      setDockOpen(false);
      setLightStudioOpen(false);
      setSelectedEphemeraId(null);
      setUsageSidebarSection(null);
    } else if (preset === 'deskRight') {
      setEditorialFocusTarget('calendar');
    } else if (preset === 'deskLeft') {
      setEditorialFocusTarget('binder');
    } else if (preset === 'shelves') {
      setEditorialFocusTarget('shelves');
    } else if (preset === 'editorial') {
      setDockOpen(false);
    } else if (
      preset === 'overview' ||
      preset === 'topdown' ||
      preset === 'bookshelf' ||
      preset === 'lamp'
    ) {
      setLensFov((prev) => (prev <= 18 ? 38 : prev));
    }
    if (preset === 'topdown' || preset === 'front') {
      setCameraProximity(4);
    } else if (preset === 'overview') {
      setCameraProximity(2);
    }
  }, []);

  // الضغط الأول على زر مشهد = دخوله، والضغط الثاني على الزر نفسه = إلغاء الدخول والرجوع للوضع السابق
  const prevViewRef = useRef<{
    preset: CameraPresetId;
    prox: CameraProximityLevel;
    station: CameraStation;
  } | null>(null);
  const activatedSceneRef = useRef<string | null>(null);
  const toggleScene = useCallback(
    (key: string, enter: () => void) => {
      if (activatedSceneRef.current === key && prevViewRef.current) {
        const prev = prevViewRef.current;
        prevViewRef.current = null;
        activatedSceneRef.current = null;
        setCameraPreset(prev.preset);
        setCameraProximity(prev.prox);
        window.setTimeout(() => canvasBridgeRef.current?.goToStation(prev.station), 80);
        return;
      }
      const snap = canvasBridgeRef.current?.captureStation();
      if (snap) {
        prevViewRef.current = {
          preset: cameraPreset,
          prox: cameraProximity,
          station: { ...snap, id: 'prev_view', name: 'prev_view' },
        };
        activatedSceneRef.current = key;
      }
      enter();
    },
    [cameraPreset, cameraProximity]
  );

  const handleSelectQuickScene = useCallback(
    (zone: QuickSceneZoneId) => {
      toggleScene(zone, () => {
        if (zone === 'board') {
          setCameraProximity(4);
        }
        focusCamera(zone);
      });
    },
    [focusCamera, toggleScene]
  );
  const handleSelectScenePreset = useCallback(
    (preset: CameraPresetId) => toggleScene(preset, () => focusCamera(preset)),
    [focusCamera, toggleScene]
  );

  const handleSelectProximity = useCallback(
    (level: CameraProximityLevel) => {
      setCameraProximity(level);
      if (level < 4 && (cameraPreset === 'board2d' || cameraPreset === 'front')) {
        setCameraPreset('board');
      }
      setCameraRequestNonce((n) => n + 1);
      if (level === 5 && !isBoardFrontEdit) {
        setDockOpen(false);
      }
    },
    [cameraPreset, isBoardFrontEdit]
  );

  // بيانات الكاميرا الحية ومحطاتها المحفوظة (تبقى بعد إعادة الفتح)
  const [cameraReadout, setCameraReadout] = useState<CameraReadout | null>(null);
  const [cameraStations, setCameraStations] = useState<CameraStation[]>(() => {
    try {
      const raw = localStorage.getItem(CAMERA_STATIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const handleSaveCameraStation = useCallback(() => {
    const snap = canvasBridgeRef.current?.captureStation();
    if (!snap) return;
    setCameraStations((prev) => {
      const next = [...prev, { ...snap, id: `cst_${Date.now()}`, name: `محطة ${prev.length + 1}` }];
      try {
        localStorage.setItem(CAMERA_STATIONS_KEY, JSON.stringify(next));
      } catch {
        // التخزين غير متاح
      }
      return next;
    });
    sahifa.showToast('حُفظت المحطة');
  }, [sahifa]);

  const handleCameraZoom = useCallback((direction: 'in' | 'out') => {
    canvasBridgeRef.current?.zoomBy(direction === 'in' ? 0.78 : 1.28);
  }, []);

  const handleSelectLens = useCallback((fov: number) => {
    setLensFov(fov);
    setCameraRequestNonce((n) => n + 1);
    if (fov <= 18) {
      setDockOpen(false);
    }
  }, []);

  const handleSelectEphemera = useCallback((id: string | null) => {
    setSelectedEphemeraId(id);
    if (id) {
      setLightStudioOpen(false);
    }
  }, []);

  const handleAddBoardCard = useCallback(
    (kind: WallCardKind, opts?: Partial<Omit<WallBoardCard, 'id'>>) => {
      const jitterX = (Math.random() - 0.5) * 0.42;
      const jitterY = (Math.random() - 0.5) * 0.36;

      const defaultsByKind: Record<
        WallCardKind,
        { title: string; body: string; color: WallCardColor }
      > = {
        paper: { title: 'ورقة عمل', body: 'اكتب أفكارك ومسوداتك هنا...', color: 'cream' },
        note: { title: 'ملاحظة سريعة', body: 'انقر مرتين للكتابة والتعديل...', color: 'sand' },
        notebook: { title: 'دفتر المشروع', body: 'ملخص الفصول والصفحات المرتبطة...', color: 'cream' },
        folder: { title: 'ملف أوراق', body: 'حاوية أوراق ومراجع مرتبة...', color: 'sand' },
        leather: { title: 'مجلد ملفات', body: 'حاوية ملفات ومشاريع جلدية', color: 'sand' },
        sticker: { title: 'ستكر', body: '', color: 'cream' },
        photo: { title: 'صورة مرجعية', body: '', color: 'cream' },
        tag: { title: 'عنوان جديد', body: '', color: 'cream' },
      };

      const def = defaultsByKind[kind];
      const created = sahifa.addWallCard({
        title: opts?.title ?? def.title,
        body: opts?.body ?? def.body,
        color: opts?.color ?? def.color,
        kind,
        stickerKey: opts?.stickerKey,
        imageDataUrl: opts?.imageDataUrl,
        textAlign: opts?.textAlign,
        textSize: opts?.textSize,
        textStyle: opts?.textStyle,
        x: opts?.x ?? Math.max(-0.98, Math.min(0.98, jitterX)),
        y: opts?.y ?? Math.max(-0.88, Math.min(0.88, jitterY)),
        rotation: opts?.rotation ?? (kind === 'sticker' ? (Math.random() - 0.5) * 0.16 : 0),
        pinColor: opts?.pinColor ?? 'brass',
        boardPage: opts?.boardPage ?? activeBoardPage,
      });

      setSelectedBoardCardId(created.id);
      setBoardEditor((prev) => (prev.tool === 'select' ? prev : { ...prev, tool: 'select' }));
      sahifa.showToast(`تمت إضافة «${created.title}» إلى اللوحة`);
    },
    [activeBoardPage, sahifa]
  );

  // Unified top Undo button on LeftUsageSidebar
  const handleGlobalUndo = useCallback(() => {
    const pageStrokes = (sahifa.state.wallStrokes || []).filter(
      (s) => (s.boardPage ?? 1) === activeBoardPage
    );
    if (pageStrokes.length > 0) {
      sahifa.undoWallStroke(activeBoardPage);
      sahifa.showToast('تم التراجع عن آخر خط مرسوم');
      return;
    }

    if (isBoardFrontEdit) {
      const pageCards = sahifa.state.wallCards.filter(
        (c) => (c.boardPage ?? 1) === activeBoardPage
      );
      const lastCard = pageCards[pageCards.length - 1];
      if (lastCard) {
        sahifa.deleteWallCard(lastCard.id);
        if (selectedBoardCardId === lastCard.id) {
          setSelectedBoardCardId(null);
        }
        sahifa.showToast(`تم التراجع عن إضافة «${lastCard.title}»`);
        return;
      }
    }

    const lastEphemera = sahifa.state.ephemeraItems[sahifa.state.ephemeraItems.length - 1];
    if (lastEphemera) {
      sahifa.deleteEphemeraItem(lastEphemera.id);
      if (selectedEphemeraId === lastEphemera.id) {
        setSelectedEphemeraId(null);
      }
      sahifa.showToast(`تم التراجع عن إضافة «${lastEphemera.label}»`);
      return;
    }

    sahifa.showToast('لا يوجد إجراء حديث للتراجع عنه');
  }, [activeBoardPage, isBoardFrontEdit, sahifa, selectedBoardCardId, selectedEphemeraId]);

  const handleQuickAddEphemera = useCallback(
    (asset: EphemeraAssetDef) => {
      const targetBook = activeBook || deskBooks[0] || sahifa.state.books[0];
      const hostType = ephemeraTargetHost;
      const jitterU = (Math.random() - 0.5) * 0.24;
      const jitterV = (Math.random() - 0.5) * 0.2;

      let u = jitterU;
      let v = jitterV;
      let hostBookId: string | undefined;
      let pageSide: 'left' | 'right' | undefined;
      let sheetNumber: number | undefined;
      let scale = 0.92;
      let pinStyle = asset.defaultPin;

      if (hostType === 'board') {
        u = Math.max(-0.82, Math.min(0.82, jitterU * 2.2));
        v = Math.max(-0.62, Math.min(0.62, jitterV * 2.0));
        scale = 0.94;
      } else if (hostType === 'book_cover') {
        hostBookId = targetBook?.id;
        u = jitterU * 0.6;
        v = -0.05 + jitterV * 0.6;
        scale = 0.85;
        pinStyle = 'none';
      } else if (hostType === 'book_page') {
        hostBookId = targetBook?.id;
        pageSide = 'right';
        sheetNumber = targetBook
          ? canvasBridgeRef.current?.getBookCurrentSheet(targetBook.id) ?? 1
          : 1;
        u = jitterU * 0.6;
        v = jitterV * 0.6;
        scale = 0.72;
        pinStyle = 'none';
      } else if (hostType === 'desk') {
        u = 0.25 + jitterU * 1.4;
        v = 0.85 + jitterV * 1.1;
        scale = 0.88;
        pinStyle = 'none';
      }

      const created = sahifa.addEphemeraItem({
        assetId: asset.id,
        label: asset.label,
        hostType,
        hostBookId,
        pageSide,
        sheetNumber,
        boardPage: hostType === 'board' ? activeBoardPage : undefined,
        u,
        v,
        scale,
        rotation: (Math.random() - 0.5) * 0.08,
        curlStrength: asset.defaultCurl,
        pinStyle,
        slotPhotos: {},
      });

      handleSelectEphemera(created.id);
      if (hostType === 'board' && !isBoardFrontEdit) {
        focusCamera('board');
      }
      sahifa.showToast(`تمت إضافة «${asset.label}» — يمكنك سحبه لأي سطح`);
    },
    [
      activeBoardPage,
      activeBook,
      deskBooks,
      ephemeraTargetHost,
      focusCamera,
      handleSelectEphemera,
      isBoardFrontEdit,
      sahifa,
    ]
  );

  // Drag any stationery / photo / note / paper / sticker straight from LeftUsageSidebar onto any 3D surface!
  const startEphemeraCatalogDrag = useCallback(
    (asset: EphemeraAssetDef, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();

      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;
      const magEnabled = sahifa.state.preferences.magneticSnapEnabled;

      const onMove = (ev: PointerEvent) => {
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (!dragging && dist > 6) {
          dragging = true;
        }
        if (!dragging) return;

        const insideSidebar = isPointInsideElement(
          usagePanelDropRef.current,
          ev.clientX,
          ev.clientY,
          0
        );
        if (insideSidebar) {
          canvasBridgeRef.current?.clearMagneticPreview();
          setEphemeraDrag({
            asset,
            clientX: ev.clientX,
            clientY: ev.clientY,
            hit: null,
          });
          return;
        }

        const hit =
          canvasBridgeRef.current?.setMagneticPreviewAtClient(
            ev.clientX,
            ev.clientY,
            magEnabled
          ) ?? null;

        setEphemeraDrag({
          asset,
          clientX: ev.clientX,
          clientY: ev.clientY,
          hit,
        });
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        canvasBridgeRef.current?.clearMagneticPreview();
        setEphemeraDrag(null);
      };

      const onUp = (ev: PointerEvent) => {
        const wasDragging = dragging;
        cleanup();
        if (!wasDragging) return;

        const insideSidebar = isPointInsideElement(
          usagePanelDropRef.current,
          ev.clientX,
          ev.clientY,
          0
        );
        if (insideSidebar) return;

        const hit =
          canvasBridgeRef.current?.pickEphemeraDropAtClient(
            ev.clientX,
            ev.clientY,
            magEnabled
          ) ?? null;
        if (!hit) return;

        const defaultScale =
          hit.hostType === 'board'
            ? 0.94
            : hit.hostType === 'book_page' || hit.hostType === 'binder_page'
              ? 0.72
              : hit.hostType === 'book_cover' || hit.hostType === 'binder_cover'
                ? 0.84
                : 0.88;

        const created = sahifa.addEphemeraItem({
          assetId: asset.id,
          label: asset.label,
          hostType: hit.hostType,
          hostBookId: hit.hostBookId,
          pageSide: hit.pageSide,
          sheetNumber: hit.sheetNumber,
          boardPage: hit.hostType === 'board' ? (hit.boardPage ?? activeBoardPage) : undefined,
          u: hit.u,
          v: hit.v,
          scale: defaultScale,
          rotation: hit.snappedRotation ?? 0,
          curlStrength: asset.defaultCurl,
          pinStyle: hit.hostType === 'board' ? asset.defaultPin : 'none',
          slotPhotos: {},
        });

        handleSelectEphemera(created.id);
        sahifa.showToast(
          `تم تثبيت «${asset.label}» على ${formatHostHitLabel(hit, sahifa.state.books)}${
            hit.snapped ? ' (محاذاة مغناطيسية)' : ''
          }`
        );
      };

      const onCancel = () => cleanup();

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    },
    [activeBoardPage, handleSelectEphemera, sahifa]
  );

  const deskDragOverReturnZone = useMemo(() => {
    if (!deskBookDrag.active) return false;
    if (deskBookDrag.ephemeraId) {
      return isPointInsideElement(returnDropZoneRef.current, deskBookDrag.clientX, deskBookDrag.clientY, 16);
    }
    if (!deskBookDrag.bookId) return false;
    return (
      isPointInsideElement(usagePanelDropRef.current, deskBookDrag.clientX, deskBookDrag.clientY, 12) ||
      isPointInsideElement(returnDropZoneRef.current, deskBookDrag.clientX, deskBookDrag.clientY, 16) ||
      isPointInsideElement(usageRailBtnRef.current, deskBookDrag.clientX, deskBookDrag.clientY, 16)
    );
  }, [deskBookDrag]);

  const triggerTargetPageFlip = useCallback(
    (direction: 1 | -1) => {
      setPageFlipRequest((prev) => ({
        nonce: prev.nonce + 1,
        direction,
        target: focusedFlipTarget,
      }));
    },
    [focusedFlipTarget]
  );

  // Global keyboard shortcuts (H toggle bottom scene bar, +/- zoom, Escape close modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWaraqFlowOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === 'h' || e.key === 'H' || e.key === 'ا') {
          setDockOpen((v) => !v);
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          handleCameraZoom('in');
        } else if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          handleCameraZoom('out');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCameraZoom]);

  // Pointer-event drag-and-drop from LeftUsageSidebar onto the 3D wooden desk!
  const startLibraryBookDrag = useCallback(
    (
      book: SahifaBook,
      e: Pick<PointerEvent, 'button' | 'clientX' | 'clientY' | 'preventDefault'>
    ) => {
      if (e.button !== 0) return;
      e.preventDefault();

      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;

      const onMove = (ev: PointerEvent) => {
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (!dragging && dist > 6) {
          dragging = true;
        }
        if (dragging) {
          const insideSidebar = isPointInsideElement(
            usagePanelDropRef.current,
            ev.clientX,
            ev.clientY,
            0
          );
          setLibraryDrag({
            book,
            clientX: ev.clientX,
            clientY: ev.clientY,
            overDesk: !insideSidebar,
          });
        }
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        setLibraryDrag(null);

        if (!dragging) return;
        const insideSidebar = isPointInsideElement(
          usagePanelDropRef.current,
          ev.clientX,
          ev.clientY,
          0
        );
        if (insideSidebar) return;
        // الإفلات فوق الرف نفسه = يبقى الكتاب في مكانه عليه
        if (canvasBridgeRef.current?.isOverWallShelves(ev.clientX, ev.clientY)) return;

        if (sahifa.state.deskBookIds.length >= MAX_DESK_BOOKS) {
          sahifa.showToast('الحد الأقصى ٣ كتب على الطاولة — اسحب كتاباً إلى الشريط الأيسر لإرجاعه أولاً');
          return;
        }

        const worldPt = canvasBridgeRef.current?.projectClientToDesk(ev.clientX, ev.clientY);
        if (worldPt) {
          canvasBridgeRef.current?.setPendingBookDropPos(book.id, worldPt.x, worldPt.z);
        }
        if (sahifa.placeBookOnDesk(book.id)) {
          setActiveBookId(book.id);
          setFocusedFlipTarget(book.id);
        }
      };

      const onCancel = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        setLibraryDrag(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    },
    [sahifa]
  );

  const handleShelfBookDragStart = useCallback(
    (bookId: string, clientX: number, clientY: number) => {
      const book = sahifa.state.books.find((b) => b.id === bookId);
      if (!book) return;
      startLibraryBookDrag(book, { button: 0, clientX, clientY, preventDefault: () => {} });
    },
    [sahifa.state.books, startLibraryBookDrag]
  );

  // Check if a 3D desk book was dropped back onto LeftUsageSidebar or return drop tray
  const handleDeskBookDropReturnCheck = useCallback(
    (bookId: string, clientX: number, clientY: number): boolean => {
      const hitReturn =
        isPointInsideElement(usagePanelDropRef.current, clientX, clientY, 12) ||
        isPointInsideElement(returnDropZoneRef.current, clientX, clientY, 16) ||
        isPointInsideElement(usageRailBtnRef.current, clientX, clientY, 16) ||
        // المغناطيس: إسقاط الكتاب فوق الرف يعيده إلى مكانه عليه
        Boolean(canvasBridgeRef.current?.isOverWallShelves(clientX, clientY));
      if (!hitReturn) return false;

      sahifa.returnBookToLibrary(bookId);
      if (stationBookId === bookId) {
        setStationBookId(null);
      }
      if (focusedFlipTarget === bookId) {
        setFocusedFlipTarget('binder');
      }
      return true;
    },
    [focusedFlipTarget, sahifa, stationBookId]
  );

  // سلة المشهد للعناصر (أوراق، صور، ملصقات): تُخرج من المشهد وتبقى قابلة للإرجاع بمكانها
  const handleEphemeraDropBinCheck = useCallback(
    (ephemeraId: string, clientX: number, clientY: number): boolean => {
      if (!isPointInsideElement(returnDropZoneRef.current, clientX, clientY, 16)) return false;
      sahifa.binEphemeraItem(ephemeraId);
      if (selectedEphemeraId === ephemeraId) setSelectedEphemeraId(null);
      return true;
    },
    [sahifa, selectedEphemeraId]
  );
  const [sceneBinOpen, setSceneBinOpen] = useState(false);
  // نقرتان على عنصر: زر «إيداع في سلة المشهد» عند موضع النقر
  const [sceneBinOffer, setSceneBinOffer] = useState<
    { kind: 'book' | 'ephemera'; id: string; clientX: number; clientY: number } | null
  >(null);
  const confirmSceneBinOffer = useCallback(() => {
    const offer = sceneBinOffer;
    setSceneBinOffer(null);
    if (!offer) return;
    if (offer.kind === 'ephemera') {
      sahifa.binEphemeraItem(offer.id);
      if (selectedEphemeraId === offer.id) setSelectedEphemeraId(null);
      return;
    }
    sahifa.returnBookToLibrary(offer.id);
    if (stationBookId === offer.id) setStationBookId(null);
    if (focusedFlipTarget === offer.id) setFocusedFlipTarget('binder');
  }, [sceneBinOffer, sahifa, selectedEphemeraId, stationBookId, focusedFlipTarget]);
  const sceneBinItems = sahifa.state.ephemeraBin || [];

  const handleExportBook = useCallback(
    async (book: SahifaBook) => {
      if (exportingId) return;
      setExportingId(book.id);
      try {
        const res = await exportSingleLeatherBookZip(book);
        sahifa.showToast(`تم تصدير «${res.bookName}» بكوده وخاماته (${res.fileName})`);
      } catch {
        sahifa.showToast('تعذر تصدير حزمة الكتاب حالياً');
      } finally {
        setExportingId(null);
      }
    },
    [exportingId, sahifa]
  );

  const handleExportBinder = useCallback(async () => {
    if (exportingId || !activeBook) return;
    setExportingId('binder');
    try {
      const res = await exportBrownBinderZip(activeBook, selectedDate);
      sahifa.showToast(`تم تصدير «${res.bookName}» بكوده وخاماته (${res.fileName})`);
    } catch {
      sahifa.showToast('تعذر تصدير الدفتر البني حالياً');
    } finally {
      setExportingId(null);
    }
  }, [activeBook, exportingId, sahifa, selectedDate]);

  const handleSelectLighting = useCallback(
    (preset: StudioLightingPreset) => {
      const darkPreset = preset === 'evening' || preset === 'noir';
      sahifa.updatePreferences({
        lightingPreset: preset,
        theme: darkPreset ? 'dark' : 'light',
        lampOn: darkPreset ? true : sahifa.state.preferences.lampOn,
      });
    },
    [sahifa]
  );

  const handleSelectRenderQuality = useCallback(
    (mode: RenderQualityPreset) => {
      sahifa.updatePreferences({ renderQuality: mode });
      if (mode === 'edit') {
        sahifa.showToast('دقة التعديل — يمكنك الآن إنشاء الكتب وسحبها وترتيب المشهد بسرعة');
      } else {
        sahifa.showToast('دقة عالية — تم تثبيت الترتيب وتفعيل أعلى وضوح للاستخدام');
      }
    },
    [sahifa]
  );

  const handleSheetStatusChange = useCallback(
    (ev: SheetStatusEvent) => {
      setFocusedFlipTarget(ev.target);
      const bookName =
        ev.target === 'binder'
          ? 'الدفتر البني'
          : sahifa.state.books.find((b) => b.id === ev.target)?.name || 'الدفتر';
      setSheetStatus({ sheet: ev.sheet, total: ev.total, label: bookName });

      if (ev.target === 'binder') {
        if (ev.action === 'closed' || ev.action === 'finished') {
          setBinderFolded(true);
        } else if (ev.action === 'opened') {
          setBinderFolded(false);
        }
      }
      if (ev.action === 'finished') {
        sahifa.showToast(`انتهى دفتر «${bookName}» (${ev.total} ورقة) وتم إغلاقه`);
      }
    },
    [sahifa]
  );

  const handle3DInteract = useCallback(
    (meta: InteractiveMeta, _zone: ClickZone, _zoom?: boolean) => {
      if (meta.type === 'lamp') {
        const nextLamp = !sahifa.state.preferences.lampOn;
        sahifa.updatePreferences({ lampOn: nextLamp });
        return;
      }

      // دفتر التقويم مفتوح دائماً؛ ولا شيء هنا يعيد الكاميرا لنقطة محددة
      if (meta.type === 'calendar') {
        return;
      }

      if (meta.type === 'notebook') {
        setFocusedFlipTarget('binder');
        return;
      }

      if (meta.type === 'board') {
        setEditorialFocusTarget('board');
        focusCamera('board2d');
        return;
      }

      if (meta.type === 'wall_shelves') {
        return;
      }

      if (meta.type === 'book' && meta.bookId) {
        setActiveBookId(meta.bookId);
        setFocusedFlipTarget(meta.bookId);
      }
    },
    [focusCamera, sahifa]
  );

  const handleSelectBoardPage = useCallback(
    (page: number) => {
      sahifa.updatePreferences({ activeBoardPage: page });
      const labels = ['الأساسي', 'الخطط', 'الملاحظات', 'الإلهام', 'حرة'];
      const name = labels[page - 1] || `${page}`;
      sahifa.showToast(
        page === 1
          ? 'عادت اللوحة الأساسية الفلينية'
          : `نزلت لوحة ${page} (${name}) من الأعلى`
      );
    },
    [sahifa]
  );

  const handleJumpToWaraqBook = useCallback(
    (bookId: string) => {
      setActiveBookId(bookId);
      setFocusedFlipTarget(bookId);
      setEditorialFocusTarget(bookId);
      if (sahifa.state.deskBookIds.includes(bookId)) {
        focusCamera('deskLeft');
      } else {
        focusCamera('shelves');
      }
      const bk = sahifa.state.books.find((b) => b.id === bookId);
      if (bk) sahifa.showToast(`تم الانتقال إلى دفتر «${bk.name}»`);
    },
    [focusCamera, sahifa]
  );

  const handleJumpToWaraqFolioSection = useCallback(
    (sectionId?: string) => {
      if (sectionId) {
        sahifa.setPaperFolioSection(sectionId);
      }
      focusCamera('folio2d');
    },
    [focusCamera, sahifa]
  );

  const handleJumpToWaraqEphemera = useCallback(
    (itemId: string) => {
      const item = sahifa.state.ephemeraItems.find((e) => e.id === itemId);
      if (!item) return;
      handleSelectEphemera(item.id);
      if (item.hostType === 'board') {
        focusCamera('board');
      } else if (item.hostType === 'binder_cover' || item.hostType === 'binder_page') {
        focusCamera('notebook');
      } else if (item.hostType === 'book_cover' || item.hostType === 'book_page') {
        if (item.hostBookId) setActiveBookId(item.hostBookId);
        focusCamera('deskLeft');
      } else {
        focusCamera('overview');
      }
    },
    [focusCamera, handleSelectEphemera, sahifa.state.ephemeraItems]
  );

  const handleCreateLeatherJournal = useCallback(
    (input: {
      name: string;
      layout: JournalLayoutType;
      size: JournalSizeCode;
      skin: JournalLeatherSkin;
      coverMat: CoverMaterial;
      accent: PlanAccentColor;
    }) => {
      const title = input.name.trim() || `دفتر ${input.size}`;
      const created = sahifa.createBook({
        name: title,
        subtitle: `${input.size} · ١٠٠ ورقة`,
        startDate: todayIso,
        durationDays: 100,
        dailyHours: 1,
        recurrence: 'daily',
        sheetCount: 100,
        coverMaterial: input.coverMat,
        paperPattern: 'ruled',
        accentColor: input.accent,
        journalLayout: input.layout,
        journalSize: input.size,
        leatherSkin: input.skin,
        hashtags: [],
        activeOnCalendar: true,
        tasks: [],
      });
      setActiveBookId(created.id);
      setFocusedFlipTarget(created.id);
    },
    [sahifa, todayIso]
  );

  const surfaceClass = isNoir
    ? 'bg-[#0C0C0E]/96 text-[#DCD7C9] border-[#2A2C30]'
    : isEvening
      ? 'bg-[#171411]/94 text-[#F3EFE8] border-[#342D26]'
      : 'bg-[#26201C]/94 text-[#F6F1E9] border-[#443A32]';

  const noirShellRadius = isNoir ? 'rounded-[4px]' : 'rounded-2xl';
  const noirBtnRadius = isNoir ? 'rounded-[3px]' : 'rounded-xl';
  const noirAccentBg = isNoir
    ? 'bg-[#E56320] hover:bg-[#F0712E] text-[#0B0B0C]'
    : 'bg-[#C9A356] hover:bg-[#D7B265] text-[#1A140B]';
  const noirAccentText = isNoir ? 'text-[#E56320]' : 'text-[#D9B468]';

  return (
    <div
      dir="rtl"
      className={`relative h-screen w-screen overflow-hidden select-none ${
        isNoir ? 'bg-[#0B0B0C]' : 'bg-[#161310]'
      }`}
    >
      {/* FULL-VIEWPORT 3D SAHIFA STUDIO CANVAS */}
      <div className="absolute inset-0">
        {activeBook && (
          <Sahifa3DCanvas
            state={sahifa.state}
            activeBook={activeBook}
            viewYear={viewYear}
            viewMonth={viewMonth}
            selectedDate={selectedDate}
            cameraPreset={cameraPreset}
            cameraProximity={cameraProximity}
            cameraRequestNonce={cameraRequestNonce}
            folioOpen={folioOpen}
            binderFolded={binderFolded}
            stationBookId={stationBookId}
            pageFlipRequest={pageFlipRequest}
            lensFov={lensFov}
            editorialFocusTarget={editorialFocusTarget}
            selectedEphemeraId={selectedEphemeraId}
            lightStudioOpen={lightStudioOpen}
            canvasBridgeRef={canvasBridgeRef}
            onInteract={handle3DInteract}
            onHoverChange={setHoveredMeta}
            onStationBookChange={(id) => {
              setStationBookId(id);
              setFocusedFlipTarget(id ?? 'binder');
              setEditorialFocusTarget(id ?? 'binder');
            }}
            onSheetStatusChange={handleSheetStatusChange}
            onDeskBookDragChange={setDeskBookDrag}
            onDeskBookDropReturnCheck={handleDeskBookDropReturnCheck}
            onShelfBookDragStart={handleShelfBookDragStart}
            onEphemeraDropBinCheck={handleEphemeraDropBinCheck}
            onSelectEphemera={handleSelectEphemera}
            onUpdateEphemera={sahifa.updateEphemeraItem}
            onBringEphemeraToFront={sahifa.bringEphemeraToFront}
            onEphemeraScreensDetected={handleEphemeraScreensDetected}
            onSelectBoardPage={handleSelectBoardPage}
            onCloseLightStudio={() => setLightStudioOpen(false)}
            onBoard2DRectChange={setBoard2DRect}
            onCameraChange={setCameraReadout}
            onRequestSceneBin={setSceneBinOffer}
          />
        )}
      </div>

      {/* FRONT-VIEW 2D BOARD EDITING OVERLAY (controlled by LeftUsageSidebar on the left) */}
      {isBoardFrontEdit && (
        <Board2DEditOverlay
          boardRect={board2DRect}
          activeBoardPage={activeBoardPage}
          cards={sahifa.state.wallCards}
          threads={sahifa.state.wallThreads}
          strokes={sahifa.state.wallStrokes || []}
          isNoirTheme={isNoir}
          editorState={boardEditor}
          onUpdateEditorState={handleUpdateBoardEditor}
          selectedCardId={selectedBoardCardId}
          onSelectCardId={setSelectedBoardCardId}
          onSelectBoardPage={handleSelectBoardPage}
          onUpdateCard={sahifa.updateWallCard}
          onDeleteCard={sahifa.deleteWallCard}
          onToggleThread={sahifa.toggleWallThread}
          onAddStroke={sahifa.addWallStroke}
          onDeleteStroke={sahifa.deleteWallStroke}
          onUndoStroke={sahifa.undoWallStroke}
          onExit2DMode={() => {
            setCameraProximity(2);
            focusCamera('board');
            setDockOpen(true);
          }}
        />
      )}

      {/* DEAD-FLAT FRONTAL 2D PAPER FOLIO SPREAD OVERLAY */}
      {cameraPreset === 'folio2d' && (
        <PaperFolio2DOverlay
          folio={sahifa.state.paperFolio || createDefaultPaperFolioState()}
          onSelectSection={sahifa.setPaperFolioSection}
          onUpdateSection={sahifa.updatePaperFolioSection}
          onAddSheet={sahifa.addPaperFolioSheet}
          onUpdateSheet={sahifa.updatePaperFolioSheet}
          onDeleteSheet={sahifa.deletePaperFolioSheet}
          onResetFolio={sahifa.resetPaperFolio}
          onExit={() => {
            focusCamera('calendar');
            setDockOpen(true);
          }}
        />
      )}

      {/* NOIR DETECTIVE OPTICAL VIEWFINDER FRAME & SUBTLE 35MM FILM GRAIN OVERLAY */}
      {isNoir && !isBoardFrontEdit && cameraPreset !== 'folio2d' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 noir-viewfinder-vignette noir-scan-texture"
        >
          <span className="absolute top-3 right-3 w-4 h-4 border-t border-r border-[#DCD7C9]/30" />
          <span className="absolute top-3 left-3 w-4 h-4 border-t border-l border-[#DCD7C9]/30" />
          <span className="absolute bottom-3 right-3 w-4 h-4 border-b border-r border-[#DCD7C9]/30" />
          <span className="absolute bottom-3 left-3 w-4 h-4 border-b border-l border-[#DCD7C9]/30" />
        </div>
      )}

      {/* MINIMAL TOP BRAND + WARAQ FLOW + LIVE TOAST + BOOK RETURN DROP TARGET */}
      {!isBoardFrontEdit && cameraPreset !== 'folio2d' && (
        <header className="pointer-events-none fixed top-0 inset-x-0 z-20 p-3.5 sm:p-4 flex items-start justify-between gap-4">
          <div className="pointer-events-auto flex flex-col gap-1.5 items-start">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={`px-4 py-2 border shadow-sm font-display text-sm sm:text-base font-bold tracking-tight cursor-default whitespace-nowrap transition-colors ${noirShellRadius} ${surfaceClass} ${
                  isNoir
                    ? 'text-[#ECE7DC] hover:border-[#E56320]/65'
                    : 'text-[#F5E6CE]'
                }`}
              >
                صحيفة رقيم
              </button>

              <button
                type="button"
                onClick={() => {
                  setUsageSidebarSection(null);
                  setWaraqFlowOpen(true);
                }}
                className={`px-3.5 py-2 border shadow-sm font-display text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${noirShellRadius} ${surfaceClass} ${
                  isNoir
                    ? 'text-[#ECE7DC] hover:border-[#E56320]/70'
                    : 'text-[#F5E6CE] hover:border-[#C9A356]/70'
                }`}
                title="فتح نافذة ورق فلو لربط الأوراق والعناصر المضافة بالمشاريع"
              >
                <Workflow className={`w-3.5 h-3.5 shrink-0 ${noirAccentText}`} />
                <span>ورق فلو</span>
              </button>

              {(cameraPreset === 'calendar' || folioOpen) && (
                <button
                  type="button"
                  onClick={() => focusCamera('folio2d')}
                  className={`px-3 py-2 border shadow-sm font-display text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${noirShellRadius} ${noirAccentBg} border-transparent`}
                >
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>المنظور الأمامي لملف الورق</span>
                </button>
              )}
            </div>

            <AnimatePresence>
              {(sahifa.toast || hoveredMeta) && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className={`px-3 py-1.5 border text-xs font-medium shadow-xs ${noirBtnRadius} ${surfaceClass} ${
                    isNoir ? 'border-[#E56320]/45 text-[#ECE7DC]' : ''
                  }`}
                >
                  {sahifa.toast || hoveredMeta?.label}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* سلة الكتب: تظهر أثناء سحب دفتر من الطاولة */}
          <div className="pointer-events-auto pl-[68px] flex items-center gap-2 shrink-0">
            <AnimatePresence>
              {deskBookDrag.active && (
                <motion.div
                  ref={returnDropZoneRef}
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.14 }}
                  className={`px-4 py-2.5 border-2 border-dashed text-xs font-display font-bold shadow-lg flex items-center gap-2 transition-colors whitespace-nowrap ${noirShellRadius} ${
                    deskDragOverReturnZone
                      ? isNoir
                        ? 'bg-[#E56320] text-[#0B0B0C] border-[#F4EFE4]'
                        : 'bg-[#C9A356] text-[#1A140B] border-[#F8E7C2]'
                      : isNoir
                        ? 'bg-[#0C0C0E]/96 text-[#ECE7DC] border-[#E56320]'
                        : 'bg-[#26201C]/95 text-[#F5E6CE] border-[#C9A356]'
                  }`}
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>سلة المشهد · أفلت هنا لإخراجه من المشهد</span>
                </motion.div>
              )}
            </AnimatePresence>
            {!deskBookDrag.active && sceneBinItems.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSceneBinOpen((v) => !v)}
                  className={`px-3 py-2 text-xs font-display font-bold shadow-lg flex items-center gap-2 whitespace-nowrap ${noirShellRadius} ${
                    isNoir ? 'bg-[#0C0C0E]/96 text-[#ECE7DC]' : 'bg-[#26201C]/95 text-[#F5E6CE]'
                  }`}
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>سلة المشهد ({sceneBinItems.length})</span>
                </button>
                {sceneBinOpen && (
                  <div
                    className={`absolute top-full mt-2 right-0 w-64 max-h-72 overflow-y-auto p-2 shadow-xl flex flex-col gap-1 ${noirShellRadius} ${
                      isNoir ? 'bg-[#0C0C0E]/97 text-[#ECE7DC]' : 'bg-[#26201C]/97 text-[#F5E6CE]'
                    }`}
                  >
                    {sceneBinItems.map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs">
                        <span className="truncate">{it.label}</span>
                        <button
                          type="button"
                          onClick={() => {
                            sahifa.restoreEphemeraItem(it.id);
                            if (sceneBinItems.length <= 1) setSceneBinOpen(false);
                          }}
                          className={`shrink-0 px-2 py-1 font-bold ${noirShellRadius} ${
                            isNoir ? 'bg-[#E56320] text-[#0B0B0C]' : 'bg-[#C9A356] text-[#1A140B]'
                          }`}
                        >
                          إرجاع
                        </button>
                      </div>
                    ))}
                    <div className="px-2 pt-1 text-[10px] opacity-70">الدفاتر ترجع من نافذة «إضافة»</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>
      )}

      {/* LEFT SIDEBAR: USAGE TOOLS («الأدوات التي على اليسار تخص الاستخدام» — تراجع + مستطيل البيز الأساس + قلم أدوات التحرير) */}
      {cameraPreset !== 'folio2d' && (
        <LeftUsageSidebar
          openSection={usageSidebarSection}
          onSetOpenSection={setUsageSidebarSection}
          isNoir={isNoir}
          isEvening={isEvening}
          isBoardFrontEdit={isBoardFrontEdit}
          renderQuality={currentRenderQuality}
          activeBoardPage={activeBoardPage}
          pageStrokesCount={pageStrokesCount}
          boardEditor={boardEditor}
          onUpdateBoardEditor={handleUpdateBoardEditor}
          selectedBoardCard={selectedBoardCard}
          onUpdateBoardCard={sahifa.updateWallCard}
          onDeleteBoardCard={(cardId) => {
            sahifa.deleteWallCard(cardId);
            if (selectedBoardCardId === cardId) setSelectedBoardCardId(null);
          }}
          onAddBoardCard={handleAddBoardCard}
          onClearBoardStrokes={() => sahifa.clearWallStrokesForPage(activeBoardPage)}
          onExitBoard2D={() => {
            setCameraProximity(2);
            focusCamera('board');
            setDockOpen(true);
          }}
          onEnterBoard2D={() => focusCamera('board2d')}
          onUndo={handleGlobalUndo}
          deskBooks={deskBooks}
          libraryBooks={libraryBooks}
          activeBookId={activeBook?.id || activeBookId}
          folioOpen={folioOpen}
          binderFolded={binderFolded}
          sheetStatus={sheetStatus}
          ephemeraTargetHost={ephemeraTargetHost}
          magneticSnapEnabled={sahifa.state.preferences.magneticSnapEnabled}
          catalogPreviews={catalogPreviews}
          detectedScreenCounts={detectedScreenCounts}
          exportingId={exportingId}
          deskBookDragActive={deskBookDrag.active}
          deskDragOverReturnZone={deskDragOverReturnZone}
          panelDropRef={usagePanelDropRef}
          railButtonRef={usageRailBtnRef}
          onSelectEphemeraTargetHost={setEphemeraTargetHost}
          onToggleMagneticSnap={() =>
            sahifa.updatePreferences({
              magneticSnapEnabled: !sahifa.state.preferences.magneticSnapEnabled,
            })
          }
          onSelectRenderQuality={handleSelectRenderQuality}
          onPlaceBookOnDesk={(bookId) => {
            if (sahifa.placeBookOnDesk(bookId)) {
              setActiveBookId(bookId);
              setFocusedFlipTarget(bookId);
            }
          }}
          onReturnBookToLibrary={(bookId) => {
            sahifa.returnBookToLibrary(bookId);
            if (stationBookId === bookId) setStationBookId(null);
            if (focusedFlipTarget === bookId) setFocusedFlipTarget('binder');
          }}
          onStartLibraryBookDrag={startLibraryBookDrag}
          onCreateBook={handleCreateLeatherJournal}
          onExportBook={handleExportBook}
          onExportBinder={handleExportBinder}
          onFlipPage={triggerTargetPageFlip}
          onToggleBinderFold={() => setBinderFolded((v) => !v)}
          onToggleFolioOpen={() => setFolioOpen(true)}
          onOpenFolio2D={() => focusCamera('folio2d')}
          onOpenWaraqFlow={() => {
            setUsageSidebarSection(null);
            setWaraqFlowOpen(true);
          }}
          onQuickAddEphemera={handleQuickAddEphemera}
          onStartEphemeraDrag={startEphemeraCatalogDrag}
        />
      )}

      {/* FLOATING INSPECTOR FOR SELECTED 3D PHOTO / NOTE / PAPER / STICKER */}
      {selectedEphemeraItem && !lightStudioOpen && (
        <EphemeraInspector
          item={selectedEphemeraItem}
          books={sahifa.state.books}
          deskBooks={deskBooks}
          activeBookId={activeBook?.id || activeBookId}
          screenCount={
            detectedScreenCounts[selectedEphemeraItem.assetId] ??
            getDetectedScreenCount(selectedEphemeraItem.assetId)
          }
          currentBinderSheet={canvasBridgeRef.current?.getCurrentBinderSheet() ?? 1}
          getBookSheet={(bookId) =>
            canvasBridgeRef.current?.getBookCurrentSheet(bookId) ?? 1
          }
          isEvening={isEvening}
          isNoir={isNoir}
          onUpdate={(patch) =>
            sahifa.updateEphemeraItem(selectedEphemeraItem.id, patch)
          }
          onSetSlotPhoto={(slotIdx, dataUrl) =>
            sahifa.setEphemeraSlotPhoto(selectedEphemeraItem.id, slotIdx, dataUrl)
          }
          onDelete={() => {
            sahifa.deleteEphemeraItem(selectedEphemeraItem.id);
            setSelectedEphemeraId(null);
          }}
          onClose={() => setSelectedEphemeraId(null)}
          onNotify={sahifa.showToast}
        />
      )}

      {/* FLOATING DRAG GHOST WHEN DRAGGING A BOOK FROM LEFT USAGE SIDEBAR TO THE 3D DESK */}
      {libraryDrag && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2"
          style={{ left: libraryDrag.clientX, top: libraryDrag.clientY }}
        >
          <div
            className={`px-3 py-2 rounded-xl border shadow-2xl flex items-center gap-2.5 ${
              libraryDrag.overDesk && !deskIsFull
                ? 'bg-[#C9A356] text-[#1A140B] border-[#F9E9C6]'
                : 'bg-[#26201C] text-[#F5EFE6] border-[#C9A356]'
            }`}
          >
            <span
              className="w-4 h-6 rounded border border-white/30 shrink-0"
              style={{ backgroundColor: getBookSwatchColor(libraryDrag.book) }}
            />
            <div className="text-xs font-display font-bold whitespace-nowrap">
              {libraryDrag.book.name}
            </div>
            <span className="text-[10px] opacity-85 whitespace-nowrap">
              {deskIsFull
                ? 'الطاولة ممتلئة ٣/٣'
                : libraryDrag.overDesk
                  ? 'أفلت للوضع هنا'
                  : 'اسحب نحو الطاولة'}
            </span>
          </div>
        </div>
      )}

      {/* FLOATING DRAG GHOST WHEN DRAGGING STATIONERY / PHOTO / NOTE TO ANY 3D SURFACE */}
      {ephemeraDrag && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2"
          style={{ left: ephemeraDrag.clientX, top: ephemeraDrag.clientY }}
        >
          <div
            className={`px-3 py-2 rounded-xl border shadow-2xl flex items-center gap-2.5 ${
              ephemeraDrag.hit
                ? ephemeraDrag.hit.snapped
                  ? 'bg-[#C9A356] text-[#1A140B] border-[#FFF3D1]'
                  : 'bg-[#2E2620] text-[#F5EFE6] border-[#C9A356]'
                : 'bg-[#26201C] text-[#F5EFE6] border-[#66584C]'
            }`}
          >
            {catalogPreviews[ephemeraDrag.asset.id] && (
              <img
                src={catalogPreviews[ephemeraDrag.asset.id]}
                alt={ephemeraDrag.asset.label}
                className="w-7 h-7 rounded object-contain bg-black/20 shrink-0"
              />
            )}
            <div className="flex flex-col">
              <span className="text-xs font-display font-bold whitespace-nowrap">
                {ephemeraDrag.asset.label}
              </span>
              <span className="text-[10px] opacity-85 whitespace-nowrap">
                {formatHostHitLabel(ephemeraDrag.hit, sahifa.state.books)}
                {ephemeraDrag.hit?.snapped ? ' · محاذاة مغناطيسية' : ''}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* شريط تمرير ضبابي نحيف يحرّك الكاميرا يمينًا ويسارًا */}
      {cameraPreset !== 'folio2d' && !isBoardFrontEdit && cameraReadout && (
        <div
          dir="ltr"
          className="fixed inset-x-0 bottom-[92px] z-30 flex justify-center pointer-events-none"
        >
          <style>{`
            .cam-slide{-webkit-appearance:none;appearance:none;width:100%;height:14px;background:transparent;cursor:pointer;margin:0}
            .cam-slide::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:rgba(255,255,255,.16)}
            .cam-slide::-moz-range-track{height:4px;border-radius:4px;background:rgba(255,255,255,.16)}
            .cam-slide::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:10px;margin-top:-3px;border-radius:6px;background:rgba(255,255,255,.55);backdrop-filter:blur(6px)}
            .cam-slide::-moz-range-thumb{width:26px;height:10px;border:0;border-radius:6px;background:rgba(255,255,255,.55)}
          `}</style>
          <div className="pointer-events-auto w-[min(520px,60vw)] px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md">
            <input
              type="range"
              className="cam-slide"
              min={-4}
              max={4}
              step={0.01}
              value={Math.max(-4, Math.min(4, cameraReadout.pos[0]))}
              aria-label="تحريك الكاميرا يمينًا ويسارًا"
              onChange={(e) => {
                const x = parseFloat(e.target.value);
                const cur = cameraReadout.pos;
                canvasBridgeRef.current?.setCameraReadout({ pos: [x, cur[1], cur[2]] });
              }}
            />
          </div>
        </div>
      )}

      {/* إعدادات الكاميرا في الشريط الأيمن */}
      {cameraPreset !== 'folio2d' && !isBoardFrontEdit && cameraReadout && (
        <div className="fixed right-[15px] top-1/2 -translate-y-1/2 z-30 pointer-events-auto p-2 rounded-2xl bg-white/10 backdrop-blur-md text-[#F5E6CE] max-h-[calc(100vh-200px)] overflow-y-auto">
          <CameraReadoutBar
            vertical
            cam={cameraReadout}
            onSet={(patch) => canvasBridgeRef.current?.setCameraReadout(patch)}
            stations={cameraStations}
            onSaveStation={handleSaveCameraStation}
            onGoStation={(st) => canvasBridgeRef.current?.goToStation(st)}
            btnClass="rounded-[3px] bg-black/25 hover:bg-black/40 text-[#F5E6CE]"
          />
        </div>
      )}

      {/* BOTTOM BAR: SCENE CONTROLS ONLY («الأدوات التي تحت تخص المشهد») */}
      {cameraPreset !== 'folio2d' && (
        <BottomSceneBar
          activePreset={cameraPreset}
          proximity={cameraProximity}
          lensFov={lensFov}
          renderQuality={currentRenderQuality}
          lightingPreset={sahifa.state.preferences.lightingPreset}
          lampOn={sahifa.state.preferences.lampOn}
          deskWoodTone={sahifa.state.preferences.deskWoodTone}
          activeBoardPage={activeBoardPage}
          lightStudioOpen={lightStudioOpen}
          dockOpen={dockOpen}
          onSetDockOpen={setDockOpen}
          onZoom={handleCameraZoom}
          cameraReadout={cameraReadout}
          onSetCamera={(patch) => canvasBridgeRef.current?.setCameraReadout(patch)}
          cameraStations={cameraStations}
          onSaveCameraStation={handleSaveCameraStation}
          onGoCameraStation={(st) => canvasBridgeRef.current?.goToStation(st)}
          onSelectSceneZone={handleSelectQuickScene}
          onSelectCameraPreset={handleSelectScenePreset}
          onSelectProximity={handleSelectProximity}
          onSelectLens={handleSelectLens}
          onSelectRenderQuality={handleSelectRenderQuality}
          onSelectLighting={handleSelectLighting}
          onToggleLamp={() =>
            sahifa.updatePreferences({ lampOn: !sahifa.state.preferences.lampOn })
          }
          onToggleLightStudio={() =>
            setLightStudioOpen((prev) => {
              const next = !prev;
              if (next) setSelectedEphemeraId(null);
              return next;
            })
          }
          onSelectWoodTone={(tone) => sahifa.updatePreferences({ deskWoodTone: tone })}
          onSelectBoardPage={handleSelectBoardPage}
        />
      )}

      {/* «ورق فلو» — PAPER-TO-PROJECT & EVENT HIERARCHY FLOW WINDOW */}
      <WaraqFlowModal
        open={waraqFlowOpen}
        waraqFlow={sahifa.state.waraqFlow || createDefaultWaraqFlowState()}
        books={sahifa.state.books}
        ephemeraItems={sahifa.state.ephemeraItems}
        wallCards={sahifa.state.wallCards}
        paperFolio={sahifa.state.paperFolio || createDefaultPaperFolioState()}
        isNoir={isNoir}
        isEvening={isEvening}
        onClose={() => setWaraqFlowOpen(false)}
        onSelectProject={sahifa.setActiveWaraqProject}
        onCreateProject={sahifa.createWaraqProject}
        onUpdateProject={sahifa.updateWaraqProject}
        onDeleteProject={sahifa.deleteWaraqProject}
        onAddGroup={sahifa.addWaraqGroup}
        onUpdateGroup={sahifa.updateWaraqGroup}
        onDeleteGroup={sahifa.deleteWaraqGroup}
        onAddTask={sahifa.addWaraqTask}
        onToggleTask={sahifa.toggleWaraqTask}
        onDeleteTask={sahifa.deleteWaraqTask}
        onLinkItem={sahifa.linkItemToWaraqNode}
        onUnlinkItem={sahifa.unlinkItemFromWaraqNode}
        onJumpToBook={handleJumpToWaraqBook}
        onJumpToFolioSection={handleJumpToWaraqFolioSection}
        onJumpToWallBoard={() => focusCamera('board')}
        onJumpToEphemera={handleJumpToWaraqEphemera}
      />
      {sceneBinOffer && (
        <div className="fixed inset-0 z-[90]" onPointerDown={() => setSceneBinOffer(null)}>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={confirmSceneBinOffer}
            className={`absolute -translate-x-1/2 -translate-y-[130%] px-3 py-2 text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap cursor-pointer ${noirShellRadius} ${
              isNoir ? 'bg-[#0C0C0E]/96 text-[#ECE7DC]' : 'bg-[#26201C]/95 text-[#F5E6CE]'
            }`}
            style={{ left: sceneBinOffer.clientX, top: sceneBinOffer.clientY }}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            إيداع في سلة المشهد
          </button>
        </div>
      )}
      <SceneLoadingOverlay background={isNoir ? '#0B0B0C' : '#161310'} />
    </div>
  );
}
