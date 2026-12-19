import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Film,
  LampDesk,
  LayoutGrid,
  Maximize2,
  Moon,
  PenTool,
  Pin,
  SlidersHorizontal,
  Square,
  Sun,
  Sunset,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CameraPresetId,
  CameraProximityLevel,
  DeskWoodTone,
  RenderQualityPreset,
  StudioLightingPreset,
} from '../types/sahifa';
import { DESK_WOOD_PALETTE } from '../data/sahifaData';
import type { QuickSceneZoneId } from './QuickSceneNavBar';
import { CameraReadoutBar } from './CameraReadoutBar';
import type { CameraReadout, CameraStation } from './Sahifa3DCanvas';

interface BottomSceneBarProps {
  activePreset: CameraPresetId;
  proximity: CameraProximityLevel;
  lensFov: number;
  renderQuality: RenderQualityPreset;
  lightingPreset: StudioLightingPreset;
  lampOn: boolean;
  deskWoodTone: DeskWoodTone;
  activeBoardPage: number;
  lightStudioOpen: boolean;
  dockOpen: boolean;
  onSetDockOpen: (open: boolean) => void;
  onZoom: (dir: 'in' | 'out') => void;
  cameraReadout?: CameraReadout | null;
  onSetCamera?: (patch: Partial<CameraReadout>) => void;
  cameraStations?: CameraStation[];
  onSaveCameraStation?: () => void;
  onGoCameraStation?: (st: CameraStation) => void;
  onSelectSceneZone: (zone: QuickSceneZoneId) => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onSelectProximity: (level: CameraProximityLevel) => void;
  onSelectLens: (fov: number) => void;
  onSelectRenderQuality: (mode: RenderQualityPreset) => void;
  onSelectLighting: (preset: StudioLightingPreset) => void;
  onToggleLamp: () => void;
  onToggleLightStudio: () => void;
  onSelectWoodTone: (tone: DeskWoodTone) => void;
  onSelectBoardPage: (page: number) => void;
}

const LIGHTING_OPTIONS: {
  id: StudioLightingPreset;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'noir', label: 'عاتم للغاية', icon: Film },
  { id: 'evening', label: 'خافت دافئ', icon: Moon },
  { id: 'golden', label: 'مضيء قليلاً', icon: Sunset },
  { id: 'morning', label: 'ضوء ناعم', icon: Sun },
];

const LENS_OPTIONS: { fov: number; label: string; title: string }[] = [
  { fov: 14, label: 'فل سكرين', title: 'زاوية حادة 14° لملء الشاشة' },
  { fov: 30, label: '30mm', title: 'عدسة مقرّبة 30mm' },
  { fov: 38, label: '38mm', title: 'عدسة قياسية 38mm' },
  { fov: 48, label: '48mm', title: 'عدسة واسعة 48mm' },
];

const EXTRA_CAMERA_ANGLES: {
  id: CameraPresetId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'المشهد الكامل', icon: Eye },
  { id: 'topdown', label: 'علوي 90°', icon: LayoutGrid },
  { id: 'front', label: 'أمامي نقي', icon: Square },
  { id: 'editorial', label: 'إطار تحريري', icon: Maximize2 },
  { id: 'board2d', label: 'اللوح 2D', icon: Pin },
  { id: 'lamp', label: 'المصباح', icon: LampDesk },
];

const BOARD_PAGE_LABELS = ['فلين', 'بيضاء', 'مربعات', 'نقط', 'ورق'] as const;

/** Architectural icon: Wall-mounted board */
function BoardStationGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2.5" y="4.5" width="19" height="13.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      <line x1="2" y1="4.5" x2="22" y2="4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="5" y="7.5" width="5.2" height="4.4" rx="0.6" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.1" />
      <rect x="12.2" y="8" width="6.5" height="6.8" rx="0.6" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.1" />
      <line x1="3.5" y1="19.5" x2="20.5" y2="19.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

