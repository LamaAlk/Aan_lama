export type StickerFrameShape = 'contour' | 'rounded' | 'circle';

export interface ExtractedStickerElement {
  id: string;
  dataUrl: string;
  width: number;
  height: number;
  x: number;
  y: number;
  pixelCount: number;
}

const MAX_DIM = 560;

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة'));
    img.src = src;
  });
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function detectBackgroundColors(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  samplePoint?: { x: number; y: number } | null
): [number, number, number][] {
  if (samplePoint) {
    const sx = Math.max(0, Math.min(w - 1, Math.round(samplePoint.x)));
    const sy = Math.max(0, Math.min(h - 1, Math.round(samplePoint.y)));
    const idx = (sy * w + sx) * 4;
    if (data[idx + 3] > 15) {
      return [[data[idx], data[idx + 1], data[idx + 2]]];
    }
  }

  const pts: [number, number][] = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)],
    [w - 1, Math.floor(h / 2)],
  ];

  const colors: [number, number, number][] = [];
  for (const [x, y] of pts) {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] > 20) {
      const rgb: [number, number, number] = [data[idx], data[idx + 1], data[idx + 2]];
      const alreadyClose = colors.some(
        (c) => colorDist(c[0], c[1], c[2], rgb[0], rgb[1], rgb[2]) < 26
      );
      if (!alreadyClose) colors.push(rgb);
    }
  }
  if (colors.length === 0) colors.push([255, 255, 255]);
  return colors;
}

export async function normalizeImageFile(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);
  const scale = Math.min(1, MAX_DIM / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || 300) * scale));
  const h = Math.max(1, Math.round((img.height || 300) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: rawDataUrl, width: w, height: h };
  ctx.drawImage(img, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h };
}

export function applyAutoBackgroundRemoval(
  sourceImageData: ImageData,
  tolerance: number,
  removeInnerBg: boolean,
  samplePoint?: { x: number; y: number } | null
): ImageData {
  const w = sourceImageData.width;
  const h = sourceImageData.height;
  const out = new ImageData(new Uint8ClampedArray(sourceImageData.data), w, h);
  const data = out.data;

  const targetColors = detectBackgroundColors(data, w, h, samplePoint);
  const feather = 18;
  const maxDist = tolerance + feather;

  const minColorDist = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    let best = Infinity;
    for (const tc of targetColors) {
      const d = colorDist(r, g, b, tc[0], tc[1], tc[2]);
      if (d < best) best = d;
    }
    return best;
  };

  if (removeInnerBg) {
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      if (data[idx + 3] === 0) continue;
      const d = minColorDist(idx);
      if (d <= tolerance) {
        data[idx + 3] = 0;
      } else if (d < maxDist) {
        const factor = (d - tolerance) / feather;
        data[idx + 3] = Math.round(data[idx + 3] * factor);
      }
    }
  } else {
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const p = y * w + x;
      if (visited[p]) return;
      const idx = p * 4;
      if (data[idx + 3] <= 8) {
        visited[p] = 1;
        queue[tail++] = p;
        return;
      }
      if (minColorDist(idx) <= maxDist) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      tryEnqueue(x, 0);
      tryEnqueue(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      tryEnqueue(0, y);
      tryEnqueue(w - 1, y);
    }
    if (samplePoint) {
      tryEnqueue(Math.round(samplePoint.x), Math.round(samplePoint.y));
    }

    while (head < tail) {
      const p = queue[head++];
      const idx = p * 4;
      const d = minColorDist(idx);
      if (data[idx + 3] > 0) {
        if (d <= tolerance) {
          data[idx + 3] = 0;
        } else if (d < maxDist) {
          const factor = (d - tolerance) / feather;
          data[idx + 3] = Math.min(data[idx + 3], Math.round(data[idx + 3] * factor));
          continue;
        }
      }
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) tryEnqueue(x - 1, y);
      if (x < w - 1) tryEnqueue(x + 1, y);
      if (y > 0) tryEnqueue(x, y - 1);
      if (y < h - 1) tryEnqueue(x, y + 1);
    }
  }

  return out;
}

