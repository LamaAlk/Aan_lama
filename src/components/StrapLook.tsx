/**
 * A strap's colour and 3D: any colour laid over the leather (keeping its grain), a shine running
 * down it, and how deep its shadow falls on the book.
 */
import React from 'react';

/** Colour + shine laid over a strap picture, cut to the picture's own shape. */
export const StrapTint: React.FC<{ src: string; colorHex?: string; glossPct?: number; style?: React.CSSProperties; className?: string }> = ({
  src,
  colorHex,
  glossPct = 30,
  style,
  className = '',
}) => {
  const mask: React.CSSProperties = {
    WebkitMaskImage: `url("${src}")`,
    maskImage: `url("${src}")`,
    WebkitMaskSize: '100% 100%',
    maskSize: '100% 100%',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
  };
  const g = Math.max(0, Math.min(100, glossPct)) / 100;
  return (
    <>
      {colorHex && (
        <span
          aria-hidden="true"
          className={`absolute pointer-events-none ${className}`}
          style={{ ...style, ...mask, backgroundColor: colorHex, mixBlendMode: 'multiply' }}
        />
      )}
      {g > 0 && (
        <span
          aria-hidden="true"
          className={`absolute pointer-events-none ${className}`}
          style={{
            ...style,
            ...mask,
            backgroundImage: `linear-gradient(90deg, rgba(0,0,0,${0.18 * g}) 0%, rgba(255,255,255,${0.5 * g}) 32%, rgba(255,255,255,0) 55%, rgba(0,0,0,${0.22 * g}) 100%)`,
            mixBlendMode: 'soft-light',
          }}
        />
      )}
    </>
  );
};

/** With a colour of her own, the leather is first turned grey so the colour shows true. */
export const strapImgFilter = (colorHex?: string, fallback = 'none') =>
  colorHex ? 'grayscale(1) brightness(1.35) contrast(1.05)' : fallback;

/** The strap's shadow on the book, from its depth (0 flat … 100 deep). */
export const strapShadow = (depthPct = 50, lying = false) => {
  const d = Math.max(0, Math.min(100, depthPct)) / 100;
  const near = `drop-shadow(0 ${1 + 3 * d}px ${1 + 3 * d}px rgba(40,10,8,${0.12 + 0.3 * d}))`;
  return lying ? `drop-shadow(1px ${4 + 16 * d}px ${3 + 12 * d}px rgba(35,12,8,${0.08 + 0.2 * d})) ${near}` : near;
};

/** Lettering raised out of the leather («بارز») or pressed into it («غائر»). Its light and shadow
 *  follow the book's own key light (the same angle the book's grain is lit by), so the cut lip
 *  catches the light on the side facing it and the far lip falls into shadow. */
export const letterLook = (style: 'flat' | 'emboss' | 'deboss' | undefined, lightAngleDeg = 45): React.CSSProperties => {
  const rad = (lightAngleDeg * Math.PI) / 180;
  // toward the light, on the screen (45° = top-left)
  const tx = -Math.cos(rad);
  const ty = -Math.sin(rad);
  const o = (k: number) => `${(tx * k).toFixed(1)}px ${(ty * k).toFixed(1)}px`;
  if (style === 'deboss')
    return {
      color: 'rgba(62,28,18,0.62)',
      // dark inner lip on the lit side, a light rim on the far side
      textShadow: `${o(1)} 1px rgba(0,0,0,0.55), ${o(-1)} 0 rgba(255,236,220,0.32), ${o(-2)} 2px rgba(0,0,0,0.18)`,
    };
  if (style === 'emboss')
    return {
      color: 'rgba(150,84,58,0.9)',
      textShadow: `${o(1)} 0 rgba(255,225,205,0.38), ${o(-1)} 1px rgba(0,0,0,0.55), ${o(-2)} 3px rgba(0,0,0,0.3)`,
    };
  return { color: '#E9E6E1', textShadow: '0 1px 0 rgba(40,8,6,0.55), 0 -1px 0 rgba(255,255,255,0.25)' };
};

export const FONT_STACKS: Record<'default' | 'naskh' | 'script', string> = {
  default: "'Tajawal', system-ui, sans-serif",
  naskh: "'Amiri', 'Noto Naskh Arabic', 'Traditional Arabic', serif",
  script: "'Aref Ruqaa', 'Reem Kufi', cursive",
};
