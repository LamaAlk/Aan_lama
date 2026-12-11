import React, { useMemo, useState } from 'react';
import { Plus, CheckCircle2, Circle, BookOpen, Award, MapPin, Trash2, Lock, Unlock, Check, Briefcase, Sun, ShieldCheck, Wand2, ImagePlus, Loader2, BookMarked, ChevronDown, ChevronUp, FileText, LayoutGrid, Users } from 'lucide-react';
import {
  AppState,
  FortificationExcerpt,
  GoalCategory,
  IndependentTask,
  PlanColorKey,
  ProjectPlan,
  ProjectTask,
  SessionRecord,
  TaskEntityType,
  TimeWindowSlot,
} from '../types';
import { CITY_PRAYER_PRESETS, buildPrayerWindowsForCity } from '../utils/cityPrayerTimes';
import { getPlanTheme } from '../utils/palette';
import { SURAHS_META } from '../utils/quranData';
import { computeKhatmahAnalytics } from '../utils/khatmahAnalytics';
import {
  ParsedFortificationItem,
  createTaskFromParsed,
  estimateKhatmaProject,
  fetchSurahAyahRangeText,
  parseFortificationInput,
} from '../utils/fortificationData';
import { PlanSharingEditor } from './social/PlanSharingEditor';

interface PlansManagementViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  initialSubTab?: 'tasks_projects' | 'time_city';
  controlledSubTab?: 'tasks_projects' | 'time_city';
  onChangeControlledSubTab?: (tab: 'tasks_projects' | 'time_city') => void;
  embeddedInNotebook?: boolean;
}

interface DraftDhikrTask {
  tempId: string;
  title: string;
  textContent: string;
  dailyTarget: number;
}

const GOAL_META: Record<
  GoalCategory,
  { label: string; colorTheme: PlanColorKey; description: string }
> = {
  khatma: {
    label: 'ختمة',
    colorTheme: 'mint',
    description: 'أضف المدة أو نقطة البداية ويُقدّر لك المتبقي تلقائياً',
  },
  fortification: {
    label: 'تحصين',
    colorTheme: 'lavender',
    description: 'سور وآيات بتكرارات محددة ومقتطفات قرآنية أسفل القائمة',
  },
  daily_dhikr: {
    label: 'ذكر يومي',
    colorTheme: 'blue',
    description: 'أوراد وتسبيح واستغفار يومي بتكرار محدد',
  },
};

function inferCategory(project: ProjectPlan): GoalCategory {
  if (project.projectCategory) return project.projectCategory;
  if (
    project.id.includes('tahsin') ||
    project.id.includes('muhassan') ||
    project.name.includes('تحصين') ||
    project.name.includes('محص')
  ) {
    return 'fortification';
  }
  if (
    project.id.includes('khatma') ||
    project.name.includes('ختم') ||
    project.tasks.some((t) => t.taskType === 'khatma')
  ) {
    return 'khatma';
  }
  if (project.tasks.every((t) => t.taskType === 'text')) {
    return 'daily_dhikr';
  }
  return 'khatma';
}

