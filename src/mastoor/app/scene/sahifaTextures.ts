import { trackLoad, trackPromise } from './loadProgress';
import { PAPER_BACKGROUNDS, agePaper, loadPaperBackground, paperBackgroundIfReady } from './paperSheet';

const PAPER_BG_CREAM = PAPER_BACKGROUNDS[0];
const PAPER_BG_ANTIQUE = PAPER_BACKGROUNDS[1];
import * as THREE from 'three';
import type {
  CoverMaterial,
  DeskWoodTone,
  PaperPattern,
  SahifaBook,
  SahifaState,
  WallBoardCard,
} from '../types/sahifa';
import { drawBoardStickerOnCanvas } from './boardBrushRenderer';
import {
  COVER_MATERIAL_HEX,
  PLAN_ACCENT_HEX,
  WALL_CARD_PALETTE,
  addDaysIso,
  dateToIso,
  diffDaysIso,
  formatSahifaDate,
  getTodayIso,
  isoToDate,
} from '../data/sahifaData';

// Bundled high-resolution studio photographic PBR textures (zero external network dependencies)
import pineWoodUrl from '../assets/images/wood_pine_desk_tex_1797201578982.jpg';
import walnutWoodUrl from '../assets/images/walnut_dark_wood_tex_1797201578164.jpg';
import leatherGrainUrl from '../assets/images/leather_brown_grain_tex_1797201579339.jpg';
import corkBoardUrl from '../assets/images/cork_board_natural_tex_1797201577767.jpg';
import ribbedFolioUrl from '../assets/images/ribbed_folio_cloth_tex_1797201596281.jpg';
import cottonPaperUrl from '../assets/images/paper_cotton_ash_tex_1797201596292.jpg';

// User-supplied real baked leather binder UV texture atlas & artisan leather/paper maps (/public/assets/aistudio/)
const USER_LEATHER_ATLAS_URL = './mastoor/aistudio/Gemini_Generated_Image_9fyd6o9fyd6o9fyd_1c95c169.jfif';
const USER_COTTON_FLECK_PAPER_URL = './mastoor/aistudio/image_bef0f9a4.png';
const USER_SPECKLED_KRAFT_PAPER_URL = './mastoor/aistudio/image_99a4b8e6.png';
const USER_WRINKLED_LEATHER_HEIGHT_URL = './mastoor/aistudio/60e6f202c1f5af6c4a1dafc919aedfdd_29039268.jpg';
const USER_CROC_LEATHER_HEIGHT_URL = './mastoor/aistudio/6b7efafb67bd3493177493ded90b7dab_f5686f27.jpg';
const USER_HORNBACK_HEIGHT_URL = './mastoor/aistudio/9d7d9c56947224f09b5fd43f16552111_e3a1c9b0.jpg';
const USER_PONY_COWHIDE_URL = './mastoor/aistudio/_______3__d55ed39a.png';
const USER_PONY_ZEBRA_URL = './mastoor/aistudio/bf3f6d0d540be52aca7711f5dc145357_23edf695.jpg';
const USER_PONY_DALMATIAN_URL = './mastoor/aistudio/3ddad0c5bb352f899f2a3de52fff457a_5bc9cb8a.jpg';

export interface PhotoPBRMaterialBinding {
  dispose: () => void;
}

// Cache loaded HTMLImageElements so switching wood tones or rebuilding objects is instant
const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImageCached(url: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(url);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
  imageCache.set(url, p);
  trackPromise(p);
  return p;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Derives crisp tangent-space NormalMap + calibrated RoughnessMap directly from real photographic pixels
function buildNormalAndRoughnessFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  normalStrength: number,
  roughMin: number,
  roughMax: number,
  invertRoughness: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d')!;
  const pixels = ctx.getImageData(0, 0, w, h).data;

  const luma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    luma[i] = (pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114) / 255;
  }

  const normalData = new Uint16Array(w * h * 4);
  const roughData = new Uint8Array(w * h * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;

  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < w - 1 ? x + 1 : w - 1;

      const tl = luma[ym * w + xm];
      const t = luma[ym * w + x];
      const tr = luma[ym * w + xp];
      const l = luma[y * w + xm];
      const r = luma[y * w + xp];
      const bl = luma[yp * w + xm];
      const b = luma[yp * w + x];
      const br = luma[yp * w + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      // 16-bit HalfFloat linear tangent-space normal precision (zero 8-bit banding!)
      normalData[idx] = toHalf(-dx * inv * 0.5 + 0.5);
      normalData[idx + 1] = toHalf(dy * inv * 0.5 + 0.5);
      normalData[idx + 2] = toHalf(dz * inv * 0.5 + 0.5);
      normalData[idx + 3] = toHalf(1.0);

      const c = luma[y * w + x];
      const rt = invertRoughness ? 1 - c : c;
      const rv = Math.round(clamp01(roughMin + rt * (roughMax - roughMin)) * 255);
      roughData[idx] = rv;
      roughData[idx + 1] = rv;
      roughData[idx + 2] = rv;
      roughData[idx + 3] = 255;
    }
  }

  const configure = (tex: THREE.DataTexture) => {
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = Math.max(1, anisotropy);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.flipY = true;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
    return tex;
  };

  return {
    normalMap: configure(
      new THREE.DataTexture(normalData, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
    ),
    roughnessMap: configure(new THREE.DataTexture(roughData, w, h, THREE.RGBAFormat)),
  };
}

function configureColorTexture(
  tex: THREE.CanvasTexture,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

// Applies a high-resolution photographic albedo + derived normalMap & roughnessMap onto a PBR material
export function bindPhotoPBRMaterial(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: {
    url: string;
    width: number;
    height: number;
    normalStrength: number;
    roughMin: number;
    roughMax: number;
    invertRoughness?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy: number;
    postDraw?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
    onReady: () => void;
  }
): PhotoPBRMaterialBinding {
  let disposed = false;
  const createdTextures: THREE.Texture[] = [];

  loadImageCached(options.url)
    .then((img) => {
      if (disposed) return;

      const albedoCanvas = document.createElement('canvas');
      albedoCanvas.width = options.width;
      albedoCanvas.height = options.height;
      const ctx = albedoCanvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, options.width, options.height);

      if (options.postDraw) {
        options.postDraw(ctx, options.width, options.height);
      }

      const mapTex = configureColorTexture(
        new THREE.CanvasTexture(albedoCanvas),
        options.anisotropy,
        options.repeatX ?? 1,
        options.repeatY ?? 1
      );

      // Compute 16-bit HalfFloat Sobel normal & roughness at 1024px studio baking scale for razor-sharp close-up relief
      const mapScaleW = Math.min(options.width, 1024);
      const mapScaleH = Math.min(options.height, 768);
      const mapCanvas = document.createElement('canvas');
      mapCanvas.width = mapScaleW;
      mapCanvas.height = mapScaleH;
      const mCtx = mapCanvas.getContext('2d')!;
      mCtx.drawImage(albedoCanvas, 0, 0, mapScaleW, mapScaleH);

      const { normalMap, roughnessMap } = buildNormalAndRoughnessFromCanvas(
        mapCanvas,
        options.normalStrength,
        options.roughMin,
        options.roughMax,
        options.invertRoughness ?? true,
        options.anisotropy,
        options.repeatX ?? 1,
        options.repeatY ?? 1
      );

      createdTextures.push(mapTex, normalMap, roughnessMap);

      material.map = mapTex;
      material.normalMap = normalMap;
      material.roughnessMap = roughnessMap;
      material.roughness = 1.0;
      material.needsUpdate = true;
      options.onReady();
    })
    .catch(() => {
      // Fallback color already set on material
    });

  return {
    dispose() {
      disposed = true;
      createdTextures.forEach((t) => t.dispose());
    },
  };
}

