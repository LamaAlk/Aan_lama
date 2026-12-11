import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { AlphaTextureOverlayConfig } from '../types';
import {
  AlphaPbrOverlayResult,
  buildAlphaOverlayPbrMap,
} from '../utils/leatherFurPbrEngines';
import { compressBackgroundImageFile } from '../utils/atelierTextures';

interface AlphaOverlayControlProps {
  label?: string;
  value?: AlphaTextureOverlayConfig;
  onChange: (next: AlphaTextureOverlayConfig | undefined) => void;
  compact?: boolean;
  maxResolution?: 1500 | 2048;
}

/**
 * Fixed-height "Light & Shadow Map (Normal / Alpha)" control placed next to every
 * background setting. Keeps surrounding settings locked in place by opening PBR
 * light/shadow & tile-scale sliders in a floating popover.
 */
export const AlphaOverlayControl: React.FC<AlphaOverlayControlProps> = ({
  label = 'صورة النور والظل (Normal / Alpha)',
  value,
  onChange,
  compact = false,
  maxResolution = 1500,
}) => {
  const [loading, setLoading] = useState(false);
  const [tuningOpen, setTuningOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tuningOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setTuningOpen(false);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [tuningOpen]);

  useEffect(() => {
    if (!value?.imageUrl) setTuningOpen(false);
  }, [value?.imageUrl]);

  const handleBrowse = async (file: File | undefined) => {
    if (!file) return;
    try {
      setLoading(true);
      const isAlphaFormat = /png|webp|svg/i.test(file.type || file.name);
      const dataUrl = isAlphaFormat
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read light/shadow map'));
            reader.readAsDataURL(file);
          })
        : await compressBackgroundImageFile(file, maxResolution);

      if (!dataUrl) return;
      onChange({
        imageUrl: dataUrl,
        name: file.name,
        scalePct: value?.scalePct ?? 100,
        intensity: value?.intensity ?? 95,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`relative rounded-lg bg-[#FAF9F6] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2C2A26] ${
        compact ? 'px-2 py-1.5' : 'px-2.5 py-2'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 h-6">
        <div className="flex items-center gap-1.5 min-w-0">
          {value?.imageUrl ? (
            <div className="w-5 h-5 rounded-sm border border-[#E5E1D8] dark:border-[#302D28] bg-[repeating-conic-gradient(#d8d2c7_0%_25%,#faf8f3_0%_50%)] bg-[length:6px_6px] overflow-hidden shrink-0">
              <img
                src={value.imageUrl}
                alt="Alpha Overlay"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <Sparkles className="w-3 h-3 text-[#8B6F47] dark:text-[#C5A572] shrink-0" />
          )}
          <span className="text-[10px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE6] truncate">
            {label}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {value?.imageUrl && (
            <button
              type="button"
              onClick={() => setTuningOpen((v) => !v)}
              data-tip="ضبط إضاءة وتكرار الألفا"
              data-tip-pos="top"
              aria-label="ضبط إضاءة وتكرار الألفا"
              className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                tuningOpen
                  ? 'bg-[#8B6F47] text-[#FAF9F6]'
                  : 'bg-[#EFECE5] dark:bg-[#2A2622] text-[#1A1917] dark:text-[#F3EFE6]'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
          )}

          <label className="h-6 px-2 rounded-md bg-[#1A1917] text-[#F6F4EF] dark:bg-[#C5A572] dark:text-[#141311] text-[9.5px] font-alexandria font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-90">
            <Upload className="w-2.5 h-2.5" />
            <span>{loading ? '...' : value?.imageUrl ? 'تغيير' : 'نور وظل'}</span>
            <input
              type="file"
              accept="image/png,image/webp,image/jpeg,image/svg+xml,image/*"
              className="hidden"
              onChange={(e) => {
                void handleBrowse(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>

          {value?.imageUrl && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              data-tip="إزالة نسيج الألفا"
              data-tip-pos="top"
              aria-label="إزالة نسيج الألفا"
              className="w-6 h-6 rounded-md bg-[#F4E6E0] text-[#7A2319] dark:bg-[#3A221E] dark:text-[#E59B92] flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Floating PBR Tuning Popover — opens over UI without shifting any setting below */}
      {tuningOpen && value?.imageUrl && (
        <div className="absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-xl bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl p-2.5 space-y-2">
          <div className="flex items-center justify-between pb-1 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
            <span className="text-[10px] font-alexandria font-bold text-[#8B6F47] dark:text-[#C5A572] truncate">
              {value.name || 'إعدادات نسيج الألفا'}
            </span>
            <button
              type="button"
              onClick={() => setTuningOpen(false)}
              className="w-5 h-5 rounded hover:bg-[#EFECE5] dark:hover:bg-[#24211D] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="font-semibold opacity-80">تفاعل النور والظل</span>
              <span className="font-mono font-bold tabular-nums">{value.intensity ?? 85}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={150}
              step={5}
              value={value.intensity ?? 85}
              onChange={(e) =>
                onChange({
                  ...value,
                  intensity: Number(e.target.value),
                })
              }
              className="w-full accent-[#8B6F47] cursor-pointer"
            />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="font-semibold opacity-80">حجم تكرار النسيج</span>
              <span className="font-mono font-bold tabular-nums">{value.scalePct ?? 100}%</span>
            </div>
            <input
              type="range"
              min={25}
              max={220}
              step={5}
              value={value.scalePct ?? 100}
              onChange={(e) =>
                onChange({
                  ...value,
                  scalePct: Number(e.target.value),
                })
              }
              className="w-full accent-[#8B6F47] cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
};

interface SeamlessAlphaPbrLayerProps {
  config?: AlphaTextureOverlayConfig;
  lightAngleDeg?: number;
  roughnessIntensity?: number;
  isDark: boolean;
  maxResolution?: 1500 | 2048;
  zIndexClass?: string;
  className?: string;
}

/**
 * Renders the physically lit Light & Shadow Map (Tangent-Space RGB Normal Map OR
 * Seamless Alpha/Height Map) over any background surface, deriving surface roughness
 * directly from the texture image and adapting specular/micro-shadows to Light & Dark Mode.
 */
export const SeamlessAlphaPbrLayer: React.FC<SeamlessAlphaPbrLayerProps> = ({
  config,
  lightAngleDeg = 45,
  roughnessIntensity = 100,
  isDark,
  maxResolution = 1500,
  zIndexClass = 'z-[1]',
  className = '',
}) => {
  const [rendered, setRendered] = useState<AlphaPbrOverlayResult | null>(null);

  useEffect(() => {
    if (!config?.imageUrl) {
      setRendered(null);
      return;
    }
    let cancelled = false;
    void buildAlphaOverlayPbrMap({
      imageUrl: config.imageUrl,
      lightAngleDeg,
      intensity: config.intensity ?? 95,
      roughnessIntensity,
      isDark,
      maxResolution: maxResolution === 2048 ? 2048 : 1500,
    }).then((res) => {
      if (!cancelled) setRendered(res);
    });
    return () => {
      cancelled = true;
    };
  }, [config?.imageUrl, config?.intensity, lightAngleDeg, roughnessIntensity, isDark, maxResolution]);

  if (!config?.imageUrl || !rendered?.litDataUrl) return null;

  const scalePct = config.scalePct ?? 100;
  const fitMode = config.fit || 'repeat';
  const tilePx = Math.round(280 * (scalePct / 100));
  const bgRepeat = fitMode === 'repeat' ? 'repeat' : 'no-repeat';
  const bgSize =
    fitMode === 'repeat'
      ? `${tilePx}px ${tilePx}px`
      : scalePct === 100
      ? fitMode
      : `${scalePct}% auto`;

  return (
    <div
      aria-hidden="true"
      style={{
        backgroundImage: `url("${rendered.litDataUrl}")`,
        backgroundRepeat: bgRepeat,
        backgroundPosition: 'center',
        backgroundSize: bgSize,
        mixBlendMode: rendered.blendMode,
        opacity: rendered.recommendedOpacity,
      }}
      className={`pointer-events-none absolute inset-0 ${zIndexClass} ${className}`}
    />
  );
};
