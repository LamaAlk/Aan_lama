import { CustomDuaItem, DuaStylePreferences } from '../types';
import { darkenHex } from './palette';

export interface DuaFrameSpec {
  id: 'embroidery' | 'watercolor';
  label: string;
  imageUrl: string;
  paperHex: string;
  textColor: string;
  mutedColor: string;
  pillBg: string;
  safeInset: {
    top: string;
    bottom: string;
    left: string;
    right: string;
  };
}

const EMBROIDERY_FRAME_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480" preserveAspectRatio="none">
      <rect width="360" height="480" fill="#FAF8F4"/>
      <rect x="14" y="14" width="332" height="452" rx="8" fill="none" stroke="#BFA87E" stroke-width="1"/>
      <rect x="20" y="20" width="320" height="440" rx="6" fill="#FFFFFF" stroke="#E5DEC9" stroke-width="0.9"/>
      <path d="M14 28h14V14M332 14v14h14M14 452h14v14M332 466v-14h14" fill="none" stroke="#8B6F47" stroke-width="1.2"/>
    </svg>`
  );

const WATERCOLOR_FRAME_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480" preserveAspectRatio="none">
      <rect width="360" height="480" fill="#F3EFE8"/>
      <rect x="18" y="18" width="324" height="444" rx="10" fill="#FCFBF8" stroke="#D5CEC2" stroke-width="1"/>
      <rect x="25" y="25" width="310" height="430" rx="7" fill="none" stroke="#EAE4DA" stroke-width="0.8"/>
    </svg>`
  );

export const DUA_FRAME_BACKGROUNDS: Record<'embroidery' | 'watercolor', DuaFrameSpec> = {
  embroidery: {
    id: 'embroidery',
    label: 'تأطير أرشيفي مذهب',
    imageUrl: EMBROIDERY_FRAME_SVG,
    paperHex: '#FFFFFF',
    textColor: '#1B1A17',
    mutedColor: '#6E695F',
    pillBg: 'rgba(27, 26, 23, 0.05)',
    safeInset: {
      top: '10%',
      bottom: '10%',
      left: '10%',
      right: '10%',
    },
  },
  watercolor: {
    id: 'watercolor',
    label: 'ورق حجري عاجي',
    imageUrl: WATERCOLOR_FRAME_SVG,
    paperHex: '#FCFBF8',
    textColor: '#1C1B18',
    mutedColor: '#6E695F',
    pillBg: 'rgba(28, 27, 24, 0.05)',
    safeInset: {
      top: '10%',
      bottom: '10%',
      left: '10%',
      right: '10%',
    },
  },
};

export const DEFAULT_DUA_PREFERENCES: DuaStylePreferences = {
  backgroundMode: 'alternate',
  backgroundColor: '#FFFFFF',
  selectedBackgrounds: ['color:#FFFFFF', 'frame:embroidery'],
  canvasBackgroundColor: 'auto',
  fontColor: 'auto',
  fontFamily: "'Amiri', serif",
  fontSize: 15,
  textDarkness: 0.75,
};

export interface DuaBgSwatch {
  id: string;
  label: string;
  hex: string;
}

export const DUA_BG_SWATCHES: DuaBgSwatch[] = [
  { id: 'paper', label: 'أبيض معرضي', hex: '#FFFFFF' },
  { id: 'cream', label: 'عاجي فاخر', hex: '#FAF8F4' },
  { id: 'parchment', label: 'ورق قطني', hex: '#F5F2EB' },
  { id: 'linen', label: 'كتان أرشيفي', hex: '#EFECE4' },
  { id: 'sand', label: 'رملي كلاسيكي', hex: '#E8E2D6' },
  { id: 'taupe', label: 'حجر دافئ', hex: '#DDD7CC' },
  { id: 'sage', label: 'زيتوني هادئ', hex: '#ECEFE9' },
  { id: 'slate', label: 'أردواز خفيف', hex: '#EAECEF' },
  { id: 'espresso', label: 'أوبسيديان داكن', hex: '#191816' },
  { id: 'emerald_night', label: 'أخضر ليلي عميق', hex: '#17231C' },
];

export const DUA_FONT_COLOR_SWATCHES: DuaBgSwatch[] = [
  { id: 'ink_charcoal', label: 'فحمي عميق', hex: '#1B1A17' },
  { id: 'ink_brown', label: 'جوزي داكن', hex: '#3D2E24' },
  { id: 'ink_navy', label: 'كحلي ليلي', hex: '#1B2D45' },
  { id: 'ink_forest', label: 'أخضر زمردي داكن', hex: '#193C2B' },
  { id: 'ink_burgundy', label: 'عنابي كلاسيكي', hex: '#5C1E2C' },
  { id: 'ink_gold', label: 'برونزي معتّق', hex: '#7A5E34' },
  { id: 'ink_white', label: 'عاجي فاتح', hex: '#FAF8F4' },
];

export interface DuaFontOption {
  id: string;
  label: string;
  sample: string;
  cssValue: string;
}

export const DUA_FONT_OPTIONS: DuaFontOption[] = [
  {
    id: 'amiri',
    label: 'أميري',
    sample: 'اللَّهُمَّ',
    cssValue: "'Amiri', serif",
  },
  {
    id: 'amiri_quran',
    label: 'خط المصحف',
    sample: 'رَبَّنَا',
    cssValue: "'Amiri Quran', 'Amiri', serif",
  },
  {
    id: 'noto_naskh',
    label: 'النسخ',
    sample: 'يَا حَيُّ',
    cssValue: "'Noto Naskh Arabic', serif",
  },
  {
    id: 'cairo',
    label: 'القاهرة',
    sample: 'يَا قَيُّومُ',
    cssValue: "'Cairo', sans-serif",
  },
  {
    id: 'tajawal',
    label: 'تجول',
    sample: 'يَا وَدُودُ',
    cssValue: "'Tajawal', sans-serif",
  },
  {
    id: 'alexandria',
    label: 'الإسكندرية',
    sample: 'يَا رَزَّاقُ',
    cssValue: "'Alexandria', sans-serif",
  },
  {
    id: 'reem_kufi',
    label: 'ريم كوفي',
    sample: 'سُبْحَانَكَ',
    cssValue: "'Reem Kufi', sans-serif",
  },
];

