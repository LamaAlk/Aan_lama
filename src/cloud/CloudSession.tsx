/**
 * Keeps the signed-in account, its friends, notifications and flags available to
 * the whole app, and keeps the user's data in sync with their account.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from '../types';
import {
  CalendarSticker,
  STICKERS_REPLACED_EVENT,
  STICKERS_SAVED_EVENT,
  loadCalendarStickers,
  saveCalendarStickers,
} from '../utils/stickerStorage';
import {
  CloudProfile,
  CloudUser,
  DEFAULT_FLAGS,
  FlagDef,
  FriendRecord,
  InboxItem,
  compressImageDataUrl,
  getMyProfile,
  repairMissingProfile,
  isAdminUser,
  isCloudConfigured,
  listFlags,
  listFriends,
  listInbox,
  loadBlob,
  loadSharedLibrary,
  publishPlanPerms,
  publishSahifaViews,
  saveBlob,
  watchAuth,
} from './cloud';
import { allows, buildSahifaView, planSharingOf, shrinkStickersForView } from './sahifaViews';
import { freshStateWithLibrary, mergePublicLibrary, newPublicStickers, parseSharedLibrary } from './library';
import { lookFromLibrary } from './publicLookBoot';
import { setUiRole } from '../ui/uiRules';
import { startLookPublisher, wearLookState } from './publicLook';
import { backupDeviceData, pruneDeviceBackups } from '../utils/deviceBackup';
import { CommunitySticker } from '../types';

export type SyncStatus = 'local' | 'loading' | 'synced' | 'saving' | 'error';

export interface CloudSessionValue {
  configured: boolean;
  /** False until we know whether someone is signed in on this device. */
  authReady: boolean;
  user: CloudUser | null;
  profile: CloudProfile | null;
  isAdmin: boolean;
  friends: FriendRecord[];
  inbox: InboxItem[];
  unreadCount: number;
  flags: FlagDef[];
  refreshFlags: () => Promise<void>;
  /** Re-reads the profile / friends / notifications after a change. */
  refreshProfile: () => Promise<void>;
  refreshFriends: () => Promise<void>;
  refreshInbox: () => Promise<void>;
  /** Saves everything right away (used before signing out). */
  flushNow: () => Promise<void>;
  syncStatus: SyncStatus;
  /** Using the app without an account: data stays in this browser only. */
  guest: boolean;
  setGuest: (on: boolean) => void;
  /** Profile being visited (from a hall, the friend list, a notification…). */
  visitingUid: string | null;
  visitProfile: (uid: string | null) => void;
}

const CloudSessionContext = createContext<CloudSessionValue>({
  configured: false,
  authReady: false,
  user: null,
  profile: null,
  isAdmin: false,
  friends: [],
  inbox: [],
  unreadCount: 0,
  flags: DEFAULT_FLAGS,
  refreshFlags: async () => undefined,
  refreshProfile: async () => undefined,
  refreshFriends: async () => undefined,
  refreshInbox: async () => undefined,
  flushNow: async () => undefined,
  syncStatus: 'local',
  visitingUid: null,
  visitProfile: () => undefined,
  guest: false,
  setGuest: () => undefined,
});

export const useCloudSession = () => useContext(CloudSessionContext);



/**
 * Set right before reserving a new code: the new account starts clean (plus the shared
 * library) instead of taking over whatever data is on this device.
 */
let nextAccountStartsFresh = false;
const GUEST_KEY = 'RAQIM_GUEST_MODE_V1';
export function markNextAccountFresh(): void {
  nextAccountStartsFresh = true;
}

function stateForCloud(state: AppState): AppState {
  // Never store a password or PIN in the data blob.
  return { ...state, userPin: null };
}

