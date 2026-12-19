import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  Link2,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Workflow,
  X,
} from 'lucide-react';
import type {
  PaperFolioState,
  SahifaBook,
  StudioEphemeraItem,
  WallBoardCard,
  WaraqFlowGroup,
  WaraqFlowMode,
  WaraqFlowProject,
  WaraqFlowState,
  WaraqFlowTask,
  WaraqLinkedItemRef,
  WaraqPaperTrack,
  WaraqQuranGroupUnit,
  WaraqQuranTaskUnit,
} from '../types/sahifa';
import {
  WARAQ_BOOKMARK_COLORS,
  WARAQ_MODE_META,
  WARAQ_QURAN_GROUP_UNITS,
  WARAQ_QURAN_TASK_UNITS,
  WARAQ_TRACK_META,
} from '../data/sahifaData';

export type WaraqLinkTarget =
  | { level: 'project'; projectId: string; title: string }
  | { level: 'group'; projectId: string; groupId: string; title: string }
  | { level: 'task'; projectId: string; groupId: string; taskId: string; title: string };

interface WaraqFlowModalProps {
  open: boolean;
  waraqFlow: WaraqFlowState;
  books: SahifaBook[];
  ephemeraItems: StudioEphemeraItem[];
  wallCards: WallBoardCard[];
  paperFolio: PaperFolioState;
  isNoir: boolean;
  isEvening: boolean;
  onClose: () => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (input: Omit<WaraqFlowProject, 'id' | 'createdAt'>) => WaraqFlowProject;
  onUpdateProject: (projectId: string, patch: Partial<WaraqFlowProject>) => void;
  onDeleteProject: (projectId: string) => void;
  onAddGroup: (
    projectId: string,
    groupInput: Omit<WaraqFlowGroup, 'id' | 'tasks' | 'linkedItems'>,
    createNewFolioSection?: boolean
  ) => string;
  onUpdateGroup: (projectId: string, groupId: string, patch: Partial<WaraqFlowGroup>) => void;
  onDeleteGroup: (projectId: string, groupId: string) => void;
  onAddTask: (
    projectId: string,
    groupId: string,
    taskInput: Omit<WaraqFlowTask, 'id' | 'completed' | 'linkedItems'>
  ) => string;
  onToggleTask: (projectId: string, groupId: string, taskId: string) => void;
  onDeleteTask: (projectId: string, groupId: string, taskId: string) => void;
  onLinkItem: (
    target:
      | { level: 'project'; projectId: string }
      | { level: 'group'; projectId: string; groupId: string }
      | { level: 'task'; projectId: string; groupId: string; taskId: string },
    item: Omit<WaraqLinkedItemRef, 'id'>
  ) => void;
  onUnlinkItem: (
    target:
      | { level: 'project'; projectId: string }
      | { level: 'group'; projectId: string; groupId: string }
      | { level: 'task'; projectId: string; groupId: string; taskId: string },
    linkId: string
  ) => void;
  onJumpToBook: (bookId: string) => void;
  onJumpToFolioSection: (sectionId?: string) => void;
  onJumpToWallBoard: () => void;
  onJumpToEphemera: (itemId: string) => void;
}

type WaraqTab = 'flow' | 'matrix' | 'create';
type LinkerTab = 'ephemera' | 'folio' | 'wall' | 'book_page';

/** Bespoke schematic icons faithful to the user's paper-hierarchy diagram */
function AccordionBinderSvg({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 40" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 24L20 35L43 21L28 10L5 24Z"
        fill="#1E1D1B"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M12 22L24 9L34 16L22 29L12 22Z" fill="#F4EEE2" stroke="#9B8E7A" strokeWidth="1" />
      <path d="M16 24L28 11L37 17.5L25 30.5L16 24Z" fill="#FBF7EE" stroke="#9B8E7A" strokeWidth="1" />
      <path d="M20 26L32 13L40 19L28 32L20 26Z" fill="#EFE7D6" stroke="#8C7E6A" strokeWidth="1" />
      <path d="M24 28L35 16L42 21L31 33L24 28Z" fill="#FAF6EC" stroke="#8C7E6A" strokeWidth="1" />
    </svg>
  );
}

