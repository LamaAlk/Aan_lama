import * as THREE from 'three';
import { trackPromise } from './loadProgress';
import { PAPER_BACKGROUNDS, loadPaperBackground, paintPaperBase, paperBackgroundIfReady, softPaperPath } from './paperSheet';
import type { StudioEphemeraItem } from '../types/sahifa';
import {
  getEphemeraAsset,
  type EphemeraAssetDef,
  type ProceduralNoteVariant,
} from '../data/ephemeraCatalog';

export interface DetectedPhotoScreen {
  index: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  /** Tight local mask inside [minX..maxX] x [minY..maxY] (255 = inside screen, 0 = outside) */
  mask: Uint8Array;
}

export interface AnalyzedEphemeraAsset {
  asset: EphemeraAssetDef;
  width: number;
  height: number;
  aspect: number;
  baseCanvas: HTMLCanvasElement;
  screens: DetectedPhotoScreen[];
  previewDataUrl?: string;
}

const analyzedCache = new Map<string, Promise<AnalyzedEphemeraAsset>>();
const screenCountRegistry = new Map<string, number>();
const previewUrlRegistry = new Map<string, string>();
const loadedUserImages = new Map<string, Promise<HTMLImageElement | null>>();

export function getDetectedScreenCount(assetId: string): number {
  const cached = screenCountRegistry.get(assetId);
  if (typeof cached === 'number') return cached;
  const def = getEphemeraAsset(assetId);
  return def?.expectedScreens ?? 0;
}

export function getProceduralPreviewDataUrl(assetId: string): string | null {
  const existing = previewUrlRegistry.get(assetId);
  if (existing) return existing;
  const def = getEphemeraAsset(assetId);
  if (!def?.proceduralVariant) return null;
  const canvas = synthesizeProceduralNoteCanvas(def.proceduralVariant, 280);
  const url = canvas.toDataURL('image/png');
  previewUrlRegistry.set(assetId, url);
  return url;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const existing = loadedUserImages.get(src);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  loadedUserImages.set(src, p);
  trackPromise(p);
  return p;
}

// Seeded micro-noise for authentic cotton rag & kraft paper fibers
function addPaperGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity = 10,
  fibers = 140
) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 20) continue;
    const n = (rand() - 0.5) * intensity;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let f = 0; f < fibers; f++) {
    const fx = rand() * w;
    const fy = rand() * h;
    const len = 3 + rand() * 9;
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle =
      f % 3 === 0 ? 'rgba(130, 108, 82, 0.14)' : 'rgba(255, 250, 240, 0.16)';
    ctx.lineWidth = 0.8 + rand() * 0.7;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();
}

