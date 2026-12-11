/**
 * Ready-made textures for the notebook cover (and other surfaces), from Lama.
 *  - url:   the map fed to the lighting engine (surface relief maps)
 *  - shade: a pre-lit grey relief of the same map, for plain CSS surfaces (desk books, thumbnails)
 */
import grain1 from '../assets/textures/grain-1.webp';
import grain1Shade from '../assets/textures/grain-1-shade.webp';

import cow1 from '../assets/covers/cow-1.webp';
import zebra from '../assets/covers/zebra.webp';
import cow2 from '../assets/covers/cow-2.webp';
import deer from '../assets/covers/deer.jpg';
import cowhide from '../assets/covers/cowhide.webp';
import tricolor from '../assets/covers/tricolor.jpg';
import mainCowhide from '../assets/covers/main-cowhide.webp';
import plushBrown from '../assets/covers/plush-brown.webp';
import cowCaramel from '../assets/covers/cow-caramel.webp';
import dalmatianPlush from '../assets/covers/dalmatian-plush.webp';
import fawnPlush from '../assets/covers/fawn-plush.webp';
import python from '../assets/covers/python.webp';
import cowBlack from '../assets/covers/cow-black.webp';
import cowBlackSpine from '../assets/covers/cow-black-spine.webp';
import ponyPrint from '../assets/covers/pony-print.webp';

import furShortN from '../assets/relief/fur-short-normal.webp';
import furMediumN from '../assets/relief/fur-medium-normal.webp';
import furLong1N from '../assets/relief/fur-long-1-normal.webp';
import furLong2N from '../assets/relief/fur-long-2-normal.webp';
import furLong3N from '../assets/relief/fur-long-3-normal.webp';
import pythonN from '../assets/relief/python-normal.webp';
import furStrandsH from '../assets/relief/fur-strands-height.webp';

/**
 * «طبقة التضاريس»: a normal map (each pixel's height turned into a direction, so the light falls on
 * every hair and scale) that a ready cover brings with it. From Lama, except the python one, drawn
 * here from the picture's own light and dark.
 */
export type ReliefId = 'fur-short' | 'fur-medium' | 'fur-long-1' | 'fur-long-2' | 'fur-long-3' | 'python';
export const RELIEF_MAPS: Record<ReliefId, { label: string; normal: string }> = {
  'fur-short': { label: 'شعر قصير', normal: furShortN },
  'fur-medium': { label: 'شعر متوسط', normal: furMediumN },
  'fur-long-1': { label: 'شعر طويل ١', normal: furLong1N },
  'fur-long-2': { label: 'شعر طويل ٢', normal: furLong2N },
  'fur-long-3': { label: 'شعر طويل ٣', normal: furLong3N },
  python: { label: 'حراشف', normal: pythonN },
};
export const reliefNormal = (id?: string) => (id && id in RELIEF_MAPS ? RELIEF_MAPS[id as ReliefId].normal : undefined);

/** Ready-made cover pictures (from Lama), each with its relief layer. Shared by every user (bundled). */
export const READY_COVERS: Array<{ id: string; label: string; url: string; relief?: ReliefId }> = [
  { id: 'main-cowhide', label: 'جلد بقري أبيض وبني', url: mainCowhide, relief: 'fur-short' },
  { id: 'cow-1', label: 'بقري بني', url: cow1, relief: 'fur-short' },
  { id: 'zebra', label: 'حمار وحشي', url: zebra, relief: 'fur-short' },
  { id: 'cow-2', label: 'بقري غامق', url: cow2, relief: 'fur-short' },
  { id: 'deer', label: 'غزال', url: deer, relief: 'fur-short' },
  { id: 'cowhide', label: 'جلد بقري', url: cowhide, relief: 'fur-short' },
  { id: 'tricolor', label: 'بقري ثلاثي', url: tricolor, relief: 'fur-short' },
  { id: 'cow-black', label: 'بقري أسود', url: cowBlack, relief: 'fur-short' },
  { id: 'cow-black-spine', label: 'بقري أسود بخط الظهر', url: cowBlackSpine, relief: 'fur-short' },
  { id: 'pony-print', label: 'بقري مطبوع', url: ponyPrint, relief: 'fur-short' },
  { id: 'cow-caramel', label: 'بقري كراميل', url: cowCaramel, relief: 'fur-medium' },
  { id: 'plush-brown', label: 'فرو بقري بني', url: plushBrown, relief: 'fur-long-1' },
  { id: 'fawn-plush', label: 'فرو مرقّط بيج', url: fawnPlush, relief: 'fur-long-2' },
  { id: 'dalmatian-plush', label: 'فرو دلماسي', url: dalmatianPlush, relief: 'fur-long-3' },
  { id: 'python', label: 'جلد ثعبان', url: python, relief: 'python' },
];
export const readyCoverById = (id?: string) => READY_COVERS.find((c) => c.id === id);

