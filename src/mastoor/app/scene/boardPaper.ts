// خامات أوراق لوحة الفلين: كل ورقة صورة ورق حقيقية، والتسطير والنص فيكتور فوقها.
// نفس الرسم يُستخدم في المشهد ثلاثي الأبعاد وفي وضع التحرير 2D فتطلع الورقة نفسها في الوضعين.
import type { WallBoardCard, WallCardKind } from '../types/sahifa';
import { WALL_CARD_PALETTE } from '../data/sahifaData';
import { loadPaperBackground, paperBackgroundIfReady, softPaperPath } from './paperSheet';
import { drawBoardStickerOnCanvas } from './boardBrushRenderer';

const PAPER_WHITE = './mastoor/paper/paper_white.jpg';
const PAPER_CREAM = './mastoor/paper/paper_cream.jpg';
const PAPER_SPECKLED = './mastoor/paper/paper_speckled.jpg';

/** أبعاد الورقة على اللوحة (وحدات المشهد) */
export function wallCardDims(kind?: WallCardKind): [number, number] {
  if (kind === 'sticker') return [0.38, 0.38];
  if (kind === 'tag') return [0.64, 0.32];
  return [0.82, 0.56];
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
    case 'note':
    case 'paper':
    case 'tag':
    case 'photo':
      return PAPER_WHITE;
    case 'notebook':
      return PAPER_CREAM;
    case 'folder':
      return PAPER_SPECKLED;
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

function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/** صورة الورق (أو لون احتياطي) مصبوغة بالضرب */
function fillPaper(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  paper: HTMLImageElement | null,
  fallback: string,
  tint?: string
) {
  if (paper) drawCover(ctx, paper, w, h);
  else {
    ctx.fillStyle = fallback;
    ctx.fillRect(0, 0, w, h);
  }
  if (tint) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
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

function hLines(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  gap: number,
  color: string,
  width: number
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let y = y0; y <= y1; y += gap) {
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
}

/** ظل لفّة خفيفة عند الحافة السفلية — يعطي الورقة سماكة الصورة الممسوحة */
function bottomCurlShade(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, h * 0.78, 0, h);
  g.addColorStop(0, 'rgba(60, 46, 30, 0)');
  g.addColorStop(1, 'rgba(60, 46, 30, 0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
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
 * يرسم ورقة اللوحة كاملة في (w×h). withText=false يرسم الخامة وحدها (لمحرر 2D وقت الكتابة).
 * الخلفية شفافة خارج قصّة الورقة.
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
  const seed = hashSeed(card.id);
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
    // درزة يدوية على الحافة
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

  if (kind === 'note') {
    // ورقة لاصقة: قصّ نظيف بزوايا ناعمة، شريط اللاصق أعلاها أغمق قليلًا
    ctx.save();
    roundRectPath(ctx, 3 * k, 3 * k, w - 6 * k, h - 6 * k, 3 * k);
    ctx.clip();
    fillPaper(ctx, w, h, assets.paper, '#FBF8F1', pal.bg);
    const adh = ctx.createLinearGradient(0, 0, 0, h * 0.2);
    adh.addColorStop(0, 'rgba(70, 56, 36, 0.09)');
    adh.addColorStop(1, 'rgba(70, 56, 36, 0)');
    ctx.fillStyle = adh;
    ctx.fillRect(0, 0, w, h * 0.2);
    bottomCurlShade(ctx, w, h);
    ctx.restore();
    if (withText)
      drawText(ctx, card, {
        x0: 30 * k, x1: w - 30 * k, titleY: 72 * k, bodyY: 118 * k, lineGap: 34 * k, maxLines: 5,
        titleColor: pal.accent, bodyColor: pal.ink, titlePx: 28 * k, bodyPx: 22 * k,
      }, '');
    return;
  }

  if (kind === 'tag') {
    // بطاقة فهرسة: خط أحمر للعنوان وسطور زرقاء فاتحة
    ctx.save();
    roundRectPath(ctx, 3 * k, 3 * k, w - 6 * k, h - 6 * k, 2.5 * k);
    ctx.clip();
    fillPaper(ctx, w, h, assets.paper, '#FBFBF8', pal.bg === '#FBF7EE' ? undefined : pal.bg);
    const head = h * 0.36;
    ctx.strokeStyle = 'rgba(205, 92, 92, 0.62)';
    ctx.lineWidth = 2 * k;
    ctx.beginPath();
    ctx.moveTo(0, head);
    ctx.lineTo(w, head);
    ctx.stroke();
    hLines(ctx, 0, w, head + h * 0.15, h - 8 * k, h * 0.15, 'rgba(92, 140, 196, 0.4)', 1.4 * k);
    bottomCurlShade(ctx, w, h);
    ctx.restore();
    if (withText)
      drawText(ctx, card, {
        x0: 22 * k, x1: w - 22 * k, titleY: head - 16 * k, bodyY: head + h * 0.15 - 8 * k,
        lineGap: h * 0.15, maxLines: 3, titleColor: pal.ink, bodyColor: pal.accent,
        titlePx: 34 * k, bodyPx: 22 * k, defaultAlign: 'center',
      }, 'عنوان');
    return;
  }

  if (kind === 'photo') {
    // بولارويد: إطار ورق أبيض مطفي وحافة سفلية أعرض للتعليق
    ctx.save();
    roundRectPath(ctx, 3 * k, 3 * k, w - 6 * k, h - 6 * k, 2 * k);
    ctx.clip();
    fillPaper(ctx, w, h, assets.paper, '#FAFAF7');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    const pad = 18 * k;
    const ix = pad;
    const iy = pad;
    const iw = w - pad * 2;
    const ih = h - pad - 62 * k;
    ctx.fillStyle = '#1C1B1A';
    ctx.fillRect(ix, iy, iw, ih);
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
    // لمعة خفيفة على سطح الصورة
    const gl = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
    gl.addColorStop(0, 'rgba(255,255,255,0.08)');
    gl.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(ix, iy, iw, ih);
    bottomCurlShade(ctx, w, h);
    ctx.restore();
    if (withText)
      drawText(ctx, card, {
        x0: pad, x1: w - pad, titleY: h - 24 * k, bodyY: 0, lineGap: 0, maxLines: 0,
        titleColor: '#25211B', bodyColor: '#25211B', titlePx: 24 * k, bodyPx: 0, defaultAlign: 'center',
      }, '');
    return;
  }

  if (kind === 'folder') {
    // ورق كرافت بلسان فهرسة ومشبك ورق
    const tabTop = 8 * k;
    const bodyTop = 36 * k;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(3 * k, bodyTop);
    ctx.lineTo(w * 0.55, bodyTop);
    ctx.lineTo(w * 0.585, tabTop);
    ctx.lineTo(w - 22 * k, tabTop);
    ctx.lineTo(w - 3 * k, bodyTop);
    ctx.lineTo(w - 3 * k, h - 3 * k);
    ctx.lineTo(3 * k, h - 3 * k);
    ctx.closePath();
    ctx.clip();
    fillPaper(ctx, w, h, assets.paper, '#D8B482', '#D3AE7C');
    ctx.fillStyle = 'rgba(80, 52, 20, 0.08)';
    ctx.fillRect(0, bodyTop - 2 * k, w, 3 * k);
    bottomCurlShade(ctx, w, h);
    ctx.restore();
    // مشبك ورق معدني
    const cx = 52 * k;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30, 30, 30, 0.25)';
    ctx.lineWidth = 4.5 * k;
    const clip = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx, 74 * k + dy);
      ctx.lineTo(cx + dx, 18 * k + dy);
      ctx.arc(cx + 9 * k + dx, 18 * k + dy, 9 * k, Math.PI, 0);
      ctx.lineTo(cx + 18 * k + dx, 84 * k + dy);
      ctx.arc(cx + 11 * k + dx, 84 * k + dy, 7 * k, 0, Math.PI);
      ctx.lineTo(cx + 4 * k + dx, 30 * k + dy);
      ctx.stroke();
    };
    clip(1.5 * k, 2 * k);
    const metal = ctx.createLinearGradient(cx, 0, cx + 20 * k, 0);
    metal.addColorStop(0, '#8C8C8C');
    metal.addColorStop(0.5, '#E6E6E6');
    metal.addColorStop(1, '#7A7A7A');
    ctx.strokeStyle = metal;
    ctx.lineWidth = 3 * k;
    clip(0, 0);
    ctx.restore();
    if (withText)
      drawText(ctx, card, {
        x0: 96 * k, x1: w - 34 * k, titleY: 96 * k, bodyY: 140 * k, lineGap: 32 * k, maxLines: 4,
        titleColor: '#3E2A14', bodyColor: '#4F3B24', titlePx: 27 * k, bodyPx: 21 * k,
      }, 'ملف أوراق');
    return;
  }

  if (kind === 'notebook') {
    // ورقة دفتر حلزوني: ثقوب السلك أعلاها وتسطير
    ctx.save();
    softPaperPath(ctx, 3 * k, 3 * k, w - 6 * k, h - 6 * k, seed);
    ctx.clip();
    fillPaper(ctx, w, h, assets.paper, '#F6F0E3');
    hLines(ctx, 18 * k, w - 18 * k, 92 * k, h - 18 * k, 32 * k, 'rgba(94, 126, 162, 0.3)', 1.3 * k);
    bottomCurlShade(ctx, w, h);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (let x = 26 * k; x < w - 20 * k; x += 26 * k) {
      ctx.beginPath();
      ctx.ellipse(x, 22 * k, 5 * k, 7.5 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (withText)
      drawText(ctx, card, {
        x0: 26 * k, x1: w - 26 * k, titleY: 74 * k, bodyY: 118 * k, lineGap: 32 * k, maxLines: 5,
        titleColor: '#2E2418', bodyColor: '#463B2E', titlePx: 27 * k, bodyPx: 21 * k,
      }, 'دفتر');
    return;
  }

  // 'paper': ورقة مسطرة مقطوعة من دفتر، ثقوبها ممزقة على اليمين
  ctx.save();
  softPaperPath(ctx, 3 * k, 3 * k, w - 6 * k, h - 6 * k, seed);
  ctx.clip();
  fillPaper(ctx, w, h, assets.paper, '#FCFBF7');
  hLines(ctx, 0, w - 34 * k, 70 * k, h - 14 * k, 30 * k, 'rgba(94, 126, 162, 0.34)', 1.3 * k);
  ctx.strokeStyle = 'rgba(196, 98, 92, 0.45)';
  ctx.lineWidth = 1.6 * k;
  ctx.beginPath();
  ctx.moveTo(w - 62 * k, 0);
  ctx.lineTo(w - 62 * k, h);
  ctx.stroke();
  bottomCurlShade(ctx, w, h);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  let rs = seed;
  const rnd = () => {
    rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0;
    return rs / 4294967296;
  };
  for (let y = 18 * k; y < h - 10 * k; y += 22 * k) {
    ctx.beginPath();
    ctx.arc(w - 18 * k, y, 6 * k, 0, Math.PI * 2);
    ctx.fill();
    // تمزّق بين الثقب وحافة الورقة
    ctx.beginPath();
    ctx.moveTo(w - 18 * k, y - (3 + rnd() * 2) * k);
    ctx.lineTo(w, y - (4 + rnd() * 4) * k);
    ctx.lineTo(w, y + (4 + rnd() * 4) * k);
    ctx.lineTo(w - 18 * k, y + (3 + rnd() * 2) * k);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (withText)
    drawText(ctx, card, {
      x0: 20 * k, x1: w - 74 * k, titleY: 58 * k, bodyY: 94 * k, lineGap: 30 * k, maxLines: 6,
      titleColor: '#26231F', bodyColor: '#3B3630', titlePx: 25 * k, bodyPx: 20 * k,
    }, 'ورقة');
}

/** ارتفاع لوحة الرسم المطابق لنسبة الورقة */
export function wallCardCanvasSize(kind?: WallCardKind): [number, number] {
  const [dw, dh] = wallCardDims(kind);
  const w = kind === 'sticker' ? 512 : WALL_CARD_CANVAS_W;
  return [w, Math.round((w * dh) / dw)];
}
