import React from 'react';

/**
 * High-End SVG Vector Effects Library for Quran KPIs & Lama Planner
 * Features:
 * - Parametric Organic Contour Waves (خطوط الكنتور الانسيابية الفاخرة)
 * - Islamic Arabesque Watermarks & Rosettes (الزخارف الهندسية والنباتية الإسلامية)
 * - Authentic Quranic Ayah Markers (علامة نهاية الآية ۞ بالرقم العربي)
 * - Ornate Surah Header Cartouche (تاج وإطار رأس السورة)
 * - 3D Tactile Beads for Misbaha (حبات السبحة المجسمة بإضاءات كروية)
 * - SVG Luminous Glow & Parchment Texture Filters (فلاتر الإضاءة النورانية وتعتيق الورق)
 */

/**
 * 1. Global SVG Filter Definitions (placed once or embedded transparently)
 */
export const SvgFilterDefs: React.FC = () => {
  return (
    <svg className="absolute w-0 h-0 pointer-events-none overflow-hidden" aria-hidden="true">
      <defs>
        {/* Soft Terracotta Glow */}
        <filter id="terracotta-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Spiritual Sage Glow */}
        <filter id="sage-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Golden Divine Halo */}
        <filter id="divine-halo" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="8" result="blur" />
          <feFlood floodColor="#E8C59A" floodOpacity="0.4" result="color" />
          <feComposite in2="blur" operator="in" result="shadow" />
          <feComposite in="SourceGraphic" in2="shadow" operator="over" />
        </filter>

        {/* Subtle Quranic Parchment / Linen Texture */}
        <filter id="paper-texture" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="4" result="noise" />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 0.98   0 0 0 0 0.96   0 0 0 0 0.94   0 0 0 0.04 0"
            result="coloredNoise"
          />
          <feBlend in="SourceGraphic" in2="coloredNoise" mode="multiply" />
        </filter>

        {/* Tactile 3D Bead Radial Shader */}
        <radialGradient id="terracotta-bead-grad" cx="35%" cy="30%" r="65%" fx="30%" fy="25%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="25%" stopColor="#9C5A4D" />
          <stop offset="70%" stopColor="#733E33" />
          <stop offset="100%" stopColor="#4A221A" />
        </radialGradient>

        <radialGradient id="sage-bead-grad" cx="35%" cy="30%" r="65%" fx="30%" fy="25%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="30%" stopColor="#9DB69B" />
          <stop offset="75%" stopColor="#7A9378" />
          <stop offset="100%" stopColor="#465844" />
        </radialGradient>

        <radialGradient id="gold-bead-grad" cx="35%" cy="30%" r="65%" fx="30%" fy="25%">
          <stop offset="0%" stopColor="#FFF8E7" stopOpacity="0.95" />
          <stop offset="30%" stopColor="#E6C48B" />
          <stop offset="75%" stopColor="#C49B58" />
          <stop offset="100%" stopColor="#7A5822" />
        </radialGradient>

        {/* Smooth Drop Shadow for SVG Elements */}
        <filter id="svg-subtle-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#3A231E" floodOpacity="0.12" />
        </filter>
      </defs>
    </svg>
  );
};

/**
 * 2. Parametric Organic Topographic Contour Waves (تأثير خطوط الكنتور والانسياب الفاخر)
 */
interface ContourWavesProps {
  className?: string;
  variant?: 'terracotta' | 'gold' | 'sage' | 'white';
  density?: 'compact' | 'lush';
}

