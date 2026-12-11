/** A plan's sharing settings (follow · details · posts); everything private unless shared. */
import { PlanSharing, ProjectPlan } from '../types';

export function planSharingOf(p: ProjectPlan): PlanSharing {
  if (p.sharing) return p.sharing;
  // Plans created before sharing existed: keep their old goal visibility for details/posts.
  const legacy = p.visibility || 'only_me';
  return { follow: 'only_me', details: legacy, posts: legacy };
}
