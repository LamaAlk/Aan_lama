import { playAyah } from '../utils/ayahAudio';
import { joinYeh } from '../utils/joinYeh';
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
  Check,
  Copy,
  Edit3,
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
  Share2,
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
import { DuaRefsMark, Popup, SourceMark, VerseCheckMark } from './FlowMarks';
import { PageTitle, autoTitle } from './flow/FlowTitle';
import { FlowBook, type BookCard } from './flow/FlowBook';
import { cardTitle, numberedText, tapsToday } from './flow/FlowCardParts';
import { TallyCounter } from './flow/FlowTally';
import { isZikr } from './flow/FlowIndex';
import { FlowStrap, ReciterDrop } from './flow/FlowStrap';
import { FlowPanel } from './flow/FlowPanel';
import FlowImageImport from './FlowImageImport';
import { ChevronDown, FolderOpen, ImagePlus } from 'lucide-react';
import { LeatherText } from './flow/LeatherText';
import { FlowNotebookCover, NOTEBOOK_W, inkOn, greyOf, FlowKind, FLOW_KIND_LABEL, SurahBookCover } from './flow/FlowLayers';
import { FlowShelf, DEFAULT_SHELVES, EXTERNAL_SHELF } from './flow/FlowShelf';
import type { ShelfAdd } from './flow/FlowCabinet';
import { mushafText, refsForDua, verifyVerse } from '../utils/flowVerify';
import { todayKey } from '../utils/flowProgress';
import { CARDS_VERSION, renewCards } from '../data/tahsinCard';
import { CardShareDialog, NotebookFoot } from './CardShareDialog';
import {
  ALL_FLOW_RECITERS,
  DISCIPLINED_RECITERS,
  FlowReciterSpec,
  REVERENT_RECITERS,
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

export interface AyahFlowCanvasHandle {
  /** Adds a verse to a group (the last group when none is given). */
  addVerseToNode: (verse: DraggedVerse, nodeId?: string) => void;
  togglePlayFullFlow: () => void;
  stopPlayback: () => void;
  addGroupBranch: () => void;
  /** Adds ready cards (text, imported, or from the saved azkar) to the last file — a new file when there is none. */
  addItems: (items: AyahFlowItem[], title?: string) => void;
  /** A new file with its title and cards, placed after the others and opened. */
  addFile: (title: string, items: AyahFlowItem[], more?: Pick<AyahFlowNode, 'by' | 'color' | 'shelfId'>) => void;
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
  /** ما عُدّ أو تُلي من البطاقة، ليُسجَّل في يومه بلوحة الإحصاءات */
  onRecord?: (itemId: string, title: string, delta: number) => void;
  /** فتح صفحة المصحف من رف الأجزاء */
  onOpenPage?: (page: number) => void;
  /** أزرار الإضافة على الرفوف ومفضلات القرآن */
  shelfAdd?: ShelfAdd;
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

const COLUMN_FOOTPRINT_W = 432;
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
      onRecord,
      onOpenPage,
      shelfAdd,
    },
    ref
  ) => {
    const { nodes, playback } = flowState;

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
    // الدفتر المسحوب من الرف؛ الملف الجديد يُسحب تلقائيًا
    const [shelfId, setShelfId] = useState<string | null>(null);
    const fileCount = useRef(nodes.length);
    useEffect(() => {
      if (nodes.length > fileCount.current) setShelfId(nodes[nodes.length - 1].id);
      // حذف دفتر: يبقى الرف عند جاره
      else if (shelfId && !nodes.some((n) => n.id === shelfId)) setShelfId(null);
      fileCount.current = nodes.length;
    }, [nodes, shelfId]);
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
            const reader=pool[(start+((playback.rotateReciterPerAyah||playback.rotateReciterPerRep||playback.rotateReciterPerCard)?step:0))%pool.length];
            const known=knownDurations[durationKey(reader.id,item.surahNumber,ayah)];
            seconds+=(known??approx)/(reader.playbackRate||1);
            if(known===undefined)unknown++;
            parts++;
            if(playback.rotateReciterPerAyah)step++;
          }
          if(!playback.rotateReciterPerAyah&&!playback.rotateReciterPerCard)step++;
        }
        if(playback.rotateReciterPerCard)step++;
      }
      return {seconds:Math.round(seconds),unknown,parts};
    },[nodes,activeGroupReciters,startReciterForPlayback,playback.rotateReciterPerAyah,playback.rotateReciterPerRep,playback.rotateReciterPerCard,knownDurations]);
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
          audio.volume = volumeRef.current;
          playAyah(audio, currentUrlsRef.current[attempt], entry.reciter.playbackRate || 1).catch(() => {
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

        // عشوائي: تُخلط البطاقات، وما بُدئ منه يبقى أولها
        if (playback.shuffle) {
          for (let i = orderedPairs.length - 1, low = startFromItemId ? 1 : 0; i > low; i--) {
            const j = low + Math.floor(Math.random() * (i - low + 1));
            [orderedPairs[i], orderedPairs[j]] = [orderedPairs[j], orderedPairs[i]];
          }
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
              const reciter = playback.rotateReciterPerAyah || playback.rotateReciterPerRep || playback.rotateReciterPerCard ? pool[(baseStartIdx + rotationStep) % pool.length] : pool[baseStartIdx];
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
            if(!playback.rotateReciterPerAyah&&!playback.rotateReciterPerCard)rotationStep += 1;
          }
          if(playback.rotateReciterPerCard)rotationStep += 1;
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
        playback.rotateReciterPerCard,
        playback.shuffle,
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

    const handleAddGroupBranch = useCallback((shelfId?: string) => {
      onChangeFlowState((prev) => {
        const rightMostX = prev.nodes.length > 0 ? Math.max(...prev.nodes.map((n) => n.x)) + COLUMN_FOOTPRINT_W + 72 : 80;
        const newGroup: AyahFlowNode = {
          id: makeId('flow_grp'),
          kind: 'group',
          parentId: null,
          shelfId,
          title: toAr(prev.nodes.length + 1),
          x: Math.round(rightMostX),
          y: prev.nodes.length > 0 ? prev.nodes[0].y : 44,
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
    }, [onChangeFlowState]);

    const handleDuplicateGroup = useCallback(
      (node: AyahFlowNode) => {
        onChangeFlowState((prev) => {
          const copyNode: AyahFlowNode = {
            ...node,
            id: makeId('flow_grp'),
            kind: 'group',
            title: `${node.title}`,
            shareCode: undefined,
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
      if (openId) setOpened({ [openId]: true });
    };
    const addFile = (title: string, items: AyahFlowItem[], more?: Pick<AyahFlowNode, 'by' | 'color' | 'shelfId'>) => {
      if (!items.length) return;
      const id = makeId('fn');
      onChangeFlowState((prev) => {
        const x = prev.nodes.length ? Math.max(...prev.nodes.map((n) => n.x)) + COLUMN_FOOTPRINT_W + 72 : 80;
        const y = prev.nodes.length ? prev.nodes[0].y : 44;
        const node: AyahFlowNode = { id, kind: 'group', parentId: null, title: title.trim() || 'ملف جديد', x: Math.round(x), y: Math.round(y), items, ...more };
        return { ...prev, nodes: [...prev.nodes, node] };
      });
      setOpened({ [id]: true });
    };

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
    /** يعدّ البطاقة ويسجل الفرق. التصفير يبدأ جولة جديدة ولا يمحو ما سُجّل */
    const countItem = (nodeId: string, item: AyahFlowItem, patch: Partial<AyahFlowItem>) => {
      const before = tapsToday(item), after = patch.tapped ? patch.tapped.n : item.repetitions || 1;
      if (!(after === 0 && before > 1)) onRecord?.(item.id, cardTitle(item) || autoTitle(item.text), after - before);
      patchItem(nodeId, item.id, patch);
    };
    markDoneRef.current = (e: QueueEntry) => {
      const item = flowState.nodes.find((n) => n.id === e.nodeId)?.items.find((it) => it.id === e.itemId);
      if (item && e.ayahNumber === (item.ayahEnd ?? item.ayahNumber)) countItem(e.nodeId, item, { doneOn: todayKey() });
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
          if (it.verified === true && it.text) return;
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

    // البطاقات الجاهزة: «التحصين ١» (انظر data/tahsinCard)
    useEffect(() => {
      if ((flowState.cardsVersion ?? 0) < CARDS_VERSION) onChangeFlowState(renewCards);
    }, [flowState.cardsVersion, onChangeFlowState]);
    const [shareNode, setShareNode] = useState<AyahFlowNode | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        addVerseToNode,
        addItems,
        addFile,
        togglePlayFullFlow: handleTogglePlayFullFlow,
        stopPlayback,
        addGroupBranch: () => handleAddGroupBranch(),
      }),
      [
        handleAddGroupBranch,
        handleTogglePlayFullFlow,
        stopPlayback,
      ]
    );

    // ملف واحد مفتوح في كل مرة: يثبت أسفل الشاشة وتخرج منه بطاقاته، وتعود إليه عند جمعه
    const [closingId, setClosingId] = useState<string | null>(null);
    const swipeFrom = useRef<{ x: number; y: number } | null>(null);
    const closeNow = () => { setOpened({}); setClosingId(null); };
    const toggleOpened = (id: string) => {
      if (!opened[id]) { setClosingId(null); setOpened({ [id]: true }); return; }
      if (closingId === id) return;
      setClosingId(id);
      // الدفتر ذو البطاقات يعكس حركة فتحه ثم ينادي closeNow
      if (!nodes.find((n) => n.id === id)?.items.length) window.setTimeout(closeNow, 280);
    };

    /** سحبة للأسفل تغلق الدفتر؛ ولا تُحسب فوق ما يُمرَّر أو يُكتب فيه */
    const swipeDown = (close: () => void) => {
      const start = (e: { target: EventTarget; currentTarget: EventTarget }, x: number, y: number) => {
        let el = e.target as HTMLElement | null;
        for (; el && el !== e.currentTarget; el = el.parentElement) {
          if (el.matches('input,textarea,[contenteditable="true"]') || (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY))) { swipeFrom.current = null; return; }
        }
        swipeFrom.current = { x, y };
      };
      const end = (x: number, y: number) => {
        const from = swipeFrom.current;
        swipeFrom.current = null;
        if (from && y - from.y > 70 && y - from.y > Math.abs(x - from.x) * 1.5) close();
      };
      return {
        onTouchStart: (e: React.TouchEvent) => start(e, e.touches[0].clientX, e.touches[0].clientY),
        onTouchEnd: (e: React.TouchEvent) => end(e.changedTouches[0].clientX, e.changedTouches[0].clientY),
        onMouseDown: (e: React.MouseEvent) => start(e, e.clientX, e.clientY),
        onMouseUp: (e: React.MouseEvent) => end(e.clientX, e.clientY),
      };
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
            setPickerText(joinYeh(fetched.trim()));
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
          rotateReciterPerCard: false,
        },
      }));
      flashNotice(
        playback.rotateReciterPerRep
          ? 'تلاوة بقارئ واحد ثابت'
          : 'تكرار كل مرة بقارئ مختلف من المجموعة'
      );
    };

    const toggleRotatePerAyah=()=>{onChangeFlowState(prev=>({...prev,playback:{...prev.playback,rotateReciterPerAyah:!prev.playback.rotateReciterPerAyah,rotateReciterPerRep:false,rotateReciterPerCard:false}}));};
    /** القراءة المختلفة: كل آية أو كل بطاقة أو كل كرة؛ والنقر على المختار يرجع إلى قارئ واحد */
    const rotation = playback.rotateReciterPerAyah ? 'ayah' : playback.rotateReciterPerCard ? 'card' : playback.rotateReciterPerRep ? 'rep' : '';
    const pickRotation = (mode: 'ayah' | 'card' | 'rep' | '') => onChangeFlowState((prev) => {
      const on = rotation === mode ? '' : mode;
      return { ...prev, playback: { ...prev.playback, rotateReciterPerAyah: on === 'ayah', rotateReciterPerCard: on === 'card', rotateReciterPerRep: on === 'rep' } };
    });
    // تغيير الاختيار أثناء التلاوة يسري من البطاقة الجارية
    const lastRotation = useRef(rotation);
    useEffect(() => {
      if (lastRotation.current === rotation) return;
      lastRotation.current = rotation;
      const node = activePlayback?.scope === 'group' ? nodes.find((n) => n.id === activePlayback.scopeNodeId) : undefined;
      if (node && activePlayback) startSequencePlayback([node], 'group', node.id, activePlayback.entry.itemId);
    }, [rotation]); // eslint-disable-line react-hooks/exhaustive-deps
    /** البطاقة الظاهرة في الدفتر المفتوح */
    const [openCard, setOpenCard] = useState('');
    const addWholeSurah=async()=>{
      if(!pickerTarget||addingSurah)return;
      const target=pickerTarget.nodeId,meta=selectedSurahMeta;
      setAddingSurah(true);
      try{
        const text=await mushafText({surahNumber:meta.number,ayahNumber:1,ayahEnd:meta.versesCount});
        if(!text.trim())throw Error('empty');
        const item:AyahFlowItem={id:makeId('fi'),surahNumber:meta.number,ayahNumber:1,ayahEnd:meta.versesCount,surahName:meta.name,text,repetitions:1,verified:true};
        onChangeFlowState(prev=>({...prev,nodes:prev.nodes.map(n=>n.id===target?{...n,items:[...n.items,item]}:n),playback:{...prev.playback,rotateReciterPerAyah:true,rotateReciterPerRep:false,rotateReciterPerCard:false}}));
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
        {shareNode && <CardShareDialog
          node={nodes.find((n) => n.id === shareNode.id) ?? shareNode}
          name={groupLabel(shareNode.title, nodes.findIndex((n) => n.id === shareNode.id) + 1)}
          onCode={(shareCode) => onChangeFlowState((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === shareNode.id ? { ...n, shareCode } : n)) }))}
          onClose={() => setShareNode(null)}
        />}
        {/* رف الدفاتر */}
        <FlowShelf
          onOpenPage={onOpenPage}
          add={shelfAdd}
          books={nodes.map((n, i) => ({ id: n.id, name: groupLabel(n.title, i + 1), count: n.items.length, color: greyOf(n.color, n.id), shelfId: n.shelfId }))}
          shelves={[...(flowState.shelves?.length ? flowState.shelves : DEFAULT_SHELVES), ...(nodes.some((n) => n.shelfId === EXTERNAL_SHELF.id) ? [EXTERNAL_SHELF] : [])]}
          onMove={(id, shelfId) => onChangeFlowState((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === id ? { ...n, shelfId } : n)) }))}
          selectedId={shelfId}
          reading={nodes.some((n) => opened[n.id])}
          onSelect={setShelfId}
          onOpen={toggleOpened}
          onColor={(id, color) => onChangeFlowState((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === id ? { ...n, color } : n)) }))}
          bookProps={(id) => ({
            onDragOver: (e) => {
              if (!e.dataTransfer.types.includes(VERSE_DRAG_MIME)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            },
            onDrop: (e) => {
              const raw = e.dataTransfer.getData(VERSE_DRAG_MIME);
              if (!raw) return;
              e.preventDefault();
              try {
                addVerseToNode(JSON.parse(raw) as DraggedVerse, id);
              } catch {
                // ignore bad payloads
              }
            },
          })}
          renderCover={(id) => {
            const node = nodes.find((n) => n.id === id)!;
            const groupNumber = nodes.indexOf(node) + 1;
            const isNodePlaying = activePlayback?.entry.nodeId === node.id;
            const isGroupScopePlaying = activePlayback?.scope === 'group' && activePlayback.scopeNodeId === node.id;
            const isLooped = Boolean(loopedGroupIds[node.id]);
            return (
              <FlowNotebookCover
                color={greyOf(node.color, node.id)}
                count={node.items.length}
                title={editingTitleNodeId === node.id ? (
                      <input
                        type="text"
                        autoFocus
                        aria-label="اسم المجموعة"
                        value={editingTitleDraft}
                        onChange={(e) => setEditingTitleDraft(e.target.value)}
                        onBlur={commitTitleEdit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitTitleEdit();
                          if (e.key === 'Escape') setEditingTitleNodeId(null);
                        }}
                        className="w-full h-9 px-2 rounded-md bg-white/15 text-white text-center text-[20px] font-alexandria font-bold focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingTitleNodeId(node.id);
                          setEditingTitleDraft(groupLabel(node.title, groupNumber));
                        }}
                        title="الضغط لتعديل اسم المجموعة"
                        className="max-w-full break-words cursor-text hover:opacity-75"
                      >
                        <LeatherText text={groupLabel(node.title, groupNumber)} size={28} width={NOTEBOOK_W * 0.42} color={greyOf(node.color, node.id)} light={inkOn(greyOf(node.color, node.id)) !== '#f3efe7'} />
                      </button>
                    )}
              >
                    {/* group actions */}
                    <div dir="ltr" className="absolute top-[18px] left-3 right-3 flex items-center justify-end">
                      <div className="flex items-center gap-0.5 opacity-70 hover:opacity-100 transition-opacity">
                        <button type="button" onClick={() => handleAddGroupBranch(node.shelfId)} title="دفتر جديد" aria-label="دفتر جديد" className="w-6 h-6 rounded-md flex items-center justify-center text-[color:var(--ink)] cursor-pointer">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setShareNode(node)} title="مشاركة" aria-label="مشاركة البطاقة" className="w-6 h-6 rounded-md flex items-center justify-center text-[color:var(--ink)] cursor-pointer">
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDuplicateGroup(node)} title="تكرار المجموعة" className="w-6 h-6 rounded-md flex items-center justify-center text-[color:var(--ink)] cursor-pointer">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {nodes.length > 1 && (
                          <button type="button" onClick={() => handleDeleteGroup(node)} title="حذف المجموعة" className="w-6 h-6 rounded-md flex items-center justify-center text-[color:var(--ink)] cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <button type="button" className="sr-only" aria-expanded={!!opened[node.id]} onClick={() => toggleOpened(node.id)}>
                      {opened[node.id] ? 'جمع البطاقات' : 'فتح الملف'}
                    </button>

                    {/* التلاوة الجارية تظهر على غلاف الملف */}
                    {isNodePlaying && activePlayback && (
                      <button type="button" dir="rtl" onClick={() => onToggleReciterSettings?.()} title="اختيار القراء" className="max-w-full flex items-center gap-2 text-[12px] font-alexandria font-semibold text-[color:var(--ink)] cursor-pointer">
                        <span className="tabular-nums opacity-70">
                          {activePlayback.entry.kind === 'basmalah' ? 'البسملة' : `${toAr(activePlayback.entry.repIndex)} / ${toAr(activePlayback.entry.totalReps)}`}
                        </span>
                        <span className="truncate">{activePlayback.entry.reciter.nameAr}</span>
                      </button>
                    )}

                    {/* group playback */}
                    <div dir="ltr" className="absolute bottom-2 left-3 right-3 flex items-center justify-end">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleGroupLoop(node.id)}
                          aria-pressed={isLooped}
                          title={isLooped ? 'إيقاف التكرار المستمر للمجموعة' : 'تكرار مستمر للمجموعة'}
                          aria-label="تكرار مستمر للمجموعة"
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${isLooped ? 'text-[color:var(--ink)] bg-white/25' : 'text-[color:var(--ink)] hover:bg-white/20'}`}
                        >
                          <Repeat className="w-[15px] h-[15px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePlayGroup(node)}
                          title={isGroupScopePlaying ? 'إيقاف التلاوة المتتابعة' : 'تشغيل المجموعة بالتتابع'}
                          aria-label={isGroupScopePlaying ? 'إيقاف التلاوة' : 'تشغيل المجموعة بالتتابع'}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${isGroupScopePlaying ? 'text-white bg-[#171717]' : 'text-[color:var(--ink)] hover:bg-white/20'}`}
                        >
                          {isGroupScopePlaying ? <Pause className="w-[15px] h-[15px] fill-current" /> : <Play className="w-[15px] h-[15px] fill-current" />}
                        </button>
                      </div>
                    </div>
              </FlowNotebookCover>
            );
          }}
        />

        {/* الدفتر المفتوح يأخذ الشاشة */}
        {nodes.filter((n) => opened[n.id]).slice(0, 1).map((node) => {
          const groupNumber = nodes.indexOf(node) + 1;
          const isNodePlaying = activePlayback?.entry.nodeId === node.id;
          const isLooped = Boolean(loopedGroupIds[node.id]);
          const isPlaying = activePlayback?.scope === 'group' && activePlayback.scopeNodeId === node.id;
          const card = node.items.find((it) => it.id === openCard) ?? node.items[0];
          const hasAudio = (it: AyahFlowItem) => it.kind !== 'dua' && it.kind !== 'note';
          // أزرار التلاوة وقائمتاها تعمل والورقة المفتوحة من القرآن، أو والتلاوة جارية ليمكن إيقافها
          const canPlay = isPlaying || (!!card && hasAudio(card));
          const repItem = node.items.find((it) => `${node.id}__${it.id}` === openRepBadgeKey);
          const repsPopup = (item: AyahFlowItem) => (
                        <Popup onClose={() => setOpenRepBadgeKey(null)}>
                          <div className="pt-6" />
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10.5px] font-alexandria font-bold text-[#4A4742] dark:text-[#CFC8BA]">عدد التكرار</span>
                            <div dir="ltr" className="inline-flex items-center rounded-md border border-[#E5E1D8] dark:border-[#34302A] bg-[#FAF9F6] dark:bg-[#161513]">
                              <button type="button" onClick={() => handleSetItemReps(node.id, item.id, (item.repetitions || 1) - 1)} className="w-6 h-6 flex items-center justify-center text-[#5F5B54] dark:text-[#B8B0A2] hover:text-[#161513] cursor-pointer">
                                <Minus className="w-3 h-3" />
                              </button>
                              <input type="text" inputMode="numeric" aria-label="عدد التكرار" value={item.repetitions || ''} onFocus={(e) => e.target.select()}
                                onChange={(e) => { const n = parseInt(e.target.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, ''), 10); if (n > 0) handleSetItemReps(node.id, item.id, n); }}
                                className="w-[44px] bg-transparent text-center text-[16px] font-mono font-bold tabular-nums text-[#1A1917] dark:text-[#F3EFE7] focus:outline-none" />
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
                        </Popup>
          );
          return (
            <React.Fragment key={node.id}>
            <div aria-hidden="true" className={`aan-open-veil fixed inset-0 z-[44] ${closingId === node.id ? 'aan-veil-out' : ''}`} style={{ '--wait': node.items.length ? '1.65s' : '0s' } as React.CSSProperties} onClick={() => toggleOpened(node.id)} />
            {repItem && repsPopup(repItem)}
            <div dir="rtl" data-flow-page="" {...swipeDown(() => toggleOpened(node.id))} onClick={(e) => { if (e.target === e.currentTarget) toggleOpened(node.id); }} className="absolute inset-0 z-[45] flex flex-col gap-2 px-3 md:px-8 pt-12 md:pt-20 pb-2 md:pb-5 overflow-hidden landscape:md:right-[29%]">
              <div className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center" onClick={(e) => { if (e.target === e.currentTarget) toggleOpened(node.id); }}>
                  {node.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openAyahPicker({ mode: 'add-to-group', nodeId: node.id })}
                      className="mb-6 w-full max-w-[360px] py-8 rounded-[14px] bg-[#FFFFFF] dark:bg-[#1D1B18] border border-dashed border-[#BDBDBD] dark:border-[#34302A] text-xs font-alexandria text-[#7D7972] dark:text-[#A69E91] hover:border-[#85A5DB] hover:text-[#4B79C8] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة أول بطاقة — آية أو سورة أو دعاء أو ملاحظة، أو صورة تُحوَّل إلى نص</span>
                    </button>
                  ) : (
                    <FlowBook
                      onCard={setOpenCard}
                      strap={(wide, geo) => (!wide ? (
                        <FlowPanel
                          geo={geo}
                          color={greyOf(node.color, node.id)}
                          audio={node.items.some(hasAudio)}
                          enabled={canPlay}
                          playing={isPlaying}
                          onStart={() => handleTogglePlayGroup(node, isPlaying || !card || !node.items.slice(node.items.indexOf(card)).some(hasAudio) ? undefined : card.id)}
                          looped={isLooped}
                          onLoop={() => toggleGroupLoop(node.id)}
                          shuffled={!!playback.shuffle}
                          onShuffle={() => onChangeFlowState((prev) => ({ ...prev, playback: { ...prev.playback, shuffle: !prev.playback.shuffle } }))}
                          onVolume={(step) => onChangeFlowState((prev) => ({ ...prev, playback: { ...prev.playback, volume: Math.round(Math.max(0, Math.min(1, (prev.playback.volume ?? 1) + step)) * 10) / 10 } }))}
                          rotation={rotation}
                          onRotation={(mode) => { if (mode !== rotation) pickRotation(mode); }}
                          reciters={activeGroupReciters}
                          reciter={startReciterForPlayback.id}
                          onReciter={setSelectedReciter}
                          onClose={() => toggleOpened(node.id)}
                        />
                      ) : (
                        <FlowStrap
                          wide={wide}
                          audio={node.items.some(hasAudio)}
                          enabled={canPlay}
                          playing={isPlaying}
                          onStart={() => handleTogglePlayGroup(node, isPlaying || !card || !node.items.slice(node.items.indexOf(card)).some(hasAudio) ? undefined : card.id)}
                          onReciter={() => onToggleReciterSettings?.()}
                          looped={isLooped}
                          onLoop={() => toggleGroupLoop(node.id)}
                          onClose={() => toggleOpened(node.id)}
                          rotation={rotation}
                          onRotation={pickRotation}
                          color={greyOf(node.color, node.id)}
                        />
                      ))}
                      above={node.items.some(hasAudio) ? (
                        <>
                          <ReciterDrop off={!canPlay} reciters={activeGroupReciters} selected={startReciterForPlayback.id} onPick={setSelectedReciter} />
                        </>
                      ) : undefined}
                      below={card && card.kind !== 'note' ? (width) => (
                        <TallyCounter width={width} color={greyOf(node.color, node.id)} item={card} onChange={(patch) => countItem(node.id, card, patch)} onReps={() => setOpenRepBadgeKey(`${node.id}__${card.id}`)} />
                      ) : undefined}
                      color={greyOf(node.color, node.id)}
                      onColor={(color) => onChangeFlowState((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === node.id ? { ...n, color } : n)) }))}
                      title={groupLabel(node.title, groupNumber)}
                      foot={<NotebookFoot node={node} onShare={() => setShareNode(node)} />}
                      onEmptyClick={() => toggleOpened(node.id)}
                      closing={closingId === node.id}
                      onClosed={closeNow}
                      activeKey={activePlayback?.entry.nodeId === node.id ? activePlayback.entry.itemId : undefined}
                      cards={node.items.map((item, idx): BookCard => {
                      const isItemPlaying =
                        activePlayback?.entry.nodeId === node.id &&
                        activePlayback?.entry.itemId === item.id;
                      const isAyahPlayingHere =
                        isItemPlaying && activePlayback?.entry.kind === 'ayah';
                      const repKey = `${node.id}__${item.id}`;
                      const isDua = item.kind === 'dua';
                      const isNote=item.kind==='note';
                      const isWritten=isDua||isNote;
                      const isWholeSurah=!isWritten&&item.ayahNumber===1&&(item.ayahEnd??1)===SURAHS_META.find(m=>m.number===item.surahNumber)?.versesCount;
                      const isCover=isWholeSurah&&(item.ayahEnd??1)>15;
                      const isRun = !isWritten && item.ayahEnd != null && item.ayahEnd !== item.ayahNumber;
                      const cardKind: FlowKind = isNote ? 'note' : isDua ? 'dua' : isWholeSurah ? 'surah' : isRun ? 'ayat' : 'ayah';


                      const editActions = (
                        <div className="flex items-center justify-end gap-0.5 opacity-60 group-hover/card:opacity-100 transition-opacity">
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

                      const title = cardTitle(item);
                                            const body = isCover ? '' : isDua ? `«${item.text}»` : isNote ? item.text : numberedText(item);
                      return {
                        key: item.id,
                        group: cardKind === 'surah' ? 'سور' : cardKind === 'ayah' || cardKind === 'ayat' ? 'آيات' : cardKind === 'note' ? 'ملاحظات' : isZikr(item.text) ? 'ذكر' : 'أدعية',
                        label: title || autoTitle(item.text) || FLOW_KIND_LABEL[cardKind],
                        count: isNote ? undefined : { n: item.doneOn === todayKey() ? item.repetitions || 1 : item.tapped?.day === todayKey() ? item.tapped.n : 0, total: item.repetitions || 1 },
                        text: body,
                        textClass: 'font-quran text-[15px] text-center',
                        lineHeight: 32,
                        extra: isCover ? undefined : item.virtue,
                        render: ({ chunk, first, last, isExtra }) => (
                          <div className="@container group/card h-full">
                          <div className="aan-card h-full flex flex-col">
                            {/* نطاق العنوان: في كل الأوراق */}
                            <div className="shrink-0 h-[15%] flex items-end justify-center pb-1">
                              <PageTitle title={title || autoTitle(item.text) || FLOW_KIND_LABEL[cardKind]} onSave={(t) => patchItem(node.id, item.id, { title: t })} />
                            </div>
                            <div className={`mt-[26px] flex-1 min-h-0 flex flex-col ${isCover ? '' : `aan-ruled ${isExtra ? 'aan-ruled-x' : ''}`}`}>
                            <div dir="rtl" className="flex-1 min-h-0 overflow-hidden flex items-start">
                            <div className={`w-full flex items-center justify-center gap-1.5 ${isCover ? 'h-full' : ''}`}>
                              {isCover ? (
                                <SurahBookCover name={item.surahName} onClick={() => onOpenVerseInQuran?.(item.surahNumber, 1)} />
                              ) : isExtra ? (
                                <p className="font-quran text-[13px] leading-[28px] @max-[272px]:text-[12px] @max-[272px]:leading-[26px] text-center text-[#5F6562] dark:text-[#A69E91] select-text">{chunk}</p>
                              ) : isWritten ? (
                                <p className="font-quran text-[15px] leading-[32px] @max-[272px]:text-[13px] @max-[272px]:leading-[26px] text-center text-[#1B1A18] dark:text-[#F3EFE7] select-text">{chunk}</p>
                              ) : item.text ? (
                                <>
                                  <FlowAyahBracket side="right" className={`w-3 h-7 shrink-0 text-[#2A2825]/80 dark:text-[#E8E2D6]/80 ${first ? '' : 'invisible'}`} />
                                  <p className="flex-1 font-quran text-[15px] leading-[32px] @max-[272px]:text-[13px] @max-[272px]:leading-[26px] text-center text-[#1B1A18] dark:text-[#F3EFE7] select-text">{chunk}</p>
                                  <FlowAyahBracket side="left" className={`w-3 h-7 shrink-0 text-[#2A2825]/80 dark:text-[#E8E2D6]/80 ${last ? '' : 'invisible'}`} />
                                </>
                              ) : (
                                <p className="font-quran text-[11.5px] text-center text-[#8A857C] py-3">يُجلب النص من المصحف…</p>
                              )}
                            </div>
                            </div>
                            {/* الرموز كلها تحت آخر سطر (السطر الأخير على ٩٤٪ من ارتفاع الورقة) */}
                            <div dir="ltr" className="shrink-0 h-[7%] flex items-center">
                              {/* رقم الصفحة، ثم ٢٠ بكسل وخط و٢٠ بكسل، ثم إعدادات الصفحة */}
                              <span className="shrink-0 font-alexandria font-bold tabular-nums leading-none text-[#1B1A18] dark:text-[#F3EFE7]" style={{ fontSize: 22 }}>{toAr(idx + 1)}</span>
                              <span aria-hidden="true" className="shrink-0 mx-[20px] w-px h-5 bg-current opacity-30" />
                              {isWritten ? (
                                isNote ? <span /> : <span className="flex justify-start"><DuaRefsMark refs={item.refs} text={item.text} onChange={(refs) => patchItem(node.id, item.id, { refs })} /></span>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  {item.refs?.length ? <DuaRefsMark refs={item.refs} text={item.text} /> : null}
                                  <SourceMark verified={item.verified} surah={item.surahName} from={item.ayahNumber} to={item.ayahEnd ?? item.ayahNumber}
                                    onOpen={onOpenVerseInQuran ? () => onOpenVerseInQuran(item.surahNumber, item.ayahNumber) : undefined} />
                                  <VerseCheckMark verified={item.verified} onUseMushaf={() => handleUseMushafText(node.id, item)} />
                                </div>
                              )}
                              <span className="ms-auto flex items-center gap-1">
                                {editActions}
                                <button type="button" onClick={() => handleDeleteItem(node.id, item.id)} title="حذف البطاقة" aria-label="حذف البطاقة"
                                  className="shrink-0 w-6 h-6 flex items-center justify-center text-[#8A857C] hover:text-[#B93829] cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                              </span>
                            </div>
                            </div>
                          </div>
                          </div>
                        ),
                      };
                      })}
                    />
                  )}
              </div>
            </div>
            </React.Fragment>
          );
        })}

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

              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer"><input type="checkbox" checked={rotation === 'card'} onChange={() => pickRotation('card')} className="accent-neutral-800"/><span className="text-xs font-bold">كل بطاقة بقارئ مختلف</span></label>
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

              {pickerTab==='import'?<FlowImageImport onImport={(title,items)=>{const id=pickerTarget.nodeId;onChangeFlowState(prev=>({...prev,nodes:prev.nodes.map(n=>n.id===id?{...n,title,items:[...n.items,...items]}:n)}));setOpened({[id]:true});setPickerTarget(null)}}/>:pickerTab==='dua'?<div className="p-4 space-y-2"><textarea className="w-full border rounded p-2" rows={5} placeholder="نص الدعاء" value={duaDraft} onChange={e=>setDuaDraft(e.target.value)}/><button type="button" disabled={!duaDraft.trim()} className="bg-black text-white rounded px-3 py-2 text-xs" onClick={()=>{const id=pickerTarget.nodeId;const item:AyahFlowItem={id:makeId('fi'),kind:'dua',text:duaDraft.trim(),surahNumber:0,ayahNumber:0,surahName:'',repetitions:pickerReps};onChangeFlowState(prev=>({...prev,nodes:prev.nodes.map(n=>n.id===id?{...n,items:[...n.items,item]}:n)}));setPickerTarget(null)}}>إضافة الدعاء</button></div>:pickerTab === 'library' ? (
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