// High-level photo PBR helpers for each studio material
// Full native photographic desk wood: zero downscaling, zero muddy procedural overlays, mirrored-seamless tiling for sharp macro detail
export function bindDeskWoodPhotoPBR(
  material: THREE.MeshPhysicalMaterial,
  tone: DeskWoodTone,
  anisotropy: number,
  onReady: () => void
): PhotoPBRMaterialBinding {
  let disposed = false;
  const createdTextures: THREE.Texture[] = [];
  const url = tone === 'walnut' ? walnutWoodUrl : pineWoodUrl;

  loadImageCached(url)
    .then((img) => {
      if (disposed) return;

      const natW = Math.max(512, img.naturalWidth || img.width || 1376);
      const natH = Math.max(512, img.naturalHeight || img.height || 768);

      const albedoCanvas = document.createElement('canvas');
      albedoCanvas.width = natW;
      albedoCanvas.height = natH;
      const ctx = albedoCanvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, natW, natH);

      // Gentle optical tone calibration for ash (lighter Nordic wash) without obscuring crisp photographic wood fibers
      if (tone === 'ash') {
        ctx.fillStyle = 'rgba(248, 244, 236, 0.24)';
        ctx.fillRect(0, 0, natW, natH);
      }

      const repeatX = 2.0;
      const repeatY = 1.4;
      const mapTex = new THREE.CanvasTexture(albedoCanvas);
      mapTex.colorSpace = THREE.SRGBColorSpace;
      mapTex.generateMipmaps = true;
      mapTex.minFilter = THREE.LinearMipmapLinearFilter;
      mapTex.magFilter = THREE.LinearFilter;
      mapTex.anisotropy = Math.max(1, anisotropy);
      mapTex.wrapS = THREE.MirroredRepeatWrapping;
      mapTex.wrapT = THREE.MirroredRepeatWrapping;
      mapTex.repeat.set(repeatX, repeatY);
      mapTex.needsUpdate = true;

      // Full native-resolution 16-bit HalfFloat Sobel normal & roughness maps (NO 1024px downscale cap!)
      const { normalMap, roughnessMap } = buildNormalAndRoughnessFromCanvas(
        albedoCanvas,
        tone === 'walnut' ? 1.85 : 1.45,
        tone === 'walnut' ? 0.24 : 0.28,
        tone === 'walnut' ? 0.56 : 0.58,
        true,
        anisotropy,
        repeatX,
        repeatY
      );
      normalMap.wrapS = THREE.MirroredRepeatWrapping;
      normalMap.wrapT = THREE.MirroredRepeatWrapping;
      roughnessMap.wrapS = THREE.MirroredRepeatWrapping;
      roughnessMap.wrapT = THREE.MirroredRepeatWrapping;

      createdTextures.push(mapTex, normalMap, roughnessMap);
      material.color.setHex(
        tone === 'walnut' ? 0xf2e4d8 : tone === 'ash' ? 0xfbf8f2 : 0xfffaf2
      );
      material.map = mapTex;
      material.normalMap = normalMap;
      material.roughnessMap = roughnessMap;
      material.roughness = 1.0;
      material.needsUpdate = true;
      onReady();
    })
    .catch(() => {
      // Fallback color already set on material
    });

  return {
    dispose() {
      disposed = true;
      createdTextures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Generates an authentic interior leather/fur reverse texture directly from the exact exterior hide canvas:
 * preserves 100% of the same grain/fur pattern while making it slightly lighter and cleanly desaturated.
 */
function buildLightDesaturatedInnerTexture(
  sourceCanvas: HTMLCanvasElement,
  anisotropy: number
): THREE.CanvasTexture {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  oCtx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = oCtx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const luma = r * 0.299 + g * 0.587 + b * 0.114;
    // Strip ~74% saturation (matte raw reverse hide) & gently lift brightness so it reads slightly lighter
    const dr = luma + (r - luma) * 0.26;
    const dg = luma + (g - luma) * 0.26;
    const db = luma + (b - luma) * 0.26;
    const lift = 34;
    d[i] = Math.min(255, Math.round(dr * 0.88 + lift));
    d[i + 1] = Math.min(255, Math.round(dg * 0.88 + lift - 1));
    d[i + 2] = Math.min(255, Math.round(db * 0.88 + lift - 2));
  }
  oCtx.putImageData(imgData, 0, 0);
  return configureColorTexture(new THREE.CanvasTexture(out), anisotropy);
}

export function bindWalnutPhotoPBR(
  material: THREE.MeshPhysicalMaterial,
  anisotropy: number,
  onReady: () => void
): PhotoPBRMaterialBinding {
  return bindPhotoPBRMaterial(material, {
    url: walnutWoodUrl,
    width: 1024,
    height: 576,
    normalStrength: 1.9,
    roughMin: 0.28,
    roughMax: 0.6,
    invertRoughness: true,
    anisotropy,
    onReady,
  });
}

export function bindStitchedLeatherPhotoPBR(
  material: THREE.MeshPhysicalMaterial,
  options: {
    darkenAlpha?: number;
    withStitchBorder?: boolean;
    stitchInset?: number;
    anisotropy: number;
    onReady: () => void;
  }
): PhotoPBRMaterialBinding {
  return bindPhotoPBRMaterial(material, {
    url: leatherGrainUrl,
    width: 1024,
    height: 1024,
    normalStrength: 2.35,
    roughMin: 0.38,
    roughMax: 0.78,
    invertRoughness: true,
    anisotropy: options.anisotropy,
    postDraw: (ctx, w, h) => {
      // Rich burnished edge vignette & optional warm pull-up tone shift
      if (options.darkenAlpha && options.darkenAlpha > 0) {
        ctx.fillStyle = `rgba(28, 14, 7, ${options.darkenAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }

      const vignette = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.72);
      vignette.addColorStop(0, 'rgba(130, 74, 38, 0.08)');
      vignette.addColorStop(1, 'rgba(20, 10, 5, 0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      if (options.withStitchBorder) {
        const inset = options.stitchInset ?? 30;
        // Creased stitching channel shadow
        ctx.strokeStyle = 'rgba(14, 7, 3, 0.65)';
        ctx.lineWidth = 6;
        ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

        // Crisp waxed cream linen saddle-stitching
        ctx.strokeStyle = '#EFE6D5';
        ctx.lineWidth = 3.8;
        ctx.lineCap = 'round';
        ctx.setLineDash([16, 12]);
        ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
        ctx.setLineDash([]);
      }
    },
    onReady: options.onReady,
  });
}

// Helper that loads the user's real baked leather UV atlas (with instant fallback to bundled cowhide)
function loadAtlasOrFallback(): Promise<{ img: HTMLImageElement; isAtlas: boolean }> {
  return loadImageCached(USER_LEATHER_ATLAS_URL)
    .then((img) => ({ img, isAtlas: true }))
    .catch(() => loadImageCached(leatherGrainUrl).then((img) => ({ img, isAtlas: false })));
}

// Crops a genuine stitched supple leather pocket directly from the hide without harsh stretching!
export function bindAtlasLeatherPocketPBR(
  material: THREE.MeshPhysicalMaterial,
  options: {
    variant: 'upperPocket' | 'lowerPocket' | 'strap';
    anisotropy: number;
    onReady: () => void;
  }
): PhotoPBRMaterialBinding {
  let disposed = false;
  const created: THREE.Texture[] = [];

  material.ior = 1.46;
  material.specularIntensity = 0.52;
  material.clearcoat = 0.14;
  material.clearcoatRoughness = 0.52;
  material.sheen = 0.42;
  material.sheenColor = new THREE.Color(0x9a6a47);
  material.sheenRoughness = 0.58;

  loadAtlasOrFallback()
    .then(({ img, isAtlas }) => {
      if (disposed) return;
      const w = 768;
      const h = 768;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      if (isAtlas) {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const crop =
          options.variant === 'lowerPocket'
            ? { sx: 0.312, sy: 0.236, sw: 0.2, sh: 0.335 }
            : options.variant === 'upperPocket'
              ? { sx: 0.522, sy: 0.112, sw: 0.17, sh: 0.206 }
              : { sx: 0.312, sy: 0.585, sw: 0.335, sh: 0.19 };
        ctx.drawImage(
          img,
          crop.sx * iw,
          crop.sy * ih,
          crop.sw * iw,
          crop.sh * ih,
          0,
          0,
          w,
          h
        );
      } else {
        ctx.drawImage(img, 0, 0, w, h);
      }

      // Soft warm oiled pull-up patina & gentle edge burnishing
      ctx.fillStyle = 'rgba(84, 46, 22, 0.14)';
      ctx.fillRect(0, 0, w, h);
      const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.72);
      vig.addColorStop(0, 'rgba(148, 92, 50, 0.08)');
      vig.addColorStop(1, 'rgba(18, 9, 4, 0.32)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      const mapTex = configureColorTexture(new THREE.CanvasTexture(canvas), options.anisotropy);
      const mapCanvas = document.createElement('canvas');
      mapCanvas.width = 512;
      mapCanvas.height = 512;
      mapCanvas.getContext('2d')!.drawImage(canvas, 0, 0, 512, 512);

      const { normalMap, roughnessMap } = buildNormalAndRoughnessFromCanvas(
        mapCanvas,
        0.92,
        0.46,
        0.72,
        true,
        options.anisotropy
      );

      created.push(mapTex, normalMap, roughnessMap);
      material.map = mapTex;
      material.normalMap = normalMap;
      material.normalScale = new THREE.Vector2(0.46, 0.46);
      material.roughnessMap = roughnessMap;
      material.roughness = 1.0;
      material.needsUpdate = true;
      options.onReady();
    })
    .catch(() => {
      // Keep base color fallback
    });

  return {
    dispose() {
      disposed = true;
      created.forEach((t) => t.dispose());
    },
  };
}

// Builds physical leather PBR triad:
// - poresMap (normalMap): fine calfskin leather pores & micro-grain
// - wearMap (roughnessMap): edge-burnished hand-wear polish (smoother along edges/creases, matte across body)
// - aoMap (channel 0): soft ambient occlusion inside leather micro-crevices & wrinkles
// Exact physical 2 mm leather terrain elevation-to-depression in scene units
// (A5/A6 books span 0.78–0.86 units ≈ 122–148 mm => 1 mm ≈ 0.0064 units => 2 mm = 0.0128 units: +1 mm peaks / -1 mm valleys)
export const LEATHER_TERRAIN_2MM_SCALE = 0.0128;
export const LEATHER_TERRAIN_2MM_BIAS = -0.0064;

// Builds physical leather PBR quad:
// - poresMap (normalMap): 16-bit HalfFloat tangent-space micro-relief & leather creases (zero 8-bit banding!)
// - wearMap (roughnessMap): edge-burnished hand-wear polish (smoother on raised crowns/edges, matte in deep valleys)
// - aoMap (channel 0): crisp ambient occlusion nested inside leather creases & valleys
// - displacementMap: linear edge-feathered heightfield calibrated for true 2mm 3D vertex relief with watertight rims
function buildLeatherPoreWearAOMaps(
  sourceCanvas: HTMLCanvasElement,
  normalStrength: number,
  anisotropy: number,
  creaseUs: number[] = [],
  maxRes = 2048
): {
  poresMap: THREE.DataTexture;
  wearMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  displacementMap: THREE.DataTexture;
} {
  // Bake normal/roughness/AO/displacement up to 2048px for razor-sharp macro leather topography
  const w = Math.min(sourceCanvas.width, maxRes);
  const h = Math.min(sourceCanvas.height, maxRes);
  let sampleCanvas = sourceCanvas;
  if (sourceCanvas.width !== w || sourceCanvas.height !== h) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = w;
    sampleCanvas.height = h;
    const sCtx = sampleCanvas.getContext('2d')!;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(sourceCanvas, 0, 0, w, h);
  }
  const ctx = sampleCanvas.getContext('2d')!;
  const pixels = ctx.getImageData(0, 0, w, h).data;

  // Normalize full contrast range of the photographic heightfield so full 2mm peak-to-valley relief is utilized cleanly
  const rawLuma = new Float32Array(w * h);
  let minL = 1.0;
  let maxL = 0.0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const base = (pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114) / 255;
    rawLuma[i] = base;
    if (base < minL) minL = base;
    if (base > maxL) maxL = base;
  }
  const span = Math.max(0.18, maxL - minL);
  for (let i = 0; i < w * h; i++) {
    rawLuma[i] = clamp01((rawLuma[i] - minL) / span);
  }

  // Gentle 3x3 Gaussian anti-aliasing pre-filter for silky normals & displacement without harsh single-pixel spikes
  const luma = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < w - 1 ? x + 1 : w - 1;
      const sum =
        rawLuma[ym * w + xm] +
        rawLuma[ym * w + x] * 2 +
        rawLuma[ym * w + xp] +
        rawLuma[y * w + xm] * 2 +
        rawLuma[y * w + x] * 4 +
        rawLuma[y * w + xp] * 2 +
        rawLuma[yp * w + xm] +
        rawLuma[yp * w + x] * 2 +
        rawLuma[yp * w + xp];
      luma[y * w + x] = sum * 0.0625;
    }
  }

  const normalData = new Uint16Array(w * h * 4);
  const wearData = new Uint8Array(w * h * 4);
  const aoData = new Uint8Array(w * h * 4);
  const dispData = new Uint8Array(w * h * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;

  for (let y = 0; y < h; y++) {
    const v = y / Math.max(1, h - 1);
    const edgeV = Math.min(v, 1 - v);
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const u = x / Math.max(1, w - 1);
      const edgeU = Math.min(u, 1 - u);
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < w - 1 ? x + 1 : w - 1;

      const idx = y * w + x;
      const tl = luma[ym * w + xm];
      const t = luma[ym * w + x];
      const tr = luma[ym * w + xp];
      const l = luma[y * w + xm];
      const c = luma[idx];
      const r = luma[y * w + xp];
      const bl = luma[yp * w + xm];
      const b = luma[yp * w + x];
      const br = luma[yp * w + xp];

      // Multi-scale Sobel gradient calibrated for physical 2mm leather topography
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength * 1.95;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength * 1.95;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + nz * nz);

      const o = idx * 4;
      // 16-bit HalfFloat tangent-space normal precision (zero stepping artifacts at close-up raking light!)
      normalData[o] = toHalf((-dx * invLen) * 0.5 + 0.5);
      normalData[o + 1] = toHalf((-dy * invLen) * 0.5 + 0.5);
      normalData[o + 2] = toHalf((nz * invLen) * 0.5 + 0.5);
      normalData[o + 3] = toHalf(1.0);

      // Edge-burnished hand-wear roughness multiplier:
      // Raised pebble crowns catch subtle warm oil sheen, deep 2mm valleys stay rich matte
      const borderDist = Math.min(edgeU, edgeV);
      const edgePolish = Math.exp(-Math.pow(borderDist / 0.085, 1.75));
      let creasePolish = 0;
      for (let k = 0; k < creaseUs.length; k++) {
        const dCrease = Math.abs(u - creaseUs[k]);
        creasePolish = Math.max(creasePolish, Math.exp(-Math.pow(dCrease / 0.055, 2.0)));
      }
      const grainRough = 0.72 + (1 - c) * 0.28;
      const wearVal = clamp01(grainRough - edgePolish * 0.34 - creasePolish * 0.22);
      const wByte = Math.round(wearVal * 255);
      wearData[o] = wByte;
      wearData[o + 1] = wByte;
      wearData[o + 2] = wByte;
      wearData[o + 3] = 255;

      // Rich micro-crevice & wrinkle ambient occlusion inside every 2mm valley
      const localAvg = (tl + t + tr + l + r + bl + b + br) * 0.125;
      const cavity = Math.max(0, localAvg - c);
      const aoVal = clamp01(0.68 + c * 0.32 - cavity * 2.35);
      const aoByte = Math.round(aoVal * 255);
      aoData[o] = aoByte;
      aoData[o + 1] = aoByte;
      aoData[o + 2] = aoByte;
      aoData[o + 3] = 255;

      // Watertight edge-feathered 2mm displacement height (smoothly tapers to neutral 0.5 along outer 1.8% rim seam!)
      const borderFeather = clamp01(borderDist / 0.018);
      const smoothFeather = borderFeather * borderFeather * (3 - 2 * borderFeather);
      const dispVal = 0.5 + (c - 0.5) * smoothFeather;
      const dByte = Math.round(clamp01(dispVal) * 255);
      dispData[o] = dByte;
      dispData[o + 1] = dByte;
      dispData[o + 2] = dByte;
      dispData[o + 3] = 255;
    }
  }

  const poresMap = new THREE.DataTexture(normalData, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  poresMap.colorSpace = THREE.NoColorSpace;
  poresMap.wrapS = THREE.ClampToEdgeWrapping;
  poresMap.wrapT = THREE.ClampToEdgeWrapping;
  poresMap.generateMipmaps = true;
  poresMap.minFilter = THREE.LinearMipmapLinearFilter;
  poresMap.magFilter = THREE.LinearFilter;
  poresMap.anisotropy = Math.max(1, anisotropy);
  poresMap.needsUpdate = true;

  const wearMap = new THREE.DataTexture(wearData, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  wearMap.colorSpace = THREE.NoColorSpace;
  wearMap.wrapS = THREE.ClampToEdgeWrapping;
  wearMap.wrapT = THREE.ClampToEdgeWrapping;
  wearMap.generateMipmaps = true;
  wearMap.minFilter = THREE.LinearMipmapLinearFilter;
  wearMap.magFilter = THREE.LinearFilter;
  wearMap.anisotropy = Math.max(1, anisotropy);
  wearMap.needsUpdate = true;

  const aoMap = new THREE.DataTexture(aoData, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  aoMap.channel = 0; // Sample directly from UV0 on all parametric leather geometries!
  aoMap.wrapS = THREE.ClampToEdgeWrapping;
  aoMap.wrapT = THREE.ClampToEdgeWrapping;
  aoMap.generateMipmaps = true;
  aoMap.minFilter = THREE.LinearMipmapLinearFilter;
  aoMap.magFilter = THREE.LinearFilter;
  aoMap.anisotropy = Math.max(1, anisotropy);
  aoMap.needsUpdate = true;

  const displacementMap = new THREE.DataTexture(
    dispData,
    w,
    h,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  displacementMap.colorSpace = THREE.NoColorSpace;
  displacementMap.wrapS = THREE.ClampToEdgeWrapping;
  displacementMap.wrapT = THREE.ClampToEdgeWrapping;
  displacementMap.generateMipmaps = true;
  displacementMap.minFilter = THREE.LinearMipmapLinearFilter;
  displacementMap.magFilter = THREE.LinearFilter;
  displacementMap.anisotropy = Math.max(1, anisotropy);
  displacementMap.needsUpdate = true;

  return { poresMap, wearMap, aoMap, displacementMap };
}

// Seamless Continuous Supple Full-Grain Oiled Leather Texture for the Center Soft Leather Binder
// Physical leather PBR: warm 0x5a2e1a hide + wearMap (edge polish) + poresMap (skin pores) + aoMap (wrinkle AO)
export function bindBakedLeatherBinderAtlas(
  material: THREE.MeshPhysicalMaterial,
  anisotropy: number,
  onReady: () => void,
  innerMaterial?: THREE.MeshPhysicalMaterial
): PhotoPBRMaterialBinding {
  let disposed = false;
  const created: THREE.Texture[] = [];

  material.ior = 1.46;
  material.specularIntensity = 0.52;
  material.clearcoat = 0.12;
  material.clearcoatRoughness = 0.52;
  material.sheen = 0.4;
  material.sheenColor = new THREE.Color(0x9a6443);
  material.sheenRoughness = 0.7;

  Promise.all([
    loadAtlasOrFallback(),
    loadImageCached(USER_WRINKLED_LEATHER_HEIGHT_URL).catch(() => loadImageCached(leatherGrainUrl)),
  ])
    .then(([{ img: atlasImg, isAtlas }, grainImg]) => {
      if (disposed) return;
      const w = 1536;
      const h = 1024;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      // 1. Rich supple chestnut leather base (#5A2E1A) tiled seamlessly with zero stretching!
      ctx.fillStyle = '#5A2E1A';
      ctx.fillRect(0, 0, w, h);

      if (isAtlas) {
        const iw = atlasImg.naturalWidth || atlasImg.width;
        const ih = atlasImg.naturalHeight || atlasImg.height;
        const tile = 512;
        ctx.save();
        ctx.globalAlpha = 0.72;
        for (let ty = 0; ty < h + tile; ty += tile) {
          for (let tx = 0; tx < w + tile; tx += tile) {
            const flipX = Math.floor(tx / tile) % 2 === 1;
            const flipY = Math.floor(ty / tile) % 2 === 1;
            ctx.save();
            ctx.translate(tx + (flipX ? tile : 0), ty + (flipY ? tile : 0));
            ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
            ctx.drawImage(atlasImg, 0.32 * iw, 0.24 * ih, 0.19 * iw, 0.3 * ih, 0, 0, tile, tile);
            ctx.restore();
          }
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.drawImage(atlasImg, 0, 0, w, h);
        ctx.restore();
      }

      // 2. Warm genuine #5A2E1A chestnut oil-tanned pull-up glaze
      ctx.fillStyle = 'rgba(90, 46, 26, 0.32)';
      ctx.fillRect(0, 0, w, h);

      // Gentle pull-up lighter amber warmth along the two organic fold zones (spine u~0.425, right flap u~0.84)
      for (const creaseU of [0.425, 0.84]) {
        const cx = w * creaseU;
        const pullUp = ctx.createLinearGradient(cx - 54, 0, cx + 54, 0);
        pullUp.addColorStop(0, 'rgba(138, 86, 48, 0)');
        pullUp.addColorStop(0.38, 'rgba(148, 94, 52, 0.14)');
        pullUp.addColorStop(0.5, 'rgba(32, 16, 7, 0.2)');
        pullUp.addColorStop(0.62, 'rgba(148, 94, 52, 0.12)');
        pullUp.addColorStop(1, 'rgba(138, 86, 48, 0)');
        ctx.fillStyle = pullUp;
        ctx.fillRect(cx - 54, 0, 108, h);
      }

      // 3. Soft hand-burnished outer edge patina around rounded leather sheet
      const edgeVig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.3, w * 0.5, h * 0.5, w * 0.72);
      edgeVig.addColorStop(0, 'rgba(155, 98, 56, 0.06)');
      edgeVig.addColorStop(0.78, 'rgba(36, 18, 9, 0.1)');
      edgeVig.addColorStop(1, 'rgba(24, 12, 6, 0.32)');
      ctx.fillStyle = edgeVig;
      ctx.fillRect(0, 0, w, h);

      // 4. Delicate fine waxed saddle-stitching inset cleanly inside the rounded soft-leather contour
      const insetX = 34;
      const insetY = 30;
      const radius = 58;
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 12, 6, 0.44)';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.roundRect(insetX, insetY, w - insetX * 2, h - insetY * 2, radius);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(235, 220, 194, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.roundRect(insetX, insetY, w - insetX * 2, h - insetY * 2, radius);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 5. High-resolution 1536x1024 supple leather terrain heightfield + 16-bit HalfFloat normals + exact 2mm 3D displacement!
      const mapCanvas = document.createElement('canvas');
      mapCanvas.width = 1536;
      mapCanvas.height = 1024;
      const mCtx = mapCanvas.getContext('2d')!;
      mCtx.imageSmoothingEnabled = true;
      mCtx.imageSmoothingQuality = 'high';
      const gTile = 384;
      for (let ty = 0; ty < 1024 + gTile; ty += gTile) {
        for (let tx = 0; tx < 1536 + gTile; tx += gTile) {
          mCtx.drawImage(grainImg, tx, ty, gTile, gTile);
        }
      }
      mCtx.globalAlpha = 0.22;
      mCtx.drawImage(canvas, 0, 0, 1536, 1024);
      mCtx.globalAlpha = 1;

      const mapTex = configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
      const { poresMap, wearMap, aoMap, displacementMap } = buildLeatherPoreWearAOMaps(
        mapCanvas,
        1.15,
        anisotropy,
        [0.425, 0.84],
        1536
      );

      created.push(mapTex, poresMap, wearMap, aoMap, displacementMap);
      material.map = mapTex;
      material.normalMap = poresMap;
      material.normalScale = new THREE.Vector2(0.95, 0.95);
      material.roughnessMap = wearMap;
      material.roughness = 0.62;
      material.aoMap = aoMap;
      material.aoMapIntensity = 0.92;
      material.displacementMap = displacementMap;
      material.displacementScale = LEATHER_TERRAIN_2MM_SCALE;
      material.displacementBias = LEATHER_TERRAIN_2MM_BIAS;
      material.sheen = 0.4;
      material.sheenRoughness = 0.7;
      material.envMapIntensity = 1.25;
      material.needsUpdate = true;

      if (innerMaterial) {
        const innerMap = buildLightDesaturatedInnerTexture(canvas, anisotropy);
        created.push(innerMap);
        innerMaterial.color.setHex(0xffffff);
        innerMaterial.map = innerMap;
        innerMaterial.normalMap = poresMap;
        innerMaterial.normalScale = new THREE.Vector2(0.28, 0.28);
        innerMaterial.roughness = 0.92;
        innerMaterial.metalness = 0.0;
        innerMaterial.sheen = 0.48;
        innerMaterial.sheenColor = new THREE.Color(0xc8bfb5);
        innerMaterial.sheenRoughness = 0.82;
        innerMaterial.needsUpdate = true;
      }

      onReady();
    })
    .catch(() => {
      // Fallback color remains active
    });

  return {
    dispose() {
      disposed = true;
      created.forEach((t) => t.dispose());
    },
  };
}

export function bindCorkPhotoPBR(
  material: THREE.MeshStandardMaterial,
  anisotropy: number,
  onReady: () => void
): PhotoPBRMaterialBinding {
  return bindPhotoPBRMaterial(material, {
    url: corkBoardUrl,
    width: 1280,
    height: 720,
    normalStrength: 1.25,
    roughMin: 0.86,
    roughMax: 0.97,
    invertRoughness: true,
    // 2.2x finer micro-cork granules (removes chunky bark look on close-up!)
    repeatX: 3.4,
    repeatY: 2.2,
    anisotropy,
    postDraw: (ctx, w, h) => {
      // Neutralize excessive orange-yellow saturation into refined pale Scandinavian sand-taupe cork!
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const luma = r * 0.299 + g * 0.587 + b * 0.114;
        // Pull 52% toward neutral luminance (removes harsh yellowing) and lift softly toward pale greige-taupe
        const nr = luma + (r - luma) * 0.44;
        const ng = luma + (g - luma) * 0.46;
        const nb = luma + (b - luma) * 0.52;
        d[i] = Math.min(255, Math.round(nr * 0.82 + 46));
        d[i + 1] = Math.min(255, Math.round(ng * 0.82 + 40));
        d[i + 2] = Math.min(255, Math.round(nb * 0.86 + 38));
      }
      ctx.putImageData(imgData, 0, 0);
    },
    onReady,
  });
}

export function bindRibbedFolioPhotoPBR(
  material: THREE.MeshPhysicalMaterial,
  anisotropy: number,
  onReady: () => void
): PhotoPBRMaterialBinding {
  return bindPhotoPBRMaterial(material, {
    url: ribbedFolioUrl,
    width: 1024,
    height: 1024,
    normalStrength: 2.2,
    roughMin: 0.44,
    roughMax: 0.72,
    invertRoughness: true,
    anisotropy,
    postDraw: (ctx, w, h) => {
      // Signature subtle left vertical spine crease depression (matching reference's dark ribbed folio!)
      const spineX = Math.round(w * 0.145);
      const grad = ctx.createLinearGradient(spineX - 18, 0, spineX + 18, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.45, 'rgba(0,0,0,0.42)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.06)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(spineX - 18, 0, 36, h);
    },
    onReady,
  });
}

export function bindCottonPaperPhotoPBR(
  material: THREE.MeshStandardMaterial,
  anisotropy: number,
  onReady: () => void
): PhotoPBRMaterialBinding {
  return bindPhotoPBRMaterial(material, {
    url: cottonPaperUrl,
    width: 512,
    height: 512,
    normalStrength: 1.0,
    roughMin: 0.84,
    roughMax: 0.96,
    invertRoughness: true,
    anisotropy,
    onReady,
  });
}

// Cached photographic handmade cotton paper sheet for Layer 1 of the 3-layer paper pipeline
let cachedCottonPaperImg: HTMLImageElement | null = null;
function loadBestCottonPaperImg(): Promise<HTMLImageElement> {
  return loadImageCached(USER_COTTON_FLECK_PAPER_URL).catch(() => loadImageCached(cottonPaperUrl));
}

export function preloadCottonPaperLayer(onReady: () => void) {
  const papers = Promise.all([
    loadPaperBackground(PAPER_BG_CREAM),
    loadPaperBackground(PAPER_BG_ANTIQUE),
  ]);
  if (cachedCottonPaperImg && paperBackgroundIfReady(PAPER_BG_CREAM)) {
    onReady();
    return;
  }
  Promise.all([loadBestCottonPaperImg().catch(() => null), papers])
    .then(([img]) => {
      if (img) cachedCottonPaperImg = img;
      onReady();
    })
    .catch(() => {});
}

// Binds ONLY the 16-bit linear micro-fiber NormalMap + RoughnessMap (Layer 1 tactile relief)
// so dynamic 2x PureTexel CanvasTexture (Layers 1+2+3 albedo) receives real raking light across paper fibers!
export function bindPaperFiberRelief(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  anisotropy: number,
  onReady: () => void
): PhotoPBRMaterialBinding {
  let disposed = false;
  const created: THREE.Texture[] = [];

  loadBestCottonPaperImg()
    .then((img) => {
      if (disposed) return;
      cachedCottonPaperImg = img;
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const pCtx = c.getContext('2d')!;
      // Soften raw kraft speckles gently so writing paper feels like smooth archival cotton, never bumpy craters!
      pCtx.filter = 'blur(1.4px)';
      pCtx.drawImage(img, 0, 0, 512, 512);
      pCtx.filter = 'none';
      pCtx.fillStyle = 'rgba(244, 239, 228, 0.58)';
      pCtx.fillRect(0, 0, 512, 512);
      const { normalMap, roughnessMap } = buildNormalAndRoughnessFromCanvas(
        c,
        0.22,
        0.84,
        0.95,
        true,
        anisotropy,
        2,
        2
      );
      created.push(normalMap, roughnessMap);
      material.normalMap = normalMap;
      material.normalScale = new THREE.Vector2(0.09, 0.09);
      material.roughnessMap = roughnessMap;
      material.roughness = 1.0;
      material.needsUpdate = true;
      onReady();
    })
    .catch(() => {});

  return {
    dispose() {
      disposed = true;
      created.forEach((t) => t.dispose());
    },
  };
}

export type SoftLeatherJournalSkin =
  | 'croc_oxblood'
  | 'espresso_supple'
  | 'hornback_cognac'
  | 'croc_forest'
  | 'obsidian_wrinkled'
  | 'pony_cowhide'
  | 'pony_zebra'
  | 'pony_dalmatian'
  | 'croc_cowhide_split'
  | 'espresso_ribbon_charms'
  | 'croc_burgundy_pearls'
  | 'traveler_distressed_pen'
  | 'wrap_flap_laced_pen'
  | 'deckle_grimoire_strap'
  | 'crisscross_buffalo_wrap';

// Builds clean, physically accurate luxury leather & hair-on-hide fur PBR materials
export function bindSculptedLeatherJournalPBR(
  material: THREE.MeshPhysicalMaterial,
  options: {
    skin: SoftLeatherJournalSkin;
    monogram?: string;
    anisotropy: number;
    resolution?: number;
    enableDisplacement?: boolean;
    innerMaterial?: THREE.MeshPhysicalMaterial;
    onReady: () => void;
  }
): PhotoPBRMaterialBinding {
  let disposed = false;
  const created: THREE.Texture[] = [];

  const skinSpec: Record<
    SoftLeatherJournalSkin,
    {
      url: string;
      mode: 'dyed_height' | 'photo_fur' | 'split_croc_cowhide';
      tileX: number;
      tileY: number;
      baseHex: string;
      normalStrength: number;
      normalScale: number;
      roughMin: number;
      roughMax: number;
      clearcoat: number;
      clearcoatRoughness: number;
      sheen: number;
      sheenHex: number;
    }
  > = {
    croc_oxblood: {
      url: USER_CROC_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 1.85,
      tileY: 1.5,
      baseHex: '#5E1B24',
      normalStrength: 0.75,
      normalScale: 0.42,
      roughMin: 0.34,
      roughMax: 0.56,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
      sheen: 0.22,
      sheenHex: 0x862c37,
    },
    espresso_supple: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 2.4,
      tileY: 1.95,
      baseHex: '#482D21',
      normalStrength: 0.62,
      normalScale: 0.36,
      roughMin: 0.42,
      roughMax: 0.66,
      clearcoat: 0.16,
      clearcoatRoughness: 0.44,
      sheen: 0.32,
      sheenHex: 0x734d39,
    },
    hornback_cognac: {
      url: USER_HORNBACK_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 1.8,
      tileY: 1.45,
      baseHex: '#7D4524',
      normalStrength: 0.72,
      normalScale: 0.4,
      roughMin: 0.36,
      roughMax: 0.58,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      sheen: 0.26,
      sheenHex: 0xa6643a,
    },
    croc_forest: {
      url: USER_CROC_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 1.85,
      tileY: 1.5,
      baseHex: '#214A35',
      normalStrength: 0.74,
      normalScale: 0.42,
      roughMin: 0.34,
      roughMax: 0.56,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
      sheen: 0.22,
      sheenHex: 0x356f51,
    },
    obsidian_wrinkled: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 2.35,
      tileY: 1.9,
      baseHex: '#312E2B',
      normalStrength: 0.64,
      normalScale: 0.36,
      roughMin: 0.4,
      roughMax: 0.64,
      clearcoat: 0.18,
      clearcoatRoughness: 0.42,
      sheen: 0.28,
      sheenHex: 0x524d48,
    },
    // Real Hair-on-Hide Cowhide Fur (true photographic chocolate & crisp ivory calfskin!)
    pony_cowhide: {
      url: USER_PONY_COWHIDE_URL,
      mode: 'photo_fur',
      tileX: 1.0,
      tileY: 1.0,
      baseHex: '#FFFFFF',
      normalStrength: 0.34,
      normalScale: 0.2,
      roughMin: 0.54,
      roughMax: 0.72,
      clearcoat: 0.0,
      clearcoatRoughness: 0.85,
      sheen: 0.12,
      sheenHex: 0xffffff,
    },
    // Real Hair-on-Hide Zebra Fur (true crisp ivory & deep charcoal stripes!)
    pony_zebra: {
      url: USER_PONY_ZEBRA_URL,
      mode: 'photo_fur',
      tileX: 1.0,
      tileY: 1.0,
      baseHex: '#FFFFFF',
      normalStrength: 0.34,
      normalScale: 0.2,
      roughMin: 0.54,
      roughMax: 0.72,
      clearcoat: 0.0,
      clearcoatRoughness: 0.85,
      sheen: 0.12,
      sheenHex: 0xffffff,
    },
    // Real Hair-on-Hide Dalmatian Spotted Fur (true crisp ivory & rich black spots!)
    pony_dalmatian: {
      url: USER_PONY_DALMATIAN_URL,
      mode: 'photo_fur',
      tileX: 1.0,
      tileY: 1.0,
      baseHex: '#FFFFFF',
      normalStrength: 0.34,
      normalScale: 0.2,
      roughMin: 0.54,
      roughMax: 0.72,
      clearcoat: 0.0,
      clearcoatRoughness: 0.85,
      sheen: 0.12,
      sheenHex: 0xffffff,
    },
    // Signature Two-Tone Split Cover: Espresso Crocodile Spine/Left + Rounded Speckled Cowhide Fur Flap!
    croc_cowhide_split: {
      url: USER_PONY_COWHIDE_URL,
      mode: 'split_croc_cowhide',
      tileX: 1.75,
      tileY: 1.45,
      baseHex: '#3A1E17',
      normalStrength: 0.86,
      normalScale: 0.38,
      roughMin: 0.42,
      roughMax: 0.76,
      clearcoat: 0.12,
      clearcoatRoughness: 0.46,
      sheen: 0.14,
      sheenHex: 0xf4eee4,
    },
    // Deep Matte-Satin Roasted Espresso Smooth Full-Grain Leather (paired with wide wrap strap, mauve cord & crystal/gold charms)
    espresso_ribbon_charms: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 3.1,
      tileY: 2.5,
      baseHex: '#261A16',
      normalStrength: 0.28,
      normalScale: 0.16,
      roughMin: 0.44,
      roughMax: 0.62,
      clearcoat: 0.14,
      clearcoatRoughness: 0.46,
      sheen: 0.26,
      sheenHex: 0x4b352c,
    },
    // Deep Ruby-Burgundy Embossed Alligator Leather (paired with twin gold eyelets, crimson cord & 4 gold/baroque pearl charms)
    croc_burgundy_pearls: {
      url: USER_CROC_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 1.72,
      tileY: 1.4,
      baseHex: '#6A1224',
      normalStrength: 0.84,
      normalScale: 0.46,
      roughMin: 0.28,
      roughMax: 0.52,
      clearcoat: 0.28,
      clearcoatRoughness: 0.3,
      sheen: 0.24,
      sheenHex: 0x99243b,
    },
    // Distressed Crazy-Horse Pull-Up Dark Saddle Brown Traveler Leather (fine scratches, worn spine patina & saddle stitch)
    traveler_distressed_pen: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 2.6,
      tileY: 2.1,
      baseHex: '#462B1F',
      normalStrength: 0.56,
      normalScale: 0.34,
      roughMin: 0.48,
      roughMax: 0.74,
      clearcoat: 0.08,
      clearcoatRoughness: 0.56,
      sheen: 0.22,
      sheenHex: 0x7d553b,
    },
    // Soft Rustic Matte Suede-Grain Distressed Chestnut Buffalo Leather (raw un-stitched hide, wrap flap & coptic spine lacing)
    wrap_flap_laced_pen: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 2.85,
      tileY: 2.35,
      baseHex: '#5D3F2E',
      normalStrength: 0.52,
      normalScale: 0.3,
      roughMin: 0.68,
      roughMax: 0.88,
      clearcoat: 0.0,
      clearcoatRoughness: 0.82,
      sheen: 0.28,
      sheenHex: 0x8d6950,
    },
    // Weathered Raw Walnut-Umber Antique Grimoire Leather (mottled suede patina, raw cut edges, deckle parchment)
    deckle_grimoire_strap: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 2.55,
      tileY: 2.15,
      baseHex: '#543929',
      normalStrength: 0.58,
      normalScale: 0.34,
      roughMin: 0.66,
      roughMax: 0.88,
      clearcoat: 0.0,
      clearcoatRoughness: 0.84,
      sheen: 0.26,
      sheenHex: 0x85624a,
    },
    // Warm Hand-Rubbed Buffalo Chestnut Pull-Up Leather (rich honey-tan pull-up mottling, raw cut edges, X-stitched spine)
    crisscross_buffalo_wrap: {
      url: USER_WRINKLED_LEATHER_HEIGHT_URL,
      mode: 'dyed_height',
      tileX: 2.45,
      tileY: 2.05,
      baseHex: '#6E4328',
      normalStrength: 0.54,
      normalScale: 0.32,
      roughMin: 0.62,
      roughMax: 0.84,
      clearcoat: 0.02,
      clearcoatRoughness: 0.78,
      sheen: 0.28,
      sheenHex: 0x9e6a46,
    },
  };

  const cfg = skinSpec[options.skin];

  material.ior = cfg.mode === 'photo_fur' ? 1.48 : 1.46;
  material.specularIntensity = cfg.mode === 'photo_fur' ? 0.28 : 0.52;
  material.clearcoat = cfg.mode === 'photo_fur' ? 0.0 : Math.min(0.22, cfg.clearcoat);
  material.clearcoatRoughness = Math.max(0.42, cfg.clearcoatRoughness);
  material.sheen = cfg.mode === 'photo_fur' ? cfg.sheen : Math.min(0.24, cfg.sheen + 0.04);
  material.sheenColor = new THREE.Color(cfg.sheenHex);
  material.sheenRoughness = cfg.mode === 'photo_fur' ? 0.68 : 0.62;

  const drawCoverFit = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ) => {
    const srcAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dstAspect = dw / Math.max(1, dh);
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (srcAspect > dstAspect) {
      sw = img.naturalHeight * dstAspect;
      sx = (img.naturalWidth - sw) * 0.5;
    } else {
      sh = img.naturalWidth / dstAspect;
      sy = (img.naturalHeight - sh) * 0.5;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  };

  const loadPromise: Promise<{
    primary: HTMLImageElement;
    secondary?: HTMLImageElement;
    wrinkleGrain?: HTMLImageElement;
  }> =
    cfg.mode === 'split_croc_cowhide'
      ? Promise.all([
          loadImageCached(USER_PONY_COWHIDE_URL),
          loadImageCached(USER_CROC_LEATHER_HEIGHT_URL).catch(() => loadImageCached(leatherGrainUrl)),
          loadImageCached(USER_WRINKLED_LEATHER_HEIGHT_URL).catch(() => loadImageCached(leatherGrainUrl)),
        ]).then(([cowImg, crocImg, wrinkleImg]) => ({
          primary: cowImg,
          secondary: crocImg,
          wrinkleGrain: wrinkleImg,
        }))
      : cfg.mode === 'dyed_height' && cfg.url !== USER_WRINKLED_LEATHER_HEIGHT_URL
        ? Promise.all([
            loadImageCached(cfg.url).catch(() => loadImageCached(leatherGrainUrl)),
            loadImageCached(USER_WRINKLED_LEATHER_HEIGHT_URL).catch(() => loadImageCached(leatherGrainUrl)),
          ]).then(([img, wrinkleImg]) => ({ primary: img, wrinkleGrain: wrinkleImg }))
        : loadImageCached(cfg.url)
            .catch(() => loadImageCached(leatherGrainUrl))
            .then((img) => ({ primary: img }));

  loadPromise
    .then(({ primary: img, secondary, wrinkleGrain }) => {
      if (disposed) return;

      const size = options.resolution ?? 2048;
      const enableDisp = options.enableDisplacement !== false;
      const s = size / 1024;
      const albedoCanvas = document.createElement('canvas');
      albedoCanvas.width = size;
      albedoCanvas.height = size;
      const aCtx = albedoCanvas.getContext('2d')!;
      aCtx.imageSmoothingEnabled = true;
      aCtx.imageSmoothingQuality = 'high';

      const heightCanvas = document.createElement('canvas');
      heightCanvas.width = size;
      heightCanvas.height = size;
      const hCtx = heightCanvas.getContext('2d')!;
      hCtx.imageSmoothingEnabled = true;
      hCtx.imageSmoothingQuality = 'high';

      if (cfg.mode === 'photo_fur') {
        // Pure 100% original photographic color (zero tint/dimming washout!)
        drawCoverFit(aCtx, img, 0, 0, size, size);
        // Subtle fine hair-stroke micro-relief in heightMap (so dark/light spots stay smooth & true-color!)
        hCtx.fillStyle = '#808080';
        hCtx.fillRect(0, 0, size, size);
        hCtx.globalAlpha = 0.24;
        drawCoverFit(hCtx, img, 0, 0, size, size);
        hCtx.globalAlpha = 1.0;
        const rndFur = mulberry32(4173);
        const hairCount = Math.round(6500 * s);
        for (let i = 0; i < hairCount; i++) {
          const fx = rndFur() * size;
          const fy = rndFur() * size;
          const len = (5 + rndFur() * 11) * s;
          hCtx.strokeStyle = rndFur() > 0.5 ? 'rgba(220,220,220,0.14)' : 'rgba(65,65,65,0.14)';
          hCtx.lineWidth = 1.0 * s;
          hCtx.beginPath();
          hCtx.moveTo(fx, fy);
          hCtx.lineTo(fx + len * 0.22, fy + len);
          hCtx.stroke();
        }
      } else if (cfg.mode === 'split_croc_cowhide') {
        aCtx.fillStyle = cfg.baseHex;
        aCtx.fillRect(0, 0, size, size);

        const splitX = Math.round(size * 0.78);
        aCtx.save();
        aCtx.shadowColor = 'rgba(18, 8, 4, 0.45)';
        aCtx.shadowBlur = 12 * s;
        aCtx.shadowOffsetX = -4 * s;
        aCtx.beginPath();
        aCtx.roundRect(splitX, 14 * s, size - splitX + 24 * s, size - 28 * s, [34 * s, 0, 0, 34 * s]);
        aCtx.fillStyle = '#EAE2D6';
        aCtx.fill();
        aCtx.restore();

        aCtx.save();
        aCtx.beginPath();
        aCtx.roundRect(splitX, 14 * s, size - splitX + 24 * s, size - 28 * s, [34 * s, 0, 0, 34 * s]);
        aCtx.clip();
        drawCoverFit(aCtx, img, splitX - 40 * s, 0, size - splitX + 80 * s, size);
        aCtx.restore();

        const tileW = Math.round(size / cfg.tileX);
        const tileH = Math.round(size / cfg.tileY);
        const crocImg = secondary || img;
        for (let ty = 0; ty < size + tileH; ty += tileH) {
          for (let tx = 0; tx < size + tileW; tx += tileW) {
            hCtx.drawImage(crocImg, tx, ty, tileW, tileH);
          }
        }
        hCtx.save();
        hCtx.beginPath();
        hCtx.roundRect(splitX, 14 * s, size - splitX + 24 * s, size - 28 * s, [34 * s, 0, 0, 34 * s]);
        hCtx.clip();
        hCtx.fillStyle = '#909090';
        hCtx.fillRect(splitX, 0, size - splitX, size);
        hCtx.globalAlpha = 0.42;
        drawCoverFit(hCtx, img, splitX - 40 * s, 0, size - splitX + 80 * s, size);
        hCtx.restore();
      } else {
        // 1. Tile the photographic leather hide heightfield FIRST so albedo, 16-bit normals & 2mm displacement share 100% locked grain!
        const tileW = Math.round(size / cfg.tileX);
        const tileH = Math.round(size / cfg.tileY);
        for (let ty = 0; ty < size + tileH; ty += tileH) {
          for (let tx = 0; tx < size + tileW; tx += tileW) {
            hCtx.drawImage(img, tx, ty, tileW, tileH);
          }
        }
        // Subtle organic leather micro-terrain blend onto croc/hornback hides so every scale carries genuine hide pores & creases
        if (wrinkleGrain) {
          hCtx.save();
          hCtx.globalAlpha = 0.24;
          const wTile = Math.round(size / 2.6);
          for (let ty = 0; ty < size + wTile; ty += wTile) {
            for (let tx = 0; tx < size + wTile; tx += wTile) {
              hCtx.drawImage(wrinkleGrain, tx, ty, wTile, wTile);
            }
          }
          hCtx.restore();
        }

        // 2. Build true pull-up aniline leather albedo: deep valleys, warm oil-tanned crowns, spine pull-up patina & corner burnish!
        const hImgData = hCtx.getImageData(0, 0, size, size);
        const hPx = hImgData.data;
        const baseCol = new THREE.Color(cfg.baseHex);
        const pullUpCol = baseCol.clone().offsetHSL(0.012, 0.08, 0.095);
        const valleyCol = baseCol.clone().offsetHSL(-0.006, 0.04, -0.075);

        const aImgData = aCtx.createImageData(size, size);
        const aPx = aImgData.data;
        const rndGrain = mulberry32(3049);

        for (let y = 0; y < size; y++) {
          const v = y / (size - 1);
          const edgeV = Math.min(v, 1 - v);
          // Subtle warm hand-rubbed patina near top/bottom leather lips
          const vEdgeWarm = Math.exp(-Math.pow(edgeV / 0.065, 2.0)) * 0.14;
          for (let x = 0; x < size; x++) {
            const u = x / (size - 1);
            const idx = y * size + x;
            const p = idx * 4;
            const rawH = (hPx[p] * 0.299 + hPx[p + 1] * 0.587 + hPx[p + 2] * 0.114) / 255;

            // Organic broad hide mottling (real vegetable-tanned leather is never uniform like plastic!)
            const mottle =
              Math.sin(u * 9.5 + Math.cos(v * 7.2) * 1.3) * 0.045 +
              Math.cos(v * 13.0 - u * 6.4) * 0.032 +
              (rndGrain() - 0.5) * 0.025;

            // Pull-up leather warming where the hide wraps around the curved spine (u ≈ 0.5) & hinge joints (0.365, 0.635)
            const spinePull = Math.exp(-Math.pow((u - 0.5) / 0.11, 2.0)) * 0.24;
            const hingeGroove =
              Math.exp(-Math.pow((u - 0.365) / 0.012, 2.0)) * 0.22 +
              Math.exp(-Math.pow((u - 0.635) / 0.012, 2.0)) * 0.22;
            const frontForeEdge = Math.exp(-Math.pow((1 - u) / 0.04, 2.0)) * 0.16;

            // Blend deep valley -> base -> warm pull-up crown from actual hide heightfield
            const crownWeight = clamp01((rawH - 0.35) * 1.45 + mottle + spinePull + frontForeEdge + vEdgeWarm);
            const valleyWeight = clamp01((0.46 - rawH) * 1.65 + hingeGroove);

            let r = baseCol.r;
            let g = baseCol.g;
            let b = baseCol.b;
            r = THREE.MathUtils.lerp(r, pullUpCol.r, crownWeight * 0.68);
            g = THREE.MathUtils.lerp(g, pullUpCol.g, crownWeight * 0.68);
            b = THREE.MathUtils.lerp(b, pullUpCol.b, crownWeight * 0.68);

            r = THREE.MathUtils.lerp(r, valleyCol.r, valleyWeight * 0.62);
            g = THREE.MathUtils.lerp(g, valleyCol.g, valleyWeight * 0.62);
            b = THREE.MathUtils.lerp(b, valleyCol.b, valleyWeight * 0.62);

            // Subtle dark edge burnish right at the very outer rim
            const outerRimDark =
              Math.exp(-Math.pow(Math.min(Math.min(u, 1 - u), edgeV) / 0.014, 2.0)) * 0.26;
            const rimMul = 1 - outerRimDark;

            aPx[p] = Math.round(clamp01(r * rimMul) * 255);
            aPx[p + 1] = Math.round(clamp01(g * rimMul) * 255);
            aPx[p + 2] = Math.round(clamp01(b * rimMul) * 255);
            aPx[p + 3] = 255;

            // Carve subtle natural vertical flex creases along the leather spine into heightMap
            if (u > 0.35 && u < 0.65) {
              const flexNoise =
                Math.sin(u * 145 + Math.sin(v * 18) * 1.8) * 12 * Math.exp(-Math.pow((u - 0.5) / 0.14, 2));
              const grooveDrop = hingeGroove * 52;
              const hv = Math.round(clamp01((hPx[p] + flexNoise - grooveDrop) / 255) * 255);
              hPx[p] = hv;
              hPx[p + 1] = hv;
              hPx[p + 2] = hv;
            }
          }
        }
        aCtx.putImageData(aImgData, 0, 0);
        hCtx.putImageData(hImgData, 0, 0);

        // 3. Procedural Crazy-Horse / Rustic Buffalo Scuff, Scratch & Pull-Up Patina Overlay!
        const isDistressedTraveler = options.skin === 'traveler_distressed_pen';
        const isRawRusticHide =
          options.skin === 'wrap_flap_laced_pen' ||
          options.skin === 'deckle_grimoire_strap' ||
          options.skin === 'crisscross_buffalo_wrap';

        if (isDistressedTraveler || isRawRusticHide) {
          const seedNum =
            options.skin === 'traveler_distressed_pen'
              ? 7711
              : options.skin === 'wrap_flap_laced_pen'
                ? 8821
                : options.skin === 'deckle_grimoire_strap'
                  ? 9133
                  : 9649;
          const rndDist = mulberry32(seedNum);

          // Soft lighter pull-up scuff clouds & rubbed leather blotches
          const blotchCount = isDistressedTraveler ? 38 : 54;
          for (let i = 0; i < blotchCount; i++) {
            const bx = rndDist() * size;
            const by = rndDist() * size;
            const br = (28 + rndDist() * 96) * s;
            const grad = aCtx.createRadialGradient(bx, by, 2 * s, bx, by, br);
            const warmLift = isDistressedTraveler
              ? 'rgba(176, 124, 84, 0.14)'
              : options.skin === 'crisscross_buffalo_wrap'
                ? 'rgba(196, 134, 82, 0.16)'
                : 'rgba(166, 128, 98, 0.15)';
            grad.addColorStop(0, warmLift);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            aCtx.fillStyle = grad;
            aCtx.beginPath();
            aCtx.arc(bx, by, br, 0, Math.PI * 2);
            aCtx.fill();
          }

          // Characteristic fine diagonal crazy-horse scratches & nail scuffs
          const scratchCount = isDistressedTraveler ? 95 : 46;
          for (let i = 0; i < scratchCount; i++) {
            const sx0 = rndDist() * size;
            const sy0 = rndDist() * size;
            const ang = (rndDist() - 0.5) * Math.PI;
            const len = (24 + rndDist() * (isDistressedTraveler ? 165 : 92)) * s;
            const sx1 = sx0 + Math.cos(ang) * len;
            const sy1 = sy0 + Math.sin(ang) * len;
            const cpx = (sx0 + sx1) * 0.5 + (rndDist() - 0.5) * 26 * s;
            const cpy = (sy0 + sy1) * 0.5 + (rndDist() - 0.5) * 26 * s;
            const alpha = isDistressedTraveler
              ? 0.08 + rndDist() * 0.16
              : 0.05 + rndDist() * 0.1;

            aCtx.save();
            aCtx.strokeStyle = `rgba(182, 134, 94, ${alpha.toFixed(3)})`;
            aCtx.lineWidth = (0.7 + rndDist() * 1.4) * s;
            aCtx.lineCap = 'round';
            aCtx.beginPath();
            aCtx.moveTo(sx0, sy0);
            aCtx.quadraticCurveTo(cpx, cpy, sx1, sy1);
            aCtx.stroke();
            aCtx.restore();

            hCtx.save();
            hCtx.strokeStyle = `rgba(42, 42, 42, ${(alpha * 1.4).toFixed(3)})`;
            hCtx.lineWidth = (0.9 + rndDist() * 1.3) * s;
            hCtx.lineCap = 'round';
            hCtx.beginPath();
            hCtx.moveTo(sx0, sy0);
            hCtx.quadraticCurveTo(cpx, cpy, sx1, sy1);
            hCtx.stroke();
            hCtx.restore();
          }

          // Extra aged rubbed wear marks along spine hinge & corners on traveler notebook
          if (isDistressedTraveler) {
            const wearSpots = [
              { x: size * 0.72, y: size * 0.78, r: 22 * s, a: 0.24 },
              { x: size * 0.65, y: size * 0.14, r: 34 * s, a: 0.18 },
              { x: size * 0.96, y: size * 0.88, r: 30 * s, a: 0.2 },
            ];
            for (const ws of wearSpots) {
              const g = aCtx.createRadialGradient(ws.x, ws.y, 1, ws.x, ws.y, ws.r);
              g.addColorStop(0, `rgba(174, 120, 76, ${ws.a})`);
              g.addColorStop(1, 'rgba(174, 120, 76, 0)');
              aCtx.fillStyle = g;
              aCtx.beginPath();
              aCtx.arc(ws.x, ws.y, ws.r, 0, Math.PI * 2);
              aCtx.fill();
            }
          }
        }

        // 4. Artisan edge-creaser line + hand-sewn waxed-linen saddle stitching along front & back cover borders!
        //    (Raw hand-cut rustic hides intentionally skip perimeter stitching for authentic artisan raw edges!)
        const threadHex =
          options.skin === 'obsidian_wrinkled'
            ? '#7A7268'
            : options.skin === 'espresso_ribbon_charms'
              ? '#362620'
              : options.skin === 'croc_burgundy_pearls'
                ? '#5C1120'
                : options.skin === 'traveler_distressed_pen'
                  ? '#9E734E'
                  : options.skin === 'croc_forest'
                    ? '#8B7956'
                    : options.skin === 'croc_oxblood'
                      ? '#9E6254'
                      : '#B58D60';

        const drawCoverCraftBorder = (x0: number, y0: number, x1: number, y1: number) => {
          const insetCrease = 11 * s;
          const insetStitch = 23 * s;
          const rad = 22 * s;

          // Subtle blind-pressed edge creaser groove
          aCtx.save();
          aCtx.strokeStyle = 'rgba(12, 5, 2, 0.36)';
          aCtx.lineWidth = 2.4 * s;
          aCtx.beginPath();
          aCtx.roundRect(x0 + insetCrease, y0 + insetCrease, x1 - x0 - insetCrease * 2, y1 - y0 - insetCrease * 2, rad);
          aCtx.stroke();
          aCtx.restore();

          hCtx.save();
          hCtx.strokeStyle = 'rgba(28, 28, 28, 0.72)';
          hCtx.lineWidth = 3.0 * s;
          hCtx.beginPath();
          hCtx.roundRect(x0 + insetCrease, y0 + insetCrease, x1 - x0 - insetCrease * 2, y1 - y0 - insetCrease * 2, rad);
          hCtx.stroke();
          hCtx.restore();

          // Individual slanted hand-sewn saddle stitches (recessed needle pricks + raised waxed linen thread!)
          const sx0 = x0 + insetStitch;
          const sy0 = y0 + insetStitch;
          const sx1 = x1 - insetStitch;
          const sy1 = y1 - insetStitch;
          const step = 14 * s;
          const stitchLen = 8.4 * s;

          const drawStitchSeg = (ax: number, ay: number, bx: number, by: number, dx: number, dy: number) => {
            const total = Math.hypot(bx - ax, by - ay);
            const count = Math.max(2, Math.floor(total / step));
            const ux = (bx - ax) / total;
            const uy = (by - ay) / total;
            const nx = -uy;
            const ny = ux;
            for (let i = 0; i < count; i++) {
              const t0 = (i + 0.16) / count;
              const t1 = Math.min(1, t0 + stitchLen / total);
              const px0 = ax + (bx - ax) * t0 + nx * dx;
              const py0 = ay + (by - ay) * t0 + ny * dy;
              const px1 = ax + (bx - ax) * t1 - nx * dx;
              const py1 = ay + (by - ay) * t1 - ny * dy;

              // Dark recessed needle-prick holes on both ends
              aCtx.fillStyle = 'rgba(8, 3, 1, 0.78)';
              aCtx.beginPath();
              aCtx.arc(px0, py0, 1.5 * s, 0, Math.PI * 2);
              aCtx.arc(px1, py1, 1.5 * s, 0, Math.PI * 2);
              aCtx.fill();

              hCtx.fillStyle = 'rgba(18, 18, 18, 0.92)';
              hCtx.beginPath();
              hCtx.arc(px0, py0, 1.9 * s, 0, Math.PI * 2);
              hCtx.arc(px1, py1, 1.9 * s, 0, Math.PI * 2);
              hCtx.fill();

              // Raised waxed-linen stitch thread (shadow underneath + warm linen highlight on top!)
              aCtx.strokeStyle = 'rgba(12, 5, 2, 0.45)';
              aCtx.lineWidth = 3.1 * s;
              aCtx.lineCap = 'round';
              aCtx.beginPath();
              aCtx.moveTo(px0 + 0.8 * s, py0 + 1.0 * s);
              aCtx.lineTo(px1 + 0.8 * s, py1 + 1.0 * s);
              aCtx.stroke();

              aCtx.strokeStyle = threadHex;
              aCtx.lineWidth = 2.0 * s;
              aCtx.beginPath();
              aCtx.moveTo(px0, py0);
              aCtx.lineTo(px1, py1);
              aCtx.stroke();

              hCtx.strokeStyle = 'rgba(248, 248, 248, 0.88)';
              hCtx.lineWidth = 2.6 * s;
              hCtx.lineCap = 'round';
              hCtx.beginPath();
              hCtx.moveTo(px0, py0);
              hCtx.lineTo(px1, py1);
              hCtx.stroke();
            }
          };

          // Top, Bottom, Outer Fore-Edge & Inner Spine-Side border stitches
          drawStitchSeg(sx0 + 12 * s, sy0, sx1 - 12 * s, sy0, 0, 1.1 * s);
          drawStitchSeg(sx0 + 12 * s, sy1, sx1 - 12 * s, sy1, 0, -1.1 * s);
          drawStitchSeg(sx1, sy0 + 12 * s, sx1, sy1 - 12 * s, -1.1 * s, 0);
          drawStitchSeg(sx0, sy0 + 12 * s, sx0, sy1 - 12 * s, 1.1 * s, 0);
        };

        // Front cover (u: 0.65..0.995) and Back cover (u: 0.005..0.35)
        if (!isRawRusticHide) {
          drawCoverCraftBorder(Math.round(size * 0.655), Math.round(8 * s), size - Math.round(6 * s), size - Math.round(8 * s));
          drawCoverCraftBorder(Math.round(6 * s), Math.round(8 * s), Math.round(size * 0.345), size - Math.round(8 * s));
        }

        // 5. Pure natural leather surface (ZERO gold squares/cartouches or inner frame lines on covers/flaps!)
        const mapTex = configureColorTexture(new THREE.CanvasTexture(albedoCanvas), options.anisotropy);

        // Full physical leather quad: 2048px 16-bit HalfFloat poresMap + wearMap + aoMap + true 2mm displacementMap!
        const mapCap = Math.min(size, 2048);
        const { poresMap, wearMap, aoMap, displacementMap } = buildLeatherPoreWearAOMaps(
          heightCanvas,
          cfg.normalStrength * 1.45,
          options.anisotropy,
          [0.365, 0.5, 0.635],
          mapCap
        );
        created.push(mapTex, poresMap, wearMap, aoMap, displacementMap);
        material.map = mapTex;
        material.normalMap = poresMap;
        // Crisp 2mm tactile normal depth calibrated so grazing light catches every wrinkle crown & crevice
        const tactileNormalScale = Math.min(1.45, cfg.normalScale * 2.45);
        material.normalScale = new THREE.Vector2(tactileNormalScale, tactileNormalScale);
        material.roughnessMap = wearMap;
        material.roughness = 0.62;
        material.metalnessMap = null;
        material.metalness = 0.02;
        material.aoMap = aoMap;
        material.aoMapIntensity = 0.92;
        if (enableDisp) {
          material.displacementMap = displacementMap;
          material.displacementScale = LEATHER_TERRAIN_2MM_SCALE;
          material.displacementBias = LEATHER_TERRAIN_2MM_BIAS;
        }
        material.clearcoat = cfg.clearcoat;
        material.clearcoatRoughness = cfg.clearcoatRoughness;
        material.sheen = cfg.sheen;
        material.sheenColor = new THREE.Color(cfg.sheenHex);
        material.sheenRoughness = 0.64;
        material.envMapIntensity = 1.38;
        material.needsUpdate = true;

        if (options.innerMaterial) {
          const innerMap = buildLightDesaturatedInnerTexture(albedoCanvas, options.anisotropy);
          created.push(innerMap);
          options.innerMaterial.color.setHex(0xffffff);
          options.innerMaterial.map = innerMap;
          options.innerMaterial.normalMap = poresMap;
          options.innerMaterial.normalScale = new THREE.Vector2(
            cfg.normalScale * 0.42,
            cfg.normalScale * 0.42
          );
          options.innerMaterial.roughness = 0.92;
          options.innerMaterial.metalness = 0.0;
          options.innerMaterial.sheen = 0.46;
          options.innerMaterial.sheenColor = new THREE.Color(0xc8c0b6);
          options.innerMaterial.sheenRoughness = 0.84;
          options.innerMaterial.needsUpdate = true;
        }

        options.onReady();
        return;
      }

      const mapTex = configureColorTexture(new THREE.CanvasTexture(albedoCanvas), options.anisotropy);
      if (cfg.mode === 'split_croc_cowhide') {
        const { poresMap, wearMap, aoMap, displacementMap } = buildLeatherPoreWearAOMaps(
          heightCanvas,
          cfg.normalStrength * 1.4,
          options.anisotropy,
          [0.365, 0.5, 0.635],
          Math.min(size, 2048)
        );
        created.push(mapTex, poresMap, wearMap, aoMap, displacementMap);
        material.map = mapTex;
        material.normalMap = poresMap;
        const nScale = Math.min(1.35, cfg.normalScale * 2.25);
        material.normalScale = new THREE.Vector2(nScale, nScale);
        material.roughnessMap = wearMap;
        material.roughness = 0.68;
        material.aoMap = aoMap;
        material.aoMapIntensity = 0.85;
        if (enableDisp) {
          material.displacementMap = displacementMap;
          material.displacementScale = LEATHER_TERRAIN_2MM_SCALE;
          material.displacementBias = LEATHER_TERRAIN_2MM_BIAS;
        }
        material.needsUpdate = true;
      } else {
        // High-res 1536px 16-bit HalfFloat fur normal & roughness maps
        let furHeightSample = heightCanvas;
        if (heightCanvas.width > 1536) {
          furHeightSample = document.createElement('canvas');
          furHeightSample.width = 1536;
          furHeightSample.height = 1536;
          const fhCtx = furHeightSample.getContext('2d')!;
          fhCtx.imageSmoothingEnabled = true;
          fhCtx.imageSmoothingQuality = 'high';
          fhCtx.drawImage(heightCanvas, 0, 0, 1536, 1536);
        }
        const { normalMap, roughnessMap } = buildNormalAndRoughnessFromCanvas(
          furHeightSample,
          cfg.normalStrength * 1.35,
          cfg.roughMin,
          cfg.roughMax,
          true,
          options.anisotropy
        );
        created.push(mapTex, normalMap, roughnessMap);
        material.map = mapTex;
        material.normalMap = normalMap;
        material.normalScale = new THREE.Vector2(cfg.normalScale * 1.4, cfg.normalScale * 1.4);
        material.roughnessMap = roughnessMap;
        material.roughness = 1.0;
        material.needsUpdate = true;
      }

      if (options.innerMaterial) {
        const innerMap = buildLightDesaturatedInnerTexture(albedoCanvas, options.anisotropy);
        created.push(innerMap);
        options.innerMaterial.color.setHex(0xffffff);
        options.innerMaterial.map = innerMap;
        options.innerMaterial.normalMap = material.normalMap;
        options.innerMaterial.normalScale = new THREE.Vector2(
          cfg.normalScale * 0.4,
          cfg.normalScale * 0.4
        );
        options.innerMaterial.roughness = 0.92;
        options.innerMaterial.metalness = 0.0;
        options.innerMaterial.sheen = 0.42;
        options.innerMaterial.sheenColor = new THREE.Color(0xd0cac2);
        options.innerMaterial.sheenRoughness = 0.84;
        options.innerMaterial.needsUpdate = true;
      }

      options.onReady();
    })
    .catch(() => {});

  return {
    dispose() {
      disposed = true;
      created.forEach((t) => t.dispose());
    },
  };
}

// Mini Vintage Card & Instant Photo tucked beneath the gold binder clip on the espresso leather journal
export function createClippedJournalCardTextures(anisotropy: number): {
  polaroidTex: THREE.CanvasTexture;
  vintageCardTex: THREE.CanvasTexture;
  kraftPaperTex: THREE.CanvasTexture;
  dispose: () => void;
} {
  // 1. Warm minimalist instant Polaroid snapshot
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 256;
  pCanvas.height = 310;
  const pCtx = pCanvas.getContext('2d')!;
  pCtx.fillStyle = '#F4F1EA';
  pCtx.fillRect(0, 0, 256, 310);

  // Soft poetic studio-window silhouette photo inside the frame
  const photoGrad = pCtx.createLinearGradient(18, 18, 238, 240);
  photoGrad.addColorStop(0, '#5A5048');
  photoGrad.addColorStop(0.45, '#8A7B6B');
  photoGrad.addColorStop(1, '#2D2723');
  pCtx.fillStyle = photoGrad;
  pCtx.fillRect(18, 18, 220, 224);

  // Warm sunbeam window glow inside photo
  const sun = pCtx.createRadialGradient(140, 95, 10, 140, 95, 92);
  sun.addColorStop(0, 'rgba(255, 244, 220, 0.72)');
  sun.addColorStop(1, 'rgba(255, 244, 220, 0)');
  pCtx.fillStyle = sun;
  pCtx.fillRect(18, 18, 220, 224);

  // Subtle handwritten Arabic date in bottom Polaroid margin
  pCtx.direction = 'rtl';
  pCtx.textAlign = 'center';
  pCtx.fillStyle = '#574F46';
  pCtx.font = '500 18px Amiri, Tajawal, serif';
  pCtx.fillText('ذكرى صباح هادئ', 128, 282);

  // 2. Cream vintage botanical / archival playing-style card peeking behind the Polaroid
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 340;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#F7F3EA';
  cCtx.fillRect(0, 0, 256, 340);
  cCtx.strokeStyle = '#9D2B2B';
  cCtx.lineWidth = 3;
  cCtx.strokeRect(14, 14, 228, 312);
  cCtx.strokeStyle = '#26221E';
  cCtx.lineWidth = 1.2;
  cCtx.strokeRect(22, 22, 212, 296);

  // Corner motif (diamond + crimson heart/star)
  cCtx.fillStyle = '#9D2B2B';
  cCtx.font = '700 32px serif';
  cCtx.fillText('✦', 30, 56);
  cCtx.fillText('✦', 202, 306);
  cCtx.fillStyle = '#2B241E';
  cCtx.direction = 'rtl';
  cCtx.textAlign = 'center';
  cCtx.font = '700 24px Alexandria, serif';
  cCtx.fillText('رقيم', 128, 175);

  // 3. Speckled kraft paper texture (with async upgrade from user's image_99a4b8e6.png)
  const kCanvas = document.createElement('canvas');
  kCanvas.width = 256;
  kCanvas.height = 256;
  const kCtx = kCanvas.getContext('2d')!;
  kCtx.fillStyle = '#E6DFD1';
  kCtx.fillRect(0, 0, 256, 256);
  const kraftPaperTex = configureColorTexture(new THREE.CanvasTexture(kCanvas), anisotropy);
  loadImageCached(USER_SPECKLED_KRAFT_PAPER_URL)
    .then((img) => {
      kCtx.drawImage(img, 0, 0, 256, 256);
      kraftPaperTex.needsUpdate = true;
    })
    .catch(() => {});

  const polaroidTex = configureColorTexture(new THREE.CanvasTexture(pCanvas), anisotropy);
  const vintageCardTex = configureColorTexture(new THREE.CanvasTexture(cCanvas), anisotropy);

  return {
    polaroidTex,
    vintageCardTex,
    kraftPaperTex,
    dispose() {
      polaroidTex.dispose();
      vintageCardTex.dispose();
      kraftPaperTex.dispose();
    },
  };
}

// Spun radial antique satin-brass PBR (Lathe-spun concentric brush lines + aged patina for AAA brass lamp & instruments!)
export function createBrushedBrassTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
} {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(613);

  const brassGrad = ctx.createLinearGradient(0, 0, 0, h);
  brassGrad.addColorStop(0, '#C59C54');
  brassGrad.addColorStop(0.35, '#DFBE7E');
  brassGrad.addColorStop(0.72, '#CFA862');
  brassGrad.addColorStop(1, '#9E783B');
  ctx.fillStyle = brassGrad;
  ctx.fillRect(0, 0, w, h);

  // Ultra-fine concentric lathe-spun satin brush streaks
  for (let y = 0; y < h; y++) {
    const delta = (rand() - 0.5) * 24;
    ctx.fillStyle =
      delta > 0 ? `rgba(255,244,214,${delta / 95})` : `rgba(82,56,22,${-delta / 95})`;
    ctx.fillRect(0, y, w, 1);
  }

  // Subtle hand-aged antique patina mottling (like museum-grade brushed brass in AAA games!)
  for (let i = 0; i < 95; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const pr = 12 + rand() * 38;
    const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, 'rgba(84, 58, 22, 0.065)');
    g.addColorStop(1, 'rgba(84, 58, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  const map = configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
  const { normalMap, roughnessMap } = buildNormalAndRoughnessFromCanvas(
    canvas,
    1.1,
    0.15,
    0.34,
    true,
    anisotropy
  );

  return {
    map,
    normalMap,
    roughnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

// =========================================================================
// PHOTOGRAPHIC RECTANGULAR AMBIENT-OCCLUSION CONTACT SHADOWS
// =========================================================================
export function createSoftRectShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Layered feathered rounded-rectangle shadow (far more realistic than circles under books & binders!)
  const layers = [
    { pad: 14, blur: 22, alpha: 0.14 },
    { pad: 24, blur: 14, alpha: 0.22 },
    { pad: 34, blur: 7, alpha: 0.28 },
  ];
  for (const l of layers) {
    ctx.save();
    ctx.shadowColor = `rgba(22, 13, 6, ${l.alpha})`;
    ctx.shadowBlur = l.blur;
    ctx.fillStyle = `rgba(22, 13, 6, ${l.alpha})`;
    ctx.beginPath();
    ctx.roundRect(l.pad, l.pad, 256 - l.pad * 2, 256 - l.pad * 2, 16);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSoftCircleShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 120);
  grad.addColorStop(0, 'rgba(22, 13, 6, 0.34)');
  grad.addColorStop(0.55, 'rgba(22, 13, 6, 0.14)');
  grad.addColorStop(1, 'rgba(22, 13, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createPlasterWallTexture(isEvening: boolean, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  if (isEvening) {
    grad.addColorStop(0, '#2B2520');
    grad.addColorStop(1, '#1B1814');
  } else {
    grad.addColorStop(0, '#F7F5F0');
    grad.addColorStop(0.55, '#EFECE6');
    grad.addColorStop(1, '#E6E1D8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

export function createBookmarkTagTexture(label: string, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 220);
  grad.addColorStop(0, '#AA1A2B');
  grad.addColorStop(0.5, '#921423');
  grad.addColorStop(1, '#78101C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 220);

  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  for (let x = 5; x < 160; x += 5) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 220);
    ctx.stroke();
  }

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDF4EE';
  ctx.font = '700 34px Alexandria, Tajawal, sans-serif';
  ctx.fillText(label, 80, 118);

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

// =========================================================================
// LIVE ARABIC CANVAS RENDERERS (Calendar, Binder Notepad, Books, Wall Cards)
// =========================================================================
function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

// LAYER 1: Real Photographic Cotton Paper Surface (warm serene archival cream #F4EFE4)
function drawPaperLayer1Texture(
  ctx: CanvasRenderingContext2D,
  pattern: PaperPattern,
  w: number,
  h: number
) {
  // قاعدة الورق: الخلفية صورة ورق حقيقية، والتسطير فيكتور في الطبقة الثانية
  const photo = paperBackgroundIfReady(pattern === 'parchment' ? PAPER_BG_ANTIQUE : PAPER_BG_CREAM);
  if (photo) {
    const sc = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
    const dw = photo.naturalWidth * sc;
    const dh = photo.naturalHeight * sc;
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.restore();
    return;
  }

  ctx.fillStyle = pattern === 'parchment' ? '#F0E6D2' : '#F4EFE4';
  ctx.fillRect(0, 0, w, h);

  if (cachedCottonPaperImg) {
    ctx.save();
    ctx.globalAlpha = pattern === 'parchment' ? 0.34 : 0.24;
    ctx.drawImage(cachedCottonPaperImg, 0, 0, w, h);
    ctx.restore();
  }

  // Subtle calm warm-cream glaze matching user paper reference
  ctx.fillStyle =
    pattern === 'parchment' ? 'rgba(238, 224, 192, 0.32)' : 'rgba(244, 239, 228, 0.56)';
  ctx.fillRect(0, 0, w, h);
}

// LAYER 2: Pure Resolution-Independent Vector Ruling & Layout Guides
function drawPaperLayer2VectorLayout(
  ctx: CanvasRenderingContext2D,
  pattern: PaperPattern,
  w: number,
  h: number,
  topMargin = 110
) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  if (pattern === 'ruled') {
    ctx.strokeStyle = 'rgba(155, 145, 128, 0.38)';
    ctx.lineWidth = 1.05;
    for (let y = topMargin; y < h - 54; y += 30) {
      ctx.beginPath();
      ctx.moveTo(64, y + 0.5);
      ctx.lineTo(w - 52, y + 0.5);
      ctx.stroke();
    }
  } else if (pattern === 'dotted') {
    ctx.fillStyle = 'rgba(122, 106, 84, 0.32)';
    for (let y = topMargin; y < h - 42; y += 32) {
      for (let x = 54; x < w - 44; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 1.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'grid') {
    ctx.strokeStyle = 'rgba(132, 115, 90, 0.2)';
    ctx.lineWidth = 0.9;
    for (let y = topMargin; y < h - 42; y += 34) {
      ctx.beginPath();
      ctx.moveTo(50, y);
      ctx.lineTo(w - 40, y);
      ctx.stroke();
    }
    for (let x = 50; x < w - 40; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, topMargin);
      ctx.lineTo(x, h - 42);
      ctx.stroke();
    }
  } else if (pattern === 'parchment') {
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, 'rgba(255,250,240,0)');
    grad.addColorStop(1, 'rgba(166,133,86,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(154, 118, 66, 0.34)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(28, 28, w - 56, h - 56);
  }
  ctx.restore();
}

function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  pattern: PaperPattern,
  w: number,
  h: number,
  topMargin = 110,
  agedSeed?: number
) {
  drawPaperLayer1Texture(ctx, typeof agedSeed === 'number' ? 'parchment' : pattern, w, h);
  if (typeof agedSeed === 'number') agePaper(ctx, w, h, agedSeed);
  drawPaperLayer2VectorLayout(ctx, pattern, w, h, topMargin);
}

export function createBookCoverTexture(
  material: CoverMaterial,
  title: string,
  subtitle: string,
  anisotropy: number
): THREE.CanvasTexture {
  const cfg = COVER_MATERIAL_HEX[material];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 700;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = cfg.base;
  ctx.fillRect(0, 0, 512, 700);

  // Dishonored-inspired tactile patina, edge wear & aged bookcloth/leather shading
  const grad = ctx.createLinearGradient(0, 0, 512, 700);
  grad.addColorStop(0, 'rgba(255,244,225,0.09)');
  grad.addColorStop(0.48, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 700);

  const rand = mulberry32(title.length * 37 + material.charCodeAt(0) * 19);
  // Fine cloth/grain weave fibers + weathered organic scuffs
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(rand() * 512, rand() * 700, 1 + rand() * 2.5, 1 + rand() * 2.5);
  }
  for (let i = 0; i < 18; i++) {
    const sx = rand() * 512;
    const sy = rand() * 700;
    const sr = 24 + rand() * 68;
    const scuff = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    scuff.addColorStop(0, rand() > 0.45 ? 'rgba(255,235,205,0.055)' : 'rgba(12,6,2,0.085)');
    scuff.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = scuff;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Quarter-bound dark leather spine band + raised hinge crease (Dishonored dossier aesthetic)
  ctx.fillStyle = cfg.spine;
  ctx.fillRect(0, 0, 82, 700);
  const spineGrad = ctx.createLinearGradient(0, 0, 88, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
  spineGrad.addColorStop(0.75, 'rgba(0,0,0,0.12)');
  spineGrad.addColorStop(0.92, 'rgba(0,0,0,0.44)');
  spineGrad.addColorStop(1, 'rgba(255,240,210,0.12)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 88, 700);

  // Subtle gold/blind-tooled vertical spine seam rule
  ctx.strokeStyle = cfg.foil;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(86, 22);
  ctx.lineTo(86, 678);
  ctx.stroke();

  // Subtle debossed ornate inner border frame
  ctx.strokeStyle = cfg.foil;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(102, 26, 384, 648);
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1;
  ctx.strokeRect(110, 34, 368, 632);
  ctx.globalAlpha = 1;

  // Edge rubbing wear along outer fore-edge & top/bottom borders
  const edgeWear = ctx.createLinearGradient(485, 0, 512, 0);
  edgeWear.addColorStop(0, 'rgba(0,0,0,0)');
  edgeWear.addColorStop(0.75, 'rgba(245,228,198,0.11)');
  edgeWear.addColorStop(1, 'rgba(18,10,4,0.34)');
  ctx.fillStyle = edgeWear;
  ctx.fillRect(485, 0, 27, 700);

  // Vintage stitched archival title label plate (like Dishonored 2 field dossiers)
  ctx.save();
  ctx.fillStyle = 'rgba(244, 236, 218, 0.14)';
  ctx.strokeStyle = cfg.foil;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(138, 286, 312, 166, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Quiet refined Arabic title inside the debossed plate
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = cfg.text;
  ctx.globalAlpha = 0.92;
  ctx.font = '700 31px Alexandria, Tajawal, sans-serif';
  const titleLines = wrapArabicLines(ctx, title, 286, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 294, 348 + idx * 44);
  });

  if (subtitle) {
    ctx.fillStyle = cfg.foil;
    ctx.globalAlpha = 0.8;
    ctx.font = '500 17px Tajawal, sans-serif';
    const subLines = wrapArabicLines(ctx, subtitle, 268, 2);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, 294, 424 + idx * 26);
    });
  }
  ctx.globalAlpha = 1;

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

// Semi-translucent crinkled archival masking tape strip for corkboard cards & blueprints
export function createMaskingTapeTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 72;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(919);

  ctx.clearRect(0, 0, w, h);

  // Torn-edge polygon path
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(w - 10, 7);
  for (let y = 12; y <= h - 10; y += 8) {
    ctx.lineTo(w - 6 - rand() * 9, y);
  }
  ctx.lineTo(w - 9, h - 8);
  ctx.lineTo(10, h - 7);
  for (let y = h - 12; y >= 10; y -= 8) {
    ctx.lineTo(5 + rand() * 9, y);
  }
  ctx.closePath();

  const tapeGrad = ctx.createLinearGradient(0, 0, w, h);
  tapeGrad.addColorStop(0, 'rgba(229, 217, 190, 0.82)');
  tapeGrad.addColorStop(0.5, 'rgba(238, 228, 204, 0.88)');
  tapeGrad.addColorStop(1, 'rgba(218, 204, 174, 0.8)');
  ctx.fillStyle = tapeGrad;
  ctx.fill();

  // Subtle crepe-paper wrinkles
  ctx.strokeStyle = 'rgba(130, 114, 86, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 14; x < w - 14; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + (rand() - 0.5) * 4, h - 8);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

// Architectural Planning Blueprint & Checklist Sheet pinned on the corkboard (inspired by investigation board)
export function createBlueprintSheetTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep Prussian blueprint paper
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#1B365C');
  bg.addColorStop(1, '#122642');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine engineering grid
  ctx.strokeStyle = 'rgba(182, 214, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 24; y < h; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Schematic milestone roadmap lines & geometric nodes
  ctx.strokeStyle = 'rgba(228, 242, 255, 0.78)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.beginPath();
  ctx.arc(145, 205, 68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(145, 205, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(255, 128, 200, 152);
  ctx.beginPath();
  ctx.moveTo(213, 205);
  ctx.lineTo(255, 205);
  ctx.moveTo(255, 178);
  ctx.lineTo(455, 178);
  ctx.moveTo(255, 228);
  ctx.lineTo(455, 228);
  ctx.stroke();

  // Red hand-drawn marker circle & arrow callout
  ctx.strokeStyle = '#D9433B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(354, 202, 76, 36, -0.08, 0, Math.PI * 2);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#E6F2FF';
  ctx.font = '700 22px Alexandria, Tajawal, sans-serif';
  ctx.fillText('مخطط مسار الصحيفة', w - 38, 66);
  ctx.fillStyle = 'rgba(210, 232, 255, 0.78)';
  ctx.font = '500 15px Tajawal, sans-serif';
  ctx.fillText('توزيع الأهداف · المسارات الزمنية · الأولويات', w - 38, 94);

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

export function drawCalendarToCanvas(
  canvas: HTMLCanvasElement,
  state: SahifaState,
  viewYear: number,
  viewMonth: number,
  selectedDate: string
) {
  const ctx = canvas.getContext('2d')!;
  const w = 1024;
  const h = 1024;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  const todayIso = getTodayIso();

  drawPaperPattern(ctx, state.preferences.calendarPaper, w, h, 148);

  const topShadow = ctx.createLinearGradient(0, 0, 0, 44);
  topShadow.addColorStop(0, 'rgba(38, 26, 16, 0.2)');
  topShadow.addColorStop(1, 'rgba(38, 26, 16, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, w, 44);

  ctx.strokeStyle = 'rgba(130, 112, 84, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 22, w - 48, h - 44);

  const monthDate = new Date(viewYear, viewMonth, 1);
  const monthTitle = monthDate.toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' });
  const hijriMeta = formatSahifaDate(new Date(viewYear, viewMonth, 15));

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1E5631';
  ctx.font = '700 40px Alexandria, Tajawal, sans-serif';
  ctx.fillText(monthTitle, w - 54, 86);

  ctx.fillStyle = '#7A6F5E';
  ctx.font = '500 20px Tajawal, sans-serif';
  ctx.fillText(hijriMeta.hijri, w - 54, 118);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#8A7B64';
  ctx.font = '600 18px Alexandria, sans-serif';
  ctx.fillText('صحيفة رقيم', 56, 86);
  const activeCount = state.books.filter((b) => b.activeOnCalendar).length;
  ctx.fillStyle = '#6B6256';
  ctx.font = '500 16px Tajawal, sans-serif';
  ctx.fillText(`${activeCount} خطط نشطة`, 56, 114);

  ctx.strokeStyle = 'rgba(30, 86, 49, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 138);
  ctx.lineTo(w - 48, 138);
  ctx.stroke();

  const weekdays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const gridLeft = 48;
  const gridRight = w - 48;
  const gridTop = 182;
  const gridBottom = h - 48;
  const colW = (gridRight - gridLeft) / 7;

  ctx.textAlign = 'center';
  ctx.font = '700 18px Alexandria, Tajawal, sans-serif';
  for (let c = 0; c < 7; c++) {
    const xCenter = gridRight - (c + 0.5) * colW;
    ctx.fillStyle = c === 5 ? '#1E5631' : '#5D5549';
    ctx.fillText(weekdays[c], xCenter, 166);
  }

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const startDow = firstOfMonth.getDay();
  const startCellDate = new Date(viewYear, viewMonth, 1 - startDow);
  const rows = 6;
  const rowH = (gridBottom - gridTop) / rows;
  const activeBooks = state.books.filter((b) => b.activeOnCalendar);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 7; c++) {
      const idx = r * 7 + c;
      const cellDate = new Date(startCellDate);
      cellDate.setDate(startCellDate.getDate() + idx);
      const iso = dateToIso(cellDate);
      const inMonth = cellDate.getMonth() === viewMonth;
      const isToday = iso === todayIso;
      const isSelected = iso === selectedDate;

      const x = gridRight - (c + 1) * colW;
      const y = gridTop + r * rowH;

      if (isSelected) {
        ctx.fillStyle = 'rgba(30, 86, 49, 0.11)';
        ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      } else if (!inMonth) {
        ctx.fillStyle = 'rgba(130, 118, 98, 0.05)';
        ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      }

      ctx.strokeStyle = 'rgba(148, 134, 110, 0.26)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, colW, rowH);

      const dayNum = cellDate.getDate();
      if (isToday) {
        ctx.fillStyle = '#1E5631';
        ctx.beginPath();
        ctx.arc(x + colW - 22, y + 20, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
      } else {
        ctx.fillStyle = inMonth ? '#2B2620' : '#AAA091';
      }
      ctx.textAlign = 'center';
      ctx.font = isToday ? '700 15px Alexandria, sans-serif' : '600 15px Alexandria, sans-serif';
      ctx.fillText(String(dayNum), x + colW - 22, y + 25);

      let slot = 0;
      for (const book of activeBooks) {
        if (slot >= 3) break;
        const diff = diffDaysIso(book.startDate, iso);
        if (diff >= 0 && diff < book.durationDays) {
          const barY = y + 38 + slot * 16;
          if (barY + 12 < y + rowH - 3) {
            ctx.fillStyle = PLAN_ACCENT_HEX[book.accentColor] || '#1E5631';
            ctx.fillRect(x + 6, barY, colW - 12, 12);
            if (diff === 0 || c === 0) {
              ctx.fillStyle = '#FFFFFF';
              ctx.textAlign = 'right';
              ctx.font = '600 10px Tajawal, sans-serif';
              const shortName = book.name.length > 13 ? `${book.name.slice(0, 12)}…` : book.name;
              ctx.fillText(shortName, x + colW - 10, barY + 9.5);
            }
          }
          slot++;
        }
      }
    }
  }
  ctx.restore();
}

// Shared binder pad dimensions (hand-sewn thread binding)
export const BINDER_RING_ZS = [-0.45, -0.32, -0.19, 0.19, 0.32, 0.45] as const;
export const BINDER_PAD_W = 0.88;
export const BINDER_PAD_D = 1.28;
export const BINDER_HOLE_U = 0.0432;

export function drawBinderPageToCanvas(
  canvas: HTMLCanvasElement,
  book: SahifaBook,
  selectedDate: string,
  sheetNum = 1,
  totalSheets = 100
) {
  const ctx = canvas.getContext('2d')!;
  // Logical vector coordinate space (640x928) scaled crisply to any dynamic 2x Texel-Density canvas size!
  const w = 640;
  const h = 928;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);

  const clampedSheet = Math.max(1, Math.min(totalSheets, Math.round(sheetNum)));
  const diff = diffDaysIso(book.startDate, selectedDate);
  const dayIndex = Math.max(1, Math.min(book.durationDays, diff >= 0 ? diff + 1 : 1));
  const entry = book.pages[clampedSheet] || book.pages[dayIndex];
  const dateIso = entry?.dateIso || addDaysIso(book.startDate, clampedSheet - 1);
  const dateMeta = formatSahifaDate(isoToDate(dateIso));
  const accent = PLAN_ACCENT_HEX[book.accentColor] || '#1E5631';

  drawPaperPattern(ctx, book.paperPattern, w, h, 165, clampedSheet);

  // Authentic hand-sewn book gutter fold shadow (no metal ring punch holes!)
  const gutter = ctx.createLinearGradient(0, 0, 68, 0);
  gutter.addColorStop(0, 'rgba(26, 16, 8, 0.34)');
  gutter.addColorStop(0.28, 'rgba(32, 20, 10, 0.14)');
  gutter.addColorStop(0.65, 'rgba(32, 20, 10, 0.04)');
  gutter.addColorStop(1, 'rgba(32, 20, 10, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, 68, h);

  // Tiny authentic needle-prick shadow notches right at the sewn signature crease edge
  const stitchStations = [-0.47, -0.25, -0.03, 0.03, 0.25, 0.47];
  for (const sz of stitchStations) {
    const sy = ((sz + BINDER_PAD_D * 0.5) / BINDER_PAD_D) * h;
    ctx.fillStyle = 'rgba(28, 17, 9, 0.42)';
    ctx.beginPath();
    ctx.ellipse(2.5, sy, 3.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // LAYER 3: Pure Vector Ink & Arabic Typography (multiply blend, generous margins so zero text clips!)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  const rightPad = w - 52;
  const maxTextW = w - 138;

  ctx.fillStyle = accent;
  ctx.fillRect(rightPad - 6, 48, 7, 50);

  ctx.fillStyle = '#1E1B18';
  ctx.font = '700 29px Alexandria, Tajawal, sans-serif';
  const titleLines = wrapArabicLines(ctx, book.name, maxTextW - 18, 1);
  ctx.fillText(titleLines[0] || book.name, rightPad - 22, 78);

  ctx.fillStyle = '#756C5E';
  ctx.font = '600 17px Tajawal, sans-serif';
  ctx.fillText(`ورقة ${clampedSheet} من ${totalSheets} · ${dateMeta.hijri}`, rightPad - 22, 106);

  ctx.strokeStyle = 'rgba(130, 112, 84, 0.26)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(74, 132);
  ctx.lineTo(rightPad, 132);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '700 20px Alexandria, sans-serif';
  ctx.fillText('مهام وأوراد اليوم', rightPad, 170);

  const completedIds = entry?.completedTaskIds || [];
  book.tasks.slice(0, 4).forEach((task, idx) => {
    const y = 218 + idx * 54;
    const done = completedIds.includes(task.id);

    ctx.strokeStyle = done ? accent : '#9A8E7A';
    ctx.fillStyle = done ? accent : 'transparent';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(rightPad - 24, y - 19, 22, 22, 5);
    ctx.fill();
    ctx.stroke();

    if (done) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(rightPad - 19, y - 8);
      ctx.lineTo(rightPad - 14, y - 3);
      ctx.lineTo(rightPad - 6, y - 13);
      ctx.stroke();
    }

    ctx.fillStyle = done ? '#8A8070' : '#24201B';
    ctx.font = '500 19px Tajawal, sans-serif';
    const taskLines = wrapArabicLines(ctx, task.title, maxTextW - 36, 1);
    ctx.fillText(taskLines[0] || task.title, rightPad - 36, y - 2);
  });

  const noteTop = 462;
  ctx.strokeStyle = 'rgba(130, 112, 84, 0.22)';
  ctx.beginPath();
  ctx.moveTo(74, noteTop);
  ctx.lineTo(rightPad, noteTop);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '700 19px Alexandria, sans-serif';
  ctx.fillText('تدوين اليوم', rightPad, noteTop + 36);

  const noteText =
    entry?.note?.trim() || 'انقر على طرف الورقة لتقليبها وتراكم الأوراق المقلوبة بواقعية على الجهة اليسرى.';
  ctx.fillStyle = entry?.note?.trim() ? '#26221C' : '#857B6C';
  ctx.font = '500 20px Amiri, Tajawal, serif';
  const lines = wrapArabicLines(ctx, noteText, maxTextW, 6);
  lines.forEach((line, idx) => {
    ctx.fillText(line, rightPad, noteTop + 78 + idx * 40);
  });

  // Bottom sheet count indicator (remaining vs total)
  ctx.fillStyle = '#8A7F6E';
  ctx.font = '600 15px Tajawal, sans-serif';
  ctx.fillText(
    book.hashtags.slice(0, 2).join('  ') || `المتبقي ${totalSheets - clampedSheet} ورقة`,
    rightPad,
    h - 38
  );
  ctx.textAlign = 'left';
  ctx.fillStyle = '#6E6354';
  ctx.font = '700 16px Alexandria, Tajawal, sans-serif';
  ctx.fillText(`${clampedSheet} / ${totalSheets}`, 76, h - 38);
  ctx.restore(); // end Layer 3 multiply ink
  ctx.restore(); // end logical vector transform
}

/**
 * Draws the turned left-side sheet of the 6-ring brown binder with ring holes aligned on the RIGHT inner edge,
 * warm reverse cotton rulings, and clear Arabic turned-page numbering so every flipped page stays visibly accounted for.
 */
export function drawBinderLeftTurnedPageToCanvas(
  canvas: HTMLCanvasElement,
  book: SahifaBook,
  turnedCount: number,
  totalSheets = 100
) {
  const ctx = canvas.getContext('2d')!;
  const w = 640;
  const h = 928;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);

  const safeTurned = Math.max(1, Math.min(totalSheets, Math.round(turnedCount)));
  const accent = PLAN_ACCENT_HEX[book.accentColor] || '#1E5631';

  drawPaperPattern(ctx, book.paperPattern, w, h, 140, 1000 + turnedCount);

  // Subtle warm archival tint on turned verso page + right inner ring-gutter shadow
  ctx.fillStyle = 'rgba(235, 224, 204, 0.22)';
  ctx.fillRect(0, 0, w, h);

  const rightGutter = ctx.createLinearGradient(w - 68, 0, w, 0);
  rightGutter.addColorStop(0, 'rgba(32, 20, 10, 0)');
  rightGutter.addColorStop(0.35, 'rgba(32, 20, 10, 0.05)');
  rightGutter.addColorStop(0.72, 'rgba(32, 20, 10, 0.15)');
  rightGutter.addColorStop(1, 'rgba(26, 16, 8, 0.34)');
  ctx.fillStyle = rightGutter;
  ctx.fillRect(w - 68, 0, 68, h);

  // Tiny authentic needle-prick shadow notches right at the sewn signature crease edge
  const stitchStations = [-0.47, -0.25, -0.03, 0.03, 0.25, 0.47];
  for (const sz of stitchStations) {
    const sy = ((sz + BINDER_PAD_D * 0.5) / BINDER_PAD_D) * h;
    ctx.fillStyle = 'rgba(28, 17, 9, 0.42)';
    ctx.beginPath();
    ctx.ellipse(w - 2.5, sy, 3.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arabic header & visible turned-page tally printed crisply on the resting left page
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  const rightEdge = w - 82;
  ctx.fillStyle = accent;
  ctx.font = '700 22px Alexandria, Tajawal, sans-serif';
  ctx.fillText(`صفحة ${safeTurned} (مقلوبة)`, rightEdge, 82);

  ctx.fillStyle = '#7A6F60';
  ctx.font = '500 16px Tajawal, sans-serif';
  ctx.fillText(`الأوراق المقلوبة حتى الآن: ${safeTurned} من ${totalSheets}`, rightEdge, 112);

  ctx.strokeStyle = 'rgba(130, 112, 84, 0.24)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(46, 134);
  ctx.lineTo(rightEdge, 134);
  ctx.stroke();

  // Subtle archival margin note lines
  ctx.fillStyle = '#8F8474';
  ctx.font = '500 17px Amiri, Tajawal, serif';
  ctx.fillText('ملخص الورقة السابقة وملاحظات الهامش', rightEdge, 174);

  // Clean bottom-left corner folio number matching real books
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5E5346';
  ctx.font = '700 18px Alexandria, Tajawal, sans-serif';
  ctx.fillText(`${safeTurned}`, 48, h - 38);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#8A7E6E';
  ctx.font = '500 14px Tajawal, sans-serif';
  ctx.fillText(book.name, rightEdge, h - 38);
  ctx.restore();

  ctx.restore();
}

/**
 * Generates a clean reverse-side warm cream ruled sheet texture (for the back face of turning pages
 * so flipped pages NEVER show mirrored front-side Arabic text!).
 */
export function createReverseRuledPaperTexture(anisotropy: number, withPunchHoles = false): THREE.CanvasTexture {
  const w = 512;
  const h = 740;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F4EFE4';
  ctx.fillRect(0, 0, w, h);

  // Subtle spine gutter shadow along u=0 (which sits at the spine/rings on the turning page mesh!)
  const gutter = ctx.createLinearGradient(0, 0, 44, 0);
  gutter.addColorStop(0, 'rgba(38, 28, 18, 0.2)');
  gutter.addColorStop(0.5, 'rgba(38, 28, 18, 0.04)');
  gutter.addColorStop(1, 'rgba(38, 28, 18, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, 44, h);

  // Clean horizontal ruled lines
  ctx.strokeStyle = 'rgba(155, 145, 128, 0.38)';
  ctx.lineWidth = 1.0;
  for (let y = 78; y <= h - 62; y += 26) {
    ctx.beginPath();
    ctx.moveTo(58, y + 0.5);
    ctx.lineTo(w - 46, y + 0.5);
    ctx.stroke();
  }

  if (withPunchHoles) {
    const holeX = BINDER_HOLE_U * w;
    for (const rz of BINDER_RING_ZS) {
      const holeV = (rz + BINDER_PAD_D * 0.5) / BINDER_PAD_D;
      const hy = holeV * h;
      ctx.fillStyle = '#1E1109';
      ctx.beginPath();
      ctx.arc(holeX, hy, 10.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.55)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(holeX, hy, 10.5, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
    }
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

export function createWallCardTexture(card: WallBoardCard, anisotropy: number): THREE.CanvasTexture {
  const pal = WALL_CARD_PALETTE[card.color] || WALL_CARD_PALETTE.cream;
  const isSticker = card.kind === 'sticker';
  const canvas = document.createElement('canvas');
  canvas.width = isSticker ? 320 : 420;
  canvas.height = isSticker ? 320 : 300;
  const ctx = canvas.getContext('2d')!;

  const tex = configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);

  const renderCard = (img?: HTMLImageElement) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (card.kind === 'sticker') {
      drawBoardStickerOnCanvas(ctx, card.stickerKey, 160, 160, 134);
      tex.needsUpdate = true;
      return;
    }

    if (card.kind === 'photo' && card.imageDataUrl) {
      // Editorial photo frame with caption strip underneath
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 420, 300);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 412, 292);
      const pad = 16;
      const frameW = 420 - pad * 2;
      const frameH = 224;
      ctx.fillStyle = '#ECE7DF';
      ctx.fillRect(pad, pad, frameW, frameH);
      if (img && img.naturalWidth > 0) {
        const ir = img.naturalWidth / img.naturalHeight;
        const fr = frameW / frameH;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (ir > fr) {
          sw = img.naturalHeight * fr;
          sx = (img.naturalWidth - sw) * 0.5;
        } else {
          sh = img.naturalWidth / fr;
          sy = (img.naturalHeight - sh) * 0.5;
        }
        ctx.drawImage(img, sx, sy, sw, sh, pad, pad, frameW, frameH);
      }
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#25211B';
      ctx.font = '700 22px Alexandria, Tajawal, sans-serif';
      ctx.fillText(card.title || 'صورة', 400, 274);
      tex.needsUpdate = true;
      return;
    }

    if (card.kind === 'paper') {
      // Crisp cotton ruled paper sheet with vertical red margin & subtle clip header
      ctx.fillStyle = '#FCFBF7';
      ctx.fillRect(0, 0, 420, 300);
      ctx.strokeStyle = '#D9D2C4';
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, 414, 294);
      // Soft horizontal rules
      ctx.strokeStyle = 'rgba(94, 126, 162, 0.24)';
      ctx.lineWidth = 1.4;
      for (let y = 76; y <= 274; y += 33) {
        ctx.beginPath();
        ctx.moveTo(16, y);
        ctx.lineTo(404, y);
        ctx.stroke();
      }
      // Subtle warm rose vertical margin on the right (RTL notebook sheet)
      ctx.strokeStyle = 'rgba(196, 98, 92, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(372, 14);
      ctx.lineTo(372, 286);
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#26231F';
      ctx.font = '700 25px Alexandria, Tajawal, sans-serif';
      ctx.fillText(card.title || 'ورقة', 358, 56);
      ctx.fillStyle = '#3B3630';
      ctx.font = '500 20px Tajawal, sans-serif';
      const lines = wrapArabicLines(ctx, card.body, 330, 5);
      lines.forEach((line, idx) => {
        ctx.fillText(line, 358, 102 + idx * 33);
      });
      tex.needsUpdate = true;
      return;
    }

    if (card.kind === 'notebook') {
      // Bound mini journal card with dark stitched spine band + bookmark ribbon + framed title plaque
      ctx.fillStyle = '#F2EBE0';
      ctx.fillRect(0, 0, 420, 300);
      // Right-hand bound leather spine strip (Arabic book opens RTL)
      ctx.fillStyle = '#4B3222';
      ctx.fillRect(366, 0, 54, 300);
      ctx.strokeStyle = '#C9A356';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(356, 14);
      ctx.lineTo(356, 286);
      ctx.stroke();
      ctx.setLineDash([]);
      // Subtle vertical elastic closure band on the left
      ctx.fillStyle = '#2B221B';
      ctx.fillRect(42, 0, 14, 300);
      // Crimson bookmark ribbon tab at bottom
      ctx.fillStyle = '#8F2937';
      ctx.fillRect(190, 266, 26, 34);
      // Border
      ctx.strokeStyle = '#B7A286';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 412, 292);
      // Framed cream title plaque
      ctx.fillStyle = '#FCF9F2';
      ctx.fillRect(82, 46, 248, 184);
      ctx.strokeStyle = '#C9A356';
      ctx.lineWidth = 2;
      ctx.strokeRect(86, 50, 240, 176);

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#3A2618';
      ctx.font = '700 26px Alexandria, Tajawal, sans-serif';
      ctx.fillText(card.title || 'دفتر', 310, 96);
      ctx.fillStyle = '#57483A';
      ctx.font = '500 20px Tajawal, sans-serif';
      const lines = wrapArabicLines(ctx, card.body, 212, 3);
      lines.forEach((line, idx) => {
        ctx.fillText(line, 310, 138 + idx * 32);
      });
      tex.needsUpdate = true;
      return;
    }

    if (card.kind === 'folder') {
      // Warm kraft manila paper folder with top index tab & inner peeking sheet
      ctx.fillStyle = '#CFA773';
      ctx.fillRect(0, 34, 420, 266);
      // Top-right folder index tab
      ctx.fillStyle = '#D9B684';
      ctx.beginPath();
      ctx.moveTo(230, 34);
      ctx.lineTo(246, 8);
      ctx.lineTo(404, 8);
      ctx.lineTo(418, 34);
      ctx.closePath();
      ctx.fill();
      // Inner peeking white document sheet along top
      ctx.fillStyle = '#FCFBF6';
      ctx.fillRect(24, 24, 210, 28);
      ctx.strokeStyle = '#DCD4C5';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(24, 24, 210, 28);
      // Front kraft pocket cover
      ctx.fillStyle = '#DFBC8C';
      ctx.fillRect(0, 44, 420, 256);
      ctx.strokeStyle = '#A88250';
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 45, 414, 252);
      // Cream archival label patch
      ctx.fillStyle = '#FAF5EA';
      ctx.fillRect(46, 88, 328, 166);
      ctx.strokeStyle = '#C4A576';
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 88, 328, 166);

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#4A341C';
      ctx.font = '700 26px Alexandria, Tajawal, sans-serif';
      ctx.fillText(card.title || 'ملف أوراق', 356, 134);
      ctx.fillStyle = '#5F4B35';
      ctx.font = '500 20px Tajawal, sans-serif';
      const lines = wrapArabicLines(ctx, card.body, 294, 3);
      lines.forEach((line, idx) => {
        ctx.fillText(line, 356, 174 + idx * 32);
      });
      tex.needsUpdate = true;
      return;
    }

    if (card.kind === 'leather') {
      // Hand-stitched full-grain espresso leather card with warm gold embossed title
      const grad = ctx.createLinearGradient(0, 0, 420, 300);
      grad.addColorStop(0, '#4A2C1D');
      grad.addColorStop(0.55, '#3B2216');
      grad.addColorStop(1, '#2D1910');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 420, 300);

      // Subtle warm leather perimeter saddle-stitching
      ctx.strokeStyle = '#C79B59';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([9, 7]);
      ctx.strokeRect(16, 16, 388, 268);
      ctx.setLineDash([]);

      // Inner blind-debossed frame
      ctx.strokeStyle = 'rgba(218, 178, 112, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(28, 28, 364, 244);

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#E8C680';
      ctx.font = '700 28px Alexandria, Tajawal, sans-serif';
      ctx.fillText(card.title || 'بطاقة جلدية', 370, 96);
      ctx.fillStyle = '#E6D6BC';
      ctx.font = '500 21px Tajawal, sans-serif';
      const lines = wrapArabicLines(ctx, card.body, 322, 4);
      lines.forEach((line, idx) => {
        ctx.fillText(line, 370, 140 + idx * 34);
      });
      tex.needsUpdate = true;
      return;
    }

    if (card.kind === 'tag') {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, 420, 300);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 404, 284);
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.ink;
      ctx.font = '700 44px Alexandria, Tajawal, sans-serif';
      ctx.fillText(card.title || 'عنوان', 210, 152);
      if (card.body) {
        ctx.fillStyle = pal.accent;
        ctx.font = '500 22px Tajawal, sans-serif';
        ctx.fillText(card.body.slice(0, 44), 210, 210);
      }
      tex.needsUpdate = true;
      return;
    }

    // Default: 'note' sticky note card
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, 420, 300);

    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, 420, 12);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 20, 400, 270);

    ctx.strokeStyle = 'rgba(110, 95, 74, 0.14)';
    ctx.lineWidth = 1.5;
    for (let y = 128; y < 270; y += 36) {
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(394, y);
      ctx.stroke();
    }

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';

    ctx.fillStyle = pal.accent;
    ctx.font = '700 28px Alexandria, Tajawal, sans-serif';
    ctx.fillText(card.title, 390, 82);

    ctx.fillStyle = pal.ink;
    ctx.font = '500 22px Tajawal, sans-serif';
    const lines = wrapArabicLines(ctx, card.body, 360, 4);
    lines.forEach((line, idx) => {
      ctx.fillText(line, 390, 124 + idx * 36);
    });
    tex.needsUpdate = true;
  };

  renderCard();

  if (card.kind === 'photo' && card.imageDataUrl && typeof Image !== 'undefined') {
    const img = new Image();
    const endLoad = trackLoad();
    img.onload = () => {
      renderCard(img);
      endLoad();
    };
    img.onerror = endLoad;
    img.src = card.imageDataUrl;
  }

  return tex;
}

export interface BoardPageSpec {
  page: number;
  numeral: string;
  label: string;
  subtitle: string;
  accent: string;
}

export const BOARD_PAGE_SPECS: BoardPageSpec[] = [
  { page: 1, numeral: '1', label: 'فلين', subtitle: 'اللوح الأساسي', accent: '#C9A356' },
  { page: 2, numeral: '2', label: 'بيضاء سادة', subtitle: 'سبورة بيضاء سادة', accent: '#E5E8EC' },
  { page: 3, numeral: '3', label: 'مربعات', subtitle: 'سبورة مربعات', accent: '#7CA3C8' },
  { page: 4, numeral: '4', label: 'نقط', subtitle: 'سبورة نقط', accent: '#8FA69A' },
  { page: 5, numeral: '5', label: 'ورق كاملة', subtitle: 'سبورة ورق كاملة', accent: '#D5C09A' },
];

/**
 * Tactile engraved numeric brass/wood keycap texture for each push-button
 * mounted on the top wooden frame of the wall board (numbers only: 1..5).
 */
export function createBoardButtonCapTexture(
  spec: BoardPageSpec,
  isActive: boolean,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  // Transparent background — crisp floating numeral ONLY (no box, no fill, no bezel)
  ctx.clearRect(0, 0, 160, 112);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isActive ? '#F5C96B' : '#EFE7D8';
  ctx.font = `${isActive ? '800' : '600'} 66px "JetBrains Mono", Alexandria, sans-serif`;
  ctx.fillText(spec.numeral, 80, 52);

  if (isActive) {
    ctx.fillStyle = '#F5C96B';
    ctx.fillRect(54, 90, 52, 6);
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);
}

/**
 * High-resolution completely blank pull-down board surface textures (Pages 2..5).
 * Zero text, zero headers, zero sample content — pure clean surfaces:
 *   2 = Plain white whiteboard (سبورة بيضاء سادة)
 *   3 = Square graph grid board (سبورة مربعات)
 *   4 = Precision dot-grid board (سبورة نقط)
 *   5 = Full warm archival paper sheet (سبورة ورق كاملة)
 */
export const WHITEBOARD_TEMPLATE_URL = './mastoor/aistudio/image_a1daf3b3.png';
export const WHITEBOARD_TEMPLATE_CROP = {
  sxFrac: 0.074,
  syFrac: 0.254,
  swFrac: 0.922,
  shFrac: 0.498,
};

export function createDropBoardPanelTexture(
  pageNum: number,
  anisotropy: number,
  onReady?: () => void
): THREE.CanvasTexture {
  // Exact 9:6 aspect ratio canvas matching the 9:6 wall board dimensions (1800 / 1200 = 9 / 6)
  const w = 1800;
  const h = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const tex = configureColorTexture(new THREE.CanvasTexture(canvas), anisotropy);

  if (pageNum === 2) {
    // Page 2: Clean satin-white board hosting the user's attached visual multi-column whiteboard template
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#FAFBFA');
    bg.addColorStop(0.5, '#F6F7F6');
    bg.addColorStop(1, '#F1F2F0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (typeof Image !== 'undefined') {
      const img = new Image();
      const endTemplateLoad = trackLoad();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          const sx = img.naturalWidth * WHITEBOARD_TEMPLATE_CROP.sxFrac;
          const sy = img.naturalHeight * WHITEBOARD_TEMPLATE_CROP.syFrac;
          const sw = img.naturalWidth * WHITEBOARD_TEMPLATE_CROP.swFrac;
          const sh = img.naturalHeight * WHITEBOARD_TEMPLATE_CROP.shFrac;
          const padX = 24;
          const padY = 18;
          const dstW = w - padX * 2;
          const dstH = h - padY * 2;
          // Fit template cleanly inside the satin white board preserving exact proportions
          const srcAspect = sw / sh;
          const dstAspect = dstW / dstH;
          let drawW = dstW;
          let drawH = dstH;
          let drawX = padX;
          let drawY = padY;
          if (srcAspect > dstAspect) {
            drawH = dstW / srcAspect;
            drawY = padY + (dstH - drawH) * 0.5;
          } else {
            drawW = dstH * srcAspect;
            drawX = padX + (dstW - drawW) * 0.5;
          }
          ctx.fillStyle = '#F9FAF8';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, sx, sy, sw, sh, drawX, drawY, drawW, drawH);
          tex.needsUpdate = true;
          onReady?.();
        }
        endTemplateLoad();
      };
      img.onerror = endTemplateLoad;
      img.src = WHITEBOARD_TEMPLATE_URL;
    }
    return tex;
  } else if (pageNum === 3) {
    // Page 3: Pure blank square-grid board (سبورة مربعات — فارغة تماماً)
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#FBFCFA');
    bg.addColorStop(1, '#F3F5F2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const step = 32;
    const majorEvery = 5;

    // Fine minor square grid edge-to-edge
    ctx.strokeStyle = 'rgba(96, 120, 146, 0.22)';
    ctx.lineWidth = 1;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }

    // Subtle major square grid lines every 5 squares
    ctx.strokeStyle = 'rgba(72, 98, 126, 0.36)';
    ctx.lineWidth = 1.5;
    for (let x = step * majorEvery; x < w; x += step * majorEvery) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = step * majorEvery; y < h; y += step * majorEvery) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
  } else if (pageNum === 4) {
    // Page 4: Pure blank dot-grid board (سبورة نقط — فارغة تماماً)
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#FCFBF8');
    bg.addColorStop(1, '#F4F2EC');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const step = 36;
    ctx.fillStyle = 'rgba(78, 88, 98, 0.44)';
    for (let y = 26; y <= h - 22; y += step) {
      for (let x = 28; x <= w - 24; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Page 5: Full blank warm archival cotton paper sheet (سبورة ورق كاملة — فارغة تماماً)
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#F5EFE2');
    bg.addColorStop(0.5, '#EFE7D6');
    bg.addColorStop(1, '#EAE0CC');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm radial paper luminance variation
    const paperGlow = ctx.createRadialGradient(w * 0.5, h * 0.46, 80, w * 0.5, h * 0.46, w * 0.62);
    paperGlow.addColorStop(0, 'rgba(255, 252, 244, 0.34)');
    paperGlow.addColorStop(1, 'rgba(182, 162, 130, 0.14)');
    ctx.fillStyle = paperGlow;
    ctx.fillRect(0, 0, w, h);

    // Organic fine cotton-paper fiber texture & speckles (deterministic)
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 3600; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const dark = rand() > 0.45;
      ctx.fillStyle = dark ? 'rgba(128, 108, 82, 0.065)' : 'rgba(255, 253, 248, 0.16)';
      ctx.fillRect(fx, fy, 1 + rand() * 2.2, 1 + rand() * 1.4);
    }
    ctx.strokeStyle = 'rgba(138, 118, 90, 0.055)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 420; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const ang = rand() * Math.PI * 2;
      const len = 6 + rand() * 14;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  // Subtle top roller-slot cast shadow + bottom weighted-dowel shadow for realistic 3D depth
  const topShade = ctx.createLinearGradient(0, 0, 0, 28);
  topShade.addColorStop(0, 'rgba(30, 20, 10, 0.24)');
  topShade.addColorStop(1, 'rgba(30, 20, 10, 0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, w, 28);

  const botShade = ctx.createLinearGradient(0, h - 20, 0, h);
  botShade.addColorStop(0, 'rgba(30, 20, 10, 0)');
  botShade.addColorStop(1, 'rgba(30, 20, 10, 0.14)');
  ctx.fillStyle = botShade;
  ctx.fillRect(0, h - 20, w, 20);

  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

