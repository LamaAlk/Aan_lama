/**
 * Clear vector layers that lie over any picture: ruled lines, dots, or squares.
 * Drawn as SVG (sharp at any size), transparent everywhere except the ink.
 */
import React from 'react';

export type PatternKind = 'lines' | 'dots' | 'grid';
export const PATTERNS: Array<{ id: PatternKind; label: string }> = [
  { id: 'lines', label: 'مخطط' },
  { id: 'dots', label: 'منقّط' },
  { id: 'grid', label: 'مربعات' },
];

const svgDataUrl = (body: string, width: number, height = width) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`
  )}`;

const INK = 'rgb(58,48,40)';

const TILES = {
  lines: { size: 26, body: `<line x1="0" y1="25.5" x2="26" y2="25.5" stroke="${INK}" stroke-opacity="0.28" stroke-width="1"/>` },
  dots: { size: 18, body: `<circle cx="9" cy="9" r="1.15" fill="${INK}" fill-opacity="0.42"/>` },
  grid: { size: 20, body: `<path d="M20 0.5 H0.5 V20" fill="none" stroke="${INK}" stroke-opacity="0.24" stroke-width="1"/>` },
} satisfies Record<PatternKind, { size: number; body: string }>;

export function patternBackground(kind: PatternKind): React.CSSProperties {
  const { size, body } = TILES[kind];
  return { backgroundImage: `url("${svgDataUrl(body, size)}")`, backgroundSize: `${size}px ${size}px` };
}

export function patternStickerUrl(kind: PatternKind) {
  const { size, body } = TILES[kind];
  const width = 10 * size;
  const height = 8 * size;
  return svgDataUrl(
    `<defs><pattern id="sticker-pattern" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${body}</pattern></defs><rect width="${width}" height="${height}" fill="url(#sticker-pattern)"/>`,
    width,
    height,
  );
}

export const PatternLayer: React.FC<{ kind?: PatternKind | null; className?: string; style?: React.CSSProperties }> = ({
  kind,
  className = '',
  style,
}) =>
  kind ? (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[2] ${className}`}
      style={{ ...patternBackground(kind), ...style }}
    />
  ) : null;