export function paintBrushSegment(
  origData: ImageData,
  workData: ImageData,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  mode: 'erase' | 'restore'
): void {
  const w = workData.width;
  const h = workData.height;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1.5, radius * 0.28)));
  const rSq = radius * radius;
  const innerSq = Math.max(0, (radius - 2) * (radius - 2));

  for (let s = 0; s <= steps; s++) {
    const cx = Math.round(x0 + ((x1 - x0) * s) / steps);
    const cy = Math.round(y0 + ((y1 - y0) * s) / steps);
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(w - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(h - 1, Math.ceil(cy + radius));

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const dx = px - cx;
        const dy = py - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;

        const idx = (py * w + px) * 4;
        const soft =
          dSq <= innerSq
            ? 1
            : Math.max(0, Math.min(1, 1 - (Math.sqrt(dSq) - (radius - 2)) / 2));

        if (mode === 'erase') {
          const targetAlpha = Math.round(workData.data[idx + 3] * (1 - soft));
          if (targetAlpha < workData.data[idx + 3]) {
            workData.data[idx + 3] = targetAlpha;
          }
        } else {
          // Restore RGB + original alpha smoothly
          workData.data[idx] = origData.data[idx];
          workData.data[idx + 1] = origData.data[idx + 1];
          workData.data[idx + 2] = origData.data[idx + 2];
          const restoredAlpha = Math.round(
            workData.data[idx + 3] + (origData.data[idx + 3] - workData.data[idx + 3]) * soft
          );
          if (restoredAlpha > workData.data[idx + 3]) {
            workData.data[idx + 3] = restoredAlpha;
          }
        }
      }
    }
  }
}

export function extractConnectedElements(
  workData: ImageData,
  autoRemoveBgIfOpaque = true,
  tolerance = 40
): ExtractedStickerElement[] {
  const w = workData.width;
  const h = workData.height;

  // Check if the canvas still has a mostly-opaque background
  let opaqueCount = 0;
  for (let i = 0; i < w * h; i++) {
    if (workData.data[i * 4 + 3] > 20) opaqueCount++;
  }

  const effectiveData =
    autoRemoveBgIfOpaque && opaqueCount / (w * h) > 0.92
      ? applyAutoBackgroundRemoval(workData, tolerance, false, null)
      : workData;

  const data = effectiveData.data;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const minPixels = Math.max(36, Math.round(w * h * 0.0018));

  const rawComponents: {
    pixels: number[];
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }[] = [];

  for (let startP = 0; startP < w * h; startP++) {
    if (visited[startP] || data[startP * 4 + 3] <= 24) continue;

    let head = 0;
    let tail = 0;
    visited[startP] = 1;
    queue[tail++] = startP;

    const pixels: number[] = [];
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    while (head < tail) {
      const p = queue[head++];
      pixels.push(p);
      const x = p % w;
      const y = (p - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      // 8-connected neighbors so thin parts stay unified
      for (let ny = y - 1; ny <= y + 1; ny++) {
        if (ny < 0 || ny >= h) continue;
        for (let nx = x - 1; nx <= x + 1; nx++) {
          if (nx < 0 || nx >= w) continue;
          const np = ny * w + nx;
          if (!visited[np] && data[np * 4 + 3] > 24) {
            visited[np] = 1;
            queue[tail++] = np;
          }
        }
      }
    }

    if (pixels.length >= minPixels) {
      rawComponents.push({ pixels, minX, minY, maxX, maxY });
    }
  }

  // Sort top-to-bottom (row-grouped), right-to-left
  rawComponents.sort((a, b) => {
    const rowDiff = Math.floor(a.minY / 40) - Math.floor(b.minY / 40);
    if (rowDiff !== 0) return rowDiff;
    return b.minX - a.minX;
  });

  return rawComponents.slice(0, 24).map((comp, idx) => {
    const pad = 4;
    const sx = Math.max(0, comp.minX - pad);
    const sy = Math.max(0, comp.minY - pad);
    const cw = Math.min(w - sx, comp.maxX - comp.minX + 1 + pad * 2);
    const ch = Math.min(h - sy, comp.maxY - comp.minY + 1 + pad * 2);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cw;
    outCanvas.height = ch;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) {
      const outImg = outCtx.createImageData(cw, ch);
      for (const p of comp.pixels) {
        const px = p % w;
        const py = (p - px) / w;
        const ox = px - sx;
        const oy = py - sy;
        if (ox >= 0 && ox < cw && oy >= 0 && oy < ch) {
          const srcIdx = p * 4;
          const dstIdx = (oy * cw + ox) * 4;
          outImg.data[dstIdx] = data[srcIdx];
          outImg.data[dstIdx + 1] = data[srcIdx + 1];
          outImg.data[dstIdx + 2] = data[srcIdx + 2];
          outImg.data[dstIdx + 3] = data[srcIdx + 3];
        }
      }
      outCtx.putImageData(outImg, 0, 0);
    }

    return {
      id: `elem_${Date.now()}_${idx}`,
      dataUrl: outCanvas.toDataURL('image/png'),
      width: cw,
      height: ch,
      x: sx,
      y: sy,
      pixelCount: comp.pixels.length,
    };
  });
}