interface ProviderProps {
  state: AppState;
  /** Replaces the whole app state (after loading it from the account). */
  onReplaceState: (next: AppState) => void;
  /** Patches identity fields shown in the app (name / code). */
  onIdentity: (name: string, code: string) => void;
  /** Replaces the sticker library (a new account gets the shared one). */
  onReplaceLibraryStickers: (items: CommunitySticker[]) => void;
  /** Adds stickers to the sticker library (new public stickers). */
  onAddLibraryStickers: (items: CommunitySticker[]) => void;
  /** Current sticker library (to know which public stickers are new). */
  libraryStickers: CommunitySticker[];
  /** Updates the app state (used to add new public lists and notebook styles). */
  onPatchState: (updater: (prev: AppState) => AppState) => void;
  children: React.ReactNode;
}

export const CloudSessionProvider: React.FC<ProviderProps> = ({
  state,
  onReplaceState,
  onIdentity,
  onReplaceLibraryStickers,
  onAddLibraryStickers,
  libraryStickers,
  onPatchState,
  children,
}) => {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<CloudProfile | null>(null);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [flags, setFlags] = useState<FlagDef[]>(DEFAULT_FLAGS);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [visitingUid, setVisitingUid] = useState<string | null>(null);
  const [guest, setGuestState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_KEY) === '1';
    } catch {
      return false;
    }
  });
  const setGuest = useCallback((on: boolean) => {
    setGuestState(on);
    try {
      if (on) localStorage.setItem(GUEST_KEY, '1');
      else localStorage.removeItem(GUEST_KEY);
    } catch {
      // ignore
    }
  }, []);

  // True once the account's data has been loaded into the app; only then do we upload.
  const hydratedUidRef = useRef<string | null>(null);
  // Clear the pile of old safety copies once per app start (keeps the newest few).
  useEffect(() => {
    const t = window.setTimeout(() => void pruneDeviceBackups(), 8000);
    return () => window.clearTimeout(t);
  }, []);
  const stateRef = useRef(state);
  stateRef.current = state;
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const refreshFlags = useCallback(async () => {
    setFlags(await listFlags());
  }, []);

  useEffect(() => {
    void refreshFlags();
  }, [refreshFlags, user]);

  // ── auth ──
  useEffect(
    () =>
      watchAuth((u) => {
        setUser(u);
        setAuthReady(true);
      }),
    []
  );

  // ── profile / friends / notifications ──
  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      const prof = await getMyProfile(user.uid);
      setProfile(prof || (await repairMissingProfile()));
    } catch (err) {
      console.error('Profile load failed', err);
    }
  }, [user]);
  const refreshFriends = useCallback(async () => {
    if (!user) return;
    try {
      setFriends(await listFriends(user.uid));
    } catch (err) {
      console.error('Friends load failed', err);
    }
  }, [user]);
  const refreshInbox = useCallback(async () => {
    if (!user) return;
    try {
      setInbox(await listInbox(user.uid));
    } catch (err) {
      console.error('Inbox load failed', err);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setFriends([]);
      setInbox([]);
      hydratedUidRef.current = null;
      setSyncStatus('local');
      return;
    }
    void refreshProfile();
    void refreshFriends();
    void refreshInbox();
    // New notifications: check every 45 s and whenever the app comes back to the front.
    const id = window.setInterval(() => void refreshInbox(), 45000);
    const onFocus = () => void refreshInbox();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refreshProfile, refreshFriends, refreshInbox]);

  // ── keep the name/code shown in the app in step with the account ──
  useEffect(() => {
    if (profile) onIdentity(profile.name, profile.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.name, profile?.code]);

  // ── on sign-in: load the account's data (or upload this device's data to a new account) ──
  useEffect(() => {
    if (!user || !profile || hydratedUidRef.current === user.uid) return;
    let cancelled = false;
    (async () => {
      setSyncStatus('loading');
      try {
        const [stateJson, stickersJson] = await Promise.all([
          loadBlob(user.uid, 'state'),
          loadBlob(user.uid, 'stickers'),
        ]);
        if (cancelled) return;
        const startFresh = nextAccountStartsFresh && !stateJson;
        nextAccountStartsFresh = false;
        if (stateJson || startFresh) {
          // Keep a safety copy of whatever was on this device before replacing it.
          await backupDeviceData(stateRef.current, stateJson ? 'sign-in' : 'new-account', user.uid);
        }
        if (stateJson) {
          const loaded = JSON.parse(stateJson) as AppState;
          onReplaceState({ ...loaded, userName: profile.name, userCode: profile.code, userPin: null });
        } else if (startFresh) {
          // New account: clean start + the shared library (verses, dhikr, notebook styles, stickers).
          const lib = parseSharedLibrary(await loadSharedLibrary().catch(() => null));
          const fresh = freshStateWithLibrary(lib, profile.name, profile.code);
          onReplaceState(fresh);
          onReplaceLibraryStickers(lib?.stickers || []);
          await saveBlob(user.uid, 'state', JSON.stringify(stateForCloud(fresh)));
        } else {
          await saveBlob(user.uid, 'state', JSON.stringify(stateForCloud(stateRef.current)));
        }
        if (stickersJson) {
          await saveCalendarStickers(JSON.parse(stickersJson) as CalendarSticker[], { silent: true });
          window.dispatchEvent(new Event(STICKERS_REPLACED_EVENT));
        } else if (startFresh) {
          await saveCalendarStickers([], { silent: true });
          window.dispatchEvent(new Event(STICKERS_REPLACED_EVENT));
        } else {
          const local = await loadCalendarStickers();
          if (local.length) await saveBlob(user.uid, 'stickers', JSON.stringify(local));
        }
        hydratedUidRef.current = user.uid;
        setSyncStatus('synced');
        void receivePublicLibrary();
      } catch (err) {
        console.error('Cloud load failed', err);
        if (!cancelled) setSyncStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile?.uid]);

  // ── new public lists / notebook styles / stickers from the admin (every sign-in and app start) ──
  const libraryStickersRef = useRef(libraryStickers);
  libraryStickersRef.current = libraryStickers;
  const receivePublicLibrary = useCallback(async () => {
    try {
      const lib = parseSharedLibrary(await loadSharedLibrary());
      if (!lib) return;
      onPatchState((prev) => mergePublicLibrary(prev, lib) || prev);
      const added = newPublicStickers(libraryStickersRef.current, lib);
      if (added.length) onAddLibraryStickers(added);
    } catch (err) {
      console.error('Public library load failed', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guests also receive the public lists and notebook styles, and the look of the admin's desk
  // (calendar / notebook look, theme, app font) — a visitor sees what the admin sees.
  useEffect(() => {
    if (!(guest && !user)) return;
    void receivePublicLibrary();
    void (async () => {
      const look = lookFromLibrary(await loadSharedLibrary().catch(() => null));
      if (look?.state) onPatchState((prev) => wearLookState(prev, look.state!));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest, user, receivePublicLibrary]);

  // The admin: every change to the look of her desk is published for visitors.
  const isAdmin = isAdminUser(user);
  useEffect(() => {
    if (authReady) setUiRole(isAdmin ? 'admin' : user ? 'member' : 'guest');
  }, [authReady, isAdmin, user]);
  const lookPublisherRef = useRef<ReturnType<typeof startLookPublisher> | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    const publisher = startLookPublisher(() => stateRef.current);
    lookPublisherRef.current = publisher;
    return () => {
      publisher.stop();
      lookPublisherRef.current = null;
    };
  }, [isAdmin]);
  useEffect(() => {
    lookPublisherRef.current?.stateChanged();
  }, [state.calendarPreferences, state.theme, state.appFontFamily, state.appFontScale]);

  const flushNow = useCallback(async () => {
    if (!user || hydratedUidRef.current !== user.uid) return;
    await saveBlob(user.uid, 'state', JSON.stringify(stateForCloud(stateRef.current)));
    await saveBlob(user.uid, 'stickers', JSON.stringify(await loadCalendarStickers()));
  }, [user]);

  // ── upload data changes (debounced) ──
  useEffect(() => {
    if (!user || hydratedUidRef.current !== user.uid) return;
    const t = window.setTimeout(async () => {
      setSyncStatus('saving');
      try {
        await saveBlob(user.uid, 'state', JSON.stringify(stateForCloud(stateRef.current)));
        setSyncStatus('synced');
      } catch (err) {
        console.error('Cloud save failed', err);
        setSyncStatus('error');
      }
    }, 4000);
    return () => window.clearTimeout(t);
  }, [state, user]);

  // ── upload sticker changes (debounced) ──
  useEffect(() => {
    if (!user) return;
    let t: number | undefined;
    const onSaved = () => {
      if (hydratedUidRef.current !== user.uid) return;
      window.clearTimeout(t);
      t = window.setTimeout(async () => {
        try {
          const list = await loadCalendarStickers();
          await saveBlob(user.uid, 'stickers', JSON.stringify(list));
          setViewsTick((n) => n + 1);
        } catch (err) {
          console.error('Sticker sync failed', err);
        }
      }, 4000);
    };
    window.addEventListener(STICKERS_SAVED_EVENT, onSaved);
    return () => {
      window.removeEventListener(STICKERS_SAVED_EVENT, onSaved);
      window.clearTimeout(t);
    };
  }, [user]);

  // ── publish what visitors may see (debounced, longer) ──
  const [viewsTick, setViewsTick] = useState(0);
  useEffect(() => {
    if (!user || !profile || hydratedUidRef.current !== user.uid) return;
    const t = window.setTimeout(async () => {
      try {
        const st = stateRef.current;
        const prof = profileRef.current;
        if (!prof) return;
        const plans = (st.projects || []).map((p) => ({ id: p.id, name: p.name, sharing: planSharingOf(p) }));
        await publishPlanPerms(user.uid, plans);

        const level = prof.sahifaPrivacy;
        if (level === 'only_me') {
          await publishSahifaViews(prof, { friends: null, public: null });
          return;
        }
        const rawStickers = await loadCalendarStickers();
        const stickers = await shrinkStickersForView(rawStickers, (d) =>
          compressImageDataUrl(d, 320, 0.8, 'image/webp')
        );
        const make = (viewer: 'friends' | 'public') => {
          const built = buildSahifaView(st, stickers, viewer);
          return {
            ...built,
            nowStatus: prof.nowStatus || '',
            giftAllowed: allows(prof.giftPrivacy, viewer),
          };
        };
        await publishSahifaViews(prof, {
          friends: make('friends'),
          public: level === 'public' ? make('public') : null,
        });
      } catch (err) {
        console.error('Publishing the sahifa view failed', err);
      }
    }, 12000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.projects, state.calendarPreferences, profile?.sahifaPrivacy, profile?.giftPrivacy, profile?.nowStatus, profile?.name, user, viewsTick, syncStatus === 'synced']);

  const value = useMemo<CloudSessionValue>(
    () => ({
      configured: isCloudConfigured,
      authReady,
      user,
      profile,
      isAdmin: isAdminUser(user),
      friends,
      inbox,
      unreadCount: inbox.filter((i) => !i.read).length,
      flags,
      refreshFlags,
      refreshProfile,
      refreshFriends,
      refreshInbox,
      flushNow,
      syncStatus,
      visitingUid,
      visitProfile: setVisitingUid,
      guest: guest && !user,
      setGuest,
    }),
    [authReady, user, profile, friends, inbox, flags, refreshFlags, refreshProfile, refreshFriends, refreshInbox, flushNow, syncStatus, visitingUid, guest, setGuest]
  );

  return <CloudSessionContext.Provider value={value}>{children}</CloudSessionContext.Provider>;
};

export { STICKERS_REPLACED_EVENT };