/** Architectural icon: Right half of the table */
function DeskRightStationGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <line x1="7" y1="5" x2="7" y2="19.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" opacity="0.55" />
      <path
        d="M7 8.5 H20.2 C20.9 8.5 21.5 9.1 21.5 9.8 V11.7 C21.5 12.4 20.9 13 20.2 13 H7 Z"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect x="10.8" y="5.2" width="7.2" height="3.1" rx="0.7" fill="currentColor" fillOpacity="0.88" />
      <line x1="19.2" y1="13" x2="19.2" y2="19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Architectural icon: Left half of the table */
function DeskLeftStationGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <line x1="17" y1="5" x2="17" y2="19.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" opacity="0.55" />
      <path
        d="M17 8.5 H3.8 C3.1 8.5 2.5 9.1 2.5 9.8 V11.7 C2.5 12.4 3.1 13 3.8 13 H17 Z"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect x="6" y="5.2" width="7.2" height="3.1" rx="0.7" fill="currentColor" fillOpacity="0.88" />
      <line x1="4.8" y1="13" x2="4.8" y2="19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Architectural icon: Two wall bookshelves */
function ShelvesStationGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <line x1="3" y1="10.5" x2="21" y2="10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="5" y="4.5" width="2.5" height="5.8" rx="0.4" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="1.1" />
      <rect x="8.3" y="5.5" width="2.3" height="4.8" rx="0.4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.1" />
      <path d="M12.2 10.2 L13.6 5.2 L15.8 5.8 L14.4 10.2 Z" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.1" />
      <line x1="3" y1="19" x2="21" y2="19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="13" y="13.2" width="2.6" height="5.6" rx="0.4" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="1.1" />
      <rect x="16.4" y="14" width="2.4" height="4.8" rx="0.4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.1" />
      <rect x="5.5" y="16.2" width="5.5" height="2.6" rx="0.4" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}