export const PlansManagementView: React.FC<PlansManagementViewProps> = ({
  state,
  onUpdateState,
  initialSubTab = 'tasks_projects',
  controlledSubTab,
  onChangeControlledSubTab,
  embeddedInNotebook = false,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<'tasks_projects' | 'time_city'>(initialSubTab);
  const subTab = controlledSubTab ?? internalSubTab;
  const [sharingOpenProjId, setSharingOpenProjId] = useState<string | null>(null);
  const setSubTab = (next: 'tasks_projects' | 'time_city') => {
    setInternalSubTab(next);
    onChangeControlledSubTab?.(next);
  };
  const [goalFilter, setGoalFilter] = useState<'all' | GoalCategory>('all');

  const isDarkMode = state.theme === 'dark';
  const analytics = useMemo(() => computeKhatmahAnalytics(state), [state]);

  // ── Independent Task Creation ──
  const [showAddIndForm, setShowAddIndForm] = useState<boolean>(false);
  const [indTitle, setIndTitle] = useState<string>('');
  const [indCategory, setIndCategory] = useState<IndependentTask['category']>('general_dhikr');
  const [indType, setIndType] = useState<TaskEntityType>('text');
  const [indSurah, setIndSurah] = useState<string>('البقرة');
  const [indAyahRange, setIndAyahRange] = useState<string>('255 - 286');
  const [indText, setIndText] = useState<string>('');
  const [indDailyTarget, setIndDailyTarget] = useState<number>(33);

  // ── Unified Project Builder (ختمة | تحصين | ذكر يومي) ──
  const [showAddProjectForm, setShowAddProjectForm] = useState<boolean>(false);
  const [builderCategory, setBuilderCategory] = useState<GoalCategory>('khatma');
  const [projName, setProjName] = useState<string>('');
  const [projRecurrence, setProjRecurrence] = useState<'daily' | 'weekly'>('daily');
  const [projDurationDays, setProjDurationDays] = useState<number>(15);

  // Khatma builder simplified fields (duration OR start page)
  const [khatmaMode, setKhatmaMode] = useState<'duration' | 'start_page'>('duration');
  const [khatmaStartPage, setKhatmaStartPage] = useState<number>(1);
  const [khatmaDurationInput, setKhatmaDurationInput] = useState<number>(30);

  // Fortification builder fields
  const [fortInputTab, setFortInputTab] = useState<'surah' | 'parse' | 'image'>('surah');
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(2);
  const [surahFullMode, setSurahFullMode] = useState<boolean>(false);
  const [ayahFrom, setAyahFrom] = useState<number>(102);
  const [ayahTo, setAyahTo] = useState<number>(102);
  const [surahRepeat, setSurahRepeat] = useState<number>(1);
  const [rawParseText, setRawParseText] = useState<string>('');
  const [parsedPreview, setParsedPreview] = useState<ParsedFortificationItem[]>([]);
  const [isParsingBusy, setIsParsingBusy] = useState<boolean>(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [draftFortTasks, setDraftFortTasks] = useState<ProjectTask[]>([]);
  const [draftFortExcerpts, setDraftFortExcerpts] = useState<FortificationExcerpt[]>([]);

  // Daily Dhikr builder fields
  const [draftDhikrTasks, setDraftDhikrTasks] = useState<DraftDhikrTask[]>([
    { tempId: 'dh_1', title: 'الاستغفار اليومي', textContent: 'أستغفر الله العظيم وأتوب إليه', dailyTarget: 100 },
  ]);

  // Inline Fortification Add/Parse inside an existing Fortification project card
  const [activeInlineFortProjId, setActiveInlineFortProjId] = useState<string | null>(null);
  const [inlineTab, setInlineTab] = useState<'surah' | 'parse' | 'image'>('surah');
  const [inlineSurahNum, setInlineSurahNum] = useState<number>(2);
  const [inlineFullMode, setInlineFullMode] = useState<boolean>(false);
  const [inlineAyahFrom, setInlineAyahFrom] = useState<number>(102);
  const [inlineAyahTo, setInlineAyahTo] = useState<number>(102);
  const [inlineRepeat, setInlineRepeat] = useState<number>(1);
  const [inlineRawText, setInlineRawText] = useState<string>('');
  const [inlineParsed, setInlineParsed] = useState<ParsedFortificationItem[]>([]);
  const [inlineBusy, setInlineBusy] = useState<boolean>(false);
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);

  // Khatma quick page update state per project
  const [khatmaPageInputs, setKhatmaPageInputs] = useState<Record<string, number>>({});
  const [collapsedExcerptsProjIds, setCollapsedExcerptsProjIds] = useState<Record<string, boolean>>({});

  const timeConfig = state.timeConfig || {
    city: 'الرياض',
    prayerWindows: buildPrayerWindowsForCity('الرياض'),
    busySlots: [
      { id: 'busy_1', label: 'فترة الدوام الصباحي', from: '08:30', to: '12:00' },
      { id: 'busy_2', label: 'فترة العمل المسائي', from: '13:00', to: '15:00' },
      { id: 'busy_3', label: 'النوم والراحة الليلية', from: '23:00', to: '04:30' },
    ],
    availableSlots: [
      { id: 'avail_1', label: 'إشراقة الفجر', from: '05:15', to: '06:30' },
      { id: 'avail_2', label: 'فسحة العصر', from: '15:40', to: '16:40' },
      { id: 'avail_3', label: 'ما قبل النوم', from: '21:15', to: '22:15' },
    ],
  };

  const [customCityInput, setCustomCityInput] = useState<string>(timeConfig.city);
  const [savedTimeNotice, setSavedTimeNotice] = useState<boolean>(false);

  const independentTasks = state.independentTasks || [];
  const projects = state.projects || [];

  const filteredProjects = useMemo(() => {
    if (goalFilter === 'all') return projects;
    return projects.filter((p) => inferCategory(p) === goalFilter);
  }, [projects, goalFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | GoalCategory, number> = {
      all: projects.length,
      khatma: 0,
      fortification: 0,
      daily_dhikr: 0,
    };
    projects.forEach((p) => {
      counts[inferCategory(p)] += 1;
    });
    return counts;
  }, [projects]);

  const liveKhatmaEstimation = useMemo(() => {
    const avgPagesPerDay = Math.max(10, Math.round(analytics.rolling7AvgPages || 20));
    const avgMinsPerPage = Math.max(0.8, (analytics.weightedAvgSecPerStdPage || 110) / 60);
    return estimateKhatmaProject({
      startPage: khatmaStartPage,
      currentPage: khatmaStartPage - 1,
      targetPages: 604,
      durationDays: khatmaMode === 'duration' ? khatmaDurationInput : undefined,
      avgPagesPerDayPace: avgPagesPerDay,
      avgMinutesPerPage: avgMinsPerPage,
    });
  }, [khatmaStartPage, khatmaMode, khatmaDurationInput, analytics]);

  const getTaskTypeLabel = (t: TaskEntityType) => {
    if (t === 'khatma') return 'ختمة';
    if (t === 'surah_ayah') return 'سورة / آية';
    return 'ذكر';
  };

  const openNewProjectWithCategory = (cat?: GoalCategory) => {
    const targetCat = cat || (goalFilter !== 'all' ? goalFilter : 'khatma');
    setBuilderCategory(targetCat);
    setShowAddProjectForm(true);
    setParseFeedback(null);
  };

  // ── Independent Task Handlers ──
  const handleToggleOrIncrementIndependent = (task: IndependentTask, completeAll = false) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const nowTs = Date.now();
    const prevCount = task.completedToday || 0;
    const increment = completeAll
      ? Math.max(1, task.dailyTarget - prevCount)
      : Math.min(task.dailyTarget - prevCount, Math.max(1, Math.round(task.dailyTarget / 4)));
    const nextCount = completeAll ? task.dailyTarget : Math.min(task.dailyTarget, prevCount + increment);

    const newSession: SessionRecord = {
      id: `sess_ind_${nowTs}`,
      type: task.taskType === 'khatma' || task.taskType === 'surah_ayah' ? 'quran' : 'wird',
      title: task.title,
      details: `${getTaskTypeLabel(task.taskType)} — مهمة مستقلة`,
      count: task.taskType === 'text' ? nextCount - prevCount : undefined,
      page: task.taskType === 'khatma' ? nextCount : undefined,
      startPoint: prevCount,
      endPoint: nextCount,
      planRefId: task.id,
      entrySource: 'manual',
      startTime: nowTs - 180_000,
      endTime: nowTs,
      durationSeconds: 180,
      date: todayStr,
    };

    onUpdateState((prev) => ({
      ...prev,
      independentTasks: (prev.independentTasks || []).map((item) =>
        item.id === task.id ? { ...item, completedToday: nextCount } : item
      ),
      sessions: [newSession, ...(prev.sessions || [])],
    }));
  };

  const handleResetIndependentTask = (taskId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      independentTasks: (prev.independentTasks || []).map((item) =>
        item.id === taskId ? { ...item, completedToday: 0 } : item
      ),
    }));
  };

  const handleCreateIndependentTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!indTitle.trim()) return;
    const newTask: IndependentTask = {
      id: `ind_${Date.now()}`,
      title: indTitle.trim(),
      category: indCategory,
      taskType: indType,
      surahName: indType === 'surah_ayah' ? indSurah.trim() : undefined,
      ayahRange: indType === 'surah_ayah' ? indAyahRange.trim() : undefined,
      textContent: indType === 'text' ? indText.trim() || indTitle.trim() : undefined,
      dailyTarget: Math.max(1, indDailyTarget),
      completedToday: 0,
      preferredWindow: 'any',
    };

    onUpdateState((prev) => ({
      ...prev,
      independentTasks: [...(prev.independentTasks || []), newTask],
    }));

    setIndTitle('');
    setIndText('');
    setShowAddIndForm(false);
  };

  // ── Project Task & Excerpt Handlers ──
  const handleAdvanceProjectTask = (project: ProjectPlan, task: ProjectTask, markFullTaskDone = false) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const nowTs = Date.now();
    const target = Math.max(1, task.totalProjectTarget || task.dailyTarget * project.durationDays);
    const prevDone = task.completedCount || 0;
    const step = markFullTaskDone ? target - prevDone : Math.min(target - prevDone, Math.max(1, task.dailyTarget));
    const nextDone = Math.min(target, prevDone + Math.max(1, step));
    const taskFinished = nextDone >= target;

    const newSession: SessionRecord = {
      id: `sess_proj_${nowTs}`,
      type: task.taskType === 'text' ? 'wird' : 'quran',
      title: `${project.name}: ${task.title}`,
      details: `${nextDone - prevDone} / ${target}`,
      count: task.taskType === 'text' ? nextDone - prevDone : undefined,
      page: task.taskType !== 'text' ? nextDone : undefined,
      startPoint: prevDone,
      endPoint: nextDone,
      planRefId: project.id,
      entrySource: 'manual',
      startTime: nowTs - 600_000,
      endTime: nowTs,
      durationSeconds: 600,
      date: todayStr,
    };

    onUpdateState((prev) => {
      const updatedProjects = (prev.projects || []).map((p) => {
        if (p.id !== project.id) return p;
        const updatedTasks = p.tasks.map((t) =>
          t.id === task.id
            ? { ...t, completedCount: nextDone, isDone: taskFinished }
            : t
        );
        const allDone = updatedTasks.length > 0 && updatedTasks.every((t) => t.isDone);
        const startPage = p.startPage || 1;
        const updatedCurrentPage =
          inferCategory(p) === 'khatma' && task.taskType === 'khatma'
            ? Math.min(p.targetPages || 604, startPage + nextDone - 1)
            : p.currentPage;
        return {
          ...p,
          currentPage: updatedCurrentPage,
          tasks: updatedTasks,
          isComplete: allDone,
        };
      });

      return {
        ...prev,
        projects: updatedProjects,
        sessions: [newSession, ...(prev.sessions || [])],
      };
    });
  };

  const handleUpdateKhatmaPage = (project: ProjectPlan, newPageRaw: number) => {
    const startPage = project.startPage || 1;
    const targetPages = project.targetPages || 604;
    const clampedPage = Math.max(startPage, Math.min(targetPages, newPageRaw));
    const completedPages = Math.max(0, clampedPage - startPage + 1);
    const totalScope = Math.max(1, targetPages - startPage + 1);

    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((p) => {
        if (p.id !== project.id) return p;
        const updatedTasks = p.tasks.map((t, idx) => {
          if (t.taskType === 'khatma' || idx === 0) {
            return {
              ...t,
              completedCount: completedPages,
              totalProjectTarget: totalScope,
              isDone: completedPages >= totalScope,
            };
          }
          return t;
        });
        return {
          ...p,
          currentPage: clampedPage,
          tasks: updatedTasks,
          isComplete: updatedTasks.length > 0 && updatedTasks.every((t) => t.isDone),
        };
      }),
    }));
  };

  const handleIncrementExcerpt = (projectId: string, excerptId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          quranExcerpts: (p.quranExcerpts || []).map((ex) =>
            ex.id === excerptId
              ? { ...ex, completedToday: (ex.completedToday || 0) + 1 }
              : ex
          ),
        };
      }),
    }));
  };

  const handleRemoveExcerpt = (projectId: string, excerptId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          quranExcerpts: (p.quranExcerpts || []).filter((ex) => ex.id !== excerptId),
        };
      }),
    }));
  };

  const handleDeleteProject = (projectId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).filter((p) => p.id !== projectId),
    }));
  };

  // ── Surah / Parse / Image Helpers (Shared for Builder & Inline Edit) ──
  const buildSurahSelectionItem = (
    surahNum: number,
    isFull: boolean,
    from: number,
    to: number,
    repeat: number
  ): ParsedFortificationItem => {
    const surah = SURAHS_META.find((s) => s.number === surahNum) || SURAHS_META[0];
    const safeFrom = isFull ? 1 : Math.max(1, Math.min(surah.versesCount, from));
    const safeTo = isFull
      ? surah.versesCount
      : Math.max(safeFrom, Math.min(surah.versesCount, to));
    const rangeLabel = isFull
      ? `كاملة (1–${surah.versesCount})`
      : safeFrom === safeTo
      ? `${safeFrom}`
      : `${safeFrom}–${safeTo}`;

    return {
      id: `sel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: isFull ? `سورة ${surah.name}` : `سورة ${surah.name} (${rangeLabel})`,
      surahNumber: surah.number,
      surahName: surah.name,
      fromAyah: safeFrom,
      toAyah: safeTo,
      ayahRange: rangeLabel,
      repeatCount: Math.max(1, repeat),
      isExcerptPreferred: !isFull,
    };
  };

  const resolveItemsWithQuranText = async (
    items: ParsedFortificationItem[]
  ): Promise<ParsedFortificationItem[]> => {
    return Promise.all(
      items.map(async (item) => {
        if (item.ayahText) return item;
        const text = await fetchSurahAyahRangeText(
          item.surahNumber,
          item.fromAyah,
          item.toAyah
        );
        return { ...item, ayahText: text };
      })
    );
  };

  const handleBuilderAddSurah = async (asExcerpt: boolean) => {
    setIsParsingBusy(true);
    setParseFeedback(null);
    try {
      const item = buildSurahSelectionItem(
        selectedSurahNum,
        surahFullMode,
        ayahFrom,
        ayahTo,
        surahRepeat
      );
      if (asExcerpt) {
        const text = await fetchSurahAyahRangeText(item.surahNumber, item.fromAyah, item.toAyah);
        const excerpt: FortificationExcerpt = {
          id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          surahNumber: item.surahNumber,
          surahName: item.surahName,
          ayahRange: item.ayahRange,
          ayahText: text,
          repeatCount: item.repeatCount,
          completedToday: 0,
        };
        setDraftFortExcerpts((prev) => [...prev, excerpt]);
      } else {
        const task = createTaskFromParsed('draft', item, Math.max(1, projDurationDays));
        setDraftFortTasks((prev) => [...prev, task]);
      }
    } finally {
      setIsParsingBusy(false);
    }
  };

  const handleInlineAddSurah = async (project: ProjectPlan, asExcerpt: boolean) => {
    setInlineBusy(true);
    setInlineFeedback(null);
    try {
      const item = buildSurahSelectionItem(
        inlineSurahNum,
        inlineFullMode,
        inlineAyahFrom,
        inlineAyahTo,
        inlineRepeat
      );
      if (asExcerpt) {
        const text = await fetchSurahAyahRangeText(item.surahNumber, item.fromAyah, item.toAyah);
        const excerpt: FortificationExcerpt = {
          id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          surahNumber: item.surahNumber,
          surahName: item.surahName,
          ayahRange: item.ayahRange,
          ayahText: text,
          repeatCount: item.repeatCount,
          completedToday: 0,
        };
        onUpdateState((prev) => ({
          ...prev,
          projects: (prev.projects || []).map((p) =>
            p.id === project.id
              ? { ...p, quranExcerpts: [...(p.quranExcerpts || []), excerpt] }
              : p
          ),
        }));
      } else {
        const task = createTaskFromParsed(project.id, item, project.durationDays || 30);
        onUpdateState((prev) => ({
          ...prev,
          projects: (prev.projects || []).map((p) =>
            p.id === project.id ? { ...p, tasks: [...p.tasks, task] } : p
          ),
        }));
      }
      setInlineFeedback(asExcerpt ? 'تمت إضافة المقتطف في أسفل المشروع' : 'تمت إضافة الورد إلى القائمة');
    } finally {
      setInlineBusy(false);
    }
  };

  const handleParseTextToVerses = async (
    raw: string,
    target: 'builder' | 'inline'
  ) => {
    const setBusy = target === 'builder' ? setIsParsingBusy : setInlineBusy;
    const setMsg = target === 'builder' ? setParseFeedback : setInlineFeedback;
    const setList = target === 'builder' ? setParsedPreview : setInlineParsed;

    if (!raw.trim()) {
      setMsg('اكتب أو الصق أسماء السور أو أرقام الآيات أولاً.');
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const parsed = parseFortificationInput(raw);
      if (parsed.length === 0) {
        setMsg('لم يتم التعرف على سور أو آيات؛ جرب مثلاً: [البقرة: 102] أو سورة الفاتحة (3 مرات).');
        setList([]);
        return;
      }
      const enriched = await resolveItemsWithQuranText(parsed);
      setList(enriched);
      setMsg(`تمت قراءة وتحويل ${enriched.length} موضعاً إلى آيات محددة.`);
    } finally {
      setBusy(false);
    }
  };

  const handleExtractImageVerses = async (
    file: File,
    target: 'builder' | 'inline'
  ) => {
    const setBusy = target === 'builder' ? setIsParsingBusy : setInlineBusy;
    const setMsg = target === 'builder' ? setParseFeedback : setInlineFeedback;
    const setList = target === 'builder' ? setParsedPreview : setInlineParsed;

    setBusy(true);
    setMsg(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/extract-verses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType: file.type || 'image/png' }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMsg(data?.error || 'تعذر قراءة الصورة حالياً.');
        return;
      }

      const rawItems = Array.isArray(data?.items) ? data.items : [];
      if (rawItems.length === 0) {
        setMsg('لم تظهر سور أو آيات واضحة في الصورة.');
        return;
      }

      const mapped: ParsedFortificationItem[] = rawItems.map((it: any, idx: number) => {
        const surah =
          SURAHS_META.find((s) => s.number === Number(it.surahNumber)) || SURAHS_META[0];
        const from = Math.max(1, Math.min(surah.versesCount, Number(it.fromAyah) || 1));
        const to = Math.max(from, Math.min(surah.versesCount, Number(it.toAyah) || surah.versesCount));
        const isFull = from === 1 && to === surah.versesCount;
        const rangeLabel = isFull ? `كاملة (1–${surah.versesCount})` : from === to ? `${from}` : `${from}–${to}`;
        return {
          id: `ocr_${Date.now()}_${idx}`,
          title: it.title || (isFull ? `سورة ${surah.name}` : `سورة ${surah.name} (${rangeLabel})`),
          surahNumber: surah.number,
          surahName: surah.name,
          fromAyah: from,
          toAyah: to,
          ayahRange: rangeLabel,
          repeatCount: Math.max(1, Number(it.repeatCount) || 1),
          isExcerptPreferred: Boolean(it.isExcerpt) || !isFull,
        };
      });

      const enriched = await resolveItemsWithQuranText(mapped);
      setList(enriched);
      setMsg(`تمت قراءة الصورة وتحويل ${enriched.length} موضعاً إلى آيات محددة.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذر الاتصال بخدمة قراءة الصور.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyParsedToBuilder = (mode: 'tasks' | 'excerpts' | 'auto') => {
    const newTasks: ProjectTask[] = [];
    const newExcerpts: FortificationExcerpt[] = [];
    parsedPreview.forEach((item) => {
      const addExcerpt = mode === 'excerpts' || (mode === 'auto' && item.isExcerptPreferred);
      if (addExcerpt) {
        newExcerpts.push({
          id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          surahNumber: item.surahNumber,
          surahName: item.surahName,
          ayahRange: item.ayahRange,
          ayahText: item.ayahText || `﴿سورة ${item.surahName}: ${item.ayahRange}﴾`,
          repeatCount: item.repeatCount,
          completedToday: 0,
        });
      }
      if (mode === 'tasks' || mode === 'auto') {
        if (mode === 'tasks' || !item.isExcerptPreferred) {
          newTasks.push(createTaskFromParsed('draft', item, Math.max(1, projDurationDays)));
        }
      }
    });
    if (newTasks.length) setDraftFortTasks((prev) => [...prev, ...newTasks]);
    if (newExcerpts.length) setDraftFortExcerpts((prev) => [...prev, ...newExcerpts]);
    setParsedPreview([]);
    setRawParseText('');
    setParseFeedback('تمت الإضافة إلى مسودة المشروع.');
  };

  const handleApplyParsedToProject = (
    project: ProjectPlan,
    mode: 'tasks' | 'excerpts' | 'auto'
  ) => {
    const newTasks: ProjectTask[] = [];
    const newExcerpts: FortificationExcerpt[] = [];
    inlineParsed.forEach((item) => {
      const addExcerpt = mode === 'excerpts' || (mode === 'auto' && item.isExcerptPreferred);
      if (addExcerpt) {
        newExcerpts.push({
          id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          surahNumber: item.surahNumber,
          surahName: item.surahName,
          ayahRange: item.ayahRange,
          ayahText: item.ayahText || `﴿سورة ${item.surahName}: ${item.ayahRange}﴾`,
          repeatCount: item.repeatCount,
          completedToday: 0,
        });
      }
      if (mode === 'tasks' || (mode === 'auto' && !item.isExcerptPreferred)) {
        newTasks.push(createTaskFromParsed(project.id, item, project.durationDays || 30));
      }
    });

    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((p) =>
        p.id === project.id
          ? {
              ...p,
              tasks: [...p.tasks, ...newTasks],
              quranExcerpts: [...(p.quranExcerpts || []), ...newExcerpts],
            }
          : p
      ),
    }));

    setInlineParsed([]);
    setInlineRawText('');
    setInlineFeedback('تم الحفظ في المشروع بنجاح.');
  };

  // ── Create Unified Project ──
  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const projectId = `proj_${Date.now()}`;
    const start = new Date();
    const todayIso = start.toISOString().split('T')[0];

    if (builderCategory === 'khatma') {
      const est = liveKhatmaEstimation;
      const safeDays = Math.max(1, khatmaMode === 'duration' ? khatmaDurationInput : est.estimatedDaysRemaining || 30);
      const end = new Date(start);
      end.setDate(start.getDate() + safeDays - 1);

      const finalName =
        projName.trim() ||
        (khatmaMode === 'duration'
          ? `ختمة القرآن في ${safeDays} يوماً`
          : `ختمة من صفحة ${est.startPage}`);

      const khatmaTask: ProjectTask = {
        id: `${projectId}_t1`,
        projectId,
        title: `تلاوة ${est.dailyPagesSuggested} صفحة يومياً`,
        taskType: 'khatma',
        surahName: est.startPage > 1 ? `من صفحة ${est.startPage}` : 'المصحف كاملاً',
        ayahRange: `${est.remainingPages} صفحة متبقية (${est.dailyPagesSuggested} ص/يوم)`,
        dailyTarget: Math.max(1, est.dailyPagesSuggested),
        totalProjectTarget: Math.max(1, est.remainingPages),
        completedCount: 0,
        isDone: false,
      };

      const newProject: ProjectPlan = {
        id: projectId,
        name: finalName,
        description: `بداية من ص ${est.startPage} · المتبقي ${est.remainingPages} صفحة (~${est.estimatedDaysRemaining} يوم)`,
        projectCategory: 'khatma',
        recurrence: 'daily',
        durationDays: safeDays,
        startPage: est.startPage,
        currentPage: est.startPage,
        targetPages: 604,
        startDate: todayIso,
        endDate: end.toISOString().split('T')[0],
        isComplete: false,
        isActivated: true,
        colorTheme: 'mint',
        tasks: [khatmaTask],
      };

      onUpdateState((prev) => ({
        ...prev,
        projects: [newProject, ...(prev.projects || [])],
      }));
    } else if (builderCategory === 'fortification') {
      if (draftFortTasks.length === 0 && draftFortExcerpts.length === 0) {
        setParseFeedback('أضف سورة أو آية أو مقتطفاً واحداً على الأقل قبل الحفظ.');
        return;
      }
      const safeDur = Math.max(1, projDurationDays);
      const end = new Date(start);
      end.setDate(start.getDate() + safeDur - 1);
      const finalName = projName.trim() || `التحصين ${categoryCounts.fortification + 1}`;

      const finalTasks: ProjectTask[] = draftFortTasks.map((t, idx) => ({
        ...t,
        id: `${projectId}_t${idx + 1}`,
        projectId,
        totalProjectTarget: Math.max(1, t.dailyTarget) * safeDur,
      }));

      const newProject: ProjectPlan = {
        id: projectId,
        name: finalName,
        description: `${finalTasks.length} أوراد تحصين · ${draftFortExcerpts.length} مقتطفات قرآنية`,
        projectCategory: 'fortification',
        recurrence: projRecurrence,
        durationDays: safeDur,
        startDate: todayIso,
        endDate: end.toISOString().split('T')[0],
        isComplete: false,
        isActivated: true,
        colorTheme: 'lavender',
        tasks: finalTasks,
        quranExcerpts: draftFortExcerpts,
      };

      onUpdateState((prev) => ({
        ...prev,
        projects: [newProject, ...(prev.projects || [])],
      }));
      setDraftFortTasks([]);
      setDraftFortExcerpts([]);
      setParsedPreview([]);
      setRawParseText('');
    } else {
      const safeDur = Math.max(1, projDurationDays);
      const end = new Date(start);
      end.setDate(start.getDate() + safeDur - 1);
      const finalName = projName.trim() || 'ورد الذكر اليومي';

      const createdTasks: ProjectTask[] = draftDhikrTasks.map((dt, idx) => {
        const daily = Math.max(1, dt.dailyTarget);
        return {
          id: `${projectId}_t${idx + 1}`,
          projectId,
          title: dt.title.trim() || `ذكر ${idx + 1}`,
          taskType: 'text',
          textContent: dt.textContent.trim() || dt.title.trim(),
          dailyTarget: daily,
          totalProjectTarget: daily * safeDur,
          completedCount: 0,
          isDone: false,
        };
      });

      const newProject: ProjectPlan = {
        id: projectId,
        name: finalName,
        description: `ذكر يومي · ${safeDur} أيام`,
        projectCategory: 'daily_dhikr',
        recurrence: projRecurrence,
        durationDays: safeDur,
        startDate: todayIso,
        endDate: end.toISOString().split('T')[0],
        isComplete: false,
        isActivated: true,
        colorTheme: 'blue',
        tasks: createdTasks,
      };

      onUpdateState((prev) => ({
        ...prev,
        projects: [newProject, ...(prev.projects || [])],
      }));
    }

    setProjName('');
    setShowAddProjectForm(false);
  };

  // ── Time & City Handlers ──
  const handleSelectCity = (cityName: string) => {
    setCustomCityInput(cityName);
    const updatedPrayers = buildPrayerWindowsForCity(cityName);
    onUpdateState((prev) => ({
      ...prev,
      timeConfig: {
        ...timeConfig,
        city: cityName,
        prayerWindows: updatedPrayers,
      },
    }));
    setSavedTimeNotice(true);
    setTimeout(() => setSavedTimeNotice(false), 2000);
  };

  const handleUpdateSlot = (
    kind: 'busySlots' | 'availableSlots',
    slotId: string,
    field: keyof TimeWindowSlot,
    value: string
  ) => {
    onUpdateState((prev) => {
      const currentCfg = prev.timeConfig || timeConfig;
      const updatedList = (currentCfg[kind] || []).map((s) =>
        s.id === slotId ? { ...s, [field]: value } : s
      );
      return {
        ...prev,
        timeConfig: {
          ...currentCfg,
          [kind]: updatedList,
        },
      };
    });
    setSavedTimeNotice(true);
    setTimeout(() => setSavedTimeNotice(false), 1800);
  };

  // ── Shared Converter Sub-Panel (Surah picker / Text parser / Image OCR) ──
  const renderFortificationConverter = (
    mode: 'builder' | 'inline',
    project?: ProjectPlan
  ) => {
    const activeTab = mode === 'builder' ? fortInputTab : inlineTab;
    const setTab = mode === 'builder' ? setFortInputTab : setInlineTab;
    const sNum = mode === 'builder' ? selectedSurahNum : inlineSurahNum;
    const setSNum = mode === 'builder' ? setSelectedSurahNum : setInlineSurahNum;
    const fullMode = mode === 'builder' ? surahFullMode : inlineFullMode;
    const setFullMode = mode === 'builder' ? setSurahFullMode : setInlineFullMode;
    const aFrom = mode === 'builder' ? ayahFrom : inlineAyahFrom;
    const setAFrom = mode === 'builder' ? setAyahFrom : setInlineAyahFrom;
    const aTo = mode === 'builder' ? ayahTo : inlineAyahTo;
    const setATo = mode === 'builder' ? setAyahTo : setInlineAyahTo;
    const rep = mode === 'builder' ? surahRepeat : inlineRepeat;
    const setRep = mode === 'builder' ? setSurahRepeat : setInlineRepeat;
    const rawText = mode === 'builder' ? rawParseText : inlineRawText;
    const setRawText = mode === 'builder' ? setRawParseText : setInlineRawText;
    const parsedList = mode === 'builder' ? parsedPreview : inlineParsed;
    const busy = mode === 'builder' ? isParsingBusy : inlineBusy;
    const feedback = mode === 'builder' ? parseFeedback : inlineFeedback;

    const currentSurahMeta = SURAHS_META.find((s) => s.number === sNum) || SURAHS_META[0];

    return (
      <div className="p-3.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#282631] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold font-alexandria text-[#49494A] dark:text-[#F4F4F6]">
            إضافة سور وآيات وتحويلها إلى آيات محددة
          </span>
          <div className="inline-flex p-0.5 rounded-xl bg-white/80 dark:bg-[#1D1C24] gap-1">
            <button
              type="button"
              onClick={() => setTab('surah')}
              data-tip="من السور"
              aria-label="من السور"
              className={`w-8 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'surah'
                  ? 'bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24]'
                  : 'text-[#6E6E73] dark:text-[#C9C3D8]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab('parse')}
              data-tip="قراءة نص"
              aria-label="قراءة نص"
              className={`w-8 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'parse'
                  ? 'bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24]'
                  : 'text-[#6E6E73] dark:text-[#C9C3D8]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab('image')}
              data-tip="من صورة"
              aria-label="من صورة"
              className={`w-8 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'image'
                  ? 'bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24]'
                  : 'text-[#6E6E73] dark:text-[#C9C3D8]'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {activeTab === 'surah' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5">
                <label className="block text-[10px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                  السورة ({SURAHS_META.length} سورة)
                </label>
                <select
                  value={sNum}
                  onChange={(e) => {
                    const nextNum = Number(e.target.value);
                    const nextMeta = SURAHS_META.find((s) => s.number === nextNum) || SURAHS_META[0];
                    setSNum(nextNum);
                    setAFrom(1);
                    setATo(Math.min(5, nextMeta.versesCount));
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#1D1C24] text-xs font-alexandria focus:outline-none"
                >
                  {SURAHS_META.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.name} ({s.versesCount} آية)
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4 flex flex-col justify-end">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFullMode(true)}
                    className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-alexandria cursor-pointer whitespace-nowrap ${
                      fullMode
                        ? 'bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24] font-semibold'
                        : 'bg-white dark:bg-[#1D1C24] text-[#6E6E73] dark:text-[#C9C3D8]'
                    }`}
                  >
                    كاملة
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullMode(false)}
                    className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-alexandria cursor-pointer whitespace-nowrap ${
                      !fullMode
                        ? 'bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24] font-semibold'
                        : 'bg-white dark:bg-[#1D1C24] text-[#6E6E73] dark:text-[#C9C3D8]'
                    }`}
                  >
                    آيات محددة
                  </button>
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                  التكرار
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={rep}
                  onChange={(e) => setRep(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                />
              </div>
            </div>

            {!fullMode && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                    من آية (1–{currentSurahMeta.versesCount})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={currentSurahMeta.versesCount}
                    value={aFrom}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(currentSurahMeta.versesCount, Number(e.target.value) || 1));
                      setAFrom(val);
                      if (aTo < val) setATo(val);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                    إلى آية (1–{currentSurahMeta.versesCount})
                  </label>
                  <input
                    type="number"
                    min={aFrom}
                    max={currentSurahMeta.versesCount}
                    value={aTo}
                    onChange={(e) =>
                      setATo(
                        Math.max(aFrom, Math.min(currentSurahMeta.versesCount, Number(e.target.value) || aFrom))
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  mode === 'builder'
                    ? handleBuilderAddSurah(false)
                    : project && handleInlineAddSurah(project, false)
                }
                className="flex-1 py-2 px-3 rounded-xl bg-white dark:bg-[#1D1C24] text-[#1D1D1F] dark:text-[#F4F4F6] text-xs font-alexandria font-semibold hover:opacity-85 cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة لقائمة السور ({rep}×)</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  mode === 'builder'
                    ? handleBuilderAddSurah(true)
                    : project && handleInlineAddSurah(project, true)
                }
                className="flex-1 py-2 px-3 rounded-xl bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24] text-xs font-alexandria font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookMarked className="w-3.5 h-3.5" />}
                <span>إضافة كمقتطف قرآني بالأسفل</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'parse' && (
          <div className="space-y-2">
            <textarea
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={'اكتب أو الصق السور والآيات، مثلاً:\nسورة الفاتحة (مرة واحدة)\n[البقرة: 102]\n[الأعراف: 117-122] 3 مرات\nيونس: 79-81 · طه: 65-69'}
              className="w-full p-2.5 rounded-xl bg-white dark:bg-[#1D1C24] text-xs font-alexandria leading-relaxed focus:outline-none resize-y"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => handleParseTextToVerses(rawText, mode)}
              className="w-full py-2 px-3 rounded-xl bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24] text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              <span>قراءة وتحويل إلى آيات محددة</span>
            </button>
          </div>
        )}

        {activeTab === 'image' && (
          <div className="space-y-2">
            <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl bg-white dark:bg-[#1D1C24] cursor-pointer hover:opacity-90 transition-opacity">
              {busy ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#49494A] dark:text-[#E6E2F0]" />
              ) : (
                <ImagePlus className="w-5 h-5 text-[#49494A] dark:text-[#E6E2F0]" />
              )}
              <span className="text-xs font-alexandria font-medium text-[#49494A] dark:text-[#F4F4F6]">
                {busy ? 'جاري قراءة الصورة واستخراج الآيات...' : 'اختر صورة لقائمة السور أو مقتطفات الآيات'}
              </span>
              <span className="text-[10px] text-[#6E6E73] dark:text-[#C9C3D8]">
                يتم قراءة الصورة وتحويلها تلقائياً إلى سور وآيات محددة
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleExtractImageVerses(file, mode);
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}

        {feedback && (
          <p className="text-[11px] font-alexandria text-[#49494A] dark:text-[#E6E2F0] px-1">
            {feedback}
          </p>
        )}

        {parsedList.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {parsedList.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#1D1C24] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold font-alexandria text-[#1D1D1F] dark:text-[#F4F4F6]">
                      {item.title}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#6E6E73] dark:text-[#C9C3D8]">
                      {item.surahName}: {item.ayahRange} · {item.repeatCount}×
                    </span>
                  </div>
                  {item.ayahText && item.isExcerptPreferred && (
                    <p className="text-[11px] font-quran leading-relaxed text-[#49494A] dark:text-[#C9C3D8]">
                      {item.ayahText}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  mode === 'builder'
                    ? handleApplyParsedToBuilder('auto')
                    : project && handleApplyParsedToProject(project, 'auto')
                }
                className="flex-1 py-2 px-2.5 rounded-xl bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24] text-[11px] font-alexandria font-semibold cursor-pointer whitespace-nowrap"
              >
                اعتماد الكل تلقائياً
              </button>
              <button
                type="button"
                onClick={() =>
                  mode === 'builder'
                    ? handleApplyParsedToBuilder('tasks')
                    : project && handleApplyParsedToProject(project, 'tasks')
                }
                className="py-2 px-2.5 rounded-xl bg-white dark:bg-[#1D1C24] text-[#1D1D1F] dark:text-[#F4F4F6] text-[11px] font-alexandria cursor-pointer whitespace-nowrap"
              >
                للقائمة
              </button>
              <button
                type="button"
                onClick={() =>
                  mode === 'builder'
                    ? handleApplyParsedToBuilder('excerpts')
                    : project && handleApplyParsedToProject(project, 'excerpts')
                }
                className="py-2 px-2.5 rounded-xl bg-white dark:bg-[#1D1C24] text-[#1D1D1F] dark:text-[#F4F4F6] text-[11px] font-alexandria cursor-pointer whitespace-nowrap"
              >
                كمقتطفات بالأسفل
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`flex flex-col h-full w-full overflow-hidden ${
        embeddedInNotebook
          ? 'bg-transparent text-[#2C241D] dark:text-[#F4EFE6]'
          : 'bg-[#F4F4F6] dark:bg-[#141318] text-[#49494A] dark:text-[#F4F4F6]'
      }`}
    >
      {/* Body (Sub-tabs live inside AtelierLeftRail or notebook header — zero redundant chrome) */}
      <div
        className={
          embeddedInNotebook
            ? 'flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 pt-2.5 pb-10 w-full space-y-5'
            : 'flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 pb-8 max-w-5xl mx-auto w-full space-y-6'
        }
      >
        {subTab === 'tasks_projects' ? (
          <>
            {/* الأهداف (ختمة · تحصين · ذكر يومي) */}
            <section className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold font-alexandria text-[#1D1D1F] dark:text-[#F5F5F7]">
                    الأهداف
                  </h2>
                  <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-alexandria">
                    ختمة · تحصين · ذكر يومي
                  </p>
                </div>

                <button
                  onClick={() => {
                    if (showAddProjectForm) {
                      setShowAddProjectForm(false);
                    } else {
                      openNewProjectWithCategory();
                    }
                  }}
                  data-tip="مشروع جديد"
                  aria-label="مشروع جديد"
                  className="w-9 h-9 rounded-xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Segmented Goal Filter Bar */}
              <div className="grid grid-cols-4 p-1 rounded-xl bg-[#E8E8ED] dark:bg-[#1C1C1E] gap-1 max-w-xs">
                {(
                  [
                    { id: 'all', label: 'الكل', icon: <LayoutGrid className="w-4 h-4" /> },
                    { id: 'khatma', label: 'ختمة', icon: <BookOpen className="w-4 h-4" /> },
                    { id: 'fortification', label: 'تحصين', icon: <ShieldCheck className="w-4 h-4" /> },
                    { id: 'daily_dhikr', label: 'ذكر يومي', icon: <Award className="w-4 h-4" /> },
                  ] as const
                ).map((tab) => {
                  const active = goalFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setGoalFilter(tab.id)}
                      data-tip={`${tab.label} (${categoryCounts[tab.id]})`}
                      aria-label={`${tab.label} (${categoryCounts[tab.id]})`}
                      className={`h-8 rounded-lg transition-colors flex items-center justify-center cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xs'
                          : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {tab.icon}
                    </button>
                  );
                })}
              </div>

              {/* New Project Builder */}
              {showAddProjectForm && (
                <form
                  onSubmit={handleCreateProject}
                  className="rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold font-alexandria text-[#1D1D1F] dark:text-[#F4F4F6]">
                      إضافة مشروع جديد
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddProjectForm(false)}
                      className="text-xs text-[#6E6E73] dark:text-[#C9C3D8] hover:text-[#1D1D1F] dark:hover:text-[#F4F4F6] cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  {/* Goal Category Selector */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8]">
                      نوع المشروع
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F4F4F6] dark:bg-[#282631]">
                      {(['khatma', 'fortification', 'daily_dhikr'] as GoalCategory[]).map((cat) => {
                        const active = builderCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setBuilderCategory(cat);
                              setParseFeedback(null);
                            }}
                            className={`py-2 px-2 rounded-lg text-xs font-alexandria transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-white dark:bg-[#1D1C24] text-[#1D1D1F] dark:text-[#F4F4F6] font-semibold shadow-2xs'
                                : 'text-[#6E6E73] dark:text-[#C9C3D8]'
                            }`}
                          >
                            {GOAL_META[cat].label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#C9C3D8]">
                      {GOAL_META[builderCategory].description}
                    </p>
                  </div>

                  {/* ─── KHATMA SIMPLIFIED BUILDER ─── */}
                  {builderCategory === 'khatma' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            اسم الختمة (اختياري)
                          </label>
                          <input
                            type="text"
                            value={projName}
                            onChange={(e) => setProjName(e.target.value)}
                            placeholder="مثلاً: ختمة الشهر"
                            className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            طريقة التقدير
                          </label>
                          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F4F6] dark:bg-[#282631]">
                            <button
                              type="button"
                              onClick={() => setKhatmaMode('duration')}
                              className={`py-1.5 rounded-lg text-[11px] font-alexandria cursor-pointer ${
                                khatmaMode === 'duration'
                                  ? 'bg-white dark:bg-[#1D1C24] font-semibold text-[#1D1D1F] dark:text-[#F4F4F6]'
                                  : 'text-[#6E6E73] dark:text-[#C9C3D8]'
                              }`}
                            >
                              تحديد المدة
                            </button>
                            <button
                              type="button"
                              onClick={() => setKhatmaMode('start_page')}
                              className={`py-1.5 rounded-lg text-[11px] font-alexandria cursor-pointer ${
                                khatmaMode === 'start_page'
                                  ? 'bg-white dark:bg-[#1D1C24] font-semibold text-[#1D1D1F] dark:text-[#F4F4F6]'
                                  : 'text-[#6E6E73] dark:text-[#C9C3D8]'
                              }`}
                            >
                              نقطة البداية
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {khatmaMode === 'duration' ? (
                          <div>
                            <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                              المدة بالأيام
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={khatmaDurationInput}
                              onChange={(e) =>
                                setKhatmaDurationInput(Math.max(1, Number(e.target.value) || 1))
                              }
                              className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono tabular-nums focus:outline-none"
                            />
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {[7, 10, 15, 30, 60].map((d) => (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => setKhatmaDurationInput(d)}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-mono tabular-nums cursor-pointer ${
                                    khatmaDurationInput === d
                                      ? 'bg-[#1D1D1F] dark:bg-[#E6E2F0] text-white dark:text-[#1D1C24]'
                                      : 'bg-[#F4F4F6] dark:bg-[#282631] text-[#6E6E73] dark:text-[#C9C3D8]'
                                  }`}
                                >
                                  {d} ي
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        <div className={khatmaMode === 'start_page' ? 'sm:col-span-2' : ''}>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            نقطة البداية (صفحة 1 – 604)
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              max={604}
                              value={khatmaStartPage}
                              onChange={(e) =>
                                setKhatmaStartPage(Math.max(1, Math.min(604, Number(e.target.value) || 1)))
                              }
                              className="flex-1 px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono tabular-nums focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setKhatmaStartPage(state.page || 1)}
                              className="px-2.5 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-[11px] font-alexandria text-[#1D1D1F] dark:text-[#F4F4F6] cursor-pointer whitespace-nowrap"
                            >
                              موضعي الحالي (ص {state.page || 1})
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Smart Khatma Remaining Preview */}
                      <div
                        style={!isDarkMode ? { backgroundColor: getPlanTheme('mint').bg, color: getPlanTheme('mint').text70 } : undefined}
                        className="p-3 rounded-xl dark:bg-[#282631] grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums"
                      >
                        <div>
                          <span className="block text-[10px] opacity-75">الصفحات المتبقية</span>
                          <span className="text-xs font-bold font-mono">{liveKhatmaEstimation.remainingPages} ص</span>
                        </div>
                        <div>
                          <span className="block text-[10px] opacity-75">الورد اليومي</span>
                          <span className="text-xs font-bold font-mono">{liveKhatmaEstimation.dailyPagesSuggested} ص/يوم</span>
                        </div>
                        <div>
                          <span className="block text-[10px] opacity-75">المتبقي المقدر</span>
                          <span className="text-xs font-bold font-mono">{liveKhatmaEstimation.estimatedDaysRemaining} يوم</span>
                        </div>
                        <div>
                          <span className="block text-[10px] opacity-75">الوقت اليومي</span>
                          <span className="text-xs font-bold font-mono">~{liveKhatmaEstimation.estimatedMinutesPerDay} د</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ─── FORTIFICATION BUILDER ─── */}
                  {builderCategory === 'fortification' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            اسم مشروع التحصين
                          </label>
                          <input
                            type="text"
                            value={projName}
                            onChange={(e) => setProjName(e.target.value)}
                            placeholder={`التحصين ${categoryCounts.fortification + 1}`}
                            className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            المدة (أيام)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={projDurationDays}
                            onChange={(e) => setProjDurationDays(Math.max(1, Number(e.target.value) || 30))}
                            className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>

                      {renderFortificationConverter('builder')}

                      {/* Draft Surahs/Ayahs Checklist */}
                      {draftFortTasks.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold font-alexandria text-[#6E6E73] dark:text-[#C9C3D8]">
                            قائمة السور والآيات ({draftFortTasks.length})
                          </span>
                          <div className="space-y-1">
                            {draftFortTasks.map((dt) => (
                              <div
                                key={dt.id}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold font-alexandria">{dt.title}</span>
                                  <span className="text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mr-2">
                                    {dt.ayahRange}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <input
                                    type="number"
                                    min={1}
                                    value={dt.dailyTarget}
                                    onChange={(e) => {
                                      const val = Math.max(1, Number(e.target.value) || 1);
                                      setDraftFortTasks((prev) =>
                                        prev.map((x) => (x.id === dt.id ? { ...x, dailyTarget: val } : x))
                                      );
                                    }}
                                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-[11px] font-mono text-center tabular-nums focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftFortTasks((prev) => prev.filter((x) => x.id !== dt.id))
                                    }
                                    className="text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F4F4F6] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Draft Quran Excerpts */}
                      {draftFortExcerpts.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold font-alexandria text-[#6E6E73] dark:text-[#C9C3D8]">
                            مقتطفات من القرآن (تُعرض أسفل القائمة · {draftFortExcerpts.length})
                          </span>
                          <div className="space-y-1.5">
                            {draftFortExcerpts.map((ex) => (
                              <div
                                key={ex.id}
                                className="p-2.5 rounded-xl bg-[#EFEBF7] dark:bg-[#282631] space-y-1"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold font-alexandria">
                                    [{ex.surahName}: {ex.ayahRange}]
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftFortExcerpts((prev) => prev.filter((x) => x.id !== ex.id))
                                    }
                                    className="opacity-70 hover:opacity-100 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <p className="text-xs font-quran leading-relaxed">
                                  {ex.ayahText}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ─── DAILY DHIKR BUILDER ─── */}
                  {builderCategory === 'daily_dhikr' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            اسم المشروع
                          </label>
                          <input
                            type="text"
                            required
                            value={projName}
                            onChange={(e) => setProjName(e.target.value)}
                            placeholder="ورد الاستغفار اليومي"
                            className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            التكرار
                          </label>
                          <select
                            value={projRecurrence}
                            onChange={(e) => setProjRecurrence(e.target.value as 'daily' | 'weekly')}
                            className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                          >
                            <option value="daily">يومي</option>
                            <option value="weekly">أسبوعي</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#C9C3D8] mb-1">
                            المدة (أيام)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={projDurationDays}
                            onChange={(e) => setProjDurationDays(Math.max(1, Number(e.target.value) || 7))}
                            className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold font-alexandria">الأذكار المرتبطة</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftDhikrTasks((prev) => [
                                ...prev,
                                { tempId: `dh_${Date.now()}`, title: '', textContent: '', dailyTarget: 100 },
                              ])
                            }
                            className="text-xs font-medium text-[#1D1D1F] dark:text-[#F4F4F6] flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة ذكر</span>
                          </button>
                        </div>

                        {draftDhikrTasks.map((dt) => (
                          <div
                            key={dt.tempId}
                            className="p-3 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] space-y-2"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                required
                                placeholder="اسم الذكر"
                                value={dt.title}
                                onChange={(e) =>
                                  setDraftDhikrTasks((prev) =>
                                    prev.map((x) => (x.tempId === dt.tempId ? { ...x, title: e.target.value } : x))
                                  )
                                }
                                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1D1C24] text-xs focus:outline-none"
                              />
                              <input
                                type="number"
                                min={1}
                                value={dt.dailyTarget}
                                onChange={(e) =>
                                  setDraftDhikrTasks((prev) =>
                                    prev.map((x) =>
                                      x.tempId === dt.tempId
                                        ? { ...x, dailyTarget: Math.max(1, Number(e.target.value) || 1) }
                                        : x
                                    )
                                  )
                                }
                                placeholder="العدد اليومي"
                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                              />
                            </div>
                            <input
                              type="text"
                              placeholder="صيغة الذكر"
                              value={dt.textContent}
                              onChange={(e) =>
                                setDraftDhikrTasks((prev) =>
                                  prev.map((x) => (x.tempId === dt.tempId ? { ...x, textContent: e.target.value } : x))
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1D1C24] text-xs focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-alexandria font-semibold hover:opacity-90 cursor-pointer"
                  >
                    حفظ المشروع
                  </button>
                </form>
              )}

              {/* Projects List */}
              {filteredProjects.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#1D1C24] p-6 text-center space-y-2.5">
                  <p className="text-xs font-alexandria text-[#6E6E73] dark:text-[#C9C3D8]">
                    لا توجد مشاريع ضمن تصنيف «{goalFilter === 'all' ? 'الكل' : GOAL_META[goalFilter].label}» بعد.
                  </p>
                  <button
                    type="button"
                    onClick={() => openNewProjectWithCategory(goalFilter === 'all' ? 'khatma' : goalFilter)}
                    className="px-4 py-2 rounded-xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-alexandria font-semibold cursor-pointer"
                  >
                    إضافة مشروع {goalFilter === 'all' ? '' : GOAL_META[goalFilter].label}
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredProjects.map((project) => {
                    const cat = inferCategory(project);
                    const pTheme = getPlanTheme(project.colorTheme || GOAL_META[cat].colorTheme);

                    const completedTasks = project.tasks.filter((t) => t.isDone).length;
                    const totalTasks = project.tasks.length;
                    const overallPct =
                      totalTasks > 0
                        ? Math.round(
                            project.tasks.reduce(
                              (acc, t) =>
                                acc +
                                Math.min(
                                  100,
                                  Math.round(
                                    (t.completedCount /
                                      Math.max(1, t.totalProjectTarget || t.dailyTarget * project.durationDays)) *
                                      100
                                  )
                                ),
                              0
                            ) / totalTasks
                          )
                        : 0;

                    const khatmaEst =
                      cat === 'khatma'
                        ? estimateKhatmaProject({
                            startPage: project.startPage || 1,
                            currentPage: project.currentPage,
                            targetPages: project.targetPages || 604,
                            durationDays: project.durationDays,
                            completedPagesOverride: project.tasks[0]?.completedCount,
                            avgPagesPerDayPace: Math.max(10, Math.round(analytics.rolling7AvgPages || 20)),
                            avgMinutesPerPage: Math.max(0.8, (analytics.weightedAvgSecPerStdPage || 110) / 60),
                          })
                        : null;

                    const excerpts = project.quranExcerpts || [];
                    const isExcerptsCollapsed = Boolean(collapsedExcerptsProjIds[project.id]);
                    const isInlineOpen = activeInlineFortProjId === project.id;

                    return (
                      <div
                        key={project.id}
                        style={!isDarkMode ? { backgroundColor: pTheme.bg, color: pTheme.text70 } : undefined}
                        className="rounded-2xl dark:bg-[#1D1C24] p-4 space-y-3.5"
                      >
                        {/* Project Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5 text-[10px] opacity-75 dark:text-[#C9C3D8] tabular-nums">
                              <span>{GOAL_META[cat].label}</span>
                              <span aria-hidden="true">·</span>
                              <span>{project.recurrence === 'daily' ? 'يومي' : 'أسبوعي'}</span>
                              <span aria-hidden="true">·</span>
                              <span>{project.durationDays} يوم</span>
                            </div>
                            <h3
                              style={!isDarkMode ? { color: pTheme.text70 } : undefined}
                              className="text-sm font-bold font-alexandria dark:text-[#F4F4F6]"
                            >
                              {project.name}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              style={
                                !isDarkMode
                                  ? { backgroundColor: pTheme.muted, color: pTheme.text70 }
                                  : undefined
                              }
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 dark:bg-[#282631] dark:text-[#C9C3D8] tabular-nums"
                            >
                              {project.isComplete ? (
                                <>
                                  <Unlock className="w-3 h-3" />
                                  <span>مكتمل</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" />
                                  <span className="font-mono">
                                    {completedTasks}/{totalTasks}
                                  </span>
                                </>
                              )}
                            </span>

                            <button
                              type="button"
                              title="صلاحيات المشاركة"
                              aria-label="صلاحيات المشاركة"
                              aria-expanded={sharingOpenProjId === project.id}
                              onClick={() =>
                                setSharingOpenProjId((cur) => (cur === project.id ? null : project.id))
                              }
                              className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              title="حذف المشروع"
                              onClick={() => handleDeleteProject(project.id)}
                              className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {sharingOpenProjId === project.id && (
                          <PlanSharingEditor
                            project={project}
                            onChange={(sharing) =>
                              onUpdateState((prev) => ({
                                ...prev,
                                projects: (prev.projects || []).map((p) =>
                                  p.id === project.id ? { ...p, sharing } : p
                                ),
                              }))
                            }
                          />
                        )}

                        {/* Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] tabular-nums">
                            <span className="opacity-75 dark:text-[#C9C3D8] font-mono">
                              {project.isActivated !== false && project.startDate
                                ? `${project.startDate} ← ${project.endDate || ''}`
                                : `المدة: ${project.durationDays} يوم (بانتظار التفعيل من مسطور)`}
                            </span>
                            <span className="font-mono font-semibold dark:text-[#F4F4F6]">
                              {overallPct}%
                            </span>
                          </div>
                          <div
                            style={!isDarkMode ? { backgroundColor: pTheme.chip } : undefined}
                            className="w-full h-1.5 rounded-full dark:bg-[#282631] overflow-hidden"
                          >
                            <div
                              style={{
                                width: `${overallPct}%`,
                                backgroundColor: !isDarkMode ? pTheme.text70 : undefined,
                              }}
                              className="h-full rounded-full dark:bg-[#E6E2F0] transition-all duration-300"
                            />
                          </div>
                        </div>

                        {/* Khatma Smart Remaining Estimator Strip */}
                        {khatmaEst && (
                          <div
                            style={!isDarkMode ? { backgroundColor: pTheme.surface } : undefined}
                            className="p-3 rounded-xl dark:bg-[#282631] space-y-2.5"
                          >
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                              <div>
                                <span className="block text-[10px] opacity-70">الموضع الحالي</span>
                                <span className="text-xs font-bold font-mono">ص {khatmaEst.currentPage}</span>
                              </div>
                              <div>
                                <span className="block text-[10px] opacity-70">الصفحات المتبقية</span>
                                <span className="text-xs font-bold font-mono">{khatmaEst.remainingPages} ص</span>
                              </div>
                              <div>
                                <span className="block text-[10px] opacity-70">المطلوب يومياً</span>
                                <span className="text-xs font-bold font-mono">{khatmaEst.dailyPagesSuggested} ص/يوم</span>
                              </div>
                              <div>
                                <span className="block text-[10px] opacity-70">الأيام المتبقية</span>
                                <span className="text-xs font-bold font-mono">~{khatmaEst.estimatedDaysRemaining} يوم</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <span className="text-[10px] opacity-75">تحديث الصفحة التي وصلت إليها:</span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={khatmaEst.startPage}
                                  max={khatmaEst.totalPages}
                                  value={khatmaPageInputs[project.id] ?? khatmaEst.currentPage}
                                  onChange={(e) =>
                                    setKhatmaPageInputs((prev) => ({
                                      ...prev,
                                      [project.id]: Number(e.target.value) || khatmaEst.startPage,
                                    }))
                                  }
                                  className="w-16 px-2 py-1 rounded-lg bg-white/80 dark:bg-[#1D1C24] text-xs font-mono text-center tabular-nums focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateKhatmaPage(
                                      project,
                                      khatmaPageInputs[project.id] ?? khatmaEst.currentPage
                                    )
                                  }
                                  style={
                                    !isDarkMode
                                      ? { backgroundColor: pTheme.muted, color: pTheme.text70 }
                                      : undefined
                                  }
                                  className="px-2.5 py-1 rounded-lg dark:bg-[#1D1C24] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  تحديث المتبقي
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Tasks / Surahs & Verses Checklist */}
                        <div className="space-y-1.5">
                          {project.tasks.map((task) => {
                            const totalTarget = Math.max(
                              1,
                              task.totalProjectTarget || task.dailyTarget * project.durationDays
                            );
                            const taskPct = Math.min(
                              100,
                              Math.round((task.completedCount / totalTarget) * 100)
                            );
                            return (
                              <div
                                key={task.id}
                                style={!isDarkMode ? { backgroundColor: pTheme.surface } : undefined}
                                className="px-3 py-2.5 rounded-xl dark:bg-[#282631] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5 flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    {task.isDone ? (
                                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    ) : (
                                      <Circle className="w-4 h-4 opacity-50 shrink-0" />
                                    )}
                                    <span
                                      className={`text-xs font-semibold font-alexandria ${
                                        task.isDone ? 'line-through opacity-60' : ''
                                      }`}
                                    >
                                      {task.title}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] opacity-75 pr-6 tabular-nums">
                                    {task.surahName && (
                                      <span>
                                        {task.surahName}
                                        {task.ayahRange ? ` · ${task.ayahRange}` : ''}
                                      </span>
                                    )}
                                    {task.textContent && <span>{task.textContent}</span>}
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono font-semibold">
                                      التكرار: {task.dailyTarget}×
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">
                                      {task.completedCount}/{totalTarget} ({taskPct}%)
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 pr-6 sm:pr-0">
                                  {!task.isDone ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleAdvanceProjectTask(project, task, false)}
                                        style={
                                          !isDarkMode
                                            ? { backgroundColor: pTheme.muted, color: pTheme.text70 }
                                            : undefined
                                        }
                                        className="px-2.5 py-1.5 rounded-lg dark:bg-[#1D1C24] dark:text-[#F4F4F6] hover:opacity-85 text-[11px] font-semibold transition-opacity cursor-pointer whitespace-nowrap tabular-nums"
                                      >
                                        +{task.dailyTarget}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAdvanceProjectTask(project, task, true)}
                                        style={
                                          !isDarkMode
                                            ? { backgroundColor: pTheme.text70, color: '#FFFFFF' }
                                            : undefined
                                        }
                                        className="px-2.5 py-1.5 rounded-lg dark:bg-[#E6E2F0] dark:text-[#1D1C24] text-[11px] font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                                      >
                                        إتمام
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-[11px] font-medium opacity-75 flex items-center gap-1">
                                      <Check className="w-3.5 h-3.5" />
                                      مكتمل
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Fortification Inline Add / Parse / Image Converter */}
                        {cat === 'fortification' && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveInlineFortProjId(isInlineOpen ? null : project.id);
                                setInlineFeedback(null);
                                setInlineParsed([]);
                              }}
                              style={
                                !isDarkMode
                                  ? { backgroundColor: pTheme.muted, color: pTheme.text70 }
                                  : undefined
                              }
                              className="w-full py-2 px-3 rounded-xl dark:bg-[#282631] dark:text-[#E6E2F0] text-xs font-alexandria font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                            >
                              <Wand2 className="w-3.5 h-3.5" />
                              <span>
                                {isInlineOpen
                                  ? 'إخفاء أداة إضافة وقراءة الآيات'
                                  : '+ إضافة آيات وسور أو قراءتها وتحويلها لمقتطفات'}
                              </span>
                            </button>

                            {isInlineOpen && renderFortificationConverter('inline', project)}
                          </div>
                        )}

                        {/* Bottom Quran Excerpts Section (مقتطفات من القرآن في أسفل قائمة المشروع) */}
                        {(cat === 'fortification' || excerpts.length > 0) && (
                          <div
                            style={!isDarkMode ? { backgroundColor: pTheme.surface } : undefined}
                            className="p-3.5 rounded-2xl dark:bg-[#282631] space-y-2.5"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedExcerptsProjIds((prev) => ({
                                  ...prev,
                                  [project.id]: !prev[project.id],
                                }))
                              }
                              className="w-full flex items-center justify-between text-xs font-bold font-alexandria cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 shrink-0" />
                                <span>مقتطفات من القرآن ({excerpts.length})</span>
                              </span>
                              {isExcerptsCollapsed ? (
                                <ChevronDown className="w-4 h-4 opacity-70" />
                              ) : (
                                <ChevronUp className="w-4 h-4 opacity-70" />
                              )}
                            </button>

                            {!isExcerptsCollapsed && (
                              excerpts.length === 0 ? (
                                <p className="text-[11px] opacity-75 font-alexandria">
                                  لا توجد مقتطفات مضافة بعد — اضغط «+ إضافة آيات وسور أو قراءتها» لإضافة آيات محددة هنا.
                                </p>
                              ) : (
                                <div className="space-y-2.5">
                                  {excerpts.map((ex) => (
                                    <div
                                      key={ex.id}
                                      style={!isDarkMode ? { backgroundColor: '#FFFFFF' } : undefined}
                                      className="p-3.5 rounded-xl dark:bg-[#1D1C24] space-y-2"
                                    >
                                      <p className="text-sm sm:text-[15px] font-quran leading-[2.15] text-right">
                                        {ex.ayahText}
                                      </p>

                                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                                        <span className="font-alexandria font-bold opacity-85">
                                          [{ex.surahName}: {ex.ayahRange}]
                                          {ex.completedToday ? ` · قُرئت ${ex.completedToday}×` : ''}
                                        </span>

                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleIncrementExcerpt(project.id, ex.id)}
                                            style={
                                              !isDarkMode
                                                ? { backgroundColor: pTheme.muted, color: pTheme.text70 }
                                                : undefined
                                            }
                                            className="px-2.5 py-1 rounded-lg dark:bg-[#282631] dark:text-[#E6E2F0] text-[11px] font-semibold cursor-pointer tabular-nums"
                                          >
                                            +1 قراءة
                                          </button>
                                          <button
                                            type="button"
                                            title="حذف المقتطف"
                                            onClick={() => handleRemoveExcerpt(project.id, ex.id)}
                                            className="p-1 rounded-lg opacity-55 hover:opacity-100 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* المهام المستقلة */}
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold font-alexandria text-[#1D1D1F] dark:text-[#F5F5F7]">
                  المهام المستقلة
                </h2>

                <button
                  onClick={() => setShowAddIndForm((v) => !v)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-alexandria font-medium flex items-center gap-1 cursor-pointer hover:opacity-80"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة</span>
                </button>
              </div>

              {showAddIndForm && (
                <form
                  onSubmit={handleCreateIndependentTask}
                  className="rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={indTitle}
                      onChange={(e) => setIndTitle(e.target.value)}
                      placeholder="عنوان المهمة"
                      className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                    />
                    <select
                      value={indCategory}
                      onChange={(e) => setIndCategory(e.target.value as IndependentTask['category'])}
                      className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                    >
                      <option value="morning_evening">أذكار الصباح والمساء</option>
                      <option value="fortification">آيات التحصين</option>
                      <option value="quran_verses">آيات من القرآن</option>
                      <option value="khatma">الختمة</option>
                      <option value="general_dhikr">الأذكار العامة</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={indType}
                      onChange={(e) => setIndType(e.target.value as TaskEntityType)}
                      className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                    >
                      <option value="text">ذكر</option>
                      <option value="surah_ayah">سورة / آية</option>
                      <option value="khatma">ختمة</option>
                    </select>

                    <input
                      type="number"
                      min={1}
                      value={indDailyTarget}
                      onChange={(e) => setIndDailyTarget(Math.max(1, Number(e.target.value) || 1))}
                      placeholder="الهدف اليومي"
                      className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs font-mono tabular-nums focus:outline-none"
                    />
                  </div>

                  {indType === 'surah_ayah' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={indSurah}
                        onChange={(e) => setIndSurah(e.target.value)}
                        placeholder="السورة"
                        className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                      />
                      <input
                        type="text"
                        value={indAyahRange}
                        onChange={(e) => setIndAyahRange(e.target.value)}
                        placeholder="الآيات"
                        className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                      />
                    </div>
                  )}

                  {indType === 'text' && (
                    <input
                      type="text"
                      value={indText}
                      onChange={(e) => setIndText(e.target.value)}
                      placeholder="النص"
                      className="w-full px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                    />
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAddIndForm(false)}
                      className="px-3 py-1.5 rounded-xl text-xs text-[#6E6E73] dark:text-[#8E8E93] cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-semibold cursor-pointer"
                    >
                      حفظ
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {independentTasks.map((task) => {
                  const pct = Math.min(
                    100,
                    Math.round((task.completedToday / Math.max(1, task.dailyTarget)) * 100)
                  );
                  const isDone = task.completedToday >= task.dailyTarget;
                  return (
                    <div
                      key={task.id}
                      className="rounded-2xl bg-white dark:bg-[#1D1C24] p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {task.taskType === 'text' ? (
                              <FileText className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93] shrink-0" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93] shrink-0" />
                            )}
                            <h3 className="text-xs font-semibold font-alexandria text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {task.title}
                            </h3>
                          </div>
                          <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
                            {getTaskTypeLabel(task.taskType)}
                          </span>
                        </div>

                        {task.surahName && (
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] pr-5">
                            {task.surahName} · {task.ayahRange}
                          </p>
                        )}
                        {task.textContent && (
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] pr-5 leading-relaxed">
                            {task.textContent}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
                          <span>
                            {task.completedToday} / {task.dailyTarget}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#F4F4F6] dark:bg-[#282631] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        {!isDone ? (
                          <>
                            <button
                              onClick={() => handleToggleOrIncrementIndependent(task, false)}
                              className="flex-1 py-1.5 rounded-lg bg-[#F4F4F6] dark:bg-[#282631] text-[#1D1D1F] dark:text-[#F5F5F7] text-[11px] font-medium cursor-pointer hover:opacity-80"
                            >
                              + دفعة
                            </button>
                            <button
                              onClick={() => handleToggleOrIncrementIndependent(task, true)}
                              className="py-1.5 px-3 rounded-lg bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-[11px] font-medium cursor-pointer"
                            >
                              إتمام
                            </button>
                          </>
                        ) : (
                          <div className="w-full flex items-center justify-between text-[11px]">
                            <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              مكتمل
                            </span>
                            <button
                              onClick={() => handleResetIndependentTask(task.id)}
                              className="text-[#6E6E73] dark:text-[#8E8E93] hover:underline cursor-pointer"
                            >
                              إعادة
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          /* الأوقات والمدينة */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold font-alexandria">الأوقات والمدينة</h2>
              {savedTimeNotice && (
                <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93]">
                  تم الحفظ
                </span>
              )}
            </div>

            {/* المدينة ومواقيت الصلاة */}
            <div className="rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold font-alexandria">
                  <MapPin className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                  <span>المدينة (30 دقيقة لكل صلاة)</span>
                </div>
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93]">
                  {timeConfig.city}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CITY_PRAYER_PRESETS.map((c) => {
                  const active = timeConfig.city === c.name;
                  return (
                    <button
                      key={c.name}
                      onClick={() => handleSelectCity(c.name)}
                      className={`px-3 py-1 rounded-lg text-xs font-alexandria transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold'
                          : 'bg-[#F4F4F6] dark:bg-[#282631] text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customCityInput}
                  onChange={(e) => setCustomCityInput(e.target.value)}
                  placeholder="مدينة أخرى..."
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-xs focus:outline-none"
                />
                <button
                  onClick={() => handleSelectCity(customCityInput || 'الرياض')}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  اعتماد
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                {timeConfig.prayerWindows.map((pw) => (
                  <div
                    key={pw.name}
                    className="p-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631] text-center space-y-0.5"
                  >
                    <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                      {pw.label.replace(' (30 د)', '')}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] block tabular-nums">
                      {pw.startTime}–{pw.endTime}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 3 فترات مشغول */}
            <div className="rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold font-alexandria">
                <Briefcase className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                <span>فترات الانشغال</span>
              </div>

              <div className="space-y-2">
                {timeConfig.busySlots.slice(0, 3).map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631]"
                  >
                    <div className="sm:col-span-6 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-[#6E6E73] dark:bg-[#8E8E93] text-white dark:text-[#121214] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={slot.label}
                        onChange={(e) =>
                          handleUpdateSlot('busySlots', slot.id, 'label', e.target.value)
                        }
                        className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-xs focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">من</span>
                      <input
                        type="time"
                        value={slot.from}
                        onChange={(e) =>
                          handleUpdateSlot('busySlots', slot.id, 'from', e.target.value)
                        }
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">إلى</span>
                      <input
                        type="time"
                        value={slot.to}
                        onChange={(e) =>
                          handleUpdateSlot('busySlots', slot.id, 'to', e.target.value)
                        }
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3 فترات متاح */}
            <div className="rounded-2xl bg-white dark:bg-[#1D1C24] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold font-alexandria">
                <Sun className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                <span>الفترات المتاحة</span>
              </div>

              <div className="space-y-2">
                {timeConfig.availableSlots.slice(0, 3).map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-xl bg-[#F4F4F6] dark:bg-[#282631]"
                  >
                    <div className="sm:col-span-6 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={slot.label}
                        onChange={(e) =>
                          handleUpdateSlot('availableSlots', slot.id, 'label', e.target.value)
                        }
                        className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-xs focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">من</span>
                      <input
                        type="time"
                        value={slot.from}
                        onChange={(e) =>
                          handleUpdateSlot('availableSlots', slot.id, 'from', e.target.value)
                        }
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">إلى</span>
                      <input
                        type="time"
                        value={slot.to}
                        onChange={(e) =>
                          handleUpdateSlot('availableSlots', slot.id, 'to', e.target.value)
                        }
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#1D1C24] text-xs font-mono tabular-nums focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
