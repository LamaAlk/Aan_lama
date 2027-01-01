import React from 'react';
import { toArabicDigits } from '../data/surahs';

interface QuranMedallionProps {
  number: number;
  /** Size variant: inline inside ayah text or compact badge in Surah index/header */
  variant?: 'ayah' | 'surah';
  className?: string;
  title?: string;
}

/**
 * Authentic Madani Mushaf ornate rosette medallion (فواصل وزخرفة أرقام الآيات والسور)
 * rendered as crisp inline SVG with centered Arabic-Indic numerals.
 */
export const QuranMedallion: React.FC<QuranMedallionProps> = ({
  number,
  variant = 'ayah',
  className = '',
  title,
}) => {
  const digits = toArabicDigits(number);
  const digitCount = String(number).length;

  // Dynamic font size so 1, 2, or 3 digit numbers sit cleanly inside the ornate medallion
  const svgFontSize =
    digitCount === 1 ? 13.5 : digitCount === 2 ? 11.5 : 9.6;

  if (variant === 'surah') {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
        title={title}
      >
        <svg
          width="34"
          height="34"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          {/* Outer 8-point Islamic star / ornate Mushaf rosette */}
          <path
            d="M18 1.8L21.5 6.3L27.2 5.4L27.9 11.1L33 13.8L30.8 18L33 22.2L27.9 24.9L27.2 30.6L21.5 29.7L18 34.2L14.5 29.7L8.8 30.6L8.1 24.9L3 22.2L5.2 18L3 13.8L8.1 11.1L8.8 5.4L14.5 6.3L18 1.8Z"
            stroke="currentColor"
            strokeWidth="1.15"
            fill="currentColor"
            fillOpacity="0.06"
          />
          <circle
            cx="18"
            cy="18"
            r="10.8"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
          <text
            x="18"
            y="18.6"
            textAnchor="middle"
            dominantBaseline="central"
            fill="currentColor"
            fontSize={digitCount >= 3 ? 9.5 : 11.5}
            fontWeight="700"
            className="font-ui tabular-nums"
          >
            {digits}
          </text>
        </svg>
      </span>
    );
  }

  // Inline Mushaf Ayah end rosette (شكل قوس/فاصلة الآية القرآنية المعروفة في المصحف)
  return (
    <span
      className={`inline-flex items-center justify-center align-middle mx-[0.22em] select-none transition-colors duration-200 ${className}`}
      style={{ width: '1.18em', height: '1.18em' }}
      title={title}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        className="w-full h-full overflow-visible"
        aria-label={title ?? `آية ${digits}`}
      >
        {/* Top & bottom finial flourishes of the classic Mushaf ayah medallion */}
        <path
          d="M18 1.5C19.6 4.4 22.2 5.2 25 5.4C26.4 8 28.4 10 31 11.3C30.8 14.1 31.8 16.5 34.2 18C31.8 19.5 30.8 21.9 31 24.7C28.4 26 26.4 28 25 30.6C22.2 30.8 19.6 31.6 18 34.5C16.4 31.6 13.8 30.8 11 30.6C9.6 28 7.6 26 5 24.7C5.2 21.9 4.2 19.5 1.8 18C4.2 16.5 5.2 14.1 5 11.3C7.6 10 9.6 8 11 5.4C13.8 5.2 16.4 4.4 18 1.5Z"
          stroke="currentColor"
          strokeWidth="1.3"
          fill="currentColor"
          fillOpacity="0.07"
        />
        {/* Inner delicate ring */}
        <circle
          cx="18"
          cy="18"
          r="10.2"
          stroke="currentColor"
          strokeWidth="0.95"
          strokeOpacity="0.7"
        />
        {/* Centered Arabic-Indic ayah numeral */}
        <text
          x="18"
          y="18.7"
          textAnchor="middle"
          dominantBaseline="central"
          fill="currentColor"
          fontSize={svgFontSize}
          fontWeight="700"
          className="font-surah"
        >
          {digits}
        </text>
      </svg>
    </span>
  );
};
