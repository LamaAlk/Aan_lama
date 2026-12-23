import React, { useEffect, useState } from 'react';
import { MushafBookmark } from './BookmarkPopover';
import { KaleemRecitationPanel } from './KaleemRecitationPanel';
import { VoiceSabhahPanel } from './VoiceSabhahPanel';
import { VoiceMemoryPanel } from './VoiceMemoryPanel';
import { Fingerprint, Headphones, Mic } from 'lucide-react';

export type KaleemMode = 'memory' | 'recitation' | 'voice_sabhah';

interface KaleemViewProps {
  currentQuranPage: number;
  initialMode?: KaleemMode;
  activeSabhahText?: string;
  activeSabhahTarget?: number;
  totalDailyTasbih: number;
  onRecordTasbih: (linkedDhikrId?: string, target?: number) => void;
  bookmarks: MushafBookmark[];
  onOpenQuranPage: (pageNumber: number) => void;
  onSaveAsDhikr: (payload: { title: string; text: string; source: string }) => void;
}

export const KaleemView: React.FC<KaleemViewProps> = ({
  currentQuranPage,
  initialMode = 'recitation',
  activeSabhahText,
  activeSabhahTarget,
  totalDailyTasbih,
  onRecordTasbih,
  bookmarks,
  onOpenQuranPage,
  onSaveAsDhikr,
}) => {
  const [mode, setMode] = useState<KaleemMode>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  return (
    <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col bg-[#EFE9DC] mono:bg-[#F3F3F3] dark:bg-[#11100D]">
      {/* Compact Kaleem Sub-Navigation Bar: التلاوة | المسبحة الصوتية */}
      <div className="shrink-0 h-11 px-2 bg-white dark:bg-[#171512] flex items-center justify-end">
        <div
          role="tablist"
          aria-label="أقسام كليم"
          className="inline-flex items-center p-0.5 rounded-lg bg-[#EAE2D2] mono:bg-neutral-100 dark:bg-[#23201B] border border-[#D8CEBC] mono:border-neutral-200 dark:border-[#322D25] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'memory'}
            onClick={() => setMode('memory')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'memory'
                ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                : 'text-[#5D5344] mono:text-neutral-600 dark:text-[#A39A8B]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>الذاكرة الصوتية</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'recitation'}
            onClick={() => setMode('recitation')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'recitation'
                ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                : 'text-[#5D5344] mono:text-neutral-600 dark:text-[#A39A8B]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>التلاوة</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'voice_sabhah'}
            onClick={() => setMode('voice_sabhah')}
            className={`h-7 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'voice_sabhah'
                ? 'bg-[#FCF9F2] mono:bg-white dark:bg-[#14532D] text-[#14532D] mono:text-black dark:text-[#FCF9F2] shadow-xs'
                : 'text-[#5D5344] mono:text-neutral-600 dark:text-[#A39A8B]'
            }`}
          >
            <Fingerprint className="w-3.5 h-3.5" />
            <span>المسبحة الصوتية</span>
          </button>

        </div>
      </div>

      {/* Active Kaleem Mode Content */}
      {mode === 'memory' ? (
        <VoiceMemoryPanel />
      ) : mode === 'recitation' ? (
        <KaleemRecitationPanel
          currentQuranPage={currentQuranPage}
          bookmarks={bookmarks}
          onOpenQuranPage={onOpenQuranPage}
          onSaveAsDhikr={onSaveAsDhikr}
        />
      ) : (
        <VoiceSabhahPanel
          initialPhraseText={activeSabhahText}
          initialPhraseTarget={activeSabhahTarget}
          totalDailyTasbih={totalDailyTasbih}
          onRecordTasbih={onRecordTasbih}
        />
      )}
    </div>
  );
};
