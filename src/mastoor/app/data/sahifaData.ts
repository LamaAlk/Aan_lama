import type {
  CoverMaterial,
  DailyTimeBlock,
  DeskWoodTone,
  JournalLayoutType,
  JournalLeatherSkin,
  JournalSizeCode,
  PaperFolioState,
  PaperPattern,
  PlanAccentColor,
  SahifaBook,
  SahifaState,
  WallCardColor,
  WaraqFlowMode,
  WaraqFlowState,
  WaraqPaperTrack,
  WaraqQuranGroupUnit,
  WaraqQuranTaskUnit,
} from '../types/sahifa';
import { createStarterEphemeraItems } from './ephemeraCatalog';

export const COVER_MATERIAL_HEX: Record<
  CoverMaterial,
  { base: string; spine: string; foil: string; text: string; roughness: number }
> = {
  fawn: { base: '#C7AD8B', spine: '#A68A64', foil: '#5E462A', text: '#2D2114', roughness: 0.78 },
  leather: { base: '#7A4B2E', spine: '#5A341D', foil: '#D9B675', text: '#FAF3EA', roughness: 0.56 },
  obsidian: { base: '#252421', spine: '#171614', foil: '#D5B26B', text: '#EFECE4', roughness: 0.64 },
  damask: { base: '#1E4E38', spine: '#133626', foil: '#D8B56C', text: '#F3EFE6', roughness: 0.68 },
  rose: { base: '#B58985', spine: '#956A66', foil: '#4E2F2C', text: '#2B1B1A', roughness: 0.76 },
  linen: { base: '#E2DCCE', spine: '#CBC2B0', foil: '#6E5A3E', text: '#2A2620', roughness: 0.88 },
};

export const PLAN_ACCENT_HEX: Record<PlanAccentColor, string> = {
  emerald: '#1E5631',
  amber: '#9A6B2F',
  terracotta: '#964B32',
  slate: '#3D5266',
  plum: '#6A456B',
  teal: '#266368',
};

export const WALL_CARD_PALETTE: Record<
  WallCardColor,
  { label: string; bg: string; border: string; ink: string; accent: string }
> = {
  cream: { label: 'ورق كريمي', bg: '#FBF7EE', border: '#E2D8C3', ink: '#25211B', accent: '#1E5631' },
  sage: { label: 'أخضر هادئ', bg: '#EAF1EB', border: '#C7D8CA', ink: '#1B2D21', accent: '#1E5631' },
  sand: { label: 'رملي دافئ', bg: '#F4EBD9', border: '#DFCEAF', ink: '#322618', accent: '#9A6B2F' },
  blush: { label: 'وردي خافت', bg: '#F5EAE8', border: '#DFC7C3', ink: '#33201E', accent: '#964B32' },
  lavender: { label: 'خزامى', bg: '#E6D6EA', border: '#CBAED2', ink: '#2B1D30', accent: '#7B3E8C' },
  sky: { label: 'سماوي', bg: '#DFEEF8', border: '#B7D4E8', ink: '#192A38', accent: '#2D6B94' },
};

export const DESK_WOOD_PALETTE: Record<
  DeskWoodTone,
  { label: string; base: string; grainDark: string; grainLight: string; edge: string }
> = {
  oak: {
    label: 'صنوبر عسلي',
    base: '#D9BC94',
    grainDark: '#9A7248',
    grainLight: '#EDD8B8',
    edge: '#8C643C',
  },
  walnut: {
    label: 'جوز دافئ',
    base: '#6E4A30',
    grainDark: '#472B18',
    grainLight: '#8E6444',
    edge: '#422817',
  },
  ash: {
    label: 'خشب فاتح',
    base: '#E2D4BE',
    grainDark: '#BA9F7B',
    grainLight: '#F1E8D8',
    edge: '#A98E6B',
  },
};

export const COVER_MATERIALS: Record<
  CoverMaterial,
  { label: string; bg: string; spine: string; text: string; border: string }
> = {
  fawn: {
    label: 'غزال',
    bg: 'bg-[#C7AD8B]',
    spine: 'bg-[#A68A64]',
    text: 'text-[#2D2114]',
    border: 'border-[#B29570]',
  },
  leather: {
    label: 'بقري',
    bg: 'bg-[#7A4B2E]',
    spine: 'bg-[#5B351E]',
    text: 'text-[#FAF3EA]',
    border: 'border-[#653C23]',
  },
  obsidian: {
    label: 'داكن',
    bg: 'bg-[#262522]',
    spine: 'bg-[#171614]',
    text: 'text-[#EFECE4]',
    border: 'border-[#3A3833]',
  },
  damask: {
    label: 'دمشقي',
    bg: 'bg-[#214E3A]',
    spine: 'bg-[#163829]',
    text: 'text-[#F3EFE6]',
    border: 'border-[#2D624A]',
  },
  rose: {
    label: 'وردي',
    bg: 'bg-[#B78B87]',
    spine: 'bg-[#996D69]',
    text: 'text-[#2B1B1A]',
    border: 'border-[#A37672]',
  },
  linen: {
    label: 'كتان',
    bg: 'bg-[#E3DDD0]',
    spine: 'bg-[#CFC6B4]',
    text: 'text-[#2A2620]',
    border: 'border-[#D1C8B7]',
  },
};

export const PAPER_PATTERNS: Record<PaperPattern, { label: string; className: string }> = {
  ruled: { label: 'مسطّر', className: 'paper-ruled' },
  dotted: { label: 'منقّط', className: 'paper-dotted' },
  grid: { label: 'مربع', className: 'paper-grid' },
  parchment: { label: 'رقّ', className: 'paper-parchment' },
  blank: { label: 'سادة', className: '' },
};

export const PLAN_ACCENT_COLORS: Record<
  PlanAccentColor,
  { label: string; bar: string; soft: string; text: string; dot: string }
