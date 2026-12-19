import React from 'react';

/**
 * Lama (Dec 2026): مسطور is her studio project «صحيفة رقيم» (the 3D desk scene).
 * It runs as its own page (mastoor.html) so «آن»'s 9px root and styles don't reach it.
 */
export const MastoorFrame: React.FC = () => (
  <iframe
    src="./mastoor.html"
    title="مسطور"
    className="flex-1 min-h-0 w-full border-0 block"
    allow="fullscreen; clipboard-write"
  />
);
