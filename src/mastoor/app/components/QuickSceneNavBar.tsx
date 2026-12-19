import React from 'react';
import type { CameraPresetId, CameraProximityLevel } from '../types/sahifa';

export type QuickSceneZoneId = 'board' | 'deskRight' | 'deskLeft' | 'shelves';

interface QuickSceneNavBarProps {
  activePreset: CameraPresetId;
  proximity: CameraProximityLevel;
  isNoir: boolean;
  isEvening: boolean;
  onSelectScene: (zone: QuickSceneZoneId) => void;
  onSelectProximity: (level: CameraProximityLevel) => void;
}

/** Architectural icon: Wall-mounted board with pinned sheets */
function BoardDraftGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="2.5"
        y="4.5"
        width="19"
        height="13.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line x1="2" y1="4.5" x2="22" y2="4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect
        x="5"
        y="7.5"
        width="5.2"
        height="4.4"
        rx="0.6"
        fill="currentColor"
        fillOpacity="0.26"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      <rect
        x="12.2"
        y="8"
        width="6.5"
        height="6.8"
        rx="0.6"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      <circle cx="7.6" cy="7.7" r="0.85" fill="currentColor" />
      <circle cx="15.4" cy="8.2" r="0.85" fill="currentColor" />
      <line x1="3.5" y1="19.5" x2="20.5" y2="19.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

/** Architectural icon: Right half of the table («نص طاولة يمين») */
function DeskRightHalfGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Vertical center cut line indicating half-table split */}
      <line x1="7" y1="5" x2="7" y2="19.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" opacity="0.55" />
      {/* Right half of tabletop (extends cleanly from center cut to right edge) */}
      <path
        d="M7 8.5 H20.2 C20.9 8.5 21.5 9.1 21.5 9.8 V11.7 C21.5 12.4 20.9 13 20.2 13 H7 Z"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Folio resting on right half */}
      <rect x="10.8" y="5.2" width="7.2" height="3.1" rx="0.7" fill="currentColor" fillOpacity="0.88" />
      {/* Right table leg + apron */}
      <line x1="19.2" y1="13" x2="19.2" y2="19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="7" y1="14.6" x2="19.2" y2="14.6" stroke="currentColor" strokeWidth="1.1" opacity="0.45" />
    </svg>
  );
}

/** Architectural icon: Left half of the table («نص طاولة يسار») */
function DeskLeftHalfGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Vertical center cut line indicating half-table split */}
      <line x1="17" y1="5" x2="17" y2="19.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" opacity="0.55" />
      {/* Left half of tabletop (extends cleanly from left edge to center cut) */}
      <path
        d="M17 8.5 H3.8 C3.1 8.5 2.5 9.1 2.5 9.8 V11.7 C2.5 12.4 3.1 13 3.8 13 H17 Z"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Binder / journals resting on left half */}
      <rect x="6" y="5.2" width="7.2" height="3.1" rx="0.7" fill="currentColor" fillOpacity="0.88" />
      {/* Left table leg + apron */}
      <line x1="4.8" y1="13" x2="4.8" y2="19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="4.8" y1="14.6" x2="17" y2="14.6" stroke="currentColor" strokeWidth="1.1" opacity="0.45" />
    </svg>
  );
}