> = {
  emerald: {
    label: 'زمردي',
    bar: 'bg-[#1E5631] text-white dark:bg-[#4F9D6F] dark:text-[#0F1611]',
    soft: 'bg-[#1E5631]/12 text-[#1E5631] dark:bg-[#4F9D6F]/18 dark:text-[#96DDB2]',
    text: 'text-[#1E5631] dark:text-[#78C79B]',
    dot: 'bg-[#1E5631] dark:bg-[#52A677]',
  },
  amber: {
    label: 'عنبر',
    bar: 'bg-[#9A6B2F] text-white dark:bg-[#CCA05D] dark:text-[#18130B]',
    soft: 'bg-[#9A6B2F]/14 text-[#7D5521] dark:bg-[#CCA05D]/18 dark:text-[#E5C48D]',
    text: 'text-[#8B6027] dark:text-[#D8B276]',
    dot: 'bg-[#9A6B2F] dark:bg-[#CCA05D]',
  },
  terracotta: {
    label: 'طيني',
    bar: 'bg-[#964B32] text-white dark:bg-[#CF7D61] dark:text-[#1A100D]',
    soft: 'bg-[#964B32]/14 text-[#803D27] dark:bg-[#CF7D61]/18 dark:text-[#E8A992]',
    text: 'text-[#964B32] dark:text-[#DF967D]',
    dot: 'bg-[#964B32] dark:bg-[#CF7D61]',
  },
  slate: {
    label: 'رمادي أزرق',
    bar: 'bg-[#3D5266] text-white dark:bg-[#7A9BB8] dark:text-[#0E1419]',
    soft: 'bg-[#3D5266]/14 text-[#304254] dark:bg-[#7A9BB8]/18 dark:text-[#ACC5DC]',
    text: 'text-[#3D5266] dark:text-[#8FB0CD]',
    dot: 'bg-[#3D5266] dark:bg-[#7A9BB8]',
  },
  plum: {
    label: 'برقوقي',
    bar: 'bg-[#6A456B] text-white dark:bg-[#A981AB] dark:text-[#181018]',
    soft: 'bg-[#6A456B]/14 text-[#59385A] dark:bg-[#A981AB]/18 dark:text-[#CEB1CF]',
    text: 'text-[#6A456B] dark:text-[#BA94BC]',
    dot: 'bg-[#6A456B] dark:bg-[#A981AB]',
  },
  teal: {
    label: 'فيروزي داكن',
    bar: 'bg-[#266368] text-white dark:bg-[#5DA7AD] dark:text-[#0C1718]',
    soft: 'bg-[#266368]/14 text-[#1E5054] dark:bg-[#5DA7AD]/18 dark:text-[#98D2D6]',
    text: 'text-[#266368] dark:text-[#7AC0C5]',
    dot: 'bg-[#266368] dark:bg-[#5DA7AD]',
  },
};

export interface PresetStickerDef {
  key: string;
  label: string;
  svg: string;
}

// Bespoke tactile editorial SVG planner stamps & stickers (zero emojis, museum-grade ink/gold/sage aesthetic)
export const PRESET_STICKERS: PresetStickerDef[] = [
  {
    key: 'crescent',
    label: 'هلال',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="40" r="34" fill="#F4EDE0" stroke="#C5A572" stroke-width="2"/><path d="M46 21C35.5 23.2 28 32.5 28 43.2C28 54.8 37.4 64 49 64C53.2 64 57.1 62.7 60.3 60.5C50.7 60.8 42.8 53.2 42.8 43.5C42.8 34.4 49.4 26.8 58 25.4C54.5 22.4 50.5 20.6 46 21Z" fill="#1E5631"/><circle cx="52" cy="31" r="2.6" fill="#C5A572"/></svg>`,
  },
  {
    key: 'star_seal',
    label: 'ختم إنجاز',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M40 7L49 20L65 18L63 34L75 44L63 54L65 70L49 68L40 77L31 68L15 70L17 54L5 44L17 34L15 18L31 20L40 7Z" fill="#E8DFCE" stroke="#8B6F47" stroke-width="2"/><path d="M29 43L36.5 50.5L52 34" stroke="#1E5631" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    key: 'olive_branch',
    label: 'غصن سكينة',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 64C30 48 44 34 62 18" stroke="#6E5A3E" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="34" cy="42" rx="10" ry="5" transform="rotate(-35 34 42)" fill="#4F8A64"/><ellipse cx="47" cy="48" rx="10" ry="5" transform="rotate(20 47 48)" fill="#2D6A45"/><ellipse cx="49" cy="27" rx="9" ry="4.5" transform="rotate(-40 49 27)" fill="#6FA582"/><ellipse cx="60" cy="34" rx="8" ry="4" transform="rotate(15 60 34)" fill="#4F8A64"/></svg>`,
  },
  {
    key: 'coffee_cup',
    label: 'جلسة تركيز',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="18" y="32" width="36" height="28" rx="8" fill="#8B5A3C" stroke="#5E3A24" stroke-width="2"/><path d="M54 38H59C62.5 38 65 40.5 65 44C65 47.5 62.5 50 59 50H54" stroke="#5E3A24" stroke-width="3" stroke-linecap="round"/><path d="M28 24C28 20 32 19 32 15M39 24C39 20 43 19 43 15" stroke="#B59268" stroke-width="2.5" stroke-linecap="round"/><line x1="14" y1="64" x2="60" y2="64" stroke="#5E3A24" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  },
  {
    key: 'book_mark',
    label: 'قراءة وورد',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M16 20C26 20 34 23 40 28C46 23 54 20 64 20V58C54 58 46 61 40 66C34 61 26 58 16 58V20Z" fill="#FAF6EE" stroke="#1E5631" stroke-width="2.5" stroke-linejoin="round"/><line x1="40" y1="28" x2="40" y2="66" stroke="#1E5631" stroke-width="2"/><path d="M50 21V39L54.5 35.5L59 39V21" fill="#C5A572"/></svg>`,
  },
  {
    key: 'sun_morning',
    label: 'إشراقة',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="40" r="15" fill="#D8A754" stroke="#A67628" stroke-width="2"/><path d="M40 12V19M40 61V68M12 40H19M61 40H68M20 20L25 25M55 55L60 60M60 20L55 25M25 55L20 60" stroke="#C5913D" stroke-width="2.8" stroke-linecap="round"/></svg>`,
  },
  {
    key: 'washi_note',
    label: 'شريط ملاحظة',
    svg: `<svg viewBox="0 0 110 44" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6L104 4L100 38L4 40L6 6Z" fill="#E8D8B9" fill-opacity="0.92" stroke="#C4AC82" stroke-width="1.5"/><line x1="20" y1="18" x2="88" y2="17" stroke="#8C734B" stroke-width="1.5" stroke-dasharray="4 4"/><line x1="20" y1="27" x2="72" y2="26.5" stroke="#8C734B" stroke-width="1.5" stroke-dasharray="4 4"/></svg>`,
  },
  {
    key: 'heart_warm',
    label: 'امتنان',
    svg: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M40 64C40 64 16 49 16 32C16 23.5 22.5 18 29.5 18C34.4 18 38.2 20.8 40 24.5C41.8 20.8 45.6 18 50.5 18C57.5 18 64 23.5 64 32C64 49 40 64 40 64Z" fill="#C27B74" stroke="#8E4E48" stroke-width="2"/></svg>`,
  },
];

