import React from 'react';
import { AppState, CommunitySticker, OutputsSubTab } from '../types';
import { RemoteFriendRecord, RemoteProfileDoc } from '../firebase';
import { CalendarSticker } from '../utils/stickerStorage';
import { StatsView, StatsViewSection } from './StatsView';
import { FamilySharingView } from './FamilySharingView';

interface OutputsPageProps {
  state: AppState;
  subTab: OutputsSubTab;
  onChangeSubTab: (sub: OutputsSubTab) => void;
  statsSection?: StatsViewSection;
  onChangeStatsSection?: (section: StatsViewSection) => void;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onJumpToPage: (pageNum: number) => void;
  onOpenArchiveModal: () => void;
  onOpenManualEntry?: (dateStr?: string) => void;
  onOpenProfileModal?: () => void;
  remoteFriends?: RemoteFriendRecord[];
  communityProfiles?: RemoteProfileDoc[];
  libraryStickers?: CommunitySticker[];
  onAddLocalLibraryStickers?: (items: CommunitySticker[]) => void;
  communityCalendarStickers?: CalendarSticker[];
  onRefreshCommunityStickers?: () => void;
  isNewUserPreview?: boolean;
}

export const OutputsPage: React.FC<OutputsPageProps> = ({
  state,
  subTab,
  onChangeSubTab,
  statsSection,
  onChangeStatsSection,
  onUpdateState,
  onJumpToPage,
  onOpenArchiveModal,
  onOpenManualEntry,
  onOpenProfileModal,
  remoteFriends = [],
  communityProfiles = [],
  libraryStickers = [],
  onAddLocalLibraryStickers,
  communityCalendarStickers = [],
  onRefreshCommunityStickers,
  isNewUserPreview = false,
}) => {
  return (
    <div className="flex flex-col h-full w-full bg-[#F6F4EF] dark:bg-[#141311] overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {subTab === 'community' ? (
          <FamilySharingView
            state={state}
            onUpdateState={onUpdateState}
            onJumpToPage={onJumpToPage}
          />
        ) : (
          <StatsView
            state={state}
            activeSection={statsSection}
            onChangeSection={onChangeStatsSection}
            onUpdateState={onUpdateState}
            onJumpToPage={onJumpToPage}
            onNavigateOutputsTab={onChangeSubTab}
          />
        )}
      </div>
    </div>
  );
};
