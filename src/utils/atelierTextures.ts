import React from 'react';
import { NotebookCoverType } from '../types';

const textureCache = new Map<string, string>();

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an organic seamless procedural cowhide color texture as a cached PNG data URL.
 * Produces rich natural chestnut-brown patches on warm ivory hide.
 */
export function getCowhideTextureUrl(variant: 'cowhide' | 'blush_hide' = 'cowhide'): string {
  const cacheKey = `tex_${variant}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const W = 380;
  const H = 460;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isBlush = variant === 'blush_hide';
  const rng = mulberry32(isBlush ? 91823 : 48271);

  // Base cream/blush ivory hide
  ctx.fillStyle = isBlush ? '#EAD4CF' : '#F1ECE1';
  ctx.fillRect(0, 0, W, H);

  // Subtle natural hide tone variation
  const baseGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, W * 0.85);
  baseGrad.addColorStop(0, isBlush ? 'rgba(255,244,242,0.4)' : 'rgba(255,252,245,0.45)');
  baseGrad.addColorStop(1, isBlush ? 'rgba(182,135,128,0.2)' : 'rgba(205,190,168,0.22)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Draw irregular multi-lobed organic cowhide patches using perturbed radial polygons
  const patchDefs = [
    { cx: 0.24, cy: 0.16, rx: 118, ry: 96, rot: -0.35, dark: true },
    { cx: 0.84, cy: 0.12, rx: 105, ry: 92, rot: 0.4, dark: false },
    { cx: 0.08, cy: 0.52, rx: 95, ry: 120, rot: 0.2, dark: false },
    { cx: 0.64, cy: 0.48, rx: 124, ry: 112, rot: -0.25, dark: true },
    { cx: 0.28, cy: 0.88, rx: 128, ry: 104, rot: 0.3, dark: true },
    { cx: 0.88, cy: 0.84, rx: 94, ry: 98, rot: -0.45, dark: false },
    { cx: 0.44, cy: 0.32, rx: 42, ry: 34, rot: 0.6, dark: false },
    { cx: 0.52, cy: 0.72, rx: 48, ry: 36, rot: -0.5, dark: true },
  ];

  const drawOrganicPatch = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    fill: string
  ) => {
    const steps = 64;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    const p1 = rng() * Math.PI * 2;
    const p2 = rng() * Math.PI * 2;
    const p3 = rng() * Math.PI * 2;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        1 +
        0.24 * Math.sin(a * 3 + p1) +
        0.16 * Math.cos(a * 5 + p2) +
        0.11 * Math.sin(a * 9 + p3) +
        (rng() - 0.5) * 0.08;
      const x = Math.cos(a) * rx * wobble;
      const y = Math.sin(a) * ry * wobble;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  };

  patchDefs.forEach((p) => {
    const patchColor = isBlush
      ? p.dark
        ? '#9C5C57'
        : '#B5736C'
      : p.dark
      ? '#643214'
      : '#7B411C';
    drawOrganicPatch(p.cx * W, p.cy * H, p.rx, p.ry, p.rot, patchColor);
    // Inner richer depth lobe
    const innerColor = isBlush ? '#7D423E' : '#4C230C';
    drawOrganicPatch(p.cx * W + 6, p.cy * H + 4, p.rx * 0.58, p.ry * 0.55, p.rot + 0.2, innerColor);
  });

  const url = canvas.toDataURL('image/png');
  textureCache.set(cacheKey, url);
  return url;
}

/**
 * Generates a warm spotted deer/fawn color texture as a cached PNG data URL.
 */
export function getFawnTextureUrl(): string {
  const cacheKey = 'tex_fawn';
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const W = 340;
  const H = 420;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rng = mulberry32(77319);

  // Warm fawn color base
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#7E542B');
  grad.addColorStop(0.25, '#9F7143');
  grad.addColorStop(0.5, '#AF8152');
  grad.addColorStop(0.75, '#9C6E40');
  grad.addColorStop(1, '#7A5129');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Soft ivory fawn spots
  for (let i = 0; i < 68; i++) {
    const sx = rng() * W;
    const sy = rng() * H;
    const rx = 4 + rng() * 6;
    const ry = 3 + rng() * 4.5;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((rng() - 0.5) * 0.6);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(248, 240, 224, ${(0.72 + rng() * 0.22).toFixed(2)})`;
    ctx.fill();
    ctx.restore();
  }

  const url = canvas.toDataURL('image/png');
  textureCache.set(cacheKey, url);
  return url;
}

