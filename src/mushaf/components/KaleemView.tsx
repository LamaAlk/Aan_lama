import React from 'react';
import { MushafBookmark } from './BookmarkPopover';
import { KaleemRecitationPanel } from './KaleemRecitationPanel';
import { VoiceSabhahPanel } from './VoiceSabhahPanel';
import { VoiceMemoryPanel } from './VoiceMemoryPanel';
import { VisualMemoryPanel, type VisualLevel } from './VisualMemoryPanel';

export type KaleemMode = 'memory' | 'visual' | 'recitation' | 'voice_sabhah';

interface KaleemViewProps {
  currentQuranPage: number;
  mode: KaleemMode;
  visualLevel: VisualLevel;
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
  mode,
  visualLevel,
  activeSabhahText,
  activeSabhahTarget,
  totalDailyTasbih,
  onRecordTasbih,
  bookmarks,
  onOpenQuranPage,
  onSaveAsDhikr,
}) => {

  return (
    <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col md:pt-[46px] bg-[#F1F1F1] dark:bg-[#11100D]">
      {/* the sections' buttons are in «آن»'s left rail (MushafFrame) */}
      {mode === 'memory' ? (
        <VoiceMemoryPanel />
      ) : mode === 'visual' ? (
        <VisualMemoryPanel level={visualLevel} />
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
