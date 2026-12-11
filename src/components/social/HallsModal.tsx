/**
 * Halls: every flag (hashtag) is a hall that gathers the public posts carrying it,
 * so people find each other. A daily flag's hall closes when its day ends.
 * The admin also manages flags and publishes the shared library here.
 */
import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpenCheck, Plus, RefreshCw, Settings2, Trash2 } from 'lucide-react';
import {
  CloudError,
  FlagDef,
  SharedPost,
  deleteFlag,
  flagHallKey,
  isHallOpen,
  listHallPosts,
  parseHallKey,
  publishSharedLibrary,
  loadSharedLibrary,
  saveFlag,
  todayKey,
} from '../../cloud/cloud';
import { publishPublicLook } from '../../cloud/publicLook';
import { useCloudSession } from '../../cloud/CloudSession';
import { buildSharedLibrary } from '../../cloud/library';
import { AppState, CommunitySticker } from '../../types';
import { Btn, Card, FlagChip, FlagGlyph, Modal, NameWithCode, Notice, SectionTitle, Tabs, TextField, formatAgo } from './ui';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Open straight into one hall (e.g. after tapping a flag on a post). */
  initialHallKey?: string | null;
  state: AppState;
  libraryStickers: CommunitySticker[];
}

export function hallTitle(flags: FlagDef[], key: string): string {
  const { flagId, dateStr } = parseHallKey(key);
  const label = flags.find((f) => f.id === flagId)?.label || flagId;
  if (!dateStr) return label;
  const d = new Date(`${dateStr}T12:00:00`);
  return `${label} · ${d.toLocaleDateString('ar-SA', { day: 'numeric', month: 'long' })}`;
}

export const HallsModal: React.FC<Props> = ({ isOpen, onClose, initialHallKey, state, libraryStickers }) => {
  const session = useCloudSession();
  const [tab, setTab] = useState<'halls' | 'admin'>('halls');
  const [hallKey, setHallKey] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setHallKey(initialHallKey || null);
      setTab('halls');
      void session.refreshFlags();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialHallKey]);

  if (!isOpen) return null;

  return (
    <Modal
      title={hallKey ? hallTitle(session.flags, hallKey) : 'المجتمع'}
      subtitle={hallKey ? 'المنشورات العامة التي تحمل هذا العلم' : 'كل علم قاعة تجمع من نشر فيه'}
      onClose={onClose}
      icon={<FlagGlyph className="w-4 h-4" />}
    >
      {!session.configured ? (
        <Notice>القاعات تحتاج ربط قاعدة البيانات المشتركة.</Notice>
      ) : hallKey ? (
        <HallView hallKey={hallKey} onBack={() => setHallKey(null)} onVisit={(uid) => { session.visitProfile(uid); onClose(); }} />
      ) : (
        <>
          {session.isAdmin && (
            <Tabs<'halls' | 'admin'>
              value={tab}
              onChange={setTab}
              items={[
                { id: 'halls', label: 'القاعات', icon: <FlagGlyph className="w-3.5 h-3.5" /> },
                { id: 'admin', label: 'أداة المجتمعات', icon: <Settings2 className="w-3.5 h-3.5" /> },
              ]}
            />
          )}
          {tab === 'halls' ? (
            <div className="space-y-2">
              {session.flags
                .filter((f) => f.active)
                .map((f) => {
                  const key = flagHallKey(f);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHallKey(key)}
                      className="w-full text-right rounded-2xl bg-[#FFFFFF] dark:bg-[#211F1B] border border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#C5A572] p-3 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="space-y-1">
                        <FlagChip label={f.label} />
                        <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90]">
                          {f.kind === 'daily' ? 'قاعة اليوم — تُغلق بانتهاء اليوم' : 'قاعة دائمة'}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 rotate-180 text-[#8A8378]" />
                    </button>
                  );
                })}
              <p className="text-[11px] text-[#8A8378] text-center pt-1">
                لتنشر في قاعة: اكتب # في منشورك على اللوح الجانبي واختر العلم، واجعل المنشور «للعامة».
              </p>
            </div>
          ) : (
            <AdminPanel state={state} libraryStickers={libraryStickers} />
          )}
        </>
      )}
    </Modal>
  );
};

