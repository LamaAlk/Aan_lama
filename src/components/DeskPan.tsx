import { useEffect, type ReactNode } from 'react';
import {createPortal} from 'react-dom';
import type { DeskBinderSection } from './DeskBinderPage';
import type { DeskBookContent } from '../scene/DeskSurfaceProjection';
import type { PreviewCover } from '../scene/RaqimMaterialBridge';
import { UnifiedScene } from './UnifiedScene';

export function DeskPan({ enabled, previewCover, previewSection, onPreviewChange, previewContent, onBookOptions, archive, onCloseArchive, children }: {
  enabled: boolean;
  previewCover?: PreviewCover;
  previewSection?: DeskBinderSection;
  onPreviewChange?: (open: boolean) => void;
  previewContent?: DeskBookContent;
  onBookOptions?: (id: string) => void;
  archive?: 'calendar'|'binder'|null;
  onCloseArchive?:()=>void;
  children: ReactNode;
}) {
  const projected = enabled;
  useEffect(() => {
    onPreviewChange?.(projected);
  }, [projected]); // The callback reflects the calendar state from the render in which the workspace changed.

  if (!projected) return <>{children}</>;

  return (
    <div data-desk-surface="true" data-desk-projection="3d" data-desk-section={previewSection}
      className="absolute inset-0 z-[3] overflow-hidden">
      <UnifiedScene key={previewContent?.books.map(book=>book.id).join('|')??''} content={previewContent} onBookOptions={onBookOptions} cover={previewCover} />
      {archive&&createPortal(<div role="dialog" aria-modal="true" aria-label={archive==='calendar'?'التقويم القديم':'دفتر المكتب القديم'} className="fixed inset-0 z-[90] bg-black/30 grid place-items-center p-2" onClick={onCloseArchive}><div dir="rtl" className="bg-white text-neutral-900 w-[min(96vw,1050px)] h-[min(92dvh,850px)] rounded-xl flex flex-col overflow-hidden" onClick={e=>e.stopPropagation()}><header className="flex shrink-0 justify-between items-center border-b px-3 py-2"><strong>{archive==='calendar'?'التقويم القديم':'دفتر المكتب القديم'}</strong><button type="button" aria-label="إغلاق" onClick={onCloseArchive}>×</button></header><div className="raqim-archive-content relative flex-1 min-h-0 overflow-auto" data-raqim-archive={archive}>{children}</div></div></div>,document.body)}
    </div>
  );
}
