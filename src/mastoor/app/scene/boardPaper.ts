// خامات أوراق لوحة الفلين: كل ورقة صورة ورق حقيقية، والتسطير والنص فيكتور فوقها.
// نفس الرسم يُستخدم في المشهد ثلاثي الأبعاد وفي وضع التحرير 2D فتطلع الورقة نفسها في الوضعين.
import type { WallBoardCard, WallCardKind } from '../types/sahifa';
import { WALL_CARD_PALETTE } from '../data/sahifaData';
import { loadPaperBackground, paperBackgroundIfReady } from './paperSheet';
import { drawBoardStickerOnCanvas } from './boardBrushRenderer';

/** صور الأوراق (بكسل حقيقية، مقصوصة بخلفية شفافة) */
const BOARD_PAPER = {
  torn: './mastoor/board/torn.webp', // 554×851 ورقة ممزقة بمربع كرافت ومشبك
  kraft: './mastoor/board/kraft.webp', // 443×328 كرتون كرافت بشريطين لاصقين
  frame: './mastoor/board/frame.webp', // 936×936 إطار صورة بحواف مثقّبة
  spread: './mastoor/board/spread.webp', // 674×531 دفتر مفتوح مسطّر
  speckle: './mastoor/board/speckle.jpg', // 605×865 ورق منقّط الألياف
};

/** أبعاد الورقة على اللوحة (وحدات المشهد) — بنسبة صورتها */
export function wallCardDims(kind?: WallCardKind): [number, number] {
  switch (kind) {
    case 'sticker':
      return [0.38, 0.38];
    case 'tag':
      return [0.64, 0.34];
    case 'paper':
      return [0.56, 0.56 * (851 / 554)];
    case 'folder':
      return [0.84, 0.84 * (328 / 443)];
    case 'photo':
      return [0.68, 0.68];
    case 'notebook':
      return [0.92, 0.92 * (531 / 674)];
    case 'note':
      return [0.6, 0.6];
    default:
      return [0.82, 0.56];
  }
}

/** المساحة التي تتوزع عليها الأوراق من عرض/ارتفاع اللوحة (x,y من -1 إلى 1) */
export const BOARD_USABLE_W = 0.74;
export const BOARD_USABLE_H = 0.64;

/** هامش ظهور الإطار حول سطح اللوحة في وضع 2D (بكسل) */
export const BOARD_2D_MARGIN_PX = 20;

/** نسبة سطح اللوحة (عرض/ارتفاع) = نسبة الشاشة بعد هامش الإطار */
export function boardSurfaceAspectForViewport(): number {
  if (typeof window === 'undefined') return 1.5;
  const vw = Math.max(320, window.innerWidth) - BOARD_2D_MARGIN_PX * 2;
  const vh = Math.max(320, window.innerHeight) - BOARD_2D_MARGIN_PX * 2;
  return Math.min(2.1, Math.max(1.15, vw / vh));
}

/** عرض لوحة الرسم بالبكسل لكل ورقة (الارتفاع حسب نسبة الورقة) */
export const WALL_CARD_CANVAS_W = 1024;

function paperUrlFor(kind: WallCardKind): string | null {
  switch (kind) {
    case 'paper':
      return BOARD_PAPER.torn;
    case 'folder':
      return BOARD_PAPER.kraft;
    case 'photo':
      return BOARD_PAPER.frame;
    case 'notebook':
      return BOARD_PAPER.spread;
    case 'note':
    case 'tag':
      return BOARD_PAPER.speckle;
    default:
      return null;
  }
}

export interface WallCardAssets {
  paper: HTMLImageElement | null;
  photo: HTMLImageElement | null;
}

const photoCache = new Map<string, HTMLImageElement>();

export function wallCardAssetsIfReady(card: WallBoardCard): WallCardAssets {
  const url = paperUrlFor(card.kind || 'note');
  return {
    paper: url ? paperBackgroundIfReady(url) : null,
    photo: card.imageDataUrl ? photoCache.get(card.imageDataUrl) ?? null : null,
  };
}

