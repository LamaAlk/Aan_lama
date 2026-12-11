import React from 'react';

interface BookKhatmah2DChartProps {
  completedPages: number;
  totalPages?: number;
  interactive?: boolean;
  isDark?: boolean;
  className?: string;
}

const TOTAL_PAGES = 604;

export const BookKhatmah2DChart: React.FC<BookKhatmah2DChartProps> = ({
  completedPages,
  totalPages = TOTAL_PAGES,
  isDark = false,
  className = '',
}) => {
  const safeTotal = Math.max(1, totalPages);
  const clamped = Math.max(0, Math.min(safeTotal, Math.round(completedPages)));
  const ratio = clamped / safeTotal;
  const pct = Math.round(ratio * 100);
  const segments = 30; // 30 Juz visual layers in crisp 2D isometric stack
  const activeSegments = Math.round(ratio * segments);

  const bgFill = isDark ? '#191816' : '#FFFFFF';
  const coverFill = '#1B1917';
  const spineFill = '#11100E';
  const coverStroke = '#8B6F47';
  const emptySlice = isDark ? '#272420' : '#EAE6DD';

  const stackTopY = 58;
  const stackHeight = 76;
  const sliceH = stackHeight / segments;
  const ribbonY = stackTopY + stackHeight - ratio * stackHeight;

  return (
    <div
      style={{ backgroundColor: bgFill }}
      className={`w-full h-full flex items-center justify-center relative overflow-hidden select-none ${className}`}
    >
      <svg
        viewBox="0 0 260 190"
        className="w-full h-full max-w-[290px] max-h-[210px]"
        role="img"
        aria-label={`تقدم المصحف ${clamped} من ${safeTotal} صفحة`}
      >
        {/* Soft architectural contact shadow */}
        <ellipse
          cx="132"
          cy="168"
          rx="86"
          ry="11"
          fill={isDark ? 'rgba(0,0,0,0.45)' : 'rgba(26,25,23,0.1)'}
        />

        {/* Bottom Cover */}
        <polygon
          points="56,144 198,132 222,150 80,162"
          fill={coverFill}
          stroke={coverStroke}
          strokeWidth="1.2"
        />

        {/* Spine */}
        <polygon
          points="56,64 80,82 80,162 56,144"
          fill={spineFill}
          stroke={coverStroke}
          strokeWidth="1"
        />
        {[0, 1, 2, 3, 4].map((rib) => {
          const ry = 76 + rib * 17;
          return (
            <line
              key={rib}
              x1="58"
              y1={ry}
              x2="78"
              y2={ry + 15}
              stroke="#8B6F47"
              strokeOpacity="0.65"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          );
        })}

        {/* 30 Juz Layered Pages Edge (bottom-to-top fill) */}
        {Array.from({ length: segments }).map((_, idx) => {
          const fromBottom = idx;
          const isDone = fromBottom < activeSegments;
          const isEdge = fromBottom === activeSegments - 1 && activeSegments > 0;
          const yBot = stackTopY + stackHeight - fromBottom * sliceH;
          const yTop = yBot - sliceH * 0.72;
          const fill = isEdge
            ? '#C5A572'
            : isDone
            ? '#2D5F46'
            : emptySlice;

          return (
            <polygon
              key={idx}
              points={`82,${yTop + 18} 216,${yTop + 6} 216,${yBot + 6} 82,${yBot + 18}`}
              fill={fill}
              opacity={isDone || isEdge ? 0.96 : 0.88}
            />
          );
        })}

        {/* Bookmark Ribbon protruding at active page level */}
        {clamped > 0 && (
          <path
            d={`M 164 ${ribbonY + 12} L 176 ${ribbonY + 11} L 176 ${ribbonY + 34} L 170 ${ribbonY + 29} L 164 ${ribbonY + 34} Z`}
            fill="#C5A572"
          />
        )}

        {/* Top Closed Matte Cover */}
        <polygon
          points="56,64 198,52 222,70 80,82"
          fill={coverFill}
          stroke={coverStroke}
          strokeWidth="1.2"
        />

        {/* Fine gilt geometric cover inset */}
        <polygon
          points="74,66 192,56 208,68 90,78"
          fill="none"
          stroke="#C5A572"
          strokeOpacity="0.45"
          strokeWidth="1"
        />

        {/* Progress label inside SVG */}
        <text
          x="138"
          y="71"
          textAnchor="middle"
          fill="#C5A572"
          fontSize="9.5"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
        >
          {pct}%
        </text>
      </svg>
    </div>
  );
};
