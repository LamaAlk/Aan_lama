import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Edit3,
  GitBranchPlus,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  AyahFlowItem,
  AyahFlowNode,
  AyahFlowState,
  ReciterGroupPresetId,
} from '../types';
import { LibraryVerseItem } from '../data/libraryData';
import { SURAHS_META } from '../utils/quranData';
import { DuaRefsMark, VerseCheckMark } from './FlowMarks';
import FlowImageImport from './FlowImageImport';
import { ChevronDown, FolderOpen, ImagePlus } from 'lucide-react';
import { FlowGatheredStack, FlowPackedFile, FlowKind, FlowLayeredCard, SurahBookCover, greyCornerOf, GATHERED_H, PACKED_EDGE, PACKED_STEP, PACKED_TOP, PACKED_SHADOW, type GatheredCard } from './flow/FlowLayers';
import { mushafText, refsForDua, verifyVerse } from '../utils/flowVerify';
import { todayKey } from '../utils/flowProgress';
import { createHisnNode, HISN_NODE_ID, hisnSeeded, markHisnSeeded } from '../data/hisnPath';
import { AZKAR_SABAH_NODE_ID, azkarSabahNode, azkarSabahSeeded, markAzkarSabahSeeded } from '../data/azkarSabah';
import {
  ALL_FLOW_RECITERS,
  DISCIPLINED_RECITERS,
  FlowReciterSpec,
  REVERENT_RECITERS,
  computeAutoTreeLayout,
  getAyahAudioUrls,
  getBasmalahAudioUrls,
  getFlowReciterById,
  getRecitersForGroup,
} from '../data/reciterGroups';

/** Drag payload of a verse card dropped onto a flow group. */
export const VERSE_DRAG_MIME = 'application/x-raqim-verse';
export interface DraggedVerse {
  ayahEnd?: number;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  text: string;
}

/** The cards of a file, as its gathered drawing needs them. */
const gatheredCards = (node: AyahFlowNode): GatheredCard[] =>
  node.items.map((it) => {
      const meta = SURAHS_META.find((m) => m.number === it.surahNumber);
      const k: FlowKind =
        it.kind === 'note' ? 'note'
        : it.kind === 'dua' ? 'dua'
        : it.ayahNumber === 1 && meta && (it.ayahEnd ?? 1) === meta.versesCount ? 'surah'
        : it.ayahEnd != null && it.ayahEnd !== it.ayahNumber ? 'ayat'
        : 'ayah';
      return { kind: k, count: it.repetitions || 1, surahName: k === 'surah' && (it.ayahEnd ?? 1) > 15 ? it.surahName : undefined };
  });

export interface AyahFlowCanvasHandle {
  /** Adds a verse to a group (the last group when none is given). */
  addVerseToNode: (verse: DraggedVerse, nodeId?: string) => void;
  togglePlayFullFlow: () => void;
  stopPlayback: () => void;
  addGroupBranch: (parentId?: string) => void;
  /** Adds ready cards (text, imported, or from the saved azkar) to the last file — a new file when there is none. */
  addItems: (items: AyahFlowItem[], title?: string) => void;
  /** A new file with its title and cards, placed after the others and opened. */
  addFile: (title: string, items: AyahFlowItem[]) => void;
  /** Adds the ready «التحصين» path (if it isn't there already). */
  addHisnPath: () => void;
  autoArrange: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
}

interface AyahFlowCanvasProps {
  flowState: AyahFlowState;
  onChangeFlowState: (updater: (prev: AyahFlowState) => AyahFlowState) => void;
  libraryVerses: LibraryVerseItem[];
  isDark: boolean;
  showReciterSettings: boolean;
  onToggleReciterSettings?: () => void;
  onCloseReciterSettings: () => void;
  onPlaybackChange?: (isPlaying: boolean) => void;
  onOpenVerseInQuran?: (surahNumber: number, ayahNumber: number) => void;
}

interface QueueEntry {
  kind: 'basmalah' | 'ayah';
  nodeId: string;
  itemId: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  repIndex: number;
  totalReps: number;
  reciter: FlowReciterSpec;
}

interface ActivePlaybackInfo {
  scope: 'all' | 'group';
  scopeNodeId: string | null;
  entry: QueueEntry;
  queueIndex: number;
  queueLength: number;
}

interface AyahPickerTarget {
  mode: 'add-to-group' | 'edit-item';
  nodeId: string;
  itemId?: string;
}

const CARD_WIDTH = 360;
const COLUMN_FOOTPRINT_W = 432;
const MIN_ZOOM = 0.42;
const MAX_ZOOM = 1.45;
const QUICK_REP_PRESETS = [1, 3, 5, 7, 10, 21];

const AR_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
/** Group names are numbers: old automatic / sample names show as the group's number; a name you typed stays. */
const AUTO_GROUP_TITLE = /^([\u0660-\u0669\d]+|اسم المجموعة|مجموعة [\u0660-\u0669\d]+|مجموعة اليسر والانشراح|مجموعة الطمأنينة والتوكل)?$/;
function groupLabel(title: string | undefined, number: number): string {
  const t = (title || '').trim();
  return AUTO_GROUP_TITLE.test(t) ? toAr(number) : t;
}