function trimImageDataToCanvas(imgData: ImageData): HTMLCanvasElement {
  const w = imgData.width;
  const h = imgData.height;
  const data = imgData.data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = w;
  fullCanvas.height = h;
  const fullCtx = fullCanvas.getContext('2d');
  if (fullCtx) fullCtx.putImageData(imgData, 0, 0);

  if (maxX < minX || maxY < minY) return fullCanvas;

  const pad = 4;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const outCtx = out.getContext('2d');
  if (outCtx) outCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

function applyContourStickerOutline(
  source: HTMLCanvasElement,
  thickness: number,
  color: string
): HTMLCanvasElement {
  const r = Math.max(1, Math.min(28, Math.round(thickness)));
  const out = document.createElement('canvas');
  out.width = source.width + r * 2;
  out.height = source.height + r * 2;
  const ctx = out.getContext('2d');
  if (!ctx) return source;

  const sil = document.createElement('canvas');
  sil.width = source.width;
  sil.height = source.height;
  const sCtx = sil.getContext('2d');
  if (!sCtx) return source;

  sCtx.drawImage(source, 0, 0);
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = color;
  sCtx.fillRect(0, 0, sil.width, sil.height);

  const steps = Math.max(18, r * 3);
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, r + Math.cos(angle) * r, r + Math.sin(angle) * r);
  }
  if (r > 6) {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      ctx.drawImage(sil, r + Math.cos(angle) * (r * 0.5), r + Math.sin(angle) * (r * 0.5));
    }
  }

  ctx.drawImage(source, r, r);
  return out;
}

export function exportStickerOutputUrls(
  workData: ImageData,
  hasFrame: boolean,
  frameShape: StickerFrameShape,
  frameWidth: number,
  frameColor: string
): { cutoutDataUrl: string; finalDataUrl: string } {
  const trimmed = trimImageDataToCanvas(workData);
  const cutoutDataUrl = trimmed.toDataURL('image/png');

  if (hasFrame && frameShape === 'contour' && frameWidth > 0) {
    const outlined = applyContourStickerOutline(trimmed, frameWidth, frameColor);
    return {
      cutoutDataUrl,
      finalDataUrl: outlined.toDataURL('image/png'),
    };
  }

  return {
    cutoutDataUrl,
    finalDataUrl: cutoutDataUrl,
  };
}

