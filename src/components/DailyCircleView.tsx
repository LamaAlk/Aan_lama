import React, { useEffect, useMemo, useState } from 'react';
import { IndependentTask, ProjectPlan, SessionRecord, TimeScheduleConfig } from '../types';
import { getCitySunriseHour } from '../utils/cityPrayerTimes';
import {
  normalizeDigits,
  SvgDialGlyphGroup,
  SvgDigits,
  SvgRichText,
} from '../utils/radialCalligraphySvg';

const DAY_NAMES_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTH_NAMES_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

interface DailyCircleViewProps {
  selectedDateStr: string;
  selectedDateFormatted: string;
  sessions: SessionRecord[];
  projects?: ProjectPlan[];
  activeProjects?: ProjectPlan[];
  independentTasks?: IndependentTask[];
  timeConfig: TimeScheduleConfig;
  currentDecimalHour: number;
  isToday: boolean;
  isDarkTheme: boolean;
  externalDrawerOpen?: boolean;
  externalOffMin?: number;
  onChangeExternalOffMin?: (min: number) => void;
  onJumpToPage?: (page: number) => void;
  onOpenManualEntry?: (dateStr: string) => void;
  onOpenCitySettings?: () => void;
  onHeaderPointerDown?: React.PointerEventHandler<HTMLDivElement>;
  onHeaderPointerMove?: React.PointerEventHandler<HTMLDivElement>;
  onHeaderPointerUp?: React.PointerEventHandler<HTMLDivElement>;
  onHeaderPointerCancel?: React.PointerEventHandler<HTMLDivElement>;
}

interface CustomRadialTask {
  id: number;
  title: string;
  place: string;
  startOffsetMin: number;
  durationMin: number;
  fill: string;
  text: string;
  scope: 'today' | 'general';
}

interface RadialRenderTask {
  id: string;
  title: string;
  place: string;
  startOffsetMin: number;
  durationMin: number;
  fill: string;
  text: string;
  scope: 'today' | 'general';
  level: number;
  isPrayer?: boolean;
  page?: number;
}

interface RadialViewOptions {
  hourColor: string;
  nowColor: string;
  showArcs: boolean;
  showTasks: boolean;
  showSpokes: boolean;
  showDateStrip: boolean;
  showWindows: boolean;
  defaultDuration: number;
}

const RX = 588;
const RY = 365;
const EXT_AXIS = 42;
const EXT_RED = 95;
const TOT_R = 16;
const VIS_R = 5;
const W = 1180;
const H = 565;
const CX = 590;
const CY = 545;

const ANGLES = [
  6.3, 10, 13.2, 17, 20.9, 24.9, 29, 33, 38, 43, 49, 54, 61, 68, 75, 82, 90, 98, 105, 112, 119,
  126, 131, 137, 142, 147, 151, 155.1, 159.1, 163, 166.8, 170, 173.7,
];

const STORAGE_KEY = 'radial_calendar_all_svg_v3';

const PALETTE_PRESETS = [
  { fill: '#E5DFD3', text: '#423E35' },
  { fill: '#D7E2DD', text: '#283B33' },
  { fill: '#D7E1EC', text: '#26384B' },
  { fill: '#EAE3D2', text: '#3F392A' },
  { fill: '#DCE6DF', text: '#2A3F32' },
  { fill: '#E9DCD9', text: '#49332F' },
];

const PLAN_COLOR_TO_PALETTE: Record<string, { fill: string; text: string }> = {
  mint: { fill: '#D7E2DD', text: '#283B33' },
  lavender: { fill: '#E5DFEE', text: '#3B324A' },
  blue: { fill: '#D7E1EC', text: '#26384B' },
  cream: { fill: '#EAE3D2', text: '#3F392A' },
  blush: { fill: '#E9DCD9', text: '#49332F' },
};

const DEFAULT_VIEW_OPTS: RadialViewOptions = {
  hourColor: '#1C1B18',
  nowColor: '#B8523E',
  showArcs: true,
  showTasks: true,
  showSpokes: true,
  showDateStrip: true,
  showWindows: true,
  defaultDuration: 60,
};

const h12 = (h: number) => (((h % 12) + 12) % 12) || 12;