// Draws realistic serrated kraft masking tape strip
function drawKraftTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tw: number,
  th: number,
  rotRad: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotRad);

  // Subtle contact shadow beneath tape
  ctx.shadowColor = 'rgba(42, 30, 18, 0.24)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;

  const hw = tw * 0.5;
  const hh = th * 0.5;
  ctx.beginPath();
  ctx.moveTo(-hw, -hh);
  ctx.lineTo(hw, -hh);
  const teeth = Math.max(6, Math.round(th / 6));
  for (let i = 0; i <= teeth; i++) {
    const y = -hh + (i / teeth) * th;
    const jitter = i % 2 === 0 ? 3.5 : -2.2;
    ctx.lineTo(hw + jitter, y);
  }
  ctx.lineTo(-hw, hh);
  for (let i = teeth; i >= 0; i--) {
    const y = -hh + (i / teeth) * th;
    const jitter = i % 2 === 0 ? -3.5 : 2.2;
    ctx.lineTo(-hw + jitter, y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
  grad.addColorStop(0, 'rgba(206, 174, 122, 0.92)');
  grad.addColorStop(0.5, 'rgba(218, 188, 138, 0.94)');
  grad.addColorStop(1, 'rgba(196, 162, 110, 0.90)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Tape fibrous sheen lines
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255, 245, 224, 0.22)';
  ctx.lineWidth = 1;
  for (let k = -hh + 4; k < hh - 3; k += 5) {
    ctx.beginPath();
    ctx.moveTo(-hw + 3, k);
    ctx.lineTo(hw - 3, k + 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/**
 * Synthesizes all 6 custom Note & Folder stationery assets for the «ملاحظات» tab
 * with razor-crisp transparent die-cut silhouettes, authentic punched binder holes,
 * serrated kraft tape, and realistic cotton/manila paper fibers.
 */
// قاعدة الورق: خلفية كل ورقة/ملاحظة صورة ورق حقيقية (المجلدات تبقى كما هي)
const PAPER_BG_FOR_VARIANT: Partial<Record<ProceduralNoteVariant, string>> = {
  note_square_tape: PAPER_BACKGROUNDS[0],
  note_tall_curl: PAPER_BACKGROUNDS[0],
  note_wide_punched: PAPER_BACKGROUNDS[2],
  note_ruled_punched: PAPER_BACKGROUNDS[0],
  paper_aged_cotton: PAPER_BACKGROUNDS[3],
  paper_ivory_bookleaf: PAPER_BACKGROUNDS[1],
  paper_fine_ruled: PAPER_BACKGROUNDS[0],
};

export function paperBackgroundUrlForVariant(variant: ProceduralNoteVariant): string | null {
  return PAPER_BG_FOR_VARIANT[variant] ?? null;
}

/** يرسم صورة الورق داخل المسار الحالي (تغطية كاملة) */
function fillPathWithPaper(ctx: CanvasRenderingContext2D, bg: HTMLImageElement, w: number, h: number) {
  ctx.save();
  ctx.clip();
  const sc = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
  const dw = bg.naturalWidth * sc;
  const dh = bg.naturalHeight * sc;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.restore();
}

export function synthesizeProceduralNoteCanvas(
  variant: ProceduralNoteVariant,
  targetMaxDim = 820,
  bgOverride?: HTMLImageElement | null
): HTMLCanvasElement {
  const bgUrl = PAPER_BG_FOR_VARIANT[variant];
  const bg = bgOverride ?? (bgUrl ? paperBackgroundIfReady(bgUrl) : null);
  const aspectMap: Record<ProceduralNoteVariant, number> = {
    folder_manila_open: 1.48,
    folder_kraft_tab: 0.82,
    note_square_tape: 0.96,
    note_tall_curl: 0.56,
    note_wide_punched: 1.42,
    note_ruled_punched: 0.94,
    paper_aged_cotton: 0.72,
    paper_ivory_bookleaf: 0.92,
    paper_fine_ruled: 0.707,
  };
  const asp = aspectMap[variant];
  const w = asp >= 1 ? targetMaxDim : Math.round(targetMaxDim * asp);
  const h = asp >= 1 ? Math.round(targetMaxDim / asp) : targetMaxDim;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  if (variant === 'folder_manila_open') {
    // Open two-page cream manila file folder with center crease grooves & right side tab
    const padX = w * 0.04;
    const padY = h * 0.04;
    const tabW = w * 0.042;
    const bodyW = w - padX * 2 - tabW;
    const bodyH = h - padY * 2;
    const x0 = padX;
    const y0 = padY;
    const r = w * 0.016;

    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x0 + bodyW - r, y0);
    ctx.quadraticCurveTo(x0 + bodyW, y0, x0 + bodyW, y0 + r);
    // Right protruding side tab
    ctx.lineTo(x0 + bodyW, y0 + bodyH * 0.34);
    ctx.lineTo(x0 + bodyW + tabW, y0 + bodyH * 0.365);
    ctx.lineTo(x0 + bodyW + tabW, y0 + bodyH * 0.655);
    ctx.lineTo(x0 + bodyW, y0 + bodyH * 0.68);
    ctx.lineTo(x0 + bodyW, y0 + bodyH - r);
    ctx.quadraticCurveTo(x0 + bodyW, y0 + bodyH, x0 + bodyW - r, y0 + bodyH);
    ctx.lineTo(x0 + r, y0 + bodyH);
    ctx.quadraticCurveTo(x0, y0 + bodyH, x0, y0 + bodyH - r);
    // Left matching inset notch
    ctx.lineTo(x0, y0 + bodyH * 0.66);
    ctx.lineTo(x0 + tabW * 0.65, y0 + bodyH * 0.635);
    ctx.lineTo(x0 + tabW * 0.65, y0 + bodyH * 0.355);
    ctx.lineTo(x0, y0 + bodyH * 0.33);
    ctx.lineTo(x0, y0 + r);
    ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(x0, y0, x0 + bodyW + tabW, y0);
    grad.addColorStop(0, '#E9D6B5');
    grad.addColorStop(0.47, '#EFE0C3');
    grad.addColorStop(0.5, '#DEC69D');
    grad.addColorStop(0.53, '#F0E1C4');
    grad.addColorStop(1, '#E6D2AF');
    ctx.fillStyle = grad;
    ctx.fill();

    // Authentic triple center-spine score grooves
    const midX = x0 + bodyW * 0.5;
    for (const dx of [-10, -3, 3, 10]) {
      ctx.strokeStyle =
        Math.abs(dx) === 3 ? 'rgba(130, 102, 66, 0.24)' : 'rgba(255, 248, 232, 0.38)';
      ctx.lineWidth = Math.max(1.2, w * 0.0022);
      ctx.beginPath();
      ctx.moveTo(midX + dx * (w / 820), y0 + 2);
      ctx.lineTo(midX + dx * (w / 820), y0 + bodyH - 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(136, 110, 74, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    addPaperGrain(ctx, w, h, 8, 120);
    return canvas;
  }

  if (variant === 'folder_kraft_tab') {
    // Warm kraft folder with upper-right die-cut tab & subtle score ticks
    const padX = w * 0.04;
    const padY = h * 0.035;
    const tabW = w * 0.075;
    const bodyW = w - padX * 2 - tabW;
    const bodyH = h - padY * 2;
    const x0 = padX;
    const y0 = padY;
    const r = w * 0.014;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + bodyW, y0);
    ctx.lineTo(x0 + bodyW + tabW, y0 + bodyH * 0.025);
    ctx.lineTo(x0 + bodyW + tabW, y0 + bodyH * 0.285);
    ctx.lineTo(x0 + bodyW, y0 + bodyH * 0.315);
    ctx.lineTo(x0 + bodyW, y0 + bodyH - r);
    ctx.quadraticCurveTo(x0 + bodyW, y0 + bodyH, x0 + bodyW - r, y0 + bodyH);
    ctx.lineTo(x0, y0 + bodyH);
    ctx.closePath();

    const grad = ctx.createLinearGradient(x0, y0, x0 + bodyW + tabW, y0 + bodyH);
    grad.addColorStop(0, '#CCA980');
    grad.addColorStop(0.5, '#C5A076');
    grad.addColorStop(1, '#BA946A');
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle die-cut fastener score marks matching reference
    ctx.strokeStyle = 'rgba(92, 66, 38, 0.24)';
    ctx.lineWidth = 1.4;
    const ticks: [number, number, number, number][] = [
      [x0 + bodyW * 0.32, y0 + bodyH * 0.035, x0 + bodyW * 0.32, y0 + bodyH * 0.055],
      [x0 + bodyW * 0.68, y0 + bodyH * 0.035, x0 + bodyW * 0.68, y0 + bodyH * 0.055],
      [x0 + bodyW * 0.32, y0 + bodyH * 0.945, x0 + bodyW * 0.32, y0 + bodyH * 0.965],
      [x0 + bodyW * 0.68, y0 + bodyH * 0.945, x0 + bodyW * 0.68, y0 + bodyH * 0.965],
      [x0 + bodyW * 0.04, y0 + bodyH * 0.38, x0 + bodyW * 0.07, y0 + bodyH * 0.38],
      [x0 + bodyW * 0.04, y0 + bodyH * 0.62, x0 + bodyW * 0.07, y0 + bodyH * 0.62],
      [x0 + bodyW * 0.92, y0 + bodyH * 0.38, x0 + bodyW * 0.95, y0 + bodyH * 0.38],
      [x0 + bodyW * 0.92, y0 + bodyH * 0.62, x0 + bodyW * 0.95, y0 + bodyH * 0.62],
    ];
    for (const [ax, ay, bx, by] of ticks) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    addPaperGrain(ctx, w, h, 14, 180);
    return canvas;
  }

  if (variant === 'note_square_tape') {
    const px = w * 0.07;
    const py = h * 0.14;
    const pw = w - px * 2;
    const ph = h - py - h * 0.06;

    if (bg) {
      softPaperPath(ctx, px, py, pw, ph, 11);
      fillPathWithPaper(ctx, bg, w, h);
    } else {
      roundRectPath(ctx, px, py, pw, ph, 4);
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
      g.addColorStop(0, '#EBE3DA');
      g.addColorStop(0.5, '#E6DDD3');
      g.addColorStop(1, '#DFD5C9');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 114, 98, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      addPaperGrain(ctx, w, h, 9, 100);
    }
    drawKraftTape(ctx, w * 0.5, py + h * 0.005, pw * 0.78, h * 0.115, 0);
    return canvas;
  }

  if (variant === 'note_tall_curl') {
    const px = w * 0.1;
    const py = h * 0.1;
    const pw = w - px * 2;
    const ph = h - py - h * 0.06;

    // Slight torn bottom left + organic curved bottom-right peel silhouette
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + pw, py);
    ctx.lineTo(px + pw, py + ph * 0.84);
    ctx.quadraticCurveTo(px + pw, py + ph * 0.95, px + pw * 0.74, py + ph * 0.985);
    const steps = 18;
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const x = px + t * pw * 0.74;
      const jagged = Math.sin(i * 4.7) * 2.2 + Math.cos(i * 2.3) * 1.4;
      ctx.lineTo(x, py + ph - 3 + jagged);
    }
    ctx.closePath();

    if (bg) {
      fillPathWithPaper(ctx, bg, w, h);
    } else {
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
      g.addColorStop(0, '#EBE3DA');
      g.addColorStop(0.75, '#E3DAD0');
      g.addColorStop(1, '#F2ECE4');
      ctx.fillStyle = g;
      ctx.fill();
    }

    // Subtle curled underside highlight crease at bottom-right
    const curlGrad = ctx.createRadialGradient(
      px + pw * 0.84,
      py + ph * 0.94,
      4,
      px + pw * 0.84,
      py + ph * 0.94,
      pw * 0.42
    );
    curlGrad.addColorStop(0, 'rgba(126, 112, 98, 0.24)');
    curlGrad.addColorStop(0.45, 'rgba(255, 251, 245, 0.48)');
    curlGrad.addColorStop(1, 'rgba(235, 227, 218, 0)');
    ctx.fillStyle = curlGrad;
    ctx.fill();

    if (!bg) addPaperGrain(ctx, w, h, 8, 90);
    drawKraftTape(ctx, w * 0.48, py + h * 0.005, w * 0.145, h * 0.115, -0.34);
    return canvas;
  }

  if (variant === 'note_wide_punched') {
    const px = w * 0.04;
    const py = h * 0.18;
    const pw = w - px * 2;
    const ph = h - py - h * 0.07;

    if (bg) {
      softPaperPath(ctx, px, py, pw, ph, 23);
      fillPathWithPaper(ctx, bg, w, h);
    } else {
      roundRectPath(ctx, px, py, pw, ph, w * 0.022);
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
      g.addColorStop(0, '#ECE4DB');
      g.addColorStop(0.65, '#E5DDD3');
      g.addColorStop(1, '#DFD5C9');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 116, 100, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      addPaperGrain(ctx, w, h, 8, 100);
    }

    // 19 real see-through top spiral punch holes!
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const holeCount = 19;
    const holeR = Math.max(3, w * 0.013);
    const startX = px + pw * 0.055;
    const endX = px + pw * 0.945;
    const holeY = py + ph * 0.085;
    for (let i = 0; i < holeCount; i++) {
      const hx = startX + (i / (holeCount - 1)) * (endX - startX);
      ctx.beginPath();
      ctx.arc(hx, holeY, holeR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Subtle rim shading around each punch hole
    ctx.strokeStyle = 'rgba(135, 120, 105, 0.34)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < holeCount; i++) {
      const hx = startX + (i / (holeCount - 1)) * (endX - startX);
      ctx.beginPath();
      ctx.arc(hx, holeY, holeR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Two angled kraft tape strips holding the top edge
    drawKraftTape(ctx, px + pw * 0.17, py - h * 0.015, pw * 0.27, h * 0.13, 0.2);
    drawKraftTape(ctx, px + pw * 0.76, py - h * 0.025, pw * 0.28, h * 0.13, -0.04);
    return canvas;
  }

  if (variant === 'paper_aged_cotton' && bg) {
    paintPaperBase(ctx, w, h, { bg, gutter: null, seed: 31, softEdge: true, fold: 'right' })();
    return canvas;
  }

  if (variant === 'paper_fine_ruled') {
    // ورقة A4 مسطّرة: صورة الورق + تسطير فيكتور، بقصة ليّنة وثنية
    const finish = paintPaperBase(ctx, w, h, { bg, gutter: null, seed: 57, softEdge: true, fold: 'right' });
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.strokeStyle = 'rgba(150, 140, 122, 0.42)';
    ctx.lineWidth = Math.max(1, h * 0.0013);
    const step = h * 0.032;
    for (let y = h * 0.1; y < h * 0.95; y += step) {
      ctx.beginPath();
      ctx.moveTo(w * 0.07, Math.round(y) + 0.5);
      ctx.lineTo(w * 0.93, Math.round(y) + 0.5);
      ctx.stroke();
    }
    ctx.restore();
    finish();
    return canvas;
  }

  if (variant === 'paper_aged_cotton') {
    // Antique speckled archival cotton paper with weathered dusty borders & organic foxing flecks
    ctx.fillStyle = '#EFECE5';
    ctx.fillRect(0, 0, w, h);

    // Subtle dusty weathered top, left & right border patina matching reference
    const topPatina = ctx.createLinearGradient(0, 0, 0, h * 0.14);
    topPatina.addColorStop(0, 'rgba(136, 126, 110, 0.34)');
    topPatina.addColorStop(0.5, 'rgba(154, 144, 128, 0.12)');
    topPatina.addColorStop(1, 'rgba(154, 144, 128, 0)');
    ctx.fillStyle = topPatina;
    ctx.fillRect(0, 0, w, h * 0.14);

    const sideGradL = ctx.createLinearGradient(0, 0, w * 0.1, 0);
    sideGradL.addColorStop(0, 'rgba(132, 122, 108, 0.28)');
    sideGradL.addColorStop(1, 'rgba(132, 122, 108, 0)');
    ctx.fillStyle = sideGradL;
    ctx.fillRect(0, 0, w * 0.1, h);

    const sideGradR = ctx.createLinearGradient(w, 0, w * 0.88, 0);
    sideGradR.addColorStop(0, 'rgba(128, 118, 104, 0.3)');
    sideGradR.addColorStop(1, 'rgba(128, 118, 104, 0)');
    ctx.fillStyle = sideGradR;
    ctx.fillRect(w * 0.88, 0, w * 0.12, h);

    // Organic archival foxing specks & aged smudges
    let seed = 8821;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 65; i++) {
      const sx = rand() * w;
      const sy = i < 24 ? rand() * h * 0.12 : rand() * h;
      const sr = 1.2 + rand() * 5.2;
      ctx.fillStyle = `rgba(124, 112, 96, ${0.06 + rand() * 0.15})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    addPaperGrain(ctx, w, h, 14, 240);
    return canvas;
  }

  if (variant === 'paper_ivory_bookleaf') {
    // Warm cream antique book-leaf with delicate cotton grain & ghostly reverse-side print bleed
    const finishIvory = bg
      ? paintPaperBase(ctx, w, h, { bg, gutter: null, seed: 43, softEdge: true, fold: 'left' })
      : null;
    if (!bg) {
      const base = ctx.createLinearGradient(0, 0, w, h);
      base.addColorStop(0, '#F7F1E2');
      base.addColorStop(0.55, '#F4ECDA');
      base.addColorStop(1, '#EFE5CF');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
    }

    // Soft gutter warmth along left edge
    const gutter = ctx.createLinearGradient(0, 0, w * 0.14, 0);
    gutter.addColorStop(0, 'rgba(182, 162, 130, 0.22)');
    gutter.addColorStop(1, 'rgba(182, 162, 130, 0)');
    ctx.fillStyle = gutter;
    ctx.fillRect(0, 0, w * 0.14, h);

    // Whisper-subtle ghost lines mimicking reverse-side book print seen through thin rag paper
    ctx.fillStyle = 'rgba(130, 116, 94, 0.042)';
    const marginX = w * 0.12;
    const lineW = w * 0.76;
    const lineStep = h * 0.032;
    for (let y = h * 0.09; y < h * 0.88; y += lineStep) {
      if (Math.abs(y - h * 0.36) < lineStep * 0.7 || Math.abs(y - h * 0.62) < lineStep * 0.7) {
        continue;
      }
      ctx.fillRect(marginX, y, lineW * (0.86 + ((y * 13) % 14) * 0.01), Math.max(2, h * 0.008));
    }

    if (finishIvory) finishIvory();
    else addPaperGrain(ctx, w, h, 11, 200);
    return canvas;
  }

  // 'note_ruled_punched' — square cream ruled note with 9 left punch holes & diagonal top kraft tape
  const px = w * 0.08;
  const py = h * 0.16;
  const pw = w - px * 2;
  const ph = h - py - h * 0.05;

  if (bg) {
    softPaperPath(ctx, px, py, pw, ph, 17);
    fillPathWithPaper(ctx, bg, w, h);
  } else {
    roundRectPath(ctx, px, py, pw, ph, 3);
    const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
    g.addColorStop(0, '#EDE6DD');
    g.addColorStop(1, '#E4DBD0');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 116, 100, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Horizontal ruling lines aligned with the 9 punch holes
  const rows = 9;
  const topLineY = py + ph * 0.1;
  const botLineY = py + ph * 0.91;
  ctx.strokeStyle = 'rgba(104, 94, 84, 0.38)';
  ctx.lineWidth = Math.max(1.2, h * 0.0022);
  for (let i = 0; i < rows; i++) {
    const ly = topLineY + (i / (rows - 1)) * (botLineY - topLineY);
    if (i < rows - 1) {
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.095, ly);
      ctx.lineTo(px + pw - 2, ly);
      ctx.stroke();
    }
  }

  if (!bg) addPaperGrain(ctx, w, h, 8, 95);

  // 9 real transparent left binder punch holes
  const holeX = px + pw * 0.048;
  const holeR = Math.max(3, w * 0.019);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < rows; i++) {
    const ly = topLineY + (i / (rows - 1)) * (botLineY - topLineY);
    ctx.beginPath();
    ctx.arc(holeX, ly, holeR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(130, 118, 104, 0.35)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < rows; i++) {
    const ly = topLineY + (i / (rows - 1)) * (botLineY - topLineY);
    ctx.beginPath();
    ctx.arc(holeX, ly, holeR, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawKraftTape(ctx, w * 0.45, py + h * 0.01, pw * 0.38, h * 0.115, 0.7);
  return canvas;
}

/**
 * Flood-fills exterior background pixels from all 4 image borders so JPG stickers,
 * Polaroids, heart wax seals, stamps, and ornate labels have razor-clean die-cut alpha edges!
 */
function applyBorderCutout(
  imgData: ImageData,
  mode: EphemeraAssetDef['cutoutMode']
) {
  if (mode === 'none') return;
  const { width: w, height: h, data } = imgData;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number): boolean => {
    const o = idx * 4;
    const a = data[o + 3];
    if (a < 28) return true;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;

    if (mode === 'black_border') {
      // Strips pure/near-black studio backdrop (preserves warm kraft, manila & white pages!)
      return maxC <= 26 && sat <= 16;
    }
    if (mode === 'checkerboard_border') {
      // Strips white & light-grey fake PNG checkerboard squares (neutral low-chroma bright pixels)
      return minC >= 176 && sat <= 14;
    }
    // Standard clean white studio backdrop (preserves warm cream paper & tape borders!)
    return minC >= 232 && sat <= 16;
  };

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    if (!isBgPixel(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < w) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < h) pushIfBg(x, y + 1);
  }

  // 1px soft anti-alias edge feather so zero white or black fringe remains around cutout silhouettes
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      if (
        visited[idx - 1] ||
        visited[idx + 1] ||
        visited[idx - w] ||
        visited[idx + w]
      ) {
        const o = idx * 4;
        const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
        if (mode === 'black_border') {
          if (lum < 48) {
            data[o + 3] = Math.min(data[o + 3], 110);
          }
        } else if (lum > 225) {
          data[o + 3] = Math.min(data[o + 3], 130);
        }
      }
    }
  }
}

/**
 * Pixel-exact Connected-Component Black Screen (or Open Frame Window) Detector.
 * Automatically discovers EVERY black screen in any Polaroid / strip / collage
 * so the number of user photo slots ALWAYS equals the exact number of black screens!
 */
function detectPhotoScreens(
  imgData: ImageData,
  mode: EphemeraAssetDef['slotMode']
): DetectedPhotoScreen[] {
  if (mode === 'none') return [];
  const { width: w, height: h, data } = imgData;
  const totalPixels = w * h;
  const minArea = Math.max(
    180,
    Math.round(totalPixels * (mode === 'black_screens' ? 0.0085 : 0.14))
  );
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);

  const isTargetPixel = (idx: number): boolean => {
    const o = idx * 4;
    if (data[o + 3] < 190) return false;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (mode === 'black_screens') {
      // Dark instant-film black screen pixels (excludes grey translucent masking tape on top!)
      return r < 54 && g < 54 && b < 54 && Math.abs(r - g) < 18 && Math.abs(g - b) < 18;
    }
    // Interior bright white window for open decorative frames
    return r > 236 && g > 236 && b > 236;
  };

  interface RawComp {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    pixels: number[];
  }
  const comps: RawComp[] = [];

  for (let i = 0; i < totalPixels; i++) {
    if (visited[i] || !isTargetPixel(i)) continue;
    let head = 0;
    let tail = 0;
    visited[i] = 1;
    queue[tail++] = i;
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    const pixels: number[] = [];

    while (head < tail) {
      const idx = queue[head++];
      pixels.push(idx);
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const tryNeighbor = (nx: number, ny: number) => {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
        const ni = ny * w + nx;
        if (visited[ni] || !isTargetPixel(ni)) return;
        visited[ni] = 1;
        queue[tail++] = ni;
      };
      tryNeighbor(x - 1, y);
      tryNeighbor(x + 1, y);
      tryNeighbor(x, y - 1);
      tryNeighbor(x, y + 1);
    }

    if (pixels.length >= minArea) {
      // Ignore full-border leak if open_frame touched image boundary
      if (
        mode === 'open_frame' &&
        (minX <= 1 || minY <= 1 || maxX >= w - 2 || maxY >= h - 2)
      ) {
        continue;
      }
      comps.push({ minX, minY, maxX, maxY, pixels });
    }
  }

  // Sort screens neatly: top-to-bottom rows, then right-to-left (Arabic reading order!)
  comps.sort((a, b) => {
    const cyA = (a.minY + a.maxY) * 0.5;
    const cyB = (b.minY + b.maxY) * 0.5;
    if (Math.abs(cyA - cyB) > h * 0.11) return cyA - cyB;
    const cxA = (a.minX + a.maxX) * 0.5;
    const cxB = (b.minX + b.maxX) * 0.5;
    return cxB - cxA;
  });

  // For open_frame keep only the single primary inner opening
  const finalComps = mode === 'open_frame' ? comps.slice(0, 1) : comps;

  return finalComps.map((c, index) => {
    const bw = c.maxX - c.minX + 1;
    const bh = c.maxY - c.minY + 1;
    const mask = new Uint8Array(bw * bh);
    for (let k = 0; k < c.pixels.length; k++) {
      const idx = c.pixels[k];
      const x = idx % w;
      const y = (idx - x) / w;
      mask[(y - c.minY) * bw + (x - c.minX)] = 255;
    }
    return {
      index,
      minX: c.minX,
      minY: c.minY,
      maxX: c.maxX,
      maxY: c.maxY,
      width: bw,
      height: bh,
      cx: (c.minX + c.maxX) * 0.5,
      cy: (c.minY + c.maxY) * 0.5,
      mask,
    };
  });
}

export function analyzeEphemeraAsset(assetId: string): Promise<AnalyzedEphemeraAsset | null> {
  const existing = analyzedCache.get(assetId);
  if (existing) return existing;

  const asset = getEphemeraAsset(assetId);
  if (!asset) return Promise.resolve(null);

  const promise = (async (): Promise<AnalyzedEphemeraAsset> => {
    if (asset.proceduralVariant) {
      const bgUrl = paperBackgroundUrlForVariant(asset.proceduralVariant);
      const paperBg = bgUrl ? await loadPaperBackground(bgUrl) : null;
      const baseCanvas = synthesizeProceduralNoteCanvas(asset.proceduralVariant, 820, paperBg);
      screenCountRegistry.set(assetId, 0);
      return {
        asset,
        width: baseCanvas.width,
        height: baseCanvas.height,
        aspect: baseCanvas.width / baseCanvas.height,
        baseCanvas,
        screens: [],
      };
    }

    const img = await loadHtmlImage(asset.src);
    const maxDim = 900;
    let w = 512;
    let h = Math.round(512 / Math.max(0.25, asset.aspect));
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      w = Math.max(64, Math.round(img.naturalWidth * scale));
      h = Math.max(64, Math.round(img.naturalHeight * scale));
    }

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const ctx = baseCanvas.getContext('2d')!;
    if (img) {
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#EFE8DB';
      ctx.fillRect(0, 0, w, h);
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    applyBorderCutout(imgData, asset.cutoutMode);
    const screens = detectPhotoScreens(imgData, asset.slotMode);

    // Subtle film gloss sheen on empty black Polaroid screens
    if (asset.slotMode === 'black_screens' && screens.length > 0) {
      ctx.putImageData(imgData, 0, 0);
      for (const sc of screens) {
        const g = ctx.createLinearGradient(sc.minX, sc.minY, sc.maxX, sc.maxY);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
        g.addColorStop(0.45, 'rgba(255, 255, 255, 0.0)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
        ctx.fillStyle = g;
        ctx.fillRect(sc.minX, sc.minY, sc.width, sc.height);
      }
    } else {
      ctx.putImageData(imgData, 0, 0);
    }

    screenCountRegistry.set(assetId, screens.length);
    return {
      asset,
      width: w,
      height: h,
      aspect: w / h,
      baseCanvas,
      screens,
    };
  })();

  analyzedCache.set(assetId, promise);
  return promise;
}

/**
 * Composites user-inserted photos pixel-perfectly into each chosen black Polaroid screen
 * (leaving unchosen screens sleek black) AND prints optional Arabic note text onto writable notes/folders!
 */
export async function composeEphemeraCanvas(
  analyzed: AnalyzedEphemeraAsset,
  slotPhotos: Record<number, string | null> | undefined,
  noteText: string | undefined
): Promise<HTMLCanvasElement> {
  const { width: w, height: h, baseCanvas, screens, asset } = analyzed;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(baseCanvas, 0, 0);

  // Composite every user-chosen photo into its exact connected-component black screen mask!
  if (slotPhotos && screens.length > 0) {
    for (const sc of screens) {
      const photoUrl = slotPhotos[sc.index];
      if (!photoUrl) continue;
      const photoImg = await loadHtmlImage(photoUrl);
      if (!photoImg || !photoImg.naturalWidth || !photoImg.naturalHeight) continue;

      const slotCanvas = document.createElement('canvas');
      slotCanvas.width = sc.width;
      slotCanvas.height = sc.height;
      const sCtx = slotCanvas.getContext('2d')!;

      // Object-fit: cover centered inside screen bounding box
      const srcAspect = photoImg.naturalWidth / photoImg.naturalHeight;
      const dstAspect = sc.width / sc.height;
      let drawW = sc.width;
      let drawH = sc.height;
      let dx = 0;
      let dy = 0;
      if (srcAspect > dstAspect) {
        drawH = sc.height;
        drawW = sc.height * srcAspect;
        dx = (sc.width - drawW) * 0.5;
      } else {
        drawW = sc.width;
        drawH = sc.width / srcAspect;
        dy = (sc.height - drawH) * 0.5;
      }
      sCtx.drawImage(photoImg, dx, dy, drawW, drawH);

      // Subtle authentic Polaroid photographic exposure vignette inside screen
      const vGrad = sCtx.createRadialGradient(
        sc.width * 0.5,
        sc.height * 0.5,
        Math.min(sc.width, sc.height) * 0.25,
        sc.width * 0.5,
        sc.height * 0.5,
        Math.max(sc.width, sc.height) * 0.65
      );
      vGrad.addColorStop(0, 'rgba(255, 250, 240, 0.04)');
      vGrad.addColorStop(1, 'rgba(18, 14, 10, 0.16)');
      sCtx.fillStyle = vGrad;
      sCtx.fillRect(0, 0, sc.width, sc.height);

      // Apply exact pixel mask so tilted Polaroids, overlapping frames, and translucent tape stay 100% razor-clean!
      const sData = sCtx.getImageData(0, 0, sc.width, sc.height);
      const sd = sData.data;
      const m = sc.mask;
      for (let i = 0; i < m.length; i++) {
        if (m[i] === 0) {
          sd[i * 4 + 3] = 0;
        }
      }
      sCtx.putImageData(sData, 0, 0);
      ctx.drawImage(slotCanvas, sc.minX, sc.minY);
    }
  }

  // Render user's Arabic note text cleanly onto writable notes, folders, labels & paper!
  const text = (noteText || '').trim();
  if (text && asset.writable) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const isLabel = asset.category === 'stickers';
    const fontSize = Math.round(
      Math.max(18, Math.min(w * (isLabel ? 0.088 : 0.068), 54))
    );
    ctx.font = `600 ${fontSize}px "IBM Plex Sans Arabic", "Tajawal", sans-serif`;
    ctx.fillStyle = '#2E231A';
    const lines = text.split('\n').slice(0, isLabel ? 2 : 7);
    const lineHeight = fontSize * 1.48;
    const startY =
      asset.proceduralVariant === 'note_ruled_punched'
        ? h * 0.34
        : asset.proceduralVariant === 'folder_manila_open'
          ? h * 0.36
          : h * 0.5 - ((lines.length - 1) * lineHeight) * 0.5;
    const centerX =
      asset.proceduralVariant === 'folder_manila_open' ? w * 0.72 : w * 0.5;
    lines.forEach((line, idx) => {
      ctx.fillText(line.slice(0, 32), centerX, startY + idx * lineHeight, w * 0.76);
    });
    ctx.restore();
  }

  return out;
}

/**
 * 3D Subdivided Physics-Driven Ephemera Mesh Rig:
 * - Real-time spring-damper paper corner curl & air-drag flutter
 * - Dynamic grounded drop shadow
 * - Optional sculpted 3D pushpin on corkboard
 * - Embossed glossy wax clearcoat for rigid wax seals
 */
export interface Ephemera3DRig {
  id: string;
  item: StudioEphemeraItem;
  asset: EphemeraAssetDef;
  group: THREE.Group;
  paperMesh: THREE.Mesh;
  paperGeo: THREE.PlaneGeometry;
  basePositions: Float32Array;
  paperMat: THREE.MeshPhysicalMaterial;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  pinGroup: THREE.Group | null;
  width: number;
  height: number;
  // Spring-damper paper-edge physics state
  curlCurrent: number;
  curlVelocity: number;
  flutterImpulse: number;
  hoverCornerX: number;
  hoverCornerY: number;
  dragLift: number;
  targetDragLift: number;
  lastWorldPos: THREE.Vector3;
  hasWorldPos: boolean;
  textureVersionKey: string;
  applyPaperPhysics: (dt: number, elapsedSec: number, isSoftwareGl: boolean) => boolean;
  triggerFlutter: (strength: number, cornerX?: number, cornerY?: number) => void;
  setPinVisible: (visible: boolean, style?: StudioEphemeraItem['pinStyle']) => void;
  dispose: () => void;
}

const PIN_HEX_MAP: Record<'brass' | 'crimson' | 'emerald', number> = {
  brass: 0xd4ad5a,
  crimson: 0xa63c33,
  emerald: 0x1f5e39,
};

function build3DPushpin(colorKey: 'brass' | 'crimson' | 'emerald'): THREE.Group {
  const g = new THREE.Group();
  const isBrass = colorKey === 'brass';
  const mat = new THREE.MeshPhysicalMaterial({
    color: PIN_HEX_MAP[colorKey],
    metalness: isBrass ? 0.9 : 0.22,
    roughness: isBrass ? 0.2 : 0.34,
    clearcoat: 0.4,
  });
  const needle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.024, 24),
    new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.92, roughness: 0.18 })
  );
  needle.rotation.x = Math.PI / 2;
  g.add(needle);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.022, 36), mat);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.016;
  g.add(collar);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.025, 36, 28), mat);
  head.position.z = 0.03;
  head.scale.set(1, 1, 0.65);
  head.castShadow = true;
  g.add(head);
  return g;
}

export function createEphemera3DRig(
  item: StudioEphemeraItem,
  asset: EphemeraAssetDef,
  shadowTex: THREE.Texture,
  anisotropy: number,
  onTextureReady: () => void,
  onScreensDetected?: (assetId: string, count: number) => void
): Ephemera3DRig {
  const group = new THREE.Group();
  const width = asset.defaultWorldWidth;
  const height = width / Math.max(0.35, asset.aspect);

  const segs = asset.stiffness === 'rigid' ? 24 : 32;
  const paperGeo = new THREE.PlaneGeometry(width, height, segs, segs);

  // Subtle convex pillow emboss for the rigid Pink Heart Wax Seal!
  if (asset.stiffness === 'rigid') {
    const pos = paperGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i) / (width * 0.5);
      const ny = pos.getY(i) / (height * 0.5);
      const r2 = nx * nx + ny * ny;
      const dome = Math.max(0, 1 - r2) * 0.014;
      pos.setZ(i, dome);
    }
    paperGeo.computeVertexNormals();
  }
  const basePositions = new Float32Array(
    (paperGeo.attributes.position as THREE.BufferAttribute).array
  );

  // Placeholder warm translucent material until async cutout/compositing completes (~15ms)
  const isRigidWax = asset.stiffness === 'rigid';
  const paperMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: isRigidWax ? 0.24 : asset.category === 'photos' ? 0.44 : 0.84,
    metalness: 0.0,
    clearcoat: isRigidWax ? 0.88 : asset.category === 'photos' ? 0.28 : 0.04,
    clearcoatRoughness: isRigidWax ? 0.14 : 0.34,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const paperMesh = new THREE.Mesh(paperGeo, paperMat);
  paperMesh.castShadow = true;
  paperMesh.receiveShadow = true;
  paperMesh.frustumCulled = false;
  group.add(paperMesh);

  // Soft grounded contact shadow behind paper (widens dynamically as corner curls or item lifts!)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: isRigidWax ? 0.34 : 0.42,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.12, height * 1.12),
    shadowMat
  );
  shadowMesh.position.set(-0.012, -0.014, -0.0038);
  group.add(shadowMesh);

  let pinGroup: THREE.Group | null = null;
  let activePinStyle: StudioEphemeraItem['pinStyle'] = 'none';

  const setPinVisible = (visible: boolean, style?: StudioEphemeraItem['pinStyle']) => {
    const resolved = visible ? style || asset.defaultPin : 'none';
    if (resolved === activePinStyle && (!visible || pinGroup)) {
      if (pinGroup) pinGroup.visible = resolved !== 'none';
      return;
    }
    if (pinGroup) {
      group.remove(pinGroup);
      pinGroup = null;
    }
    activePinStyle = resolved;
    if (resolved && resolved !== 'none') {
      pinGroup = build3DPushpin(resolved);
      pinGroup.position.set(0, height * 0.43, 0.008);
      group.add(pinGroup);
    }
  };

  setPinVisible(item.hostType === 'board', item.pinStyle);

  let disposed = false;
  let activeTex: THREE.CanvasTexture | null = null;

  const rebuildTexture = (
    slotPhotos: Record<number, string | null> | undefined,
    noteText: string | undefined
  ) => {
    analyzeEphemeraAsset(asset.id).then(async (analyzed) => {
      if (disposed || !analyzed) return;
      onScreensDetected?.(asset.id, analyzed.screens.length);
      const canvas = await composeEphemeraCanvas(analyzed, slotPhotos, noteText);
      if (disposed) return;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, anisotropy);
      tex.needsUpdate = true;
      paperMat.map = tex;
      paperMat.needsUpdate = true;
      if (activeTex) activeTex.dispose();
      activeTex = tex;
      onTextureReady();
    });
  };

  const makeVersionKey = (it: StudioEphemeraItem) =>
    JSON.stringify({ s: it.slotPhotos || {}, n: it.noteText || '' });

  const initialKey = makeVersionKey(item);
  rebuildTexture(item.slotPhotos, item.noteText);

  const rig: Ephemera3DRig = {
    id: item.id,
    item,
    asset,
    group,
    paperMesh,
    paperGeo,
    basePositions,
    paperMat,
    shadowMesh,
    shadowMat,
    pinGroup,
    width,
    height,
    curlCurrent: item.curlStrength,
    curlVelocity: 0,
    flutterImpulse: 0,
    hoverCornerX: 1,
    hoverCornerY: -1,
    dragLift: 0,
    targetDragLift: 0,
    lastWorldPos: new THREE.Vector3(),
    hasWorldPos: false,
    textureVersionKey: initialKey,

    triggerFlutter(strength: number, cornerX = 1, cornerY = -1) {
      if (asset.stiffness === 'rigid') return;
      rig.flutterImpulse = Math.min(1.6, rig.flutterImpulse + strength);
      rig.curlVelocity += strength * 3.8;
      rig.hoverCornerX = cornerX;
      rig.hoverCornerY = cornerY;
    },

    setPinVisible,

    applyPaperPhysics(dt: number, elapsedSec: number, isSoftwareGl: boolean): boolean {
      const newKey = makeVersionKey(rig.item);
      if (newKey !== rig.textureVersionKey) {
        rig.textureVersionKey = newKey;
        rebuildTexture(rig.item.slotPhotos, rig.item.noteText);
      }

      if (asset.stiffness === 'rigid') {
        if (Math.abs(rig.dragLift - rig.targetDragLift) > 0.001) {
          rig.dragLift = isSoftwareGl
            ? rig.targetDragLift
            : THREE.MathUtils.damp(rig.dragLift, rig.targetDragLift, 14, dt);
          paperMesh.position.z = rig.dragLift;
          shadowMat.opacity = THREE.MathUtils.lerp(0.34, 0.18, rig.dragLift / 0.08);
          return true;
        }
        return false;
      }

      // Cap dt so tab-resume frame spikes never blow up spring-damper velocity
      const safeDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0.016, 0.0001), 0.05);

      // Detect parent world velocity (e.g., when a book carrying this Polaroid is dragged or opened!)
      const curWorld = _tmpWorldPos;
      group.getWorldPosition(curWorld);
      if (rig.hasWorldPos && Number.isFinite(curWorld.x)) {
        const moveDist = curWorld.distanceTo(rig.lastWorldPos);
        if (moveDist > 0.0025) {
          const speed = Math.min(4.0, moveDist / safeDt);
          rig.curlVelocity += speed * 0.42;
          rig.flutterImpulse = Math.min(1.5, rig.flutterImpulse + speed * 0.14);
        }
      }
      if (Number.isFinite(curWorld.x)) {
        rig.lastWorldPos.copy(curWorld);
        rig.hasWorldPos = true;
      }

      // Spring-damper physics on corner curl!
      const restCurl = THREE.MathUtils.clamp(
        Number.isFinite(rig.item.curlStrength) ? rig.item.curlStrength : 0.35,
        0,
        1
      );
      const stiffnessK = asset.stiffness === 'paper' ? 42 : 68;
      const dampingC = asset.stiffness === 'paper' ? 5.8 : 7.4;

      const accel = (restCurl - rig.curlCurrent) * stiffnessK - rig.curlVelocity * dampingC;
      rig.curlVelocity = THREE.MathUtils.clamp(rig.curlVelocity + accel * safeDt, -8, 8);
      rig.curlCurrent = THREE.MathUtils.clamp(
        rig.curlCurrent + rig.curlVelocity * safeDt,
        -0.12,
        1.55
      );
      rig.flutterImpulse = Math.max(0, rig.flutterImpulse - safeDt * 2.4);

      const liftMoving = Math.abs(rig.dragLift - rig.targetDragLift) > 0.001;
      if (liftMoving) {
        rig.dragLift = isSoftwareGl
          ? rig.targetDragLift
          : THREE.MathUtils.damp(rig.dragLift, rig.targetDragLift, 14, safeDt);
      }

      const activeMotion =
        Math.abs(rig.curlVelocity) > 0.008 ||
        Math.abs(rig.curlCurrent - restCurl) > 0.004 ||
        rig.flutterImpulse > 0.015 ||
        liftMoving;

      // Apply organic physical corner curl + air flutter deformation along paper surface normal (+Z)
      const pos = paperGeo.attributes.position as THREE.BufferAttribute;
      const base = rig.basePositions;
      const halfW = width * 0.5;
      const halfH = height * 0.5;
      const curlAmp = (asset.stiffness === 'paper' ? 0.048 : 0.028) * Math.max(0, rig.curlCurrent);
      const flutterWave =
        Math.sin((Number.isFinite(elapsedSec) ? elapsedSec : 0) * 13.5 + width * 7) *
        0.018 *
        rig.flutterImpulse;

      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        // Strictly clamp u, vTop to [0..1] so floating-point -1e-17 NEVER causes Math.pow(neg, frac) -> NaN!
        const u = THREE.MathUtils.clamp((bx + halfW) / Math.max(0.001, width), 0, 1);
        const vTop = THREE.MathUtils.clamp((halfH - by) / Math.max(0.001, height), 0, 1);

        // Anchor stays pinned/taped near top-center; lower corners curl gently forward off the surface!
        const edgeBias = Math.pow(Math.min(1, Math.abs(u - 0.5) * 2), 1.55);
        const rightCornerBoost = Math.pow(u, 2.2) * Math.pow(vTop, 2.4);
        const hoverCornerFactor =
          Math.pow(rig.hoverCornerX > 0 ? u : 1 - u, 1.8) *
          Math.pow(rig.hoverCornerY < 0 ? vTop : 1 - vTop, 1.8);

        const baseCurlZ =
          Math.pow(vTop, 2.25) * curlAmp * (0.38 + 0.62 * edgeBias) +
          rightCornerBoost * curlAmp * 0.55;
        const dynamicFlutterZ =
          hoverCornerFactor * flutterWave +
          Math.pow(vTop, 2.0) * rig.dragLift * 0.22;

        const nextZ = base[i * 3 + 2] + rig.dragLift + baseCurlZ + dynamicFlutterZ;
        pos.setZ(i, Number.isFinite(nextZ) ? nextZ : 0);
      }
      pos.needsUpdate = true;
      paperGeo.computeVertexNormals();
      paperGeo.computeBoundingSphere();

      // Dynamic shadow softens & offsets subtly as paper curls or lifts!
      const totalLift = rig.dragLift + curlAmp * 0.5;
      shadowMesh.position.set(
        -0.012 - totalLift * 0.25,
        -0.014 - totalLift * 0.28,
        -0.0038
      );
      shadowMesh.scale.setScalar(1 + totalLift * 1.4);
      shadowMat.opacity = THREE.MathUtils.clamp(0.44 - totalLift * 2.2, 0.14, 0.48);

      return activeMotion;
    },

    dispose() {
      disposed = true;
      if (activeTex) activeTex.dispose();
      paperGeo.dispose();
      paperMat.dispose();
      shadowMesh.geometry.dispose();
      shadowMat.dispose();
    },
  };

  // Run one initial static curl shape so resting items immediately show organic lifted corners
  rig.applyPaperPhysics(0.016, 0, true);
  return rig;
}

const _tmpWorldPos = new THREE.Vector3();

/**
 * Compresses a user-selected image File into a crisp, localStorage-friendly JPEG Data URL
 * for instant insertion inside any Polaroid black screen!
 */
export function compressPhotoFileToDataUrl(file: File, maxDim = 760): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const cw = Math.max(64, Math.round(img.naturalWidth * scale));
        const ch = Math.max(64, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
