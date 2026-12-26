/**
 * Visiting someone: their shared plans (follow them) and their posts.
 */
import { CARD_POST, renewCards, unpackCard } from '../../data/tahsinCard';
import { createDefaultAyahFlowState } from '../../data/reciterGroups';
import React, { useEffect, useState } from 'react';
import { ArrowRight, UserCheck, UserPlus } from 'lucide-react';
import { AppState, CommunitySticker, PlanSharing } from '../../types';
import {
  CloudError,
  CloudProfile,
  SharedPost,
  addFriend,
  followPlan,
  getPlanPerms,
  getProfile,
  listPostsOf,
  myFollowedPlans,
  unfollowPlan,
} from '../../cloud/cloud';
import { useCloudSession } from '../../cloud/CloudSession';
import { PostCard } from './HallsModal';
import { Btn, Card, NameWithCode, Notice, privacyLabel } from './ui';

interface Props {
  viewerState: AppState;
  libraryStickers: CommunitySticker[];
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}

type PlanPerm = { id: string; name: string } & PlanSharing;

export const VisitProfile: React.FC<Props> = ({ viewerState, libraryStickers, onUpdateState }) => {
  const session = useCloudSession();
  const uid = session.visitingUid;
  const me = session.profile;

  const [owner, setOwner] = useState<CloudProfile | null>(null);
  const [perms, setPerms] = useState<PlanPerm[]>([]);
  const [posts, setPosts] = useState<SharedPost[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<'plans' | 'posts'>('plans');

  useEffect(() => {
    if (!uid || !session.user) return;
    let cancelled = false;
    setLoading(true);
    setMsg(null);
    setTab('plans');
    (async () => {
      const [prof, pp, ps, fl] = await Promise.all([
        getProfile(uid).catch(() => null),
        getPlanPerms(uid),
        listPostsOf(uid).catch(() => []),
        myFollowedPlans(session.user!.uid, uid).catch(() => []),
      ]);
      if (cancelled) return;
      setOwner(prof);
      setPerms(pp);
      setPosts(ps);
      setFollowing(fl);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, session.user]);


  if (!uid) return null;

  const close = () => session.visitProfile(null);
  /** بطاقة منشورة: نسخة خاصة بي في «محفوظ» */
  const addCard = (p: SharedPost) => {
    const id = `flow_post_${p.id}`;
    const items = unpackCard(p.planName, id);
    if (!items.length) return;
    onUpdateState((prev) => {
      const flow = renewCards(prev.ayahFlow || createDefaultAyahFlowState());
      if (flow.nodes.some((n) => n.id === id)) return prev;
      const x = flow.nodes.length ? Math.max(...flow.nodes.map((n) => n.x)) + 390 : 80;
      return { ...prev, ayahFlow: { ...flow, nodes: [...flow.nodes, { id, kind: 'group', parentId: null, title: p.title, x, y: flow.nodes[0]?.y ?? 44, items }] } };
    });
  };
  const isMe = me?.uid === uid;
  const isFriend = session.friends.some((f) => f.uid === uid);
  const followable = perms.filter((p) => p.follow !== 'only_me');

  const run = async (fn: () => Promise<void>, ok: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof CloudError ? err.message : 'تعذر تنفيذ الإجراء' });
    }
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-[55] bg-[#F6F4EF] dark:bg-[#141311] flex flex-col text-[#1A1917] dark:text-[#F3EFE6]">
      {/* Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FAF9F6] dark:bg-[#191816]">
        <div className="flex items-center gap-2 min-w-0">
          <Btn tone="soft" onClick={close} aria-label="رجوع">
            <ArrowRight className="w-3.5 h-3.5" />
          </Btn>
          <span className="w-8 h-8 rounded-full bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311] flex items-center justify-center text-sm font-bold shrink-0">
            {owner ? Array.from(owner.name)[0] : '…'}
          </span>
          <div className="min-w-0">
            <NameWithCode name={owner?.name || '…'} code={owner?.code} size="md" />
            {owner?.nowStatus && <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90] truncate">{owner.nowStatus}</div>}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {(['plans', 'posts'] as const).map((t) => (
            <Btn key={t} tone={tab === t ? 'primary' : 'soft'} onClick={() => setTab(t)}>
              {t === 'plans' ? `الخطط (${followable.length})` : `المنشورات (${posts.length})`}
            </Btn>
          ))}
          {!isMe && me && owner && (
            isFriend ? (
              <Btn tone="soft" disabled>
                <UserCheck className="w-3.5 h-3.5" /> من أصدقائك
              </Btn>
            ) : (
              <Btn
                tone="soft"
                onClick={() =>
                  void run(async () => {
                    await addFriend(me, { uid: owner.uid, code: owner.code, name: owner.name });
                    await session.refreshFriends();
                  }, `أضفت ${owner.name}`)
                }
              >
                <UserPlus className="w-3.5 h-3.5" /> إضافة
              </Btn>
            )
          )}
        </div>
      </header>

      {msg && (
        <div className="px-4 pt-2">
          <Notice ok={msg.ok}>{msg.text}</Notice>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden">
        {loading ? (
          <div className="h-full flex items-center justify-center text-xs text-[#8A8378]">جاري الفتح…</div>
        ) : tab === 'plans' ? (
          <div className="h-full overflow-y-auto p-4 max-w-2xl mx-auto space-y-2">
            {followable.length === 0 ? (
              <div className="text-xs text-center py-8 text-[#8A8378]">لا توجد خطط متاحة للمتابعة</div>
            ) : (
              followable.map((p) => {
                const isFollowing = following.includes(p.id);
                return (
                  <Card key={p.id}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold font-alexandria truncate">{p.name}</div>
                        <div className="text-[10px] text-[#8A8378]">
                          المتابعة: {privacyLabel(p.follow)} · التفاصيل: {privacyLabel(p.details)} · المنشورات:{' '}
                          {privacyLabel(p.posts)}
                        </div>
                      </div>
                      {me && !isMe && (
                        <Btn
                          tone={isFollowing ? 'soft' : 'primary'}
                          onClick={() =>
                            void run(async () => {
                              if (isFollowing) {
                                await unfollowPlan(me.uid, uid, p.id);
                                setFollowing((f) => f.filter((x) => x !== p.id));
                              } else {
                                await followPlan(me, uid, p.id, p.name);
                                setFollowing((f) => [...f, p.id]);
                              }
                            }, isFollowing ? 'ألغيت المتابعة' : 'تتابع الخطة الآن، ويصلك تنبيه بمنشوراتها')
                          }
                        >
                          {isFollowing ? 'إلغاء المتابعة' : 'متابعة'}
                        </Btn>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        ) : (
          <div className="h-full overflow-y-auto p-4 max-w-2xl mx-auto space-y-2">
            {posts.length === 0 ? (
              <div className="text-xs text-center py-8 text-[#8A8378]">لا توجد منشورات متاحة لك</div>
            ) : (
              posts.map((p) => {
                const added = (viewerState.ayahFlow?.nodes || []).some((n) => n.id === `flow_post_${p.id}`);
                return (
                  <PostCard key={p.id} post={p} action={p.planId?.startsWith(CARD_POST) && me?.uid !== p.authorUid && (
                    <Btn tone={added ? 'soft' : 'primary'} disabled={added} onClick={() => addCard(p)}>
                      {added ? 'عندك في محفوظ' : 'إضافة عندي'}
                    </Btn>
                  )} />
                );
              })
            )}
          </div>
        )}
      </div>

    </div>
  );
};
