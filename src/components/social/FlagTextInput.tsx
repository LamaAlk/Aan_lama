/**
 * A text box where typing "#" opens the list of available flags (issued by the admin).
 * Picking one removes the "#…" text and adds the flag as a chip with a flag sign.
 */
import React, { useMemo, useRef, useState } from 'react';
import { FlagDef, flagHallKey, parseHallKey } from '../../cloud/cloud';
import { FlagChip, FlagGlyph } from './ui';

interface Props {
  value: string;
  onChange: (v: string) => void;
  flags: FlagDef[];
  /** Hall keys attached to the post, e.g. ["today:2026-11-29", "project_journey"]. */
  selected: string[];
  onChangeSelected: (keys: string[]) => void;
  /** Date of the post (daily flags point to that day's hall). */
  dateStr: string;
  placeholder?: string;
  className?: string;
  rows?: number;
}

export const FlagTextInput: React.FC<Props> = ({
  value,
  onChange,
  flags,
  selected,
  onChangeSelected,
  dateStr,
  placeholder,
  className = '',
  rows = 2,
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const [query, setQuery] = useState<{ start: number; text: string } | null>(null);
  const [highlight, setHighlight] = useState(0);

  const options = useMemo(() => {
    if (!query) return [];
    const q = query.text.trim();
    return flags.filter((f) => f.active && (!q || f.label.includes(q) || f.id.includes(q)));
  }, [flags, query]);

  const detect = (text: string, caret: number) => {
    const before = text.slice(0, caret);
    const m = before.match(/(^|\s)#([^\s#]*)$/);
    if (m) {
      setQuery({ start: caret - m[2].length - 1, text: m[2] });
      setHighlight(0);
    } else {
      setQuery(null);
    }
  };

  const pick = (flag: FlagDef) => {
    if (!query) return;
    const el = ref.current;
    const caret = el?.selectionStart ?? value.length;
    const next = (value.slice(0, query.start) + value.slice(caret)).replace(/\s{2,}/g, ' ');
    onChange(next);
    const key = flagHallKey(flag, dateStr);
    if (!selected.includes(key)) onChangeSelected([...selected, key]);
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(query.start, query.start);
    });
  };

  const labelOf = (key: string) => {
    const { flagId } = parseHallKey(key);
    return flags.find((f) => f.id === flagId)?.label || flagId;
  };

  return (
    <div className="relative space-y-1">
      <textarea
        ref={ref}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          detect(e.target.value, e.target.selectionStart ?? e.target.value.length);
        }}
        onKeyDown={(e) => {
          if (!query || !options.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlight((h) => (h + 1) % options.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlight((h) => (h - 1 + options.length) % options.length);
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            pick(options[highlight]);
          } else if (e.key === 'Escape') {
            setQuery(null);
          }
        }}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        className={`w-full resize-none ${className}`}
      />

      {query && (
        <div
          role="listbox"
          aria-label="الأعلام المتاحة"
          className="absolute z-50 top-full mt-1 right-0 w-56 rounded-xl bg-[#FFFFFF] dark:bg-[#211F1B] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-xl p-1"
        >
          <div className="px-2 py-1 text-[10px] text-[#8A8378] font-alexandria">الأعلام المتاحة</div>
          {options.length === 0 ? (
            <div className="px-2 py-2 text-[11px] text-[#8A8378]">لا يوجد علم بهذا الاسم</div>
          ) : (
            options.map((f, i) => (
              <button
                key={f.id}
                type="button"
                role="option"
                aria-selected={i === highlight}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(f);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-alexandria cursor-pointer ${
                  i === highlight ? 'bg-[#FBF1E6] dark:bg-[#33261A] text-[#964112] dark:text-[#E2B985]' : ''
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <FlagGlyph className="w-3.5 h-3.5" />
                  {f.label}
                </span>
                <span className="text-[9px] text-[#8A8378]">{f.kind === 'daily' ? 'اليوم فقط' : 'دائم'}</span>
              </button>
            ))
          )}
        </div>
      )}

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selected.map((key) => (
            <FlagChip
              key={key}
              label={labelOf(key)}
              onRemove={() => onChangeSelected(selected.filter((k) => k !== key))}
            />
          ))}
        </div>
      )}
    </div>
  );
};
