/**
 * Visiting someone's sahifa: their calendar in their own notebook style with their
 * stickers (only what they shared with you), their shared plans (follow them), their
 * posts, and gifting them a sticker.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Gift, ImagePlus, Lock, UserCheck, UserPlus } from 'lucide-react';
import { AppState, CommunitySticker, PlanSharing } from '../../types';
import {
  CloudError,
  CloudProfile,
  SahifaView,
  SharedPost,
  addFriend,
  followPlan,
  getPlanPerms,
  getProfile,
  giftSticker,
  listPostsOf,
  loadSahifaView,
  myFollowedPlans,
  unfollowPlan,
} from '../../cloud/cloud';
import { useCloudSession } from '../../cloud/CloudSession';
import { CalendarSticker } from '../../utils/stickerStorage';
import { createEmptyTemplateState } from '../../utils/sampleWeekData';
import { CalendarView } from '../CalendarView';
import { PageRailSlotProvider } from '../PageRail';
import { PostCard } from './HallsModal';
import { Btn, Card, Modal, NameWithCode, Notice, SectionTitle, privacyLabel } from './ui';

interface Props {
  viewerState: AppState;
  libraryStickers: CommunitySticker[];
}

type PlanPerm = { id: string; name: string } & PlanSharing;

export const VisitProfile: React.FC<Props> = ({ viewerState, libraryStickers }) => {
  const session = useCloudSession();
  const uid = session.visitingUid;
  const me = session.profile;

  const [owner, setOwner] = useState<CloudProfile | null>(null);
  const [view, setView] = useState<SahifaView | null>(null);
  const [perms, setPerms] = useState<PlanPerm[]>([]);
  const [posts, setPosts] = useState<SharedPost[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<'sahifa' | 'plans' | 'posts'>('sahifa');
  const [showGift, setShowGift] = useState(false);

  useEffect(() => {
    if (!uid || !session.user) return;
    let cancelled = false;
    setLoading(true);
    setMsg(null);
    setTab('sahifa');
    (async () => {
      const [prof, v, pp, ps, fl] = await Promise.all([
        getProfile(uid).catch(() => null),
        loadSahifaView(uid).catch(() => null),
        getPlanPerms(uid),
        listPostsOf(uid).catch(() => []),
        myFollowedPlans(session.user!.uid, uid).catch(() => []),
      ]);
      if (cancelled) return;
      setOwner(prof);
      setView(v);
      setPerms(pp);
      setPosts(ps);
      setFollowing(fl);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, session.user]);

  // The visited sahifa as an app state the calendar can draw (read-only).
  const visitState = useMemo<AppState | null>(() => {
    if (!view) return null;
    try {
      const partial = JSON.parse(view.stateJson) as Partial<AppState>;
      return {
        ...createEmptyTemplateState(),
        ...partial,
        theme: viewerState.theme,
        userName: view.ownerName,
        userCode: view.ownerCode,
      };
    } catch {
      return null;
    }
  }, [view, viewerState.theme]);

  const visitStickers = useMemo<CalendarSticker[]>(() => {
    if (!view) return [];
    try {
      return (JSON.parse(view.stickersJson) as CalendarSticker[]).map((s) => ({
        ...s,
        cutoutDataUrl: s.cutoutDataUrl || s.imageDataUrl,
        originalDataUrl: s.originalDataUrl || s.imageDataUrl,
        locked: true,
      }));
    } catch {
      return [];
    }
  }, [view]);

  if (!uid) return null;

  const close = () => session.visitProfile(null);
  const isMe = me?.uid === uid;
  const isFriend = session.friends.some((f) => f.uid === uid);
  const followable = perms.filter((p) => p.follow !== 'only_me');
  const giftPossible = owner && owner.giftPrivacy !== 'only_me' && !isMe;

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
          {(['sahifa', 'plans', 'posts'] as const).map((t) => (
            <Btn key={t} tone={tab === t ? 'primary' : 'soft'} onClick={() => setTab(t)}>
              {t === 'sahifa' ? 'مسطور' : t === 'plans' ? `الخطط (${followable.length})` : `المنشورات (${posts.length})`}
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
          {giftPossible && (
            <Btn onClick={() => setShowGift(true)}>
              <Gift className="w-3.5 h-3.5" /> أهدِ ملصقًا
            </Btn>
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
          <div className="h-full flex items-center justify-center text-xs text-[#8A8378]">جاري فتح مسطور…</div>
        ) : tab === 'sahifa' ? (
          visitState ? (
            // No page rail inside a visit: the calendar is read-only.
            <PageRailSlotProvider value={null}>
              <CalendarView
                state={visitState}
                onUpdateState={() => undefined}
                visitStickers={visitStickers}
                communityCalendarStickers={[]}
              />
            </PageRailSlotProvider>
          ) : (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#8A8378]">
              <Lock className="w-6 h-6" />
              مسطور {owner?.name || 'هذا الشخص'} غير متاحة لك
            </div>
          )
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
              posts.map((p) => <PostCard key={p.id} post={p} />)
            )}
          </div>
        )}
      </div>

      {showGift && owner && me && (
        <GiftPicker
          ownerName={owner.name}
          libraryStickers={libraryStickers}
          onClose={() => setShowGift(false)}
          onSend={(img, note) =>
            run(async () => {
              await giftSticker(me, owner.uid, img, note);
              setShowGift(false);
            }, `أُرسل الملصق إلى ${owner.name}، وسيصله تنبيه باسمك`)
          }
        />
      )}
    </div>
  );
};

const GiftPicker: React.FC<{
  ownerName: string;
  libraryStickers: CommunitySticker[];
  onClose: () => void;
  onSend: (imageDataUrl: string, note: string) => Promise<void>;
}> = ({ ownerName, libraryStickers, onClose, onSend }) => {
  const [chosen, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <Modal title={`إهداء ملصق إلى ${ownerName}`} subtitle="اختر ملصقًا من مكتبتك أو من صورك" onClose={onClose} icon={<Gift className="w-4 h-4" />}>
      <Card>
        <SectionTitle>من مكتبة الملصقات</SectionTitle>
        {libraryStickers.length === 0 ? (
          <div className="text-xs text-center py-3 text-[#8A8378]">مكتبتك فارغة</div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-60 overflow-y-auto">
            {libraryStickers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setChosen(s.imageDataUrl)}
                aria-label={s.title}
                aria-pressed={chosen === s.imageDataUrl}
                className={`aspect-square rounded-xl p-1 bg-[#F6F4EF] dark:bg-[#191816] border-2 cursor-pointer ${
                  chosen === s.imageDataUrl ? 'border-[#964112] dark:border-[#C5A572]' : 'border-transparent'
                }`}
              >
                <img src={s.imageDataUrl} alt="" className="w-full h-full object-contain" />
              </button>
            ))}
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => setChosen(String(reader.result || ''));
            reader.readAsDataURL(file);
          }}
        />
        <Btn tone="soft" className="w-full" onClick={() => fileRef.current?.click()}>
          <ImagePlus className="w-3.5 h-3.5" /> أو اختر صورة من جهازك
        </Btn>
      </Card>
      {chosen && (
        <Card>
          <img src={chosen} alt="الملصق المختار" className="mx-auto max-h-32 object-contain" />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={120}
            placeholder="كلمة مع الهدية (اختياري)"
            className="w-full px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-xs focus:outline-none"
          />
          <Btn
            className="w-full"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSend(chosen, note);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Gift className="w-3.5 h-3.5" /> {busy ? 'جاري الإرسال…' : 'أرسل الهدية'}
          </Btn>
        </Card>
      )}
    </Modal>
  );
};