function formatClockAscii(dateObj: Date): string {
  const h = String(h12(dateObj.getHours()));
  const m = String(dateObj.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function pt(deg: number, step: number, ext = 0, yDrop = 0) {
  const s = (TOT_R - step) / TOT_R;
  const rx = RX * s;
  const ry = RY * s;
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const sn = Math.sin(rad);
  const r = (rx * ry) / Math.hypot(ry * c, rx * sn) + ext;
  return { x: CX - r * c, y: CY - r * sn + yDrop, rx, ry };
}

function tangentAngleDeg(deg: number, step: number, ext = 0, yDrop = 0) {
  const pA = pt(deg - 0.5, step, ext, yDrop);
  const pB = pt(deg + 0.5, step, ext, yDrop);
  let ang = Math.atan2(pB.y - pA.y, pB.x - pA.x) * (180 / Math.PI);
  if (ang > 90) ang -= 180;
  if (ang < -90) ang += 180;
  return ang;
}

function idxToDeg(idx: number) {
  if (idx <= 0) return 6.3;
  if (idx >= 32) return 173.7;
  const i = Math.floor(idx);
  return ANGLES[i] + (ANGLES[i + 1] - ANGLES[i]) * (idx - i);
}

function edgeScale(idx: number) {
  const d = Math.abs(idx - 16) / 16;
  return d < 0.65 ? 1 : 1 - 0.28 * ((d - 0.65) / 0.35);
}

function getStyle(xa: number, distH: number) {
  const a = Math.abs(distH);
  let b: number;
  let op: number;
  if (a <= 1) {
    b = xa * (1 - 0.3 * a);
    op = 1 - 0.2 * a;
  } else if (a <= 2) {
    b = xa * 0.7 * (1 - 0.1 * (a - 1));
    op = 0.8 - 0.1 * (a - 1);
  } else {
    b = xa * 0.63 * Math.max(0.55, 1 - 0.1 * (a - 2));
    op = Math.max(0.35, 0.7 - 0.1 * (a - 2));
  }
  return { hh: b, col: b * 0.9, mm: b * 0.8, op };
}

function buildSliceBandPath(
  deg1: number,
  deg2: number,
  stepOut: number,
  stepIn: number,
  yDrop: number
): string {
  const p1Out = pt(deg1, stepOut, 0, yDrop);
  const p2Out = pt(deg2, stepOut, 0, yDrop);
  const p2In = pt(deg2, stepIn, 0, yDrop);
  const p1In = pt(deg1, stepIn, 0, yDrop);

  return [
    `M ${p1Out.x.toFixed(1)} ${p1Out.y.toFixed(1)}`,
    `A ${p1Out.rx.toFixed(1)} ${p1Out.ry.toFixed(1)} 0 0 1 ${p2Out.x.toFixed(1)} ${p2Out.y.toFixed(1)}`,
    `L ${p2In.x.toFixed(1)} ${p2In.y.toFixed(1)}`,
    `A ${p1In.rx.toFixed(1)} ${p1In.ry.toFixed(1)} 0 0 0 ${p1In.x.toFixed(1)} ${p1In.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function assignThreeLevels(list: Omit<RadialRenderTask, 'level'>[]): RadialRenderTask[] {
  const sorted = [...list].sort((a, b) => a.startOffsetMin - b.startOffsetMin);
  const ends = [-Infinity, -Infinity, -Infinity];
  return sorted.map((t) => {
    let lvl = 0;
    for (let i = 0; i < 3; i++) {
      if (t.startOffsetMin >= ends[i]) {
        lvl = i;
        break;
      }
      if (ends[i] < ends[lvl]) lvl = i;
    }
    ends[lvl] = Math.max(ends[lvl], t.startOffsetMin + t.durationMin);
    return { ...t, level: lvl };
  });
}

function wrapOffsetFromAnchor(startHour: number, anchorDecMin: number): number {
  let diff = Math.round(startHour * 60 - anchorDecMin);
  while (diff > 720) diff -= 1440;
  while (diff < -720) diff += 1440;
  return diff;
}

export const DailyCircleView: React.FC<DailyCircleViewProps> = ({
  selectedDateStr,
  sessions,
  projects = [],
  activeProjects = [],
  independentTasks = [],
  timeConfig,
  isToday,
  isDarkTheme,
  externalDrawerOpen,
  externalOffMin,
  onChangeExternalOffMin,
  onJumpToPage,
  onHeaderPointerDown,
  onHeaderPointerMove,
  onHeaderPointerUp,
  onHeaderPointerCancel,
}) => {
  // Load persisted radial customization state
  const [fontFamily, setFontFamily] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw).font || "'Cairo', sans-serif";
    } catch {
      // ignore
    }
    return "'Cairo', sans-serif";
  });

  const [xaSize, setXaSize] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return Number(JSON.parse(raw).xa) || 50;
    } catch {
      // ignore
    }
    return 50;
  });

  const [offMin, setOffMin] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.offMin === 'number') return parsed.offMin;
      }
    } catch {
      // ignore
    }
    return 0;
  });

  const [customTasks, setCustomTasks] = useState<CustomRadialTask[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.tasks)) return parsed.tasks;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [viewOpts, setViewOpts] = useState<RadialViewOptions>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.viewOpts) return { ...DEFAULT_VIEW_OPTS, ...parsed.viewOpts };
      }
    } catch {
      // ignore
    }
    return DEFAULT_VIEW_OPTS;
  });

  const [isDrawerOpen] = useState<boolean>(false);
  const effectiveDrawerOpen = externalDrawerOpen ?? isDrawerOpen;
  useEffect(() => {
    if (typeof externalOffMin === 'number') {
      setOffMin(externalOffMin);
    }
  }, [externalOffMin]);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [newTaskPlace, setNewTaskPlace] = useState<string>('');
  const [newTaskStart, setNewTaskStart] = useState<number>(30);
  const [newTaskScope, setNewTaskScope] = useState<'today' | 'general'>('today');

  // Network-synced live clock
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  useEffect(() => {
    let active = true;
    const syncNetworkTime = async () => {
      if (typeof window !== 'undefined' && window.location.protocol === 'file:') return;
      try {
        const t0 = Date.now();
        const res = await fetch('/api/time', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const t1 = Date.now();
          if (typeof data?.epochMs === 'number' && active) {
            const latency = Math.round((t1 - t0) / 2);
            setClockOffsetMs(data.epochMs + latency - t1);
            setNowDate(new Date(data.epochMs + latency));
          }
        }
      } catch {
        // Fallback to local clock
      }
    };
    void syncNetworkTime();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowDate(new Date(Date.now() + clockOffsetMs));
    }, 5000);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  // Persist customization to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          font: fontFamily,
          xa: xaSize,
          offMin,
          tasks: customTasks,
          viewOpts,
        })
      );
    } catch {
      // ignore
    }
  }, [fontFamily, xaSize, offMin, customTasks, viewOpts]);

  // Compute anchor Date (respects selectedDateStr + live time + scrubber offMin)
  const anchorNow = useMemo(() => {
    if (isToday) {
      return new Date(nowDate.getTime() + offMin * 60000);
    }
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const base = new Date(
      y || nowDate.getFullYear(),
      (m || 1) - 1,
      d || 1,
      nowDate.getHours(),
      nowDate.getMinutes(),
      0
    );
    return new Date(base.getTime() + offMin * 60000);
  }, [isToday, nowDate, offMin, selectedDateStr]);

  const anchorDecMin = anchorNow.getHours() * 60 + anchorNow.getMinutes();

  const sunriseHour = useMemo(() => {
    const fajr = timeConfig.prayerWindows.find((p) => p.name === 'fajr');
    return getCitySunriseHour(timeConfig.city, fajr?.startHour);
  }, [timeConfig]);

  // Combine Real App Data (Prayers, Adhkar, Plans, Independent Tasks, Sessions) + User Custom Tasks
  const leveledTasks = useMemo<RadialRenderTask[]>(() => {
    const raw: Omit<RadialRenderTask, 'level'>[] = [];

    const fajrWin = timeConfig.prayerWindows.find((p) => p.name === 'fajr');
    const dhuhrWin = timeConfig.prayerWindows.find((p) => p.name === 'dhuhr');
    const asrWin = timeConfig.prayerWindows.find((p) => p.name === 'asr');
    const maghribWin = timeConfig.prayerWindows.find((p) => p.name === 'maghrib');
    const ishaWin = timeConfig.prayerWindows.find((p) => p.name === 'isha');

    const fajrH = fajrWin?.startHour ?? 4.75;
    const dhuhrH = dhuhrWin?.startHour ?? 11.85;
    const asrH = asrWin?.startHour ?? 15.17;
    const maghribH = maghribWin?.startHour ?? 17.42;
    const ishaH = ishaWin?.startHour ?? 18.92;

    // 1. Prayers (10-min entry mark)
    timeConfig.prayerWindows.forEach((p) => {
      const cleanName = p.label.replace(' (30 د)', '').trim();
      raw.push({
        id: `prayer_${p.name}`,
        title: cleanName,
        place: timeConfig.city,
        startOffsetMin: wrapOffsetFromAnchor(p.startHour, anchorDecMin),
        durationMin: 10,
        fill: '#D7E2DD',
        text: '#1B5E3C',
        scope: 'today',
        isPrayer: true,
      });
    });

    // 2. Morning & Evening Adhkar
    if (sunriseHour > fajrH + 10 / 60) {
      const mStart = fajrH + 10 / 60;
      const durMin = Math.max(20, Math.round((sunriseHour - mStart) * 60));
      raw.push({
        id: 'adhkar_morning',
        title: 'أذكار الصباح',
        place: `بعد الفجر إلى الشروق (${timeConfig.city})`,
        startOffsetMin: wrapOffsetFromAnchor(mStart, anchorDecMin),
        durationMin: durMin,
        fill: '#EAE3D2',
        text: '#433C30',
        scope: 'today',
      });
    }

    if (ishaH > maghribH) {
      const durMin = Math.max(20, Math.round((ishaH - maghribH) * 60));
      raw.push({
        id: 'adhkar_evening',
        title: 'أذكار المساء',
        place: `من الغروب إلى العشاء (${timeConfig.city})`,
        startOffsetMin: wrapOffsetFromAnchor(maghribH, anchorDecMin),
        durationMin: durMin,
        fill: '#E5DFEE',
        text: '#3B324A',
        scope: 'today',
      });
    }

    // 3. Logged Sessions for Selected Date
    const daySessions = sessions.filter((s) => s.date === selectedDateStr);
    daySessions.forEach((s) => {
      const dt = new Date(s.startTime);
      const startH = dt.getHours() + dt.getMinutes() / 60;
      const durMin = Math.max(30, Math.round((s.durationSeconds || 2400) / 60));
      const pal =
        s.type === 'quran'
          ? PALETTE_PRESETS[1]
          : s.type === 'wird'
          ? PALETTE_PRESETS[2]
          : PALETTE_PRESETS[3];
      raw.push({
        id: `sess_${s.id}`,
        title: s.title,
        place: s.page ? `سجل التلاوة (صفحة ${s.page})` : 'سجل الإنجاز اليومي',
        startOffsetMin: wrapOffsetFromAnchor(startH, anchorDecMin),
        durationMin: durMin,
        fill: pal.fill,
        text: pal.text,
        scope: 'today',
        page: s.page,
      });
    });

    // 4. All Plans / Projects
    const allPlans = projects.length > 0 ? projects : activeProjects;
    const rotatingAnchors = [
      asrH + 0.35,
      dhuhrH + 0.35,
      ishaH + 0.3,
      sunriseHour + 0.6,
      fajrH + 0.45,
      maghribH + 0.35,
      dhuhrH + 1.5,
      asrH + 1.35,
      ishaH + 1.4,
      sunriseHour + 2.0,
    ];
    let fallbackCursor = 0;

    allPlans.forEach((proj) => {
      if (proj.isComplete) return;
      const textHint = `${proj.name} ${proj.description || ''} ${(proj.tasks || [])
        .map((t) => t.title)
        .join(' ')}`;

      let anchorStart: number;
      if (/فجر|صبح|صباح/.test(textHint)) anchorStart = fajrH + 0.45;
      else if (/شروق|ضحى/.test(textHint)) anchorStart = sunriseHour + 0.5;
      else if (/ظهر/.test(textHint)) anchorStart = dhuhrH + 0.35;
      else if (/تحصين|عصر/.test(textHint)) anchorStart = asrH + 0.3;
      else if (/مغرب|مساء/.test(textHint)) anchorStart = maghribH + 0.35;
      else if (/عشاء|وتر|ليل|مفصل|قيام/.test(textHint)) anchorStart = ishaH + 0.3;
      else if (proj.projectCategory === 'fortification') anchorStart = asrH + 0.45;
      else if (proj.projectCategory === 'daily_dhikr') anchorStart = dhuhrH + 0.4;
      else {
        anchorStart = rotatingAnchors[fallbackCursor % rotatingAnchors.length];
        fallbackCursor += 1;
      }

      const defaultTheme =
        proj.projectCategory === 'fortification'
          ? 'lavender'
          : proj.projectCategory === 'daily_dhikr'
          ? 'blue'
          : 'mint';
      const pal = PLAN_COLOR_TO_PALETTE[proj.colorTheme || defaultTheme] || PALETTE_PRESETS[0];
      const totalDailyUnits = (proj.tasks || []).reduce((acc, t) => acc + (t.dailyTarget || 0), 0);
      const durationMin =
        proj.projectCategory === 'khatma'
          ? Math.min(85, Math.max(45, Math.round(((totalDailyUnits || 20) / 30) * 60)))
          : 55;

      const placeLabel =
        proj.projectCategory === 'khatma'
          ? 'خطة القرآن الكريم'
          : proj.projectCategory === 'fortification'
          ? 'مشروع التحصين'
          : 'الأذكار اليومية';

      raw.push({
        id: `plan_${proj.id}`,
        title: proj.name,
        place: placeLabel,
        startOffsetMin: wrapOffsetFromAnchor(anchorStart % 24, anchorDecMin),
        durationMin,
        fill: pal.fill,
        text: pal.text,
        scope: proj.isActivated !== false ? 'today' : 'general',
        page: proj.currentPage || proj.startPage,
      });
    });

    // 5. Independent Daily Tasks not yet completed today
    const preferredAnchorMap: Record<string, number> = {
      fajr: fajrH + 0.55,
      dhuhr: dhuhrH + 0.5,
      asr: asrH + 0.5,
      maghrib: maghribH + 0.45,
      isha: ishaH + 0.55,
      any: sunriseHour + 1.2,
    };

    independentTasks.forEach((task, idx) => {
      if (task.completedToday >= task.dailyTarget) return;
      const baseAnchor =
        preferredAnchorMap[task.preferredWindow || 'any'] ??
        rotatingAnchors[(fallbackCursor + idx) % rotatingAnchors.length];
      const startH = (baseAnchor + (idx % 3) * 0.35) % 24;
      const pal =
        task.category === 'fortification'
          ? PLAN_COLOR_TO_PALETTE.lavender
          : task.category === 'morning_evening'
          ? PLAN_COLOR_TO_PALETTE.cream
          : task.category === 'general_dhikr'
          ? PLAN_COLOR_TO_PALETTE.blue
          : PLAN_COLOR_TO_PALETTE.mint;

      raw.push({
        id: `ind_${task.id}`,
        title: task.title,
        place: 'مهمة يومية مستقلة',
        startOffsetMin: wrapOffsetFromAnchor(startH, anchorDecMin),
        durationMin: 45,
        fill: pal.fill,
        text: pal.text,
        scope: 'today',
      });
    });

    // 6. Custom Timeline Tasks from Pencil Drawer (shift cleanly as scrubber moves)
    customTasks.forEach((ct) => {
      raw.push({
        id: `custom_${ct.id}`,
        title: ct.title,
        place: ct.place,
        startOffsetMin: ct.startOffsetMin - offMin,
        durationMin: ct.durationMin,
        fill: ct.fill,
        text: ct.text,
        scope: ct.scope,
      });
    });

    return assignThreeLevels(raw);
  }, [
    timeConfig,
    sunriseHour,
    sessions,
    projects,
    activeProjects,
    independentTasks,
    customTasks,
    selectedDateStr,
    anchorDecMin,
    offMin,
  ]);

  const effectiveHourColor =
    isDarkTheme && viewOpts.hourColor.toLowerCase() === '#1c1b18'
      ? '#EAE6DC'
      : viewOpts.hourColor;

  const effectiveNowColor =
    isDarkTheme && viewOpts.nowColor.toLowerCase() === '#b8523e'
      ? '#D9735E'
      : viewOpts.nowColor;

  const hhAscii = String(h12(anchorNow.getHours()));
  const mmAscii = String(anchorNow.getMinutes()).padStart(2, '0');
  const dayStr = String(anchorNow.getDate()).padStart(2, '0');

  const setOffset = (newOff: number) => {
    const clamped = Math.max(-720, Math.min(720, Number(newOff) || 0));
    setOffMin(clamped);
  };

  const handleAddTask = () => {
    const title = newTaskTitle.trim() || `مهمة ${customTasks.length + 1}`;
    const place = newTaskPlace.trim() || timeConfig.city || 'الجدول اليومي';
    const preset = PALETTE_PRESETS[customTasks.length % PALETTE_PRESETS.length];
    const nextTask: CustomRadialTask = {
      id: Date.now(),
      title,
      place,
      startOffsetMin: (Number(newTaskStart) || 0) + offMin,
      durationMin: viewOpts.defaultDuration || 60,
      fill: preset.fill,
      text: preset.text,
      scope: newTaskScope,
    };
    setCustomTasks((prev) => [...prev, nextTask]);
    setNewTaskTitle('');
    setNewTaskPlace('');
  };

  const handleResetDefaults = () => {
    setCustomTasks([]);
    setViewOpts(DEFAULT_VIEW_OPTS);
    setFontFamily("'Cairo', sans-serif");
    setXaSize(50);
    setOffMin(0);
  };

  // Quarter-hour ticks around anchorNow (-16 .. +16 quarters = -4h .. +4h)
  const q0 = Math.floor(anchorNow.getTime() / 900000) - 16;
  const quarterTicks = Array.from({ length: 33 }, (_, q) => {
    const t = new Date((q0 + q) * 900000);
    const diffM = (t.getTime() - anchorNow.getTime()) / 60000;
    const idx = 16 + diffM / 15;
    return { q, t, diffM, idx };
  }).filter((item) => item.idx >= 0 && item.idx <= 32);

  const todayTasksList = leveledTasks.filter((t) => t.scope === 'today');
  const pN = pt(90, 0, EXT_RED);
  const pNT = pt(90, 0, EXT_RED + 32);
  const st0 = getStyle(xaSize, 0);

  return (
    <div className="rd-shell" style={{ fontFamily }}>
      {/* Collapsible Settings Drawer (Controlled from Left Rail — zero top bar) */}
      {effectiveDrawerOpen && (
        <section className="rd-settings-drawer">
          <div className="rd-settings-grid">
            {/* Section 1: Font, Dial Size, Colors, Toggles */}
            <div className="rd-settings-card">
              <div className="rd-settings-card-title">
                <span>إعدادات الخط والقرص والألوان</span>
                <button
                  type="button"
                  className="rd-btn-secondary"
                  onClick={handleResetDefaults}
                >
                  استعادة الافتراضي
                </button>
              </div>

              <div className="rd-setting-row">
                <span>الخط:</span>
                <select
                  className="rd-ctrl-select"
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                >
                  <option value="'Cairo', sans-serif">كايرو (هندسي عصري)</option>
                  <option value="'Almarai', sans-serif">المراعي (هندسي ناعم)</option>
                  <option value="'Changa', sans-serif">تشانغا (تحريري حديث)</option>
                  <option value="'Noto Naskh Arabic', serif">نوتو نسخ (صحفي رسمي)</option>
                  <option value="'Amiri', serif">أميري (كلاسيكي)</option>
                </select>
                <span>الحجم:</span>
                <input
                  type="number"
                  className="rd-ctrl-input rd-ctrl-num"
                  value={xaSize}
                  min={18}
                  max={80}
                  onChange={(e) => setXaSize(Math.max(18, Math.min(80, Number(e.target.value) || 50)))}
                />
              </div>

              <div className="rd-setting-row">
                <span>لون الساعات:</span>
                <input
                  type="color"
                  className="rd-ctrl-color"
                  value={viewOpts.hourColor}
                  onChange={(e) => setViewOpts((prev) => ({ ...prev, hourColor: e.target.value }))}
                />
                <span>لون اليوم والوقت:</span>
                <input
                  type="color"
                  className="rd-ctrl-color"
                  value={viewOpts.nowColor}
                  onChange={(e) => setViewOpts((prev) => ({ ...prev, nowColor: e.target.value }))}
                />
                <span>إزاحة (د):</span>
                <input
                  type="number"
                  className="rd-ctrl-input rd-ctrl-num"
                  value={offMin}
                  min={-720}
                  max={720}
                  step={5}
                  onChange={(e) => setOffset(Number(e.target.value))}
                />
                <span>المدة:</span>
                <input
                  type="number"
                  className="rd-ctrl-input rd-ctrl-num"
                  value={viewOpts.defaultDuration}
                  min={15}
                  max={240}
                  step={15}
                  onChange={(e) =>
                    setViewOpts((prev) => ({
                      ...prev,
                      defaultDuration: Math.max(15, Math.min(240, Number(e.target.value) || 60)),
                    }))
                  }
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <label className="rd-toggle-chip">
                  <input
                    type="checkbox"
                    checked={viewOpts.showArcs}
                    onChange={(e) => setViewOpts((p) => ({ ...p, showArcs: e.target.checked }))}
                  />
                  <span>أقواس الطبقات</span>
                </label>
                <label className="rd-toggle-chip">
                  <input
                    type="checkbox"
                    checked={viewOpts.showTasks}
                    onChange={(e) => setViewOpts((p) => ({ ...p, showTasks: e.target.checked }))}
                  />
                  <span>أشرطة المهام</span>
                </label>
                <label className="rd-toggle-chip">
                  <input
                    type="checkbox"
                    checked={viewOpts.showSpokes}
                    onChange={(e) => setViewOpts((p) => ({ ...p, showSpokes: e.target.checked }))}
                  />
                  <span>محاور الدقائق</span>
                </label>
                <label className="rd-toggle-chip">
                  <input
                    type="checkbox"
                    checked={viewOpts.showDateStrip}
                    onChange={(e) => setViewOpts((p) => ({ ...p, showDateStrip: e.target.checked }))}
                  />
                  <span>شريط اليوم</span>
                </label>
                <label className="rd-toggle-chip">
                  <input
                    type="checkbox"
                    checked={viewOpts.showWindows}
                    onChange={(e) => setViewOpts((p) => ({ ...p, showWindows: e.target.checked }))}
                  />
                  <span>نوافذ الخطط</span>
                </label>
              </div>
            </div>

            {/* Section 2: Add New Timeline Task */}
            <div className="rd-settings-card">
              <div className="rd-settings-card-title">
                <span>إضافة مهمة للخط الزمني</span>
              </div>
              <div className="rd-add-task-row">
                <input
                  type="text"
                  className="rd-ctrl-input"
                  placeholder="عنوان المهمة"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
                <input
                  type="text"
                  className="rd-ctrl-input"
                  placeholder="المكان"
                  value={newTaskPlace}
                  onChange={(e) => setNewTaskPlace(e.target.value)}
                />
                <input
                  type="number"
                  className="rd-ctrl-input rd-ctrl-num"
                  value={newTaskStart}
                  min={-480}
                  max={480}
                  step={5}
                  title="إزاحة البداية بالدقائق عن الآن"
                  onChange={(e) => setNewTaskStart(Number(e.target.value) || 0)}
                />
                <select
                  className="rd-ctrl-select"
                  value={newTaskScope}
                  onChange={(e) => setNewTaskScope(e.target.value as 'today' | 'general')}
                >
                  <option value="today">الخطة اليوم</option>
                  <option value="general">كل الخطط</option>
                </select>
                <button type="button" className="rd-btn-primary" onClick={handleAddTask}>
                  إضافة
                </button>
              </div>
              <div className="rd-setting-row">
                <span>
                  إزاحة البداية عن الآن (دقيقة): مثال{' '}
                  <SvgDigits value="-60" scaleMultiplier={1.15} /> قبل ساعة،{' '}
                  <SvgDigits value="+30" scaleMultiplier={1.15} /> بعد نصف ساعة
                </span>
              </div>
            </div>

            {/* Section 3: Edit Custom Tasks */}
            <div className="rd-settings-card">
              <div className="rd-settings-card-title">
                <span>تعديل المهام المضافة</span>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--rd-muted)' }}>
                  <SvgDigits value={customTasks.length} scaleMultiplier={1.2} />
                </span>
              </div>
              <div className="rd-task-editor-list">
                {customTasks.length === 0 ? (
                  <div className="text-[11px] opacity-70 py-3 text-center">
                    الصلوات والأذكار والخطط تُقرأ تلقائياً — أضف مهمة مخصصة من البطاقة المجاورة لتعديلها هنا
                  </div>
                ) : (
                  customTasks.map((t) => (
                    <div key={t.id} className="rd-task-edit-item">
                      <input
                        type="text"
                        className="rd-ctrl-input"
                        value={t.title}
                        onChange={(e) =>
                          setCustomTasks((prev) =>
                            prev.map((x) =>
                              x.id === t.id ? { ...x, title: e.target.value || 'مهمة' } : x
                            )
                          )
                        }
                      />
                      <input
                        type="number"
                        className="rd-ctrl-input rd-ctrl-num"
                        value={t.startOffsetMin}
                        step={5}
                        onChange={(e) =>
                          setCustomTasks((prev) =>
                            prev.map((x) =>
                              x.id === t.id ? { ...x, startOffsetMin: Number(e.target.value) || 0 } : x
                            )
                          )
                        }
                      />
                      <select
                        className="rd-ctrl-select"
                        value={t.scope}
                        onChange={(e) =>
                          setCustomTasks((prev) =>
                            prev.map((x) =>
                              x.id === t.id
                                ? { ...x, scope: e.target.value as 'today' | 'general' }
                                : x
                            )
                          )
                        }
                      >
                        <option value="today">اليوم</option>
                        <option value="general">الكل</option>
                      </select>
                      <button
                        type="button"
                        className="rd-btn-danger"
                        title="حذف"
                        onClick={() => setCustomTasks((prev) => prev.filter((x) => x.id !== t.id))}
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Minimal Date Strip — ONLY Day, Month, and Year */}
      {viewOpts.showDateStrip && (
        <div
          onPointerDown={onHeaderPointerDown}
          onPointerMove={onHeaderPointerMove}
          onPointerUp={onHeaderPointerUp}
          onPointerCancel={onHeaderPointerCancel}
          title={onHeaderPointerDown ? 'اسحب لتحريك التقويم على المكتب' : undefined}
          className={`rd-date-strip ${onHeaderPointerDown ? 'cursor-grab active:cursor-grabbing select-none touch-none' : ''}`}
        >
          <div className="rd-day-hero">
            <span className="rd-day-num-svg" style={{ color: effectiveHourColor }}>
              <SvgDigits value={dayStr} scaleMultiplier={0.95} />
            </span>
            <span className="rd-day-name-plain" style={{ color: effectiveNowColor }}>
              {DAY_NAMES_AR[anchorNow.getDay()]}
            </span>
          </div>
          <div className="rd-month-sub">
            <div className="rd-month-title" style={{ color: effectiveHourColor }}>
              <span className="rd-month-title-plain">{MONTH_NAMES_AR[anchorNow.getMonth()]}</span>
              <SvgDigits value={anchorNow.getFullYear()} scaleMultiplier={0.95} />
            </div>
          </div>
        </div>
      )}

      {/* Radial Elliptical SVG Arc Dial */}
      <div className="rd-dial-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          xmlns="http://www.w3.org/2000/svg"
          style={{ fontFamily }}
        >
          {/* Layer Arcs (5 Concentric Elliptical Guides) */}
          {viewOpts.showArcs &&
            Array.from({ length: VIS_R + 1 }, (_, k) => {
              const p1 = pt(6.3, k);
              const p2 = pt(173.7, k);
              return (
                <path
                  key={`arc_${k}`}
                  d={`M${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A${p1.rx.toFixed(1)} ${p1.ry.toFixed(1)} 0 0 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`}
                  fill="none"
                  stroke={isDarkTheme ? '#3C3948' : '#C7C2B6'}
                  strokeWidth="1.2"
                />
              );
            })}

          {/* Task & Prayer 10-Min Slice Bands Across 3 Tracks */}
          {viewOpts.showTasks &&
            leveledTasks.map((task) => {
              const sliceMin = 10;
              const slicesCount = Math.max(1, Math.round(task.durationMin / sliceMin));
              const stepOut = task.level * 1.35 + 0.15;
              const stepIn = stepOut + 1.1;
              const visibleMids: {
                deg: number;
                stepMid: number;
                yDrop: number;
                fadeFactor: number;
              }[] = [];

              const sliceEls: React.ReactNode[] = [];
              for (let i = 0; i < slicesCount; i++) {
                const m1 = task.startOffsetMin + i * sliceMin;
                const m2 = m1 + sliceMin;
                const mMid = (m1 + m2) / 2;
                const idx1 = 16 + m1 / 15;
                const idx2 = 16 + m2 / 15;
                if (idx2 < -2 || idx1 > 34) continue;

                const deg1 = idxToDeg(Math.max(0, Math.min(32, idx1)));
                const deg2 = idxToDeg(Math.max(0, Math.min(32, idx2)));

                let yDrop = 0;
                let fadeFactor = 1;
                if (Math.abs(mMid) > 180) {
                  const over = Math.min(45, Math.abs(mMid) - 180);
                  const progress = over / 30;
                  yDrop = -36 + progress * 60;
                  fadeFactor = Math.max(0.25, 1 - (over / 45) * 0.65);
                }

                const sliceOpacity = task.isPrayer
                  ? Math.max(0.18, (1 - (i / Math.max(1, slicesCount)) * 0.65) * fadeFactor * 0.92)
                  : 0.9 * fadeFactor;

                sliceEls.push(
                  <path
                    key={`${task.id}_s${i}`}
                    d={buildSliceBandPath(deg1, deg2, stepOut, stepIn, yDrop)}
                    fill={task.isPrayer ? '#009E49' : task.fill}
                    stroke="none"
                    fillOpacity={sliceOpacity.toFixed(2)}
                  />
                );

                visibleMids.push({
                  deg: (deg1 + deg2) / 2,
                  stepMid: (stepOut + stepIn) / 2,
                  yDrop,
                  fadeFactor,
                });
              }

              if (visibleMids.length === 0) return null;

              const mid = visibleMids[Math.floor(visibleMids.length / 2)];
              const pTxt = pt(mid.deg, mid.stepMid, 0, mid.yDrop);
              const rot = tangentAngleDeg(mid.deg, mid.stepMid, 0, mid.yDrop);
              const rawClean = normalizeDigits(task.title);
              const shortTitle =
                rawClean.length > 20 ? `${rawClean.slice(0, 18)}…` : rawClean;
              const match = shortTitle.match(/^(.*?)([0-9]+)(.*)$/);

              return (
                <g
                  key={task.id}
                  className={task.page && onJumpToPage ? 'cursor-pointer' : undefined}
                  onClick={() => {
                    if (task.page && onJumpToPage) onJumpToPage(task.page);
                  }}
                >
                  {sliceEls}
                  {task.isPrayer && (() => {
                    const entryIdx = 16 + task.startOffsetMin / 15;
                    if (entryIdx < 0 || entryIdx > 32) return null;
                    const entryDeg = idxToDeg(entryIdx);
                    const pOut = pt(entryDeg, stepOut, 0, mid.yDrop);
                    const pIn = pt(entryDeg, stepIn, 0, mid.yDrop);
                    return (
                      <line
                        x1={pOut.x.toFixed(1)}
                        y1={pOut.y.toFixed(1)}
                        x2={pIn.x.toFixed(1)}
                        y2={pIn.y.toFixed(1)}
                        stroke="#009E49"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                    );
                  })()}

                  {!match ? (
                    <text
                      x={pTxt.x.toFixed(1)}
                      y={pTxt.y.toFixed(1)}
                      fontSize="10.5"
                      fontWeight="700"
                      fill={task.isPrayer ? '#FFFFFF' : task.text}
                      fillOpacity={(0.95 * mid.fadeFactor).toFixed(2)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${rot.toFixed(1)}, ${pTxt.x.toFixed(1)}, ${pTxt.y.toFixed(1)})`}
                    >
                      {shortTitle}
                    </text>
                  ) : (
                    <g
                      transform={`rotate(${rot.toFixed(1)}, ${pTxt.x.toFixed(1)}, ${pTxt.y.toFixed(1)})`}
                    >
                      {(match[1] + match[3]).trim() && (
                        <text
                          x={(pTxt.x + 8).toFixed(1)}
                          y={pTxt.y.toFixed(1)}
                          fontSize="10.5"
                          fontWeight="700"
                          fill={task.isPrayer ? '#FFFFFF' : task.text}
                          fillOpacity={(0.95 * mid.fadeFactor).toFixed(2)}
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          {(match[1] + match[3]).trim()}
                        </text>
                      )}
                      <SvgDialGlyphGroup
                        asciiStr={match[2]}
                        cx={(match[1] + match[3]).trim() ? pTxt.x - 16 : pTxt.x}
                        cy={pTxt.y}
                        baseHeight={12}
                        fill={task.isPrayer ? '#FFFFFF' : task.text}
                        opacity={0.95 * mid.fadeFactor}
                        shrinkMinutes={false}
                      />
                    </g>
                  )}
                </g>
              );
            })}

          {/* Quarter-Hour & Hour Spokes + Calligraphic SVG Numbers */}
          {quarterTicks.map(({ q, t, diffM, idx }) => {
            const deg = idxToDeg(idx);
            const es = edgeScale(idx);

            if (t.getMinutes() === 0) {
              const ext = EXT_AXIS * es;
              const p1 = pt(deg, 0, ext);
              const p2 = pt(deg, 0, ext + 24 * es);

              let revealFactor = 1;
              if (diffM <= 15 && diffM > -30) revealFactor = 0;
              else if (diffM <= -30 && diffM > -45) revealFactor = (-diffM - 30) / 15;

              const st = getStyle(xaSize * es, diffM / 60);
              const finalOp = st.op * es * revealFactor;
              const hAscii = `${h12(t.getHours())}:00`;

              return (
                <g
                  key={`q_${q}`}
                  className="cursor-pointer"
                  onClick={() => setOffset(offMin + Math.round(diffM))}
                >
                  {viewOpts.showSpokes && (
                    <line
                      x1={CX}
                      y1={CY}
                      x2={p1.x.toFixed(1)}
                      y2={p1.y.toFixed(1)}
                      stroke={isDarkTheme ? '#7C776C' : '#57544C'}
                      strokeWidth={(1.5 * es).toFixed(2)}
                      strokeOpacity={(0.35 + 0.65 * es).toFixed(2)}
                    />
                  )}
                  {revealFactor > 0.01 && (
                    <SvgDialGlyphGroup
                      asciiStr={hAscii}
                      cx={p2.x}
                      cy={p2.y}
                      baseHeight={st.hh * 0.92}
                      fill={effectiveHourColor}
                      opacity={finalOp}
                      shrinkMinutes
                    />
                  )}
                </g>
              );
            }

            const p1 = pt(deg, 0, 0);
            const p2 = pt(deg, 0, 15 * es);

            return (
              <g key={`q_${q}`}>
                {viewOpts.showSpokes && (
                  <line
                    x1={CX}
                    y1={CY}
                    x2={p1.x.toFixed(1)}
                    y2={p1.y.toFixed(1)}
                    stroke={isDarkTheme ? '#3F3C4B' : '#D6D2C7'}
                    strokeWidth={es.toFixed(2)}
                    strokeOpacity={es.toFixed(2)}
                  />
                )}
                {Math.abs(diffM) > 10 && (
                  <>
                    <SvgDialGlyphGroup
                      asciiStr={String(t.getMinutes())}
                      cx={p2.x + 5 * es}
                      cy={p2.y}
                      baseHeight={10.5 * es}
                      fill={isDarkTheme ? '#A09A8E' : '#8C877D'}
                      opacity={es}
                      shrinkMinutes={false}
                    />
                    <text
                      x={(p2.x - 8 * es).toFixed(1)}
                      y={p2.y.toFixed(1)}
                      fontSize={(8.5 * es).toFixed(1)}
                      fontWeight="500"
                      fill={isDarkTheme ? '#A09A8E' : '#8C877D'}
                      fillOpacity={es.toFixed(2)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      د
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Center Current Time Needle & Big SVG Time */}
          <line
            x1={CX}
            y1={CY}
            x2={pN.x.toFixed(1)}
            y2={pN.y.toFixed(1)}
            stroke={effectiveNowColor}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx={pN.x.toFixed(1)} cy={pN.y.toFixed(1)} r="4" fill={effectiveNowColor} />
          <circle cx={CX} cy={CY} r="3.5" fill={effectiveNowColor} />
          <SvgDialGlyphGroup
            asciiStr={`${hhAscii}:${mmAscii}`}
            cx={pNT.x}
            cy={pNT.y}
            baseHeight={st0.hh * 0.94}
            fill={effectiveNowColor}
            opacity={1}
            shrinkMinutes
          />
        </svg>
      </div>

      {/* Side-by-Side Bottom Windows: الخطة اليوم & كل الخطط */}
      {viewOpts.showWindows && (
        <div className="rd-windows-row">
          {/* Window 1: الخطة اليوم */}
          <section className="rd-win-box">
            <div className="rd-win-header">
              <h2>الخطة اليوم</h2>
              <span className="rd-win-count">
                <SvgDigits value={todayTasksList.length} scaleMultiplier={0.9} />
              </span>
            </div>

            <div className="rd-v-timeline">
              {todayTasksList.length === 0 ? (
                <div className="text-center py-3 text-[9.5px] opacity-65">
                  لا توجد مهام في الخطة اليوم
                </div>
              ) : (
                todayTasksList.map((task) => {
                  const startDate = new Date(anchorNow.getTime() + task.startOffsetMin * 60000);
                  const endDate = new Date(startDate.getTime() + task.durationMin * 60000);
                  const endOffsetMin = task.startOffsetMin + task.durationMin;

                  let statusKey: 'active' | 'done' | 'upcoming' = 'upcoming';
                  if (0 >= task.startOffsetMin && 0 <= endOffsetMin) statusKey = 'active';
                  else if (0 > endOffsetMin) statusKey = 'done';

                  let nowTopPx = 24;
                  if (statusKey === 'active') {
                    const progress = Math.max(
                      0.15,
                      Math.min(0.85, (0 - task.startOffsetMin) / Math.max(1, task.durationMin))
                    );
                    nowTopPx = Math.round(14 + progress * 30);
                  }

                  return (
                    <div
                      key={`today_${task.id}`}
                      onClick={() => {
                        if (task.page && onJumpToPage) onJumpToPage(task.page);
                      }}
                      className={`rd-v-row is-${statusKey} ${
                        task.page && onJumpToPage ? 'cursor-pointer hover:bg-black/[0.02]' : ''
                      }`}
                    >
                      {statusKey === 'active' && (
                        <div className="rd-v-now-marker" style={{ top: `${nowTopPx}px` }}>
                          <span className="rd-v-now-time-left">
                            <SvgDigits value={formatClockAscii(anchorNow)} scaleMultiplier={0.9} />
                          </span>
                          <span className="rd-v-now-dot" />
                          <span className="rd-v-now-line" />
                          <span className="rd-v-now-fade" />
                        </div>
                      )}

                      <div className="rd-v-time-col">
                        <SvgDigits value={formatClockAscii(startDate)} scaleMultiplier={0.9} />
                      </div>

                      <div className="rd-v-axis-col">
                        <div className={`rd-v-node ${statusKey}`}>
                          {statusKey === 'done' ? '✓' : ''}
                        </div>
                      </div>

                      <div className="rd-v-content-col">
                        <div className="rd-v-title">
                          <SvgRichText text={task.title} scaleMultiplier={0.9} />
                        </div>
                        <div className="rd-v-meta-line">
                          <span style={{ color: 'var(--rd-sage)' }}>📍</span>
                          <span>
                            <SvgRichText text={task.place} scaleMultiplier={0.88} />
                          </span>
                        </div>
                        <div className="rd-v-meta-line">
                          <span style={{ color: 'var(--rd-sage)' }}>📅</span>
                          <span className="inline-flex items-center gap-1">
                            <SvgDigits value={startDate.getDate()} scaleMultiplier={0.9} />
                            <span style={{ fontWeight: 400 }}>{MONTH_NAMES_AR[startDate.getMonth()]}</span>
                            <SvgDigits value={startDate.getFullYear()} scaleMultiplier={0.9} />
                          </span>
                        </div>
                        <div className="rd-v-meta-line">
                          <span style={{ color: 'var(--rd-sage)' }}>🕒</span>
                          <span className="inline-flex items-center">
                            <SvgDigits value={formatClockAscii(startDate)} scaleMultiplier={0.9} />
                            <span style={{ margin: '0 2px' }}>-</span>
                            <SvgDigits value={formatClockAscii(endDate)} scaleMultiplier={0.9} />
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Window 2: كل الخطط */}
          <section className="rd-win-box">
            <div className="rd-win-header">
              <h2>كل الخطط</h2>
              <span className="rd-win-count">
                <SvgDigits value={leveledTasks.length} scaleMultiplier={0.9} />
              </span>
            </div>

            <div className="rd-all-plans-list">
              {leveledTasks.length === 0 ? (
                <div className="text-center py-3 text-[9.5px] opacity-65">لا توجد خطط</div>
              ) : (
                leveledTasks.map((task) => {
                  const startDate = new Date(anchorNow.getTime() + task.startOffsetMin * 60000);
                  const endDate = new Date(startDate.getTime() + task.durationMin * 60000);
                  const endOffsetMin = task.startOffsetMin + task.durationMin;

                  let statusKey: 'active' | 'done' | 'upcoming' = 'upcoming';
                  let stateLabel = 'قادمة';
                  if (0 >= task.startOffsetMin && 0 <= endOffsetMin) {
                    statusKey = 'active';
                    stateLabel = 'جارية الآن';
                  } else if (0 > endOffsetMin) {
                    statusKey = 'done';
                    stateLabel = 'منقضية';
                  }

                  return (
                    <div
                      key={`all_${task.id}`}
                      onClick={() => {
                        if (task.page && onJumpToPage) onJumpToPage(task.page);
                      }}
                      style={{ borderRightColor: task.isPrayer ? '#009E49' : task.text }}
                      className={`rd-plan-card ${statusKey === 'active' ? 'is-active-card' : ''} ${
                        task.page && onJumpToPage ? 'cursor-pointer hover:opacity-90' : ''
                      }`}
                    >
                      <div>
                        <span className="rd-plan-title">
                          <SvgRichText text={task.title} scaleMultiplier={0.9} />
                        </span>
                        <span className={`rd-plan-state ${statusKey === 'active' ? 'state-now' : ''}`}>
                          {stateLabel}
                        </span>
                      </div>
                      <span className="rd-plan-meta">
                        <SvgDigits value={formatClockAscii(startDate)} scaleMultiplier={0.9} />
                        <span style={{ margin: '0 2px' }}>-</span>
                        <SvgDigits value={formatClockAscii(endDate)} scaleMultiplier={0.9} />
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
