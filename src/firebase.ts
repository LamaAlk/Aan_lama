import {
  CommunitySticker,
  GoalVisibility,
  PrivacyLevel,
  ProfileSettings,
  ProjectPlan,
  StickerCategory,
} from './types';
import { CalendarSticker, StickerScope } from './utils/stickerStorage';

export interface LocalUserIdentity {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}

export interface SharedGoalSummary {
  id: string;
  name: string;
  progressPct: number;
  startDate?: string;
  endDate?: string;
}

export interface RemoteProfileDoc {
  uid: string;
  raqimId: string;
  displayName: string;
  nowStatus: string;
  plansPrivacy: PrivacyLevel;
  stickersViewPrivacy: PrivacyLevel;
  stickersPlacePrivacy: PrivacyLevel;
  hasPassword?: boolean;
  sharedGoals: SharedGoalSummary[];
  updatedAt?: number;
}

export interface RemoteFriendRecord {
  friendUid: string;
  raqimId: string;
  displayName: string;
  addedAt: number;
}

export const OWNER_ADMIN_EMAIL = '';

export function isFirebaseAdminUser(_user?: LocalUserIdentity | null): boolean {
  return false;
}

export async function syncUserProfileToFirestore(_params: {
  user?: LocalUserIdentity | null;
  displayName: string;
  profileSettings: ProfileSettings;
  projects: ProjectPlan[];
}): Promise<void> {
  return Promise.resolve();
}

export async function lookupAndAddFriendByRaqimId(
  _myUid: string,
  _raqimIdInput: string
): Promise<{ ok: boolean; friend?: RemoteFriendRecord; error?: string }> {
  return { ok: false };
}

export async function removeFriendFromProfile(
  _myUid: string,
  _friendUid: string
): Promise<void> {
  return Promise.resolve();
}

export async function publishStickerBatchToFirestore(
  _user: LocalUserIdentity | null,
  items: { title: string; category: StickerCategory; imageDataUrl: string }[]
): Promise<CommunitySticker[]> {
  const now = Date.now();
  return items.map((item, idx) => ({
    id: `loc_lib_${now}_${idx}`,
    title: item.title,
    category: item.category,
    imageDataUrl: item.imageDataUrl,
    createdAt: now + idx,
  }));
}

export async function placeCalendarStickerInFirestore(_params: {
  authorUid?: string;
  authorName: string;
  ownerUid?: string;
  libraryStickerId: string;
  imageDataUrl: string;
  category: StickerCategory;
  dateStr: string;
  scope: StickerScope;
  viewPrivacy: PrivacyLevel;
  friendUids: string[];
}): Promise<string> {
  return `loc_stk_${Date.now()}`;
}

export async function deleteRemoteCalendarSticker(_remoteId: string): Promise<void> {
  return Promise.resolve();
}

export async function fetchCommunityCalendarStickers(
  _viewerUid?: string
): Promise<CalendarSticker[]> {
  return [];
}

export function buildSharedGoalsSummary(
  projects: ProjectPlan[],
  plansPrivacy: PrivacyLevel
): SharedGoalSummary[] {
  if (plansPrivacy === 'only_me') return [];
  return (projects || [])
    .filter((p) => {
      const vis: GoalVisibility | 'inherit' = p.visibility || 'inherit';
      if (vis === 'only_me') return false;
      if (vis === 'friends' || vis === 'public') return true;
      return plansPrivacy === 'friends' || plansPrivacy === 'public';
    })
    .map((p) => {
      const totalTasks = p.tasks?.length || 0;
      const doneTasks = (p.tasks || []).filter(
        (t) => t.isDone || (t.totalProjectTarget > 0 && t.completedCount >= t.totalProjectTarget)
      ).length;
      const pct = totalTasks > 0 ? Math.min(100, Math.round((doneTasks / totalTasks) * 100)) : 0;
      return {
        id: p.id,
        name: p.name,
        progressPct: pct,
        startDate: p.startDate,
        endDate: p.endDate,
      };
    });
}
