import React from 'react';
import { AppState, InputsSubTab } from '../types';
import { QuranView } from './QuranView';
import { MisbahaView } from './MisbahaView';
import { DuasView } from './DuasView';

interface InputsPageProps {
  state: AppState;
  subTab: InputsSubTab;
  onChangeSubTab: (sub: InputsSubTab) => void;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  isImmersive: boolean;
  onToggleImmersive: () => void;
  onAddRibbonItem: (text: string, group: string) => void;
  onJumpToPage: (pageNum: number, verseKey?: string) => void;
  highlightedVerseKey?: string | null;
  onClearHighlightedVerse?: () => void;
  onOpenDhikrInMisbaha: (title: string, goal: number) => void;
}

export const InputsPage: React.FC<InputsPageProps> = ({
  state,
  subTab,
  onUpdateState,
  isImmersive,
  onToggleImmersive,
  onAddRibbonItem,
  onJumpToPage,
  highlightedVerseKey,
  onClearHighlightedVerse,
  onOpenDhikrInMisbaha,
}) => {
  return (
    <div className="flex flex-col h-full w-full bg-[#F6F4EF] dark:bg-[#141311] overflow-hidden">
      <div className="flex-1 min-h-0 overflow-hidden">
        {subTab === 'quran' ? (
          <QuranView
            state={state}
            onUpdateState={onUpdateState}
            isImmersive={isImmersive}
            onToggleImmersive={onToggleImmersive}
            onAddRibbonItem={onAddRibbonItem}
            highlightedVerseKey={highlightedVerseKey}
            onClearHighlightedVerse={onClearHighlightedVerse}
          />
        ) : subTab === 'misbaha' ? (
          <MisbahaView state={state} onUpdateState={onUpdateState} />
        ) : (
          <DuasView
            state={state}
            onUpdateState={onUpdateState}
            onJumpToPage={onJumpToPage}
            onOpenDhikrInMisbaha={onOpenDhikrInMisbaha}
          />
        )}
      </div>
    </div>
  );
};