export const SvgContourWaves: React.FC<ContourWavesProps> = ({
  className = '',
  variant = 'white',
  density = 'lush',
}) => {
  const strokeColor =
    variant === 'terracotta'
      ? '#733E33'
      : variant === 'gold'
      ? '#C99E66'
      : variant === 'sage'
      ? '#7A9378'
      : '#FFFFFF';

  return (
    <svg
      className={`absolute inset-0 w-full h-full pointer-events-none select-none ${className}`}
      viewBox="0 0 500 240"
      preserveAspectRatio="none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`contour-grad-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
          <stop offset="50%" stopColor={strokeColor} stopOpacity="0.16" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.04" />
        </linearGradient>
      </defs>

      {/* Layer 1: Base Deep Flow */}
      <path
        d="M-40 220 C 80 140, 220 260, 360 160 C 420 120, 480 170, 540 130"
        stroke={`url(#contour-grad-${variant})`}
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Layer 2: Mid Harmonic Wave */}
      <path
        d="M-30 180 C 90 90, 230 210, 370 120 C 430 80, 490 130, 530 90"
        stroke={`url(#contour-grad-${variant})`}
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Layer 3: Secondary Resonant Wave */}
      <path
        d="M-20 140 C 110 50, 250 170, 380 80 C 440 40, 490 90, 530 50"
        stroke={`url(#contour-grad-${variant})`}
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Layer 4: Upper Grace Wave */}
      <path
        d="M-20 100 C 120 10, 260 130, 390 40 C 440 10, 490 50, 530 20"
        stroke={`url(#contour-grad-${variant})`}
        strokeWidth="1"
        strokeLinecap="round"
      />

      {density === 'lush' && (
        <>
          {/* Layer 5: Fine Echo Top Curve */}
          <path
            d="M-10 60 C 130 -20, 280 90, 400 10 C 450 -10, 500 20, 530 0"
            stroke={`url(#contour-grad-${variant})`}
            strokeWidth="0.8"
            strokeDasharray="4 3"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* Layer 6: Undercurrent Accent */}
          <path
            d="M-30 240 C 70 180, 210 290, 350 200 C 410 160, 470 210, 530 180"
            stroke={`url(#contour-grad-${variant})`}
            strokeWidth="1"
            opacity="0.5"
          />
        </>
      )}

      {/* Subtle Radiant Concentric Rings Watermark on the side */}
      <circle cx="440" cy="50" r="70" stroke={`url(#contour-grad-${variant})`} strokeWidth="0.8" opacity="0.35" />
      <circle cx="440" cy="50" r="110" stroke={`url(#contour-grad-${variant})`} strokeWidth="0.6" strokeDasharray="3 4" opacity="0.25" />
    </svg>
  );
};

/**
 * 3. Islamic Arabesque Rosette / Mandala Watermark (خاتم وزخرفة إسلامية هندسية)
 */
interface IslamicRosetteProps {
  className?: string;
  size?: number;
  color?: string;
  opacity?: number;
}

export const SvgIslamicRosette: React.FC<IslamicRosetteProps> = ({
  className = '',
  size = 120,
  color = '#733E33',
  opacity = 0.12,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity }}
      aria-hidden="true"
    >
      {/* Outer 8-Point Star Interlocking Geometry */}
      <rect x="25" y="25" width="50" height="50" rx="4" stroke={color} strokeWidth="1.5" />
      <rect
        x="25"
        y="25"
        width="50"
        height="50"
        rx="4"
        stroke={color}
        strokeWidth="1.5"
        transform="rotate(45 50 50)"
      />

      {/* Middle Petals / Scallops */}
      <circle cx="50" cy="50" r="32" stroke={color} strokeWidth="1" strokeDasharray="2 2" />
      <circle cx="50" cy="50" r="22" stroke={color} strokeWidth="1.2" />

      {/* Inner Central Flower Rosette */}
      <circle cx="50" cy="50" r="10" stroke={color} strokeWidth="1.5" />
      <circle cx="50" cy="50" r="4" fill={color} />

      {/* Radiating Florets */}
      <path d="M50 18 L50 28 M50 72 L50 82 M18 50 L28 50 M72 50 L82 50" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M28 28 L34 34 M66 66 L72 72 M72 28 L66 34 M28 72 L34 66" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
};

/**
 * 4. Authentic Quranic Ayah Rosette Marker (علامة نهاية الآية القرآنية ۞ مع الرقم)
 */
interface AyahRosetteProps {
  verseNumber: number;
  className?: string;
  size?: number;
  color?: string;
  badgeBg?: string;
}

