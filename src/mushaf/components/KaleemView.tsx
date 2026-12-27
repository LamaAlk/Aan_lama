import React, { useState } from 'react';
import { INTRO_KEY, KaleemIntro, type IntroTarget } from './KaleemIntro';
import { MushafBookmark } from './BookmarkPopover';
import { KaleemRecitationPanel, type RecitationKind } from './KaleemRecitationPanel';
import { VoiceMemoryPanel } from './VoiceMemoryPanel';
import { KaleemFollowUp } from './KaleemFollowUp';
import { loadReadOpts, saveReadOpts } from '../../utils/readOpts';
import { VisualMemoryPanel } from './VisualMemoryPanel';

export type KaleemMode = 'memory' | 'visual' | 'recitation' | 'test';

interface KaleemViewProps {
  currentQuranPage: number;
  mode: KaleemMode;
  test: Exclude<RecitationKind, 'echo'>;
  bookmarks: MushafBookmark[];
  onOpenQuranPage: (pageNumber: number) => void;
  onSaveAsDhikr: (payload: { title: string; text: string; source: string }) => void;
}

export const KaleemView: React.FC<KaleemViewProps> = ({
  currentQuranPage,
  mode,
  test,
  bookmarks,
  onOpenQuranPage,
  onSaveAsDhikr,
}) => {
  const [intro, setIntro] = useState(() => { try { return !localStorage.getItem(INTRO_KEY); } catch { return true; } });
  const closeIntro = () => {
    setIntro(false);
    try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* private window */ }
  };
  const openTarget = (t: IntroTarget) => {
    closeIntro();
    if (t === 'touch') { onOpenQuranPage(currentQuranPage); return; }
    const [next, by] = t.startsWith('test:') ? ['test', ''] : t.split('-');
    // أنماط المقدمة البصرية تضبط مربعي «صوتي» و«استماع»
    if (by) saveReadOpts({ ...loadReadOpts(), mic: by === 'voice', listen: by === 'listen' });
    // الأزرار في شريط «آن»، فهو الذي يبدّل القسم
    window.parent?.postMessage({ type: 'aan:kaleem-open', mode: next, test: t.startsWith('test:') ? t.slice(5) : undefined }, window.location.origin);
  };

  return (
    <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col md:pt-[46px] bg-[#F1F1F1] dark:bg-[#11100D]">
      {intro && <KaleemIntro onClose={closeIntro} onOpen={openTarget} />}
      {/* the sections' buttons are in «آن»'s left rail (MushafFrame) */}
      {mode === 'memory' ? (
        <VoiceMemoryPanel />
      ) : mode === 'visual' ? (
        <VisualMemoryPanel />
      ) : (
        <KaleemRecitationPanel
          key={mode === 'test' ? test : 'echo'}
          kind={mode === 'test' ? test : 'echo'}
          currentQuranPage={currentQuranPage}
          bookmarks={bookmarks}
          onOpenQuranPage={onOpenQuranPage}
          onSaveAsDhikr={onSaveAsDhikr}
          onShowIntro={() => setIntro(true)}
        />
      )}
      <KaleemFollowUp onOpenQuranPage={onOpenQuranPage} />
    </div>
  );
};