export async function rebuildFramedStickerUrl(
  cutoutDataUrl: string,
  hasFrame: boolean,
  frameShape: StickerFrameShape,
  frameWidth: number,
  frameColor: string
): Promise<string> {
  if (!hasFrame || frameShape !== 'contour' || frameWidth <= 0) {
    return cutoutDataUrl;
  }
  const img = await loadImageElement(cutoutDataUrl);
  const c = document.createElement('canvas');
  c.width = img.width || 100;
  c.height = img.height || 100;
  const ctx = c.getContext('2d');
  if (!ctx) return cutoutDataUrl;
  ctx.drawImage(img, 0, 0);
  return applyContourStickerOutline(c, frameWidth, frameColor).toDataURL('image/png');
}

/**
 * Resizes and compresses a transparent sticker PNG/WebP data URL so it stays well below
 * Firestore's 300KB field cap while keeping crisp cutout edges.
 */
export async function compressStickerDataUrl(
  dataUrl: string,
  maxDim = 260,
  maxChars = 240000
): Promise<string> {
  if (dataUrl.length <= maxChars) {
    const img = await loadImageElement(dataUrl);
    if ((img.width || 0) <= maxDim && (img.height || 0) <= maxDim) {
      return dataUrl;
    }
  }

  const img = await loadImageElement(dataUrl);
  let dim = maxDim;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, dim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(24, Math.round((img.width || dim) * scale));
    const h = Math.max(24, Math.round((img.height || dim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const webp = canvas.toDataURL('image/webp', 0.86);
    if (webp.startsWith('data:image/webp') && webp.length <= maxChars) {
      return webp;
    }
    const png = canvas.toDataURL('image/png');
    if (png.length <= maxChars) {
      return png;
    }
    dim = Math.max(96, Math.round(dim * 0.72));
  }

  return dataUrl.slice(0, maxChars);
}

/**
 * Processes an uploaded custom Plans ribbon / bookmark shape image:
 * 1. Normalizes & decodes the image.
 * 2. Automatically removes solid/near-solid outer background when borders are opaque.
 * 3. Automatically crops tightly around the non-transparent silhouette.
 * 4. Compresses cleanly to a transparent PNG/WebP data URL.
 */
export async function processCustomRibbonShapeFile(
  file: File,
  tolerance = 38
): Promise<{ dataUrl: string; width: number; height: number }> {
  const normalized = await normalizeImageFile(file);
  const img = await loadImageElement(normalized.dataUrl);
  const w = Math.max(1, img.width || normalized.width);
  const h = Math.max(1, img.height || normalized.height);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: normalized.dataUrl, width: w, height: h };
  }
  ctx.drawImage(img, 0, 0, w, h);
  const rawImgData = ctx.getImageData(0, 0, w, h);

  // Check if border pixels are predominantly opaque (needs automatic background removal)
  const data = rawImgData.data;
  let borderSamples = 0;
  let opaqueBorderSamples = 0;
  const stepX = Math.max(1, Math.floor(w / 24));
  const stepY = Math.max(1, Math.floor(h / 24));
  for (let x = 0; x < w; x += stepX) {
    borderSamples += 2;
    if (data[x * 4 + 3] > 235) opaqueBorderSamples++;
    if (data[((h - 1) * w + x) * 4 + 3] > 235) opaqueBorderSamples++;
  }
  for (let y = 0; y < h; y += stepY) {
    borderSamples += 2;
    if (data[y * w * 4 + 3] > 235) opaqueBorderSamples++;
    if (data[(y * w + (w - 1)) * 4 + 3] > 235) opaqueBorderSamples++;
  }

  const shouldRemoveBg = borderSamples > 0 && opaqueBorderSamples / borderSamples > 0.35;
  const processed = shouldRemoveBg
    ? applyAutoBackgroundRemoval(rawImgData, tolerance, false)
    : rawImgData;

  // Tightly auto-crop to the non-transparent silhouette
  const croppedCanvas = trimImageDataToCanvas(processed);
  const rawCutoutUrl = croppedCanvas.toDataURL('image/png');
  const compactUrl = await compressStickerDataUrl(rawCutoutUrl, 320, 180000);

  return {
    dataUrl: compactUrl,
    width: croppedCanvas.width,
    height: croppedCanvas.height,
  };
}