export const SvgAyahRosette: React.FC<AyahRosetteProps> = ({
  verseNumber,
  className = '',
  size = 32,
  color = '#733E33',
  badgeBg = '#FAF4EE',
}) => {
  // Convert number to Arabic digits
  const arabicDigits = verseNumber
    .toString()
    .replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[parseInt(d, 10)]);

  return (
    <span
      className={`inline-flex items-center justify-center align-middle mx-1 select-none ${className}`}
      style={{ width: size, height: size }}
      title={`الآية ${verseNumber}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full shrink-0"
      >
        {/* Soft Background Rosette Fill */}
        <circle cx="20" cy="20" r="17" fill={badgeBg} />

        {/* Outer 8-lobed Islamic Scalloped Petals */}
        <path
          d="M20 3 
             C23 3 25 5 28 6 
             C30 8 33 9 34 12 
             C36 15 36 18 37 20 
             C36 22 36 25 34 28 
             C33 31 30 32 28 34 
             C25 35 23 37 20 37 
             C17 37 15 35 12 34 
             C10 32 7 31 6 28 
             C4 25 4 22 3 20 
             C4 18 4 15 6 12 
             C7 9 10 8 12 6 
             C15 5 17 3 20 3 Z"
          stroke={color}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Inner Precision Ring */}
        <circle cx="20" cy="20" r="13" stroke={color} strokeWidth="0.8" strokeDasharray="1.5 1.5" />
        <circle cx="20" cy="20" r="11" stroke={color} strokeWidth="0.6" />

        {/* Tiny Arabesque Accents at 4 Corners */}
        <circle cx="20" cy="5.5" r="0.8" fill={color} />
        <circle cx="20" cy="34.5" r="0.8" fill={color} />
        <circle cx="5.5" cy="20" r="0.8" fill={color} />
        <circle cx="34.5" cy="20" r="0.8" fill={color} />

        {/* Centered Arabic Verse Number */}
        <text
          x="20"
          y="23.5"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fontFamily="Tajawal, sans-serif"
          fill={color}
        >
          {arabicDigits}
        </text>
      </svg>
    </span>
  );
};

/**
 * 5. Ornate Surah Header Cartouche / Banner (إطار وتاج رأس السورة القرآني الفاخر)
 */
interface SurahHeaderProps {
  surahName: string;
  versesCount: number;
  revelationType?: string; // 'مكية' | 'مدنية'
  className?: string;
}

export const SvgSurahHeader: React.FC<SurahHeaderProps> = ({
  surahName,
  versesCount,
  revelationType = 'مكية',
  className = '',
}) => {
  return (
    <div className={`relative w-full my-4 py-2 px-3 flex flex-col items-center justify-center select-none ${className}`}>
      <div className="relative w-full max-w-xl mx-auto">
        {/* Background Islamic Ornate Frame SVG */}
        <svg
          className="w-full h-auto drop-shadow-xs"
          viewBox="0 0 540 86"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="surah-border-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8C736C" stopOpacity="0.4" />
              <stop offset="25%" stopColor="#733E33" />
              <stop offset="50%" stopColor="#C99E66" />
              <stop offset="75%" stopColor="#733E33" />
              <stop offset="100%" stopColor="#8C736C" stopOpacity="0.4" />
            </linearGradient>

            <linearGradient id="surah-bg-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FAF4EF" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#F5ECE5" stopOpacity="0.98" />
            </linearGradient>
          </defs>

          {/* Central Arabesque Cartouche Shape with Inset Corners */}
          <path
            d="M 30 14 
               L 60 14 C 70 8, 80 8, 90 14 
               L 450 14 C 460 8, 470 8, 480 14 
               L 510 14 C 522 14, 530 22, 530 34 
               L 530 52 C 530 64, 522 72, 510 72 
               L 480 72 C 470 78, 460 78, 450 72 
               L 90 72 C 80 78, 70 78, 60 72 
               L 30 72 C 18 72, 10 64, 10 52 
               L 10 34 C 10 22, 18 14, 30 14 Z"
            fill="url(#surah-bg-grad)"
            stroke="url(#surah-border-grad)"
            strokeWidth="2"
          />

          {/* Inner Golden Tracery Line */}
          <path
            d="M 32 18 L 508 18 C 516 18, 524 24, 524 34 L 524 52 C 524 62, 516 68, 508 68 L 32 68 C 24 68, 16 62, 16 52 L 16 34 C 16 24, 24 18, 32 18 Z"
            stroke="#C99E66"
            strokeWidth="0.8"
            strokeDasharray="4 2"
            opacity="0.8"
          />

          {/* Left Floral Palmette Wing */}
          <g transform="translate(18, 25)" stroke="#733E33" strokeWidth="1.2" fill="none">
            <path d="M 0 18 C 12 18, 18 6, 28 6 C 20 16, 24 28, 12 28 Z" fill="#F0E0D6" />
            <circle cx="12" cy="18" r="2.5" fill="#733E33" />
            <path d="M 24 18 L 36 18" strokeLinecap="round" />
          </g>

          {/* Right Floral Palmette Wing (Flipped) */}
          <g transform="translate(522, 25) scale(-1, 1)" stroke="#733E33" strokeWidth="1.2" fill="none">
            <path d="M 0 18 C 12 18, 18 6, 28 6 C 20 16, 24 28, 12 28 Z" fill="#F0E0D6" />
            <circle cx="12" cy="18" r="2.5" fill="#733E33" />
            <path d="M 24 18 L 36 18" strokeLinecap="round" />
          </g>

          {/* Central Top Mihrab Arch Accent */}
          <path
            d="M 250 14 C 255 4, 285 4, 290 14"
            stroke="#733E33"
            strokeWidth="2"
            fill="#FAF4EF"
          />
          <circle cx="270" cy="5" r="2" fill="#C99E66" />

          {/* Central Bottom Accent */}
          <path
            d="M 250 72 C 255 82, 285 82, 290 72"
            stroke="#733E33"
            strokeWidth="2"
            fill="#FAF4EF"
          />
          <circle cx="270" cy="81" r="2" fill="#C99E66" />
        </svg>

        {/* Content Over the Banner */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <h3 className="font-quran text-2xl sm:text-3xl font-black text-[#733E33] leading-none mb-1 tracking-wide">
            سُورَةُ {surahName}
          </h3>
          <div className="flex items-center gap-3 text-[11px] font-tajawal font-bold text-[#8C736C]">
            <span className="text-[#7A9378]">{revelationType}</span>
            <span className="w-1 h-1 rounded-full bg-[#C99E66]"></span>
            <span>آياتُها {versesCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 6. Tactile 3D Circular Rosary with Shaded Vector Beads (مسبحة إلكترونية ثلاثية الأبعاد بخرز متوهج)
 */
interface SvgRosaryRingProps {
  count: number;
  goal: number;
  totalBeads?: number;
  onTap?: () => void;
  className?: string;
  size?: number;
  colorMode?: 'calm' | 'traditional';
}

export const SvgRosaryRing: React.FC<SvgRosaryRingProps> = ({
  count,
  goal,
  totalBeads = 33,
  onTap,
  className = '',
  size = 280,
  colorMode = 'calm',
}) => {
  const radius = size * 0.42;
  const center = size / 2;
  const beadRadius = size * 0.038;

  // Active completed beads in the loop
  const activeBeadsCount = goal > 0 ? Math.round(((count % totalBeads) / totalBeads) * totalBeads) : 0;
  const completionRatio = Math.min(1, count / Math.max(1, goal));

  // Generate bead coordinates on the circle
  const beads = Array.from({ length: totalBeads }, (_, i) => {
    // Start from top (-90 degrees) and go clockwise
    const angle = (i / totalBeads) * 2 * Math.PI - Math.PI / 2;
    const x = center + radius * Math.cos(angle);
    const y = center + radius * Math.sin(angle);
    const isActive = i <= (count % totalBeads);
    const isSpecialDivider = i % 11 === 0; // Every 11 beads (traditional 33-bead divider)

    return { index: i, x, y, isActive, isSpecialDivider, angle };
  });

  return (
    <div
      onClick={onTap}
      className={`relative flex items-center justify-center select-none cursor-pointer ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          {/* Radial Aura Glow */}
          <radialGradient id="ring-aura-glow" cx="50%" cy="50%" r="50%">
            <stop offset="60%" stopColor="#FAF6F2" stopOpacity="0" />
            <stop offset="85%" stopColor="#7A9378" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#733E33" stopOpacity="0.04" />
          </radialGradient>
        </defs>

        {/* Ambient Halo Behind */}
        <circle cx={center} cy={center} r={radius * 1.14} fill="url(#ring-aura-glow)" />

        {/* Rosary String / Cord */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          stroke={colorMode === 'calm' ? '#E4E4E7' : '#D8C2B8'}
          strokeWidth="3"
          strokeDasharray="4 2"
          fill="none"
          opacity="0.8"
        />

        {/* Progress Arc on Cord */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          stroke={colorMode === 'calm' ? '#059669' : '#7A9378'}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={2 * Math.PI * radius}
          strokeDashoffset={2 * Math.PI * radius * (1 - completionRatio)}
          className="transition-all duration-300"
          transform={`rotate(-90 ${center} ${center})`}
        />

        {/* 3D Shaded Vector Beads */}
        {beads.map((bead) => (
          <g key={bead.index} className="transition-all duration-300">
            {/* Subtle Bead Drop Shadow */}
            <circle
              cx={bead.x}
              cy={bead.y + 1.5}
              r={bead.isSpecialDivider ? beadRadius * 1.25 : beadRadius}
              fill="#111312"
              opacity={colorMode === 'calm' ? 0.08 : 0.18}
            />

            {/* Bead Sphere Body with 3D Specular Highlight */}
            <circle
              cx={bead.x}
              cy={bead.y}
              r={bead.isSpecialDivider ? beadRadius * 1.2 : beadRadius}
              fill={
                colorMode === 'calm'
                  ? bead.isSpecialDivider
                    ? '#059669'
                    : bead.isActive
                    ? '#111312'
                    : '#FFFFFF'
                  : bead.isSpecialDivider
                  ? 'url(#gold-bead-grad)'
                  : bead.isActive
                  ? 'url(#sage-bead-grad)'
                  : 'url(#terracotta-bead-grad)'
              }
              stroke={
                colorMode === 'calm'
                  ? bead.isActive
                    ? '#059669'
                    : '#D4D9D6'
                  : bead.isActive
                  ? '#658063'
                  : '#5C2E25'
              }
              strokeWidth={colorMode === 'calm' && bead.isActive ? '1.5' : '0.8'}
            />

            {/* Glowing Bead Specular Light Reflection Point */}
            <circle
              cx={bead.x - (beadRadius * 0.3)}
              cy={bead.y - (beadRadius * 0.3)}
              r={beadRadius * 0.28}
              fill="#FFFFFF"
              opacity="0.95"
            />
          </g>
        ))}

        {/* Traditional Minaret Imam Bead / Tassel at Top */}
        <g transform={`translate(${center}, ${center - radius - beadRadius * 1.4})`}>
          <path
            d="M -4 0 L 4 0 L 2 -12 L 0 -16 L -2 -12 Z"
            fill={colorMode === 'calm' ? '#111312' : 'url(#gold-bead-grad)'}
            stroke={colorMode === 'calm' ? '#059669' : '#997334'}
            strokeWidth="0.8"
          />
          <circle cx="0" cy="-17" r="2.5" fill={colorMode === 'calm' ? '#059669' : '#C99E66'} />
        </g>
      </svg>
    </div>
  );
};

/**
 * 7. Islamic Corner Flourish (زاوية زخرفية إسلامية للبطاقات والإطارات)
 */
interface CornerFlourishProps {
  className?: string;
  size?: number;
  color?: string;
}

export const SvgCornerFlourish: React.FC<CornerFlourishProps> = ({
  className = '',
  size = 36,
  color = '#C99E66',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M 3 3 
           L 24 3 
           C 20 7, 20 12, 24 16 
           C 16 16, 12 20, 12 28 
           L 12 37 
           L 3 37 
           C 3 25, 3 15, 3 3 Z"
        stroke={color}
        strokeWidth="1.2"
        fill="none"
        opacity="0.75"
      />
      <circle cx="10" cy="10" r="2.5" fill={color} opacity="0.8" />
      <path d="M 3 3 L 14 14" stroke={color} strokeWidth="1" opacity="0.6" />
    </svg>
  );
};

/**
 * 8. Dynamic Luminous Circular Progress (حلقة إنجاز متباينة مع رأس متوهج)
 */
interface LuminousProgressProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  glowColor?: string;
  className?: string;
  children?: React.ReactNode;
}

export const SvgLuminousProgress: React.FC<LuminousProgressProps> = ({
  percentage,
  size = 64,
  strokeWidth = 5,
  color = '#7A9378',
  glowColor = '#9DB69B',
  className = '',
  children,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const validPct = Math.min(100, Math.max(0, percentage));
  const strokeDashoffset = circumference - (circumference * validPct) / 100;

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full -rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`prog-grad-${color.replace('#', '')}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={glowColor} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>

        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#EAE0D8"
          strokeWidth={strokeWidth}
          fill="none"
          opacity="0.7"
        />

        {/* Animated Glowing Progress Arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={`url(#prog-grad-${color.replace('#', '')})`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          className="transition-all duration-500 ease-out"
        />
      </svg>

      {/* Centered label or content */}
      {children && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {children}
        </div>
      )}
    </div>
  );
};
