import * as THREE from 'three';
import { get as idbGet, set as idbSet } from 'idb-keyval';

const _box = new THREE.Box3();
const _corner = new THREE.Vector3();

/**
 * Projects all 8 corners of an object's world-space bounding box into screen pixels
 * so we can match Texel Density at exactly 2x screen area (zero PoT clamping!).
 */
export function computeProjectedScreenSize(
  object: THREE.Object3D,
  camera: THREE.Camera,
  viewportW: number,
  viewportH: number
): { width: number; height: number } {
  object.updateWorldMatrix(true, false);
  _box.setFromObject(object);
  if (_box.isEmpty()) return { width: 0, height: 0 };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const { min, max } = _box;
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        _corner.set(
          ix === 0 ? min.x : max.x,
          iy === 0 ? min.y : max.y,
          iz === 0 ? min.z : max.z
        );
        _corner.project(camera);
        if (_corner.x < minX) minX = _corner.x;
        if (_corner.x > maxX) maxX = _corner.x;
        if (_corner.y < minY) minY = _corner.y;
        if (_corner.y > maxY) maxY = _corner.y;
      }
    }
  }

  const ndcW = Math.max(0, Math.min(2.4, maxX - minX));
  const ndcH = Math.max(0, Math.min(2.4, maxY - minY));

  return {
    width: Math.round((ndcW * 0.5) * viewportW),
    height: Math.round((ndcH * 0.5) * viewportH),
  };
}

/**
 * Pure high-quality bitmap resizing via native createImageBitmap (resizeQuality: 'high'),
 * preserving exact original aspect ratio without Power-of-Two clamping or block compression.
 */
export async function resampleImagePure(
  source: HTMLImageElement | ImageBitmap,
  targetW: number,
  targetH: number
): Promise<HTMLCanvasElement> {
  const w = Math.max(16, Math.round(targetW));
  const h = Math.max(16, Math.round(targetH));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(source, {
        resizeWidth: w,
        resizeHeight: h,
        resizeQuality: 'high',
      });
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      return canvas;
    } catch {
      // Fallback to high-quality 2D canvas drawImage
    }
  }
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

/**
 * Lossless IndexedDB texture disk cache using idb-keyval so uploaded/master images stay crisp.
 */
export async function cacheLosslessTextureBlob(key: string, blob: Blob): Promise<void> {
  try {
    await idbSet(`sahifa_tex_v1:${key}`, blob);
  } catch {
    // Ignore storage quota or private-mode IndexedDB errors gracefully
  }
}

export async function getCachedLosslessTextureBlob(key: string): Promise<Blob | undefined> {
  try {
    return await idbGet<Blob>(`sahifa_tex_v1:${key}`);
  } catch {
    return undefined;
  }
}

/**
 * Dynamic Pure 2x Texel-Density CanvasTexture manager.
 * - Matches target resolution to 2x projected screen pixels while preserving exact physical aspect ratio.
 * - Never clamps to Power-of-Two.
 * - Immediately calls previousTexture.dispose() whenever resolution shifts to keep VRAM clean on iPad/Desktop.
 */
export class PureTexelCanvasSlot {
  private currentTex: THREE.CanvasTexture;
  private currentW: number;
  private currentH: number;
  private readonly aspect: number; // width / height
  private readonly minW: number;
  private readonly maxWDesktop: number;
  private readonly maxWMobile: number;
  private readonly anisotropy: number;
  private readonly drawFn: (canvas: HTMLCanvasElement) => void;

  constructor(options: {
    initialWidth: number;
    aspect: number;
    minWidth: number;
    maxWidthDesktop: number;
    maxWidthMobile: number;
    anisotropy: number;
    draw: (canvas: HTMLCanvasElement) => void;
  }) {
    this.aspect = options.aspect;
    this.minW = options.minWidth;
    this.maxWDesktop = options.maxWidthDesktop;
    this.maxWMobile = options.maxWidthMobile;
    this.anisotropy = Math.max(1, options.anisotropy);
    this.drawFn = options.draw;

    this.currentW = Math.round(options.initialWidth);
    this.currentH = Math.round(this.currentW / this.aspect);
    this.currentTex = this.buildTexture(this.currentW, this.currentH);
  }

  private buildTexture(w: number, h: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    this.drawFn(canvas);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.anisotropy;
    tex.needsUpdate = true;
    return tex;
  }

  get texture(): THREE.CanvasTexture {
    return this.currentTex;
  }

  /** Redraws content in-place at the current matched 2x resolution. */
  redrawContent() {
    const canvas = this.currentTex.image as HTMLCanvasElement;
    if (!canvas) return;
    this.drawFn(canvas);
    this.currentTex.needsUpdate = true;
  }

  /**
   * Checks projected screen size of the mesh; if 2x target width differs by >18%,
   * rebuilds a fresh pure RGBA8 CanvasTexture at exact 2x aspect-matched size and disposes old VRAM immediately!
   */
  syncWithScreenProjection(
    mesh: THREE.Object3D,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    isIPadOrMobile: boolean,
    targetMaterial: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
    uncapped = false
  ): boolean {
    const projected = computeProjectedScreenSize(mesh, camera, viewportW, viewportH);
    if (projected.width < 24 && projected.height < 24) return false;

    const maxW = uncapped
      ? 4096
      : isIPadOrMobile
        ? this.maxWMobile
        : this.maxWDesktop;
    const multiplier = uncapped ? 2.6 : 2.0;
    // Match 2x+ screen pixels along dominant axis while strictly preserving original physical aspect ratio
    const desiredFromW = projected.width * multiplier;
    const desiredFromH = projected.height * multiplier * this.aspect;
    const desiredW = Math.max(
      this.minW,
      Math.min(maxW, Math.round(Math.max(desiredFromW, desiredFromH)))
    );

    const ratioDelta = Math.abs(desiredW - this.currentW) / Math.max(1, this.currentW);
    if (ratioDelta < 0.14) return false;

    const nextW = desiredW;
    const nextH = Math.max(16, Math.round(nextW / this.aspect));
    const prevTex = this.currentTex;
    const nextTex = this.buildTexture(nextW, nextH);

    this.currentW = nextW;
    this.currentH = nextH;
    this.currentTex = nextTex;

    targetMaterial.map = nextTex;
    targetMaterial.needsUpdate = true;

    // Immediately free previous resolution from GPU VRAM!
    prevTex.dispose();
    return true;
  }

  dispose() {
    this.currentTex.dispose();
  }
}
