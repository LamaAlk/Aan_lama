import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ReadingMode } from '../types/quran';
import { Hand, RotateCcw } from 'lucide-react';

interface ReadingWheelProps {
  activeWordIdx: number | null;
  totalWords: number;
  readingMode: ReadingMode;
  onSetReadingMode: (mode: ReadingMode) => void;
  /** Advance (+delta = leftward in RTL) or move back (-delta = rightward in RTL) */
  onStepWords: (delta: number) => void;
  /** Pressing/clicking the wheel begins from the first line (word 0) */
  onStartFromFirstLine: () => void;
  onResetToTop: () => void;
}

const PIXELS_PER_ROTATION_STEP = 20;

/**
 * Compact tactile knurled metallic thumbwheel (no words inside/above) + Finger-Trace circle beside it,
 * sized to sit seamlessly inside the 40px pinned bar alongside the page-navigation bar.
 */
export const ReadingWheel: React.FC<ReadingWheelProps> = ({
  activeWordIdx,
  totalWords,
  readingMode,
  onSetReadingMode,
  onStepWords,
  onStartFromFirstLine,
  onResetToTop,
}) => {
  const [wheelOffsetPx, setWheelOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    lastX: number;
    accumulatedDx: number;
    totalMoved: number;
  }>({
    active: false,
    lastX: 0,
    accumulatedDx: 0,
    totalMoved: 0,
  });

  const stepWithMode = (delta: number) => {
    if (readingMode !== 'trace') {
      onSetReadingMode('trace');
    }
    onStepWords(delta);
  };

  const startFirstLineWithMode = () => {
    if (readingMode !== 'trace') {
      onSetReadingMode('trace');
    }
    onStartFromFirstLine();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      lastX: e.clientX,
      accumulatedDx: 0,
      totalMoved: 0,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    dragRef.current.accumulatedDx += dx;
    dragRef.current.totalMoved += Math.abs(dx);

    setWheelOffsetPx((prev) => prev + dx);

    // Dragging LEFT moves the red underline LEFT (advancing through RTL Arabic words)
    while (dragRef.current.accumulatedDx <= -PIXELS_PER_ROTATION_STEP) {
      dragRef.current.accumulatedDx += PIXELS_PER_ROTATION_STEP;
      stepWithMode(2);
    }
    // Dragging RIGHT moves the red underline RIGHT (toward the start of the line/page)
    while (dragRef.current.accumulatedDx >= PIXELS_PER_ROTATION_STEP) {
      dragRef.current.accumulatedDx -= PIXELS_PER_ROTATION_STEP;
      stepWithMode(-2);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    e.stopPropagation();
    const wasQuickTap = dragRef.current.totalMoved < 8;
    dragRef.current.active = false;
    setIsDragging(false);

    if (wasQuickTap) {
      // Pressing/clicking on the wheel starts cleanly from the first line (word 0)
      setWheelOffsetPx(0);
      startFirstLineWithMode();
    } else {
      // Magnetic snap to nearest ridge on release
      setWheelOffsetPx(
        (prev) => Math.round(prev / PIXELS_PER_ROTATION_STEP) * PIXELS_PER_ROTATION_STEP
      );
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (dominant < 0) {
      setWheelOffsetPx((prev) => prev - PIXELS_PER_ROTATION_STEP);
      stepWithMode(2);
    } else if (dominant > 0) {
      setWheelOffsetPx((prev) => prev + PIXELS_PER_ROTATION_STEP);
      stepWithMode(-2);
    }
  };

  const currentPos = activeWordIdx === null ? 0 : Math.min(totalWords, activeWordIdx + 1);

  // Fine milled knurling shift (every 4px ridge cycle)
  const knurlShift = ((wheelOffsetPx % 4) + 4) % 4;

  // Red indicator on the wheel represents exact page progress of the red underline beneath the word:
  // Beginning of page (0) = RIGHT side (88%), Middle (0.5) = CENTER (50%), End of page (1) = LEFT side (12%)
  const pageProgress =
    activeWordIdx === null || totalWords <= 1
      ? 0
      : Math.max(0, Math.min(1, activeWordIdx / (totalWords - 1)));
  const redMarkerPercent = 88 - pageProgress * 76;
  const isTraceActive = readingMode === 'trace';

  return (
    <div
      className="relative z-30 flex flex-col items-center justify-center gap-[2px] select-none shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Compact Row: Metallic Wheel Capsule + Finger-Trace Circle */}
      <div className="flex items-center gap-1.5">
        {/* Compact Pill Bezel Housing (Reversed RTL flow): [ + (left/forward) | Knurled Drum | − (right/back) ] */}
        <div
          dir="ltr"
          className="relative h-[24px] px-1 rounded-full border border-[#D4CEC2] mono:border-neutral-300 dark:border-[#3A352D] flex items-center gap-1 shadow-[0_3px_8px_-4px_rgba(0,0,0,0.28),inset_0_1px_1px_rgba(255,255,255,0.85)] dark:shadow-[0_4px_10px_-4px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)]"
          style={{
            background:
              'linear-gradient(180deg, #FBFBF8 0%, #EFECE4 55%, #E3DFD5 100%)',
          }}
        >
          {/* Monochrome housing overlay */}
          <div className="pointer-events-none hidden mono:block absolute inset-0 rounded-full bg-gradient-to-b from-white via-neutral-100 to-neutral-200" />
          {/* Dark mode housing overlay */}
          <div className="pointer-events-none hidden dark:block absolute inset-0 rounded-full bg-gradient-to-b from-[#2E2A24] via-[#221F1A] to-[#181612]" />

          {/* Left Plus Button (+2 words, RTL forward) */}
          <button
            type="button"
            onClick={() => {
              setWheelOffsetPx((prev) => prev - 14);
              stepWithMode(2);
            }}
            aria-label="تقدم كلمتين"
            title="تقدم كلمتين"
            className="relative z-10 w-4 h-4 rounded-full flex items-center justify-center text-[#8B867D] hover:text-[#1C1917] mono:text-neutral-500 mono:hover:text-black dark:text-[#9E9484] dark:hover:text-white text-xs font-semibold leading-none transition-colors cursor-pointer"
          >
            +
          </button>

          {/* Recessed Cylindrical Knurled Drum Slot */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="بكرة التمرير بالعجلة"
            aria-valuemin={0}
            aria-valuemax={totalWords}
            aria-valuenow={currentPos}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === ' ') {
                e.preventDefault();
                setWheelOffsetPx((prev) => prev - 14);
                stepWithMode(2);
              } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                setWheelOffsetPx((prev) => prev + 14);
                stepWithMode(-2);
              }
            }}
            className={`relative z-10 w-[172px] sm:w-[208px] h-[18px] rounded-[3px] overflow-hidden touch-none border border-[#2A2825]/85 dark:border-black transition-shadow ${
              isDragging
                ? 'cursor-grabbing ring-1 ring-[#14532D]/30 mono:ring-black/25 dark:ring-[#4ADE80]/30'
                : 'cursor-grab'
            }`}
            style={{
              background:
                'linear-gradient(180deg, #E8E7E2 0%, #F7F7F4 28%, #DCDCD5 68%, #A5A59E 100%)',
              boxShadow:
                '0 2px 5px -1px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255,255,255,0.75)',
            }}
          >
            {/* Dark mode metallic drum base */}
            <div className="pointer-events-none hidden dark:block absolute inset-0 bg-gradient-to-b from-[#666057] via-[#7A7369] to-[#3A352E]" />

            {/* Fine vertical knurled ridges */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-85"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, rgba(0,0,0,0.24) 0px, rgba(0,0,0,0.24) 1px, rgba(255,255,255,0.58) 1px, rgba(255,255,255,0.58) 2px, transparent 2px, transparent 4px)',
                backgroundPosition: `${knurlShift}px 0`,
              }}
            />

            {/* Signature Vertical Red Indicator Line magnetically snapping to word detents */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-[2.5px] -translate-x-1/2"
              style={{
                left: `${redMarkerPercent}%`,
                transition: isDragging
                  ? 'none'
                  : 'left 200ms cubic-bezier(0.22, 1.32, 0.36, 1)',
                background:
                  'linear-gradient(180deg, #DC2626 0%, #B91C1C 58%, #7F1D1D 100%)',
                boxShadow: '0 0 3px rgba(220, 38, 38, 0.55)',
              }}
            />

            {/* Deep Black Curvature Shading on BOTH left & right ends to show 3D cylindrical roundness */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 8%, rgba(0,0,0,0.24) 17%, rgba(0,0,0,0.04) 28%, rgba(255,255,255,0.34) 50%, rgba(0,0,0,0.04) 72%, rgba(0,0,0,0.24) 83%, rgba(0,0,0,0.62) 92%, rgba(0,0,0,0.92) 100%)',
                boxShadow:
                  'inset 8px 0 9px -2px rgba(0,0,0,0.85), inset -8px 0 9px -2px rgba(0,0,0,0.85), inset 0 1px 1px rgba(255,255,255,0.35), inset 0 -2px 3px rgba(0,0,0,0.45)',
              }}
            />
          </div>

          {/* Right Minus Button (−2 words, RTL back) */}
          <button
            type="button"
            onClick={() => {
              setWheelOffsetPx((prev) => prev + 14);
              stepWithMode(-2);
            }}
            aria-label="رجوع كلمتين"
            title="رجوع كلمتين"
            className="relative z-10 w-4 h-4 rounded-full flex items-center justify-center text-[#8B867D] hover:text-[#1C1917] mono:text-neutral-500 mono:hover:text-black dark:text-[#9E9484] dark:hover:text-white text-xs font-semibold leading-none transition-colors cursor-pointer"
          >
            −
          </button>
        </div>

        {/* Compact Finger-Trace Circle Button right beside the wheel */}
        <button
          type="button"
          onClick={() => onSetReadingMode(isTraceActive ? 'full' : 'trace')}
          aria-pressed={isTraceActive}
          aria-label="التمرير بالإصبع"
          title={isTraceActive ? 'التمرير بالإصبع مفعّل' : 'تفعيل التمرير بالإصبع'}
          className={`w-[24px] h-[24px] rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-[0_3px_8px_-4px_rgba(0,0,0,0.28)] ${
            isTraceActive
              ? 'border-[#15803D] dark:border-[#4ADE80] bg-[#15803D] dark:bg-[#2E7D4F] text-white ring-1 ring-[#15803D]/25 dark:ring-[#4ADE80]/25'
              : 'border-[#D4CEC2] mono:border-neutral-300 dark:border-[#3A352D] bg-gradient-to-b from-[#FBFBF8] to-[#E6E2D8] mono:from-white mono:to-neutral-200 dark:from-[#2C2822] dark:to-[#1B1814] text-[#6E6352] mono:text-neutral-600 dark:text-[#9E9484] hover:border-[#14532D] mono:hover:border-black'
          }`}
        >
          <Hand className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={() => setIsHelpOpen(true)}
          aria-label="شرح طريقتي التمرير"
          title="شرح طريقتي التمرير"
          className="w-5 h-5 rounded-full bg-neutral-200 dark:bg-[#2C2822] text-[12px] font-bold leading-none flex items-center justify-center cursor-pointer shrink-0"
        >
          !
        </button>

        {/* Quiet icon-only rewind to top button when actively tracing */}
        {isTraceActive && activeWordIdx !== null && (
          <button
            type="button"
            onClick={onResetToTop}
            title="العودة لأعلى الصفحة"
            aria-label="العودة لأعلى الصفحة"
            className="w-5 h-5 rounded-full border border-[#DCD2BF] mono:border-neutral-300 dark:border-[#363028] bg-[#F6F0E4] mono:bg-white dark:bg-[#23201B] text-[#7A6F5D] hover:text-[#14532D] mono:hover:text-black dark:text-[#9E9484] dark:hover:text-[#4ADE80] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {isHelpOpen && createPortal(
        <div className="fixed inset-0 z-[90] bg-black/40 flex items-center justify-center p-4" onClick={(e) => { e.stopPropagation(); setIsHelpOpen(false); }}>
          <div dir="rtl" role="dialog" aria-label="طريقتا التمرير" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-2xl bg-white dark:bg-[#1E1B17] text-[#1C1917] dark:text-[#F2ECE0] p-3 text-center shadow-2xl">
            <div className="text-[12px] font-bold mb-2">طريقتان لدعم التركيز ودقة الإحصاء</div>
            <svg viewBox="0 0 240 90" className="w-full" aria-hidden="true">
              {/* finger: words with a line growing under them */}
              <g fill="currentColor" opacity="0.25">
                <rect x="196" y="28" width="34" height="9" rx="4.5" /><rect x="164" y="28" width="26" height="9" rx="4.5" /><rect x="128" y="28" width="30" height="9" rx="4.5" />
              </g>
              <path d="M230 45H160" stroke="#15803D" strokeWidth="3" strokeLinecap="round" />
              <circle cx="158" cy="62" r="11" fill="#15803D" />
              <circle cx="158" cy="62" r="18" fill="none" stroke="#15803D" strokeWidth="1.5" opacity="0.35" />
              <path d="M222 66H188m7-6-7 6 7 6" fill="none" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              {/* wheel: ridged drum with its red mark */}
              <rect x="10" y="32" width="96" height="30" rx="15" fill="currentColor" opacity="0.1" />
              <rect x="22" y="37" width="72" height="20" rx="3" fill="#3f3b35" />
              {Array.from({ length: 13 }, (_, i) => <rect key={i} x={28 + i * 5} y="38" width="1.5" height="18" fill="#fff" opacity="0.45" />)}
              <rect x="66" y="37" width="3" height="20" fill="#DC2626" />
              <path d="M78 76H38m7-6-7 6 7 6" fill="none" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="grid grid-cols-2 gap-2 mt-1 text-[10.5px] leading-snug">
              <p><b>الإصبع</b><br />اضغطي الزر الأخضر ثم مرّري إصبعك تحت الكلمات</p>
              <p><b>العجلة</b><br />اسحبيها أو اضغطي + و − لتتقدمي كلمتين</p>
            </div>
            <button type="button" className="mt-2 rounded-lg bg-[#15803D] text-white text-[11px] font-semibold px-4 py-1 cursor-pointer" onClick={() => setIsHelpOpen(false)}>فهمت</button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
