import type { BoardBrushType, WallBoardStroke } from '../types/sahifa';

export interface BoardStickerPreset {
  key: string;
  label: string;
  bg: string;
  accent: string;
  ink: string;
}

export const BOARD_STICKER_PRESETS: BoardStickerPreset[] = [
  { key: 'wax_seal', label: 'ختم شمعي', bg: '#8B2635', accent: '#E8C680', ink: '#FFF4DA' },
  { key: 'star', label: 'نجمة ذهبية', bg: '#D4A544', accent: '#FFF1C2', ink: '#4A310A' },
  { key: 'crescent', label: 'هلال', bg: '#223447', accent: '#E4C16F', ink: '#FBF4DE' },
  { key: 'leaf', label: 'غصن زيتون', bg: '#47624A', accent: '#CFE0C7', ink: '#F4F8F1' },
  { key: 'heart', label: 'قلب دافئ', bg: '#B94E5A', accent: '#FAD6D9', ink: '#FFF5F6' },
  { key: 'check', label: 'إنجاز', bg: '#2F6854', accent: '#C6EBDC', ink: '#F3FBF8' },
  { key: 'coffee', label: 'فنجان', bg: '#6C4731', accent: '#E9CFAF', ink: '#FAF2E8' },
  { key: 'compass', label: 'بوصلة', bg: '#3B4252', accent: '#D9AE62', ink: '#F5EFE2' },
];

