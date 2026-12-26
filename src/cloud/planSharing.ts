/** A plan's sharing settings (follow · details · posts); everything private unless shared. */
import { PlanSharing, PrivacyLevel, ProjectPlan } from '../types';

export function planSharingOf(p: ProjectPlan): PlanSharing {
  // «العامة» غير متاحة حاليًا، وكل ما لم يُصرَّح به خاص
  const allowed = (v?: PrivacyLevel): PrivacyLevel => (v === 'friends' ? 'friends' : 'only_me');
  if (p.sharing) return { follow: allowed(p.sharing.follow), details: allowed(p.sharing.details), posts: allowed(p.sharing.posts) };
  // Plans created before sharing existed: keep their old goal visibility for details/posts.
  const legacy = allowed(p.visibility);
  return { follow: 'only_me', details: legacy, posts: legacy };
}
