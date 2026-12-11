import React from 'react';
import { NotebookBookmark } from '../types';
import { showSetOf } from './NotebookRibbons';

const OPTIONS: Array<{ id: 'first' | 'cover' | 'all'; label: string }> = [
  { id: 'first', label: 'بداية القسم' },
  { id: 'cover', label: 'الغلاف' },
  { id: 'all', label: 'جميع صفحات القسم' },
];

/** Where a ribbon's body shows: tick any mix of the section's start, the cover, and all its pages. */
export const ShowChecks: React.FC<{ b: NotebookBookmark; onPatch: (p: Partial<NotebookBookmark>) => void }> = ({ b, onPatch }) => {
  const set = showSetOf(b);
  return (
    <div role="group" aria-label="وين يطلع جسم الشريط" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-[10px] font-alexandria font-semibold text-[#57534E] dark:text-[#B8B2A6]">الظهور :</span>
      {OPTIONS.map((o) => (
        <label key={o.id} className="flex items-center gap-1 text-[10.5px] font-alexandria cursor-pointer text-[#1A1917] dark:text-[#F3EFE6]">
          <input
            type="checkbox"
            checked={set[o.id]}
            onChange={(e) => onPatch({ showSet: { ...set, [o.id]: e.target.checked } })}
            className="accent-[#8B6F47] w-3.5 h-3.5 cursor-pointer"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
};
