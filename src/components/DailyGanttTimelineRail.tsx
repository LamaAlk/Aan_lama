import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PatternLayer } from './PatternLayer';
import {
  Camera,
  Check,
  ChevronDown,
  Clock,
  FastForward,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarStylePreferences,
  DailyTimelineEntry,
  ProjectNotebookData,
  ProjectPlan,
  PrivacyLevel,
  SessionRecord,
  TimeScheduleConfig,
} from '../types';
import {
  getAtelierCoverInlineStyle,
  getCustomBackgroundImageStyle,
  getStitchedLeatherTextureUrl,
} from '../utils/atelierTextures';
import { darkenHex, getPlanTheme, hexToRgba, PASTEL_FAMILY_LIST } from '../utils/palette';
import { LayeredShadowPhysics } from '../utils/tactilePbrEngine';
import { SvgDigits } from '../utils/radialCalligraphySvg';
import { SeamlessAlphaPbrLayer } from './AlphaOverlayControl';
import { useCloudSession } from '../cloud/CloudSession';
import { CloudError, deletePost, parseHallKey, publishPost } from '../cloud/cloud';
import { planSharingOf } from '../cloud/sahifaViews';
import { FlagTextInput } from './social/FlagTextInput';
import { FlagGlyph, PRIVACY_CHOICES } from './social/ui';

interface DailyGanttTimelineRailProps {
  project: ProjectPlan | null;
  projects?: ProjectPlan[];
  selectedDateStr: string;
  selectedDateFormatted: string;
  daySessions: SessionRecord[];
  timeConfig: TimeScheduleConfig;
  calPrefs?: CalendarStylePreferences;
  isDark: boolean;
  pbrPhysics?: LayeredShadowPhysics;
  raw4kTextureUrl?: string;
  pbrFrameCoverUrl?: string;
  lightAngleDeg?: number;
  syncedHourDec?: number;
  isPlaying?: boolean;
  speedMult?: number;
  onTogglePlay?: () => void;
  onToggleSpeed?: () => void;
  onSnapToNow?: () => void;
  onSelectProject?: (projectId: string) => void;
  onUpdateProjectNotebook: (projectId: string, notebook: ProjectNotebookData) => void;
  onOpenManualEntry?: (dateStr?: string) => void;
}

// Strict 24-hour grid: 1 row = 1 exact hour (00:00..23:00)
const TIMELINE_HOURS = Array.from({ length: 24 }, (_, i) => i);
const ROW_HEIGHT_PX = 68;
const DURATION_QUICK_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3];

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function toArabicDigits(val: number | string): string {
  return String(val).replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
}

function formatHourArIndic(hour24: number): string {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  return `${toArabicDigits(String(h).padStart(2, '0'))}:٠٠`;
}