export const CITIES_PRAYER_HOURS: Record<
  string,
  { fajr: number; dhuhr: number; asr: number; maghrib: number; isha: number }
> = {
  الرياض: { fajr: 5, dhuhr: 12, asr: 15.25, maghrib: 17.5, isha: 19 },
  مكة: { fajr: 5.5, dhuhr: 12.5, asr: 15.75, maghrib: 18, isha: 19.5 },
  المدينة: { fajr: 5.5, dhuhr: 12.5, asr: 15.75, maghrib: 18, isha: 19.5 },
  جدة: { fajr: 5.5, dhuhr: 12.5, asr: 15.75, maghrib: 18, isha: 19.5 },
  الدمام: { fajr: 4.75, dhuhr: 11.75, asr: 15, maghrib: 17.25, isha: 18.75 },
  القاهرة: { fajr: 5.25, dhuhr: 12, asr: 15, maghrib: 17.25, isha: 18.75 },
};

export function getTodayIso(): string {
  const now = new Date();
  return dateToIso(now);
}

export function dateToIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isoToDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysIso(iso: string, delta: number): string {
  const dt = isoToDate(iso);
  dt.setDate(dt.getDate() + delta);
  return dateToIso(dt);
}

export function diffDaysIso(startIso: string, targetIso: string): number {
  const a = isoToDate(startIso);
  const b = isoToDate(targetIso);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function formatSahifaDate(date: Date = new Date()): {
  hijri: string;
  gregorian: string;
  weekday: string;
  iso: string;
  monthKey: string;
} {
  const iso = dateToIso(date);
  let hijri = '';
  try {
    hijri = date.toLocaleDateString('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    hijri = date.toLocaleDateString('ar-SA', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  const gregorian = date.toLocaleDateString('ar-SA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const weekday = date.toLocaleDateString('ar-SA', { weekday: 'long' });
  return { hijri, gregorian, weekday, iso, monthKey: iso.slice(0, 7) };
}

export function formatHourAr(hourDecimal: number): string {
  const h = Math.floor(hourDecimal) % 24;
  const m = Math.round((hourDecimal - Math.floor(hourDecimal)) * 60);
  const period = h < 12 ? 'ص' : 'م';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function buildDefaultDailyBlocks(city: string): DailyTimeBlock[] {
  const p = CITIES_PRAYER_HOURS[city] || CITIES_PRAYER_HOURS['الرياض'];
  return [
    { id: 'blk_fajr', title: 'صلاة الفجر وأذكار الصباح', startHour: p.fajr, durationHours: 0.75, kind: 'prayer' },
    { id: 'blk_work_am', title: 'العمل الصباحي', startHour: 8.5, durationHours: 3.5, kind: 'busy' },
    { id: 'blk_dhuhr', title: 'صلاة الظهر', startHour: p.dhuhr, durationHours: 0.5, kind: 'prayer' },
    { id: 'blk_avail_1', title: 'فترة متاحة للتوثيق والقراءة', startHour: 13.5, durationHours: 1.5, kind: 'available' },
    { id: 'blk_asr', title: 'صلاة العصر وأذكار المساء', startHour: p.asr, durationHours: 0.75, kind: 'prayer' },
    { id: 'blk_maghrib', title: 'صلاة المغرب', startHour: p.maghrib, durationHours: 0.5, kind: 'prayer' },
    { id: 'blk_isha', title: 'صلاة العشاء والوتر', startHour: p.isha, durationHours: 0.75, kind: 'prayer' },
    { id: 'blk_avail_2', title: 'جلسة مسائية هادئة للدفتر', startHour: 20.5, durationHours: 1.5, kind: 'available' },
  ];
}

export const MAX_DESK_BOOKS = 3;

export interface BookPresetTemplate {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  skin: JournalLeatherSkin;
  layout: JournalLayoutType;
  size: JournalSizeCode;
  coverMat: CoverMaterial;
  accent: PlanAccentColor;
  swatch: string;
  trimSwatch: string;
  featured?: boolean;
}

export const BOOK_PRESET_TEMPLATES: BookPresetTemplate[] = [
  {
    id: 'tpl_traveler_pen',
    name: 'دفتر الرحّالة المعتّق',
    tagline: 'جلد معتّق مخدوش · حبل مطاطي · قلم نحاسي وأوراق جانبية',
    badge: 'قلم وحبل',
    skin: 'traveler_distressed_pen',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'leather',
    accent: 'amber',
    swatch: '#462C20',
    trimSwatch: '#C8A35F',
    featured: true,
  },
  {
    id: 'tpl_laced_flap_pen',
    name: 'دفتر الغلاف الملتف والقلم الذهبي',
    tagline: 'لسان غلاف ملتف · غرز كعب عمودية · حزام مزدوج وقلم ذهبي',
    badge: 'غرز وقلم',
    skin: 'wrap_flap_laced_pen',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'leather',
    accent: 'amber',
    swatch: '#5B3E2E',
    trimSwatch: '#D4B05E',
    featured: true,
  },
  {
    id: 'tpl_deckle_grimoire',
    name: 'دفتر الورق المعتّق اليدوي',
    tagline: 'جلد خام طبيعي · ورق بحواف يدوية معتّقة · حزام جلدي معقود',
    badge: 'حواف يدوية',
    skin: 'deckle_grimoire_strap',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'leather',
    accent: 'terracotta',
    swatch: '#523728',
    trimSwatch: '#C69F6E',
    featured: true,
  },
  {
    id: 'tpl_buffalo_crisscross',
    name: 'دفتر جلد الجاموس بالخياطة المتقاطعة',
    tagline: 'خياطة كعب متقاطعة X · غلاف ملتف · ربطة جلدية طبيعية',
    badge: 'خياطة X',
    skin: 'crisscross_buffalo_wrap',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'fawn',
    accent: 'terracotta',
    swatch: '#6B4229',
    trimSwatch: '#A56C43',
    featured: true,
  },
  {
    id: 'tpl_espresso_charms',
    name: 'دفتر الإسبريسو بالتعليقات',
    tagline: 'جلد إسبريسو · حزام وخيط وردي · تعليقات كريستال وذهب',
    badge: 'تعليقات',
    skin: 'espresso_ribbon_charms',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'obsidian',
    accent: 'amber',
    swatch: '#261A16',
    trimSwatch: '#D5B3BD',
    featured: true,
  },
  {
    id: 'tpl_burgundy_pearls',
    name: 'دفتر التمساح القرمزي واللؤلؤ',
    tagline: 'تمساح قرمزي · حلقات ذهبية · أربع تعليقات لؤلؤ وذهب',
    badge: 'لؤلؤ',
    skin: 'croc_burgundy_pearls',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'rose',
    accent: 'plum',
    swatch: '#6A1224',
    trimSwatch: '#E8D9BE',
    featured: true,
  },
  {
    id: 'tpl_croc_oxblood',
    name: 'دفتر التمساح العنابي',
    tagline: 'جلد تمساح عنابي فاخر مع لسان تغليف طويل',
    badge: 'تمساح',
    skin: 'croc_oxblood',
    layout: 'trifold_wrap',
    size: 'A4',
    coverMat: 'rose',
    accent: 'plum',
    swatch: '#581820',
    trimSwatch: '#9E6254',
  },
  {
    id: 'tpl_croc_forest',
    name: 'دفتر التمساح الزمردي',
    tagline: 'جلد تمساح أخضر زمردي بخيط ذهبي وحبل مطاطي',
    badge: 'زمردي',
    skin: 'croc_forest',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'damask',
    accent: 'emerald',
    swatch: '#1F4533',
    trimSwatch: '#B99A54',
  },
  {
    id: 'tpl_hornback_cognac',
    name: 'دفتر الكونياك البارز',
    tagline: 'جلد كونياك دافئ بنقش بارز ولسان إغلاق جانبي',
    badge: 'كونياك',
    skin: 'hornback_cognac',
    layout: 'tab_buckle',
    size: 'A4',
    coverMat: 'fawn',
    accent: 'terracotta',
    swatch: '#7A4223',
    trimSwatch: '#3C1E0E',
  },
  {
    id: 'tpl_espresso_supple',
    name: 'دفتر الإسبريسو الناعم',
    tagline: 'جلد ناعم بلون القهوة مع حبل ذهبي مطاطي',
    badge: 'كلاسيكي',
    skin: 'espresso_supple',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'leather',
    accent: 'amber',
    swatch: '#3C251C',
    trimSwatch: '#D4B26A',
  },
  {
    id: 'tpl_obsidian_wrinkled',
    name: 'دفتر الأسود المطفي',
    tagline: 'جلد أسود فاخر بنسيج طبيعي هادئ',
    badge: 'داكن',
    skin: 'obsidian_wrinkled',
    layout: 'trifold_wrap',
    size: 'A4',
    coverMat: 'obsidian',
    accent: 'slate',
    swatch: '#282624',
    trimSwatch: '#C9AA66',
  },
  {
    id: 'tpl_pony_cowhide',
    name: 'دفتر الفرو البقري',
    tagline: 'فرو طبيعي بني وكريمي بحبل جلدي داكن',
    badge: 'فرو',
    skin: 'pony_cowhide',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'leather',
    accent: 'amber',
    swatch: '#7B4E2D',
    trimSwatch: '#EFE6D8',
  },
  {
    id: 'tpl_pony_zebra',
    name: 'دفتر فرو الزيبرا',
    tagline: 'فرو مخطط أبيض وفحمي بلمسة عصرية',
    badge: 'فرو',
    skin: 'pony_zebra',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'obsidian',
    accent: 'slate',
    swatch: '#D6CFC0',
    trimSwatch: '#1F1D1B',
  },
  {
    id: 'tpl_pony_dalmatian',
    name: 'دفتر الفرو المنقط',
    tagline: 'فرو عاجي منقط بالأسود بتصميم أنيق',
    badge: 'فرو',
    skin: 'pony_dalmatian',
    layout: 'band_wrap',
    size: 'A4',
    coverMat: 'linen',
    accent: 'terracotta',
    swatch: '#EFEAE0',
    trimSwatch: '#242220',
  },
  {
    id: 'tpl_croc_cowhide_split',
    name: 'دفتر التمساح والفرو المزدوج',
    tagline: 'دمج بين جلد التمساح ولسان الفرو البقري',
    badge: 'مزدوج',
    skin: 'croc_cowhide_split',
    layout: 'trifold_wrap',
    size: 'A4',
    coverMat: 'leather',
    accent: 'amber',
    swatch: '#4B281B',
    trimSwatch: '#D5C7B2',
  },
];

export function createInitialSahifaState(): SahifaState {
  const today = getTodayIso();
  const monthStart = `${today.slice(0, 7)}-01`;
  const twoDaysAgo = addDaysIso(today, -2);
  const fiveDaysAgo = addDaysIso(today, -5);

  const starterBooks: SahifaBook[] = [
    {
      id: 'book_khatma',
      name: 'دفتر الختمة الشهرية',
      subtitle: 'جزء يومياً بسكينة وتدبّر',
      startDate: monthStart,
      durationDays: 30,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'damask',
      paperPattern: 'parchment',
      accentColor: 'emerald',
      hashtags: ['#ختمة', '#تلاوة', '#تدبر'],
      activeOnCalendar: true,
      tasks: [
        { id: 'tk_1', title: 'قراءة الورد اليومي (٢٠ صفحة)', taskType: 'khatma', dailyTarget: '٢٠ ص' },
        { id: 'tk_2', title: 'تدوين آية استوقفتني اليوم', taskType: 'task', dailyTarget: 'آية واحدة' },
        { id: 'tk_3', title: 'مراجعة سورة الملك قبل النوم', taskType: 'surah', dailyTarget: 'سورة الملك' },
      ],
      pages: {
        1: {
          dayIndex: 1,
          dateIso: monthStart,
          note: 'بداية مباركة للختمة هذا الشهر — التركيز على القراءة الهادئة بعد صلاة الفجر.',
          completedTaskIds: ['tk_1', 'tk_2'],
        },
      },
    },
    {
      id: 'book_studio',
      name: 'استوديو التصميم',
      subtitle: 'من الفكرة إلى الأثر',
      startDate: fiveDaysAgo,
      durationDays: 14,
      dailyHours: 3,
      recurrence: 'daily',
      coverMaterial: 'fawn',
      paperPattern: 'dotted',
      accentColor: 'amber',
      hashtags: ['#توثيق', '#تصميم', '#مشروع'],
      activeOnCalendar: true,
      tasks: [
        { id: 'st_1', title: 'توثيق وإنجاز يومي', taskType: 'task', dailyTarget: '٣ ساعات' },
        { id: 'st_2', title: 'مراجعة المسودة وتنسيق التفاصيل', taskType: 'task', dailyTarget: 'مراجعة' },
      ],
      pages: {
        1: {
          dayIndex: 1,
          dateIso: fiveDaysAgo,
          note: 'رسم الهيكل الأولي وتحديد لوحة الألوان الهادئة وتوزيع المساحات.',
          completedTaskIds: ['st_1'],
        },
      },
    },
    {
      id: 'book_tahsin',
      name: 'دفتر التحصين والأوراد',
      subtitle: 'أذكار الصباح والمساء والاستغفار',
      startDate: twoDaysAgo,
      durationDays: 21,
      dailyHours: 0.5,
      recurrence: 'daily',
      coverMaterial: 'linen',
      paperPattern: 'ruled',
      accentColor: 'teal',
      hashtags: ['#تحصين', '#أذكار', '#سكينة'],
      activeOnCalendar: true,
      tasks: [
        { id: 'th_1', title: 'أذكار الصباح كاملة', taskType: 'habit', dailyTarget: 'بعد الفجر' },
        { id: 'th_2', title: 'أذكار المساء كاملة', taskType: 'habit', dailyTarget: 'بعد العصر' },
        { id: 'th_3', title: 'ورد الاستغفار (١٠٠ مرة)', taskType: 'habit', dailyTarget: '١٠٠' },
      ],
      pages: {},
    },
    {
      id: 'book_cowhide',
      name: 'دفتر الفرو البقري',
      subtitle: 'A6 · ١٠٠ ورقة قطنية',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'leather',
      paperPattern: 'ruled',
      accentColor: 'amber',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'pony_cowhide',
      sheetCount: 100,
      hashtags: ['#تأملات', '#فرو'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_zebra',
      name: 'دفتر الزيبرا',
      subtitle: 'A6 · ١٠٠ ورقة قطنية',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'obsidian',
      paperPattern: 'ruled',
      accentColor: 'slate',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'pony_zebra',
      sheetCount: 100,
      hashtags: ['#أفكار', '#ملاحظات'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_dalmatian',
      name: 'دفتر الفرو المنقط',
      subtitle: 'A6 · ١٠٠ ورقة قطنية',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'linen',
      paperPattern: 'ruled',
      accentColor: 'terracotta',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'pony_dalmatian',
      sheetCount: 100,
      hashtags: ['#يوميات', '#مسودات'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_espresso_charms',
      name: 'دفتر الإسبريسو بالتعليقات',
      subtitle: 'A6 · ١٠٠ ورقة قطنية · حزام جلدي وتعليقات ذهبية',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'obsidian',
      paperPattern: 'ruled',
      accentColor: 'amber',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'espresso_ribbon_charms',
      sheetCount: 100,
      hashtags: ['#إسبريسو', '#تعليقات', '#مذكرات'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_burgundy_pearls',
      name: 'دفتر التمساح القرمزي واللؤلؤ',
      subtitle: 'A6 · ١٠٠ ورقة قطنية · حلقات ذهبية ولؤلؤ',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'rose',
      paperPattern: 'ruled',
      accentColor: 'plum',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'croc_burgundy_pearls',
      sheetCount: 100,
      hashtags: ['#قرمزي', '#لؤلؤ', '#تمساح'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_traveler_pen',
      name: 'دفتر الرحّالة المعتّق',
      subtitle: 'A6 · ١٠٠ ورقة · جلد معتّق وحامل قلم نحاسي',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'leather',
      paperPattern: 'ruled',
      accentColor: 'amber',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'traveler_distressed_pen',
      sheetCount: 100,
      hashtags: ['#رحالة', '#معتق', '#قلم'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_laced_flap_pen',
      name: 'دفتر الغلاف الملتف والقلم الذهبي',
      subtitle: 'A6 · ١٠٠ ورقة · غرز كعب جلدية وقلم ذهبي',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'leather',
      paperPattern: 'ruled',
      accentColor: 'amber',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'wrap_flap_laced_pen',
      sheetCount: 100,
      hashtags: ['#غلاف_ملتف', '#غرز', '#قلم_ذهبي'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_deckle_grimoire',
      name: 'دفتر الورق المعتّق اليدوي',
      subtitle: 'A6 · ١٠٠ ورقة · حواف ورق يدوية وحزام معقود',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'leather',
      paperPattern: 'parchment',
      accentColor: 'terracotta',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'deckle_grimoire_strap',
      sheetCount: 100,
      hashtags: ['#ورق_يدوي', '#معتق', '#جلد'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
    {
      id: 'book_buffalo_crisscross',
      name: 'دفتر جلد الجاموس بالخياطة المتقاطعة',
      subtitle: 'A6 · ١٠٠ ورقة · خياطة متقاطعة X وغلاف ملتف',
      startDate: today,
      durationDays: 100,
      dailyHours: 1,
      recurrence: 'daily',
      coverMaterial: 'fawn',
      paperPattern: 'ruled',
      accentColor: 'terracotta',
      journalLayout: 'band_wrap',
      journalSize: 'A4',
      leatherSkin: 'crisscross_buffalo_wrap',
      sheetCount: 100,
      hashtags: ['#جاموس', '#خياطة_يدوية', '#مذكرات'],
      activeOnCalendar: false,
      tasks: [],
      pages: {},
    },
  ];

  return {
    books: starterBooks,
    deskBookIds: ['book_traveler_pen', 'book_laced_flap_pen', 'book_deckle_grimoire'],
    stickers: [
      {
        id: 'stk_init_1',
        stickerKey: 'olive_branch',
        label: 'غصن سكينة',
        monthKey: today.slice(0, 7),
        xPct: 3,
        yPct: 4,
        sizePx: 64,
        rotationDeg: -8,
        locked: false,
      },
    ],
    customStickerLibrary: [],
    ephemeraItems: createStarterEphemeraItems(),
    dayNotes: {
      [today]: {
        dateIso: today,
        text: 'يوم هادئ للإنجاز والتوثيق في الصحيفة.',
        completedBlocks: ['blk_fajr'],
        tahsinMorning: true,
        tahsinEvening: false,
      },
    },
    dailyBlocks: {},
    wallCards: [
      {
        id: 'card_niyyah',
        title: 'نية الشهر',
        body: 'الإتقان في القليل الدائم، والسكينة في بداية كل صباح مع ورد التلاوة.',
        color: 'cream',
        x: 0.56,
        y: 0.34,
        rotation: 0.04,
        pinColor: 'emerald',
      },
      {
        id: 'card_focus',
        title: 'أولوية الأسبوع',
        body: 'إنهاء مسودة الاستوديو وتوثيق ٧ أيام متتالية في دفتر الختمة.',
        color: 'sand',
        x: -0.02,
        y: 0.24,
        rotation: -0.03,
        pinColor: 'brass',
      },
      {
        id: 'card_quote',
        title: 'تأمل',
        body: 'ما كُتب بيدٍ هادئة بقي أثره في القلب طويلاً.',
        color: 'sage',
        x: -0.58,
        y: 0.32,
        rotation: 0.05,
        pinColor: 'crimson',
      },
      {
        id: 'card_reminder',
        title: 'مراجعة المساء',
        body: 'أذكار المساء · سورة الملك · تدوين نعمة واحدة قبل النوم.',
        color: 'blush',
        x: 0.28,
        y: -0.34,
        rotation: -0.04,
        pinColor: 'obsidian',
      },
    ],
    wallThreads: [
      {
        id: 'thr_1',
        fromCardId: 'card_niyyah',
        toCardId: 'card_focus',
        color: '#9F3A32',
      },
      {
        id: 'thr_2',
        fromCardId: 'card_focus',
        toCardId: 'card_quote',
        color: '#B68942',
      },
      {
        id: 'thr_3',
        fromCardId: 'card_focus',
        toCardId: 'card_reminder',
        color: '#2B6244',
      },
    ],
    paperFolio: createDefaultPaperFolioState(),
    waraqFlow: createDefaultWaraqFlowState(),
    preferences: {
      theme: 'dark',
      calendarPaper: 'dotted',
      fontSize: 'md',
      city: 'الرياض',
      showStickers: true,
      showPrayerBlocks: true,
      lightingPreset: 'noir',
      renderQuality: 'high',
      deskWoodTone: 'walnut',
      lampOn: true,
      magneticSnapEnabled: true,
      activeBoardPage: 1,
    },
  };
}

export function createDefaultPaperFolioState(): PaperFolioState {
  return {
    activeSectionId: 'sec_11',
    sections: [
      {
        id: 'sec_11',
        tabLabel: 'القسم ١١',
        sectionCode: 'SECTION 11',
        verticalTitle: 'ملاحظات من الأعلى',
        footerText: 'ملف الورق · صحيفة رقيم',
        leftBackingColor: '#E6EBC8',
        rightBackingColor: '#52B467',
      },
      {
        id: 'sec_12',
        tabLabel: 'القسم ١٢',
        sectionCode: 'SECTION 12',
        verticalTitle: 'مسودات القراءة',
        footerText: 'ملف الورق · صحيفة رقيم',
        leftBackingColor: '#EAE6D3',
        rightBackingColor: '#4A9C7D',
      },
      {
        id: 'sec_13',
        tabLabel: 'القسم ١٣',
        sectionCode: 'SECTION 13',
        verticalTitle: 'قصاصات سريعة',
        footerText: 'ملف الورق · صحيفة رقيم',
        leftBackingColor: '#E7E9D7',
        rightBackingColor: '#679F5B',
      },
    ],
    sheets: [
      {
        id: 'folio_ruled_left',
        sectionId: 'sec_11',
        variant: 'ruled_white',
        clip: 'paperclip',
        xPct: -0.2,
        yPct: -1.6,
        wPct: 38.6,
        hPct: 79.0,
        zIndex: 10,
        body: `«إذا أتقنت البداية الهادئة هنا، أتقنتها في كل مكان.» هذه القاعدة تصدق حين يتصل الأمر بمن يداوم على الورق يوماً بعد يوم.\n\nلكن حين يتعلق الأمر بفكرة جديدة تراودك، فإن الفكرة الحقيقية تحتاج مكاناً يجمع الشوارد ويجعلها قابلة للتشكّل. المكان المليء بالصبر والانضباط يفتح آفاقاً لا تظهر في العجلة.\n\nدوّن ما يخطر قبل أن يضيع، راجع هوامشك كل أسبوع، واحتفظ بالورقة المسطّرة للأفكار الطويلة. بالتوفيق.`,
        author: 'دفتر الهوامش',
        role: 'ملاحظات التحرير اليومي',
        source: 'ملف الورق · ١١',
      },
      {
        id: 'folio_cream_right',
        sectionId: 'sec_11',
        variant: 'cream_sheet',
        clip: 'binder',
        xPct: 65.4,
        yPct: 0.4,
        wPct: 33.4,
        hPct: 63.2,
        zIndex: 12,
        body: `لا فائدة كبيرة من تكديس الملاحظات إن بقيت معزولة عن يومك. اجعل لكل ورقة مهمةً واضحة، واجمع بين القراءة والتأمل والكتابة اليدوية في سجل واحد.\n\nجرّب أن تترك هامشاً واسعاً للأسئلة غير المكتملة، فكثير من أفضل المشاريع وُلدت من سطر قصير على ورقة كريمية بسيطة، ثم نضجت بالمراجعة الهادئة وتبادل الأفكار.`,
        author: 'مذكرة المحرّر',
        role: 'الأرشيف التحريري المفتوح',
        source: 'صحيفة رقيم',
      },
      {
        id: 'folio_lav_bottom_left',
        sectionId: 'sec_11',
        variant: 'lavender_card',
        clip: 'none',
        xPct: 18.6,
        yPct: 63.8,
        wPct: 23.8,
        hPct: 33.4,
        zIndex: 20,
        body: `ابدأ صباحك بربع ساعة من الكتابة الحرة قبل فتح أي شاشة، واحتفظ ببطاقة صغيرة في جيب الملف لالتقاط الجمل العابرة.`,
        author: 'بطاقة الصباح',
        role: 'روتين الكتابة الهادئة',
        source: 'هامش ١',
      },
      {
        id: 'folio_lav_center',
        sectionId: 'sec_11',
        variant: 'lavender_card',
        clip: 'none',
        xPct: 40.3,
        yPct: 45.2,
        wPct: 23.6,
        hPct: 33.0,
        zIndex: 24,
        body: `رتّب أوراقك بحسب الموضوع لا التاريخ فقط؛ فربط قصاصتين متقاربتين عبر طيّة الملف يكشف صلاتٍ لم تنتبه لها من قبل.`,
        author: 'قاعدة الفهرسة',
        role: 'تنظيم القصاصات',
        source: 'هامش ٢',
      },
      {
        id: 'folio_lav_bottom_right',
        sectionId: 'sec_11',
        variant: 'lavender_card',
        clip: 'none',
        xPct: 62.3,
        yPct: 62.2,
        wPct: 38.6,
        hPct: 29.8,
        zIndex: 26,
        body: `خذ وقتك في قراءة السياق والتفاصيل الدقيقة قبل تثبيت القرار النهائي. التأنّي في فهم الروابط بين الملاحظات يمنحك وضوحاً طويل الأمد عند التنفيذ.`,
        author: 'خلاصة الأسبوع',
        role: 'مراجعة الأوراق المجمّعة',
        source: 'هامش ٣',
      },
      {
        id: 'folio_sec12_ruled',
        sectionId: 'sec_12',
        variant: 'ruled_white',
        clip: 'paperclip',
        xPct: -0.2,
        yPct: -1.6,
        wPct: 38.6,
        hPct: 76.0,
        zIndex: 10,
        body: `مسودة مفتوحة لقراءات هذا الشهر:\n\n١. تدوين أهم ثلاثة اقتباسات من كل فصل.\n٢. تلخيص الفكرة المحورية في فقرة واحدة.\n٣. ربط الكتاب بمشروع عملي قائم.`,
        author: 'قائمة القراءة',
        role: 'مسودة القسم ١٢',
        source: 'ملف الورق',
      },
      {
        id: 'folio_sec12_lav',
        sectionId: 'sec_12',
        variant: 'lavender_card',
        clip: 'none',
        xPct: 41.0,
        yPct: 46.0,
        wPct: 26.0,
        hPct: 31.0,
        zIndex: 20,
        body: `انقر على أي ورقة لتعديل نصّها مباشرة، أو اسحبها لترتيب تداخل الأوراق بحرية داخل الملف.`,
        author: 'إرشاد سريع',
        role: 'تحرير مباشر',
        source: 'صحيفة رقيم',
      },
    ],
  };
}

export const WARAQ_MODE_META: Record<
  WaraqFlowMode,
  {
    axisLabel: string;
    projectLabel: string;
    groupLabel: string;
    taskLabel: string;
    groupUnitHint: string;
    taskUnitHint: string;
    defaultGroupTitle: string;
    defaultTaskTitle: string;
  }
> = {
  story: {
    axisLabel: 'حسب التشغيل',
    projectLabel: 'قصة',
    groupLabel: 'مجموعة أحداث',
    taskLabel: 'حدث',
    groupUnitHint: 'فصل أو قوس أحداث مترابطة',
    taskUnitHint: 'مشهد أو حدث مستقل',
    defaultGroupTitle: 'مجموعة أحداث جديدة',
    defaultTaskTitle: 'حدث جديد',
  },
  quran: {
    axisLabel: 'حسب التشغيل',
    projectLabel: 'قرآن',
    groupLabel: '٢٠ صفحة \\ جزء \\ سور طويلة \\ سور وسط',
    taskLabel: 'آية \\ سور قصيرة أقل من صفحتين',
    groupUnitHint: '٢٠ صفحة أو جزء أو سورة طويلة أو متوسطة',
    taskUnitHint: 'آية أو سورة قصيرة (أقل من صفحتين)',
    defaultGroupTitle: 'الجزء الأول (٢٠ صفحة)',
    defaultTaskTitle: 'آية أو سورة قصيرة',
  },
  time: {
    axisLabel: 'حسب الزمن',
    projectLabel: 'شهر',
    groupLabel: 'أيام',
    taskLabel: 'ساعات',
    groupUnitHint: 'يوم أو نطاق أيام داخل الشهر',
    taskUnitHint: 'كتلة ساعات تنفيذية',
    defaultGroupTitle: 'اليوم الأول',
    defaultTaskTitle: 'جلسة ساعتين',
  },
};

export const WARAQ_TRACK_META: Record<
  WaraqPaperTrack,
  {
    projectContainer: string;
    groupContainer: string;
    taskContainer: string;
    shortDesc: string;
  }
> = {
  notebook: {
    projectContainer: 'دفتر',
    groupContainer: 'قسم من الدفتر (بوك مارك)',
    taskContainer: 'ورق',
    shortDesc: 'ربط المشروع بدفتر جلدي، وكل مجموعة مهام بقسم بوك مارك وصفحاته',
  },
  binder: {
    projectContainer: 'مجلد ملفات',
    groupContainer: 'ملف أوراق',
    taskContainer: 'ورق',
    shortDesc: 'ربط المشروع بمجلد ملفات متعدد الجيوب، وكل مجموعة مهام بملف أوراق',
  },
};

export const WARAQ_QURAN_GROUP_UNITS: { id: WaraqQuranGroupUnit; label: string }[] = [
  { id: 'twenty_pages', label: '٢٠ صفحة' },
  { id: 'juz', label: 'جزء' },
  { id: 'long_surah', label: 'سور طويلة' },
  { id: 'medium_surah', label: 'سور وسط' },
];

export const WARAQ_QURAN_TASK_UNITS: { id: WaraqQuranTaskUnit; label: string }[] = [
  { id: 'ayah', label: 'آية' },
  { id: 'short_surah', label: 'سور قصيرة (< صفحتين)' },
];

export const WARAQ_BOOKMARK_COLORS = [
  { hex: '#B68942', label: 'عنبر' },
  { hex: '#2D6A45', label: 'زمردي' },
  { hex: '#9F3A32', label: 'قرمزي' },
  { hex: '#3D5266', label: 'أزرق رمادي' },
  { hex: '#7B3E8C', label: 'خزامى' },
  { hex: '#C06C30', label: 'نحاسي' },
];

export function createDefaultWaraqFlowState(): WaraqFlowState {
  const today = getTodayIso();
  return {
    activeProjectId: 'wf_proj_quran',
    projects: [
      {
        id: 'wf_proj_quran',
        title: 'ختمة وتدبّر الشهر',
        subtitle: 'ربط الورد القرآني بدفتر الختمة الشهرية وأقسام البوك مارك',
        mode: 'quran',
        paperTrack: 'notebook',
        bookId: 'book_khatma',
        createdAt: today,
        linkedItems: [
          {
            id: 'wl_q_p1',
            kind: 'ephemera',
            refId: 'eph_init_book_label',
            label: 'ملصق غلاف دفتر الختمة',
          },
          {
            id: 'wl_q_p2',
            kind: 'wall_card',
            refId: 'card_niyyah',
          },
        ],
        groups: [
          {
            id: 'wf_grp_q1',
            title: 'الجزء الأول — سورة البقرة (بداية)',
            unitLabel: 'جزء · ٢٠ صفحة',
            quranUnit: 'juz',
            bookmarkLabel: 'بوك مارك ١ · الجزء الأول',
            bookmarkColor: '#2D6A45',
            startSheet: 1,
            endSheet: 20,
            linkedItems: [
              {
                id: 'wl_q_g1',
                kind: 'book_page',
                refId: 'book_khatma',
                sheetNumber: 1,
                pageSide: 'right',
                label: 'افتتاحية الجزء الأول — ورقة ١',
              },
            ],
            tasks: [
              {
                id: 'wf_tsk_q1',
                title: 'تدبّر سورة الفاتحة وأوائل البقرة',
                unitLabel: 'سور قصيرة (< صفحتين)',
                quranUnit: 'short_surah',
                completed: true,
                notes: 'تلخيص معاني الهداية على الورقة الأولى من الدفتر.',
                linkedItems: [
                  {
                    id: 'wl_q_t1',
                    kind: 'book_page',
                    refId: 'book_khatma',
                    sheetNumber: 2,
                    pageSide: 'left',
                    label: 'ورقة تدبّر سورة الفاتحة',
                  },
                ],
              },
              {
                id: 'wf_tsk_q2',
                title: 'آية الكرسي — وقفات ولطائف',
                unitLabel: 'آية',
                quranUnit: 'ayah',
                completed: false,
                notes: 'جمع فوائد الآية وربطها ببطاقة المراجعة المسائية.',
                linkedItems: [
                  {
                    id: 'wl_q_t2',
                    kind: 'wall_card',
                    refId: 'card_reminder',
                  },
                ],
              },
            ],
          },
          {
            id: 'wf_grp_q2',
            title: 'سورة الكهف والملك (سور وسط)',
            unitLabel: 'سور وسط',
            quranUnit: 'medium_surah',
            bookmarkLabel: 'بوك مارك ٢ · السور المتوسطة',
            bookmarkColor: '#B68942',
            startSheet: 21,
            endSheet: 36,
            linkedItems: [],
            tasks: [
              {
                id: 'wf_tsk_q3',
                title: 'مراجعة سورة الضحى والشرح',
                unitLabel: 'سور قصيرة (< صفحتين)',
                quranUnit: 'short_surah',
                completed: false,
                notes: 'كتابة الخواطر في ورقة منفصلة تحت قسم البوك مارك الثاني.',
                linkedItems: [
                  {
                    id: 'wl_q_t3',
                    kind: 'book_page',
                    refId: 'book_khatma',
                    sheetNumber: 22,
                    pageSide: 'right',
                    label: 'ورقة خواطر الضحى والشرح',
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'wf_proj_month',
        title: 'خطة الشهر التحريرية',
        subtitle: 'تنظيم أيام وساعات الشهر داخل مجلد الملفات وملفات الأوراق',
        mode: 'time',
        paperTrack: 'binder',
        folioLinked: true,
        createdAt: today,
        linkedItems: [
          {
            id: 'wl_t_p1',
            kind: 'wall_card',
            refId: 'card_focus',
          },
        ],
        groups: [
          {
            id: 'wf_grp_t1',
            title: 'أيام الأسبوع الأول (١ – ٧)',
            unitLabel: 'أيام',
            folioSectionId: 'sec_11',
            linkedItems: [
              {
                id: 'wl_t_g1',
                kind: 'folio_sheet',
                refId: 'folio_ruled_left',
                sectionId: 'sec_11',
              },
            ],
            tasks: [
              {
                id: 'wf_tsk_t1',
                title: 'جلسة الفجر — كتابة وتوثيق',
                unitLabel: '٢ ساعة',
                completed: true,
                notes: 'تفريغ الأفكار الصباحية داخل الورقة المسطّرة وبطاقة الصباح.',
                linkedItems: [
                  {
                    id: 'wl_t_t1',
                    kind: 'folio_sheet',
                    refId: 'folio_lav_bottom_left',
                    sectionId: 'sec_11',
                  },
                ],
              },
              {
                id: 'wf_tsk_t2',
                title: 'جلسة المساء — فهرسة القصاصات',
                unitLabel: '١.٥ ساعة',
                completed: false,
                notes: 'مراجعة مذكرة المحرّر وربطها بملف القسم ١١.',
                linkedItems: [
                  {
                    id: 'wl_t_t2',
                    kind: 'folio_sheet',
                    refId: 'folio_cream_right',
                    sectionId: 'sec_11',
                  },
                  {
                    id: 'wl_t_t3',
                    kind: 'folio_sheet',
                    refId: 'folio_lav_center',
                    sectionId: 'sec_11',
                  },
                ],
              },
            ],
          },
          {
            id: 'wf_grp_t2',
            title: 'أيام الأسبوع الثاني (٨ – ١٤)',
            unitLabel: 'أيام',
            folioSectionId: 'sec_12',
            linkedItems: [],
            tasks: [
              {
                id: 'wf_tsk_t3',
                title: 'ساعات القراءة والتلخيص',
                unitLabel: '٣ ساعات',
                completed: false,
                notes: 'تدوين الاقتباسات الأساسية في ملف مسودات القراءة.',
                linkedItems: [
                  {
                    id: 'wl_t_t4',
                    kind: 'folio_sheet',
                    refId: 'folio_sec12_ruled',
                    sectionId: 'sec_12',
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'wf_proj_story',
        title: 'قصة حكاية الرقيم',
        subtitle: 'بناء مجموعات الأحداث والمشاهد وربطها بالأوراق والصور',
        mode: 'story',
        paperTrack: 'notebook',
        bookId: 'book_studio',
        createdAt: today,
        linkedItems: [
          {
            id: 'wl_s_p1',
            kind: 'wall_card',
            refId: 'card_quote',
          },
        ],
        groups: [
          {
            id: 'wf_grp_s1',
            title: 'الفصل الأول — استهلال المكتب الهادئ',
            unitLabel: 'مجموعة أحداث',
            bookmarkLabel: 'بوك مارك · الاستهلال',
            bookmarkColor: '#9F3A32',
            startSheet: 1,
            endSheet: 12,
            linkedItems: [],
            tasks: [
              {
                id: 'wf_tsk_s1',
                title: 'حدث: العثور على الدفتر القديم على الرف',
                unitLabel: 'حدث',
                completed: true,
                notes: 'تثبيت صورة البولارويد والطابع البريدي كمرجع بصري للمشهد.',
                linkedItems: [
                  {
                    id: 'wl_s_t1',
                    kind: 'ephemera',
                    refId: 'eph_init_binder_polaroid',
                  },
                  {
                    id: 'wl_s_t2',
                    kind: 'ephemera',
                    refId: 'eph_init_board_stamp',
                  },
                ],
              },
              {
                id: 'wf_tsk_s2',
                title: 'حدث: قراءة الهامش الأول تحت ضوء المصباح',
                unitLabel: 'حدث',
                completed: false,
                notes: 'كتابة حوار المشهد في صفحة الدفتر وربطه ببطاقة اللوح.',
                linkedItems: [
                  {
                    id: 'wl_s_t3',
                    kind: 'book_page',
                    refId: 'book_studio',
                    sheetNumber: 4,
                    pageSide: 'right',
                    label: 'مسودة حوار المشهد الثاني',
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}