export function loadWallCardAssets(card: WallBoardCard): Promise<WallCardAssets> {
  const url = paperUrlFor(card.kind || 'note');
  const paperP = url ? loadPaperBackground(url) : Promise.resolve(null);
  const src = card.kind === 'photo' ? card.imageDataUrl : undefined;
  const photoP: Promise<HTMLImageElement | null> = src
    ? new Promise((resolve) => {
        const hit = photoCache.get(src);
        if (hit) return resolve(hit);
        const img = new Image();
        img.onload = () => {
          photoCache.set(src, img);
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = src;
      })
    : Promise.resolve(null);
  return Promise.all([paperP, photoP]).then(([paper, photo]) => ({ paper, photo }));
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fontFor(card: WallBoardCard, weight: number, px: number): string {
  if (card.textStyle === 'editorial') return `italic ${Math.min(weight, 600)} ${px}px Amiri, "Noto Naskh Arabic", serif`;
  const w = card.textStyle === 'bold' ? 800 : weight;
  return `${w} ${px}px Alexandria, Tajawal, sans-serif`;
}

function sizeMul(card: WallBoardCard): number {
  return card.textSize === 'lg' ? 1.2 : card.textSize === 'sm' ? 0.85 : 1;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const out: string[] = [];
  for (const para of (text || '').split('\n')) {
    const words = para.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    let cur = '';
    for (const word of words) {
      const cand = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(cand).width <= maxWidth || !cur) cur = cand;
      else {
        out.push(cur);
        cur = word;
        if (out.length >= maxLines) return out;
      }
    }
    if (cur) out.push(cur);
    if (out.length >= maxLines) return out.slice(0, maxLines);
  }
  return out.slice(0, maxLines);
}

interface TextBox {
  x0: number;
  x1: number;
  titleY: number;
  bodyY: number;
  lineGap: number;
  maxLines: number;
  titleColor: string;
  bodyColor: string;
  titlePx: number;
  bodyPx: number;
  defaultAlign?: 'right' | 'center' | 'left';
}

function drawText(ctx: CanvasRenderingContext2D, card: WallBoardCard, b: TextBox, fallbackTitle: string) {
  const m = sizeMul(card);
  const align = card.textAlign || b.defaultAlign || 'right';
  const x = align === 'right' ? b.x1 : align === 'left' ? b.x0 : (b.x0 + b.x1) / 2;
  ctx.direction = 'rtl';
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = b.titleColor;
  ctx.font = fontFor(card, 700, Math.round(b.titlePx * m));
  const title = card.title || fallbackTitle;
  if (title) ctx.fillText(title, x, b.titleY, b.x1 - b.x0);
  if (b.maxLines <= 0 || !card.body) return;
  ctx.fillStyle = b.bodyColor;
  ctx.font = fontFor(card, 500, Math.round(b.bodyPx * m));
  wrapLines(ctx, card.body, b.x1 - b.x0, b.maxLines).forEach((line, i) => {
    ctx.fillText(line, x, b.bodyY + i * b.lineGap);
  });
}

/**
 * يرسم ورقة اللوحة كاملة في (w×h): صورة الورقة كما هي، ثم النص في مساحته منها.
 * withText=false يرسم الورقة وحدها (لمحرر 2D وقت الكتابة). الخلفية شفافة خارج الورقة.
 */
export function paintWallCard(
  ctx: CanvasRenderingContext2D,
  card: WallBoardCard,
  w: number,
  h: number,
  withText: boolean,
  assets: WallCardAssets
) {
  const kind: WallCardKind = card.kind || 'note';
  const pal = WALL_CARD_PALETTE[card.color] || WALL_CARD_PALETTE.cream;
  const k = w / 420;
  ctx.clearRect(0, 0, w, h);

  if (kind === 'sticker') {
    drawBoardStickerOnCanvas(ctx, card.stickerKey, w / 2, h / 2, Math.min(w, h) * 0.42);
    return;
  }

  if (kind === 'leather') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#4A2C1D');
    grad.addColorStop(0.55, '#3B2216');
    grad.addColorStop(1, '#2D1910');
    ctx.save();
    roundRectPath(ctx, 2 * k, 2 * k, w - 4 * k, h - 4 * k, 10 * k);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = '#C79B59';
    ctx.lineWidth = 2.4 * k;
    ctx.setLineDash([9 * k, 7 * k]);
    roundRectPath(ctx, 16 * k, 16 * k, w - 32 * k, h - 32 * k, 6 * k);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    if (withText)
      drawText(ctx, card, {
        x0: 50 * k, x1: w - 50 * k, titleY: 92 * k, bodyY: 140 * k, lineGap: 34 * k, maxLines: 4,
        titleColor: '#E8C680', bodyColor: '#E6D6BC', titlePx: 28 * k, bodyPx: 21 * k,
      }, 'بطاقة جلدية');
    return;
  }

  const paper = assets.paper;
  if (!paper) return;

  if (kind === 'note' || kind === 'tag') {
    // قصاصة من ورق الألياف بلون البطاقة
    ctx.save();
    roundRectPath(ctx, 2 * k, 2 * k, w - 4 * k, h - 4 * k, 2 * k);
    ctx.clip();
    drawCover(ctx, paper, w, h);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(paper, 0, 0, w, h);
  }

  if (kind === 'photo') {
    // الصورة داخل نافذة الإطار المثقّب
    const ix = w * 0.093, iy = h * 0.072, iw = w * (0.846 - 0.093), ih = h * (0.684 - 0.072);
    const img = assets.photo;
    if (img && img.naturalWidth > 0) {
      const ir = img.naturalWidth / img.naturalHeight;
      const fr = iw / ih;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (ir > fr) {
        sw = img.naturalHeight * fr;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / fr;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, ix, iy, iw, ih);
    }
    if (withText)
      drawText(ctx, card, {
        x0: ix, x1: ix + iw, titleY: h * 0.8, bodyY: h * 0.88, lineGap: h * 0.07, maxLines: 1,
        titleColor: '#2A2520', bodyColor: '#4A433A', titlePx: 30 * k, bodyPx: 22 * k, defaultAlign: 'center',
      }, '');
    return;
  }

  if (!withText) return;

  if (kind === 'paper') {
    // النص على مربع الكرافت
    drawText(ctx, card, {
      x0: w * 0.17, x1: w * 0.87, titleY: h * 0.16, bodyY: h * 0.235, lineGap: w * 0.075, maxLines: 7,
      titleColor: '#2E2216', bodyColor: '#3E3022', titlePx: w * 0.08, bodyPx: w * 0.058,
    }, 'ورقة');
  } else if (kind === 'folder') {
    drawText(ctx, card, {
      x0: w * 0.16, x1: w * 0.84, titleY: h * 0.27, bodyY: h * 0.4, lineGap: 32 * k, maxLines: 4,
      titleColor: '#1F150C', bodyColor: '#2C2015', titlePx: 28 * k, bodyPx: 21 * k,
    }, 'ملف أوراق');
  } else if (kind === 'notebook') {
    // النص على سطور الصفحة اليمنى المطبوعة في الصورة
    // كل سطرين من سطور الصورة سطر كتابة حتى يقرأ النص بحجم مريح
    const gap = h * 0.0347;
    const first = h * 0.2166;
    drawText(ctx, card, {
      x0: w * 0.54, x1: w * 0.95, titleY: first - gap * 0.2, bodyY: first + gap * 2 - gap * 0.2,
      lineGap: gap * 2, maxLines: 9, titleColor: '#2B2219', bodyColor: '#3C3227',
      titlePx: gap * 1.55, bodyPx: gap * 1.2,
    }, 'دفتر');
  } else if (kind === 'tag') {
    drawText(ctx, card, {
      x0: 22 * k, x1: w - 22 * k, titleY: h * 0.46, bodyY: h * 0.72, lineGap: 28 * k, maxLines: 1,
      titleColor: pal.ink, bodyColor: pal.accent, titlePx: 36 * k, bodyPx: 22 * k, defaultAlign: 'center',
    }, 'عنوان');
  } else {
    drawText(ctx, card, {
      x0: 34 * k, x1: w - 34 * k, titleY: 74 * k, bodyY: 124 * k, lineGap: 36 * k, maxLines: 8,
      titleColor: pal.accent, bodyColor: pal.ink, titlePx: 30 * k, bodyPx: 23 * k,
    }, '');
  }
}

/** الأوراق التي تحمل تثبيتها في صورتها (مشبك أو لاصق) فلا تحتاج دبوسًا ولا شريطًا */
export function wallCardHasOwnFastener(kind?: WallCardKind): boolean {
  return kind === 'paper' || kind === 'folder' || kind === 'sticker';
}

/** ارتفاع لوحة الرسم المطابق لنسبة الورقة */
export function wallCardCanvasSize(kind?: WallCardKind): [number, number] {
  const [dw, dh] = wallCardDims(kind);
  const w = kind === 'sticker' ? 512 : WALL_CARD_CANVAS_W;
  return [w, Math.round((w * dh) / dw)];
}