/** A bundled picture as a data URL (what an upload would store). */
export const urlToDataUrl = async (url: string): Promise<string> => {
  if (url.startsWith('data:')) return url;
  const blob = await fetch(url).then((r) => r.blob());
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
};

export interface ReadyTexture {
  id: string;
  label: string;
  url: string;
  shade: string;
}

export const READY_TEXTURES: ReadyTexture[] = [
  { id: 'grain-1', label: 'جلد محبّب', url: grain1, shade: grain1Shade },
  { id: 'fur-strands', label: 'خصل شعر', url: furStrandsH, shade: furStrandsH },
];

export const readyTextureById = (id?: string) => READY_TEXTURES.find((t) => t.id === id);

/** The texture as a File, the way an upload would hand it to the lighting engine. */
export const readyTextureFile = async (t: ReadyTexture): Promise<File> => {
  const blob = await fetch(t.url).then((r) => r.blob());
  return new File([blob], `${t.id}.webp`, { type: blob.type || 'image/webp' });
};

/** Window event the material dial sends to the sahifa editor. */
export const MATERIALS_EVENT = 'raqim:materials';
export type MaterialTarget =
  | 'cover'
  | 'paper'
  | 'workspace'
  | 'wall'
  | 'table'
  | 'timeline_frame'
  | 'timeline_paper'
  | 'calendar_frame'
  | 'calendar_paper';
/** A row of the materials panel. */
export type MaterialsPanelRow =
  | 'notebook' | 'timeline' | 'calendar' | 'workspace'
  | 'cover' | 'paper' | 'ribbon' | 'sticker' | 'pin' | 'thread' | 'board' | 'table' | 'pad' | 'wall';
export type MaterialsRequest =
  | { action: 'image' | 'texture' | 'color' | 'clear' | 'more'; target: MaterialTarget }
  | { action: 'ready-texture'; target: MaterialTarget; textureId: string }
  | { action: 'ready-cover'; coverId: string }
  | { action: 'panel'; focus: MaterialsPanelRow; anchor?: { left: number; top: number; right?: number; dialTop?: number } }
  | { action: 'drop'; target: MaterialTarget; item: MaterialItem }
  | { action: 'save-preset'; kind?: 'full' | 'notebook' | 'page' | 'stickers' }
  | { action: 'apply-preset'; presetId: string }
  | { action: 'presets' };
export const requestMaterials = (detail: MaterialsRequest) =>
  window.dispatchEvent(new CustomEvent(MATERIALS_EVENT, { detail }));

/** A swatch from the materials folder: a ready cover picture or a ready texture. */
/** pattern ids: 'lines' | 'dots' | 'grid' | 'none' (takes the layer off). */
export type MaterialItem = { kind: 'cover' | 'texture' | 'pattern'; id: string };
/** A swatch dropped on one of the desk books (handled by the desk books themselves). */
export const DESK_BOOK_MATERIAL_EVENT = 'raqim:desk-book-material';
export type DeskBookMaterialDrop = { bookId: string; item: MaterialItem; /** her own picture */ url?: string };
