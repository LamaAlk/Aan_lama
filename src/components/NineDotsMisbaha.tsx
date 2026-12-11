import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { MisbahaItem } from '../types';
import { soundPlayer } from '../utils/storage';

interface NineDotsMisbahaProps {
  activeMis: MisbahaItem;
  onIncrement: () => void;
  onReset: () => void;
  soundEnabled: boolean;
}

export const NineDotsMisbaha: React.FC<NineDotsMisbahaProps> = ({
  activeMis,
  onIncrement,
  soundEnabled,
}) => {
  const cognitiveSequence = useMemo(() => [4, 0, 8, 2, 6, 1, 7, 3, 5], []);
  const [completedDots, setCompletedDots] = useState<number[]>([]);
  const [activeDot, setActiveDot] = useState<number>(cognitiveSequence[0]);

  useEffect(() => {
    const dotsDone = activeMis.count % 9;
    if (dotsDone === 0) {
      if (activeMis.count > 0) {
        setCompletedDots(cognitiveSequence);
        const timer = setTimeout(() => {
          setCompletedDots([]);
          setActiveDot(cognitiveSequence[0]);
        }, 260);
        return () => clearTimeout(timer);
      } else {
        setCompletedDots([]);
        setActiveDot(cognitiveSequence[0]);
      }
    } else {
      const done = cognitiveSequence.slice(0, dotsDone);
      setCompletedDots(done);
      setActiveDot(cognitiveSequence[dotsDone] ?? cognitiveSequence[0]);
    }
  }, [activeMis.count, cognitiveSequence]);

  const handleDotClick = (index: number) => {
    if (index === activeDot) {
      if (soundEnabled) {
        soundPlayer.playBeadClick();
      }
      onIncrement();
    }
  };

  const dots = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="flex-1 w-full flex flex-col items-center justify-center p-4 select-none">
      <div className="grid grid-cols-3 gap-6 sm:gap-7 max-w-[300px] sm:max-w-[340px] mx-auto">
        {dots.map((dotIndex) => {
          const isCompleted = completedDots.includes(dotIndex);
          const isActive = dotIndex === activeDot && !isCompleted;
          const numberLabel = dotIndex + 1;

          let styleClass =
            'bg-[#FFFFFF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#7A7267] dark:text-[#7B746A] cursor-default';
          if (isCompleted) {
            styleClass =
              'bg-[#EFECE5] dark:bg-[#24211D] border border-[#D4CBB8] dark:border-[#3D3830] text-[#8B6F47] dark:text-[#C5A572] cursor-default';
          } else if (isActive) {
            styleClass =
              'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] ring-4 ring-[#8B6F47]/15 dark:ring-[#C5A572]/20 cursor-pointer shadow-sm';
          }

          return (
            <motion.button
              key={dotIndex}
              onClick={() => handleDotClick(dotIndex)}
              whileTap={isActive ? { scale: 0.94 } : {}}
              animate={{ scale: isActive ? 1.04 : 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center transition-colors duration-150 outline-none ${styleClass}`}
              aria-label={`نقطة ${numberLabel}`}
            >
              <span className="text-lg sm:text-xl font-mono font-semibold tabular-nums pointer-events-none">
                {numberLabel}
              </span>
            </motion.button>
          );
        })}
      </div>

      <div className="mt-8 flex items-center gap-2 text-sm font-mono tabular-nums text-[#6E675C] dark:text-[#A59D90]">
        <span className="text-2xl font-semibold text-[#1A1917] dark:text-[#F3EFE7]">
          {activeMis.count}
        </span>
        <span>/</span>
        <span>{activeMis.goal}</span>
      </div>
    </div>
  );
};