const HallView: React.FC<{ hallKey: string; onBack: () => void; onVisit: (uid: string) => void }> = ({
  hallKey,
  onBack,
  onVisit,
}) => {
  const [posts, setPosts] = useState<SharedPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = isHallOpen(hallKey);

  const load = async () => {
    setError(null);
    try {
      setPosts(await listHallPosts(hallKey));
    } catch (err) {
      setError(err instanceof CloudError ? err.message : 'تعذر تحميل القاعة');
    }
  };

  useEffect(() => {
    if (open) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hallKey]);

  // Unique people in the hall, newest first.
  const people = posts
    ? Array.from(new Map<string, SharedPost>(posts.map((p) => [p.authorUid, p] as [string, SharedPost])).values())
    : [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Btn tone="soft" onClick={onBack}>
          <ArrowRight className="w-3.5 h-3.5" /> القاعات
        </Btn>
        {open && (
          <Btn tone="soft" onClick={() => void load()} aria-label="تحديث">
            <RefreshCw className="w-3.5 h-3.5" />
          </Btn>
        )}
      </div>

      {!open ? (
        <Notice>انتهى يوم هذه القاعة فأُغلقت. منشوراتك فيها باقية في مسطورك.</Notice>
      ) : error ? (
        <Notice>{error}</Notice>
      ) : !posts ? (
        <div className="text-xs text-center py-6 text-[#8A8378]">جاري التحميل…</div>
      ) : posts.length === 0 ? (
        <div className="text-xs text-center py-6 text-[#8A8378]">لم ينشر أحد هنا بعد — كن أول من ينشر</div>
      ) : (
        <>
          <Card>
            <SectionTitle>من نشر هنا ({people.length})</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {people.map((p) => (
                <button
                  key={p.authorUid}
                  type="button"
                  onClick={() => onVisit(p.authorUid)}
                  className="px-2.5 py-1 rounded-xl bg-[#F6F4EF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] hover:border-[#C5A572] cursor-pointer"
                >
                  <NameWithCode name={p.authorName} code={p.authorCode} />
                </button>
              ))}
            </div>
          </Card>
          {posts.map((p) => (
            <PostCard key={p.id} post={p} onVisit={onVisit} />
          ))}
        </>
      )}
    </div>
  );
};

export const PostCard: React.FC<{ post: SharedPost; onVisit?: (uid: string) => void }> = ({ post, onVisit }) => (
  <Card>
    <div className="flex items-center justify-between gap-2">
      <NameWithCode
        name={post.authorName}
        code={post.authorCode}
        onClick={onVisit ? () => onVisit(post.authorUid) : undefined}
      />
      <span className="text-[10px] text-[#8A8378]">{formatAgo(post.createdAt)}</span>
    </div>
    {post.planName && <div className="text-[10px] text-[#964112] dark:text-[#C5A572]">في خطة «{post.planName}»</div>}
    {post.title && <div className="text-sm font-alexandria font-bold">{post.title}</div>}
    {post.text && <p className="text-xs leading-relaxed whitespace-pre-wrap">{post.text}</p>}
    {post.imageDataUrl && (
      <img src={post.imageDataUrl} alt={post.title || 'صورة المنشور'} className="w-full max-h-80 object-cover rounded-xl" />
    )}
  </Card>
);