/** 5 icon-only proximity level glyphs (1: Far .. 5: Full-screen edge-to-edge) */
function ProximityGlyph({
  level,
  isWallAxis,
  className = 'w-[16px] h-[16px]',
}: {
  level: CameraProximityLevel;
  isWallAxis: boolean;
  className?: string;
}) {
  if (level === 1) {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <path
          d="M2.5 6.5V4C2.5 3.17 3.17 2.5 4 2.5H6.5M13.5 2.5H16C16.83 2.5 17.5 3.17 17.5 4V6.5M17.5 13.5V16C17.5 16.83 16.83 17.5 16 17.5H13.5M6.5 17.5H4C3.17 17.5 2.5 16.83 2.5 16V13.5"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <rect x="8.2" y="8.2" width="3.6" height="3.6" rx="0.6" fill="currentColor" opacity="0.72" />
      </svg>
    );
  }
  if (level === 2) {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <path
          d="M3.5 7V5C3.5 4.17 4.17 3.5 5 3.5H7M13 3.5H15C15.83 3.5 16.5 4.17 16.5 5V7M16.5 13V15C16.5 15.83 15.83 16.5 15 16.5H13M7 16.5H5C4.17 16.5 3.5 15.83 3.5 15V13"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <rect x="6.7" y="6.7" width="6.6" height="6.6" rx="0.9" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    );
  }
  if (level === 3) {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="4" width="12" height="12" rx="1.6" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.22" />
        <circle cx="10" cy="10" r="2.3" fill="currentColor" />
      </svg>
    );
  }
  if (level === 4) {
    if (isWallAxis) {
      return (
        <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <rect x="3.2" y="4.8" width="13.6" height="10.4" rx="1.1" stroke="currentColor" strokeWidth="1.55" fill="currentColor" fillOpacity="0.2" />
          <line x1="10" y1="2.2" x2="10" y2="17.8" stroke="currentColor" strokeWidth="1.1" strokeDasharray="1.8 1.6" opacity="0.7" />
          <line x1="1.8" y1="10" x2="18.2" y2="10" stroke="currentColor" strokeWidth="1.1" strokeDasharray="1.8 1.6" opacity="0.7" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <circle cx="10" cy="10" r="6.2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="10" cy="10" r="2" fill="currentColor" />
        <line x1="10" y1="1.8" x2="10" y2="5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="10" y1="15" x2="10" y2="18.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="1.8" y1="10" x2="5" y2="10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="15" y1="10" x2="18.2" y2="10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="16" height="16" rx="1.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5.2 8.2V5.2H8.2M11.8 5.2H14.8V8.2M14.8 11.8V14.8H11.8M8.2 14.8H5.2V11.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SCENE_STATIONS: {
  id: QuickSceneZoneId;
  title: string;
  Glyph: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'board', title: 'محطة اللوحة الجدارية', Glyph: BoardStationGlyph },
  { id: 'deskRight', title: 'محطة نصف الطاولة الأيمن', Glyph: DeskRightStationGlyph },
  { id: 'deskLeft', title: 'محطة نصف الطاولة الأيسر', Glyph: DeskLeftStationGlyph },
  { id: 'shelves', title: 'محطة أرفف الكتب', Glyph: ShelvesStationGlyph },
];

export const BottomSceneBar: React.FC<BottomSceneBarProps> = ({
  activePreset,
  proximity,
  lensFov,
  renderQuality,
  lightingPreset,
  lampOn,
  deskWoodTone,
  activeBoardPage,
  lightStudioOpen,
  dockOpen,
  onSetDockOpen,
  onZoom,
  cameraReadout = null,
  onSetCamera,
  cameraStations = [],
  onSaveCameraStation,
  onGoCameraStation,
  onSelectSceneZone,
  onSelectCameraPreset,
  onSelectProximity,
  onSelectLens,
  onSelectRenderQuality,
  onSelectLighting,
  onToggleLamp,
  onToggleLightStudio,
  onSelectWoodTone,
  onSelectBoardPage,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'light' | 'scene'>('light');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isNoir = lightingPreset === 'noir';
  const isEvening = lightingPreset === 'evening';
  const isWallAxis =
    activePreset === 'board' ||
    activePreset === 'board2d' ||
    activePreset === 'shelves' ||
    activePreset === 'front';

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  const dockShell = isNoir
    ? 'bg-[#0B0B0C]/96 text-[#DCD7C9] border-[#2A2C30] rounded-[6px]'
    : isEvening
      ? 'bg-[#14110E]/96 text-[#F4EFE8] border-[#312921] rounded-2xl'
      : 'bg-[#1B1714]/96 text-[#F6F1E9] border-[#3C332A] rounded-2xl';
  const popoverShell = isNoir
    ? 'bg-[#0F0F12]/98 text-[#DCD7C9] border-[#2E3035] rounded-[6px]'
    : isEvening
      ? 'bg-[#16120F]/98 text-[#F4EFE8] border-[#393027] rounded-2xl'
      : 'bg-[#1D1815]/98 text-[#F6F1E9] border-[#453B31] rounded-2xl';
  const btnRadius = isNoir ? 'rounded-[3px]' : 'rounded-xl';
  const segRadius = isNoir ? 'rounded-[2px]' : 'rounded-lg';
  const activeBtn = isNoir
    ? 'bg-[#E56320] text-[#0B0B0C] border-[#F07838]'
    : 'bg-[#C9A356] text-[#1A140B] border-[#DFC07D]';
  const idleBtn = isNoir
    ? 'text-[#C8C3B6] hover:bg-[#191A1E] hover:text-[#F4EFE4] border-transparent'
    : 'text-[#DFD5C7] hover:bg-[#2A231E] hover:text-[#FAF5EC] border-transparent';
  const idleCell = isNoir
    ? 'bg-[#15161A] hover:bg-[#1F2026] text-[#DCD7C9] border-[#2A2C31]'
    : 'bg-[#241E1A] hover:bg-[#2F2722] text-[#EFE7DB] border-[#382F27]';
  const segmentTrack = isNoir
    ? 'bg-[#080809] border-[#25272B]'
    : 'bg-[#120F0D] border-[#2F2720]';
  const dividerClass = isNoir ? 'bg-[#2A2C30]' : 'bg-[#F5E6CE]/14';
  const accentIcon = isNoir ? 'text-[#E56320]' : 'text-[#D8B266]';
  const accentHeading = isNoir ? 'text-[#E56320]' : 'text-[#D9B468]';
  const mutedMeta = isNoir ? 'text-[#7F848A]' : 'text-[#9E9080]';

  const resolvedStationActive = (zoneId: QuickSceneZoneId): boolean => {
    if (activePreset === zoneId) return true;
    if (zoneId === 'board' && (activePreset === 'board2d' || activePreset === 'front')) return true;
    if (zoneId === 'deskRight' && (activePreset === 'calendar' || activePreset === 'lamp')) return true;
    if (zoneId === 'deskLeft' && (activePreset === 'notebook' || activePreset === 'bookshelf')) return true;
    return false;
  };

  const proximityLevels: { level: CameraProximityLevel; title: string }[] = [
    { level: 1, title: 'مستوى ١ — بعيد' },
    { level: 2, title: 'مستوى ٢ — متوسط' },
    { level: 3, title: 'مستوى ٣ — قريب' },
    {
      level: 4,
      title: isWallAxis ? 'مستوى ٤ — أمامي نقي' : 'مستوى ٤ — رأسي 90°',
    },
    {
      level: 5,
      title: isWallAxis ? 'مستوى ٥ — أمامي فل سكرين' : 'مستوى ٥ — رأسي فل سكرين',
    },
  ];

  const lampActive = lampOn || isEvening || isNoir;

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed bottom-2.5 sm:bottom-3.5 inset-x-0 z-40 flex flex-col items-center px-3"
    >
      <AnimatePresence mode="wait" initial={false}>
        {!dockOpen ? (
          <motion.button
            key="scene-bar-collapsed"
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => onSetDockOpen(true)}
            title="إظهار شريط المشهد (H)"
            aria-label="إظهار شريط المشهد"
            className={`pointer-events-auto w-9 h-8 border shadow-[0_14px_34px_-10px_rgba(0,0,0,0.78)] flex items-center justify-center cursor-pointer transition-colors ${dockShell}`}
          >
            <ChevronUp className={`w-4 h-4 ${accentIcon}`} />
          </motion.button>
        ) : (
          <motion.div
            key="scene-bar-expanded"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto relative max-w-full"
          >
            {/* UPWARD SCENE & LIGHT SETTINGS POPOVER */}
            <AnimatePresence>
              {settingsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.985 }}
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  dir="rtl"
                  className={`absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 w-[min(344px,92vw)] border p-3 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.88)] z-50 ${popoverShell}`}
                >
                  {/* Popover Tabs: الإضاءة والجو | إعدادات المشهد */}
                  <div className={`grid grid-cols-2 gap-1 p-1 border mb-2.5 ${btnRadius} ${segmentTrack}`}>
                    <button
                      type="button"
                      onClick={() => setSettingsTab('light')}
                      className={`h-7 text-xs font-display font-semibold cursor-pointer transition-colors ${segRadius} ${
                        settingsTab === 'light' ? activeBtn : idleBtn
                      }`}
                    >
                      الضوء والأجواء
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsTab('scene')}
                      className={`h-7 text-xs font-display font-semibold cursor-pointer transition-colors ${segRadius} ${
                        settingsTab === 'scene' ? activeBtn : idleBtn
                      }`}
                    >
                      المشهد والعدسة
                    </button>
                  </div>

                  {settingsTab === 'light' ? (
                    <div className="flex flex-col gap-2.5">
                      {/* 4 Lighting Presets */}
                      <div>
                        <div className="flex items-center justify-between px-0.5 pb-1.5">
                          <span className={`text-[11px] font-display font-semibold ${accentHeading}`}>
                            إضاءة المشهد
                          </span>
                          <span className={`text-[10px] ${mutedMeta}`}>
                            {LIGHTING_OPTIONS.find((l) => l.id === lightingPreset)?.label}
                          </span>
                        </div>
                        <div className={`grid grid-cols-2 gap-1.5`}>
                          {LIGHTING_OPTIONS.map((l) => {
                            const Icon = l.icon;
                            const active = lightingPreset === l.id;
                            return (
                              <button
                                key={l.id}
                                type="button"
                                onClick={() => onSelectLighting(l.id)}
                                className={`h-8 px-2.5 border text-xs font-display font-medium flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${btnRadius} ${
                                  active ? activeBtn : idleCell
                                }`}
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  <Icon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{l.label}</span>
                                </span>
                                {active && <Check className="w-3 h-3 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Desk Lamp & 3D Light Studio */}
                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={onToggleLamp}
                          className={`h-8 px-3 border text-xs font-display font-medium flex items-center justify-between cursor-pointer transition-colors ${btnRadius} ${idleCell}`}
                        >
                          <span className="flex items-center gap-2">
                            <LampDesk className={`w-3.5 h-3.5 ${lampActive ? accentIcon : mutedMeta}`} />
                            <span>مصباح المكتب</span>
                          </span>
                          <span className={`text-[10px] font-semibold ${lampActive ? accentHeading : mutedMeta}`}>
                            {lampActive ? 'مضاء' : 'مطفأ'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onToggleLightStudio();
                            setSettingsOpen(false);
                          }}
                          className={`h-8 px-3 border text-xs font-display font-semibold flex items-center justify-between cursor-pointer transition-colors ${btnRadius} ${
                            lightStudioOpen ? activeBtn : idleCell
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>استوديو الإضاءة ثلاثي الأبعاد (٤ نقطي)</span>
                          </span>
                          <span className="text-[10px] opacity-80">
                            {lightStudioOpen ? 'مفتوح' : 'فتح'}
                          </span>
                        </button>
                      </div>

                      <div className={`h-px ${dividerClass}`} />

                      {/* Desk Wood Material */}
                      <div>
                        <div className="flex items-center justify-between px-0.5 pb-1.5">
                          <span className={`text-[11px] font-display font-semibold ${accentHeading}`}>
                            خامة خشب الطاولة
                          </span>
                          <span className={`text-[10px] ${mutedMeta}`}>
                            {DESK_WOOD_PALETTE[deskWoodTone]?.label.split(' ')[0]}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(Object.keys(DESK_WOOD_PALETTE) as DeskWoodTone[]).map((tone) => {
                            const p = DESK_WOOD_PALETTE[tone];
                            const active = deskWoodTone === tone;
                            return (
                              <button
                                key={tone}
                                type="button"
                                onClick={() => onSelectWoodTone(tone)}
                                className={`h-8 px-2 border text-[11px] font-display font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${
                                  active ? activeBtn : idleCell
                                }`}
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                                  style={{ backgroundColor: p.base }}
                                />
                                <span>{p.label.split(' ')[0]}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {/* Scene Quality Mode */}
                      <div>
                        <div className="flex items-center justify-between px-0.5 pb-1.5">
                          <span className={`text-[11px] font-display font-semibold ${accentHeading}`}>
                            نوع دقة المشهد
                          </span>
                          <span className={`text-[10px] ${mutedMeta}`}>
                            {renderQuality === 'edit' ? 'دقة التعديل' : 'دقة عالية'}
                          </span>
                        </div>
                        <div className={`grid grid-cols-2 gap-1 p-1 border ${btnRadius} ${segmentTrack}`}>
                          <button
                            type="button"
                            onClick={() => onSelectRenderQuality('edit')}
                            className={`h-7 text-xs font-display font-semibold cursor-pointer transition-colors ${segRadius} ${
                              renderQuality === 'edit' ? activeBtn : idleBtn
                            }`}
                          >
                            دقة التعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectRenderQuality('high')}
                            className={`h-7 text-xs font-display font-semibold cursor-pointer transition-colors ${segRadius} ${
                              renderQuality === 'high' ? activeBtn : idleBtn
                            }`}
                          >
                            دقة عالية
                          </button>
                        </div>
                      </div>

                      {/* Camera Presets */}
                      <div>
                        <span className={`block px-0.5 pb-1.5 text-[11px] font-display font-semibold ${accentHeading}`}>
                          زوايا الكاميرا
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {EXTRA_CAMERA_ANGLES.map((cam) => {
                            const Icon = cam.icon;
                            const active = activePreset === cam.id;
                            return (
                              <button
                                key={cam.id}
                                type="button"
                                onClick={() => {
                                  onSelectCameraPreset(cam.id);
                                  setSettingsOpen(false);
                                }}
                                className={`h-8 px-2.5 border text-[11px] font-display font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${btnRadius} ${
                                  active ? activeBtn : idleCell
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{cam.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Lens FOV */}
                      <div>
                        <div className="flex items-center justify-between px-0.5 pb-1.5">
                          <span className={`text-[11px] font-display font-semibold flex items-center gap-1 ${accentHeading}`}>
                            <Camera className="w-3 h-3" />
                            <span>العدسة</span>
                          </span>
                          <span className={`text-[10px] font-mono ${mutedMeta}`}>{lensFov}°</span>
                        </div>
                        <div className={`grid grid-cols-4 gap-1 p-1 border ${btnRadius} ${segmentTrack}`}>
                          {LENS_OPTIONS.map((l) => (
                            <button
                              key={l.fov}
                              type="button"
                              title={l.title}
                              onClick={() => onSelectLens(l.fov)}
                              className={`h-7 text-[10px] font-mono font-semibold cursor-pointer transition-colors ${segRadius} ${
                                lensFov === l.fov ? activeBtn : idleBtn
                              }`}
                            >
                              {l.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Wall Board Pages */}
                      <div>
                        <div className="flex items-center justify-between px-0.5 pb-1.5">
                          <span className={`text-[11px] font-display font-semibold ${accentHeading}`}>
                            صفحة اللوحة الجدارية
                          </span>
                          <span className={`text-[10px] ${mutedMeta}`}>
                            {BOARD_PAGE_LABELS[activeBoardPage - 1] || activeBoardPage}
                          </span>
                        </div>
                        <div className={`grid grid-cols-5 gap-1 p-1 border ${btnRadius} ${segmentTrack}`}>
                          {BOARD_PAGE_LABELS.map((lbl, idx) => {
                            const pageNum = idx + 1;
                            return (
                              <button
                                key={pageNum}
                                type="button"
                                title={lbl}
                                onClick={() => onSelectBoardPage(pageNum)}
                                className={`h-7 text-xs font-mono font-bold cursor-pointer transition-colors ${segRadius} ${
                                  activeBoardPage === pageNum ? activeBtn : idleBtn
                                }`}
                              >
                                {pageNum}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* MAIN SINGLE-ROW BOTTOM SCENE CONTROL BAR (ICON-ONLY CLEAN STUDIO DOCK) */}
            <div
              className={`border px-1.5 py-1 shadow-[0_18px_42px_-14px_rgba(0,0,0,0.88)] flex flex-wrap sm:flex-nowrap items-center justify-center gap-1 ${dockShell}`}
            >
              {/* 1. Zoom In / Zoom Out («تكبير وتصغير») */}
              <div className="flex items-center gap-0.5" role="group" aria-label="تكبير وتصغير">
                <button
                  type="button"
                  onClick={() => onZoom('in')}
                  title="تكبير الكاميرا (+)"
                  aria-label="تكبير الكاميرا"
                  className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${idleBtn}`}
                >
                  <ZoomIn className={`w-4 h-4 ${accentIcon}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onZoom('out')}
                  title="تصغير الكاميرا (−)"
                  aria-label="تصغير الكاميرا"
                  className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${idleBtn}`}
                >
                  <ZoomOut className={`w-4 h-4 ${accentIcon}`} />
                </button>
              </div>

              {onSetCamera && onSaveCameraStation && onGoCameraStation && (
                <>
                  <span className={`w-px h-5 mx-0.5 shrink-0 ${dividerClass}`} />
                  <CameraReadoutBar
                    cam={cameraReadout}
                    onSet={onSetCamera}
                    stations={cameraStations}
                    onSaveStation={onSaveCameraStation}
                    onGoStation={onGoCameraStation}
                    btnClass={`${btnRadius} ${idleBtn}`}
                  />
                </>
              )}

              <span className={`w-px h-5 mx-0.5 shrink-0 ${dividerClass}`} />

              {/* 2. Scene Navigation Stations («محطات الانتقال») */}
              <div className="flex items-center gap-0.5" role="group" aria-label="محطات الانتقال">
                {SCENE_STATIONS.map(({ id, title, Glyph }) => {
                  const active = resolvedStationActive(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      title={title}
                      aria-label={title}
                      aria-pressed={active}
                      onClick={() => onSelectSceneZone(id)}
                      className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${
                        active ? activeBtn : idleBtn
                      }`}
                    >
                      <Glyph className="w-[17px] h-[17px] shrink-0" />
                    </button>
                  );
                })}
              </div>

              <span className={`w-px h-5 mx-0.5 shrink-0 ${dividerClass}`} />

              {/* 3. Camera Proximity Levels 1..5 («مستويات التكبير والتصغير») */}
              <div className="flex items-center gap-0.5" role="group" aria-label="مستويات القرب">
                {proximityLevels.map(({ level, title }) => {
                  const active = proximity === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      title={title}
                      aria-label={title}
                      aria-pressed={active}
                      onClick={() => onSelectProximity(level)}
                      className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${
                        active ? activeBtn : idleBtn
                      }`}
                    >
                      <ProximityGlyph level={level} isWallAxis={isWallAxis} />
                    </button>
                  );
                })}
              </div>

              <span className={`w-px h-5 mx-0.5 shrink-0 ${dividerClass}`} />

              {/* 4. Scene Mode Toggle («نوع المشهد: دقة التعديل | دقة عالية») */}
              <div
                className={`flex items-center gap-0.5 p-0.5 border ${btnRadius} ${segmentTrack}`}
                role="group"
                aria-label="نوع المشهد"
              >
                <button
                  type="button"
                  title="دقة التعديل — سريعة لإنشاء الكتب وترتيب المشهد"
                  aria-label="دقة التعديل"
                  aria-pressed={renderQuality === 'edit'}
                  onClick={() => onSelectRenderQuality('edit')}
                  className={`w-7 h-7 flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                    renderQuality === 'edit' ? activeBtn : idleBtn
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="دقة عالية — أعلى وضوح للاستخدام اليومي"
                  aria-label="دقة عالية"
                  aria-pressed={renderQuality === 'high'}
                  onClick={() => onSelectRenderQuality('high')}
                  className={`w-7 h-7 flex items-center justify-center cursor-pointer transition-colors ${segRadius} ${
                    renderQuality === 'high' ? activeBtn : idleBtn
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className={`w-px h-5 mx-0.5 shrink-0 ${dividerClass}`} />

              {/* 5. زر الضوء: يفتح استوديو الإضاءة مباشرة */}
              <button
                type="button"
                aria-pressed={lightStudioOpen}
                onClick={() => {
                  setSettingsOpen(false);
                  onToggleLightStudio();
                }}
                title="استوديو الإضاءة"
                aria-label="استوديو الإضاءة"
                className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${
                  lightStudioOpen ? activeBtn : idleBtn
                }`}
              >
                <Sun className={`w-4 h-4 ${lightStudioOpen ? '' : accentIcon}`} />
              </button>

              {/* إعدادات المشهد (المصباح، الخشب، الجو…) */}
              <button
                type="button"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((v) => !v)}
                title="إعدادات المشهد"
                aria-label="إعدادات المشهد"
                className={`w-8 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${
                  settingsOpen ? activeBtn : idleBtn
                }`}
              >
                <SlidersHorizontal className={`w-4 h-4 ${settingsOpen ? '' : accentIcon}`} />
              </button>

              {/* Collapse Scene Bar */}
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onSetDockOpen(false);
                }}
                title="إخفاء شريط المشهد (H)"
                aria-label="إخفاء شريط المشهد"
                className={`w-7 h-8 flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${idleBtn}`}
              >
                <ChevronDown className="w-3.5 h-3.5 opacity-75" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
