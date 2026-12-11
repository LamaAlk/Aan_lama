import { PlanColorKey } from '../types';

/**
 * Darkens any hex color by `ratio` (default 0.70 = 70% darker)
 * preserving the exact hue of the background color.
 */
export function darkenHex(hex: string, ratio = 0.7): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#454448';
  const factor = Math.max(0, Math.min(1, 1 - ratio));
  const r = Math.round(((num >> 16) & 255) * factor);
  const g = Math.round(((num >> 8) & 255) * factor);
  const b = Math.round((num & 255) * factor);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Converts a 3- or 6-digit hex color to an rgba() CSS string with exact opacity (default 0.8 = 80%).
 */
export function hexToRgba(hex: string, alpha = 0.8): string {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(203, 215, 190, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export interface PastelThemeSpec {
  id: PlanColorKey;
  label: string;
  /** Lightest background surface from the pastel family */
  surface: string;
  /** Pastel card / cell background from palette */
  bg: string;
  /** Event square / pill background from palette */
  muted: string;
  /** Deeper pastel chip from palette */
  chip: string;
  /** Exact background color darkened by 70% for text on `bg` / `muted` */
  text70: string;
  /** Exact `surface` color darkened by 70% */
  surfaceText70: string;
  /** Exact `chip` color darkened by 70% */
  chipText70: string;
}

export const PASTEL_FAMILIES: Record<PlanColorKey, PastelThemeSpec> = {
  lavender: {
    id: 'lavender',
    label: 'كتان دافئ',
    surface: '#F6F1EA',
    bg: '#EFE8DC',
    muted: '#E6DDD0',
    chip: '#D6C9B8',
    text70: darkenHex('#E6DDD0', 0.7),
    surfaceText70: darkenHex('#F6F1EA', 0.7),
    chipText70: darkenHex('#D6C9B8', 0.7),
  },
  blue: {
    id: 'blue',
    label: 'أردواز هادئ',
    surface: '#F2F4F5',
    bg: '#E8ECEE',
    muted: '#DCE2E6',
    chip: '#C9D2D8',
    text70: darkenHex('#DCE2E6', 0.7),
    surfaceText70: darkenHex('#F2F4F5', 0.7),
    chipText70: darkenHex('#C9D2D8', 0.7),
  },
  mint: {
    id: 'mint',
    label: 'زيتوني ناعم',
    surface: '#F2F4EE',
    bg: '#EAEFE4',
    muted: '#DFE7D6',
    chip: '#CBD7BE',
    text70: darkenHex('#DFE7D6', 0.7),
    surfaceText70: darkenHex('#F2F4EE', 0.7),
    chipText70: darkenHex('#CBD7BE', 0.7),
  },
  cream: {
    id: 'cream',
    label: 'رقّ كريمي',
    surface: '#FAF7F0',
    bg: '#F4EDE0',
    muted: '#EADEC9',
    chip: '#DBC9AD',
    text70: darkenHex('#EADEC9', 0.7),
    surfaceText70: darkenHex('#FAF7F0', 0.7),
    chipText70: darkenHex('#DBC9AD', 0.7),
  },
  blush: {
    id: 'blush',
    label: 'تيراكوتا ناعم',
    surface: '#FAF2EF',
    bg: '#F4E6E0',
    muted: '#EAD7CF',
    chip: '#DBC0B5',
    text70: darkenHex('#EAD7CF', 0.7),
    surfaceText70: darkenHex('#FAF2EF', 0.7),
    chipText70: darkenHex('#DBC0B5', 0.7),
  },
};

export const PASTEL_FAMILY_LIST: PastelThemeSpec[] = [
  PASTEL_FAMILIES.mint,
  PASTEL_FAMILIES.lavender,
  PASTEL_FAMILIES.blue,
  PASTEL_FAMILIES.cream,
  PASTEL_FAMILIES.blush,
];

export function getPlanTheme(colorTheme?: PlanColorKey, darknessRatio = 0.7): PastelThemeSpec {
  const base =
    colorTheme && PASTEL_FAMILIES[colorTheme]
      ? PASTEL_FAMILIES[colorTheme]
      : PASTEL_FAMILIES.mint;
  if (Math.abs(darknessRatio - 0.7) < 0.001) {
    return base;
  }
  return {
    ...base,
    text70: darkenHex(base.muted, darknessRatio),
    surfaceText70: darkenHex(base.surface, darknessRatio),
    chipText70: darkenHex(base.chip, darknessRatio),
  };
}