const AdminPanel: React.FC<{ state: AppState; libraryStickers: CommunitySticker[] }> = ({ state, libraryStickers }) => {
  const session = useCloudSession();
  const [draft, setDraft] = useState<FlagDef>({ id: '', label: '', kind: 'standing', active: true, order: 10 });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      await session.refreshFlags();
      setMsg({ ok: true, text: done });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof CloudError ? err.message : 'تعذر الحفظ' });
    } finally {
      setBusy(false);
    }
  };

  const lib = buildSharedLibrary(state, libraryStickers);

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle hint="هذه الأعلام تظهر لكل المستخدمين عند كتابة # في منشوراتهم. لا يقدر أحد غيرك يصدر علمًا.">
          الأعلام الحالية
        </SectionTitle>
        <div className="space-y-1.5">
          {session.flags.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F4EF] dark:bg-[#191816] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <FlagChip label={f.label} closed={!f.active} />
                <span className="text-[10px] text-[#8A8378]">{f.kind === 'daily' ? 'يومي' : 'دائم'}</span>
              </div>
              <div className="flex items-center gap-1">
                <Btn
                  tone="soft"
                  disabled={busy}
                  onClick={() => void run(() => saveFlag({ ...f, active: !f.active }), f.active ? 'أُوقف العلم' : 'فُعّل العلم')}
                >
                  {f.active ? 'إيقاف' : 'تفعيل'}
                </Btn>
                <button
                  type="button"
                  aria-label={`حذف ${f.label}`}
                  disabled={busy}
                  onClick={() => void run(() => deleteFlag(f.id), 'حُذف العلم')}
                  className="p-1.5 rounded-lg text-[#8E2F3C] hover:bg-[#F6ECEE] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle>إصدار علم جديد</SectionTitle>
        <TextField label="اسم العلم (يظهر للناس)" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} maxLength={40} />
        <TextField
          label="المعرّف (بالإنجليزي، بدون مسافات)"
          ltr
          value={draft.id}
          onChange={(e) => setDraft({ ...draft, id: e.target.value.replace(/\s+/g, '_') })}
          placeholder="ramadan_challenge"
          maxLength={40}
        />
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              ['standing', 'قاعة دائمة'],
              ['daily', 'يومي (يُغلق بانتهاء اليوم)'],
            ] as const
          ).map(([k, label]) => (
            <Btn key={k} tone={draft.kind === k ? 'primary' : 'soft'} onClick={() => setDraft({ ...draft, kind: k })}>
              {label}
            </Btn>
          ))}
        </div>
        <Btn
          className="w-full"
          disabled={busy || !draft.label.trim() || !draft.id.trim()}
          onClick={() =>
            void run(async () => {
              await saveFlag({ ...draft, order: session.flags.length + 1 });
              setDraft({ id: '', label: '', kind: 'standing', active: true, order: 10 });
            }, 'صدر العلم')
          }
        >
          <Plus className="w-3.5 h-3.5" /> إصدار
        </Btn>
      </Card>

      <Card>
        <SectionTitle hint="قوائم الأذكار والآيات والأدعية وأنماط الدفاتر والملصقات التي تنشرينها تصل لكل الحسابات (الجديدة والحالية)، ويقدرون يعدلون عليها في نسختهم.">
          القوائم والأنماط العامة
        </SectionTitle>
        <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90] leading-relaxed">
          آيات: {lib.customLibraryVerses?.length || 0} · أذكار: {lib.customLibraryDhikr?.length || 0} · أدعية:{' '}
          {lib.customDuas?.length || 0} · ملصقات: {lib.stickers?.length || 0} · أنماط دفاتر محفوظة:{' '}
          {state.calendarPreferences?.savedAtelierPresets?.length || 0}
        </div>
        <Btn
          className="w-full"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              // Keep what else is published with the library (desk look, scene lamps).
              const current = await loadSharedLibrary().catch(() => null);
              const keep = current ? JSON.parse(current) : {};
              await publishSharedLibrary(JSON.stringify({ ...keep, ...lib }));
            }, 'نُشرت — تصل لكل الحسابات عند فتحهم التطبيق')
          }
        >
          <BookOpenCheck className="w-3.5 h-3.5" /> نشر القوائم والأنماط العامة للجميع
        </Btn>
      </Card>

      <Card>
        <SectionTitle hint="الخامات والألوان والإضاءة والسماء والكاميرا كما تظهر عندك تُنشر تلقائيًا بعد كل تعديل، ويلبسها كل زائر عند فتح الموقع">
          شكل المكتب للزوار
        </SectionTitle>
        <Btn className="w-full" disabled={busy} onClick={() => void run(() => publishPublicLook(state).then(() => {}), 'نُشر شكل مكتبك — يظهر للزوار عند فتحهم الموقع')}>
          <BookOpenCheck className="w-3.5 h-3.5" /> انشري شكل مكتبي الآن
        </Btn>
      </Card>

      {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
      <p className="text-[10px] text-center text-[#8A8378]">اليوم: {todayKey()}</p>
    </div>
  );
};