function toAr(val: number | string): string {
  return String(val).replace(/\d/g, (d) => AR_INDIC[Number(d)] ?? d);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeAsciiDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function resolveLibraryVerse(verse: LibraryVerseItem): {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
} {
  if (verse.surahNumber && verse.ayahNumber) {
    const found = SURAHS_META.find((s) => s.number === verse.surahNumber);
    return {
      surahNumber: verse.surahNumber,
      ayahNumber: verse.ayahNumber,
      surahName: verse.surahName || found?.name || '',
    };
  }
  const cleanRef = normalizeAsciiDigits(verse.surahRef || '').trim();
  const numPair = cleanRef.match(/^(\d+)\s*[:\-]\s*(\d+)/);
  if (numPair) {
    const sNum = Math.max(1, Math.min(114, Number(numPair[1]) || 1));
    const aNum = Math.max(1, Number(numPair[2]) || 1);
    const found = SURAHS_META.find((s) => s.number === sNum);
    return {
      surahNumber: sNum,
      ayahNumber: aNum,
      surahName: verse.surahName || found?.name || '',
    };
  }
  const nameAndNum = cleanRef.replace(/^سورة\s+/, '').match(/^([^\d:]+?)[\s:]+(\d+)/);
  if (nameAndNum) {
    const nameCandidate = nameAndNum[1].trim();
    const aNum = Math.max(1, Number(nameAndNum[2]) || 1);
    const found = SURAHS_META.find(
      (s) =>
        s.name === nameCandidate ||
        nameCandidate.includes(s.name) ||
        s.name.includes(nameCandidate)
    );
    if (found) {
      return { surahNumber: found.number, ayahNumber: aNum, surahName: found.name };
    }
  }
  return {
    surahNumber: 94,
    ayahNumber: 5,
    surahName: verse.surahName || verse.surahRef || 'الشرح',
  };
}

/** Ornate Quranic Ayah bracket matching the mockup card aesthetic */
const FlowAyahBracket: React.FC<{ side: 'right' | 'left'; className?: string }> = ({
  side,
  className = 'w-4 h-7 shrink-0',
}) => (
  <svg
    viewBox="0 0 36 72"
    fill="none"
    className={className}
    style={side === 'left' ? { transform: 'scaleX(-1)' } : undefined}
    aria-hidden="true"
  >
    <path
      d="M11 8 C19 16, 23 24, 21 31 C28 33, 28 39, 21 41 C23 48, 19 56, 11 64 C16 55, 18 47, 17 40 C12 38, 12 34, 17 32 C18 25, 16 17, 11 8 Z"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinejoin="round"
    />
    <circle cx="23.5" cy="36" r="4.3" stroke="currentColor" strokeWidth="1.35" />
    <circle cx="23.5" cy="36" r="1.35" fill="currentColor" />
  </svg>
);

/** Decorative rosette ornament next to Surah name */
const FlowSurahRosette: React.FC<{ number: number; className?: string }> = ({
  number,
  className = 'w-4 h-4',
}) => (
  <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
    <svg viewBox="0 0 32 32" fill="none" className="w-full h-full" aria-hidden="true">
      <path
        d="M16 2.5 L19.2 5.6 L23.6 4.7 L24.8 9.1 L28.9 11.4 L27.3 16 L28.9 20.6 L24.8 22.9 L23.6 27.3 L19.2 26.4 L16 29.5 L12.8 26.4 L8.4 27.3 L7.2 22.9 L3.1 20.6 L4.7 16 L3.1 11.4 L7.2 9.1 L8.4 4.7 L12.8 5.6 Z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="6.8" stroke="currentColor" strokeWidth="1" opacity="0.55" />
    </svg>
    <span className="absolute inset-0 flex items-center justify-center text-[7px] font-quran font-bold leading-none pt-0.5">
      {toAr(number)}
    </span>
  </span>
);

/** Dual-person swap icon matching the reciter selector icon in the mockup */
const FlowReciterSwapIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="7.5" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M4.2 18.2c0-1.9 1.5-3.2 3.3-3.2s3.3 1.3 3.3 3.2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <circle cx="16.5" cy="6.8" r="2.2" fill="currentColor" />
    <path
      d="M13.2 12.8c0-1.9 1.5-3.2 3.3-3.2s3.3 1.3 3.3 3.2"
      fill="currentColor"
    />
    <path
      d="M7.6 7.4C8.9 5.3 11.2 4.5 13 5.2M12.2 3.8l1.2 1.6-1.9.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16.4 15.8c-1.3 2.1-3.6 2.9-5.4 2.2M11.8 19.4l-1.2-1.6 1.9-.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const AyahFlowCanvas = forwardRef<AyahFlowCanvasHandle, AyahFlowCanvasProps>(
  (
    {
      flowState,
      onChangeFlowState,
      libraryVerses,
      isDark,
      showReciterSettings,
      onToggleReciterSettings,
      onCloseReciterSettings,
      onPlaybackChange,
      onOpenVerseInQuran,
    },
    ref
  ) => {
    const { nodes, playback } = flowState;

    const viewportRef = useRef<HTMLDivElement | null>(null);
    const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [zoom, setZoom] = useState<number>(0.92);
    const hasCenteredRef = useRef(false);

    // Track real rendered heights for parent->child branching connectors
    const [nodeHeights, setNodeHeights] = useState<Record<string, number>>({});
    const nodeElemsRef = useRef<Map<string, HTMLDivElement>>(new Map());
    const resizeObserverRef = useRef<ResizeObserver | null>(null);

    // Drag state for panning canvas or dragging a group column
    const dragRef = useRef<
      | {
          type: 'pan';
          startClientX: number;
          startClientY: number;
          startPanX: number;
          startPanY: number;
        }
      | {
          type: 'node';
          nodeId: string;
          startClientX: number;
          startClientY: number;
          startNodeX: number;
          startNodeY: number;
        }
      | null
    >(null);
    const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
    const [isPanning, setIsPanning] = useState(false);

    // Inline group title editing
    const [editingTitleNodeId, setEditingTitleNodeId] = useState<string | null>(null);
    const [editingTitleDraft, setEditingTitleDraft] = useState('');

    // Open repetition quick-editor popover on a specific item's "7 X" badge
    const [openRepBadgeKey, setOpenRepBadgeKey] = useState<string | null>(null);

    // Continuous loop toggle per group (or global)
    const [loopedGroupIds, setLoopedGroupIds] = useState<Record<string, boolean>>({});
    const loopedGroupIdsRef = useRef<Record<string, boolean>>({});
    useEffect(() => {
      loopedGroupIdsRef.current = loopedGroupIds;
    }, [loopedGroupIds]);

    // Ayah picker modal state
    const [pickerTarget, setPickerTarget] = useState<AyahPickerTarget | null>(null);
    const [addingSurah,setAddingSurah]=useState(false);
    const [pickerTab, setPickerTab] = useState<'library' | 'quran' | 'import' | 'dua'>('import');
    // Lama: every file starts closed and opens when tapped («فتح»)
    const [opened,setOpened]=useState<Record<string,boolean>>({});
    // Lama: on a phone the files are packed one behind another (no pan / zoom); a tap opens one
    const [packed, setPacked] = useState(() => window.matchMedia('(max-width: 767px)').matches);
    useEffect(() => {
      const mq = window.matchMedia('(max-width: 767px)');
      const sync = () => setPacked(mq.matches);
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }, []);
    // The files slide behind one another as the list scrolls (a covered file steps back a little),
    // and they part around the finger; a tapped file rises while the others drop away.
    const stackFrame = useRef(0);
    const stackFinger = useRef<number | null>(null);
    const openingFile = useRef(false);
    const packedFiles = () => Array.from(viewportRef.current?.querySelectorAll('[data-packed-file]') || []) as HTMLElement[];
    const moveStack = () => {
      if (!packed || openingFile.current) return;
      cancelAnimationFrame(stackFrame.current);
      stackFrame.current = requestAnimationFrame(() => {
        const vp = viewportRef.current;
        if (!vp || openingFile.current) return;
        const box = vp.getBoundingClientRect().top - vp.scrollTop;
        const files = packedFiles();
        files.forEach((el, i) => {
          const next = files[i + 1];
          const gap = next ? next.offsetTop - el.offsetTop : PACKED_STEP;
          const covered = Math.min(1, Math.max(0, (PACKED_STEP - gap) / (PACKED_STEP - PACKED_EDGE)));
          const away = stackFinger.current == null ? 0 : 20 * Math.tanh((box + el.offsetTop - stackFinger.current + 20) / 55);
          const inner = el.firstElementChild as HTMLElement | null;
          if (inner) inner.style.transform = `translateY(${away.toFixed(1)}px) scale(${(1 - covered * 0.06).toFixed(4)})`;
        });
      });
    };
    const setStackFinger = (y: number | null) => {
      if (!packed) return;
      stackFinger.current = y;
      moveStack();
    };
    const openPackedFile = (id: string) => {
      if (openingFile.current) return;
      const vp = viewportRef.current;
      const show = () => {
        openingFile.current = false;
        stackFinger.current = null;
        setOpened({ [id]: true });
        requestAnimationFrame(() => { if (viewportRef.current) viewportRef.current.scrollTop = 0; });
      };
      if (!vp || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { show(); return; }
      openingFile.current = true;
      cancelAnimationFrame(stackFrame.current);
      const top = vp.getBoundingClientRect().top;
      packedFiles().forEach((el, i) => {
        const inner = el.firstElementChild as HTMLElement | null;
        if (!inner) return;
        const mine = el.dataset.packedFile === id;
        inner.style.transition = `transform 460ms cubic-bezier(.3,.9,.3,1) ${mine ? 0 : Math.min(i, 8) * 14}ms`;
        inner.style.transform = mine
          ? `translateY(${top + PACKED_TOP - el.getBoundingClientRect().top}px)`
          : `translateY(${vp.clientHeight + 80}px)`;
      });
      window.setTimeout(show, 480);
    };
    const anyFileOpen = packed && nodes.some((n) => opened[n.id]);
    // a file added, copied or deleted while one is open: back to the stack, where it can be seen
    const fileCount = useRef(nodes.length);
    useEffect(() => {
      if (packed && fileCount.current !== nodes.length) setOpened({});
      fileCount.current = nodes.length;
    }, [nodes.length, packed]);
    const [duaDraft,setDuaDraft]=useState('');
    const [pickerSearch, setPickerSearch] = useState('');
    const [pickerSurah, setPickerSurah] = useState<number>(94);
    const [pickerAyah, setPickerAyah] = useState<number>(5);
    const [pickerText, setPickerText] = useState<string>('');
    const [pickerReps, setPickerReps] = useState<number>(7);
    const [pickerLoadingText, setPickerLoadingText] = useState(false);

    // Sequential audio playback refs & state
    const audioRef = useRef<HTMLAudioElement | null>(null);
    // «ارتفاع الصوت» from the reciters' menu (the headphones), applied to the playing verse too
    const volumeRef = useRef(1);
    // a card counts as read today when its last repetition of its last verse has played
    const markDoneRef = useRef<(e: QueueEntry) => void>(() => undefined);
    volumeRef.current = flowState.playback?.volume ?? 1;
    useEffect(() => { if (audioRef.current) audioRef.current.volume = volumeRef.current; }, [flowState.playback?.volume]);
    const queueRef = useRef<QueueEntry[]>([]);
    const queueIdxRef = useRef<number>(0);
    const urlAttemptRef = useRef<number>(0);
    const currentUrlsRef = useRef<string[]>([]);
    const activeScopeRef = useRef<{ scope: 'all' | 'group'; scopeNodeId: string | null }>({
      scope: 'all',
      scopeNodeId: null,
    });
    const [activePlayback, setActivePlayback] = useState<ActivePlaybackInfo | null>(null);
    const [audioStatusNote, setAudioStatusNote] = useState<string | null>(null);

    const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const flashNotice = useCallback((msg: string) => {
      setAudioStatusNote(msg);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => setAudioStatusNote(null), 2200);
    }, []);

    // Close open "7 X" popover when clicking outside
    useEffect(() => {
      if (!openRepBadgeKey) return;
      const onDown = (e: PointerEvent) => {
        if (!(e.target as HTMLElement).closest('[data-rep-popover="true"]')) {
          setOpenRepBadgeKey(null);
        }
      };
      window.addEventListener('pointerdown', onDown);
      return () => window.removeEventListener('pointerdown', onDown);
    }, [openRepBadgeKey]);

    // ResizeObserver for exact SVG anchors on branched columns
    useEffect(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver((entries) => {
        setNodeHeights((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const entry of entries) {
            const id = (entry.target as HTMLElement).dataset.flowNodeId;
            if (!id) continue;
            const h = Math.round(entry.contentRect.height);
            if (h > 0 && next[id] !== h) {
              next[id] = h;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      });
      resizeObserverRef.current = ro;
      nodeElemsRef.current.forEach((el) => ro.observe(el));
      return () => {
        ro.disconnect();
        resizeObserverRef.current = null;
      };
    }, []);

    const registerNodeEl = useCallback((id: string, el: HTMLDivElement | null) => {
      const existing = nodeElemsRef.current.get(id);
      if (existing && existing !== el && resizeObserverRef.current) {
        resizeObserverRef.current.unobserve(existing);
      }
      if (el) {
        nodeElemsRef.current.set(id, el);
        resizeObserverRef.current?.observe(el);
        const h = Math.round(el.getBoundingClientRect().height);
        if (h > 0) {
          setNodeHeights((prev) => (prev[id] === h ? prev : { ...prev, [id]: h }));
        }
      } else {
        nodeElemsRef.current.delete(id);
      }
    }, []);

    const fitTreeToViewport = useCallback(
      (targetNodes: AyahFlowNode[] = nodes) => {
        const vp = viewportRef.current;
        if (!vp || targetNodes.length === 0) return;
        const rect = vp.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        targetNodes.forEach((n) => {
          const itemCount = Math.max(1, n.items.length);
          const estH =
            nodeHeights[n.id] ||
            104 + 46 + itemCount * 158 + Math.max(0, itemCount - 1) * 28 + 34 + 52;
          minX = Math.min(minX, n.x);
          maxX = Math.max(maxX, n.x + COLUMN_FOOTPRINT_W);
          minY = Math.min(minY, n.y);
          maxY = Math.max(maxY, n.y + estH);
        });

        const treeW = Math.max(COLUMN_FOOTPRINT_W, maxX - minX);
        const treeH = Math.max(360, maxY - minY);
        const padX = 84;
        const padY = 64;
        const fitZoom = Math.min(
          1,
          Math.max(
            MIN_ZOOM,
            Math.min((rect.width - padX) / treeW, (rect.height - padY) / treeH)
          )
        );
        const roundedZoom = Math.round(fitZoom * 100) / 100;
        const panX = Math.round((rect.width - treeW * roundedZoom) / 2 - minX * roundedZoom);
        const panY = Math.round(
          Math.max(24, (rect.height - treeH * roundedZoom) / 2 - minY * roundedZoom)
        );
        setZoom(roundedZoom);
        setPan({ x: panX, y: panY });
      },
      [nodeHeights, nodes]
    );

    useEffect(() => {
      if (!hasCenteredRef.current && nodes.length > 0) {
        hasCenteredRef.current = true;
        const id = requestAnimationFrame(() => fitTreeToViewport(nodes));
        return () => cancelAnimationFrame(id);
      }
    }, [fitTreeToViewport, nodes]);

    useEffect(() => {
      onPlaybackChange?.(activePlayback !== null);
    }, [activePlayback, onPlaybackChange]);

    const stopPlayback = useCallback(() => {
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      queueRef.current = [];
      queueIdxRef.current = 0;
      setActivePlayback(null);
    }, []);

    useEffect(() => {
      return () => {
        if (audioRef.current) {
          audioRef.current.onended = null;
          audioRef.current.onerror = null;
          audioRef.current.pause();
        }
        if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      };
    }, []);

    const activeGroupReciters = useMemo(
      () => getRecitersForGroup(playback.activeGroup, playback.favoriteReciterIds),
      [playback.activeGroup, playback.favoriteReciterIds]
    );

    const startReciterForPlayback = useMemo(() => {
      const inGroup = activeGroupReciters.find((r) => r.id === playback.selectedReciterId);
      return inGroup || activeGroupReciters[0] || getFlowReciterById(playback.selectedReciterId);
    }, [activeGroupReciters, playback.selectedReciterId]);

    const [knownDurations,setKnownDurations]=useState<Record<string,number>>({});
    const durationKey=(reciter:string,surah:number,ayah:number)=>reciter+':'+surah+':'+ayah;
    const estimate=useMemo(()=>{
      const pool=activeGroupReciters.length?activeGroupReciters:[startReciterForPlayback];
      const start=Math.max(0,pool.findIndex(r=>r.id===startReciterForPlayback.id));
      let seconds=0,unknown=0,step=0,parts=0;
      for(const node of nodes)for(const item of node.items){
        if(item.kind==='dua'||item.kind==='note')continue;
        const end=Math.max(item.ayahNumber,item.ayahEnd??item.ayahNumber);
        const count=end-item.ayahNumber+1;
        const wordCount=item.text.trim().split(/\s+/).filter(Boolean).length;
        const approx=wordCount?Math.max(2,wordCount*0.85/count):8;
        for(let rep=0;rep<Math.max(1,Math.min(999,item.repetitions||1));rep++){
          for(let ayah=item.ayahNumber;ayah<=end;ayah++){
            const reader=pool[(start+((playback.rotateReciterPerAyah||playback.rotateReciterPerRep)?step:0))%pool.length];
            const known=knownDurations[durationKey(reader.id,item.surahNumber,ayah)];
            seconds+=(known??approx)/(reader.playbackRate||1);
            if(known===undefined)unknown++;
            parts++;
            if(playback.rotateReciterPerAyah)step++;
          }
          if(!playback.rotateReciterPerAyah)step++;
        }
      }
      return {seconds:Math.round(seconds),unknown,parts};
    },[nodes,activeGroupReciters,startReciterForPlayback,playback.rotateReciterPerAyah,playback.rotateReciterPerRep,knownDurations]);
    const formatTotal=(n:number)=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');
    const playQueueAt = useCallback(
      (idx: number) => {
        const queue = queueRef.current;
        if (idx < 0 || idx >= queue.length) {
          // If loop mode is enabled for the active group, restart seamlessly skipping the opening Basmalah
          const scopeId = activeScopeRef.current.scopeNodeId;
          if (
            activeScopeRef.current.scope === 'group' &&
            scopeId &&
            loopedGroupIdsRef.current[scopeId] &&
            queue.length > 0
          ) {
            const restartIdx = queue[0]?.kind === 'basmalah' && queue.length > 1 ? 1 : 0;
            playQueueAt(restartIdx);
            return;
          }
          stopPlayback();
          return;
        }
        const entry = queue[idx];
        queueIdxRef.current = idx;
        urlAttemptRef.current = 0;
        const urls =
          entry.kind === 'basmalah'
            ? getBasmalahAudioUrls(entry.reciter)
            : getAyahAudioUrls(entry.surahNumber, entry.ayahNumber, entry.reciter);
        currentUrlsRef.current = urls;

        if (!audioRef.current) {
          audioRef.current = new Audio();
          audioRef.current.preload = 'auto';
        }
        const audio = audioRef.current;

        setActivePlayback({
          scope: activeScopeRef.current.scope,
          scopeNodeId: activeScopeRef.current.scopeNodeId,
          entry,
          queueIndex: idx,
          queueLength: queue.length,
        });

        const loadAttempt = (attempt: number) => {
          if (attempt >= currentUrlsRef.current.length) {
            playQueueAt(idx + 1);
            return;
          }
          urlAttemptRef.current = attempt;
          audio.onended = () => {
            if (entry.kind === 'ayah' && entry.repIndex + 1 >= entry.totalReps) markDoneRef.current(entry);
            playQueueAt(idx + 1);
          };
          audio.onerror = () => {
            loadAttempt(attempt + 1);
          };
          audio.onloadedmetadata=()=>{if(attempt===0&&Number.isFinite(audio.duration)&&audio.duration>0){const key=durationKey(entry.reciter.id,entry.surahNumber,entry.ayahNumber);setKnownDurations(old=>old[key]===audio.duration?old:{...old,[key]:audio.duration})}};
          audio.src = currentUrlsRef.current[attempt];
          audio.playbackRate = entry.reciter.playbackRate || 1;
          audio.volume = volumeRef.current;
          audio.play().catch(() => {
            loadAttempt(attempt + 1);
          });
        };

        loadAttempt(0);
      },
      [stopPlayback]
    );

    const startSequencePlayback = useCallback(
      (
        targetNodes: AyahFlowNode[],
        scope: 'all' | 'group',
        scopeNodeId: string | null,
        startFromItemId?: string
      ) => {
        const pool =
          activeGroupReciters.length > 0 ? activeGroupReciters : [startReciterForPlayback];
        const baseStartIdx = Math.max(
          0,
          pool.findIndex((r) => r.id === startReciterForPlayback.id)
        );

        const orderedPairs: Array<{ nodeId: string; item: AyahFlowItem }> = [];
        targetNodes.forEach((node) => {
          let include = !startFromItemId;
          node.items.forEach((item) => {
            if (startFromItemId && item.id === startFromItemId) {
              include = true;
            }
            // a dua is read, not recited: it has no audio
            if (include && item.kind !== 'dua' && item.kind !== 'note') {
              orderedPairs.push({ nodeId: node.id, item });
            }
          });
        });

        if (orderedPairs.length === 0) {
          flashNotice('لا توجد آيات في هذه المجموعة للتشغيل');
          return;
        }

        const queue: QueueEntry[] = [];
        const firstPair = orderedPairs[0];
        const firstIsBasmalah =
          (firstPair.item.surahNumber === 1 && firstPair.item.ayahNumber === 1) || firstPair.item.surahNumber===9;

        // Basmalah is recited ONCE at the very beginning of the sequence
        if (!firstIsBasmalah) {
          queue.push({
            kind: 'basmalah',
            nodeId: firstPair.nodeId,
            itemId: firstPair.item.id,
            surahNumber: 1,
            ayahNumber: 1,
            surahName: 'البسملة',
            repIndex: 1,
            totalReps: 1,
            reciter: pool[baseStartIdx],
          });
        }

        let rotationStep = 0;
        orderedPairs.forEach(({ nodeId, item }) => {
          const reps = Math.max(1, Math.min(999, item.repetitions || 1));
          // a run (e.g. الفاتحة ١–٧) is recited whole each time, by the same reciter
          const last = Math.max(item.ayahNumber, item.ayahEnd ?? item.ayahNumber);
          for (let rep = 1; rep <= reps; rep++) {
            for (let a = item.ayahNumber; a <= last; a++) {
              const reciter = playback.rotateReciterPerAyah || playback.rotateReciterPerRep ? pool[(baseStartIdx + rotationStep) % pool.length] : pool[baseStartIdx];
              queue.push({
                kind: 'ayah',
                nodeId,
                itemId: item.id,
                surahNumber: item.surahNumber,
                ayahNumber: a,
                surahName: item.surahName,
                repIndex: rep,
                totalReps: reps,
                reciter,
              });
              if(playback.rotateReciterPerAyah)rotationStep++;
            }
            if(!playback.rotateReciterPerAyah)rotationStep += 1;
          }
        });

        activeScopeRef.current = { scope, scopeNodeId };
        queueRef.current = queue;
        playQueueAt(0);
      },
      [
        activeGroupReciters,
        flashNotice,
        playQueueAt,
        playback.rotateReciterPerRep,
        playback.rotateReciterPerAyah,
        startReciterForPlayback,
      ]
    );

    const getOrderedFlowNodes = useCallback((): AyahFlowNode[] => {
      if (nodes.length === 0) return [];
      const nodeIds = new Set(nodes.map((n) => n.id));
      const roots = nodes
        .filter((n) => !n.parentId || !nodeIds.has(n.parentId))
        .sort((a, b) => a.x - b.x);
      const visited = new Set<string>();
      const ordered: AyahFlowNode[] = [];
      const visit = (n: AyahFlowNode) => {
        if (visited.has(n.id)) return;
        visited.add(n.id);
        ordered.push(n);
        const kids = nodes
          .filter((c) => c.parentId === n.id && c.id !== n.id)
          .sort((a, b) => a.x - b.x);
        kids.forEach(visit);
      };
      roots.forEach(visit);
      nodes.forEach((n) => {
        if (!visited.has(n.id)) ordered.push(n);
      });
      return ordered;
    }, [nodes]);

    const handleTogglePlayFullFlow = useCallback(() => {
      if (activePlayback && activePlayback.scope === 'all') {
        stopPlayback();
        return;
      }
      const ordered = getOrderedFlowNodes();
      startSequencePlayback(ordered, 'all', null);
    }, [activePlayback, getOrderedFlowNodes, startSequencePlayback, stopPlayback]);

    const handleTogglePlayGroup = useCallback(
      (node: AyahFlowNode, startItemId?: string) => {
        if (
          activePlayback &&
          activePlayback.scope === 'group' &&
          activePlayback.scopeNodeId === node.id &&
          (!startItemId || activePlayback.entry.itemId === startItemId)
        ) {
          stopPlayback();
          return;
        }
        startSequencePlayback([node], 'group', node.id, startItemId);
      },
      [activePlayback, startSequencePlayback, stopPlayback]
    );

    const handleAddGroupBranch = useCallback(
      (parentId?: string) => {
        onChangeFlowState((prev) => {
          const groupCount = prev.nodes.length;
          if (parentId) {
            const targetParent = prev.nodes.find((n) => n.id === parentId);
            if (targetParent) {
              const existingSiblings = prev.nodes.filter((n) => n.parentId === targetParent.id);
              const parentH = nodeHeights[targetParent.id] || 680;
              const offsetX =
                existingSiblings.length === 0
                  ? targetParent.x
                  : Math.max(...existingSiblings.map((s) => s.x)) + COLUMN_FOOTPRINT_W + 72;

              const newBranch: AyahFlowNode = {
                id: makeId('flow_grp'),
                kind: 'group',
                parentId: targetParent.id,
                title: toAr(prev.nodes.filter((n) => n.kind === 'group').length + 1),
                x: Math.round(offsetX),
                y: Math.round(targetParent.y + parentH + 84),
                items: [
                  {
                    id: makeId('fi'),
                    surahNumber: 94,
                    ayahNumber: 5,
                    surahName: 'الشرح',
                    text: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
                    repetitions: 7,
                  },
                ],
              };
              return { ...prev, nodes: [...prev.nodes, newBranch] };
            }
          }

          // Top-level side-by-side group column matching mockup
          const rightMostX =
            prev.nodes.length > 0
              ? Math.max(...prev.nodes.map((n) => n.x)) + COLUMN_FOOTPRINT_W + 72
              : 80;
          const topY = prev.nodes.length > 0 ? prev.nodes[0].y : 44;

          const newGroup: AyahFlowNode = {
            id: makeId('flow_grp'),
            kind: 'group',
            parentId: null,
            title: toAr(groupCount + 1),
            x: Math.round(rightMostX),
            y: Math.round(topY),
            items: [
              {
                id: makeId('fi'),
                surahNumber: 94,
                ayahNumber: 5,
                surahName: 'الشرح',
                text: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
                repetitions: 7,
              },
            ],
          };
          return { ...prev, nodes: [...prev.nodes, newGroup] };
        });
      },
      [nodeHeights, onChangeFlowState]
    );

    const handleDuplicateGroup = useCallback(
      (node: AyahFlowNode) => {
        onChangeFlowState((prev) => {
          const copyNode: AyahFlowNode = {
            ...node,
            id: makeId('flow_grp'),
            kind: 'group',
            title: `${node.title}`,
            x: Math.round(node.x + COLUMN_FOOTPRINT_W + 64),
            y: Math.round(node.y),
            items: node.items.map((it) => ({
              ...it,
              id: makeId('fi'),
            })),
          };
          return { ...prev, nodes: [...prev.nodes, copyNode] };
        });
      },
      [onChangeFlowState]
    );

    const handleDeleteGroup = useCallback(
      (node: AyahFlowNode) => {
        if (nodes.length <= 1) {
          flashNotice('تبقى مجموعة واحدة على الأقل في التدفق');
          return;
        }
        if (activePlayback?.entry.nodeId === node.id || activePlayback?.scopeNodeId === node.id) {
          stopPlayback();
        }
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes
            .filter((n) => n.id !== node.id)
            .map((n) => (n.parentId === node.id ? { ...n, parentId: node.parentId } : n)),
        }));
      },
      [activePlayback, flashNotice, nodes.length, onChangeFlowState, stopPlayback]
    );

    const handleAutoArrange = useCallback(() => {
      onChangeFlowState((prev) => {
        const arranged = computeAutoTreeLayout(prev.nodes);
        requestAnimationFrame(() => fitTreeToViewport(arranged));
        return { ...prev, nodes: arranged };
      });
    }, [fitTreeToViewport, onChangeFlowState]);

    const handleSetItemReps = useCallback(
      (nodeId: string, itemId: string, nextVal: number) => {
        const clamped = Math.max(1, Math.min(999, Math.round(nextVal || 1)));
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id !== nodeId
              ? n
              : {
                  ...n,
                  items: n.items.map((it) =>
                    it.id !== itemId ? it : { ...it, repetitions: clamped }
                  ),
                }
          ),
        }));
      },
      [onChangeFlowState]
    );

    const handleMoveItem = useCallback(
      (nodeId: string, itemIndex: number, dir: -1 | 1) => {
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== nodeId) return n;
            const targetIdx = itemIndex + dir;
            if (targetIdx < 0 || targetIdx >= n.items.length) return n;
            const nextItems = [...n.items];
            const [moved] = nextItems.splice(itemIndex, 1);
            nextItems.splice(targetIdx, 0, moved);
            return { ...n, items: nextItems };
          }),
        }));
      },
      [onChangeFlowState]
    );

    /** drag-to-reorder: move the card at `from` to `to` inside one file */
    const handleReorderItem = useCallback(
      (nodeId: string, from: number, to: number) => {
        if (from === to) return;
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== nodeId) return n;
            if (from < 0 || from >= n.items.length || to < 0 || to >= n.items.length) return n;
            const next = [...n.items];
            const [moved] = next.splice(from, 1);
            next.splice(to, 0, moved);
            return { ...n, items: next };
          }),
        }));
      },
      [onChangeFlowState]
    );
    const [cardDrag, setCardDrag] = useState<{ nodeId: string; from: number; over: number; active: boolean } | null>(null);
    const cardDragRef = useRef<{ nodeId: string; from: number; over: number; active: boolean; x: number; y: number; pid: number } | null>(null);
    const startCardDrag = useCallback((e: React.PointerEvent, nodeId: string, idx: number) => {
      const t = e.target as HTMLElement;
      if (e.button !== 0 || t.closest('button,input,textarea,a,[data-rep-popover],p,select')) return;
      e.stopPropagation();
      cardDragRef.current = { nodeId, from: idx, over: idx, active: false, x: e.clientX, y: e.clientY, pid: e.pointerId };
      const move = (ev: PointerEvent) => {
        const d = cardDragRef.current; if (!d || ev.pointerId !== d.pid) return;
        if (!d.active) {
          if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
          d.active = true;
        }
        ev.preventDefault();
        const el = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => (x as HTMLElement).dataset?.flowCard) as HTMLElement | undefined;
        if (el) {
          const [nid, i] = (el.dataset.flowCard as string).split('|');
          if (nid === d.nodeId) d.over = +i;
        }
        setCardDrag({ nodeId: d.nodeId, from: d.from, over: d.over, active: true });
      };
      const up = (ev: PointerEvent) => {
        const d = cardDragRef.current; if (!d || ev.pointerId !== d.pid) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (d.active) handleReorderItem(d.nodeId, d.from, d.over);
        cardDragRef.current = null;
        setCardDrag(null);
      };
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }, [handleReorderItem]);

    const handleDuplicateItem = useCallback(
      (nodeId: string, item: AyahFlowItem) => {
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== nodeId) return n;
            const idx = n.items.findIndex((x) => x.id === item.id);
            const clone: AyahFlowItem = { ...item, id: makeId('fi') };
            const nextItems = [...n.items];
            nextItems.splice(idx + 1, 0, clone);
            return { ...n, items: nextItems };
          }),
        }));
      },
      [onChangeFlowState]
    );

    const handleDeleteItem = useCallback(
      (nodeId: string, itemId: string) => {
        if (activePlayback?.entry.itemId === itemId) {
          stopPlayback();
        }
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id !== nodeId
              ? n
              : {
                  ...n,
                  items: n.items.filter((it) => it.id !== itemId),
                }
          ),
        }));
      },
      [activePlayback, onChangeFlowState, stopPlayback]
    );

    const commitTitleEdit = useCallback(() => {
      if (!editingTitleNodeId) return;
      const trimmed = editingTitleDraft.trim();
      if (trimmed) {
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === editingTitleNodeId ? { ...n, title: trimmed } : n
          ),
        }));
      }
      setEditingTitleNodeId(null);
    }, [editingTitleDraft, editingTitleNodeId, onChangeFlowState]);

    const addVerseToNode = (verse: DraggedVerse, nodeId?: string) => {
      const meta=SURAHS_META.find(m=>m.number===verse.surahNumber);
      const end=verse.ayahEnd??verse.ayahNumber;
      if(!meta||!Number.isInteger(verse.ayahNumber)||!Number.isInteger(end)||verse.ayahNumber<1||end<verse.ayahNumber||end>meta.versesCount)return;
      onChangeFlowState((prev) => {
        const target = nodeId || prev.nodes[prev.nodes.length - 1]?.id;
        if (!target) return prev;
        return {
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id !== target
              ? n
              : {
                  ...n,
                  items: [
                    ...n.items,
                    {
                      id: makeId('fi'),
                      surahNumber: verse.surahNumber,
                      ayahNumber: verse.ayahNumber,
                      surahName: meta.name,
                      ayahEnd: verse.ayahEnd,
                      text: verse.ayahEnd!==undefined?'':verse.text,
                      repetitions: verse.ayahEnd!==undefined?1:7,
                    },
                  ],
                }
          ),
        };
      });
    };
    const addItems = (items: AyahFlowItem[], title?: string) => {
      if (!items.length) return;
      let openId = '';
      onChangeFlowState((prev) => {
        const last = prev.nodes[prev.nodes.length - 1];
        if (!last) {
          const node: AyahFlowNode = { id: makeId('fn'), kind: 'group', parentId: null, title: title || 'ملف جديد', x: 80, y: 44, items };
          openId = node.id;
          return { ...prev, nodes: [node] };
        }
        openId = last.id;
        return { ...prev, nodes: prev.nodes.map((n) => (n.id === last.id ? { ...n, items: [...n.items, ...items] } : n)) };
      });
      if (openId) setOpened((prev) => ({ ...prev, [openId]: true }));
    };
    const addFile = (title: string, items: AyahFlowItem[]) => {
      if (!items.length) return;
      const id = makeId('fn');
      onChangeFlowState((prev) => {
        const x = prev.nodes.length ? Math.max(...prev.nodes.map((n) => n.x)) + COLUMN_FOOTPRINT_W + 72 : 80;
        const y = prev.nodes.length ? prev.nodes[0].y : 44;
        const node: AyahFlowNode = { id, kind: 'group', parentId: null, title: title.trim() || 'ملف جديد', x: Math.round(x), y: Math.round(y), items };
        return { ...prev, nodes: [...prev.nodes, node] };
      });
      setOpened((prev) => ({ ...prev, [id]: true }));
    };
    const [dropTargetNodeId, setDropTargetNodeId] = useState<string | null>(null);

    // ── checking: every verse that comes in (picked, dropped, imported, or a ready path) is matched against the
    // mushaf; one with no text yet is filled from the mushaf itself. A dua carries its sources if we know them.
    const patchItem = useCallback(
      (nodeId: string, itemId: string, patch: Partial<AyahFlowItem>) =>
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id !== nodeId ? n : { ...n, items: n.items.map((it) => (it.id !== itemId ? it : { ...it, ...patch })) }
          ),
        })),
      [onChangeFlowState]
    );
    markDoneRef.current = (e: QueueEntry) => {
      const item = flowState.nodes.find((n) => n.id === e.nodeId)?.items.find((it) => it.id === e.itemId);
      if (item && e.ayahNumber === (item.ayahEnd ?? item.ayahNumber)) patchItem(e.nodeId, e.itemId, { doneOn: todayKey() });
    };
    const checkingRef = useRef<Set<string>>(new Set());
    // the checks run on while the canvas is open (each fill changes the nodes, which must not stop the rest)
    const aliveRef = useRef(true);
    useEffect(() => {
      aliveRef.current = true;
      return () => {
        aliveRef.current = false;
      };
    }, []);
    useEffect(() => {
      const todo: Array<{ nodeId: string; item: AyahFlowItem }> = [];
      nodes.forEach((n) =>
        n.items.forEach((it) => {
          const key = `${it.id}|${it.surahNumber}:${it.ayahNumber}-${it.ayahEnd ?? ''}|${it.text.length}`;
          if (checkingRef.current.has(key)) return;
          if(it.kind==='note')return;
          if (it.kind === 'dua') {
            if (it.refs === undefined) {
              const refs = refsForDua(it.text);
              if (refs) {
                checkingRef.current.add(key);
                patchItem(n.id, it.id, { refs });
              }
            }
            return;
          }
          if (it.verified !== undefined && it.text) return;
          checkingRef.current.add(key);
          todo.push({ nodeId: n.id, item: it });
        })
      );
      if (!todo.length) return;
      void (async () => {
        for (const { nodeId, item } of todo) {
          if (!aliveRef.current) return;
          try {
            if (!item.text) {
              const text = await mushafText(item);
              if (text) patchItem(nodeId, item.id, { text, verified: true });
            } else {
              const { ok } = await verifyVerse(item);
              patchItem(nodeId, item.id, { verified: ok });
            }
          } catch {
            // the Quran couldn't be reached: it stays unchecked and is tried again next time
            checkingRef.current.forEach((k) => k.startsWith(`${item.id}|`) && checkingRef.current.delete(k));
          }
        }
      })();
    }, [nodes, patchItem]);

    const handleUseMushafText = useCallback(
      (nodeId: string, item: AyahFlowItem) => {
        void mushafText(item)
          .then((text) => text && patchItem(nodeId, item.id, { text, verified: true }))
          .catch(() => flashNotice('تعذّر الوصول إلى المصحف الآن'));
      },
      [flashNotice, patchItem]
    );

    // «التحصين»: put once into her flow by itself; the button brings it back (or shows it) any time
    const handleAddHisnPath = useCallback(() => {
      onChangeFlowState((prev) => {
        if (prev.nodes.some((n) => n.id === HISN_NODE_ID)) return prev;
        const x = prev.nodes.length ? Math.max(...prev.nodes.map((n) => n.x)) + COLUMN_FOOTPRINT_W + 72 : 80;
        const y = prev.nodes.length ? prev.nodes[0].y : 44;
        return { ...prev, nodes: [...prev.nodes, createHisnNode(Math.round(x), Math.round(y))] };
      });
      markHisnSeeded();
    }, [onChangeFlowState]);
    useEffect(() => {
      if (!hisnSeeded()) handleAddHisnPath();
    }, [handleAddHisnPath]);

    // «أذكار الصباح» (islambook.com/ar/azkr/1): added once as its own file
    useEffect(() => {
      if (azkarSabahSeeded()) return;
      onChangeFlowState((prev) => {
        if (prev.nodes.some((n) => n.id === AZKAR_SABAH_NODE_ID)) return prev;
        const x = prev.nodes.length ? Math.max(...prev.nodes.map((n) => n.x)) + COLUMN_FOOTPRINT_W + 72 : 80;
        const y = prev.nodes.length ? prev.nodes[0].y : 44;
        return { ...prev, nodes: [...prev.nodes, azkarSabahNode(Math.round(x), Math.round(y))] };
      });
      markAzkarSabahSeeded();
    }, [onChangeFlowState]);

    useImperativeHandle(
      ref,
      () => ({
        addVerseToNode,
        addItems,
        addFile,
        togglePlayFullFlow: handleTogglePlayFullFlow,
        stopPlayback,
        addGroupBranch: handleAddGroupBranch,
        addHisnPath: handleAddHisnPath,
        autoArrange: handleAutoArrange,
        zoomIn: () => setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + 0.12) * 100) / 100)),
        zoomOut: () => setZoom((z) => Math.max(MIN_ZOOM, Math.round((z - 0.12) * 100) / 100)),
        resetView: () => fitTreeToViewport(),
      }),
      [
        fitTreeToViewport,
        handleAddGroupBranch,
        handleAddHisnPath,
        handleAutoArrange,
        handleTogglePlayFullFlow,
        stopPlayback,
      ]
    );

    // Canvas pan & column drag handlers
    const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (packed || e.button !== 0) return;
      if ((e.target as HTMLElement).closest('[data-flow-node="true"]')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      setIsPanning(true);
    };

    const handleNodeDragStart = (e: React.PointerEvent<HTMLElement>, node: AyahFlowNode) => {
      if (packed || e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, input, textarea, select')) return;
      e.stopPropagation();
      viewportRef.current?.setPointerCapture(e.pointerId);
      dragRef.current = {
        type: 'node',
        nodeId: node.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startNodeX: node.x,
        startNodeY: node.y,
      };
      setDraggingNodeId(node.id);
    };

    const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (drag.type === 'pan') {
        setPan({
          x: Math.round(drag.startPanX + dx),
          y: Math.round(drag.startPanY + dy),
        });
      } else {
        const nextX = Math.round(drag.startNodeX + dx / zoom);
        const nextY = Math.round(drag.startNodeY + dy / zoom);
        onChangeFlowState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === drag.nodeId ? { ...n, x: nextX, y: nextY } : n
          ),
        }));
      }
    };

    const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current) return;
      if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
        viewportRef.current.releasePointerCapture(e.pointerId);
      }
      dragRef.current = null;
      setDraggingNodeId(null);
      setIsPanning(false);
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      if (packed) return;
      if ((e.target as HTMLElement).closest('[data-flow-scroll="true"]')) return;
      e.preventDefault();
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((prevZoom) => {
        const nextZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, Math.round((prevZoom + delta) * 100) / 100)
        );
        if (nextZoom === prevZoom) return prevZoom;
        const scaleRatio = nextZoom / prevZoom;
        setPan((prevPan) => ({
          x: Math.round(pointerX - (pointerX - prevPan.x) * scaleRatio),
          y: Math.round(pointerY - (pointerY - prevPan.y) * scaleRatio),
        }));
        return nextZoom;
      });
    };

    // Ayah Picker helpers
    const openAyahPicker = (target: AyahPickerTarget, seedItem?: AyahFlowItem) => {
      setPickerTarget(target);
      setPickerSearch('');
      setPickerTab(seedItem?'library':'import');
      setDuaDraft('');
      if (seedItem) {
        setPickerSurah(seedItem.surahNumber);
        setPickerAyah(seedItem.ayahNumber);
        setPickerText(seedItem.text);
        setPickerReps(seedItem.repetitions || 7);
      } else {
        setPickerSurah(94);
        setPickerAyah(5);
        setPickerText('');
        setPickerReps(7);
      }
    };

    const fetchQuranAyahText = useCallback(async (sNum: number, aNum: number) => {
      setPickerLoadingText(true);
      try {
        const res = await fetch(
          `https://api.alquran.cloud/v1/ayah/${sNum}:${aNum}/quran-uthmani`
        );
        if (res.ok) {
          const json = await res.json();
          const fetched: string | undefined = json?.data?.text;
          if (fetched) {
            setPickerText(fetched.trim());
          }
        }
      } catch {
        // Offline fallback — user can enter text manually
      } finally {
        setPickerLoadingText(false);
      }
    }, []);

    const selectedSurahMeta = useMemo(
      () => SURAHS_META.find((s) => s.number === pickerSurah) || SURAHS_META[0],
      [pickerSurah]
    );

    const filteredPickerVerses = useMemo(() => {
      const q = pickerSearch.trim().toLowerCase();
      if (!q) return libraryVerses;
      return libraryVerses.filter(
        (v) =>
          v.text.toLowerCase().includes(q) ||
          (v.surahRef || '').toLowerCase().includes(q) ||
          (v.surahName || '').toLowerCase().includes(q)
      );
    }, [libraryVerses, pickerSearch]);

    const applyPickedAyah = (payload: {
      surahNumber: number;
      ayahNumber: number;
      surahName: string;
      text: string;
      repetitions: number;
    }) => {
      if (!pickerTarget) return;
      const reps = Math.max(1, Math.min(999, payload.repetitions || 7));
      onChangeFlowState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== pickerTarget.nodeId) return n;
          if (pickerTarget.mode === 'edit-item' && pickerTarget.itemId) {
            return {
              ...n,
              items: n.items.map((it) =>
                it.id !== pickerTarget.itemId
                  ? it
                  : {
                      ...it,
                      surahNumber: payload.surahNumber,
                      ayahNumber: payload.ayahNumber,
                      surahName: payload.surahName,
                      text: payload.text,
                      repetitions: reps,
                      ayahEnd: undefined,
                      kind: 'ayah',
                      verified: undefined,
                    }
              ),
            };
          }
          return {
            ...n,
            items: [
              ...n.items,
              {
                id: makeId('fi'),
                surahNumber: payload.surahNumber,
                ayahNumber: payload.ayahNumber,
                surahName: payload.surahName,
                text: payload.text,
                repetitions: reps,
              },
            ],
          };
        }),
      }));
      setPickerTarget(null);
    };

    // Reciter Settings updaters
    const setReciterGroup = (group: ReciterGroupPresetId) => {
      onChangeFlowState((prev) => {
        const groupList = getRecitersForGroup(group, prev.playback.favoriteReciterIds);
        const keepCurrent = groupList.some((r) => r.id === prev.playback.selectedReciterId);
        return {
          ...prev,
          playback: {
            ...prev.playback,
            activeGroup: group,
            selectedReciterId: keepCurrent
              ? prev.playback.selectedReciterId
              : groupList[0]?.id || prev.playback.selectedReciterId,
          },
        };
      });
    };

    const setSelectedReciter = (reciterId: string) => {
      onChangeFlowState((prev) => ({
        ...prev,
        playback: {
          ...prev.playback,
          selectedReciterId: reciterId,
        },
      }));
    };

    const toggleRotateReciter = () => {
      onChangeFlowState((prev) => ({
        ...prev,
        playback: {
          ...prev.playback,
          rotateReciterPerRep: !prev.playback.rotateReciterPerRep,
          rotateReciterPerAyah: false,
        },
      }));
      flashNotice(
        playback.rotateReciterPerRep
          ? 'تلاوة بقارئ واحد ثابت'
          : 'تكرار كل مرة بقارئ مختلف من المجموعة'
      );
    };

    const toggleRotatePerAyah=()=>{onChangeFlowState(prev=>({...prev,playback:{...prev.playback,rotateReciterPerAyah:!prev.playback.rotateReciterPerAyah,rotateReciterPerRep:false}}));};
    const addWholeSurah=async()=>{
      if(!pickerTarget||addingSurah)return;
      const target=pickerTarget.nodeId,meta=selectedSurahMeta;
      setAddingSurah(true);
      try{
        const text=await mushafText({surahNumber:meta.number,ayahNumber:1,ayahEnd:meta.versesCount});
        if(!text.trim())throw Error('empty');
        const item:AyahFlowItem={id:makeId('fi'),surahNumber:meta.number,ayahNumber:1,ayahEnd:meta.versesCount,surahName:meta.name,text,repetitions:1,verified:true};
        onChangeFlowState(prev=>({...prev,nodes:prev.nodes.map(n=>n.id===target?{...n,items:[...n.items,item]}:n),playback:{...prev.playback,rotateReciterPerAyah:true,rotateReciterPerRep:false}}));
        setPickerTarget(null);flashNotice('أضيفت السورة كاملة بالتسلسل، كل آية بقارئ مختلف');
      }catch{flashNotice('تعذر جلب السورة كاملة. تلزم إعادة المحاولة.');}finally{setAddingSurah(false)}
    };
    const toggleGroupLoop = (nodeId: string) => {
      setLoopedGroupIds((prev) => {
        const nextVal = !prev[nodeId];
        flashNotice(nextVal ? 'تم تفعيل التكرار المستمر للمجموعة' : 'تم إيقاف التكرار المستمر');
        return { ...prev, [nodeId]: nextVal };
      });
    };

    const toggleFavoriteReciter = (reciterId: string) => {
      onChangeFlowState((prev) => {
        const exists = prev.playback.favoriteReciterIds.includes(reciterId);
        const nextFavs = exists
          ? prev.playback.favoriteReciterIds.filter((id) => id !== reciterId)
          : [...prev.playback.favoriteReciterIds, reciterId];
        return {
          ...prev,
          playback: {
            ...prev.playback,
            favoriteReciterIds: nextFavs,
          },
        };
      });
    };

    // Optional SVG Bézier connectors whenever a group branches off a parent group
    const connectors = useMemo(() => {
      const nodeMap = new Map<string, AyahFlowNode>(nodes.map((n) => [n.id, n]));
      const lines: Array<{
        id: string;
        d: string;
        isActive: boolean;
      }> = [];

      nodes.forEach((child) => {
        if (!child.parentId) return;
        const parent = nodeMap.get(child.parentId);
        if (!parent) return;

        const itemCount = Math.max(1, parent.items.length);
        const parentH =
          nodeHeights[parent.id] ||
          104 + 46 + itemCount * 158 + Math.max(0, itemCount - 1) * 28 + 34 + 52;

        const startX = parent.x + CARD_WIDTH / 2;
        const startY = parent.y + parentH;
        const endX = child.x + CARD_WIDTH / 2;
        const endY = child.y + 12;

        const midY=startY+(endY-startY)/2;
        const d = `M ${startX} ${startY} V ${midY} H ${endX} V ${endY}`;

        const isActive =
          activePlayback?.entry.nodeId === child.id ||
          activePlayback?.entry.nodeId === parent.id;

        lines.push({
          id: `${parent.id}_${child.id}`,
          d,
          isActive,
        });
      });

      return lines;
    }, [activePlayback, nodeHeights, nodes]);

    const activeGroupLabelAr =
      playback.activeGroup === 'disciplined'
        ? 'المنضبط (سريع)'
        : playback.activeGroup === 'reverent'
        ? 'الخاشع (بطيء)'
        : 'المفضلون';

    const favoriteIdSet = useMemo(
      () => new Set(playback.favoriteReciterIds),
      [playback.favoriteReciterIds]
    );

    return (
      <div
        className="raqim-flow-canvas relative w-full h-full overflow-hidden select-none bg-[#F5F3EC] dark:bg-[#141311] transition-colors"
        dir="rtl"
      >
        {/* Interactive Pannable / Zoomable Spatial Canvas */}
        <div
          ref={viewportRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onWheel={handleWheel}
          onScroll={moveStack}
          onTouchStart={(e) => setStackFinger(e.touches[0].clientY)}
          onTouchMove={(e) => setStackFinger(e.touches[0].clientY)}
          onTouchEnd={() => setStackFinger(null)}
          onTouchCancel={() => setStackFinger(null)}
          onMouseMove={(e) => setStackFinger(e.clientY)}
          onMouseLeave={() => setStackFinger(null)}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('[data-flow-node="true"]')) return;
            fitTreeToViewport();
          }}
          style={{ touchAction: packed ? 'pan-y' : 'none' }}
          className={`relative w-full h-full ${
            packed ? 'overflow-y-auto overflow-x-hidden' : isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Transformed World Plane */}
          <div
            style={packed ? { paddingBottom: 'max(7rem, calc(100dvh - 420px))' } : {
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className={packed ? 'flex flex-col items-center px-3 pt-28' : 'absolute top-0 left-0 will-change-transform'}
          >
            {/* Optional Branching Connectors between Parent & Child Group Columns */}
            <svg
              className="pointer-events-none absolute top-0 left-0 overflow-visible"
              width="1"
              height="1"
            >
              {!packed && connectors.map((c) => (
                <path
                  key={c.id}
                  d={c.d}
                  fill="none"
                  stroke={
                    c.isActive
                      ? isDark
                        ? '#C5A572'
                        : '#557BC0'
                      : isDark
                      ? '#557BC0'
                      : '#85A5DB'
                  }
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              ))}
            </svg>

            {/* Vertical Group Flow Columns */}
            {(packed ? getOrderedFlowNodes() : nodes).map((node, order) => {
              const groupNumber = nodes.filter((n) => n.kind === 'group').indexOf(node) + 1;
              const isDragging = draggingNodeId === node.id;
              const isNodePlaying = activePlayback?.entry.nodeId === node.id;
              const isGroupScopePlaying =
                activePlayback?.scope === 'group' && activePlayback.scopeNodeId === node.id;
              const isLooped = Boolean(loopedGroupIds[node.id]);

              if (packed && !opened[node.id]) {
                if (anyFileOpen) return null;
                return (
                  <div
                    key={node.id}
                    data-flow-node="true"
                    data-packed-file={node.id}
                    className="sticky w-full max-w-[360px] shrink-0 last:!mb-0 [&>*]:origin-top [&>*]:transition-transform [&>*]:duration-300 [&>*]:ease-out"
                    style={{ ['--rise' as string]: `${Math.min(order, 8) * 35}ms`, zIndex: order + 1, top: PACKED_TOP + Math.min(order, 6) * PACKED_EDGE, marginBottom: PACKED_STEP - GATHERED_H }}
                  >
                    <FlowPackedFile
                      name={groupLabel(node.title, groupNumber)}
                      cards={gatheredCards(node)}
                      isDark={isDark}
                      playing={isNodePlaying}
                      onOpen={() => openPackedFile(node.id)}
                    />
                  </div>
                );
              }

              return (
                <div
                  key={node.id}
                  data-flow-node="true"
                  data-flow-node-id={node.id}
                  ref={(el) => registerNodeEl(node.id, el)}
                  style={packed ? { width: '100%', maxWidth: CARD_WIDTH, zIndex: order + 1 } : {
                    width: CARD_WIDTH,
                    transform: `translate3d(${node.x}px, ${node.y}px, 0)`,
                  }}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes(VERSE_DRAG_MIME)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    if (dropTargetNodeId !== node.id) setDropTargetNodeId(node.id);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTargetNodeId(null);
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer.getData(VERSE_DRAG_MIME);
                    setDropTargetNodeId(null);
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      addVerseToNode(JSON.parse(raw) as DraggedVerse, node.id);
                    } catch {
                      // ignore bad payloads
                    }
                  }}
                  className={`group/col flex flex-col items-center rounded-2xl transition-shadow ${
                    packed ? 'relative shrink-0 mb-4' : `absolute top-0 left-0 ${isDragging ? 'z-30' : 'z-10'}`
                  } ${dropTargetNodeId === node.id ? 'ring-2 ring-[#964112] dark:ring-[#C5A572] ring-offset-4 ring-offset-transparent' : ''}`}
                >
                  {/* ======================================================= */}
                  {/* Aan_lama — layered file cards (1 · 1.5 · 2), then the  */}
                  {/* group gathered under frosted glass (5 · 6).            */}
                  {/* ======================================================= */}
                  {opened[node.id]&&<>
                  {node.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openAyahPicker({ mode: 'add-to-group', nodeId: node.id })}
                      className="w-full py-8 rounded-[14px] bg-[#FFFFFF] dark:bg-[#1D1B18] border border-dashed border-[#BDBDBD] dark:border-[#34302A] text-xs font-alexandria text-[#7D7972] dark:text-[#A69E91] hover:border-[#85A5DB] hover:text-[#4B79C8] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة أول بطاقة — آية أو سورة أو دعاء أو ملاحظة، أو صورة تُحوَّل إلى نص</span>
                    </button>
                  ) : (
                    node.items.map((item, idx) => {
                      const isItemPlaying =
                        activePlayback?.entry.nodeId === node.id &&
                        activePlayback?.entry.itemId === item.id;
                      const isAyahPlayingHere =
                        isItemPlaying && activePlayback?.entry.kind === 'ayah';
                      const repKey = `${node.id}__${item.id}`;
                      const isRepOpen = openRepBadgeKey === repKey;
                      const isDua = item.kind === 'dua';
                      const isNote=item.kind==='note';
                      const isWritten=isDua||isNote;
                      const isWholeSurah=!isWritten&&item.ayahNumber===1&&(item.ayahEnd??1)===SURAHS_META.find(m=>m.number===item.surahNumber)?.versesCount;
                      const isCover=isWholeSurah&&(item.ayahEnd??1)>15;
                      const isRun = !isWritten && item.ayahEnd != null && item.ayahEnd !== item.ayahNumber;
                      const cardKind: FlowKind = isNote ? 'note' : isDua ? 'dua' : isWholeSurah ? 'surah' : isRun ? 'ayat' : 'ayah';

                      const controls = (
                        <div dir="ltr" className={'flex items-center gap-2.5 '+(isWritten?'hidden':'')}>
                          <button
                            type="button"
                            onClick={toggleRotatePerAyah}
                            aria-pressed={!!playback.rotateReciterPerAyah}
                            title={playback.rotateReciterPerAyah ? 'قارئ مختلف لكل آية (للذاكرة الصوتية): مفعّل' : 'قارئ مختلف لكل آية — يدعم الذاكرة الصوتية'}
                            aria-label="قارئ مختلف لكل آية"
                            className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                              playback.rotateReciterPerAyah ? 'text-[#4B79C8] dark:text-[#8BB0EC]' : 'text-[#242320] dark:text-[#E5DFD3] hover:text-[#4B79C8]'
                            }`}
                          >
                            <FlowReciterSwapIcon className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={toggleRotateReciter}
                            aria-pressed={!!playback.rotateReciterPerRep}
                            title={playback.rotateReciterPerRep ? 'كل تكرار بقارئ مختلف: مفعّل' : 'تكرار التشغيل مع قارئ مختلف كل مرة'}
                            aria-label="كل تكرار بقارئ مختلف"
                            className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                              playback.rotateReciterPerRep ? 'text-[#4B79C8] dark:text-[#8BB0EC]' : 'text-[#242320] dark:text-[#E5DFD3] hover:text-[#4B79C8]'
                            }`}
                          >
                            <Shuffle className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleGroupLoop(node.id)}
                            aria-pressed={isLooped}
                            title={isLooped ? 'إيقاف التكرار المستمر' : 'تكرار مستمر'}
                            aria-label="تكرار مستمر"
                            className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                              isLooped ? 'text-[#4B79C8] dark:text-[#8BB0EC]' : 'text-[#242320] dark:text-[#E5DFD3] hover:text-[#4B79C8]'
                            }`}
                          >
                            <Repeat className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => (isItemPlaying ? stopPlayback() : handleTogglePlayGroup(node, item.id))}
                            title={isItemPlaying ? 'إيقاف' : 'تشغيل من هذه البطاقة'}
                            aria-label={isItemPlaying ? 'إيقاف' : 'تشغيل'}
                            className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                              isItemPlaying ? 'text-[#4B79C8] dark:text-[#8BB0EC]' : 'text-[#1A1917] dark:text-[#F3EFE7] hover:text-[#4B79C8]'
                            }`}
                          >
                            {isItemPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                          </button>
                        </div>
                      );

                      const doneToday = item.doneOn === todayKey();
                      const editActions = (
                        <div className="flex items-center justify-end gap-0.5 opacity-60 group-hover/card:opacity-100 transition-opacity">
                          <button type="button" onClick={() => patchItem(node.id, item.id, { doneOn: doneToday ? undefined : todayKey() })}
                            title={doneToday ? 'قُرئت اليوم — الضغط للتراجع' : 'تمت القراءة'} aria-pressed={doneToday}
                            className={`h-5 px-1 rounded flex items-center justify-center gap-0.5 text-[10px] cursor-pointer ${doneToday ? 'text-[#165645] dark:text-[#7FB99F]' : 'text-[#8A857C] hover:text-[#161513] dark:hover:text-[#F3EFE7]'}`}>
                            <Check className="w-2.5 h-2.5" />{doneToday && 'تمت'}
                          </button>
                          {node.items.length > 1 && idx > 0 && (
                            <button type="button" onClick={() => handleMoveItem(node.id, idx, -1)} title="تحريك للأعلى" className="w-5 h-5 rounded flex items-center justify-center text-[#8A857C] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer">
                              <ArrowUp className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {node.items.length > 1 && idx < node.items.length - 1 && (
                            <button type="button" onClick={() => handleMoveItem(node.id, idx, 1)} title="تحريك للأسفل" className="w-5 h-5 rounded flex items-center justify-center text-[#8A857C] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer">
                              <ArrowDown className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {!isWritten && (
                            <button type="button" onClick={() => openAyahPicker({ mode: 'edit-item', nodeId: node.id, itemId: item.id }, item)} title="تعديل الآية" className="w-5 h-5 rounded flex items-center justify-center text-[#8A857C] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer">
                              <Edit3 className="w-2.5 h-2.5" />
                            </button>
                          )}
                          <button type="button" onClick={() => handleDuplicateItem(node.id, item)} title="تكرار البطاقة" className="w-5 h-5 rounded flex items-center justify-center text-[#8A857C] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer">
                            <Copy className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );

                      const repPopover = isRepOpen ? (
                        <div
                          dir="rtl"
                          data-rep-popover="true"
                          className="absolute top-[55px] right-[8px] w-[176px] rounded-xl bg-[#FFFFFF] dark:bg-[#1E1C19] border border-[#E5E1D8] dark:border-[#302D28] shadow-xl p-2.5 space-y-2 z-50"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10.5px] font-alexandria font-bold text-[#4A4742] dark:text-[#CFC8BA]">عدد التكرار</span>
                            <div dir="ltr" className="inline-flex items-center rounded-md border border-[#E5E1D8] dark:border-[#34302A] bg-[#FAF9F6] dark:bg-[#161513]">
                              <button type="button" onClick={() => handleSetItemReps(node.id, item.id, (item.repetitions || 1) - 1)} className="w-6 h-6 flex items-center justify-center text-[#5F5B54] dark:text-[#B8B0A2] hover:text-[#161513] cursor-pointer">
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="min-w-[26px] text-center text-xs font-mono font-bold tabular-nums text-[#1A1917] dark:text-[#F3EFE7]">{item.repetitions}</span>
                              <button type="button" onClick={() => handleSetItemReps(node.id, item.id, (item.repetitions || 1) + 1)} className="w-6 h-6 flex items-center justify-center text-[#5F5B54] dark:text-[#B8B0A2] hover:text-[#161513] cursor-pointer">
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div dir="ltr" className="grid grid-cols-3 gap-1">
                            {QUICK_REP_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => { handleSetItemReps(node.id, item.id, preset); setOpenRepBadgeKey(null); }}
                                className={`h-6 rounded-md text-[11px] font-sans font-semibold tabular-nums transition-colors cursor-pointer ${
                                  item.repetitions === preset ? 'bg-[#171717] text-[#FFFFFF]' : 'bg-[#F5F3EC] dark:bg-[#272420] text-[#4A4742] dark:text-[#CFC8BA] hover:bg-[#E8E4DA] dark:hover:bg-[#322E29]'
                                }`}
                              >
                                X {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null;

                      return (
                        <React.Fragment key={item.id}>
                          {idx > 0 && (
                            <div className={`w-[2px] h-[26px] transition-colors ${isItemPlaying ? 'bg-[#5B85CF] dark:bg-[#7CA0DE]' : 'bg-[#3A3A3A] dark:bg-[#8C857A]'}`} />
                          )}
                          <div
                            data-flow-card={`${node.id}|${idx}`}
                            data-out={packed ? 'true' : undefined}
                            onPointerDown={(e) => startCardDrag(e, node.id, idx)}
                            style={{ touchAction: cardDrag ? 'none' : undefined }}
                            className={`group/card relative w-full raqim-flow-card cursor-grab active:cursor-grabbing transition-opacity ${
                              cardDrag && cardDrag.nodeId === node.id && cardDrag.from === idx ? 'opacity-40' : ''
                            }`}
                          >
                            {cardDrag && cardDrag.nodeId === node.id && cardDrag.over === idx && cardDrag.from !== idx && (
                              <div className={`absolute inset-x-2 ${cardDrag.from < idx ? '-bottom-[15px]' : '-top-[15px]'} h-[3px] rounded-full bg-[#5B85CF] z-30 pointer-events-none`} />
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(node.id, item.id)}
                              title="حذف البطاقة"
                              aria-label="حذف البطاقة"
                              style={greyCornerOf()}
                              className="absolute z-40 w-4 h-4 rounded-full text-[#6E6E6E] dark:text-[#B8B0A2] hover:bg-[#D3D0CA] hover:text-[#2B2B2B] flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <FlowLayeredCard
                              kind={cardKind}
                              isDark={isDark}
                              playing={isItemPlaying}
                              count={isAyahPlayingHere && activePlayback ? `${activePlayback.entry.repIndex}/${activePlayback.entry.totalReps}` : item.repetitions || 1}
                              countActive={isAyahPlayingHere}
                              onCountClick={() => setOpenRepBadgeKey((cur) => (cur === repKey ? null : repKey))}
                              countPopover={repPopover}
                            >
                              {isCover ? (
                                /* long surah: her book with the surah's name, and the playback buttons */
                                <div dir="ltr" className="flex items-center justify-between gap-3 py-1">
                                  <SurahBookCover name={item.surahName} onClick={() => onOpenVerseInQuran?.(item.surahNumber, 1)} />
                                  <div className="flex-1 flex flex-col items-end gap-2">
                                    {editActions}
                                    {controls}
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div dir="ltr" className="flex items-center justify-between gap-2 min-h-[18px]">
                                    <span className="text-[13px] font-sans tabular-nums text-[#C6C3BD] dark:text-[#66615A] leading-none min-w-[20px] text-left">{idx + 1}</span>
                                    {editActions}
                                  </div>
                                  <div dir="rtl" className="my-2 flex items-center justify-center gap-2 px-1">
                                    {!isWritten && <FlowAyahBracket side="right" className="w-4 h-7 text-[#2A2825]/80 dark:text-[#E8E2D6]/80 shrink-0" />}
                                    {isWritten ? (
                                      <div className="flex flex-col items-center">
                                      <p className={`font-alexandria text-[14px] leading-[2] text-center text-[#1B1A18] dark:text-[#F3EFE7] select-text ${isNote ? 'text-[13px] text-[#4A4742] dark:text-[#CFC8BA]' : ''}`}>
                                        {isNote ? item.text : `«${item.text}»`}
                                      </p>
                                      {item.virtue ? (
                                        <p className="mt-1 font-alexandria text-[11px] leading-[1.9] text-center text-[#8A857C] dark:text-[#8C857A]">{item.virtue}</p>
                                      ) : null}
                                      </div>
                                    ) : item.text ? (
                                      <p className={`font-quran text-[19px] leading-[2.2] text-center text-[#1B1A18] dark:text-[#F3EFE7] select-text ${isRun || isWholeSurah ? 'max-h-[232px] overflow-y-auto pe-1' : ''}`}>
                                        {item.text}
                                      </p>
                                    ) : (
                                      <p className="font-alexandria text-[11.5px] text-center text-[#8A857C] py-3">يُجلب النص من المصحف…</p>
                                    )}
                                    {!isWritten && <FlowAyahBracket side="left" className="w-4 h-7 text-[#2A2825]/80 dark:text-[#E8E2D6]/80 shrink-0" />}
                                  </div>
                                  {!isWritten && item.virtue ? (
                                    <p dir="rtl" className="-mt-1 mb-1 font-alexandria text-[11px] leading-[1.9] text-center text-[#8A857C] dark:text-[#8C857A]">{item.virtue}</p>
                                  ) : null}
                                  <div dir="ltr" className="flex items-center justify-between gap-2 pt-0.5 min-h-[20px]">
                                    {isWritten ? (
                                      isNote ? <span /> : <DuaRefsMark refs={item.refs} text={item.text} onChange={refs=>patchItem(node.id,item.id,{refs})}/>
                                    ) : (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => openAyahPicker({ mode: 'edit-item', nodeId: node.id, itemId: item.id }, item)}
                                          title="تعديل السورة والآية"
                                          className="inline-flex items-center gap-1.5 text-[#4A4742] dark:text-[#BDB6A8] hover:text-[#161513] dark:hover:text-[#F3EFE7] transition-colors cursor-pointer"
                                        >
                                          <FlowSurahRosette number={item.ayahNumber} className="w-4 h-4 text-[#4A4742] dark:text-[#BDB6A8]" />
                                          <span dir="rtl" className="font-quran text-[12px] leading-none">
                                            {item.surahName}{isRun ? ` ${toAr(item.ayahNumber)}–${toAr(item.ayahEnd as number)}` : ''}
                                          </span>
                                        </button>
                                        {onOpenVerseInQuran && (
                                          <button
                                            type="button"
                                            onClick={() => onOpenVerseInQuran(item.surahNumber, item.ayahNumber)}
                                            title={`فتح سورة ${item.surahName} آية ${item.ayahNumber} في المصحف`}
                                            aria-label={`فتح في المصحف — ${item.surahName}`}
                                            className="w-5 h-5 rounded flex items-center justify-center text-[#8B6F47] dark:text-[#C5A572] hover:bg-[#EFECE5] dark:hover:bg-[#2A2620] transition-colors cursor-pointer"
                                          >
                                            <BookOpen className="w-3 h-3" />
                                          </button>
                                        )}
                                        <VerseCheckMark verified={item.verified} onUseMushaf={() => handleUseMushafText(node.id, item)} />
                                      </div>
                                    )}
                                    {controls}
                                  </div>
                                </>
                              )}
                            </FlowLayeredCard>
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}

                  {/* stem into the gathered group */}
                  <div className={`${packed ? 'hidden ' : ''}w-[2px] h-[30px] transition-colors ${isGroupScopePlaying ? 'bg-[#5B85CF] dark:bg-[#7CA0DE]' : 'bg-[#3A3A3A] dark:bg-[#8C857A]'}`} />
                  </>}

                  {/* ======================================================= */}
                  {/* The cards gathered: dark folder (5) + frosted glass (6) */}
                  {/* ======================================================= */}
                  <div className={`w-full ${packed ? 'order-first mb-3' : ''}`} style={packed ? { filter: PACKED_SHADOW } : undefined}>
                  <FlowGatheredStack
                    isDark={isDark}
                    active={isNodePlaying || isDragging}
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).closest('button,input')) return;
                      handleNodeDragStart(e, node);
                    }}
                    cards={gatheredCards(node)}
                  >
                    {/* group actions */}
                    <div dir="ltr" className="absolute top-2 left-3 right-3 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => openAyahPicker({ mode: 'add-to-group', nodeId: node.id })}
                        title="إضافة بطاقة أو استيراد صورة"
                        aria-label="إضافة بطاقة إلى المجموعة"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#2B2B2B] dark:text-[#EDE7DB] hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Plus className="w-4 h-4 stroke-[2.2]" />
                      </button>
                      <div className="flex items-center gap-0.5 opacity-70 hover:opacity-100 transition-opacity">
                        <button type="button" onClick={() => handleAddGroupBranch(node.id)} title="تفريع مجموعة أسفلها" className="w-6 h-6 rounded-md flex items-center justify-center text-[#4A4742] dark:text-[#CFC8BA] hover:text-[#4B79C8] cursor-pointer">
                          <GitBranchPlus className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDuplicateGroup(node)} title="تكرار المجموعة" className="w-6 h-6 rounded-md flex items-center justify-center text-[#4A4742] dark:text-[#CFC8BA] hover:text-[#161513] cursor-pointer">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {nodes.length > 1 && (
                          <button type="button" onClick={() => handleDeleteGroup(node)} title="حذف المجموعة" className="w-6 h-6 rounded-md flex items-center justify-center text-[#4A4742] dark:text-[#CFC8BA] hover:text-[#B93829] cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* the group's name */}
                    {editingTitleNodeId === node.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingTitleDraft}
                        onChange={(e) => setEditingTitleDraft(e.target.value)}
                        onBlur={commitTitleEdit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitTitleEdit();
                          if (e.key === 'Escape') setEditingTitleNodeId(null);
                        }}
                        className="w-full max-w-[230px] h-9 px-2.5 text-center rounded-lg bg-white/70 dark:bg-black/30 border border-[#85A5DB] text-[17px] font-alexandria font-semibold text-[#1A1917] dark:text-[#F3EFE7] focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTitleNodeId(node.id);
                          setEditingTitleDraft(groupLabel(node.title, groupNumber));
                        }}
                        title="الضغط لتعديل اسم المجموعة"
                        className="text-center truncate max-w-[250px] text-[18px] font-alexandria font-semibold text-[#1A1917] dark:text-[#F3EFE7] hover:opacity-75 transition-opacity cursor-text"
                      >
                        {groupLabel(node.title, groupNumber)}
                      </button>
                    )}

                    {/* group playback + open/fold */}
                    <div dir="ltr" className="absolute bottom-2 left-3 right-3 flex items-center justify-between">
                      <button
                        type="button"
                        title={!opened[node.id] ? 'فتح الملف' : 'جمع البطاقات'}
                        aria-expanded={!!opened[node.id]}
                        onClick={() => setOpened((prev) => ({ ...prev, [node.id]: !prev[node.id] }))}
                        className="h-7 px-2 rounded-full flex items-center gap-1 text-[11px] font-alexandria text-[#2B2B2B] dark:text-[#EDE7DB] hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FolderOpen size={14} />
                        <ChevronDown size={12} className={!opened[node.id] ? 'rotate-180' : ''} />
                        <span>{!opened[node.id] ? 'فتح' : 'جمع'}</span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleGroupLoop(node.id)}
                          aria-pressed={isLooped}
                          title={isLooped ? 'إيقاف التكرار المستمر للمجموعة' : 'تكرار مستمر للمجموعة'}
                          aria-label="تكرار مستمر للمجموعة"
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${isLooped ? 'text-[#4B79C8] bg-[#85A5DB]/15' : 'text-[#242320] dark:text-[#E5DFD3] hover:bg-white/50 dark:hover:bg-white/10'}`}
                        >
                          <Repeat className="w-[15px] h-[15px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePlayGroup(node)}
                          title={isGroupScopePlaying ? 'إيقاف التلاوة المتتابعة' : 'تشغيل المجموعة بالتتابع'}
                          aria-label={isGroupScopePlaying ? 'إيقاف التلاوة' : 'تشغيل المجموعة بالتتابع'}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${isGroupScopePlaying ? 'text-white bg-[#171717]' : 'text-[#1A1917] dark:text-[#F3EFE7] hover:bg-white/50 dark:hover:bg-white/10'}`}
                        >
                          {isGroupScopePlaying ? <Pause className="w-[15px] h-[15px] fill-current" /> : <Play className="w-[15px] h-[15px] fill-current" />}
                        </button>
                      </div>
                    </div>
                  </FlowGatheredStack>
                  </div>
                  {/* Quiet Active Recitation Caption below Pill (only visible while playing) */}
                  {isNodePlaying && activePlayback && (
                    <div
                      dir="rtl"
                      className="mt-2 px-3 py-1 rounded-full bg-[#FFFFFF]/90 dark:bg-[#1D1B18]/90 border border-[#E5E1D8] dark:border-[#2C2924] text-[10.5px] font-alexandria text-[#4A4742] dark:text-[#CFC8BA] flex items-center gap-2 shadow-xs"
                    >
                      <span className="font-semibold text-[#4B79C8] dark:text-[#8BB0EC]">
                        {activePlayback.entry.kind === 'basmalah'
                          ? 'البسملة (مرة واحدة)'
                          : `${toAr(activePlayback.entry.repIndex)} / ${toAr(
                              activePlayback.entry.totalReps
                            )}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[190px]">
                        {activePlayback.entry.reciter.nameAr}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div dir="rtl" className="absolute top-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-black text-white px-3 py-2 shadow-lg text-xs whitespace-nowrap"><button type="button" aria-label="اختيار القراء" onClick={()=>onToggleReciterSettings?.()}><FlowReciterSwapIcon/></button><button type="button" onClick={()=>onToggleReciterSettings?.()} title={startReciterForPlayback.nameAr}>{startReciterForPlayback.nameAr.split(/\s+/).slice(0,2).join(' ')}</button><button type="button" aria-label="تبديل القارئ لكل آية" aria-pressed={!!playback.rotateReciterPerAyah} onClick={toggleRotatePerAyah}><Shuffle size={16}/></button><button type="button" aria-label="تشغيل المسار" onClick={handleTogglePlayFullFlow}>{activePlayback?<Pause size={16}/>:<Play size={16}/>}</button><span title="مدة التلاوة دون الأدعية والتعليمات والبسملة الإضافية؛ تقديرية حتى تُعرف مدد التسجيلات" className="tabular-nums">{estimate.unknown?'≈ ':''}{formatTotal(estimate.seconds)}</span></div>
        {/* Transient Notice Toast */}
        {audioStatusNote && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-lg bg-[#1A1917] text-[#FAF9F6] dark:bg-[#F3EFE7] dark:text-[#141311] text-[11px] font-alexandria font-semibold shadow-lg pointer-events-none">
            {audioStatusNote}
          </div>
        )}

        {/* Reciter Settings Popover (Disciplined / Reverent / Favorite Reciters + Rotate Checkbox) */}
        {showReciterSettings && (
          <div
            data-flow-scroll="true"
            className="fixed left-[36px] top-12 z-50 w-[308px] max-h-[calc(100vh-70px)] flex flex-col rounded-2xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E2DDD2] dark:border-[#2E2A25] shadow-2xl overflow-hidden text-right"
          >
            <div className="px-3.5 py-2.5 border-b border-[#EFECE5] dark:border-[#282520] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-[#4B79C8] dark:text-[#8BB0EC]" />
                <span className="text-xs font-alexandria font-bold text-[#161513] dark:text-[#F3EFE7]">
                  إعدادات القرّاء والتلاوة
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseReciterSettings}
                aria-label="إغلاق إعدادات القراء"
                className="w-6 h-6 rounded-md flex items-center justify-center text-[#686259] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3.5 space-y-3 overflow-y-auto">
              {/* Group Preset Tabs: Disciplined / Reverent / Favorites */}
              <div className="space-y-1.5">
                <span className="block text-[10.5px] font-alexandria font-semibold text-[#686259] dark:text-[#A69E91]">
                  مجموعة القرّاء النشطة
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F5F2EB] dark:bg-[#221F1B] border border-[#E5E1D8] dark:border-[#2E2A25]">
                  {(
                    [
                      { id: 'disciplined', label: 'المنضبط (سريع)' },
                      { id: 'reverent', label: 'الخاشع (بطيء)' },
                      {
                        id: 'favorites',
                        label: `المفضلون (${toAr(playback.favoriteReciterIds.length)})`,
                      },
                    ] as const
                  ).map((preset) => {
                    const active = playback.activeGroup === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setReciterGroup(preset.id)}
                        className={`py-1.5 px-1 rounded-lg text-[10px] font-alexandria font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#85A5DB] dark:text-[#141311]'
                            : 'text-[#686259] dark:text-[#A69E91] hover:text-[#161513] dark:hover:text-[#F3EFE7]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Checkbox: Each repetition is recited by a different reciter */}
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#FAF8F3] dark:bg-[#201D1A] border border-[#E8E3D9] dark:border-[#2E2A25] cursor-pointer">
                <input
                  type="checkbox"
                  checked={playback.rotateReciterPerRep}
                  onChange={toggleRotateReciter}
                  className="mt-0.5 w-3.5 h-3.5 accent-[#557BC0] dark:accent-[#85A5DB] rounded cursor-pointer shrink-0"
                />
                <div className="space-y-0.5">
                  <span className="block text-[11px] font-alexandria font-bold text-[#161513] dark:text-[#F3EFE7]">
                    تكرار كل مرة بقارئ مختلف
                  </span>
                  <span className="block text-[10px] font-alexandria text-[#686259] dark:text-[#A69E91] leading-snug">
                    ينتقل التلاوة تلقائياً للقارئ التالي من مجموعة «{activeGroupLabelAr}» مع كل تكرار.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2 p-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer"><input type="checkbox" checked={!!playback.rotateReciterPerAyah} onChange={toggleRotatePerAyah} className="mt-1 accent-neutral-800"/><span className="text-xs"><strong>كل آية بقارئ مختلف</strong><br/>تشغيل الآيات بالترتيب، وتدوير القراء من المجموعة المختارة بعد كل آية.</span></label>
              {/* Quiet Basmalah Rule Note */}
              <div className="px-2.5 py-1.5 rounded-lg border border-[#EFECE5] dark:border-[#282520] text-[10px] font-alexandria text-[#7D756A] dark:text-[#A69E91]">
                تُقرأ البسملة مرة واحدة فقط في بداية التسلسل ثم تتوالى الآيات مباشرة.
              </div>

              {/* Reciter List for Selected Preset */}
              {playback.activeGroup !== 'favorites' ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-alexandria text-[#7D756A] dark:text-[#A69E91]">
                    <span>
                      {playback.activeGroup === 'disciplined'
                        ? 'قرّاء الحدر السريع المنضبط (٩)'
                        : 'قرّاء التدوير والتحقيق الخاشع (٩)'}
                    </span>
                    <span>اضغط النجمة للتفضيل</span>
                  </div>
                  <div className="divide-y divide-[#F0EDE6] dark:divide-[#26231F] rounded-xl border border-[#E8E3D9] dark:border-[#2C2823] overflow-hidden">
                    {(playback.activeGroup === 'disciplined'
                      ? DISCIPLINED_RECITERS
                      : REVERENT_RECITERS
                    ).map((reciter) => {
                      const isSelected = startReciterForPlayback.id === reciter.id;
                      const isFav = favoriteIdSet.has(reciter.id);
                      return (
                        <div
                          key={reciter.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                            isSelected
                              ? 'bg-[#85A5DB]/[0.12] dark:bg-[#85A5DB]/[0.14]'
                              : 'bg-[#FFFFFF] dark:bg-[#191816] hover:bg-[#FAF8F3] dark:hover:bg-[#201D1A]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedReciter(reciter.id)}
                            className="flex-1 min-w-0 text-right flex items-center gap-2 cursor-pointer"
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-[#557BC0] bg-[#557BC0] text-[#FFFFFF] dark:border-[#85A5DB] dark:bg-[#85A5DB] dark:text-[#141311]'
                                  : 'border-[#CFC7B8] dark:border-[#403B34]'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <div className="min-w-0">
                              <span className="block text-[11px] font-alexandria font-semibold text-[#161513] dark:text-[#F3EFE7] truncate">
                                {reciter.nameAr}
                              </span>
                              <span className="block text-[9.5px] font-alexandria text-[#8A8275] dark:text-[#968E82] truncate">
                                {reciter.styleLabelAr}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavoriteReciter(reciter.id)}
                            title={isFav ? 'إزالة من المفضلين' : 'إضافة لمجموعة المفضلين'}
                            className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                              isFav
                                ? 'text-[#B5822C] dark:text-[#D8B46D]'
                                : 'text-[#B8B0A2] dark:text-[#5C554C] hover:text-[#8B6F47]'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-alexandria text-[#7D756A] dark:text-[#A69E91]">
                    <span>اختر القرّاء لتجميع قائمتك المفضلة</span>
                    <span className="font-mono tabular-nums">
                      {toAr(playback.favoriteReciterIds.length)} / {toAr(ALL_FLOW_RECITERS.length)}
                    </span>
                  </div>
                  <div className="divide-y divide-[#F0EDE6] dark:divide-[#26231F] rounded-xl border border-[#E8E3D9] dark:border-[#2C2823] overflow-hidden">
                    {ALL_FLOW_RECITERS.map((reciter) => {
                      const isFav = favoriteIdSet.has(reciter.id);
                      const isStart = isFav && startReciterForPlayback.id === reciter.id;
                      return (
                        <div
                          key={reciter.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 transition-colors ${
                            isFav
                              ? 'bg-[#85A5DB]/[0.10] dark:bg-[#85A5DB]/[0.12]'
                              : 'bg-[#FFFFFF] dark:bg-[#191816] hover:bg-[#FAF8F3] dark:hover:bg-[#201D1A]'
                          }`}
                        >
                          <label className="flex-1 min-w-0 flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isFav}
                              onChange={() => toggleFavoriteReciter(reciter.id)}
                              className="w-3.5 h-3.5 accent-[#557BC0] dark:accent-[#85A5DB] cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="block text-[11px] font-alexandria font-semibold text-[#161513] dark:text-[#F3EFE7] truncate">
                                {reciter.nameAr}
                              </span>
                              <span className="block text-[9.5px] font-alexandria text-[#8A8275] dark:text-[#968E82] truncate">
                                {reciter.group === 'disciplined' ? 'المنضبط' : 'الخاشع'} ·{' '}
                                {reciter.styleLabelAr}
                              </span>
                            </div>
                          </label>
                          {isFav && (
                            <button
                              type="button"
                              onClick={() => setSelectedReciter(reciter.id)}
                              title="تعيين كقارئ البداية"
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-alexandria cursor-pointer shrink-0 ${
                                isStart
                                  ? 'bg-[#1A1917] text-[#FAF9F6] dark:bg-[#85A5DB] dark:text-[#141311] font-semibold'
                                  : 'text-[#7D756A] dark:text-[#A69E91] hover:text-[#161513]'
                              }`}
                            >
                              {isStart ? 'البداية' : 'ابدأ به'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Ayah Picker / Editor Modal */}
        {pickerTarget && (
          <div
            data-flow-scroll="true"
            className="fixed inset-0 z-50 bg-[#141311]/55 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-5"
            onClick={() => setPickerTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[86vh] flex flex-col rounded-2xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl overflow-hidden text-right"
            >
              <div className="px-4 py-3 border-b border-[#E8E3D9] dark:border-[#2B2823] flex items-center justify-between">
                <span className="text-xs font-alexandria font-bold text-[#161513] dark:text-[#F3EFE7]">
                  {pickerTarget.mode === 'edit-item' ? 'تعديل الآية' : 'استيراد وإضافة بطاقات المسار'}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerTarget(null)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#686259] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex flex-wrap p-0.5 rounded-lg bg-[#EFECE5] dark:bg-[#24211D] border border-[#E2DDD2] dark:border-[#2F2B26]">
                  {pickerTarget.mode!=='edit-item'&&<><button type="button" onClick={()=>setPickerTab('import')} className="px-2 py-1 text-xs border rounded"><ImagePlus size={14} className="inline"/> صورة</button><button type="button" onClick={()=>setPickerTab('dua')} className="px-2 py-1 text-xs border rounded">دعاء</button></>}
                  <button
                    type="button"
                    onClick={() => setPickerTab('library')}
                    className={`px-3 py-1 rounded-md text-[11px] font-alexandria font-semibold cursor-pointer transition-colors ${
                      pickerTab === 'library'
                        ? 'bg-[#FFFFFF] dark:bg-[#161513] text-[#161513] dark:text-[#F3EFE7] shadow-xs'
                        : 'text-[#686259] dark:text-[#A69E91]'
                    }`}
                  >
                    من مكتبة الآيات
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerTab('quran');
                      if (!pickerText.trim()) {
                        fetchQuranAyahText(pickerSurah, pickerAyah);
                      }
                    }}
                    className={`px-3 py-1 rounded-md text-[11px] font-alexandria font-semibold cursor-pointer transition-colors ${
                      pickerTab === 'quran'
                        ? 'bg-[#FFFFFF] dark:bg-[#161513] text-[#161513] dark:text-[#F3EFE7] shadow-xs'
                        : 'text-[#686259] dark:text-[#A69E91]'
                    }`}
                  >
                    أي سورة وآية من المصحف
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-alexandria text-[#686259] dark:text-[#A69E91]">
                    التكرار:
                  </span>
                  <div
                    dir="ltr"
                    className="inline-flex items-center rounded-lg border border-[#E2DDD2] dark:border-[#302D28] bg-[#FFFFFF] dark:bg-[#221F1B]"
                  >
                    <button
                      type="button"
                      onClick={() => setPickerReps((r) => Math.max(1, r - 1))}
                      className="w-6 h-6 flex items-center justify-center text-[#686259] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[34px] text-center text-xs font-sans font-bold tabular-nums text-[#161513] dark:text-[#F3EFE7]">
                      {pickerReps} X
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerReps((r) => Math.min(999, r + 1))}
                      className="w-6 h-6 flex items-center justify-center text-[#686259] hover:text-[#161513] dark:hover:text-[#F3EFE7] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {pickerTab==='import'?<FlowImageImport onImport={(title,items)=>{const id=pickerTarget.nodeId;onChangeFlowState(prev=>({...prev,nodes:prev.nodes.map(n=>n.id===id?{...n,title,items:[...n.items,...items]}:n)}));setOpened(prev=>({...prev,[id]:true}));setPickerTarget(null)}}/>:pickerTab==='dua'?<div className="p-4 space-y-2"><textarea className="w-full border rounded p-2" rows={5} placeholder="نص الدعاء" value={duaDraft} onChange={e=>setDuaDraft(e.target.value)}/><button type="button" disabled={!duaDraft.trim()} className="bg-black text-white rounded px-3 py-2 text-xs" onClick={()=>{const id=pickerTarget.nodeId;const item:AyahFlowItem={id:makeId('fi'),kind:'dua',text:duaDraft.trim(),surahNumber:0,ayahNumber:0,surahName:'',repetitions:pickerReps};onChangeFlowState(prev=>({...prev,nodes:prev.nodes.map(n=>n.id===id?{...n,items:[...n.items,item]}:n)}));setPickerTarget(null)}}>إضافة الدعاء</button></div>:pickerTab === 'library' ? (
                <div className="px-4 pb-4 flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8A8275] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="ابحث في الآيات أو اسم السورة..."
                      className="w-full h-8 pr-8 pl-3 rounded-lg bg-[#FFFFFF] dark:bg-[#201D1A] border border-[#E2DDD2] dark:border-[#2E2A25] text-xs font-alexandria text-[#161513] dark:text-[#F3EFE7] focus:outline-none focus:border-[#85A5DB]"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-[#EFECE5] dark:divide-[#26231F] rounded-xl border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#191816]">
                    {filteredPickerVerses.map((v) => {
                      const meta = resolveLibraryVerse(v);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() =>
                            applyPickedAyah({
                              surahNumber: meta.surahNumber,
                              ayahNumber: meta.ayahNumber,
                              surahName: meta.surahName,
                              text: v.text,
                              repetitions: pickerReps,
                            })
                          }
                          className="w-full px-3.5 py-2.5 text-right hover:bg-[#FAF8F3] dark:hover:bg-[#221F1B] transition-colors cursor-pointer space-y-1"
                        >
                          <p className="font-quran text-[15px] leading-relaxed text-[#161513] dark:text-[#F3EFE7]">
                            {v.text}
                          </p>
                          <div className="flex items-center justify-between text-[10px] font-alexandria text-[#557BC0] dark:text-[#8BB0EC]">
                            <span>{meta.surahName}</span>
                            <span className="font-mono tabular-nums">
                              {toAr(meta.surahNumber)}:{toAr(meta.ayahNumber)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    {filteredPickerVerses.length === 0 && (
                      <div className="py-8 text-center text-xs font-alexandria text-[#8A8275]">
                        لا توجد آيات مطابقة — يمكنك اختيار أي آية من تبويب «المصحف»
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="px-4 pb-4 space-y-3 overflow-y-auto">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label className="block text-[10.5px] font-alexandria font-semibold text-[#686259] dark:text-[#A69E91]">
                        السورة
                      </label>
                      <select
                        value={pickerSurah}
                        onChange={(e) => {
                          const sNum = Number(e.target.value);
                          setPickerSurah(sNum);
                          setPickerAyah(1);
                          fetchQuranAyahText(sNum, 1);
                        }}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#201D1A] border border-[#E2DDD2] dark:border-[#2E2A25] text-xs font-alexandria text-[#161513] dark:text-[#F3EFE7] focus:outline-none focus:border-[#85A5DB]"
                      >
                        {SURAHS_META.map((s) => (
                          <option key={s.number} value={s.number}>
                            {toAr(s.number)}. سورة {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10.5px] font-alexandria font-semibold text-[#686259] dark:text-[#A69E91]">
                        رقم الآية
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={selectedSurahMeta.versesCount}
                        value={pickerAyah}
                        onChange={(e) => {
                          const aNum = Math.max(
                            1,
                            Math.min(selectedSurahMeta.versesCount, Number(e.target.value) || 1)
                          );
                          setPickerAyah(aNum);
                          fetchQuranAyahText(pickerSurah, aNum);
                        }}
                        className="w-full h-9 px-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#201D1A] border border-[#E2DDD2] dark:border-[#2E2A25] text-xs font-mono tabular-nums text-[#161513] dark:text-[#F3EFE7] focus:outline-none focus:border-[#85A5DB]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[10.5px] font-alexandria font-semibold text-[#686259] dark:text-[#A69E91]">
                        نص الآية
                      </label>
                      {pickerLoadingText && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-alexandria text-[#557BC0] dark:text-[#8BB0EC]">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>جاري جلب النص...</span>
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      value={pickerText}
                      onChange={(e) => setPickerText(e.target.value)}
                      placeholder="اكتب أو انتظر جلب نص الآية العثماني..."
                      className="w-full p-3 rounded-xl bg-[#FFFFFF] dark:bg-[#201D1A] border border-[#E2DDD2] dark:border-[#2E2A25] font-quran text-[17px] leading-relaxed text-[#161513] dark:text-[#F3EFE7] focus:outline-none focus:border-[#85A5DB]"
                    />
                  </div>

                  {pickerTarget.mode!=='edit-item'&&<button type="button" disabled={addingSurah} onClick={()=>void addWholeSurah()} className="w-full rounded border border-neutral-400 px-3 py-2 text-xs disabled:opacity-50">{addingSurah?'جاري جلب السورة…':'إضافة السورة كاملة — كل آية بقارئ مختلف'}</button>}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPickerTarget(null)}
                      className="h-8 px-3 rounded-lg text-xs font-alexandria text-[#686259] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={!pickerText.trim()}
                      onClick={() =>
                        applyPickedAyah({
                          surahNumber: pickerSurah,
                          ayahNumber: pickerAyah,
                          surahName: selectedSurahMeta.name,
                          text: pickerText.trim(),
                          repetitions: pickerReps,
                        })
                      }
                      className="h-8 px-4 rounded-lg bg-[#557BC0] text-[#FFFFFF] dark:bg-[#85A5DB] dark:text-[#141311] text-xs font-alexandria font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      حفظ وإضافة
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);

AyahFlowCanvas.displayName = 'AyahFlowCanvas';