function formatClockParts(decHour: number): { timeAscii: string; suffix: string } {
  const safe = ((decHour % 24) + 24) % 24;
  const h = Math.floor(safe);
  const m = Math.floor((safe - h) * 60);
  const suffix = h < 12 ? 'ص' : 'م';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return {
    timeAscii: `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    suffix,
  };
}

function formatClock24Ascii(decHour: number): string {
  const safe = ((decHour % 24) + 24) % 24;
  const h = Math.floor(safe);
  const m = Math.floor((safe - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatDurationAr(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return toArabicDigits(String(rounded).replace('.', '٫'));
}

export const DailyGanttTimelineRail: React.FC<DailyGanttTimelineRailProps> = ({
  project,
  projects = [],
  selectedDateStr,
  selectedDateFormatted,
  daySessions,
  timeConfig,
  calPrefs,
  isDark,
  pbrPhysics,
  raw4kTextureUrl,
  pbrFrameCoverUrl,
  lightAngleDeg = 45,
  syncedHourDec,
  isPlaying: externalIsPlaying,
  speedMult: externalSpeedMult,
  onTogglePlay,
  onToggleSpeed,
  onSnapToNow,
  onSelectProject,
  onUpdateProjectNotebook,
  onOpenManualEntry,
}) => {
  const [internalHourDec, setInternalHourDec] = useState<number>(() => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  });
  const [internalPlaying, setInternalPlaying] = useState<boolean>(false);
  const [internalSpeed, setInternalSpeed] = useState<number>(1);

  const isPlaying = externalIsPlaying ?? internalPlaying;
  const speedMult = externalSpeedMult ?? internalSpeed;
  const currentHourDec = syncedHourDec ?? internalHourDec;

  const [showProjectMenu, setShowProjectMenu] = useState<boolean>(false);
  const [addingAtHour, setAddingAtHour] = useState<number | null>(null);
  const [draftHourInput, setDraftHourInput] = useState<number>(8);
  const [draftMinuteInput, setDraftMinuteInput] = useState<number>(0);
  const [draftDurationHours, setDraftDurationHours] = useState<number>(1.5);
  const [draftColorHex, setDraftColorHex] = useState<string>('');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');
  const [draftImageUrl, setDraftImageUrl] = useState<string | undefined>(undefined);
  const [draftFlags, setDraftFlags] = useState<string[]>([]);
  const [draftVisibility, setDraftVisibility] = useState<PrivacyLevel>('only_me');
  const [publishError, setPublishError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const cloudSession = useCloudSession();

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef<boolean>(false);
  const slotPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const quickReplaceTargetRef = useRef<{ hourNum: number; entryId?: string } | null>(null);

  // Fallback internal clock if parent did not supply syncedHourDec
  useEffect(() => {
    if (syncedHourDec !== undefined) return;
    if (internalPlaying) {
      const timer = window.setInterval(() => {
        setInternalHourDec((prev) => {
          const next = prev + 0.03 * internalSpeed;
          return next >= 24 ? next - 24 : next;
        });
      }, 120);
      return () => window.clearInterval(timer);
    }
    const tickReal = () => {
      const d = new Date();
      setInternalHourDec(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600);
    };
    tickReal();
    const id = window.setInterval(tickReal, 15000);
    return () => window.clearInterval(id);
  }, [syncedHourDec, internalPlaying, internalSpeed]);

  // Gently scroll timeline once on mount so the live horizontal red current-time line is centered in view
  useEffect(() => {
    if (hasAutoScrolledRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    hasAutoScrolledRef.current = true;
    const targetY = Math.max(0, currentHourDec * ROW_HEIGHT_PX - el.clientHeight * 0.36);
    el.scrollTop = targetY;
  }, [currentHourDec]);

  const notebook = project?.notebook;
  const activeCover = notebook?.cover || 'cowhide';
  const coverClass = 'cover-flat';
  const coverTexStyle = useMemo(
    () =>
      notebook?.coverCustomImageUrl
        ? getCustomBackgroundImageStyle(
            notebook.coverCustomImageUrl,
            notebook.coverImageScalePct ?? 100,
            notebook.coverImageFit || 'cover'
          )
        : getAtelierCoverInlineStyle(activeCover, notebook?.patternScalePct ?? 100),
    [
      activeCover,
      notebook?.patternScalePct,
      notebook?.coverCustomImageUrl,
      notebook?.coverImageScalePct,
      notebook?.coverImageFit,
    ]
  );
  const leatherFrameTex = useMemo(() => getStitchedLeatherTextureUrl(), []);

  const planTheme = useMemo(() => getPlanTheme(project?.colorTheme), [project?.colorTheme]);
  const defaultTaskBaseHex = planTheme.chip;
  const dailyHours = Math.max(0.25, project?.dailyHours || 1.5);
  const startHour = Math.max(0, Math.min(23.5, notebook?.defaultStartHour ?? 1));
  const displaySubtitle =
    notebook?.coverSubtitle || project?.description || 'من الفكرة إلى الأثر';

  // the pencil beside the notebook icon: edit the title and the line under it
  const [editingHeader, setEditingHeader] = useState(false);
  const [headerDraft, setHeaderDraft] = useState({ title: '', sub: '' });
  const saveHeader = () => {
    if (project && notebook) {
      onUpdateProjectNotebook(project.id, {
        ...notebook,
        coverTitle: headerDraft.title.trim() || undefined,
        coverSubtitle: headerDraft.sub.trim() || undefined,
      });
    }
    setEditingHeader(false);
  };

  const dayTimelineEntries: DailyTimelineEntry[] = useMemo(() => {
    return notebook?.timelineEntriesByDate?.[selectedDateStr] || [];
  }, [notebook, selectedDateStr]);

  const saveTimelineEntriesForDay = (nextEntries: DailyTimelineEntry[]) => {
    if (!project) return;
    const curNb: ProjectNotebookData = notebook || {
      cover: 'cowhide',
      paperStyle: 'ruled',
      deskBg: 'taupe',
      spreads: [
        {
          id: `sp_${project.id}_1`,
          dateStr: selectedDateStr,
          title: project.name,
          rightHtml: '',
          leftHtml: '',
          hashtags: ['#توثيق'],
          bookmarked: true,
        },
      ],
      timelineEntriesByDate: {},
      defaultStartHour: startHour,
    };

    onUpdateProjectNotebook(project.id, {
      ...curNb,
      timelineEntriesByDate: {
        ...(curNb.timelineEntriesByDate || {}),
        [selectedDateStr]: nextEntries,
      },
    });
  };

  const openAddFormAt = (hr: number) => {
    const safeHr = Math.max(0, Math.min(23, Math.floor(hr)));
    setAddingAtHour(safeHr);
    setDraftHourInput(safeHr);
    setDraftMinuteInput(0);
    setDraftDurationHours(1.5);
    setDraftColorHex(defaultTaskBaseHex);
    setDraftTitle(project?.name || '');
    setDraftNote('');
    setDraftImageUrl(undefined);
    setDraftFlags([]);
    setDraftVisibility(project ? planSharingOf(project).posts : 'only_me');
    setPublishError(null);
  };

  const handleSaveSlotEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingAtHour === null || isPublishing) return;
    const chosenHr = Math.max(0, Math.min(23, draftHourInput));
    const chosenMin = Math.max(0, Math.min(59, draftMinuteInput || 0));
    const chosenDur = Math.max(0.25, Math.min(24 - (chosenHr + chosenMin / 60), draftDurationHours || 1));
    const newEntry: DailyTimelineEntry = {
      id: `tl_${Date.now()}`,
      hourNum: chosenHr,
      startMinute: chosenMin,
      hourLabel: formatHourArIndic(chosenHr),
      title: draftTitle.trim() || project?.name || 'توثيق الساعة',
      note: draftNote.trim() || undefined,
      imageDataUrl: draftImageUrl,
      durationHours: chosenDur,
      colorHex: draftColorHex || defaultTaskBaseHex,
      flags: draftFlags.length ? draftFlags : undefined,
      visibility: draftVisibility,
    };

    // Shared posts also go to the shared database (halls, friends, plan followers).
    const me = cloudSession.profile;
    if (draftVisibility !== 'only_me' && me) {
      setIsPublishing(true);
      setPublishError(null);
      try {
        newEntry.remotePostId = await publishPost(me, {
          title: newEntry.title,
          text: newEntry.note || '',
          imageDataUrl: newEntry.imageDataUrl,
          flags: draftFlags,
          visibility: draftVisibility,
          dateStr: selectedDateStr,
          planId: project?.id,
          planName: project?.name,
        });
      } catch (err) {
        setPublishError(
          `حُفظ في مسطورك لكن تعذر نشره: ${err instanceof CloudError ? err.message : 'حاول مرة أخرى'}`
        );
      } finally {
        setIsPublishing(false);
      }
    }

    saveTimelineEntriesForDay([...dayTimelineEntries, newEntry]);
    setAddingAtHour(null);
    setDraftTitle('');
    setDraftNote('');
    setDraftImageUrl(undefined);
    setDraftFlags([]);
  };

  const handleAttachPhotoToHour = (hourNum: number, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const existingAtHour = dayTimelineEntries.find((x) => x.hourNum === hourNum);
      if (existingAtHour) {
        saveTimelineEntriesForDay(
          dayTimelineEntries.map((x) =>
            x.id === existingAtHour.id ? { ...x, imageDataUrl: dataUrl } : x
          )
        );
      } else {
        saveTimelineEntriesForDay([
          ...dayTimelineEntries,
          {
            id: `tl_${Date.now()}`,
            hourNum,
            hourLabel: formatHourArIndic(hourNum),
            title: project?.name || 'صورة التوثيق',
            note: 'توثيق يومي بالصورة',
            imageDataUrl: dataUrl,
            durationHours: 1,
            colorHex: defaultTaskBaseHex,
          },
        ]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteEntry = (entryId: string) => {
    const entry = dayTimelineEntries.find((e) => e.id === entryId);
    if (entry?.remotePostId) void deletePost(entry.remotePostId).catch(() => undefined);
    saveTimelineEntriesForDay(dayTimelineEntries.filter((e) => e.id !== entryId));
  };

  // Exact pixel math: 1 row = 1 hour (ROW_HEIGHT_PX = 68px)
  const clampedNeedleHour = Math.max(0, Math.min(23.98, ((currentHourDec % 24) + 24) % 24));

  // The sahifa dial's «حدث» opens the add form at the current hour. An event is an update on a
  // defined project, so with no project there is nothing to hang it on.
  const openAddRef = useRef<() => void>(() => {});
  openAddRef.current = () => {
    if (!project) {
      window.alert('الحدث تحديث على مشروع. أنشئي دفترًا (مشروعًا) أولًا ثم أضيفي حدثًا له.');
      return;
    }
    openAddFormAt(clampedNeedleHour);
  };
  useEffect(() => {
    const onAdd = () => openAddRef.current();
    window.addEventListener('raqim:add-task', onAdd);
    return () => window.removeEventListener('raqim:add-task', onAdd);
  }, []);
  const needleTopPx = clampedNeedleHour * ROW_HEIGHT_PX;
  const totalGridHeightPx = TIMELINE_HOURS.length * ROW_HEIGHT_PX;

  const customFrameBg = calPrefs?.timelineFrameImageUrl
    ? getCustomBackgroundImageStyle(
        calPrefs.timelineFrameImageUrl,
        calPrefs.timelineFrameImageScalePct ?? 100,
        calPrefs.timelineFrameImageFit || 'cover'
      )
    : pbrFrameCoverUrl
    ? {
        backgroundImage: `url("${pbrFrameCoverUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center center',
      }
    : leatherFrameTex
    ? { backgroundImage: `url("${leatherFrameTex}")`, backgroundSize: '180px 180px' }
    : undefined;

  const customPaperBg = calPrefs?.timelinePaperImageUrl
    ? getCustomBackgroundImageStyle(
        calPrefs.timelinePaperImageUrl,
        calPrefs.timelinePaperImageScalePct ?? 100,
        calPrefs.timelinePaperImageFit || 'cover'
      )
    : undefined;

  const liveClock = formatClockParts(clampedNeedleHour);
  const liveClock24 = formatClock24Ascii(clampedNeedleHour);

  // Resolve 80% opacity background color & readable ink for any task color hex
  const getTaskHighlightStyle = (rawHex: string): { backgroundColor: string; color: string; borderColor: string } => {
    const baseHex = rawHex || defaultTaskBaseHex;
    const effectiveHex = isDark ? darkenHex(baseHex, 0.52) : baseHex;
    return {
      backgroundColor: hexToRgba(effectiveHex, 0.8),
      color: isDark ? '#FAF6EE' : darkenHex(baseHex, 0.72),
      borderColor: hexToRgba(darkenHex(baseHex, isDark ? 0.25 : 0.35), 0.55),
    };
  };

  return (
    <aside
      style={
        {
          ...(calPrefs?.timelineFrameBgHex
            ? { backgroundColor: calPrefs.timelineFrameBgHex }
            : undefined),
          ...(pbrPhysics ? { boxShadow: pbrPhysics.timelineShadow } : undefined),
          ...customFrameBg,
        } as React.CSSProperties
      }
      data-material-surface="timeline_frame"
      className="timeline-leather-outer relative w-full h-full shrink-0 overflow-hidden"
    >
      <SeamlessAlphaPbrLayer
        config={calPrefs?.alphaOverlays?.timeline_frame}
        lightAngleDeg={lightAngleDeg}
        roughnessIntensity={calPrefs?.pbrGrainIntensity ?? 100}
        isDark={isDark}
        maxResolution={calPrefs?.pbrTextureResolution === 2048 ? 2048 : 1500}
        zIndexClass="z-[1]"
      />
      <PatternLayer kind={calPrefs?.patternOverlays?.timeline_frame} />
      <div className="timeline-leather-stitch relative z-[2]">
        {/* Layer 2: Paper Background (خلفية الورقة البيضاء) — all data sits directly on this layer */}
        <div
          style={{
            ...(!isDark && calPrefs?.timelinePaperBgHex
              ? { background: calPrefs.timelinePaperBgHex }
              : undefined),
            ...(calPrefs?.fontFamily ? { fontFamily: calPrefs.fontFamily } : undefined),
            ...(!isDark && calPrefs?.calendarTextHex ? { color: calPrefs.calendarTextHex } : undefined),
          }}
          data-material-surface="timeline_paper"
          className="timeline-sheet-panel relative flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {/* المجتمع — above the time panel (opens the halls; what it shows here comes later) */}
          {cloudSession.profile && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('raqim:open-halls'))}
              className="relative z-20 shrink-0 mx-2 mt-2 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FBF1E6]/90 dark:bg-[#33261A]/90 border border-[#E8CFB3] dark:border-[#5A4128] text-[#964112] dark:text-[#E2B985] text-[10px] font-alexandria font-bold cursor-pointer hover:opacity-90"
            >
              <span className="flex items-center gap-1">
                <FlagGlyph className="w-3 h-3" />
                المجتمع
              </span>
              <span className="text-[9px] font-normal opacity-80">القاعات والأعلام</span>
            </button>
          )}
          {(raw4kTextureUrl || customPaperBg) && (
            <div
              aria-hidden="true"
              style={{
                ...(raw4kTextureUrl
                  ? {
                      backgroundImage: `url("${raw4kTextureUrl}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center center',
                      opacity: 0.65,
                    }
                  : {
                      ...customPaperBg,
                      opacity: calPrefs?.timelinePaperImageOpacity ?? 0.45,
                    }),
              }}
              className="pointer-events-none absolute inset-0 z-0"
            />
          )}
          <SeamlessAlphaPbrLayer
            config={calPrefs?.alphaOverlays?.timeline_paper}
            lightAngleDeg={lightAngleDeg}
            roughnessIntensity={calPrefs?.pbrGrainIntensity ?? 100}
            isDark={isDark}
            maxResolution={calPrefs?.pbrTextureResolution === 2048 ? 2048 : 1500}
            zIndexClass="z-[1]"
          />
          <PatternLayer kind={calPrefs?.patternOverlays?.timeline_paper} />
          <input
            ref={slotPhotoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              const target = quickReplaceTargetRef.current;
              if (f && target) {
                handleAttachPhotoToHour(target.hourNum, f);
              } else if (f) {
                const reader = new FileReader();
                reader.onload = () => setDraftImageUrl(String(reader.result || ''));
                reader.readAsDataURL(f);
              }
              quickReplaceTargetRef.current = null;
              e.target.value = '';
            }}
          />

          {/* Top Project Header on Clean White Paper Timeline */}
          <div className="relative z-10 shrink-0 px-2.5 pt-2.5 pb-2 border-b border-[#EFECE5] dark:border-[#2C2A26] space-y-2">
            <div className="flex items-start gap-2 min-w-0">
              {/* Mini Book Thumbnail */}
              <div
                style={coverTexStyle}
                className={`relative w-6 h-8 rounded-r-[2px] rounded-l-[1px] shrink-0 ${
                  notebook?.coverCustomImageUrl ? '' : coverClass
                } shadow-sm flex items-center justify-center overflow-hidden border border-black/15`}
              >
                {!notebook?.spineHidden && (
                  <div
                    style={
                      notebook?.spineBgHex
                        ? { backgroundColor: notebook.spineBgHex }
                        : undefined
                    }
                    className="absolute top-0 bottom-0 left-0 w-1 bg-[#1A1917]"
                  />
                )}
                {notebook?.coverTintHex && (
                  <div
                    style={{ backgroundColor: notebook.coverTintHex, opacity: 0.3 }}
                    className="absolute inset-0 pointer-events-none"
                  />
                )}
              </div>

              {/* Pencil: edit what is written here (the title and the line under it) */}
              {notebook && project && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderDraft({ title: notebook.coverTitle || project.name || '', sub: displaySubtitle });
                    setEditingHeader((v) => !v);
                  }}
                  aria-label="تعديل المكتوب"
                  aria-pressed={editingHeader}
                  title="تعديل المكتوب"
                  className={`shrink-0 w-5 h-5 mt-1.5 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    editingHeader
                      ? 'bg-[#1A1917] text-white dark:bg-[#C5A572] dark:text-[#141311]'
                      : 'text-[#57534E] dark:text-[#B8B2A6] hover:bg-[#EFECE5] dark:hover:bg-[#24211D]'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}

              {/* Project Title & Switcher */}
              {editingHeader && notebook && project ? (
                <div className="flex-1 min-w-0 space-y-1">
                  {(['title', 'sub'] as const).map((k) => (
                    <input
                      key={k}
                      value={headerDraft[k]}
                      autoFocus={k === 'title'}
                      onChange={(e) => setHeaderDraft((d) => ({ ...d, [k]: e.target.value.slice(0, 60) }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveHeader();
                        if (e.key === 'Escape') setEditingHeader(false);
                      }}
                      aria-label={k === 'title' ? 'العنوان' : 'السطر اللي تحته'}
                      className={`w-full h-6 px-1.5 rounded bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] outline-none focus:border-[#C5A572] font-alexandria ${
                        k === 'title' ? 'text-[11px] font-bold' : 'text-[9px]'
                      }`}
                    />
                  ))}
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={saveHeader}
                      className="h-5 px-2 rounded bg-[#1A1917] text-white dark:bg-[#C5A572] dark:text-[#141311] text-[9px] font-alexandria cursor-pointer"
                    >
                      حفظ
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingHeader(false)}
                      className="h-5 px-2 rounded bg-[#EFEDE8] dark:bg-[#24211D] text-[9px] font-alexandria cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
              <div className="flex-1 min-w-0">
                <div className="text-[8px] font-alexandria text-[#8C877D] dark:text-[#8E887E] truncate">
                  اللوحة · المشروع المفتوح
                </div>

                <button
                  type="button"
                  onClick={() => projects.length > 0 && setShowProjectMenu((v) => !v)}
                  className="w-full flex items-center justify-between gap-0.5 text-right cursor-pointer group"
                >
                  <span className="text-[11px] font-bold font-alexandria text-[#1A1917] dark:text-[#F3EFE6] truncate">
                    {notebook?.coverTitle || project?.name || 'استوديو التصميم'}
                  </span>
                  {projects.length > 0 && (
                    <ChevronDown className="w-3 h-3 text-[#57534E] shrink-0 group-hover:translate-y-0.5 transition-transform" />
                  )}
                </button>

                <div className="text-[8.5px] text-[#8C877D] dark:text-[#8E887E] truncate mt-0.5">
                  {displaySubtitle}
                </div>
              </div>
              )}
            </div>

            {showProjectMenu && projects.length > 0 && (
              <div className="absolute left-3 right-3 top-14 z-40 rounded-lg bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-xl py-1 max-h-48 overflow-y-auto">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProject?.(p.id);
                      setShowProjectMenu(false);
                    }}
                    className={`w-full px-2.5 py-1.5 text-right text-[10.5px] font-alexandria flex items-center justify-between gap-2 cursor-pointer hover:bg-[#EFECE5] dark:hover:bg-[#24211D] ${
                      p.id === project?.id ? 'font-bold text-[#8B6F47] dark:text-[#C5A572]' : ''
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="text-[9px] font-mono opacity-65 shrink-0">
                      {p.durationDays}ي
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Date & + إضافة حدث Button Row */}
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-[9px] font-alexandria font-medium text-[#57534E] dark:text-[#B8B2A6] truncate">
                {toArabicDigits(selectedDateFormatted)}
              </span>

              <button
                type="button"
                onClick={() => openAddFormAt(clampedNeedleHour)}
                data-tip="إضافة حدث"
                data-tip-pos="top"
                aria-label="إضافة حدث"
                className="w-6 h-6 rounded-md border border-[#E5E1D8] dark:border-[#2C2A26] bg-transparent hover:bg-black/5 dark:hover:bg-white/5 text-[#1A1917] dark:text-[#F3EFE6] flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Inline Add Event Form with Fractional Duration (1 row = 1 hour) & Task Color */}
          {addingAtHour !== null && (
            <form
              onSubmit={handleSaveSlotEntry}
              className="relative z-20 shrink-0 bg-transparent p-2.5 border-b border-[#E5E1D8] dark:border-[#3E332A] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-bold font-alexandria text-[#2C241D] dark:text-[#F4EFE6]">
                  مهمة / حدث جديد
                </span>
                <div className="flex items-center gap-1">
                  <select
                    value={draftHourInput}
                    onChange={(e) => setDraftHourInput(Number(e.target.value))}
                    className="h-6 px-1 rounded bg-[#FAF7F0] dark:bg-[#241E19] text-[9.5px] font-mono focus:outline-none"
                    title="الساعة"
                  >
                    {TIMELINE_HOURS.map((h) => (
                      <option key={h} value={h}>
                        {formatHourArIndic(h)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={draftMinuteInput}
                    onChange={(e) => setDraftMinuteInput(Number(e.target.value))}
                    className="h-6 px-1 rounded bg-[#FAF7F0] dark:bg-[#241E19] text-[9.5px] font-mono focus:outline-none"
                    title="الدقائق"
                  >
                    {[0, 15, 30, 45].map((m) => (
                      <option key={m} value={m}>
                        :{toArabicDigits(String(m).padStart(2, '0'))}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingAtHour(null)}
                    className="w-5 h-5 rounded-full bg-[#FAF7F0] dark:bg-[#241E19] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="عنوان المهمة أو الحدث..."
                className="w-full px-2 py-1 rounded bg-[#FAF7F0] dark:bg-[#241E19] text-[10px] focus:outline-none"
              />

              {/* Post text — typing # shows the available flags */}
              <FlagTextInput
                value={draftNote}
                onChange={setDraftNote}
                flags={cloudSession.flags}
                selected={draftFlags}
                onChangeSelected={(keys) => {
                  setDraftFlags(keys);
                  // A flag gathers people in its hall, which shows public posts.
                  if (keys.length > draftFlags.length && draftVisibility !== 'public' && cloudSession.profile) {
                    setDraftVisibility('public');
                  }
                }}
                dateStr={selectedDateStr}
                placeholder="اكتب منشورك… واكتب # لإضافة علم"
                className="px-2 py-1 rounded bg-[#FAF7F0] dark:bg-[#241E19] text-[10px] focus:outline-none"
              />

              {/* Who sees this post */}
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-alexandria font-semibold text-[#6E5F50] dark:text-[#B8AA99]">من يراه</span>
                <div className="flex items-center gap-0.5">
                  {PRIVACY_CHOICES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setDraftVisibility(c.id)}
                      disabled={c.id !== 'only_me' && !cloudSession.profile}
                      aria-pressed={draftVisibility === c.id}
                      title={c.id !== 'only_me' && !cloudSession.profile ? 'سجّل الدخول للنشر' : c.label}
                      className={`h-5 px-1.5 rounded text-[9px] font-alexandria flex items-center gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        draftVisibility === c.id
                          ? 'bg-[#7C5832] text-[#FAF7F0] font-bold'
                          : 'bg-[#FAF7F0] dark:bg-[#241E19] text-[#57534E] dark:text-[#B8B2A6]'
                      }`}
                    >
                      {c.icon}
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              {draftFlags.length > 0 && draftVisibility !== 'public' && (
                <div className="text-[9px] text-[#964112] dark:text-[#E2B985]">
                  الأعلام تظهر في قاعاتها فقط للمنشورات العامة.
                </div>
              )}
              {publishError && <div className="text-[9px] text-[#8E2F3C] dark:text-[#F2B8C0]">{publishError}</div>}
              {!project && (
                <div className="text-[9px] text-[#964112] dark:text-[#E2B985]">
                  أنشئ خطة أولًا من «أداة إدارة الخطط»، فالمنشورات تُحفظ على خطة.
                </div>
              )}

              {/* Fractional Duration Selector (each row = 1 hour, e.g. 1.5h = 1.5 rows) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1 text-[9px] text-[#6E5F50] dark:text-[#B8AA99]">
                  <span className="font-alexandria font-semibold">المدة (ساعات)</span>
                  <input
                    type="number"
                    min={0.25}
                    max={12}
                    step={0.25}
                    value={draftDurationHours}
                    onChange={(e) =>
                      setDraftDurationHours(Math.max(0.25, Math.min(12, Number(e.target.value) || 0.5)))
                    }
                    className="w-14 h-5 px-1.5 rounded bg-[#FAF7F0] dark:bg-[#241E19] text-[9.5px] font-mono tabular-nums text-center focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {DURATION_QUICK_OPTIONS.map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => setDraftDurationHours(dur)}
                      className={`h-5 rounded text-[9px] font-mono tabular-nums cursor-pointer transition-colors ${
                        Math.abs(draftDurationHours - dur) < 0.01
                          ? 'bg-[#7C5832] text-[#FAF7F0] font-bold'
                          : 'bg-[#FAF7F0] dark:bg-[#241E19] text-[#57534E] dark:text-[#B8B2A6]'
                      }`}
                    >
                      {formatDurationAr(dur)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Task Background Color Swatches (applied at 80% opacity on timeline) */}
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {PASTEL_FAMILY_LIST.map((fam) => (
                    <button
                      key={fam.id}
                      type="button"
                      onClick={() => setDraftColorHex(fam.chip)}
                      style={{ backgroundColor: fam.chip }}
                      title={fam.label}
                      className={`w-4 h-4 rounded-sm border cursor-pointer ${
                        draftColorHex === fam.chip
                          ? 'border-[#1A1917] dark:border-white scale-110'
                          : 'border-black/15'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={draftColorHex || defaultTaskBaseHex}
                    onChange={(e) => setDraftColorHex(e.target.value)}
                    title="لون مخصص للمهمة"
                    className="w-4 h-4 rounded-sm cursor-pointer bg-transparent border-0 p-0"
                  />
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      quickReplaceTargetRef.current = null;
                      slotPhotoInputRef.current?.click();
                    }}
                    data-tip={draftImageUrl ? 'تغيير الصورة' : 'إرفاق صورة'}
                    data-tip-pos="top"
                    aria-label={draftImageUrl ? 'تغيير الصورة' : 'إرفاق صورة'}
                    className="w-6 h-6 rounded bg-[#FAF7F0] dark:bg-[#241E19] flex items-center justify-center cursor-pointer"
                  >
                    <Camera className="w-3 h-3" />
                  </button>
                  <button
                    type="submit"
                    disabled={isPublishing}
                    data-tip="حفظ الحدث"
                    data-tip-pos="top"
                    aria-label="حفظ الحدث"
                    className="w-6 h-6 rounded bg-[#7C5832] text-[#FAF7F0] flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Strict 1-Row = 1-Hour Proportional Timeline Canvas with Synchronized Red Current-Time Line */}
          <div
            ref={scrollContainerRef}
            className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden timeline-rail-scroll px-2 py-1.5"
          >
            <div style={{ height: `${totalGridHeightPx}px` }} className="relative min-w-0">
              {/* Layer A: Fixed-Height 1-Hour Background Grid Rows (00:00..23:00) */}
              {TIMELINE_HOURS.map((hr) => {
                const hourAscii = `${String(hr).padStart(2, '0')}:00`;
                return (
                  <div
                    key={hr}
                    style={{ height: `${ROW_HEIGHT_PX}px` }}
                    className="group relative min-w-0 bg-transparent border-b border-[#EFECE5] dark:border-[#3E332A]/60 box-border"
                  >
                    {/* Faint Half-Hour (:30) Divider so 0.5 / 1.5 row spans are visually unmistakable */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#EDE9E0] dark:border-[#3A3027]/45"
                    />

                    {/* Hour Numeral on LEFT (Radial SVG Calligraphy) + Quick Hover Actions on Right */}
                    <div className="relative z-[18] flex items-start justify-between gap-1 pt-1 min-w-0 pointer-events-none">
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 pointer-events-auto">
                        <button
                          type="button"
                          onClick={() => {
                            quickReplaceTargetRef.current = { hourNum: hr };
                            slotPhotoInputRef.current?.click();
                          }}
                          data-tip="إرفاق صورة لهذه الساعة"
                          aria-label="إرفاق صورة"
                          className="w-5 h-5 rounded bg-[#F4F1EA]/90 dark:bg-[#302821]/90 text-[#593E22] dark:text-[#EAD8BC] flex items-center justify-center cursor-pointer"
                        >
                          <Camera className="w-2.5 h-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddFormAt(hr)}
                          data-tip="إضافة حدث"
                          aria-label="إضافة حدث"
                          className="w-5 h-5 rounded bg-[#F4F1EA]/90 dark:bg-[#302821]/90 text-[#593E22] dark:text-[#EAD8BC] flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </div>

                      <span
                        dir="ltr"
                        className="inline-flex items-center text-[10.5px] font-bold text-[#1C1B18] dark:text-[#EADBC8] select-none shrink-0"
                      >
                        <SvgDigits value={hourAscii} scaleMultiplier={0.96} />
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Layer B: Proportional Spanning Task / Plan / Session / Prayer Highlights (1 row = 1 hour, 80% opacity bg) */}
              <div className="absolute inset-y-0 left-[44px] right-0.5 pointer-events-none z-[12]">
                {/* 1. Prayer Windows (exact fractional duration, e.g. 0.5 hr = 0.5 row) */}
                {timeConfig.prayerWindows.map((pw, pwIdx) => {
                  const pwStart = Math.max(0, Math.min(23.75, pw.startHour));
                  const pwDur = Math.max(
                    0.25,
                    pw.endHour > pw.startHour ? pw.endHour - pw.startHour : 0.5
                  );
                  const pwStyle = getTaskHighlightStyle('#D3DFCA');
                  return (
                    <div
                      key={`pw_${pw.name || pw.label || pwIdx}_${pwIdx}`}
                      style={{
                        top: `${pwStart * ROW_HEIGHT_PX}px`,
                        height: `${pwDur * ROW_HEIGHT_PX}px`,
                        backgroundColor: pwStyle.backgroundColor,
                        color: pwStyle.color,
                        borderColor: pwStyle.borderColor,
                      }}
                      className="absolute inset-x-0 rounded-[4px] border px-1.5 py-0.5 overflow-hidden flex items-center justify-between gap-1"
                    >
                      <span className="text-[8.5px] font-alexandria font-semibold truncate">
                        {pw.label.replace(' (30 د)', '')}
                      </span>
                      <span className="text-[8px] font-mono tabular-nums opacity-75 shrink-0">
                        {formatDurationAr(pwDur)} س
                      </span>
                    </div>
                  );
                })}

                {/* 2. Active Project Scheduled Block (e.g. 1.5 hours -> exact 1.5 rows at 80% opacity) */}
                {project && (() => {
                  const clampedDur = Math.min(dailyHours, Math.max(0.25, 24 - startHour));
                  const projStyle = getTaskHighlightStyle(planTheme.chip);
                  return (
                    <div
                      style={{
                        top: `${startHour * ROW_HEIGHT_PX}px`,
                        height: `${clampedDur * ROW_HEIGHT_PX}px`,
                        backgroundColor: projStyle.backgroundColor,
                        color: projStyle.color,
                        borderColor: projStyle.borderColor,
                      }}
                      className="absolute inset-x-0 rounded-[5px] border px-2 py-1 overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                    >
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span className="text-[9.5px] font-alexandria font-bold truncate">
                          {project.name}
                        </span>
                        <span className="text-[8.5px] font-mono font-semibold tabular-nums shrink-0 opacity-85">
                          {formatDurationAr(dailyHours)} س
                        </span>
                      </div>
                      {clampedDur >= 1 && (
                        <div className="text-[8px] opacity-75 truncate">
                          {displaySubtitle}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 3. Logged Day Sessions (proportional to real durationSeconds at 80% opacity) */}
                {daySessions.map((sm) => {
                  const dt = new Date(sm.startTime);
                  const sStart = dt.getHours() + dt.getMinutes() / 60;
                  const sDur = Math.max(0.25, (sm.durationSeconds || 1800) / 3600);
                  const linkedProj = projects.find((p) => p.id === sm.planRefId);
                  const sessTheme = getPlanTheme(linkedProj?.colorTheme || 'blue');
                  const sessStyle = getTaskHighlightStyle(sessTheme.chip);
                  return (
                    <div
                      key={`sess_${sm.id}`}
                      style={{
                        top: `${sStart * ROW_HEIGHT_PX}px`,
                        height: `${Math.min(sDur, Math.max(0.25, 24 - sStart)) * ROW_HEIGHT_PX}px`,
                        backgroundColor: sessStyle.backgroundColor,
                        color: sessStyle.color,
                        borderColor: sessStyle.borderColor,
                      }}
                      className="absolute inset-x-0 rounded-[5px] border px-2 py-0.5 overflow-hidden flex items-center justify-between gap-1"
                    >
                      <span className="text-[9px] font-alexandria font-semibold truncate">
                        {sm.title}
                      </span>
                      <span className="text-[8px] font-mono tabular-nums opacity-80 shrink-0">
                        {formatDurationAr(sDur)} س
                      </span>
                    </div>
                  );
                })}

                {/* 4. Custom Timeline Entries (exact fractional rows e.g. 1.5h = 1.5 rows, 80% opacity task bg color) */}
                {dayTimelineEntries.map((entry) => {
                  const entryStart = Math.max(
                    0,
                    Math.min(23.75, entry.hourNum + (entry.startMinute || 0) / 60)
                  );
                  const entryDur = Math.max(
                    0.25,
                    Math.min(24 - entryStart, entry.durationHours ?? 1)
                  );
                  const entryStyle = getTaskHighlightStyle(entry.colorHex || defaultTaskBaseHex);
                  return (
                    <div
                      key={entry.id}
                      style={{
                        top: `${entryStart * ROW_HEIGHT_PX}px`,
                        height: `${entryDur * ROW_HEIGHT_PX}px`,
                        backgroundColor: entryStyle.backgroundColor,
                        color: entryStyle.color,
                        borderColor: entryStyle.borderColor,
                      }}
                      className="group/entry absolute inset-x-0 pointer-events-auto rounded-[5px] border px-2 py-1 overflow-hidden flex flex-col justify-between shadow-2xs z-[15]"
                    >
                      <div className="flex items-start justify-between gap-1 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-[9.5px] font-bold font-alexandria truncate leading-tight flex items-center gap-0.5">
                            {entry.flags?.length ? (
                              <span
                                className="inline-flex shrink-0"
                                title={entry.flags
                                  .map((k) => {
                                    const id = parseHallKey(k).flagId;
                                    return cloudSession.flags.find((f) => f.id === id)?.label || id;
                                  })
                                  .join('، ')}
                              >
                                <FlagGlyph className="w-2.5 h-2.5" />
                              </span>
                            ) : null}
                            <span className="truncate">{entry.title}</span>
                          </div>
                          {entry.note && entryDur >= 0.75 && (
                            <div className="text-[8.5px] opacity-80 truncate leading-snug mt-0.5">
                              {entry.note}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[8px] font-mono font-semibold tabular-nums opacity-80">
                            {formatDurationAr(entryDur)} س
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="w-4 h-4 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100"
                            title="حذف"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>

                      {entry.imageDataUrl && entryDur >= 1 && (
                        <img
                          src={entry.imageDataUrl}
                          alt={entry.title}
                          className="w-full h-11 object-cover rounded mt-1 border border-black/10"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Layer C: Dynamic Horizontal Red Current-Time Indicator Line (Synced 1:1 with Notebook) */}
              <div
                style={{ top: `${needleTopPx}px` }}
                className="timeline-red-needle"
                aria-label={`الوقت الحالي ${liveClock24}`}
              >
                <span
                  dir="ltr"
                  className="absolute right-0 -top-[9px] px-1 py-[1px] rounded bg-[#C82828] text-[#FFF8F0] text-[8px] font-mono font-bold leading-none tabular-nums shadow-xs"
                >
                  {toArabicDigits(liveClock24)}
                </span>
              </div>
            </div>
          </div>

          {/* Quiet Footer Strip — transparent directly on the paper background */}
          <div className="relative z-10 shrink-0 px-2.5 py-1.5 border-t border-[#EFECE5] dark:border-[#2C2A26] bg-transparent flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (onSnapToNow) {
                  onSnapToNow();
                } else {
                  const d = new Date();
                  setInternalPlaying(false);
                  setInternalHourDec(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600);
                }
                const el = scrollContainerRef.current;
                if (el) {
                  const nowD = new Date();
                  const h = nowD.getHours() + nowD.getMinutes() / 60;
                  el.scrollTo({
                    top: Math.max(0, h * ROW_HEIGHT_PX - el.clientHeight * 0.36),
                    behavior: 'smooth',
                  });
                }
              }}
              data-tip="مزامنة مع الوقت الحالي الآن"
              data-tip-pos="top"
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C82828] dark:text-[#F08A8A] cursor-pointer hover:opacity-80"
            >
              <Clock className="w-2.5 h-2.5 shrink-0" />
              <span dir="ltr" className="inline-flex items-center">
                <SvgDigits value={liveClock.timeAscii} scaleMultiplier={0.95} />
              </span>
              <span>{liveClock.suffix}</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => (onTogglePlay ? onTogglePlay() : setInternalPlaying((v) => !v))}
                data-tip={isPlaying ? 'إيقاف المحاكاة والعودة للوقت الحي' : 'تحريك مؤشر الوقت'}
                data-tip-pos="top"
                aria-label="تشغيل أو إيقاف مؤشر الوقت"
                className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer hover:opacity-85 ${
                  isPlaying
                    ? 'bg-[#C82828] text-[#FAF9F6] border-[#C82828]'
                    : 'bg-transparent border-[#E5E1D8] dark:border-[#2C2A26]'
                }`}
              >
                <RotateCw className={isPlaying ? 'w-2.5 h-2.5 animate-spin' : 'w-2.5 h-2.5'} />
              </button>
              <button
                type="button"
                onClick={() =>
                  onToggleSpeed ? onToggleSpeed() : setInternalSpeed((s) => (s === 1 ? 8 : 1))
                }
                data-tip={`سرعة: ${speedMult}x`}
                data-tip-pos="top"
                aria-label="تبديل سرعة المؤشر"
                className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer ${
                  speedMult > 1
                    ? 'bg-[#1A1917] text-[#F6F4EF] border-[#1A1917] dark:bg-[#C5A572] dark:text-[#141311] dark:border-[#C5A572]'
                    : 'bg-transparent border-[#E5E1D8] dark:border-[#2C2A26]'
                }`}
              >
                <FastForward className="w-2.5 h-2.5" />
              </button>
              {onOpenManualEntry && (
                <button
                  type="button"
                  onClick={() => onOpenManualEntry(selectedDateStr)}
                  data-tip="تسجيل قراءة يدوية"
                  data-tip-pos="top"
                  aria-label="تسجيل قراءة يدوية"
                  className="w-5 h-5 rounded border border-[#1F4E37]/30 dark:border-[#4EA87E]/35 bg-transparent text-[#1F4E37] dark:text-[#4EA87E] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
