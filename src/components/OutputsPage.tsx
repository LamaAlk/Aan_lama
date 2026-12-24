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
import { MarqumBoard } from './MarqumBoard';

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
            {(statsSection ?? 'charts') === 'charts' ? (
              <MarqumBoard state={state} onUpdateState={onUpdateState} />
            ) : window.matchMedia('(max-width: 767px)').matches ? (
              // a phone: the whole dashboard as one piece, shrunk to fill the screen; tap a card to enlarge it
              <FitToBox designWidth={620} className="marqum-phone flex-1 h-full">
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
                    <div className="w-[300px] shrink-0"><MarqumFlowFiles state={state} khatmah={khatmah} /></div>
                    <div className="flex-1 min-w-0 h-[460px] flex [&>*]:!w-full"><DayPlanPanel state={state} onUpdateState={onUpdateState} /></div>
                  </div>
                </div>
              </FitToBox>
            ) : (
              // one board with the proportions of her cafés dashboard, shrunk to the screen as a whole
              <FitToBox designWidth={1440} className="flex-1 mt-[52px]">
                <div className="mq-board px-4 pt-3 pb-2">
                  <h2 className="mq-title"><span>لوحة مرقوم</span>لإنجازك اليوم</h2>
                  <div className="flex items-stretch gap-[13px]">
                    <div className="w-[1150px] shrink-0">
                      <StatsView
                state={state}
                activeSection={statsSection}
                onChangeSection={onChangeStatsSection}
                onUpdateState={onUpdateState}
                onJumpToPage={onJumpToPage}
                onNavigateOutputsTab={onChangeSubTab}
              />
                    </div>
                    {/* العمود الجانبي بطول اللوحة بالضبط: لا يطولها ولا يترك تحتها فراغًا */}
                    <div className="flex-1 min-w-0 relative">
                     <div className="absolute inset-0 flex flex-col gap-[13px] overflow-hidden">
                      <MarqumFlowFiles state={state} khatmah={khatmah} />
                      <div data-zoom-skip className="flex-1 basis-0 min-h-0 flex [&>*]:!w-full"><DayPlanPanel state={state} onUpdateState={onUpdateState} /></div>
                     </div>
                    </div>
                  </div>
                </div>
              </FitToBox>
            )}
          </MarqumZoom>
        )}
      </div>
    </div>
  );
};