export function drawBoardStickerOnCanvas(
  ctx: CanvasRenderingContext2D,
  stickerKey: string | undefined,
  cx: number,
  cy: number,
  radius: number
): void {
  const preset =
    BOARD_STICKER_PRESETS.find((p) => p.key === stickerKey) || BOARD_STICKER_PRESETS[0];

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle crisp sticker shadow
  ctx.shadowColor = 'rgba(20, 14, 8, 0.24)';
  ctx.shadowBlur = radius * 0.16;
  ctx.shadowOffsetY = radius * 0.06;

  if (preset.key === 'wax_seal') {
    // Organic scalloped wax seal perimeter
    ctx.beginPath();
    const bumps = 14;
    for (let i = 0; i <= bumps * 6; i++) {
      const a = (i / (bumps * 6)) * Math.PI * 2;
      const r = radius * (0.94 + Math.sin(a * bumps) * 0.055);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = preset.bg;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.strokeStyle = preset.accent;
    ctx.lineWidth = Math.max(2, radius * 0.05);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Inner 8-point rosette star
    ctx.fillStyle = preset.accent;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? radius * 0.44 : radius * 0.2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (preset.key === 'star') {
    // Clean white die-cut sticker border + golden 5-point star
    ctx.fillStyle = '#FDFBF7';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? radius * 0.74 : radius * 0.34;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9D6E1B';
    ctx.lineWidth = Math.max(1.5, radius * 0.04);
    ctx.stroke();
  } else if (preset.key === 'crescent') {
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#FAF6EE';
    ctx.lineWidth = Math.max(3, radius * 0.08);
    ctx.stroke();

    // Golden crescent + tiny star
    ctx.fillStyle = preset.accent;
    ctx.beginPath();
    ctx.arc(-radius * 0.06, 0, radius * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.arc(radius * 0.14, -radius * 0.08, radius * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = preset.ink;
    ctx.beginPath();
    ctx.arc(radius * 0.32, -radius * 0.24, radius * 0.09, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset.key === 'leaf') {
    ctx.fillStyle = '#FAF8F2';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = preset.bg;
    ctx.lineWidth = Math.max(2, radius * 0.055);
    ctx.stroke();

    // Botanical stem & leaves
    ctx.strokeStyle = preset.bg;
    ctx.lineWidth = Math.max(2, radius * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.45, radius * 0.48);
    ctx.quadraticCurveTo(0, 0, radius * 0.42, -radius * 0.46);
    ctx.stroke();

    ctx.fillStyle = preset.bg;
    const leaves: [number, number, number][] = [
      [-radius * 0.18, radius * 0.16, -0.7],
      [radius * 0.08, -radius * 0.06, 0.75],
      [radius * 0.24, -radius * 0.28, -0.5],
      [-radius * 0.02, radius * 0.26, 0.85],
    ];
    for (const [lx, ly, rot] of leaves) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.22, radius * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (preset.key === 'heart') {
    ctx.fillStyle = '#FFFDFB';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    const s = radius * 0.56;
    ctx.moveTo(0, s * 0.88);
    ctx.bezierCurveTo(-s * 1.25, s * 0.1, -s * 1.05, -s * 0.95, 0, -s * 0.34);
    ctx.bezierCurveTo(s * 1.05, -s * 0.95, s * 1.25, s * 0.1, 0, s * 0.88);
    ctx.closePath();
    ctx.fill();
  } else if (preset.key === 'check') {
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#FDFBF7';
    ctx.lineWidth = Math.max(3, radius * 0.08);
    ctx.stroke();

    ctx.strokeStyle = preset.ink;
    ctx.lineWidth = Math.max(3, radius * 0.14);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.36, radius * 0.02);
    ctx.lineTo(-radius * 0.08, radius * 0.3);
    ctx.lineTo(radius * 0.4, -radius * 0.28);
    ctx.stroke();
  } else if (preset.key === 'coffee') {
    ctx.fillStyle = '#FAF4EA';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = preset.bg;
    ctx.lineWidth = Math.max(2, radius * 0.055);
    ctx.stroke();

    // Cup body
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.roundRect(-radius * 0.4, -radius * 0.14, radius * 0.72, radius * 0.54, [
      radius * 0.06,
      radius * 0.06,
      radius * 0.28,
      radius * 0.28,
    ]);
    ctx.fill();

    // Handle
    ctx.strokeStyle = preset.bg;
    ctx.lineWidth = Math.max(2, radius * 0.09);
    ctx.beginPath();
    ctx.arc(radius * 0.34, radius * 0.1, radius * 0.16, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    // Steam lines
    ctx.strokeStyle = '#9D7354';
    ctx.lineWidth = Math.max(1.5, radius * 0.05);
    ctx.lineCap = 'round';
    for (const sx of [-radius * 0.16, radius * 0.06]) {
      ctx.beginPath();
      ctx.moveTo(sx, -radius * 0.24);
      ctx.quadraticCurveTo(sx - radius * 0.08, -radius * 0.4, sx + radius * 0.04, -radius * 0.52);
      ctx.stroke();
    }
  } else {
    // Compass stamp
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = preset.accent;
    ctx.lineWidth = Math.max(2, radius * 0.06);
    ctx.stroke();

    ctx.fillStyle = preset.accent;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.58);
    ctx.lineTo(radius * 0.16, 0);
    ctx.lineTo(0, radius * 0.58);
    ctx.lineTo(-radius * 0.16, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = preset.ink;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function resolveStrokeBrush(stroke: WallBoardStroke): BoardBrushType {
  if (stroke.brush) return stroke.brush;
  if ((stroke.opacity ?? 0.94) < 0.55) return 'highlighter';
  return 'ink';
}

/**
 * Shared crisp canvas renderer for all 6 pen brush types:
 * ink · calligraphy · pencil · marker · highlighter · watercolor.
 * Used identically by both the 2D Front-View Overlay and the 3D Wall Board texture layer.
 */
export function drawBoardStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: WallBoardStroke,
  canvasW: number,
  canvasH: number,
  widthScale = 1
): void {
  const pts = stroke.points;
  if (!pts || pts.length < 2) return;

  const brush = resolveStrokeBrush(stroke);
  const color = stroke.color || '#1C1917';
  const baseWidth = Math.max(1.2, (stroke.width || 3) * widthScale);
  const toXY = (pt: [number, number]): [number, number] => [
    (pt[0] * 0.5 + 0.5) * canvasW,
    (-pt[1] * 0.5 + 0.5) * canvasH,
  ];

  const traceSmoothPath = (offsetX = 0, offsetY = 0) => {
    const [x0, y0] = toXY(pts[0]);
    ctx.beginPath();
    ctx.moveTo(x0 + offsetX, y0 + offsetY);
    if (pts.length === 2) {
      const [x1, y1] = toXY(pts[1]);
      ctx.lineTo(x1 + offsetX, y1 + offsetY);
      return;
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const [xi, yi] = toXY(pts[i]);
      const [xn, yn] = toXY(pts[i + 1]);
      ctx.quadraticCurveTo(
        xi + offsetX,
        yi + offsetY,
        (xi + xn) * 0.5 + offsetX,
        (yi + yn) * 0.5 + offsetY
      );
    }
    const [xl, yl] = toXY(pts[pts.length - 1]);
    ctx.lineTo(xl + offsetX, yl + offsetY);
  };

  ctx.save();

  if (brush === 'calligraphy') {
    // Authentic flat-chisel calligraphy nib (~34° traditional Arabic reed-pen slant)
    const nibAngle = -0.58;
    const halfNib = Math.max(2.6, baseWidth * 1.18);
    const nx = Math.cos(nibAngle) * halfNib;
    const ny = Math.sin(nibAngle) * halfNib;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.min(1, stroke.opacity ?? 0.96);

    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = toXY(pts[i]);
      const [bx, by] = toXY(pts[i + 1]);
      ctx.beginPath();
      ctx.moveTo(ax - nx, ay - ny);
      ctx.lineTo(ax + nx, ay + ny);
      ctx.lineTo(bx + nx, by + ny);
      ctx.lineTo(bx - nx, by - ny);
      ctx.closePath();
      ctx.fill();
    }
    // Thin crisp connector spine so rapid turns never leave hairline gaps
    ctx.lineWidth = Math.max(1.1, baseWidth * 0.32);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceSmoothPath();
    ctx.stroke();
  } else if (brush === 'pencil') {
    // Textured graphite pencil: layered dry core + subtle grain offsets
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.globalAlpha = (stroke.opacity ?? 0.78) * 0.62;
    ctx.lineWidth = baseWidth * 0.95;
    traceSmoothPath();
    ctx.stroke();

    ctx.globalAlpha = (stroke.opacity ?? 0.78) * 0.34;
    ctx.lineWidth = Math.max(0.9, baseWidth * 0.55);
    ctx.setLineDash([baseWidth * 1.4, baseWidth * 0.65, baseWidth * 0.7, baseWidth * 0.5]);
    traceSmoothPath(baseWidth * 0.24, -baseWidth * 0.18);
    ctx.stroke();

    ctx.globalAlpha = (stroke.opacity ?? 0.78) * 0.26;
    ctx.setLineDash([baseWidth * 0.85, baseWidth * 0.8]);
    traceSmoothPath(-baseWidth * 0.22, baseWidth * 0.22);
    ctx.stroke();
  } else if (brush === 'marker') {
    // Bold broad-tip felt marker with crisp square edges
    ctx.strokeStyle = color;
    ctx.globalAlpha = stroke.opacity ?? 0.9;
    ctx.lineWidth = baseWidth * 1.85;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'bevel';
    traceSmoothPath();
    ctx.stroke();
  } else if (brush === 'highlighter') {
    // Wide translucent chisel highlighter
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.min(0.38, stroke.opacity ?? 0.32);
    ctx.lineWidth = baseWidth * 2.55;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    traceSmoothPath();
    ctx.stroke();
  } else if (brush === 'watercolor') {
    // Soft translucent feathered brush wash
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.shadowColor = color;
    ctx.shadowBlur = baseWidth * 1.5;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = baseWidth * 2.35;
    traceSmoothPath();
    ctx.stroke();

    ctx.shadowBlur = baseWidth * 0.55;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = baseWidth * 1.35;
    traceSmoothPath();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = baseWidth * 0.7;
    traceSmoothPath(baseWidth * 0.15, baseWidth * 0.12);
    ctx.stroke();
  } else {
    // Default crisp fountain ink pen
    ctx.strokeStyle = color;
    ctx.globalAlpha = stroke.opacity ?? 0.96;
    ctx.lineWidth = baseWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceSmoothPath();
    ctx.stroke();
  }

  ctx.restore();
}
