import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { UNDO_EVENT, UNDO_STATE_EVENT } from './utils/undo';
import { ActiveTab, AppState, CommunitySticker, GanttMode, InputsSubTab, OutputsSubTab } from './types';
import { CUSTOM_FONT_EVENT, loadSavedState, pendingCustomFont, saveState } from './utils/storage';
import { createEmptyTemplateState } from './utils/sampleWeekData';
import {
  CalendarSticker,
  STICKERS_REPLACED_EVENT,
  loadLocalStickerLibrary,
  saveCalendarStickers,
  saveLocalStickerLibrary,
} from './utils/stickerStorage';
import { RemoteFriendRecord, RemoteProfileDoc } from './firebase';
import type { ViewPerspective } from './components/Header';
import { RaqimNavPill } from './components/RaqimNavPill';
import { requestLibrarySection } from './utils/libraryRequest';
import { TarteelMode, TarteelOverlay } from './components/TarteelOverlay';
import { AppLeftRail } from './components/AppLeftRail';
import { PageRailSlotProvider } from './components/PageRail';
import { InputsPage } from './components/InputsPage';
import { OutputsPage } from './components/OutputsPage';
import type { StatsViewSection } from './components/StatsView';
import { SyncModal } from './components/SyncModal';
import { CloudSessionProvider } from './cloud/CloudSession';
import { AccountModal } from './components/social/AccountModal';
import { NotificationsModal } from './components/social/NotificationsModal';
import { HallsModal } from './components/social/HallsModal';
import { VisitProfile } from './components/social/VisitProfile';
import { WelcomeGate } from './components/social/WelcomeGate';
import { ArchiveTableModal } from './components/ArchiveTableModal';
import { ManualEntryModal } from './components/ManualEntryModal';
import { OwnerDataSyncModal } from './components/OwnerDataSyncModal';
import { SvgFilterDefs } from './components/SvgEffects';
import { loadSavedUploadedFonts } from './utils/deviceFonts';
import {
  loadRaqimSyncedData,
  RaqimSyncedDatasetBundle,
} from './utils/raqimIndexedDb';
import {
  MinimalDirectoryHandle,
} from './utils/exportTools';

const EMPTY_SYNCED_BUNDLE: RaqimSyncedDatasetBundle = {
  duas: [],
  dhikr: [],
  verses: [],
  projects: [],
  photos: [],
  customState: null,
};

function mergeUniqueById<T extends { id: string }>(existing: T[] | undefined, incoming: T[]): T[] {
  const map = new Map<string, T>();
  (existing || []).forEach((item) => map.set(item.id, item));
  incoming.forEach((item) => {
    if (!map.has(item.id)) map.set(item.id, item);
  });
  return Array.from(map.values());
}