export function hexLuminance(hex: string): number {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return 1;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function hexWithOpacity(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return hex;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const safeA = Math.max(0.15, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${safeA.toFixed(2)})`;
}

/**
 * Returns crisp readable text ink matching the chosen background:
 * - On light/pastel backgrounds: exact background darkened by 70% (with minimum contrast safety).
 * - On dark backgrounds: soft luminous tint derived from the background.
 */
export function getDuaInkColors(
  bgHex: string,
  darknessRatio = 0.7
): {
  textColor: string;
  mutedColor: string;
  pillBg: string;
  isDarkBg: boolean;
} {
  const safeRatio = Math.max(0.1, Math.min(0.98, darknessRatio));
  const lum = hexLuminance(bgHex);
  if (lum < 0.45) {
    const alpha = Math.max(0.22, Math.min(1, safeRatio + 0.15));
    const mutedAlpha = Math.max(0.16, alpha * 0.74);
    return {
      textColor: `rgba(244, 244, 246, ${alpha.toFixed(2)})`,
      mutedColor: `rgba(244, 244, 246, ${mutedAlpha.toFixed(2)})`,
      pillBg: 'rgba(255, 255, 255, 0.1)',
      isDarkBg: true,
    };
  }
  const darkened = darkenHex(bgHex, safeRatio);
  return {
    textColor: darkened,
    mutedColor: `${darkened}BF`,
    pillBg: 'rgba(0, 0, 0, 0.055)',
    isDarkBg: false,
  };
}

export function getEffectiveSelectedBackgrounds(prefs: DuaStylePreferences): string[] {
  if (Array.isArray(prefs.selectedBackgrounds) && prefs.selectedBackgrounds.length > 0) {
    return prefs.selectedBackgrounds;
  }
  const mode = prefs.backgroundMode || 'alternate';
  if (mode === 'embroidery') return ['frame:embroidery'];
  if (mode === 'watercolor') return ['frame:watercolor'];
  if (mode === 'color') return [`color:${prefs.backgroundColor || '#FFFFFF'}`];
  return ['frame:embroidery', 'frame:watercolor'];
}

export function resolveDuaCardSurface(
  prefs: DuaStylePreferences,
  variantIndex: number = 0,
  overrideFrame?: 'embroidery' | 'watercolor',
  overrideBgToken?: string
): {
  frame: DuaFrameSpec | null;
  customImageUrl?: string;
  backgroundColor: string;
  textColor: string;
  mutedColor: string;
  pillBg: string;
  isDarkBg: boolean;
} {
  const ratio = typeof prefs.textDarkness === 'number' ? prefs.textDarkness : 0.7;
  const customFontColor =
    prefs.fontColor && prefs.fontColor !== 'auto' ? prefs.fontColor : undefined;

  const applyCustomFontColor = (
    ink: { textColor: string; mutedColor: string; pillBg: string; isDarkBg: boolean }
  ) => {
    if (!customFontColor) return ink;
    const opacity = ratio >= 0.7 ? 1 : Math.max(0.25, ratio / 0.7);
    return {
      ...ink,
      textColor: opacity >= 0.99 ? customFontColor : hexWithOpacity(customFontColor, opacity),
      mutedColor: hexWithOpacity(customFontColor, Math.max(0.45, opacity * 0.76)),
    };
  };

  let token = overrideBgToken;
  if (!token) {
    if (overrideFrame) {
      token = `frame:${overrideFrame}`;
    } else {
      const list = getEffectiveSelectedBackgrounds(prefs);
      token = list[Math.abs(variantIndex) % list.length];
    }
  }

  if (token === 'frame:embroidery' || token === 'frame:watercolor') {
    const frameKey = token === 'frame:embroidery' ? 'embroidery' : 'watercolor';
    const frame = DUA_FRAME_BACKGROUNDS[frameKey];
    const ink = applyCustomFontColor(getDuaInkColors(frame.paperHex, ratio));
    return {
      frame,
      backgroundColor: frame.paperHex,
      textColor: ink.textColor,
      mutedColor: ink.mutedColor,
      pillBg: frame.pillBg,
      isDarkBg: false,
    };
  }

  if (token.startsWith('image:')) {
    const url = token.slice('image:'.length);
    const ink = applyCustomFontColor(getDuaInkColors('#FFFFFF', ratio));
    return {
      frame: null,
      customImageUrl: url,
      backgroundColor: '#FFFFFF',
      textColor: ink.textColor,
      mutedColor: ink.mutedColor,
      pillBg: 'rgba(255, 255, 255, 0.7)',
      isDarkBg: false,
    };
  }

  const hex = token.startsWith('color:') ? token.slice('color:'.length) : prefs.backgroundColor;
  const ink = applyCustomFontColor(getDuaInkColors(hex, ratio));
  return {
    frame: null,
    backgroundColor: hex,
    textColor: ink.textColor,
    mutedColor: ink.mutedColor,
    pillBg: ink.pillBg,
    isDarkBg: ink.isDarkBg,
  };
}

export const PDF_DUAS: CustomDuaItem[] = [];

