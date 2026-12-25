/** أيقونات أقسام كليم بالحواس: الأذن للسمع، العين للبصر، والفم المتكلم للتسميع */
import React from 'react';

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const EarIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...line}>
    <path d="M6 9.2a6 6 0 0 1 12 0c0 4.6-4.2 5.2-4.2 8.9a3.2 3.2 0 0 1-6 1.4" />
    <path d="M9.2 9.6a2.8 2.8 0 0 1 5.6-.2c0 1.6-1.9 1.9-1.9 3.6" />
  </svg>
);
export const EyeIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M1.8 12C5 7.4 8.4 5 12 5s7 2.4 10.2 7C19 16.6 15.6 19 12 19s-7-2.4-10.2-7z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M12 12V7.4a4.6 4.6 0 0 1 4.6 4.6z" />
    <path d="M12 12h4.6a4.6 4.6 0 0 1-4.6 4.6z" opacity=".4" />
    <path d="M12 12v4.6A4.6 4.6 0 0 1 7.4 12z" opacity=".75" />
    <path d="M12 12H7.4A4.6 4.6 0 0 1 12 7.4z" opacity=".22" />
  </svg>
);
export const MouthIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...line}>
    <path d="M1.8 12c2-3.3 4-5 5.6-5 .9 0 1.3.7 1.9.7S10.300 7 11.200 7c1.600 0 3.600 1.700 5.600 5-1.900 3.500-4.500 5.200-7.500 5.200S3.700 15.500 1.800 12z" />
    <path d="M5 12c1.300-1 2.800-1.300 4.300-1.300s3 .3 4.300 1.300c-1.200 1.300-2.700 1.900-4.300 1.900S6.200 13.300 5 12z" fill="currentColor" stroke="none" />
    <path d="M19 9.300c.6.800.9 1.700.9 2.700s-.3 1.900-.9 2.700M21.300 7.200c1 1.400 1.500 3 1.500 4.800s-.5 3.400-1.500 4.800" strokeWidth="1.600" />
  </svg>
);
export const TouchIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...line}>
    <path d="M9.500 13.500V7.200a1.600 1.600 0 0 1 3.200 0v4.300l4.700.9a2.200 2.200 0 0 1 1.800 2.400l-.4 3.200a4 4 0 0 1-4 3.500h-2.600a4 4 0 0 1-3-1.400l-3.600-4.200a1.500 1.500 0 0 1 2.200-2z" />
    <path d="M6.600 8.200a4.600 4.600 0 1 1 9 0" />
  </svg>
);
