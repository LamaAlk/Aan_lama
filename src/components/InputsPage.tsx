import React, { useRef } from 'react';
import { AppState, InputsSubTab } from '../types';
import { MushafFrame } from './MushafFrame';
import { MisbahaView } from './MisbahaView';
import { DuasView } from './DuasView';
const BooksPage = React.lazy(() => import('../books/BooksPage').then((m) => ({ default: m.BooksPage })));

interface InputsPageProps {
  state: AppState;
  subTab: InputsSubTab;
  onChangeSubTab: (sub: InputsSubTab) => void;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onJumpToPage: (pageNum: number, verseKey?: string) => void;
  onOpenDhikrInMisbaha: (title: string, goal: number) => void;
}

export const InputsPage: React.FC<InputsPageProps> = ({
  state,
  subTab,
  onChangeSubTab,
  onUpdateState,
  onJumpToPage,
  onOpenDhikrInMisbaha,
}) => {
  // The mushaf stays loaded once opened (page, timer and recording survive a visit to ذكر فلو).
  const isMushaf = subTab === 'quran' || subTab === 'kaleem';
  const mushafOpened = useRef(isMushaf);
  if (isMushaf) mushafOpened.current = true;
  const lastMushafSection = useRef<'quran' | 'kaleem'>('quran');
  if (subTab === 'quran' || subTab === 'kaleem') lastMushafSection.current = subTab;
  // A jump from ذكر فلو before the mushaf was ever opened opens it on that page.
  const pageAtStart = useRef(state.page);

  return (
    <div className="flex flex-col h-full w-full bg-[#F6F4EF] dark:bg-[#141311] overflow-hidden">
      <div className="flex-1 min-h-0 overflow-hidden">
        {mushafOpened.current && (
          <div className={isMushaf ? 'h-full w-full' : 'hidden'}>
            <MushafFrame
              section={lastMushafSection.current}
              active={isMushaf}
              page={state.page}
              openAtPage={state.page !== pageAtStart.current ? state.page : undefined}
              onSectionChanged={onChangeSubTab}
              onSaveDhikr={(entry) => {
                onUpdateState((prev) => ({
                  ...prev,
                  customDuas: [
                    ...(prev.customDuas || []),
                    {
                      id: 'kaleem_' + Date.now(),
                      title: entry.title,
                      text: entry.text,
                      addedBy: entry.source,
                      addedAt: new Date().toISOString(),
                      reciteCount: 3,
                    },
                  ],
                }));
              }}
            />
          </div>
        )}
        {isMushaf ? null : subTab === 'books' ? (
          <React.Suspense fallback={null}><BooksPage /></React.Suspense>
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
