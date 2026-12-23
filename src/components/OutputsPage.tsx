import React, { useMemo } from 'react';
import { AppState, CommunitySticker, OutputsSubTab } from '../types';
import { RemoteFriendRecord, RemoteProfileDoc } from '../firebase';
import { CalendarSticker } from '../utils/stickerStorage';
import { StatsView, StatsViewSection } from './StatsView';
import { FamilySharingView } from './FamilySharingView';
import { DayPlanPanel } from './DayPlanPanel';
import { MarqumFlowFiles } from './MarqumFlowFiles';
import { FitToBox } from './FitToBox';
import { MarqumZoom } from './MarqumZoom';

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
          // قريباً
          <div className="flex-1 flex items-center justify-center text-[24px] font-bold text-[#1A1917] dark:text-[#DCD7C9]">
            قريباً
          </div>
        ) : subTab === 'community' ? (
          <FamilySharingView
            state={state}
            onUpdateState={onUpdateState}
            onJumpToPage={onJumpToPage}
          />
        ) : (
          // مرقوم: one page, no scrolling — «خطة اليوم» · «إنجاز اليوم» (200px) · the statistics, fitted
          <MarqumZoom className="marqum-page flex-1 min-h-0 flex flex-row overflow-hidden">
            {window.matchMedia('(max-width: 767px)').matches ? (
              // a phone: the whole dashboard as one piece, shrunk to fill the screen; tap a card to enlarge it
              <FitToBox className="marqum-phone flex-1 h-full">
                <div className="px-1 pt-1">
                  <StatsView
                state={state}
                activeSection={statsSection}
                onChangeSection={onChangeStatsSection}
                onUpdateState={onUpdateState}
                onJumpToPage={onJumpToPage}
                onNavigateOutputsTab={onChangeSubTab}
              />
                  <div className="flex items-start gap-2">
                    <div className="w-[240px] shrink-0"><MarqumFlowFiles state={state} khatmah={khatmah} /></div>
                    <div className="flex-1 min-w-0 h-[460px] flex [&>*]:!w-full"><DayPlanPanel state={state} onUpdateState={onUpdateState} /></div>
                  </div>
                </div>
              </FitToBox>
            ) : (
              <>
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
              </>
            )}
          </MarqumZoom>
        )}
      </div>
    </div>
  );
};
