import React, { useState } from 'react';
import { INTRO_KEY, KaleemIntro, type IntroTarget } from './KaleemIntro';
import { MushafBookmark } from './BookmarkPopover';
import { KaleemRecitationPanel } from './KaleemRecitationPanel';
import { VoiceSabhahPanel } from './VoiceSabhahPanel';
import { VoiceMemoryPanel } from './VoiceMemoryPanel';
import { ADVANCE_KEY, VisualMemoryPanel, type VisualLevel } from './VisualMemoryPanel';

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
  const [intro, setIntro] = useState(() => { try { return !localStorage.getItem(INTRO_KEY); } catch { return true; } });
  const [visualKey, setVisualKey] = useState(0);
  const closeIntro = () => {
    setIntro(false);
    try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* private window */ }
  };
  const openTarget = (t: IntroTarget) => {
    closeIntro();
    if (t === 'touch') { onOpenQuranPage(currentQuranPage); return; }
    const [next, by] = t.split('-');
    if (by) {
      try { localStorage.setItem(ADVANCE_KEY, by); } catch { /* private window */ }
      setVisualKey((k) => k + 1);
    }
    // الأزرار في شريط «آن»، فهو الذي يبدّل القسم
    window.parent?.postMessage({ type: 'aan:kaleem-open', mode: next, level: by ? 'all' : undefined }, window.location.origin);
  };

  return (
    <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col md:pt-[46px] bg-[#F1F1F1] dark:bg-[#11100D]">
      {intro && <KaleemIntro onClose={closeIntro} onOpen={openTarget} />}
      {/* the sections' buttons are in «آن»'s left rail (MushafFrame) */}
      {mode === 'memory' ? (
        <VoiceMemoryPanel />
      ) : mode === 'visual' ? (
        <VisualMemoryPanel key={visualKey} level={visualLevel} />
      ) : mode === 'recitation' ? (
        <KaleemRecitationPanel
          currentQuranPage={currentQuranPage}
          bookmarks={bookmarks}
          onOpenQuranPage={onOpenQuranPage}
          onSaveAsDhikr={onSaveAsDhikr}
          onShowIntro={() => setIntro(true)}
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
