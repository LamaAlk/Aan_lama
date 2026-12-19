import React, { useRef } from 'react';
import { Lock, Minus, Plus, RotateCcw, RotateCw, Trash2, Unlock } from 'lucide-react';
import { PRESET_STICKERS } from '../data/sahifaData';
import type { PlacedSticker } from '../types/sahifa';

interface StickerLayerProps {
  stickers: PlacedSticker[];
  editMode: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<PlacedSticker>) => void;
  onDelete: (id: string) => void;
}

export const StickerLayer: React.FC<StickerLayerProps> = ({
  stickers,
  editMode,
  selectedId,
  onSelect,
  onUpdate,
  onDelete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  if (stickers.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 z-20 overflow-hidden ${editMode ? 'pointer-events-auto' : 'pointer-events-none'}`}
      onClick={() => {
        if (editMode) onSelect(null);
      }}
    >
      {stickers.map((stk) => {
        const preset = PRESET_STICKERS.find((p) => p.key === stk.stickerKey);
        const isSelected = editMode && selectedId === stk.id;

        return (
          <div
            key={stk.id}
            style={{
              left: `${Math.max(0, Math.min(92, stk.xPct))}%`,
              top: `${Math.max(0, Math.min(88, stk.yPct))}%`,
              width: `${stk.sizePx}px`,
              transform: `rotate(${stk.rotationDeg}deg)`,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (editMode) onSelect(stk.id);
            }}
            onPointerDown={(e) => {
              if (!editMode || stk.locked) return;
              e.stopPropagation();
              onSelect(stk.id);
              e.currentTarget.setPointerCapture(e.pointerId);
              dragStateRef.current = {
                id: stk.id,
                startX: e.clientX,
                startY: e.clientY,
                origXPct: stk.xPct,
                origYPct: stk.yPct,
              };
            }}
            onPointerMove={(e) => {
              const drag = dragStateRef.current;
              const box = containerRef.current;
              if (!drag || drag.id !== stk.id || !box || stk.locked) return;
              const rect = box.getBoundingClientRect();
              const dxPct = ((e.clientX - drag.startX) / Math.max(1, rect.width)) * 100;
              const dyPct = ((e.clientY - drag.startY) / Math.max(1, rect.height)) * 100;
              onUpdate(stk.id, {
                xPct: Math.max(0, Math.min(90, +(drag.origXPct + dxPct).toFixed(2))),
                yPct: Math.max(0, Math.min(86, +(drag.origYPct + dyPct).toFixed(2))),
              });
            }}
            onPointerUp={() => {
              dragStateRef.current = null;
            }}
            className={`absolute select-none transition-shadow ${
              editMode ? 'pointer-events-auto' : 'pointer-events-none'
            } ${
              editMode && !stk.locked ? 'cursor-grab active:cursor-grabbing' : ''
            } ${
              isSelected
                ? 'ring-2 ring-[#1E5631] dark:ring-[#66B383] ring-offset-2 ring-offset-transparent rounded-xl'
                : ''
            }`}
          >
            {/* Sticker Graphic */}
            {stk.customImageUrl ? (
              <img
                src={stk.customImageUrl}
                alt={stk.label}
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-auto object-contain drop-shadow-sm pointer-events-none"
              />
            ) : preset ? (
              <div
                className="w-full h-auto drop-shadow-xs pointer-events-none [&>svg]:w-full [&>svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: preset.svg }}
              />
            ) : null}

            {/* Floating Micro Controls when selected in Edit Mode */}
            {isSelected && (
              <div
                style={{ transform: `rotate(${-stk.rotationDeg}deg)` }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute -top-11 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-[#1D1B18] dark:bg-[#F2EFE8] text-white dark:text-[#141310] shadow-lg whitespace-nowrap"
              >
                <button
                  type="button"
                  title="تصغير"
                  onClick={() => onUpdate(stk.id, { sizePx: Math.max(40, stk.sizePx - 10) })}
                  className="p-1 rounded-lg hover:bg-white/15 dark:hover:bg-black/10 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="تكبير"
                  onClick={() => onUpdate(stk.id, { sizePx: Math.min(148, stk.sizePx + 10) })}
                  className="p-1 rounded-lg hover:bg-white/15 dark:hover:bg-black/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="تدوير يسار"
                  onClick={() => onUpdate(stk.id, { rotationDeg: stk.rotationDeg - 12 })}
                  className="p-1 rounded-lg hover:bg-white/15 dark:hover:bg-black/10 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="تدوير يمين"
                  onClick={() => onUpdate(stk.id, { rotationDeg: stk.rotationDeg + 12 })}
                  className="p-1 rounded-lg hover:bg-white/15 dark:hover:bg-black/10 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title={stk.locked ? 'إلغاء التقييد' : 'تقييد الستيكر'}
                  onClick={() => onUpdate(stk.id, { locked: !stk.locked })}
                  className="p-1 rounded-lg hover:bg-white/15 dark:hover:bg-black/10 cursor-pointer"
                >
                  {stk.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  title="حذف"
                  onClick={() => onDelete(stk.id)}
                  className="p-1 rounded-lg text-[#F08C82] hover:bg-white/15 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
