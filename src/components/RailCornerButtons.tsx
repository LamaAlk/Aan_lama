/** The small round buttons: full screen, its lock, and undo (white side rail). */
import React, { useEffect, useState } from 'react';
import { Lock, LockOpen, Maximize2, Minimize2, Undo2 } from 'lucide-react';
import { FS_LOCK_EVENT, isFullscreenLocked, setFullscreenLocked } from '../utils/fullscreenLock';
import { canFullscreen, isFullscreen, toggleFullscreen } from '../utils/fullscreen';
import { UNDO_STATE_EVENT, UndoStateDetail, canUndoNow, requestUndo } from '../utils/undo';

const btn =
  'w-8 h-8 rounded-full bg-[#141311] text-[#F3EFE6] flex items-center justify-center shadow-[0_8px_18px_-8px_rgba(0,0,0,0.5)] cursor-pointer hover:scale-105 transition-transform disabled:opacity-35 disabled:cursor-default disabled:hover:scale-100';

const barBtn =
  'w-[30px] h-[30px] rounded-full bg-[#F5F2ED] dark:bg-[#1C1A17] text-[#3A3A3A] dark:text-[#EAE4DA] border border-[#D1D1D1]/45 dark:border-[#C5A572]/20 shadow-[0_4px_16px_rgba(0,0,0,0.06),0_1px_3px_rgba(0,0,0,0.05)] flex items-center justify-center cursor-pointer hover:opacity-75 transition-opacity disabled:opacity-35 disabled:cursor-default';

const railBtn =
  'w-5 h-5 rounded-md bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#1A1917] dark:text-[#F3EFE7] hover:border-[#C5A572] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-default disabled:hover:border-[#E5E1D8]';

/** أول شريط التبويبات في بطاقة البروفايل */
const cardBtn =
  'w-7 h-9 rounded-lg bg-[#F3F3F3] dark:bg-[#24211D] text-[#1A1917] dark:text-[#F3EFE7] flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-default';

export const RailCornerButtons: React.FC<{ variant?: 'round' | 'bar' | 'rail' | 'card' }> = ({ variant = 'round' }) => {
  const cls = variant === 'bar' ? barBtn : variant === 'rail' ? railBtn : variant === 'card' ? cardBtn : btn;
  const [full, setFull] = useState(() => (typeof document !== 'undefined' ? isFullscreen() : false));
  const [canUndo, setCanUndo] = useState(canUndoNow);
  const [locked, setLocked] = useState(() => (typeof window !== 'undefined' ? isFullscreenLocked() : false));
  useEffect(() => {
    const onLock = (e: Event) => setLocked(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(FS_LOCK_EVENT, onLock);
    return () => window.removeEventListener(FS_LOCK_EVENT, onLock);
  }, []);
  useEffect(() => {
    const onFs = () => setFull(isFullscreen());
    const onUndo = (e: Event) => setCanUndo(Boolean((e as CustomEvent<UndoStateDetail>).detail?.canUndo));
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    window.addEventListener(UNDO_STATE_EVENT, onUndo);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
      window.removeEventListener(UNDO_STATE_EVENT, onUndo);
    };
  }, []);
  return (
    <>
      {variant !== 'bar' && canFullscreen() && (
        <button
          type="button"
          onClick={() => {
            // while locked, this button does not leave full screen
            if (locked && full) return;
            void toggleFullscreen();
          }}
          aria-label={full ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'}
          title={full ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'}
          className={cls}
        >
          {full ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>
      )}
      {canFullscreen() && (variant === 'rail' || variant === 'card') && (
        <button
          type="button"
          onClick={() => void setFullscreenLocked(!locked)}
          aria-pressed={locked}
          aria-label={locked ? 'فك تقييد ملء الشاشة' : 'تقييد ملء الشاشة'}
          title={locked ? 'فك تقييد ملء الشاشة' : 'تقييد ملء الشاشة: ما يطلع منه إلا إذا فكيتيه'}
          className={`${cls} ${locked ? '!bg-[#13501B] !text-white dark:!bg-[#8FC79D] dark:!text-[#141311]' : ''}`}
        >
          {locked ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
        </button>
      )}
      {variant !== 'bar' && (
      <button
        type="button"
        onClick={requestUndo}
        disabled={!canUndo}
        aria-label="تراجع"
        title="تراجع (Ctrl+Z)"
        className={cls}
      >
        <Undo2 className="w-3 h-3" />
      </button>
      )}
    </>
  );
};