/** Architectural icon: Two floating wall bookshelves with books */
function ShelvesDraftGlyph({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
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

/** Icon-only 5-step camera proximity glyphs (1: Far · 2: Medium · 3: Close · 4: Pure Frontal/Overhead · 5: Edge-to-Edge Full-Screen!) */
function ProximityGlyph({
  level,
  isWallAxis,
  className = 'w-[17px] h-[17px]',
}: {
  level: CameraProximityLevel;
  isWallAxis: boolean;
  className?: string;
}) {
  if (level === 1) {
    // 1: Wide / Far (small subject centered in wide frame)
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
    // 2: Medium framing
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
    // 3: Close macro framing
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="4" width="12" height="12" rx="1.6" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.22" />
        <circle cx="10" cy="10" r="2.3" fill="currentColor" />
      </svg>
    );
  }
  if (level === 4) {
    // 4: Pure Frontal (wall axis) OR Pure 90° Overhead Top-Down (desk axis)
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
  // 5: Edge-to-Edge Full-Screen Vertical/Frontal (element touches all 4 screen edges!)
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="16"
        height="16"
        rx="1.5"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M5.2 8.2V5.2H8.2M11.8 5.2H14.8V8.2M14.8 11.8V14.8H11.8M8.2 14.8H5.2V11.8"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const SCENE_ITEMS: {
  id: QuickSceneZoneId;
  title: string;
  Glyph: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'board', title: 'اللوحة الجدارية', Glyph: BoardDraftGlyph },
  { id: 'deskRight', title: 'نصف الطاولة الأيمن', Glyph: DeskRightHalfGlyph },
  { id: 'deskLeft', title: 'نصف الطاولة الأيسر', Glyph: DeskLeftHalfGlyph },
  { id: 'shelves', title: 'أرفف الكتب', Glyph: ShelvesDraftGlyph },
];

export const QuickSceneNavBar: React.FC<QuickSceneNavBarProps> = ({
  activePreset,
  proximity,
  isNoir,
  isEvening,
  onSelectScene,
  onSelectProximity,
}) => {
  const isWallAxis =
    activePreset === 'board' || activePreset === 'shelves' || activePreset === 'front';

  const shellClass = isNoir
    ? 'bg-[#0B0B0C]/96 text-[#DCD7C9] border-[#2A2C30] rounded-[4px]'
    : isEvening
      ? 'bg-[#14110E]/96 text-[#F4EFE8] border-[#312921] rounded-2xl'
      : 'bg-[#1B1714]/96 text-[#F6F1E9] border-[#3C332A] rounded-2xl';

  const btnRadius = isNoir ? 'rounded-[3px]' : 'rounded-xl';
  const activeBtn = isNoir
    ? 'bg-[#E56320] text-[#0B0B0C] border-[#F07838]'
    : 'bg-[#C9A356] text-[#1A140B] border-[#DFC07D]';
  const idleBtn = isNoir
    ? 'text-[#C8C3B6] hover:bg-[#191A1E] hover:text-[#F4EFE4] border-transparent'
    : 'text-[#DFD5C7] hover:bg-[#2A231E] hover:text-[#FAF5EC] border-transparent';
  const dividerClass = isNoir ? 'bg-[#2A2C30]' : 'bg-[#F5E6CE]/14';

  const proximityLevels: { level: CameraProximityLevel; title: string }[] = [
    { level: 1, title: 'مدى قرب ١ — بعيد' },
    { level: 2, title: 'مدى قرب ٢ — متوسط' },
    { level: 3, title: 'مدى قرب ٣ — قريب' },
    {
      level: 4,
      title: isWallAxis
        ? 'مدى قرب ٤ — منظور أمامي نقي'
        : 'مدى قرب ٤ — منظور رأسي عمودي 90°',
    },
    {
      level: 5,
      title: isWallAxis
        ? 'مدى قرب ٥ — أمامي فل سكرين (حواف العنصر تلامس الشاشة)'
        : 'مدى قرب ٥ — رأسي فل سكرين (حواف العنصر تلامس الشاشة)',
    },
  ];

  const resolvedSceneActive = (zoneId: QuickSceneZoneId): boolean => {
    if (activePreset === zoneId) return true;
    if (zoneId === 'board' && (activePreset === 'board2d' || activePreset === 'front')) {
      return true;
    }
    if (zoneId === 'deskRight' && (activePreset === 'calendar' || activePreset === 'lamp')) {
      return true;
    }
    if (zoneId === 'deskLeft' && (activePreset === 'notebook' || activePreset === 'bookshelf')) {
      return true;
    }
    return false;
  };

  return (
    <div
      className={`pointer-events-auto max-w-full border px-1.5 py-1 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] flex items-center justify-center gap-1 ${shellClass}`}
    >
      {/* 4 Pure Icon-Only Architectural Scene Symbols: Board · Right Half Table · Left Half Table · Bookshelves */}
      <div className="flex items-center gap-0.5" role="group" aria-label="التنقل السريع للمشاهد">
        {SCENE_ITEMS.map(({ id, title, Glyph }) => {
          const active = resolvedSceneActive(id);
          return (
            <button
              key={id}
              type="button"
              title={title}
              aria-label={title}
              aria-pressed={active}
              onClick={() => onSelectScene(id)}
              className={`w-9 h-8 border flex items-center justify-center cursor-pointer transition-colors ${btnRadius} ${
                active ? activeBtn : idleBtn
              }`}
            >
              <Glyph className="w-[18px] h-[18px] shrink-0" />
            </button>
          );
        })}
      </div>

      <span className={`w-px h-5 mx-0.5 shrink-0 ${dividerClass}`} />

      {/* 5 Pure Icon-Only Camera Proximity Levels (1..5, with 5 = Edge-to-Edge Full-Screen Vertical/Frontal!) */}
      <div className="flex items-center gap-0.5" role="group" aria-label="درجات قرب الكاميرا">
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
              <ProximityGlyph level={level} isWallAxis={isWallAxis} className="w-[17px] h-[17px] shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