const PERSPECTIVE_STORAGE_KEY = 'RAQIM_VIEW_PERSPECTIVE_V1';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadSavedState());
  // the uploaded content font arrives from IndexedDB a moment after start-up (utils/storage.ts)
  useEffect(() => {
    const take = (event: Event | null) => {
      const font = event ? (event as CustomEvent<string>).detail : pendingCustomFont;
      if (!font) return;
      setState(prev => prev.calendarPreferences && !prev.calendarPreferences.customFontDataUrl
        ? { ...prev, calendarPreferences: { ...prev.calendarPreferences, customFontDataUrl: font } } : prev);
    };
    window.addEventListener(CUSTOM_FONT_EVENT, take);
    take(null);
    return () => window.removeEventListener(CUSTOM_FONT_EVENT, take);
  }, []);
  const [perspective, setPerspective] = useState<ViewPerspective>(() => {
    try {
      return localStorage.getItem(PERSPECTIVE_STORAGE_KEY) === 'new_user' ? 'new_user' : 'lama';
    } catch {
      return 'lama';
    }
  });
  const [newUserPreviewState, setNewUserPreviewState] = useState<AppState>(() =>
    createEmptyTemplateState()
  );
  // The app always opens on the sahifa.
  const [activeTab, setActiveTab] = useState<ActiveTab>('outputs');
  const [inputsSubTab, setInputsSubTab] = useState<InputsSubTab>('quran');
  const [outputsSubTab, setOutputsSubTab] = useState<OutputsSubTab>('calendar');
  const [statsSection, setStatsSection] = useState<StatsViewSection>('charts');
  // Mas6or's linked commands open the app on a calendar: ?open=yearly | monthly | daily
  const [sahifaMode, setSahifaMode] = useState<GanttMode>(() => {
    try {
      const open = new URLSearchParams(window.location.search).get('open');
      return open === 'yearly' || open === 'monthly' || open === 'daily' ? open : 'monthly';
    } catch {
      return 'monthly';
    }
  });
  const [highlightedVerseKey, setHighlightedVerseKey] = useState<string | null>(null);
  const [isImmersive, setIsImmersive] = useState<boolean>(false);
  const [showSyncModal, setShowSyncModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const [showHalls, setShowHalls] = useState<boolean>(false);
  const [tarteelMode, setTarteelMode] = useState<TarteelMode | null>(null);
  const [showArchiveModal, setShowArchiveModal] = useState<boolean>(false);
  const [showManualModal, setShowManualModal] = useState<boolean>(false);
  const [manualModalDate, setManualModalDate] = useState<string | null>(null);
  const [showOwnerSyncModal, setShowOwnerSyncModal] = useState<boolean>(false);
  const [ownerNotice, setOwnerNotice] = useState<string | null>(null);
  const [syncedBundle, setSyncedBundle] = useState<RaqimSyncedDatasetBundle>(EMPTY_SYNCED_BUNDLE);
  const [pageRailSlot, setPageRailSlot] = useState<HTMLDivElement | null>(null);
  const [connectedRaqimDir, setConnectedRaqimDir] = useState<MinimalDirectoryHandle | null>(null);

  const [localLibraryStickers, setLocalLibraryStickers] = useState<CommunitySticker[]>(() =>
    loadLocalStickerLibrary()
  );
  const remoteFriends: RemoteFriendRecord[] = useMemo(() => [], []);
  const communityProfiles: RemoteProfileDoc[] = useMemo(() => [], []);
  const communityCalendarStickers: CalendarSticker[] = useMemo(() => [], []);

  const isNewUserPreview = perspective === 'new_user';
  const perspectiveRef = useRef<boolean>(isNewUserPreview);
  perspectiveRef.current = isNewUserPreview;

  const displayedState = isNewUserPreview ? newUserPreviewState : state;
  const isDarkMode = displayedState.theme === 'dark';

  const hasLamaData = useMemo(
    () =>
      (state.customDuas?.length || 0) > 0 ||
      (state.customLibraryDhikr?.length || 0) > 0 ||
      (state.customLibraryVerses?.length || 0) > 0 ||
      (state.projects?.length || 0) > 0 ||
      syncedBundle.photos.length > 0 ||
      localLibraryStickers.length > 0,
    [state, syncedBundle.photos.length, localLibraryStickers.length]
  );

  const handleChangePerspective = useCallback((next: ViewPerspective) => {
    setPerspective(next);
    try {
      localStorage.setItem(PERSPECTIVE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    if (next === 'new_user') {
      setNewUserPreviewState(createEmptyTemplateState());
      setOwnerNotice('وضع المعاينة: منظور المستخدم الجديد (ملف لمى محفوظ بأمان)');
      setTimeout(() => {
        setOwnerNotice((cur) =>
          cur === 'وضع المعاينة: منظور المستخدم الجديد (ملف لمى محفوظ بأمان)' ? null : cur
        );
      }, 3000);
    } else {
      setOwnerNotice('تم الرجوع إلى ملف لمى');
      setTimeout(() => {
        setOwnerNotice((cur) => (cur === 'تم الرجوع إلى ملف لمى' ? null : cur));
      }, 2500);
    }
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => { document.documentElement.style.fontSize = '16px'; }, []);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    loadSavedUploadedFonts();
  }, []);

  const applySyncedBundleToApp = useCallback(
    (bundle: RaqimSyncedDatasetBundle, newStickers?: CommunitySticker[], opts: { applyCustomState?: boolean } = {}) => {
      setSyncedBundle(bundle);
      // The imported state snapshot is applied once, when it is imported. At startup it must not be laid
      // again over the live state, or every launch brings back the old looks and notebooks.
      const customState = opts.applyCustomState === false ? null : bundle.customState;

      const bgPhotoTokens = bundle.photos
        .filter((p) => p.category === 'background' || p.category === 'frame')
        .map((p) => `image:${p.dataUrl}`);

      const stickerAssets: CommunitySticker[] = bundle.photos
        .filter((p) => p.category === 'sticker')
        .map((p) => ({
          id: `stk_idb_${p.id}`,
          title: p.name,
          category: p.stickerCategory || ('reminders' as const),
          imageDataUrl: p.dataUrl,
          createdAt: p.addedAt,
        }));

      setLocalLibraryStickers((prev) => {
        const nonIdbStickers = prev.filter((s) => !s.id.startsWith('stk_idb_'));
        const next = mergeUniqueById(stickerAssets, mergeUniqueById(newStickers, nonIdbStickers));
        saveLocalStickerLibrary(next);
        return next;
      });

      const hasDatasetUpdates =
        bundle.duas.length > 0 ||
        bundle.dhikr.length > 0 ||
        bundle.verses.length > 0 ||
        bundle.projects.length > 0 ||
        bgPhotoTokens.length > 0 ||
        Boolean(customState);

      if (!hasDatasetUpdates) return;

      const syncedAwradRibbon = bundle.dhikr.map((d) => ({
        id: `wird_idb_${d.id}`,
        title: d.shortTitle,
        text: d.text,
        group: 'مكتبة الأوراد',
        target: d.defaultRepeat,
        repeatCount: d.defaultRepeat,
        inRosary: true,
      }));

      setState((prev) => {
        const mergedCustomState = customState || {};
        const currentSelectedBgs = prev.duaPreferences?.selectedBackgrounds || [
          'frame:embroidery',
          'frame:watercolor',
        ];
        const combinedBgs = Array.from(new Set([...currentSelectedBgs, ...bgPhotoTokens]));

        const nextState: AppState = {
          ...prev,
          ...mergedCustomState,
          customDuas: mergeUniqueById(
            mergedCustomState.customDuas || prev.customDuas,
            bundle.duas
          ),
          customLibraryDhikr: mergeUniqueById(
            mergedCustomState.customLibraryDhikr || prev.customLibraryDhikr,
            bundle.dhikr
          ),
          customLibraryVerses: mergeUniqueById(
            mergedCustomState.customLibraryVerses || prev.customLibraryVerses,
            bundle.verses
          ),
          ribbon: mergeUniqueById(
            mergedCustomState.ribbon || prev.ribbon,
            syncedAwradRibbon
          ),
          projects: mergeUniqueById(
            mergedCustomState.projects || prev.projects,
            bundle.projects
          ),
          duaPreferences: {
            backgroundColor: '#FAF7F0',
            fontFamily: "'Amiri', serif",
            fontSize: 15,
            ...(prev.duaPreferences || {}),
            selectedBackgrounds: combinedBgs,
          },
        };
        saveState(nextState);
        return nextState;
      });
    },
    []
  );

  // Hydrate decoupled IndexedDB data & photos on startup
  useEffect(() => {
    let active = true;
    loadRaqimSyncedData()
      .then((bundle) => {
        if (!active) return;
        applySyncedBundleToApp(bundle, undefined, { applyCustomState: false });
      })
      .catch(console.error);
    return () => {
      active = false;
    };
  }, [applySyncedBundleToApp]);

  const showNotice = useCallback((msg: string) => {
    setOwnerNotice(msg);
    setTimeout(() => {
      setOwnerNotice((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const mergedLibraryStickers = useMemo(
    () => [...localLibraryStickers].sort((a, b) => b.createdAt - a.createdAt),
    [localLibraryStickers]
  );

  const handleAddLocalLibraryStickers = useCallback((items: CommunitySticker[]) => {
    setLocalLibraryStickers((prev) => {
      const next = [...items, ...prev];
      saveLocalStickerLibrary(next);
      return next;
    });
  }, []);

  // «تراجع»: earlier states, newest last. A burst of changes (typing, dragging a slider) is one step.
  const undoStack = useRef<AppState[]>([]);
  const lastUndoPush = useRef(0);
  const announceUndo = () =>
    window.dispatchEvent(new CustomEvent(UNDO_STATE_EVENT, { detail: { canUndo: undoStack.current.length > 0 } }));

  const handleUpdateState = useCallback((updater: (prev: AppState) => AppState) => {
    if (perspectiveRef.current) {
      setNewUserPreviewState((prev) => updater(prev));
      return;
    }

    setState((prev) => {
      const updated = updater(prev);
      if (updated !== prev) {
        const now = Date.now();
        if (now - lastUndoPush.current > 900) {
          undoStack.current.push(prev);
          if (undoStack.current.length > 40) undoStack.current.shift();
          window.setTimeout(announceUndo, 0);
        }
        lastUndoPush.current = now;
      }
      saveState(updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    const undo = () => {
      const back = undoStack.current.pop();
      if (!back) return;
      lastUndoPush.current = 0;
      setState(back);
      saveState(back);
      announceUndo();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      // inside a text field the browser's own undo works on the text
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener(UNDO_EVENT, undo);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(UNDO_EVENT, undo);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    handleUpdateState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, [handleUpdateState]);

  const handleAddRibbonItem = useCallback(
    (text: string, group: string) => {
      const newItem = {
        id: 'wird_' + Date.now(),
        text,
        group: group || 'أذكار',
        createdAt: new Date().toLocaleDateString('ar-SA'),
      };
      handleUpdateState((prev) => ({
        ...prev,
        ribbon: [...prev.ribbon, newItem],
      }));
    },
    [handleUpdateState]
  );

  const handleJumpToPage = useCallback(
    (pageNum: number, verseKey?: string) => {
      handleUpdateState((prev) => ({
        ...prev,
        page: Math.max(1, Math.min(604, pageNum)),
      }));
      setHighlightedVerseKey(verseKey || null);
      setIsImmersive(false);
      setActiveTab('inputs');
      setInputsSubTab('quran');
    },
    [handleUpdateState]
  );

  const handleOpenDhikrInMisbaha = useCallback(
    (title: string, goal = 100) => {
      const cleanTitle = title.trim() || 'أستغفر الله';
      handleUpdateState((prev) => {
        const list = prev.misbahas || [];
        const existing = list.find(
          (m) => m.title.trim() === cleanTitle || m.title.includes(cleanTitle)
        );
        if (existing) {
          const nextRecent = [
            existing.id,
            ...(prev.recentMisbahaIds || []).filter((id) => id !== existing.id),
          ].slice(0, 8);
          return {
            ...prev,
            activeMisId: existing.id,
            recentMisbahaIds: nextRecent,
          };
        }
        const newId = Date.now();
        const created = {
          id: newId,
          title: cleanTitle,
          count: 0,
          goal: Math.max(1, goal || 100),
          period: 'يومي',
          planRef: 'المحفوظات',
          dur: 0,
        };
        const nextRecent = [newId, ...(prev.recentMisbahaIds || [])].slice(0, 8);
        return {
          ...prev,
          misbahas: [...list, created],
          activeMisId: newId,
          recentMisbahaIds: nextRecent,
        };
      });
      setIsImmersive(false);
      setActiveTab('inputs');
      setInputsSubTab('misbaha');
    },
    [handleUpdateState]
  );

  const handleJumpToBookmark = useCallback(() => {
    if (displayedState.savedBookmark) {
      handleJumpToPage(displayedState.savedBookmark);
    }
  }, [displayedState.savedBookmark, handleJumpToPage]);

  const openManualEntry = useCallback((dateStr?: string) => {
    setManualModalDate(dateStr || null);
    setShowManualModal(true);
  }, []);

  const handleChangeSahifaMode = useCallback((mode: GanttMode) => {
    setSahifaMode(mode);
    setOutputsSubTab(mode === 'plans_tool' ? 'goals' : 'calendar');
    setActiveTab('outputs');
    setIsImmersive(false);
  }, []);

  // ── account sync callbacks ──
  const handleReplaceStateFromCloud = useCallback((next: AppState) => {
    undoStack.current = []; // another account's data: nothing to take back
    announceUndo();
    setPerspective('lama');
    setState(next);
    saveState(next);
  }, []);

  const handleIdentityFromCloud = useCallback((name: string, code: string) => {
    setState((prev) =>
      prev.userName === name && prev.userCode === code ? prev : { ...prev, userName: name, userCode: code }
    );
  }, []);

  const handleReplaceLibraryStickers = useCallback((items: CommunitySticker[]) => {
    setLocalLibraryStickers(items);
    saveLocalStickerLibrary(items);
  }, []);

  useEffect(() => {
    const open = () => setShowHalls(true);
    const openQuran = () => {
      setIsImmersive(false);
      setActiveTab('inputs');
      setInputsSubTab('quran');
    };
    const go = (e: Event) => {
      const page = (e as CustomEvent<string>).detail;
      setIsImmersive(false);
      if (page === 'library') {
        setActiveTab('inputs');
        setInputsSubTab('quran');
      } else if (page === 'stats') {
        setActiveTab('outputs');
        setOutputsSubTab('stats');
      } else {
        setActiveTab('outputs');
        setOutputsSubTab('calendar');
      }
    };
    window.addEventListener('raqim:open-halls', open);
    window.addEventListener('raqim:open-quran', openQuran);
    window.addEventListener('raqim:go', go);
    return () => {
      window.removeEventListener('raqim:go', go);
      window.removeEventListener('raqim:open-halls', open);
      window.removeEventListener('raqim:open-quran', openQuran);
    };
  }, []);

  const handleAddPublicStickers = useCallback((items: CommunitySticker[]) => {
    setLocalLibraryStickers((prev) => {
      const next = mergeUniqueById(prev, items);
      saveLocalStickerLibrary(next);
      return next;
    });
  }, []);

  const handlePatchStateFromCloud = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => {
      const next = updater(prev);
      if (next !== prev) saveState(next);
      return next;
    });
  }, []);

  const handleSignedOut = useCallback(() => {
    // The data stays in the account; this device's copy is cleared for the next person.
    const fresh = createEmptyTemplateState();
    undoStack.current = [];
    announceUndo();
    setState(fresh);
    saveState(fresh);
    setShowProfileModal(false);
    setSyncedBundle(EMPTY_SYNCED_BUNDLE);
    void saveCalendarStickers([], { silent: true }).then(() =>
      window.dispatchEvent(new Event(STICKERS_REPLACED_EVENT))
    );
  }, []);

  return (
    <CloudSessionProvider
      state={state}
      onReplaceState={handleReplaceStateFromCloud}
      onIdentity={handleIdentityFromCloud}
      onReplaceLibraryStickers={handleReplaceLibraryStickers}
      onAddLibraryStickers={handleAddPublicStickers}
      libraryStickers={localLibraryStickers}
      onPatchState={handlePatchStateFromCloud}
    >
    <div
      dir="rtl"
      data-theme={isDarkMode ? 'dark' : 'light'}
      data-library-monochrome={activeTab === 'inputs' ? 'true' : undefined}
      className={`relative flex flex-col h-screen w-screen overflow-hidden font-tajawal transition-colors duration-200 ${
        isDarkMode ? 'dark bg-[#141311] text-[#F3EFE6]' : 'bg-[#F6F4EF] text-[#1A1917]'
      }`}
    >
      <SvgFilterDefs />

      {ownerNotice && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#1A1917] dark:bg-[#FAF9F6] text-[#FAF9F6] dark:text-[#1A1917] text-xs font-alexandria shadow-lg pointer-events-none border border-[#8B6F47]/40">
          {ownerNotice}
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">


        <PageRailSlotProvider value={pageRailSlot}>
        <main className="flex-1 min-h-0 overflow-hidden relative">
          {activeTab === 'inputs' ? (
            <InputsPage
              state={displayedState}
              subTab={inputsSubTab}
              onChangeSubTab={(sub) => {
                setIsImmersive(false);
                setInputsSubTab(sub);
              }}
              onUpdateState={handleUpdateState}
              isImmersive={isImmersive}
              onToggleImmersive={() => setIsImmersive((prev) => !prev)}
              onAddRibbonItem={handleAddRibbonItem}
              onJumpToPage={handleJumpToPage}
              highlightedVerseKey={highlightedVerseKey}
              onClearHighlightedVerse={() => setHighlightedVerseKey(null)}
              onOpenDhikrInMisbaha={handleOpenDhikrInMisbaha}
            />
          ) : (
            <OutputsPage
              state={displayedState}
              subTab={outputsSubTab}
              onChangeSubTab={setOutputsSubTab}
              statsSection={statsSection}
              onChangeStatsSection={setStatsSection}
              sahifaMode={sahifaMode}
              onChangeSahifaMode={handleChangeSahifaMode}
              onUpdateState={handleUpdateState}
              onJumpToPage={handleJumpToPage}
              onOpenArchiveModal={() => setShowArchiveModal(true)}
              onOpenManualEntry={openManualEntry}
              onOpenProfileModal={() => setShowProfileModal(true)}
              remoteFriends={remoteFriends}
              communityProfiles={communityProfiles}
              libraryStickers={isNewUserPreview ? [] : mergedLibraryStickers}
              onAddLocalLibraryStickers={handleAddLocalLibraryStickers}
              communityCalendarStickers={isNewUserPreview ? [] : communityCalendarStickers}
              isNewUserPreview={isNewUserPreview}
            />
          )}
        </main>
        </PageRailSlotProvider>

        <AppLeftRail
          state={displayedState}
          activeTab={activeTab}
          inputsSubTab={inputsSubTab}
          outputsSubTab={outputsSubTab}
          statsSection={statsSection}
          onChangeStatsSection={setStatsSection}
          onJumpToPage={handleJumpToPage}
          hasLamaData={hasLamaData}
          perspective={perspective}
          onChangePerspective={handleChangePerspective}
          onOpenOwnerSync={() => setShowOwnerSyncModal(true)}
          onJumpToBookmark={handleJumpToBookmark}
          onToggleTheme={handleToggleTheme}
          onSelectInputs={(sub) => {
            setIsImmersive(false);
            setInputsSubTab(sub);
            setActiveTab('inputs');
          }}
          onOpenManualEntry={() => openManualEntry()}
          onOpenProfileModal={() => setShowProfileModal(true)}
          onOpenSettings={() => setShowSyncModal(true)}
          onSlotRef={setPageRailSlot}
          onOpenNotifications={() => setShowNotifications(true)}
          onOpenHalls={() => setShowHalls(true)}
          isImmersive={isImmersive}
        />
      </div>

      <RaqimNavPill
        activeTab={activeTab}
        outputsSubTab={outputsSubTab}
        inputsSubTab={inputsSubTab}
        onSelectLibrarySection={(section) => {
          setIsImmersive(false);
          setActiveTab('inputs');
          if (section === 'voice_quran' || section === 'voice_misbaha') {
            // Beta: مُعِين التَّرْتِيل
            setTarteelMode(section === 'voice_quran' ? 'quran' : 'dhikr');
          } else if (section === 'quran' || section === 'misbaha') {
            setInputsSubTab(section);
          } else {
            setInputsSubTab('duas');
            requestLibrarySection(section);
          }
        }}
        onSelectMarqum={() => {
          setIsImmersive(false);
          setOutputsSubTab('stats');
          setActiveTab('outputs');
        }}
        onSelectSahifa={() => {
          setIsImmersive(false);
          if (outputsSubTab === 'stats') {
            setOutputsSubTab(sahifaMode === 'plans_tool' ? 'goals' : 'calendar');
          } else if (sahifaMode === 'plans_tool') {
            setOutputsSubTab('goals');
          } else {
            setOutputsSubTab('calendar');
          }
          setActiveTab('outputs');
        }}
        onSelectLibrary={() => {
          setIsImmersive(false);
          setInputsSubTab('quran');
          setActiveTab('inputs');
        }}
        isImmersive={isImmersive}
      />

      <SyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        state={displayedState}
        onUpdateState={handleUpdateState}
      />

      <AccountModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        state={displayedState}
        onUpdateState={handleUpdateState}
        onSignedOut={handleSignedOut}
      />

      <NotificationsModal isOpen={showNotifications} onClose={() => setShowNotifications(false)} />

      <TarteelOverlay mode={tarteelMode} onClose={() => setTarteelMode(null)} />

      <HallsModal
        isOpen={showHalls}
        onClose={() => setShowHalls(false)}
        state={state}
        libraryStickers={mergedLibraryStickers}
      />

      <VisitProfile viewerState={displayedState} libraryStickers={mergedLibraryStickers} />

      <WelcomeGate deviceHasData={hasLamaData} />

      <ArchiveTableModal
        isOpen={showArchiveModal}
        onClose={() => setShowArchiveModal(false)}
        state={displayedState}
        onUpdateState={handleUpdateState}
        onJumpToPage={handleJumpToPage}
      />

      <ManualEntryModal
        isOpen={showManualModal}
        onClose={() => setShowManualModal(false)}
        initialDateStr={manualModalDate || undefined}
        state={displayedState}
        onUpdateState={handleUpdateState}
      />

      <OwnerDataSyncModal
        isOpen={showOwnerSyncModal}
        onClose={() => setShowOwnerSyncModal(false)}
        state={state}
        localLibraryStickers={localLibraryStickers}
        syncedBundle={syncedBundle}
        onBundleSynced={applySyncedBundleToApp}
        connectedDir={connectedRaqimDir}
        onDirectoryConnected={setConnectedRaqimDir}
      />
    </div>
    </CloudSessionProvider>
  );
}
