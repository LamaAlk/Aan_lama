import React, { useMemo } from 'react';
import { AppState, CommunitySticker, OutputsSubTab } from '../types';
import { RemoteFriendRecord, RemoteProfileDoc } from '../firebase';
import { CalendarSticker } from '../utils/stickerStorage';
import { StatsView, StatsViewSection } from './StatsView';
import { FamilySharingView } from './FamilySharingView';
import { DayPlanPanel } from './DayPlanPanel';
import { MarqumFlowFiles } from './MarqumFlowFiles';
import { FitToBox } from './FitToBox';

import { computeKhatmahAnalytics } from '../utils/khatmahAnalytics';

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
  const khatmah = useMemo(() => computeKhatmahAnalytics(state), [state]);
  return (
    <div className="flex flex-col h-full w-full bg-[#F6F4EF] dark:bg-[#141311] overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {subTab === 'calendar' ? (
          // مسطور: قريبًا
          <div className="flex-1 min-h-0 flex items-center justify-center bg-white">
            <span className="text-[28px] font-bold text-[#1A1917]">قريبًا</span>
          </div>
        ) : subTab === 'community' ? (
          <FamilySharingView
            state={state}
            onUpdateState={onUpdateState}
            onJumpToPage={onJumpToPage}
          />
        ) : (
          // مرقوم: one page, no scrolling — «خطة اليوم» · «إنجاز اليوم» (200px) · the statistics, fitted
          <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
            <DayPlanPanel state={state} onUpdateState={onUpdateState} />
            <FitToBox className="w-[200px] shrink-0 h-full">
              <div className="pt-11 pb-3 px-1"><MarqumFlowFiles state={state} khatmah={khatmah} /></div>
            </FitToBox>
            <FitToBox className="flex-1 h-full">
              <StatsView
                state={state}
                activeSection={statsSection}
                onChangeSection={onChangeStatsSection}
                onUpdateState={onUpdateState}
                onJumpToPage={onJumpToPage}
                onNavigateOutputsTab={onChangeSubTab}
              />
            </FitToBox>
          </div>
        )}
      </div>
    </div>
  );
};
