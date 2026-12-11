import React, { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

/**
 * The app has ONE vertical rail on the left edge (AppLeftRail).
 * Its top part holds the account, the app settings and the global navigation;
 * below that is an empty "slot" that each page fills with its own tools.
 *
 * A page puts its tools in the slot by wrapping them in <PageRail>.
 * React context, events and state keep working normally through the portal.
 */
const PageRailSlotContext = createContext<HTMLElement | null>(null);

export const PageRailSlotProvider = PageRailSlotContext.Provider;

interface PageRailProps {
  children: React.ReactNode;
  /** Accessible name for the page tool group. */
  label?: string;
  /** Extra classes for the wrapper inside the slot. */
  className?: string;
}

export const PageRail: React.FC<PageRailProps> = ({ children, label, className = '' }) => {
  const slot = useContext(PageRailSlotContext);
  if (!slot) return null;
  return createPortal(
    <div
      role="group"
      aria-label={label}
      className={`relative flex-1 min-h-fit w-full flex flex-col items-center justify-between select-none ${className}`}
    >
      {children}
    </div>,
    slot
  );
};
