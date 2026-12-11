/**
 * Builds what visitors may see of a sahifa, from the owner's full data.
 *
 * Rules (everything private unless shared):
 *  - The sahifa privacy (profile.sahifaPrivacy) is the master switch: only_me → nothing,
 *    friends → a "friends" view, public → both a "friends" and a "public" view.
 *  - A plan is included when its details or its posts are shared with that level.
 *    Its tasks and notebook pages are included only when its details are shared.
 *  - A side-panel post is included when its own visibility (default: the plan's posts
 *    permission) is shared with that level.
 *  - Statistics (sessions, logs, misbaha counts…) are never included.
 */
import { AppState, DailyTimelineEntry, PlanSharing, PrivacyLevel, ProjectPlan } from '../types';
import { CalendarSticker } from '../utils/stickerStorage';

export type ViewLevel = 'friends' | 'public';

export const DEFAULT_PLAN_SHARING: PlanSharing = { follow: 'only_me', details: 'only_me', posts: 'only_me' };

export function planSharingOf(p: ProjectPlan): PlanSharing {
  if (p.sharing) return p.sharing;
  // Plans created before sharing existed: keep their old goal visibility for details/posts.
  const legacy = p.visibility || 'only_me';
  return { follow: 'only_me', details: legacy, posts: legacy };
}

/** Does a setting at `level` let a viewer of `viewer` level see the item? */
export function allows(level: PrivacyLevel | undefined, viewer: ViewLevel): boolean {
  if (level === 'public') return true;
  if (level === 'friends') return viewer === 'friends';
  return false;
}

const STATE_BUDGET = 650_000;
const STICKERS_BUDGET = 230_000;

function stripDataImages<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_k, v) => (typeof v === 'string' && v.startsWith('data:image/') ? undefined : v))
  );
}

function projectFor(p: ProjectPlan, viewer: ViewLevel): ProjectPlan | null {
  const sharing = planSharingOf(p);
  const showDetails = allows(sharing.details, viewer);
  const showPosts = allows(sharing.posts, viewer) || showDetails;
  if (!showDetails && !showPosts) {
    // Check single posts that were shared explicitly.
    const anyPost = Object.values(p.notebook?.timelineEntriesByDate || {}).some((list) =>
      list.some((e) => allows(e.visibility, viewer))
    );
    if (!anyPost) return null;
  }

  const entriesByDate: Record<string, DailyTimelineEntry[]> = {};
  Object.entries(p.notebook?.timelineEntriesByDate || {}).forEach(([date, list]) => {
    const visible = list.filter((e) => allows(e.visibility ?? sharing.posts, viewer));
    if (visible.length) entriesByDate[date] = visible;
  });

  const notebook = p.notebook
    ? {
        ...p.notebook,
        spreads: showDetails ? p.notebook.spreads : [],
        timelineEntriesByDate: entriesByDate,
      }
    : undefined;

  return {
    ...p,
    description: showDetails ? p.description : undefined,
    tasks: showDetails ? p.tasks : [],
    quranExcerpts: showDetails ? p.quranExcerpts : undefined,
    notebook,
  };
}

export interface BuiltView {
  stateJson: string;
  stickersJson: string;
}

export function buildSahifaView(
  state: AppState,
  stickers: CalendarSticker[],
  viewer: ViewLevel
): BuiltView {
  const projects = (state.projects || [])
    .map((p) => projectFor(p, viewer))
    .filter((p): p is ProjectPlan => Boolean(p));

  let partial: Partial<AppState> = {
    projects,
    calendarPreferences: state.calendarPreferences,
    timeConfig: state.timeConfig,
    theme: state.theme,
    appFontFamily: state.appFontFamily,
  };

  let stateJson = JSON.stringify(partial);
  if (stateJson.length > STATE_BUDGET) {
    // Too big for one document: drop pictures from posts and pages first.
    partial = {
      ...partial,
      projects: projects.map((p) => ({
        ...p,
        notebook: p.notebook ? stripDataImages(p.notebook) : undefined,
      })),
    };
    stateJson = JSON.stringify(partial);
  }
  if (stateJson.length > STATE_BUDGET) {
    partial = stripDataImages(partial);
    stateJson = JSON.stringify(partial);
  }

  // Stickers: newest first, as many as fit. Only the finished image is kept.
  const slim: CalendarSticker[] = [];
  let used = 2;
  [...stickers]
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .forEach((st) => {
      const item: CalendarSticker = { ...st, cutoutDataUrl: '', originalDataUrl: '', locked: true };
      const size = JSON.stringify(item).length + 1;
      if (used + size <= STICKERS_BUDGET) {
        slim.push(item);
        used += size;
      }
    });

  return { stateJson, stickersJson: JSON.stringify(slim) };
}

/** Shrinks sticker images (they are usually large PNGs) before building a view. */
export async function shrinkStickersForView(
  stickers: CalendarSticker[],
  compress: (dataUrl: string) => Promise<string>
): Promise<CalendarSticker[]> {
  return Promise.all(
    stickers.map(async (st) => ({
      ...st,
      imageDataUrl: st.imageDataUrl ? await compress(st.imageDataUrl) : st.imageDataUrl,
    }))
  );
}