function ManilaFolderSvg({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 44" fill="none" className={className} aria-hidden="true">
      <path
        d="M7 6H29V15H33V38H7V6Z"
        fill="#DFC496"
        stroke="#A48552"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="9" y="8" width="18" height="27" fill="#FAF7F0" stroke="#C9B99B" strokeWidth="0.9" />
      <path
        d="M6 9H27V39H6V9Z"
        fill="#E5CB9E"
        stroke="#9D7E4A"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BoundNotebookSvg({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 44" fill="none" className={className} aria-hidden="true">
      <rect
        x="8"
        y="4"
        width="25"
        height="34"
        rx="2.5"
        fill="#F4F1EA"
        stroke="#9E9689"
        strokeWidth="1.4"
      />
      <line x1="12" y1="4" x2="12" y2="38" stroke="#C5BEB2" strokeWidth="1.2" />
      <line x1="28.5" y1="4" x2="28.5" y2="38" stroke="#ACA497" strokeWidth="1.5" />
      <path d="M13 38V42.5L15 40.8L17 42.5V38" fill="#C9A356" />
    </svg>
  );
}

function PaperStackSvg({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
      <rect
        x="7"
        y="9"
        width="22"
        height="29"
        transform="rotate(-5 7 9)"
        fill="#E9E5DC"
        stroke="#B0A89B"
        strokeWidth="1.1"
      />
      <rect
        x="15"
        y="10"
        width="22"
        height="29"
        transform="rotate(4 15 10)"
        fill="#F1EDE5"
        stroke="#B0A89B"
        strokeWidth="1.1"
      />
      <rect
        x="11"
        y="7"
        width="22"
        height="30"
        fill="#FCFBF8"
        stroke="#9A9285"
        strokeWidth="1.3"
      />
      <line x1="15" y1="14" x2="29" y2="14" stroke="#D7D0C3" strokeWidth="1" />
      <line x1="15" y1="19" x2="29" y2="19" stroke="#D7D0C3" strokeWidth="1" />
      <line x1="15" y1="24" x2="25" y2="24" stroke="#D7D0C3" strokeWidth="1" />
    </svg>
  );
}

function BookmarkSectionSvg({
  color = '#C9A356',
  className = 'w-7 h-7',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 36 40" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="24" height="28" rx="2" fill="#F5F1E8" stroke="#9E9689" strokeWidth="1.3" />
      <path d="M18 4H26V24L22 20.5L18 24V4Z" fill={color} stroke="#1B1917" strokeWidth="0.9" />
      <line x1="10" y1="14" x2="15" y2="14" stroke="#C5BEB2" strokeWidth="1.2" />
      <line x1="10" y1="19" x2="15" y2="19" stroke="#C5BEB2" strokeWidth="1.2" />
      <line x1="10" y1="24" x2="16" y2="24" stroke="#C5BEB2" strokeWidth="1.2" />
    </svg>
  );
}

export const WaraqFlowModal: React.FC<WaraqFlowModalProps> = ({
  open,
  waraqFlow,
  books,
  ephemeraItems,
  wallCards,
  paperFolio,
  isNoir,
  isEvening,
  onClose,
  onSelectProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onAddGroup,
  onUpdateGroup,
  onDeleteGroup,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onLinkItem,
  onUnlinkItem,
  onJumpToBook,
  onJumpToFolioSection,
  onJumpToWallBoard,
  onJumpToEphemera,
}) => {
  const [activeTab, setActiveTab] = useState<WaraqTab>('flow');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState('');

  // Quick add group form state
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupQuranUnit, setNewGroupQuranUnit] = useState<WaraqQuranGroupUnit>('juz');
  const [newGroupBookmarkLabel, setNewGroupBookmarkLabel] = useState('');
  const [newGroupBookmarkColor, setNewGroupBookmarkColor] = useState(WARAQ_BOOKMARK_COLORS[0].hex);
  const [newGroupStartSheet, setNewGroupStartSheet] = useState('1');
  const [newGroupEndSheet, setNewGroupEndSheet] = useState('20');
  const [newGroupFolioSectionId, setNewGroupFolioSectionId] = useState<string>('__new__');

  // Quick add task form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskUnit, setNewTaskUnit] = useState('');
  const [newTaskQuranUnit, setNewTaskQuranUnit] = useState<WaraqQuranTaskUnit>('ayah');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // New project builder state
  const [builderTitle, setBuilderTitle] = useState('');
  const [builderSubtitle, setBuilderSubtitle] = useState('');
  const [builderMode, setBuilderMode] = useState<WaraqFlowMode>('story');
  const [builderTrack, setBuilderTrack] = useState<WaraqPaperTrack>('notebook');
  const [builderBookId, setBuilderBookId] = useState<string>(books[0]?.id || 'book_khatma');

  // Studio item linker drawer state
  const [linkTarget, setLinkTarget] = useState<WaraqLinkTarget | null>(null);
  const [linkerTab, setLinkerTab] = useState<LinkerTab>('ephemera');
  const [linkerSearch, setLinkerSearch] = useState('');
  const [pageLinkBookId, setPageLinkBookId] = useState<string>(books[0]?.id || 'book_khatma');
  const [pageLinkSheet, setPageLinkSheet] = useState('1');
  const [pageLinkSide, setPageLinkSide] = useState<'right' | 'left'>('right');
  const [pageLinkCaption, setPageLinkCaption] = useState('');

  const activeProject = useMemo(() => {
    return (
      waraqFlow.projects.find((p) => p.id === waraqFlow.activeProjectId) ||
      waraqFlow.projects[0] ||
      null
    );
  }, [waraqFlow.activeProjectId, waraqFlow.projects]);

  const activeGroup = useMemo(() => {
    if (!activeProject || activeProject.groups.length === 0) return null;
    return (
      activeProject.groups.find((g) => g.id === selectedGroupId) || activeProject.groups[0]
    );
  }, [activeProject, selectedGroupId]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return waraqFlow.projects;
    return waraqFlow.projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.subtitle || '').toLowerCase().includes(q) ||
        WARAQ_MODE_META[p.mode].projectLabel.includes(q)
    );
  }, [projectSearch, waraqFlow.projects]);

  const resolveLinkedItemInfo = (ref: WaraqLinkedItemRef) => {
    if (ref.kind === 'ephemera') {
      const item = ephemeraItems.find((e) => e.id === ref.refId);
      const hostName =
        item?.hostType === 'board'
          ? 'السبورة'
          : item?.hostType === 'desk'
            ? 'الطاولة'
            : item?.hostType === 'book_cover' || item?.hostType === 'book_page'
              ? books.find((b) => b.id === item.hostBookId)?.name || 'الدفتر'
              : 'الدفتر البني';
      return {
        title: ref.label || item?.label || 'عنصر ورقي مضاف',
        meta: item ? `عنصر مضاف · ${hostName}` : 'عنصر مضاف',
        excerpt: item?.noteText,
        icon: Sparkles,
      };
    }
    if (ref.kind === 'wall_card') {
      const card = wallCards.find((c) => c.id === ref.refId);
      return {
        title: ref.label || card?.title || 'بطاقة لوح جداري',
        meta: 'بطاقة اللوح الجداري',
        excerpt: card?.body,
        icon: Pin,
      };
    }
    if (ref.kind === 'folio_sheet') {
      const sheet = paperFolio.sheets.find((s) => s.id === ref.refId);
      const sec = paperFolio.sections.find(
        (s) => s.id === (sheet?.sectionId || ref.sectionId)
      );
      return {
        title: ref.label || sheet?.author || 'ورقة من ملف الأوراق',
        meta: `ملف أوراق · ${sec?.tabLabel || 'ملف الورق'}`,
        excerpt: sheet?.body,
        icon: FolderOpen,
      };
    }
    const book = books.find((b) => b.id === ref.refId);
    const sideLabel = ref.pageSide === 'left' ? 'يسار' : 'يمين';
    return {
      title: ref.label || `ورقة ${ref.sheetNumber ?? 1} (${sideLabel})`,
      meta: `صفحة دفتر · ${book?.name || 'الدفتر'}`,
      excerpt: undefined,
      icon: BookOpen,
    };
  };

  const handleJumpLinkedItem = (ref: WaraqLinkedItemRef) => {
    onClose();
    if (ref.kind === 'folio_sheet') {
      const sheet = paperFolio.sheets.find((s) => s.id === ref.refId);
      onJumpToFolioSection(sheet?.sectionId || ref.sectionId);
    } else if (ref.kind === 'wall_card') {
      onJumpToWallBoard();
    } else if (ref.kind === 'book_page') {
      onJumpToBook(ref.refId);
    } else if (ref.kind === 'ephemera') {
      onJumpToEphemera(ref.refId);
    }
  };

  const openLinkerFor = (target: WaraqLinkTarget) => {
    setLinkTarget(target);
    setLinkerSearch('');
    if (activeProject?.paperTrack === 'binder') {
      setLinkerTab('folio');
    } else {
      setLinkerTab('ephemera');
    }
    if (activeProject?.bookId) {
      setPageLinkBookId(activeProject.bookId);
    }
  };

  const currentTargetLinks = useMemo<WaraqLinkedItemRef[]>(() => {
    if (!linkTarget) return [];
    const proj = waraqFlow.projects.find((p) => p.id === linkTarget.projectId);
    if (!proj) return [];
    if (linkTarget.level === 'project') return proj.linkedItems;
    const grp = proj.groups.find((g) => g.id === linkTarget.groupId);
    if (!grp) return [];
    if (linkTarget.level === 'group') return grp.linkedItems;
    const tsk = grp.tasks.find((t) => t.id === linkTarget.taskId);
    return tsk?.linkedItems || [];
  }, [linkTarget, waraqFlow.projects]);

  const isAlreadyLinked = (kind: WaraqLinkedItemRef['kind'], refId: string) =>
    currentTargetLinks.some((x) => x.kind === kind && x.refId === refId);

  const toggleLinkItem = (item: Omit<WaraqLinkedItemRef, 'id'>) => {
    if (!linkTarget) return;
    const existing = currentTargetLinks.find(
      (x) =>
        x.kind === item.kind &&
        x.refId === item.refId &&
        (x.sheetNumber ?? null) === (item.sheetNumber ?? null) &&
        (x.pageSide ?? null) === (item.pageSide ?? null)
    );
    const cleanTarget =
      linkTarget.level === 'project'
        ? { level: 'project' as const, projectId: linkTarget.projectId }
        : linkTarget.level === 'group'
          ? { level: 'group' as const, projectId: linkTarget.projectId, groupId: linkTarget.groupId }
          : {
              level: 'task' as const,
              projectId: linkTarget.projectId,
              groupId: linkTarget.groupId,
              taskId: linkTarget.taskId,
            };

    if (existing) {
      onUnlinkItem(cleanTarget, existing.id);
    } else {
      onLinkItem(cleanTarget, item);
    }
  };

  const handleSubmitGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    const meta = WARAQ_MODE_META[activeProject.mode];
    const title = newGroupTitle.trim() || meta.defaultGroupTitle;
    const unitLabel =
      activeProject.mode === 'quran'
        ? WARAQ_QURAN_GROUP_UNITS.find((u) => u.id === newGroupQuranUnit)?.label || 'جزء'
        : activeProject.mode === 'time'
          ? 'أيام'
          : 'مجموعة أحداث';

    const createNewSec =
      activeProject.paperTrack === 'binder' && newGroupFolioSectionId === '__new__';

    const newId = onAddGroup(
      activeProject.id,
      {
        title,
        unitLabel,
        quranUnit: activeProject.mode === 'quran' ? newGroupQuranUnit : undefined,
        bookmarkLabel:
          activeProject.paperTrack === 'notebook'
            ? newGroupBookmarkLabel.trim() || `بوك مارك · ${title.slice(0, 18)}`
            : undefined,
        bookmarkColor:
          activeProject.paperTrack === 'notebook' ? newGroupBookmarkColor : undefined,
        startSheet:
          activeProject.paperTrack === 'notebook'
            ? Math.max(1, parseInt(newGroupStartSheet, 10) || 1)
            : undefined,
        endSheet:
          activeProject.paperTrack === 'notebook'
            ? Math.max(1, parseInt(newGroupEndSheet, 10) || 20)
            : undefined,
        folioSectionId:
          activeProject.paperTrack === 'binder' && !createNewSec
            ? newGroupFolioSectionId
            : undefined,
      },
      createNewSec
    );
    setSelectedGroupId(newId);
    setNewGroupTitle('');
    setNewGroupBookmarkLabel('');
    setAddingGroup(false);
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !activeGroup) return;
    const meta = WARAQ_MODE_META[activeProject.mode];
    const title = newTaskTitle.trim();
    if (!title) return;
    const unitLabel =
      activeProject.mode === 'quran'
        ? WARAQ_QURAN_TASK_UNITS.find((u) => u.id === newTaskQuranUnit)?.label || 'آية'
        : newTaskUnit.trim() || meta.taskLabel;

    onAddTask(activeProject.id, activeGroup.id, {
      title,
      unitLabel,
      quranUnit: activeProject.mode === 'quran' ? newTaskQuranUnit : undefined,
      notes: newTaskNotes.trim() || undefined,
    });
    setNewTaskTitle('');
    setNewTaskUnit('');
    setNewTaskNotes('');
  };

  const handleSubmitNewProject = (e: React.FormEvent) => {
    e.preventDefault();
    const meta = WARAQ_MODE_META[builderMode];
    const title = builderTitle.trim() || `مشروع ${meta.projectLabel} جديد`;
    const firstSecId = paperFolio.sections[0]?.id;

    const created = onCreateProject({
      title,
      subtitle:
        builderSubtitle.trim() ||
        `${meta.projectLabel} · ${WARAQ_TRACK_META[builderTrack].projectContainer}`,
      mode: builderMode,
      paperTrack: builderTrack,
      bookId: builderTrack === 'notebook' ? builderBookId : undefined,
      folioLinked: builderTrack === 'binder',
      linkedItems: [],
      groups: [
        {
          id: `wf_grp_init_${Date.now()}`,
          title: meta.defaultGroupTitle,
          unitLabel:
            builderMode === 'quran'
              ? 'جزء · ٢٠ صفحة'
              : builderMode === 'time'
                ? 'أيام'
                : 'مجموعة أحداث',
          quranUnit: builderMode === 'quran' ? 'juz' : undefined,
          bookmarkLabel:
            builderTrack === 'notebook' ? `بوك مارك ١ · ${meta.defaultGroupTitle}` : undefined,
          bookmarkColor: builderTrack === 'notebook' ? '#B68942' : undefined,
          startSheet: builderTrack === 'notebook' ? 1 : undefined,
          endSheet: builderTrack === 'notebook' ? 20 : undefined,
          folioSectionId: builderTrack === 'binder' ? firstSecId : undefined,
          linkedItems: [],
          tasks: [],
        },
      ],
    });
    setSelectedGroupId(created.groups[0]?.id || null);
    setBuilderTitle('');
    setBuilderSubtitle('');
    setActiveTab('flow');
  };

  const openBuilderWithPreset = (mode: WaraqFlowMode, track: WaraqPaperTrack) => {
    setBuilderMode(mode);
    setBuilderTrack(track);
    setActiveTab('create');
  };

  // Surface tokens aligned with Sahifa studio theme (zero backdrop-filter over WebGL!)
  const shellBg = isNoir
    ? 'bg-[#0C0C0E] text-[#ECE7DC] border-[#292B31]'
    : isEvening
      ? 'bg-[#161310] text-[#F2ECE2] border-[#342C24]'
      : 'bg-[#1E1915] text-[#F5EFE6] border-[#42382F]';
  const panelBg = isNoir
    ? 'bg-[#121317] border-[#24262C]'
    : isEvening
      ? 'bg-[#1D1915] border-[#312A22]'
      : 'bg-[#26201B] border-[#3C332B]';
  const subtleBg = isNoir
    ? 'bg-[#181A20] border-[#2A2D35]'
    : isEvening
      ? 'bg-[#241F1A] border-[#393027]'
      : 'bg-[#2F2822] border-[#473D34]';
  const mutedText = isNoir ? 'text-[#90959E]' : 'text-[#AFA290]';
  const accentText = isNoir ? 'text-[#E56320]' : 'text-[#D8B266]';
  const accentSolid = isNoir
    ? 'bg-[#E56320] hover:bg-[#F07232] text-[#0B0B0C] border-[#F07838]'
    : 'bg-[#C9A356] hover:bg-[#D8B467] text-[#18120A] border-[#DFC07D]';
  const radius = isNoir ? 'rounded-[4px]' : 'rounded-xl';
  const btnRadius = isNoir ? 'rounded-[3px]' : 'rounded-lg';

  const projectStats = (proj: WaraqFlowProject) => {
    let totalTasks = 0;
    let doneTasks = 0;
    let totalLinks = proj.linkedItems.length;
    for (const g of proj.groups) {
      totalLinks += g.linkedItems.length;
      for (const t of g.tasks) {
        totalTasks += 1;
        if (t.completed) doneTasks += 1;
        totalLinks += t.linkedItems.length;
      }
    }
    return { totalTasks, doneTasks, totalLinks };
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2.5 sm:p-5"
          dir="rtl"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full max-w-[1160px] h-[90vh] max-h-[820px] border shadow-[0_32px_90px_-16px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden ${radius} ${shellBg}`}
          >
            {/* TOP WINDOW BAR */}
            <div className="px-4 sm:px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 border flex items-center justify-center shrink-0 ${btnRadius} ${subtleBg}`}
                >
                  <Workflow className={`w-4 h-4 ${accentText}`} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                      ورق فلو
                    </h2>
                    <span className={`text-[11px] hidden sm:inline ${mutedText}`}>
                      · هيكل ترابط الإضافات الورقية بالحدث والمشروع
                    </span>
                  </div>
                </div>
              </div>

              {/* Segmented Workspace Tabs */}
              <div className={`flex items-center gap-1 p-1 border ${btnRadius} ${panelBg}`}>
                {(
                  [
                    { id: 'flow', label: 'تدفق المشروع', icon: Workflow },
                    { id: 'matrix', label: 'هيكل الترابط', icon: Layers },
                    { id: 'create', label: 'مشروع جديد', icon: Plus },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-8 px-3 text-xs font-display font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${btnRadius} ${
                        active
                          ? accentSolid
                          : `${mutedText} hover:text-white hover:bg-white/5`
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onClose}
                title="إغلاق ورق فلو"
                aria-label="إغلاق ورق فلو"
                className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors shrink-0 ${btnRadius} ${subtleBg} hover:border-white/30`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* BODY */}
            {activeTab === 'flow' && (
              <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
                {/* PROJECTS SIDEBAR (256px) */}
                <aside
                  className={`w-full md:w-[260px] shrink-0 border-b md:border-b-0 md:border-l border-white/10 flex flex-col max-h-[180px] md:max-h-none ${panelBg}`}
                >
                  <div className="p-3 border-b border-white/10 flex items-center gap-2">
                    <div
                      className={`flex-1 h-8 px-2.5 border flex items-center gap-1.5 ${btnRadius} ${subtleBg}`}
                    >
                      <Search className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} />
                      <input
                        type="text"
                        value={projectSearch}
                        onChange={(e) => setProjectSearch(e.target.value)}
                        placeholder="بحث في المشاريع..."
                        className="w-full bg-transparent text-xs outline-none placeholder:text-white/35"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('create')}
                      title="إنشاء مشروع جديد"
                      className={`w-8 h-8 border flex items-center justify-center cursor-pointer shrink-0 ${btnRadius} ${accentSolid}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {filteredProjects.map((proj) => {
                      const active = activeProject?.id === proj.id;
                      const modeMeta = WARAQ_MODE_META[proj.mode];
                      const trackMeta = WARAQ_TRACK_META[proj.paperTrack];
                      const stats = projectStats(proj);
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => {
                            onSelectProject(proj.id);
                            setSelectedGroupId(proj.groups[0]?.id || null);
                          }}
                          className={`w-full text-right p-2.5 border transition-colors cursor-pointer ${btnRadius} ${
                            active
                              ? isNoir
                                ? 'bg-[#1D1714] border-[#E56320]'
                                : 'bg-[#2B231A] border-[#C9A356]'
                              : `${subtleBg} hover:border-white/25`
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-display text-xs font-bold leading-snug truncate">
                              {proj.title}
                            </span>
                            {proj.paperTrack === 'notebook' ? (
                              <BookOpen className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${accentText}`} />
                            ) : (
                              <FolderOpen className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${accentText}`} />
                            )}
                          </div>
                          <div className={`mt-1 text-[11px] flex items-center gap-1.5 ${mutedText}`}>
                            <span>{modeMeta.projectLabel}</span>
                            <span>·</span>
                            <span>{trackMeta.projectContainer}</span>
                          </div>
                          <div
                            className={`mt-1.5 text-[10px] font-mono tabular-nums flex items-center justify-between ${mutedText}`}
                          >
                            <span>
                              {stats.doneTasks}/{stats.totalTasks} مهمة
                            </span>
                            <span>{stats.totalLinks} ورق مربوط</span>
                          </div>
                        </button>
                      );
                    })}

                    {filteredProjects.length === 0 && (
                      <div className={`py-8 text-center text-xs ${mutedText}`}>
                        لا توجد مشاريع مطابقة
                      </div>
                    )}
                  </div>
                </aside>

                {/* MAIN FLOW CANVAS */}
                {!activeProject ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                    <Workflow className={`w-8 h-8 ${accentText}`} />
                    <p className="font-display text-sm font-bold">لا يوجد مشروع مفتوح بعد</p>
                    <p className={`text-xs max-w-sm ${mutedText}`}>
                      ابدأ بإنشاء مشروع (قصة، قرآن، أو شهر) واربطه بدفتر أو مجلد ملفات لتتبع أوراقك.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('create')}
                      className={`h-9 px-4 border text-xs font-display font-bold cursor-pointer ${btnRadius} ${accentSolid}`}
                    >
                      إنشاء أول مشروع
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                    {/* LEVEL 1 HEADER BAR: مشروع (دفتر / مجلد ملفات) */}
                    {(() => {
                      const modeMeta = WARAQ_MODE_META[activeProject.mode];
                      const trackMeta = WARAQ_TRACK_META[activeProject.paperTrack];
                      const boundBook = books.find((b) => b.id === activeProject.bookId);
                      const stats = projectStats(activeProject);

                      return (
                        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 shrink-0 space-y-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="shrink-0 mt-0.5">
                                {activeProject.paperTrack === 'notebook' ? (
                                  <BoundNotebookSvg className="w-9 h-9" />
                                ) : (
                                  <AccordionBinderSvg className="w-10 h-9" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className={`text-[11px] flex flex-wrap items-center gap-1.5 ${mutedText}`}>
                                  <span className={`font-semibold ${accentText}`}>١. مشروع</span>
                                  <span>·</span>
                                  <span>
                                    {modeMeta.axisLabel}: {modeMeta.projectLabel}
                                  </span>
                                  <span>·</span>
                                  <span>{trackMeta.projectContainer}</span>
                                </div>
                                <h3 className="font-display text-base font-bold truncate mt-0.5">
                                  {activeProject.title}
                                </h3>
                                {activeProject.subtitle && (
                                  <p className={`text-xs truncate ${mutedText}`}>
                                    {activeProject.subtitle}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Physical container selector + jump to 3D studio */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {activeProject.paperTrack === 'notebook' ? (
                                <select
                                  value={activeProject.bookId || ''}
                                  onChange={(e) =>
                                    onUpdateProject(activeProject.id, { bookId: e.target.value })
                                  }
                                  aria-label="الدفتر المرتبط بالمشروع"
                                  className={`h-8 px-2.5 border text-xs outline-none cursor-pointer ${btnRadius} ${subtleBg}`}
                                >
                                  {books.map((b) => (
                                    <option key={b.id} value={b.id} className="bg-[#151412] text-white">
                                      دفتر: {b.name}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span
                                  className={`h-8 px-2.5 border text-xs flex items-center gap-1.5 ${btnRadius} ${subtleBg}`}
                                >
                                  <FolderOpen className={`w-3.5 h-3.5 ${accentText}`} />
                                  <span>مجلد ملفات الاستوديو ({paperFolio.sections.length} ملفات)</span>
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  if (activeProject.paperTrack === 'notebook' && boundBook) {
                                    onJumpToBook(boundBook.id);
                                  } else {
                                    onJumpToFolioSection(activeGroup?.folioSectionId);
                                  }
                                }}
                                className={`h-8 px-3 border text-xs font-display font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${btnRadius} ${subtleBg} hover:border-white/30`}
                              >
                                <ExternalLink className={`w-3.5 h-3.5 ${accentText}`} />
                                <span>
                                  {activeProject.paperTrack === 'notebook'
                                    ? 'فتح الدفتر'
                                    : 'فتح المجلد'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  openLinkerFor({
                                    level: 'project',
                                    projectId: activeProject.id,
                                    title: `المشروع: ${activeProject.title}`,
                                  })
                                }
                                className={`h-8 px-3 border text-xs font-display font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${btnRadius} ${accentSolid}`}
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>ربط ورق</span>
                              </button>

                              {waraqFlow.projects.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteProject(activeProject.id)}
                                  title="حذف المشروع"
                                  className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${subtleBg} hover:text-red-400 hover:border-red-400/50`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Project-level linked papers & quick summary bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={mutedText}>إضافات مربوطة بالمشروع:</span>
                              {activeProject.linkedItems.length === 0 ? (
                                <span className={`italic ${mutedText}`}>لا توجد إضافات على مستوى المشروع</span>
                              ) : (
                                activeProject.linkedItems.map((ref) => {
                                  const info = resolveLinkedItemInfo(ref);
                                  return (
                                    <span
                                      key={ref.id}
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 border ${btnRadius} ${subtleBg}`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleJumpLinkedItem(ref)}
                                        className="hover:underline cursor-pointer flex items-center gap-1"
                                        title={`انتقال إلى ${info.title}`}
                                      >
                                        <FileText className={`w-3 h-3 ${accentText}`} />
                                        <span>{info.title}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUnlinkItem(
                                            { level: 'project', projectId: activeProject.id },
                                            ref.id
                                          )
                                        }
                                        title="فك الربط"
                                        className="opacity-60 hover:opacity-100 cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  );
                                })
                              )}
                            </div>
                            <div className={`font-mono tabular-nums ${mutedText}`}>
                              {activeProject.groups.length} مجموعات · {stats.doneTasks}/
                              {stats.totalTasks} مهام · {stats.totalLinks} ورق
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* LEVEL 2 & LEVEL 3 CONNECTED FLOW COLUMNS */}
                    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                      {/* COLUMN 2 (RIGHT IN RTL): مجموعة مهام مترابطة (قسم بوك مارك / ملف أوراق) */}
                      <section className="lg:col-span-5 border-b lg:border-b-0 lg:border-l border-white/10 flex flex-col min-h-0 overflow-hidden">
                        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-display font-bold">
                              <span className={accentText}>٢.</span>
                              <span>مجموعة مهام مترابطة</span>
                            </div>
                            <p className={`text-[11px] truncate ${mutedText}`}>
                              {WARAQ_MODE_META[activeProject.mode].groupLabel} ·{' '}
                              {WARAQ_TRACK_META[activeProject.paperTrack].groupContainer}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAddingGroup((v) => !v)}
                            className={`h-7 px-2.5 border text-[11px] font-display font-semibold flex items-center gap-1 cursor-pointer shrink-0 ${btnRadius} ${subtleBg} hover:border-white/30`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>إضافة</span>
                          </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-3 space-y-2">
                          {/* Inline New Group Form */}
                          {addingGroup && (
                            <form
                              onSubmit={handleSubmitGroup}
                              className={`p-3 border space-y-2.5 ${btnRadius} ${panelBg}`}
                            >
                              <input
                                type="text"
                                value={newGroupTitle}
                                onChange={(e) => setNewGroupTitle(e.target.value)}
                                placeholder={WARAQ_MODE_META[activeProject.mode].defaultGroupTitle}
                                className={`w-full h-8 px-2.5 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                                autoFocus
                              />

                              {activeProject.mode === 'quran' && (
                                <div className="grid grid-cols-2 gap-1">
                                  {WARAQ_QURAN_GROUP_UNITS.map((u) => (
                                    <button
                                      key={u.id}
                                      type="button"
                                      onClick={() => setNewGroupQuranUnit(u.id)}
                                      className={`h-7 px-2 border text-[11px] cursor-pointer ${btnRadius} ${
                                        newGroupQuranUnit === u.id ? accentSolid : subtleBg
                                      }`}
                                    >
                                      {u.label}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {activeProject.paperTrack === 'notebook' ? (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    value={newGroupBookmarkLabel}
                                    onChange={(e) => setNewGroupBookmarkLabel(e.target.value)}
                                    placeholder="اسم البوك مارك (قسم الدفتر)..."
                                    className={`w-full h-8 px-2.5 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                                  />
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      {WARAQ_BOOKMARK_COLORS.map((c) => (
                                        <button
                                          key={c.hex}
                                          type="button"
                                          onClick={() => setNewGroupBookmarkColor(c.hex)}
                                          title={c.label}
                                          className={`w-5 h-5 rounded-full border cursor-pointer ${
                                            newGroupBookmarkColor === c.hex
                                              ? 'border-white scale-110'
                                              : 'border-white/20'
                                          }`}
                                          style={{ backgroundColor: c.hex }}
                                        />
                                      ))}
                                    </div>
                                    <div className="flex items-center gap-1 text-[11px] font-mono">
                                      <span className={mutedText}>ص</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={newGroupStartSheet}
                                        onChange={(e) => setNewGroupStartSheet(e.target.value)}
                                        className={`w-12 h-7 px-1.5 border text-center outline-none ${btnRadius} ${subtleBg}`}
                                      />
                                      <span className={mutedText}>–</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={newGroupEndSheet}
                                        onChange={(e) => setNewGroupEndSheet(e.target.value)}
                                        className={`w-12 h-7 px-1.5 border text-center outline-none ${btnRadius} ${subtleBg}`}
                                      />
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <select
                                  value={newGroupFolioSectionId}
                                  onChange={(e) => setNewGroupFolioSectionId(e.target.value)}
                                  className={`w-full h-8 px-2.5 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                                >
                                  <option value="__new__" className="bg-[#151412] text-white">
                                    + إنشاء ملف أوراق جديد في المجلد
                                  </option>
                                  {paperFolio.sections.map((sec) => (
                                    <option
                                      key={sec.id}
                                      value={sec.id}
                                      className="bg-[#151412] text-white"
                                    >
                                      ربط بـ: {sec.tabLabel} — {sec.verticalTitle}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <div className="flex items-center justify-end gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setAddingGroup(false)}
                                  className={`h-7 px-2.5 border text-[11px] cursor-pointer ${btnRadius} ${subtleBg}`}
                                >
                                  إلغاء
                                </button>
                                <button
                                  type="submit"
                                  className={`h-7 px-3 border text-[11px] font-display font-bold cursor-pointer ${btnRadius} ${accentSolid}`}
                                >
                                  حفظ المجموعة
                                </button>
                              </div>
                            </form>
                          )}

                          {/* Group List */}
                          {activeProject.groups.map((grp) => {
                            const selected = activeGroup?.id === grp.id;
                            const doneCount = grp.tasks.filter((t) => t.completed).length;
                            const folioSec = paperFolio.sections.find(
                              (s) => s.id === grp.folioSectionId
                            );
                            const totalGrpLinks =
                              grp.linkedItems.length +
                              grp.tasks.reduce((acc, t) => acc + t.linkedItems.length, 0);

                            return (
                              <div
                                key={grp.id}
                                onClick={() => setSelectedGroupId(grp.id)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') setSelectedGroupId(grp.id);
                                }}
                                className={`p-3 border transition-colors cursor-pointer ${btnRadius} ${
                                  selected
                                    ? isNoir
                                      ? 'bg-[#1D1714] border-[#E56320]'
                                      : 'bg-[#2B231A] border-[#C9A356]'
                                    : `${panelBg} hover:border-white/25`
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    {activeProject.paperTrack === 'notebook' ? (
                                      <BookmarkSectionSvg
                                        color={grp.bookmarkColor || '#C9A356'}
                                        className="w-7 h-7 shrink-0"
                                      />
                                    ) : (
                                      <ManilaFolderSvg className="w-7 h-7 shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-display text-xs font-bold leading-snug">
                                        {grp.title}
                                      </div>
                                      <div className={`mt-0.5 text-[11px] flex flex-wrap items-center gap-1.5 ${mutedText}`}>
                                        {grp.unitLabel && <span>{grp.unitLabel}</span>}
                                        {activeProject.paperTrack === 'notebook' && (
                                          <>
                                            <span>·</span>
                                            <span className="font-mono tabular-nums">
                                              ص {grp.startSheet ?? 1}–{grp.endSheet ?? 20}
                                            </span>
                                          </>
                                        )}
                                        {activeProject.paperTrack === 'binder' && folioSec && (
                                          <>
                                            <span>·</span>
                                            <span>{folioSec.tabLabel}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <ArrowLeft
                                    className={`w-3.5 h-3.5 shrink-0 mt-1 transition-opacity ${
                                      selected ? accentText : 'opacity-30'
                                    }`}
                                  />
                                </div>

                                <div
                                  className={`mt-2 pt-2 border-t border-white/8 flex items-center justify-between text-[10px] font-mono tabular-nums ${mutedText}`}
                                >
                                  <span>
                                    {doneCount}/{grp.tasks.length} مهمة · {totalGrpLinks} ورق
                                  </span>
                                  <div
                                    className="flex items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openLinkerFor({
                                          level: 'group',
                                          projectId: activeProject.id,
                                          groupId: grp.id,
                                          title: grp.title,
                                        })
                                      }
                                      title="ربط ورق بهذه المجموعة"
                                      className="px-1.5 py-0.5 hover:text-white cursor-pointer flex items-center gap-1"
                                    >
                                      <Link2 className="w-3 h-3" />
                                      <span>ربط</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteGroup(activeProject.id, grp.id)}
                                      title="حذف المجموعة"
                                      className="p-0.5 hover:text-red-400 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {activeProject.groups.length === 0 && (
                            <div className={`py-10 text-center text-xs space-y-2 ${mutedText}`}>
                              <p>لا توجد مجموعات مهام بعد في هذا المشروع.</p>
                              <button
                                type="button"
                                onClick={() => setAddingGroup(true)}
                                className={`h-8 px-3 border text-xs font-display font-semibold cursor-pointer ${btnRadius} ${accentSolid}`}
                              >
                                + إضافة أول مجموعة
                              </button>
                            </div>
                          )}
                        </div>
                      </section>

                      {/* COLUMN 3 (LEFT IN RTL): مهمة (حدث / آية-سورة قصيرة / ساعات) + ورق مربوط */}
                      <section className="lg:col-span-7 flex flex-col min-h-0 overflow-hidden">
                        {!activeGroup ? (
                          <div className={`flex-1 flex items-center justify-center text-xs ${mutedText}`}>
                            اختر مجموعة مهام من اليمين لعرض مهامها وأوراقها المربوطة
                          </div>
                        ) : (
                          <>
                            {/* Selected Group Container Control Strip */}
                            <div className="px-4 py-2.5 border-b border-white/10 shrink-0 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs font-display font-bold">
                                    <span className={accentText}>٣.</span>
                                    <span>
                                      مهمة ({WARAQ_MODE_META[activeProject.mode].taskLabel}) · ورق
                                    </span>
                                  </div>
                                  <p className={`text-[11px] truncate ${mutedText}`}>
                                    داخل: {activeGroup.title}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {activeProject.paperTrack === 'notebook' ? (
                                    <div className="flex items-center gap-1.5 text-[11px]">
                                      <Bookmark
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: activeGroup.bookmarkColor || '#C9A356' }}
                                      />
                                      <span className={mutedText}>
                                        {activeGroup.bookmarkLabel || 'بوك مارك'}
                                      </span>
                                      <span className={`font-mono tabular-nums ${mutedText}`}>
                                        (ص {activeGroup.startSheet ?? 1}–{activeGroup.endSheet ?? 20})
                                      </span>
                                    </div>
                                  ) : (
                                    <>
                                      <select
                                        value={activeGroup.folioSectionId || ''}
                                        onChange={(e) =>
                                          onUpdateGroup(activeProject.id, activeGroup.id, {
                                            folioSectionId: e.target.value || undefined,
                                          })
                                        }
                                        aria-label="ملف الأوراق المرتبط"
                                        className={`h-7 px-2 border text-[11px] outline-none ${btnRadius} ${subtleBg}`}
                                      >
                                        <option value="" className="bg-[#151412] text-white">
                                          اختر ملف أوراق...
                                        </option>
                                        {paperFolio.sections.map((s) => (
                                          <option
                                            key={s.id}
                                            value={s.id}
                                            className="bg-[#151412] text-white"
                                          >
                                            ملف: {s.tabLabel} — {s.verticalTitle}
                                          </option>
                                        ))}
                                      </select>
                                      {activeGroup.folioSectionId && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onClose();
                                            onJumpToFolioSection(activeGroup.folioSectionId);
                                          }}
                                          title="فتح ملف الأوراق في المنظور الأمامي"
                                          className={`h-7 px-2 border text-[11px] flex items-center gap-1 cursor-pointer ${btnRadius} ${subtleBg} hover:border-white/30`}
                                        >
                                          <ExternalLink className={`w-3 h-3 ${accentText}`} />
                                          <span>فتح</span>
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Group-level linked sheets */}
                              {activeGroup.linkedItems.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className={mutedText}>أوراق القسم:</span>
                                  {activeGroup.linkedItems.map((ref) => {
                                    const info = resolveLinkedItemInfo(ref);
                                    return (
                                      <span
                                        key={ref.id}
                                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 border ${btnRadius} ${subtleBg}`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => handleJumpLinkedItem(ref)}
                                          className="hover:underline cursor-pointer"
                                        >
                                          {info.title}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUnlinkItem(
                                              {
                                                level: 'group',
                                                projectId: activeProject.id,
                                                groupId: activeGroup.id,
                                              },
                                              ref.id
                                            )
                                          }
                                          className="opacity-60 hover:opacity-100 cursor-pointer"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Task List + Linked Papers */}
                            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                              {activeGroup.tasks.map((task) => (
                                <div
                                  key={task.id}
                                  className={`p-3 border transition-colors ${btnRadius} ${panelBg}`}
                                >
                                  <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onToggleTask(activeProject.id, activeGroup.id, task.id)
                                        }
                                        className="mt-0.5 cursor-pointer shrink-0"
                                        aria-label={
                                          task.completed ? 'إلغاء الإتمام' : 'تحديد كمكتمل'
                                        }
                                      >
                                        {task.completed ? (
                                          <CheckCircle2 className="w-4 h-4 text-[#4FA872]" />
                                        ) : (
                                          <Circle className={`w-4 h-4 ${mutedText}`} />
                                        )}
                                      </button>
                                      <div className="min-w-0">
                                        <div
                                          className={`font-display text-xs sm:text-[13px] font-semibold leading-snug ${
                                            task.completed ? 'line-through opacity-55' : ''
                                          }`}
                                        >
                                          {task.title}
                                        </div>
                                        <div
                                          className={`mt-0.5 text-[11px] flex flex-wrap items-center gap-1.5 ${mutedText}`}
                                        >
                                          {task.unitLabel && <span>{task.unitLabel}</span>}
                                          {task.notes && (
                                            <>
                                              <span>·</span>
                                              <span>{task.notes}</span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openLinkerFor({
                                            level: 'task',
                                            projectId: activeProject.id,
                                            groupId: activeGroup.id,
                                            taskId: task.id,
                                            title: task.title,
                                          })
                                        }
                                        className={`h-7 px-2 border text-[11px] font-display font-medium flex items-center gap-1 cursor-pointer ${btnRadius} ${subtleBg} hover:border-white/30`}
                                      >
                                        <Link2 className={`w-3 h-3 ${accentText}`} />
                                        <span>ربط ورق</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onDeleteTask(activeProject.id, activeGroup.id, task.id)
                                        }
                                        title="حذف المهمة"
                                        className={`w-7 h-7 border flex items-center justify-center cursor-pointer ${btnRadius} ${subtleBg} hover:text-red-400`}
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Linked Paper Additions for this Task / Event */}
                                  {task.linkedItems.length > 0 && (
                                    <div className="mt-2.5 pt-2.5 border-t border-white/8 space-y-1.5">
                                      {task.linkedItems.map((ref) => {
                                        const info = resolveLinkedItemInfo(ref);
                                        const Icon = info.icon;
                                        return (
                                          <div
                                            key={ref.id}
                                            className={`px-2.5 py-1.5 border flex items-center justify-between gap-2 text-xs ${btnRadius} ${subtleBg}`}
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <Icon className={`w-3.5 h-3.5 shrink-0 ${accentText}`} />
                                              <div className="min-w-0">
                                                <div className="text-[11px] font-semibold truncate">
                                                  {info.title}
                                                </div>
                                                <div className={`text-[10px] truncate ${mutedText}`}>
                                                  {info.meta}
                                                </div>
                                              </div>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() => handleJumpLinkedItem(ref)}
                                                className={`h-6 px-2 text-[10px] font-medium flex items-center gap-1 cursor-pointer hover:underline ${accentText}`}
                                              >
                                                <ExternalLink className="w-3 h-3" />
                                                <span>عرض</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onUnlinkItem(
                                                    {
                                                      level: 'task',
                                                      projectId: activeProject.id,
                                                      groupId: activeGroup.id,
                                                      taskId: task.id,
                                                    },
                                                    ref.id
                                                  )
                                                }
                                                title="فك الربط"
                                                className={`p-1 hover:text-red-400 cursor-pointer ${mutedText}`}
                                              >
                                                <Unlink className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ))}

                              {activeGroup.tasks.length === 0 && (
                                <div className={`py-8 text-center text-xs ${mutedText}`}>
                                  أضف أول {WARAQ_MODE_META[activeProject.mode].taskLabel} هنا ثم اربطه
                                  بأوراقك وعناصرك المضافة في الاستوديو.
                                </div>
                              )}
                            </div>

                            {/* Quick Add Task Footer Bar */}
                            <form
                              onSubmit={handleSubmitTask}
                              className={`p-3 border-t border-white/10 shrink-0 space-y-2 ${panelBg}`}
                            >
                              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                <input
                                  type="text"
                                  value={newTaskTitle}
                                  onChange={(e) => setNewTaskTitle(e.target.value)}
                                  placeholder={`إضافة ${WARAQ_MODE_META[activeProject.mode].taskLabel}...`}
                                  className={`flex-1 min-w-[160px] h-8 px-2.5 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                                />
                                {activeProject.mode === 'quran' ? (
                                  <select
                                    value={newTaskQuranUnit}
                                    onChange={(e) =>
                                      setNewTaskQuranUnit(e.target.value as WaraqQuranTaskUnit)
                                    }
                                    className={`h-8 px-2 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                                  >
                                    {WARAQ_QURAN_TASK_UNITS.map((u) => (
                                      <option
                                        key={u.id}
                                        value={u.id}
                                        className="bg-[#151412] text-white"
                                      >
                                        {u.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={newTaskUnit}
                                    onChange={(e) => setNewTaskUnit(e.target.value)}
                                    placeholder={
                                      activeProject.mode === 'time' ? 'مثال: ٢ ساعة' : 'حدث / مشهد'
                                    }
                                    className={`w-28 h-8 px-2.5 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                                  />
                                )}
                                <button
                                  type="submit"
                                  disabled={!newTaskTitle.trim()}
                                  className={`h-8 px-3 border text-xs font-display font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${btnRadius} ${accentSolid}`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>إضافة</span>
                                </button>
                              </div>
                              <input
                                type="text"
                                value={newTaskNotes}
                                onChange={(e) => setNewTaskNotes(e.target.value)}
                                placeholder="ملاحظة مختصرة (اختياري)..."
                                className={`w-full h-7 px-2.5 border text-[11px] outline-none ${btnRadius} ${subtleBg}`}
                              />
                            </form>
                          </>
                        )}
                      </section>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: EXACT HIERARCHY MATRIX FROM USER'S REFERENCE DIAGRAM */}
            {activeTab === 'matrix' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                <div className={`p-4 border flex flex-wrap items-center justify-between gap-3 ${btnRadius} ${panelBg}`}>
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold">
                      هيكل ترابط الإضافات الورقية بالحدث
                    </h3>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      اختر أي تقاطع بين نمط التنظيم (قصة · قرآن · زمن) والمسار الورقي (دفتر · مجلد ملفات) لإنشاء مشروع مطابق فوراً.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { mode: 'story', track: 'notebook', label: 'قصة ← دفتر' },
                        { mode: 'quran', track: 'notebook', label: 'قرآن ← دفتر' },
                        { mode: 'time', track: 'binder', label: 'شهر ← مجلد ملفات' },
                      ] as const
                    ).map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => openBuilderWithPreset(q.mode, q.track)}
                        className={`h-8 px-3 border text-xs font-display font-semibold cursor-pointer ${btnRadius} ${subtleBg} hover:border-white/35`}
                      >
                        + {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exact 6-Column RTL Matrix Matching the Reference Blueprint */}
                <div className={`border overflow-x-auto ${btnRadius} ${panelBg}`}>
                  <table className="w-full min-w-[760px] text-center border-collapse">
                    <thead>
                      <tr className="border-b border-white/15 text-xs font-display font-bold">
                        <th className={`p-3 border-l border-white/15 w-[17%] ${accentText}`}>
                          الهيكل
                        </th>
                        <th className="p-3 border-l border-white/10 w-[16%]">حسب التشغيل</th>
                        <th className="p-3 border-l border-white/10 w-[20%]">حسب التشغيل</th>
                        <th className="p-3 border-l border-white/15 w-[13%]">حسب الزمن</th>
                        <th className="p-3 border-l border-white/10 w-[17%]">مسار الدفتر</th>
                        <th className="p-3 w-[17%]">مسار مجلد الملفات</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs">
                      {/* ROW 1: مشروع */}
                      <tr className="border-b border-white/12">
                        <td className="p-4 border-l border-white/15 font-display text-sm font-bold">
                          مشروع
                        </td>
                        <td className="p-4 border-l border-white/10">
                          <button
                            type="button"
                            onClick={() => openBuilderWithPreset('story', 'notebook')}
                            className="font-display font-semibold hover:underline cursor-pointer"
                          >
                            قصة
                          </button>
                        </td>
                        <td className="p-4 border-l border-white/10">
                          <button
                            type="button"
                            onClick={() => openBuilderWithPreset('quran', 'notebook')}
                            className="font-display font-semibold hover:underline cursor-pointer"
                          >
                            قرآن
                          </button>
                        </td>
                        <td className="p-4 border-l border-white/15">
                          <button
                            type="button"
                            onClick={() => openBuilderWithPreset('time', 'binder')}
                            className="font-display font-semibold hover:underline cursor-pointer"
                          >
                            شهر
                          </button>
                        </td>
                        <td className="p-4 border-l border-white/10">
                          <div className="flex flex-col items-center gap-2">
                            <span className="font-display font-semibold">دفتر</span>
                            <BoundNotebookSvg className="w-11 h-11" />
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-center gap-2">
                            <span className="font-display font-semibold">مجلد ملفات</span>
                            <AccordionBinderSvg className="w-12 h-11" />
                          </div>
                        </td>
                      </tr>

                      {/* ROW 2: مجموعة مهام مترابطة */}
                      <tr className="border-b border-white/12">
                        <td className="p-4 border-l border-white/15 font-display text-sm font-bold">
                          مجموعة مهام مترابطة
                        </td>
                        <td className="p-4 border-l border-white/10">مجموعة أحداث</td>
                        <td className="p-4 border-l border-white/10 leading-relaxed">
                          ٢٠ صفحة \ جزء \ سور طويلة \ سور وسط
                        </td>
                        <td className="p-4 border-l border-white/15">أيام</td>
                        <td className="p-4 border-l border-white/10">
                          <div className="flex flex-col items-center gap-2">
                            <span>قسم من الدفتر (بوك مارك)</span>
                            <BookmarkSectionSvg color="#C9A356" className="w-9 h-9" />
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-center gap-2">
                            <span>ملف أوراق</span>
                            <ManilaFolderSvg className="w-10 h-11" />
                          </div>
                        </td>
                      </tr>

                      {/* ROW 3: مهمة */}
                      <tr>
                        <td className="p-4 border-l border-white/15 font-display text-sm font-bold">
                          مهمة
                        </td>
                        <td className="p-4 border-l border-white/10">حدث</td>
                        <td className="p-4 border-l border-white/10 leading-relaxed">
                          آية \ سور قصيرة أقل من صفحتين
                        </td>
                        <td className="p-4 border-l border-white/15">ساعات</td>
                        <td className="p-4 border-l border-white/10">
                          <div className="flex flex-col items-center gap-2">
                            <span>ورق</span>
                            <PaperStackSvg className="w-11 h-11" />
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-center gap-2">
                            <span>ورق</span>
                            <PaperStackSvg className="w-11 h-11" />
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: QUICK PROJECT BUILDER */}
            {activeTab === 'create' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex items-start justify-center">
                <form
                  onSubmit={handleSubmitNewProject}
                  className={`w-full max-w-[680px] p-5 border space-y-5 ${btnRadius} ${panelBg}`}
                >
                  <div>
                    <h3 className="font-display text-base font-bold">إنشاء مشروع جديد في ورق فلو</h3>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      حدّد نوع التنظيم والوعاء الورقي ليتشكّل الهيكل ثلاثي المستويات تلقائياً.
                    </p>
                  </div>

                  {/* Step 1: Mode */}
                  <div className="space-y-2">
                    <label className="text-xs font-display font-semibold block">
                      ١. نمط التشغيل أو الزمن
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'story', icon: Sparkles },
                          { id: 'quran', icon: BookOpen },
                          { id: 'time', icon: Clock },
                        ] as const
                      ).map(({ id, icon: Icon }) => {
                        const meta = WARAQ_MODE_META[id];
                        const active = builderMode === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setBuilderMode(id)}
                            className={`p-3 border text-right cursor-pointer transition-colors ${btnRadius} ${
                              active
                                ? isNoir
                                  ? 'bg-[#1D1714] border-[#E56320]'
                                  : 'bg-[#2B231A] border-[#C9A356]'
                                : `${subtleBg} hover:border-white/25`
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-display text-sm font-bold">
                                {meta.projectLabel}
                              </span>
                              <Icon className={`w-4 h-4 ${active ? accentText : mutedText}`} />
                            </div>
                            <div className={`mt-1 text-[11px] ${mutedText}`}>{meta.axisLabel}</div>
                            <div className={`mt-1.5 text-[10px] leading-relaxed ${mutedText}`}>
                              {meta.projectLabel} ← {meta.groupLabel} ← {meta.taskLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Paper Track */}
                  <div className="space-y-2">
                    <label className="text-xs font-display font-semibold block">
                      ٢. المسار الورقي في الاستوديو
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(
                        [
                          { id: 'notebook', Graphic: BoundNotebookSvg },
                          { id: 'binder', Graphic: AccordionBinderSvg },
                        ] as const
                      ).map(({ id, Graphic }) => {
                        const track = WARAQ_TRACK_META[id];
                        const active = builderTrack === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setBuilderTrack(id)}
                            className={`p-3.5 border text-right flex items-start gap-3 cursor-pointer transition-colors ${btnRadius} ${
                              active
                                ? isNoir
                                  ? 'bg-[#1D1714] border-[#E56320]'
                                  : 'bg-[#2B231A] border-[#C9A356]'
                                : `${subtleBg} hover:border-white/25`
                            }`}
                          >
                            <Graphic className="w-10 h-10 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-display text-sm font-bold">
                                {track.projectContainer}
                              </div>
                              <div className={`mt-0.5 text-[11px] ${mutedText}`}>
                                {track.projectContainer} ← {track.groupContainer} ←{' '}
                                {track.taskContainer}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 3: Name & Book Binding */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-display font-semibold block">
                        اسم المشروع
                      </label>
                      <input
                        type="text"
                        value={builderTitle}
                        onChange={(e) => setBuilderTitle(e.target.value)}
                        placeholder={`مثال: مشروع ${WARAQ_MODE_META[builderMode].projectLabel}`}
                        className={`w-full h-9 px-3 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                      />
                    </div>
                    {builderTrack === 'notebook' ? (
                      <div className="space-y-1.5">
                        <label className="text-xs font-display font-semibold block">
                          الدفتر المرتبط
                        </label>
                        <select
                          value={builderBookId}
                          onChange={(e) => setBuilderBookId(e.target.value)}
                          className={`w-full h-9 px-3 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                        >
                          {books.map((b) => (
                            <option key={b.id} value={b.id} className="bg-[#151412] text-white">
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <label className="text-xs font-display font-semibold block">
                          وصف مختصر (اختياري)
                        </label>
                        <input
                          type="text"
                          value={builderSubtitle}
                          onChange={(e) => setBuilderSubtitle(e.target.value)}
                          placeholder="مجلد الملفات وملفات الأوراق..."
                          className={`w-full h-9 px-3 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setActiveTab('flow')}
                      className={`h-9 px-4 border text-xs cursor-pointer ${btnRadius} ${subtleBg}`}
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className={`h-9 px-5 border text-xs font-display font-bold cursor-pointer ${btnRadius} ${accentSolid}`}
                    >
                      إنشاء المشروع وفتح التدفق
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* STUDIO PAPER & ITEM LINKER OVERLAY DRAWER */}
            <AnimatePresence>
              {linkTarget && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  className="absolute inset-0 z-20 bg-black/65 flex items-center justify-center p-4"
                  onPointerDown={(e) => {
                    if (e.target === e.currentTarget) setLinkTarget(null);
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.97, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: 8 }}
                    transition={{ duration: 0.15 }}
                    className={`w-full max-w-[620px] max-h-[82%] border shadow-2xl flex flex-col overflow-hidden ${radius} ${shellBg}`}
                  >
                    <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold flex items-center gap-2">
                          <Link2 className={`w-4 h-4 ${accentText}`} />
                          <span>ربط الأوراق والعناصر المضافة</span>
                        </div>
                        <p className={`text-[11px] truncate mt-0.5 ${mutedText}`}>
                          الوجهة: {linkTarget.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLinkTarget(null)}
                        className={`w-7 h-7 border flex items-center justify-center cursor-pointer ${btnRadius} ${subtleBg}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Linker Source Tabs */}
                    <div className="px-4 pt-3 pb-2 border-b border-white/10 space-y-2.5 shrink-0">
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'ephemera', label: `عناصر المشهد (${ephemeraItems.length})` },
                            { id: 'folio', label: `ملف الورق (${paperFolio.sheets.length})` },
                            { id: 'wall', label: `اللوح (${wallCards.length})` },
                            { id: 'book_page', label: 'ورقة دفتر' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setLinkerTab(t.id)}
                            className={`h-8 px-2 border text-[11px] font-display font-semibold cursor-pointer truncate ${btnRadius} ${
                              linkerTab === t.id ? accentSolid : subtleBg
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      {linkerTab !== 'book_page' && (
                        <div
                          className={`h-8 px-2.5 border flex items-center gap-1.5 ${btnRadius} ${subtleBg}`}
                        >
                          <Search className={`w-3.5 h-3.5 ${mutedText}`} />
                          <input
                            type="text"
                            value={linkerSearch}
                            onChange={(e) => setLinkerSearch(e.target.value)}
                            placeholder="تصفية الأوراق والعناصر..."
                            className="w-full bg-transparent text-xs outline-none placeholder:text-white/35"
                          />
                        </div>
                      )}
                    </div>

                    {/* Linker Content List */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                      {linkerTab === 'ephemera' &&
                        ephemeraItems
                          .filter(
                            (it) =>
                              !linkerSearch.trim() ||
                              it.label.toLowerCase().includes(linkerSearch.toLowerCase()) ||
                              (it.noteText || '')
                                .toLowerCase()
                                .includes(linkerSearch.toLowerCase())
                          )
                          .map((it) => {
                            const linked = isAlreadyLinked('ephemera', it.id);
                            return (
                              <button
                                key={it.id}
                                type="button"
                                onClick={() =>
                                  toggleLinkItem({
                                    kind: 'ephemera',
                                    refId: it.id,
                                  })
                                }
                                className={`w-full p-2.5 border text-right flex items-center justify-between gap-2 cursor-pointer transition-colors ${btnRadius} ${
                                  linked
                                    ? isNoir
                                      ? 'bg-[#1D1714] border-[#E56320]'
                                      : 'bg-[#2B231A] border-[#C9A356]'
                                    : `${panelBg} hover:border-white/25`
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">{it.label}</div>
                                  <div className={`text-[11px] truncate ${mutedText}`}>
                                    {it.noteText || `موضع: ${it.hostType}`}
                                  </div>
                                </div>
                                <span
                                  className={`w-6 h-6 border flex items-center justify-center shrink-0 ${btnRadius} ${
                                    linked ? accentSolid : subtleBg
                                  }`}
                                >
                                  {linked ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" />
                                  )}
                                </span>
                              </button>
                            );
                          })}

                      {linkerTab === 'folio' &&
                        paperFolio.sheets
                          .filter(
                            (sh) =>
                              !linkerSearch.trim() ||
                              sh.author.toLowerCase().includes(linkerSearch.toLowerCase()) ||
                              sh.body.toLowerCase().includes(linkerSearch.toLowerCase())
                          )
                          .map((sh) => {
                            const sec = paperFolio.sections.find((s) => s.id === sh.sectionId);
                            const linked = isAlreadyLinked('folio_sheet', sh.id);
                            return (
                              <button
                                key={sh.id}
                                type="button"
                                onClick={() =>
                                  toggleLinkItem({
                                    kind: 'folio_sheet',
                                    refId: sh.id,
                                    sectionId: sh.sectionId,
                                  })
                                }
                                className={`w-full p-2.5 border text-right flex items-center justify-between gap-2 cursor-pointer transition-colors ${btnRadius} ${
                                  linked
                                    ? isNoir
                                      ? 'bg-[#1D1714] border-[#E56320]'
                                      : 'bg-[#2B231A] border-[#C9A356]'
                                    : `${panelBg} hover:border-white/25`
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">
                                    {sh.author} · {sec?.tabLabel || 'ملف الورق'}
                                  </div>
                                  <div className={`text-[11px] truncate ${mutedText}`}>
                                    {sh.body.slice(0, 90)}
                                  </div>
                                </div>
                                <span
                                  className={`w-6 h-6 border flex items-center justify-center shrink-0 ${btnRadius} ${
                                    linked ? accentSolid : subtleBg
                                  }`}
                                >
                                  {linked ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" />
                                  )}
                                </span>
                              </button>
                            );
                          })}

                      {linkerTab === 'wall' &&
                        wallCards
                          .filter(
                            (c) =>
                              !linkerSearch.trim() ||
                              c.title.toLowerCase().includes(linkerSearch.toLowerCase()) ||
                              c.body.toLowerCase().includes(linkerSearch.toLowerCase())
                          )
                          .map((c) => {
                            const linked = isAlreadyLinked('wall_card', c.id);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() =>
                                  toggleLinkItem({
                                    kind: 'wall_card',
                                    refId: c.id,
                                  })
                                }
                                className={`w-full p-2.5 border text-right flex items-center justify-between gap-2 cursor-pointer transition-colors ${btnRadius} ${
                                  linked
                                    ? isNoir
                                      ? 'bg-[#1D1714] border-[#E56320]'
                                      : 'bg-[#2B231A] border-[#C9A356]'
                                    : `${panelBg} hover:border-white/25`
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">{c.title}</div>
                                  <div className={`text-[11px] truncate ${mutedText}`}>{c.body}</div>
                                </div>
                                <span
                                  className={`w-6 h-6 border flex items-center justify-center shrink-0 ${btnRadius} ${
                                    linked ? accentSolid : subtleBg
                                  }`}
                                >
                                  {linked ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" />
                                  )}
                                </span>
                              </button>
                            );
                          })}

                      {linkerTab === 'book_page' && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={pageLinkBookId}
                              onChange={(e) => setPageLinkBookId(e.target.value)}
                              className={`sm:col-span-2 h-9 px-2.5 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                            >
                              {books.map((b) => (
                                <option key={b.id} value={b.id} className="bg-[#151412] text-white">
                                  {b.name}
                                </option>
                              ))}
                            </select>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={pageLinkSheet}
                                onChange={(e) => setPageLinkSheet(e.target.value)}
                                placeholder="ورقة"
                                className={`w-16 h-9 px-2 border text-xs text-center font-mono outline-none ${btnRadius} ${subtleBg}`}
                              />
                              <select
                                value={pageLinkSide}
                                onChange={(e) =>
                                  setPageLinkSide(e.target.value as 'right' | 'left')
                                }
                                className={`flex-1 h-9 px-2 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                              >
                                <option value="right" className="bg-[#151412] text-white">
                                  يمين
                                </option>
                                <option value="left" className="bg-[#151412] text-white">
                                  يسار
                                </option>
                              </select>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={pageLinkCaption}
                            onChange={(e) => setPageLinkCaption(e.target.value)}
                            placeholder="عنوان الورقة (مثال: خلاصة الآية أو مسودة المشهد)..."
                            className={`w-full h-9 px-3 border text-xs outline-none ${btnRadius} ${subtleBg}`}
                          />

                          <button
                            type="button"
                            onClick={() => {
                              const sheetNum = Math.max(1, parseInt(pageLinkSheet, 10) || 1);
                              toggleLinkItem({
                                kind: 'book_page',
                                refId: pageLinkBookId,
                                sheetNumber: sheetNum,
                                pageSide: pageLinkSide,
                                label:
                                  pageLinkCaption.trim() ||
                                  `ورقة ${sheetNum} (${pageLinkSide === 'left' ? 'يسار' : 'يمين'})`,
                              });
                              setPageLinkCaption('');
                            }}
                            className={`w-full h-9 border text-xs font-display font-bold cursor-pointer ${btnRadius} ${accentSolid}`}
                          >
                            + ربط هذه الورقة من الدفتر
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-white/10 flex items-center justify-between text-xs shrink-0">
                      <span className={`font-mono tabular-nums ${mutedText}`}>
                        المربوط حالياً: {currentTargetLinks.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLinkTarget(null)}
                        className={`h-8 px-4 border text-xs font-display font-bold cursor-pointer ${btnRadius} ${accentSolid}`}
                      >
                        تم
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