/**
 * Generates a fine-grained espresso saddle leather texture for book spines and stitched rails.
 */
export function getStitchedLeatherTextureUrl(): string {
  const cacheKey = 'tex_dark_leather';
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const W = 220;
  const H = 220;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rng = mulberry32(33015);
  ctx.fillStyle = '#3C2113';
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 4200; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const radius = 0.8 + rng() * 1.9;
    const bright = rng() > 0.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = bright ? 'rgba(98, 58, 34, 0.28)' : 'rgba(22, 11, 6, 0.34)';
    ctx.fill();
  }

  const url = canvas.toDataURL('image/png');
  textureCache.set(cacheKey, url);
  return url;
}

export function getAtelierCoverInlineStyle(
  cover: NotebookCoverType,
  patternScalePct = 100
): React.CSSProperties {
  const scaleFactor = Math.max(0.45, Math.min(2, patternScalePct / 100));
  if (cover === 'cowhide' || cover === 'blush_hide') {
    const url = getCowhideTextureUrl(cover);
    if (url) {
      return {
        backgroundImage: `url("${url}")`,
        backgroundSize: `${Math.round(340 * scaleFactor)}px ${Math.round(410 * scaleFactor)}px`,
        backgroundPosition: 'center center',
      };
    }
  }
  if (cover === 'fawn') {
    const url = getFawnTextureUrl();
    if (url) {
      return {
        backgroundImage: `url("${url}")`,
        backgroundSize: `${Math.round(310 * scaleFactor)}px ${Math.round(380 * scaleFactor)}px`,
        backgroundPosition: 'center center',
      };
    }
  }
  if (cover === 'dark_leather') {
    const url = getStitchedLeatherTextureUrl();
    if (url) {
      return {
        backgroundImage: `url("${url}")`,
        backgroundSize: `${Math.round(180 * scaleFactor)}px ${Math.round(180 * scaleFactor)}px`,
      };
    }
  }
  return {};
}

export function getCustomBackgroundImageStyle(
  imageUrl?: string,
  scalePct = 100,
  fit: 'cover' | 'contain' | 'repeat' = 'cover'
): React.CSSProperties {
  if (!imageUrl) return {};
  const clampedScale = Math.max(25, Math.min(220, scalePct || 100));
  let backgroundSize = 'cover';
  if (fit === 'repeat') {
    backgroundSize = `${clampedScale}% auto`;
  } else if (fit === 'contain') {
    backgroundSize = clampedScale === 100 ? 'contain' : `${clampedScale}% auto`;
  } else {
    backgroundSize = clampedScale === 100 ? 'cover' : `${clampedScale}% auto`;
  }
  return {
    backgroundImage: `url("${imageUrl}")`,
    backgroundSize,
    backgroundPosition: 'center center',
    backgroundRepeat: fit === 'repeat' ? 'repeat' : 'no-repeat',
  };
}

export function compressBackgroundImageFile(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl) {
        reject(new Error('الصورة فارغة'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || maxDim;
        const h = img.naturalHeight || maxDim;
        const ratio = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * ratio));
        const targetH = Math.max(1, Math.round(h * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const isPng = file.type === 'image/png' || file.type === 'image/webp';
        resolve(canvas.toDataURL(isPng ? 'image/webp' : 'image/jpeg', 0.84));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
