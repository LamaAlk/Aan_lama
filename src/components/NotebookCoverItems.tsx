/** What she laid on the closed cover (the right half of the book): photos and writing. */
import React from 'react';
import { NotebookCoverItem } from '../types';

export const CoverItemView: React.FC<{ item: NotebookCoverItem; textPx?: number }> = ({ item, textPx = 14 }) =>
  item.kind === 'photo' && item.url ? (
    <img
      src={item.url}
      alt=""
      draggable={false}
      className="block w-full h-auto select-none pointer-events-none"
      style={{ boxShadow: '0 2px 5px rgba(0,0,0,0.35)', border: '3px solid #FBF8F1', borderRadius: 2 }}
    />
  ) : (
    <span
      className="block w-full text-center font-alexandria font-bold leading-tight select-none pointer-events-none whitespace-pre-wrap"
      style={{ fontSize: textPx, color: '#2C241D', textShadow: '0 1px 0 rgba(255,255,255,0.4)' }}
    >
      {item.text}
    </span>
  );

export const NotebookCoverItems: React.FC<{ items: NotebookCoverItem[] }> = ({ items }) => (
  <div aria-hidden="true" className="absolute top-0 bottom-0 left-1/2 right-0 z-[23] pointer-events-none overflow-hidden">
    {items.map((it) => (
      <div
        key={it.id}
        className="absolute"
        style={{
          left: `${it.x}%`,
          top: `${it.y}%`,
          width: `${it.w}%`,
          transform: `translate(-50%, -50%) rotate(${it.rot}deg)`,
        }}
      >
        <CoverItemView item={it} textPx={13} />
      </div>
    ))}
  </div>
);
