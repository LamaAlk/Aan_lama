/** دائرة تحديث داخلها 0: زر تصفير الإحصائيات. */
import React from 'react';

export const ZeroIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <text x="12" y="16" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="11" fontWeight="700" fill="currentColor" stroke="none">0</text>
  </svg>
);
