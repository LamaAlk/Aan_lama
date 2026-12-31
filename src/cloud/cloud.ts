/**
 * Shared database layer (Supabase: Auth + Postgres with row-level security).
 *
 * Accounts
 *   - Every user gets a random 7-character code. Reserving it with a name and a password
 *     creates an Auth account whose e-mail is `<code>@raqim.codes`, so the code + password
 *     pair signs the user in on any device. No real e-mail is ever used or sent.
 *   - The admin is a separate account created by hand in the dashboard (ADMIN_EMAIL, not a
 *     real mailbox). She signs in with the name "admin" and her password.
 *   - No real e-mail (Gmail or other) is ever used to sign in.
 *
 * Tables (see /supabase/setup.sql for who may read and write each one)
 *   profiles        public card: code, name, privacy choices  (others read it through RPCs)
 *   user_blobs      the user's own data (owner only)
 *   friends         people a user added
 *   plan_perms      follow / details / posts permission per plan
 *   plan_followers  who follows which plan
 *   inbox           notifications (gifts, new friend, follows, new posts)
 *   posts           shared posts from the side panel
 *   flags           flags (hashtags), issued by the admin only
 *   shared_library  verses and dhikr every new account starts with (admin writes)
 */
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_EMAIL, ADMIN_LOGIN_NAME, SUPABASE_ANON_KEY, SUPABASE_URL } from '../cloudConfig';
import { PlanSharing, PrivacyLevel } from '../types';
import { notebookKeys, openText, sealText, unpackNotebook, type SharedNotebook } from '../utils/notebookCode';
import { generateRandomUserCode, isValidUserCode, normalizeCode , isOwnerCode, shownCode, storedCode } from '../utils/userCodeAuth';

// ─────────────────────────────────────────────────────────────── setup

export const isCloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let _sb: SupabaseClient | null = null;

function sb(): SupabaseClient {
  if (!isCloudConfigured) {
    throw new CloudError('not_configured', 'قاعدة البيانات المشتركة غير مربوطة بعد.');
  }
  if (!_sb) {
    _sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'raqim-auth' },
    });
  }
  return _sb;
}

export class CloudError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const CODE_EMAIL_DOMAIN = 'raqim.codes';
export const MIN_PASSWORD_LENGTH = 6;

export function codeToEmail(code: string): string {
  return `${normalizeCode(code).toLowerCase()}@${CODE_EMAIL_DOMAIN}`;
}

export interface CloudUser {
  uid: string;
  email: string;
  /** app_metadata.role — set in the database only; the user cannot change it. */
  role?: string;
}

export function isAdminUser(user: CloudUser | null | undefined): boolean {
  return Boolean(user && (user.role === 'admin' || user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()));
}

function toArabicError(err: unknown): CloudError {
  if (err instanceof CloudError) return err;
  const e = err as { code?: string; message?: string; status?: number } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials'))
    return new CloudError(code, 'الكود أو الرقم السري غير صحيح.');
  if (code === 'user_already_exists' || msg.includes('already registered'))
    return new CloudError('user_already_exists', 'هذا الكود محجوز، جرّب كودًا آخر.');
  if (code === 'weak_password' || msg.includes('password should be'))
    return new CloudError(code, `الرقم السري قصير، ${MIN_PASSWORD_LENGTH} خانات على الأقل.`);
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || e?.status === 429)
    return new CloudError(code, 'محاولات كثيرة، انتظر قليلًا ثم حاول مرة أخرى.');
  if (code === 'email_not_confirmed')
    return new CloudError(code, 'الحساب غير مفعّل. (أطفئي «Confirm email» في إعدادات Supabase.)');
  if (code === 'signup_disabled') return new CloudError(code, 'إنشاء الحسابات متوقف حاليًا.');
  if (code === '42501' || msg.includes('row-level security') || msg.includes('permission denied'))
    return new CloudError('permission', 'لا تملك صلاحية لهذا الإجراء.');
  if (msg.includes('failed to fetch') || msg.includes('network'))
    return new CloudError('network', 'لا يوجد اتصال بالإنترنت.');
  return new CloudError(code || 'unknown', 'تعذر الاتصال بقاعدة البيانات، حاول مرة أخرى.');
}

/** Throws a readable error when a Supabase call failed. */
function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw toArabicError(res.error);
  return res.data;
}

// ─────────────────────────────────────────────────────────────── types

export interface CloudProfile {
  uid: string;
  code: string;
  name: string;
  nowStatus: string;
  /** Who can send stickers. */
  giftPrivacy: PrivacyLevel;
}

export interface FriendRecord {
  uid: string;
  code: string;
  name: string;
  addedAt: number;
}

export type InboxType = 'sticker_gift' | 'friend_added' | 'plan_follow' | 'plan_post' | 'reset_request' | 'kaleem_report';

export interface InboxItem {
  id: string;
  type: InboxType;
  fromUid: string;
  fromCode: string;
  fromName: string;
  createdAt: number;
  read: boolean;
  imageDataUrl?: string;
  note?: string;
  accepted?: boolean | null;
  planId?: string;
  planName?: string;
  postId?: string;
  postTitle?: string;
  /** reset_request */
  resetId?: string;
}

export interface FlagDef {
  id: string;
  label: string;
  /** daily: one hall per day that closes when the day ends. standing: one permanent hall. */
  kind: 'daily' | 'standing';
  active: boolean;
  order: number;
}

export interface SharedPost {
  id: string;
  authorUid: string;
  authorCode: string;
  authorName: string;
  title: string;
  text: string;
  imageDataUrl?: string;
  flags: string[];
  visibility: 'friends' | 'public';
  dateStr: string;
  planId?: string;
  planName?: string;
  createdAt: number;
}


// Row mappers (the database uses snake_case)
/* eslint-disable @typescript-eslint/no-explicit-any */
const toProfile = (r: any): CloudProfile => ({
  uid: r.uid,
  code: shownCode(r.code),
  name: r.name,
  nowStatus: r.now_status || '',
  giftPrivacy: r.gift_privacy,
});
const toFriend = (r: any): FriendRecord => ({
  uid: r.friend,
  code: shownCode(r.code),
  name: r.name,
  addedAt: new Date(r.added_at).getTime(),
});
/** A كليم report travels as a 'friend_added' row with this mark: that row is what the database already lets
 *  someone send only to a person they added, which is exactly who a supervisor may be. The text is in post_title. */
const REPORT_MARK = 'kaleem_report';
const toInbox = (r: any): InboxItem => ({
  id: r.id,
  type: r.type === 'friend_added' && r.plan_name === REPORT_MARK ? 'kaleem_report' : r.type,
  fromUid: r.from_uid,
  fromCode: shownCode(r.from_code),
  fromName: r.from_name,
  createdAt: new Date(r.created_at).getTime(),
  read: Boolean(r.read),
  imageDataUrl: r.image || undefined,
  note: r.note || undefined,
  accepted: r.accepted,
  planId: r.plan_id || undefined,
  planName: r.plan_name || undefined,
  postId: r.post_id || undefined,
  postTitle: r.post_title || undefined,
  resetId: r.reset_id || undefined,
});
const toPost = (r: any): SharedPost => ({
  id: r.id,
  authorUid: r.author,
  authorCode: shownCode(r.author_code),
  authorName: r.author_name,
  title: r.title || '',
  text: r.text || '',
  imageDataUrl: r.image || undefined,
  flags: r.flags || [],
  visibility: r.visibility,
  dateStr: r.date_str,
  planId: r.plan_id || undefined,
  planName: r.plan_name || undefined,
  createdAt: new Date(r.created_at).getTime(),
});
const toFlag = (r: any): FlagDef => ({
  id: r.id,
  label: r.label,
  kind: r.kind,
  active: Boolean(r.active),
  order: Number(r.sort_order) || 0,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

// ─────────────────────────────────────────────────────────────── built-in flags

/** The flags that exist before the admin adds any in the database. */
export const DEFAULT_FLAGS: FlagDef[] = [
  { id: 'today', label: 'اليوم', kind: 'daily', active: true, order: 1 },
  { id: 'project_journey', label: 'رحلة مشروع', kind: 'standing', active: true, order: 2 },
];

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The hall a flag points to. Daily flags get one hall per day. */
export function flagHallKey(flag: FlagDef, dateStr = todayKey()): string {
  return flag.kind === 'daily' ? `${flag.id}:${dateStr}` : flag.id;
}

export function parseHallKey(key: string): { flagId: string; dateStr?: string } {
  const [flagId, dateStr] = key.split(':');
  return { flagId, dateStr };
}

/** A daily hall closes when its day is over. */
export function isHallOpen(key: string): boolean {
  const { dateStr } = parseHallKey(key);
  return !dateStr || dateStr === todayKey();
}

// ─────────────────────────────────────────────────────────────── auth

const toUser = (s: Session | null): CloudUser | null =>
  s?.user ? { uid: s.user.id, email: s.user.email || '', role: s.user.app_metadata?.role } : null;

const asCloudUser = (u: { id: string; email?: string; app_metadata?: { role?: string } }): CloudUser =>
  ({ uid: u.id, email: u.email || '', role: u.app_metadata?.role });

export function watchAuth(cb: (user: CloudUser | null) => void): () => void {
  if (!isCloudConfigured) {
    cb(null);
    return () => undefined;
  }
  let last: string | null = null;
  const emit = (s: Session | null) => {
    const u = toUser(s);
    const key = u ? u.uid : '';
    if (key !== last) {
      last = key;
      cb(u);
    }
  };
  void sb()
    .auth.getSession()
    .then(({ data }) => emit(data.session));
  const { data } = sb().auth.onAuthStateChange((_event, session) => emit(session));
  return () => data.subscription.unsubscribe();
}

/**
 * Reserves a fresh random code for a new user and signs them in.
 * Retries with a new code in the (rare) case the code is taken.
 */
export async function reserveCodeAccount(params: {
  name: string;
  password: string;
  /** The code shown to the user before reserving. A new one is used only if it was taken. */
  preferredCode?: string;
}): Promise<CloudProfile> {
  const name = params.name.trim();
  const password = params.password;
  if (name.length < 2) throw new CloudError('name', 'اكتب اسمك (حرفان على الأقل).');
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new CloudError('password', `الرقم السري ${MIN_PASSWORD_LENGTH} خانات على الأقل.`);

  for (let attempt = 0; attempt < 5; attempt++) {
    const code =
      attempt === 0 && params.preferredCode && isValidUserCode(params.preferredCode)
        ? normalizeCode(params.preferredCode)
        : generateRandomUserCode();
    const res = await sb().auth.signUp({ email: codeToEmail(code), password, options: { data: { name } } });
    if (res.error) {
      const e = toArabicError(res.error);
      if (e.code === 'user_already_exists') continue;
      throw e;
    }
    if (!res.data.session) {
      throw new CloudError(
        'email_not_confirmed',
        'الحساب أُنشئ لكنه يحتاج تفعيل. (أطفئي «Confirm email» في إعدادات Supabase.)'
      );
    }
    return createMyProfile(res.data.session.user.id, code, name);
  }
  throw new CloudError('code_taken', 'تعذر حجز كود، حاول مرة أخرى.');
}

async function createMyProfile(uid: string, code: string, name: string): Promise<CloudProfile> {
  const res = await sb()
    .from('profiles')
    .insert({ uid, code, name, now_status: '', gift_privacy: 'only_me' })
    .select()
    .single();
  if (res.error && (res.error as { code?: string }).code === '23505') {
    // Already created a moment ago (the sign-in listener got there first).
    const existing = await getMyProfile(uid);
    if (existing) return existing;
  }
  return toProfile(check(res));
}

export async function loginWithCode(code: string, password: string): Promise<void> {
  const clean = normalizeCode(code);
  if (!isValidUserCode(clean)) throw new CloudError('code', 'الكود يتكون من 7 أحرف وأرقام.');
  check(await sb().auth.signInWithPassword({ email: isOwnerCode(clean) ? ADMIN_EMAIL : codeToEmail(clean), password }));
}

// ── Google (Gmail): a verified Google identity linked to an existing code account ──
// The account and its uid stay the same. Google-only sign-ups stay blocked by guard_signup, so the
// Google button signs in only accounts that linked Google first.
const returnToApp = () => window.location.origin + window.location.pathname;
export async function linkGoogleEmail(hint?: string): Promise<void> {
  const { data, error } = await sb().auth.getUser();
  if (error || !data.user) throw new CloudError('auth', 'يلزم الدخول بالكود أولاً.');
  if (isAdminUser(asCloudUser(data.user))) throw new CloudError('admin', 'ربط حساب المشرفة غير متاح.');
  const res = await sb().auth.linkIdentity({ provider: 'google', options: { redirectTo: returnToApp(), queryParams: hint ? { prompt: 'select_account', login_hint: hint } : { prompt: 'select_account' } } });
  if (res.error) throw new CloudError('google', res.error.message);
}
export async function loginWithGoogleEmail(): Promise<void> {
  const res = await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnToApp(), queryParams: { prompt: 'select_account' } } });
  if (res.error) throw new CloudError('google', res.error.message);
}
export async function linkedGoogleEmail(): Promise<string> {
  const res = await sb().auth.getUserIdentities();
  if (res.error) return '';
  const identity = res.data?.identities?.find((item: { provider: string }) => item.provider === 'google');
  const email = identity?.identity_data?.email;
  return typeof email === 'string' ? email : '';
}
export async function unlinkGoogleEmail(): Promise<void> {
  const res = await sb().auth.getUserIdentities();
  const identity = res.data?.identities?.find((item: { provider: string }) => item.provider === 'google');
  if (!identity) return;
  const out = await sb().auth.unlinkIdentity(identity);
  if (out.error) throw new CloudError('google', out.error.message);
}

/** Admin sign-in ("admin" + password). Creates her code and profile on first sign-in. */
export async function loginAsAdmin(loginName: string, password: string, nameIfNew = 'لمى'): Promise<void> {
  if (loginName.trim().toLowerCase() !== ADMIN_LOGIN_NAME) {
    throw new CloudError('not_admin', 'اسم دخول المشرفة غير صحيح.');
  }
  const res = check(await sb().auth.signInWithPassword({ email: ADMIN_EMAIL, password }));
  const uid = res.user?.id;
  if (!uid) return;
  const existing = await getMyProfile(uid);
  if (!existing) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await createMyProfile(uid, generateRandomUserCode(), nameIfNew);
        return;
      } catch {
        // code collision → try another
      }
    }
  }
}

// ── Admin sign-in by a one-time code sent to her e-mail (the address is never written in the code) ──
function emailError(err: unknown): CloudError {
  const e = err as { code?: string } | null;
  if (e?.code === 'otp_expired') return new CloudError(e.code, 'الرمز غير صحيح أو انتهت مدته.');
  if (e?.code === 'otp_disabled') return new CloudError(e.code, 'هذا البريد ليس بريد المشرفة.');
  if (e?.code === 'email_address_not_authorized') return new CloudError(e.code, 'خدمة البريد لم تقبل هذا العنوان بعد.');
  return toArabicError(err);
}

export async function sendAdminEmailCode(email: string): Promise<void> {
  const res = await sb().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: returnToApp() } });
  if (res.error) throw emailError(res.error);
}

export async function verifyAdminEmailCode(email: string, token: string): Promise<void> {
  const res = await sb().auth.verifyOtp({ email: email.trim(), token: token.replace(/\s+/g, ''), type: 'email' });
  if (res.error) throw emailError(res.error);
  if (!res.data.user || !isAdminUser(asCloudUser(res.data.user))) {
    await sb().auth.signOut();
    throw new CloudError('not_admin', 'هذا البريد ليس بريد المشرفة.');
  }
}

export async function logout(): Promise<void> {
  if (!isCloudConfigured) return;
  await sb().auth.signOut();
}

export async function changePassword(code: string, oldPassword: string, newPassword: string): Promise<void> {
  if (newPassword.length < MIN_PASSWORD_LENGTH)
    throw new CloudError('password', `الرقم السري ${MIN_PASSWORD_LENGTH} خانات على الأقل.`);
  // Confirm the old password first (the admin signs in with her own account, not her code).
  const { data } = await sb().auth.getUser();
  const email = data.user && isAdminUser(asCloudUser(data.user))
    ? data.user.email || ADMIN_EMAIL
    : codeToEmail(code);
  check(await sb().auth.signInWithPassword({ email, password: oldPassword }));
  check(await sb().auth.updateUser({ password: newPassword }));
}

// ─────────────────────────────────────────────────────────────── profiles

/**
 * Signed in but no profile (the profile step failed after sign-up, or the account was removed):
 * finish creating it from the account itself, or sign out so the welcome window shows again.
 */
export async function repairMissingProfile(): Promise<CloudProfile | null> {
  const { data, error } = await sb().auth.getUser();
  if (error || !data.user) {
    await sb().auth.signOut().catch(() => undefined);
    return null;
  }
  const email = (data.user.email || '').toLowerCase();
  const local = email.split('@')[0].toUpperCase();
  const name = String((data.user.user_metadata as { name?: string } | null)?.name || '').trim() || local;
  try {
    if (isAdminUser(asCloudUser(data.user))) {
      return await createMyProfile(data.user.id, generateRandomUserCode(), 'لمى');
    }
    if (email.endsWith(`@${CODE_EMAIL_DOMAIN}`) && isValidUserCode(local)) {
      return await createMyProfile(data.user.id, local, name.slice(0, 40));
    }
    // signed up with Gmail: a new account with a generated code (tried again if the code is taken)
    if ((data.user.app_metadata as { provider?: string } | null)?.provider === 'google') {
      const meta = (data.user.user_metadata || {}) as { full_name?: string; name?: string };
      const gname = String(meta.full_name || meta.name || email.split('@')[0] || 'آن').trim().slice(0, 40) || 'آن';
      for (let tries = 0; tries < 5; tries++) {
        try {
          const prof = await createMyProfile(data.user.id, generateRandomUserCode(), gname);
          try { localStorage.setItem('RAQIM_NEW_GOOGLE_ACCOUNT_V1', data.user.id); } catch { /* storage blocked */ }
          return prof;
        } catch {
          /* the code was taken (or a moment's error): try another */
        }
      }
    }
  } catch {
    // fall through to signing out
  }
  await sb().auth.signOut().catch(() => undefined);
  return null;
}

export async function getMyProfile(uid: string): Promise<CloudProfile | null> {
  const row = check(await sb().from('profiles').select('*').eq('uid', uid).maybeSingle());
  return row ? toProfile(row) : null;
}

/** Another user's public card (name, code, privacy choices). */
export async function getProfile(uid: string): Promise<CloudProfile | null> {
  const rows = check(await sb().rpc('get_profile', { p_uid: uid }));
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row ? toProfile(row) : null;
}

export async function updateMyProfile(
  uid: string,
  patch: Partial<Pick<CloudProfile, 'name' | 'nowStatus' | 'giftPrivacy'>>
): Promise<CloudProfile> {
  const clean: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) clean.name = patch.name.trim().slice(0, 40);
  if (patch.nowStatus !== undefined) clean.now_status = patch.nowStatus.trim().slice(0, 120);
  if (patch.giftPrivacy) clean.gift_privacy = patch.giftPrivacy;
  const row = check(await sb().from('profiles').update(clean).eq('uid', uid).select().single());
  return toProfile(row);
}

export async function lookupCode(code: string): Promise<{ uid: string; name: string; code: string } | null> {
  const clean = normalizeCode(code);
  if (!isValidUserCode(clean)) return null;
  const rows = check(await sb().rpc('lookup_code', { p_code: storedCode(clean) }));
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row ? { uid: row.uid, name: row.name, code: shownCode(row.code) } : null;
}

// ─────────────────────────────────────────────────────────────── own data

export async function saveBlob(uid: string, name: string, json: string): Promise<void> {
  check(
    await sb()
      .from('user_blobs')
      .upsert({ owner: uid, name, data: json, saved_at: new Date().toISOString() }, { onConflict: 'owner,name' })
  );
}

export async function loadBlob(uid: string, name: string): Promise<string | null> {
  const row = check(await sb().from('user_blobs').select('data').eq('owner', uid).eq('name', name).maybeSingle());
  return row ? String((row as { data: string }).data) : null;
}

// ─────────────────────────────────────────────────────────────── friends

export async function listFriends(uid: string): Promise<FriendRecord[]> {
  const rows = check(await sb().from('friends').select('*').eq('owner', uid).order('added_at', { ascending: false }));
  return (rows || []).map(toFriend);
}

export async function addFriendByCode(me: CloudProfile, rawCode: string): Promise<FriendRecord> {
  const code = normalizeCode(rawCode);
  if (!isValidUserCode(code)) throw new CloudError('code', 'الكود يتكون من 7 أحرف وأرقام.');
  if (storedCode(code) === storedCode(me.code)) throw new CloudError('self', 'هذا كودك أنت 🙂');
  const found = await lookupCode(code);
  if (!found) throw new CloudError('not_found', 'لا يوجد حساب بهذا الكود.');
  return addFriend(me, found);
}

export async function addFriend(me: CloudProfile, who: { uid: string; code: string; name: string }): Promise<FriendRecord> {
  const row = check(
    await sb()
      .from('friends')
      .upsert({ owner: me.uid, friend: who.uid, code: storedCode(who.code), name: who.name }, { onConflict: 'owner,friend' })
      .select()
      .single()
  );
  await sendInbox(who.uid, me, { type: 'friend_added' }).catch(() => undefined);
  return toFriend(row);
}

export async function removeFriend(myUid: string, friendUid: string): Promise<void> {
  check(await sb().from('friends').delete().eq('owner', myUid).eq('friend', friendUid));
}

// ─────────────────────────────────────────────────────────────── inbox (notifications)

async function sendInbox(
  toUid: string,
  me: CloudProfile,
  item: Partial<InboxItem> & { type: InboxType }
): Promise<void> {
  check(
    await sb()
      .from('inbox')
      .insert({
        owner: toUid,
        type: item.type,
        from_uid: me.uid,
        from_code: storedCode(me.code),
        from_name: me.name,
        image: item.imageDataUrl ?? null,
        note: item.note ?? null,
        plan_id: item.planId ?? null,
        plan_name: item.planName ?? null,
        post_id: item.postId ?? null,
        post_title: item.postTitle ?? null,
      })
  );
}

export async function sendKaleemReport(me: CloudProfile, toUid: string, text: string): Promise<void> {
  await sendInbox(toUid, me, { type: 'friend_added', planName: REPORT_MARK, postTitle: text.slice(0, 6000) });
}

export async function listInbox(uid: string): Promise<InboxItem[]> {
  const rows = check(
    await sb().from('inbox').select('*').eq('owner', uid).order('created_at', { ascending: false }).limit(200)
  );
  return (rows || []).map(toInbox);
}

export async function markInboxRead(uid: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  check(await sb().from('inbox').update({ read: true }).eq('owner', uid).in('id', ids));
}

export async function deleteInboxItem(uid: string, id: string): Promise<void> {
  check(await sb().from('inbox').delete().eq('owner', uid).eq('id', id));
}

// ─────────────────────────────────────────────────────────────── plan permissions & following

export async function publishPlanPerms(
  uid: string,
  plans: Array<{ id: string; name: string; sharing: PlanSharing }>
): Promise<void> {
  const client = sb();
  const existing = check(await client.from('plan_perms').select('plan_id').eq('owner', uid)) as Array<{
    plan_id: string;
  }>;
  if (plans.length) {
    check(
      await client.from('plan_perms').upsert(
        plans.map((p) => ({
          owner: uid,
          plan_id: p.id,
          name: p.name.slice(0, 120),
          follow: p.sharing.follow,
          details: p.sharing.details,
          posts: p.sharing.posts,
        })),
        { onConflict: 'owner,plan_id' }
      )
    );
  }
  const keep = new Set(plans.map((p) => p.id));
  const stale = (existing || []).map((r) => r.plan_id).filter((id) => !keep.has(id));
  if (stale.length) check(await client.from('plan_perms').delete().eq('owner', uid).in('plan_id', stale));
}

export async function getPlanPerms(ownerUid: string): Promise<Array<{ id: string; name: string } & PlanSharing>> {
  const res = await sb().from('plan_perms').select('*').eq('owner', ownerUid);
  if (res.error || !res.data) return [];
  return (res.data as Array<{ plan_id: string; name: string; follow: PrivacyLevel; details: PrivacyLevel; posts: PrivacyLevel }>).map(
    (r) => ({ id: r.plan_id, name: r.name, follow: r.follow, details: r.details, posts: r.posts })
  );
}

export async function followPlan(me: CloudProfile, ownerUid: string, planId: string, planName: string): Promise<void> {
  check(
    await sb()
      .from('plan_followers')
      .upsert(
        { owner: ownerUid, plan_id: planId, follower: me.uid, follower_code: storedCode(me.code), follower_name: me.name },
        { onConflict: 'owner,plan_id,follower' }
      )
  );
  await sendInbox(ownerUid, me, { type: 'plan_follow', planId, planName }).catch(() => undefined);
}

export async function unfollowPlan(myUid: string, ownerUid: string, planId: string): Promise<void> {
  check(await sb().from('plan_followers').delete().eq('owner', ownerUid).eq('plan_id', planId).eq('follower', myUid));
}

export async function myFollowedPlans(myUid: string, ownerUid: string): Promise<string[]> {
  const res = await sb().from('plan_followers').select('plan_id').eq('owner', ownerUid).eq('follower', myUid);
  return ((res.data || []) as Array<{ plan_id: string }>).map((r) => r.plan_id);
}

async function notifyPlanFollowers(me: CloudProfile, planId: string, planName: string, postId: string, postTitle: string) {
  const res = await sb().from('plan_followers').select('follower').eq('owner', me.uid).eq('plan_id', planId);
  await Promise.all(
    ((res.data || []) as Array<{ follower: string }>).map((r) =>
      sendInbox(r.follower, me, { type: 'plan_post', planId, planName, postId, postTitle }).catch(() => undefined)
    )
  );
}

// ─────────────────────────────────────────────────────────────── posts & halls

export async function publishPost(
  me: CloudProfile,
  post: Omit<SharedPost, 'id' | 'authorUid' | 'authorCode' | 'authorName' | 'createdAt'> & { id?: string }
): Promise<string> {
  const image = post.imageDataUrl ? await compressImageDataUrl(post.imageDataUrl, 1080, 0.72) : null;
  const row = {
    author: me.uid,
    author_code: storedCode(me.code),
    author_name: me.name,
    title: post.title.slice(0, 160),
    text: post.text.slice(0, 4000),
    image,
    flags: post.flags.slice(0, 10),
    visibility: post.visibility,
    date_str: post.dateStr,
    plan_id: post.planId ?? null,
    plan_name: post.planName ?? null,
  };
  if (post.id) {
    check(await sb().from('posts').update(row).eq('id', post.id).eq('author', me.uid));
    return post.id;
  }
  const created = check(await sb().from('posts').insert(row).select('id').single()) as { id: string };
  if (post.planId) {
    await notifyPlanFollowers(me, post.planId, post.planName || '', created.id, post.title).catch(() => undefined);
  }
  return created.id;
}

export async function deletePost(postId: string): Promise<void> {
  check(await sb().from('posts').delete().eq('id', postId));
}

/** Public posts in a hall (flag), newest first. */
export async function listHallPosts(hallKey: string): Promise<SharedPost[]> {
  const rows = check(
    await sb()
      .from('posts')
      .select('*')
      .contains('flags', [hallKey])
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(300)
  );
  return (rows || []).map(toPost);
}

/** Posts of one person that the viewer may see (the database filters by permission). */
export async function listPostsOf(ownerUid: string): Promise<SharedPost[]> {
  const rows = check(
    await sb().from('posts').select('*').eq('author', ownerUid).neq('date_str', NOTEBOOK_ROW).order('created_at', { ascending: false }).limit(200)
  );
  return (rows || []).map(toPost);
}

// ─────────────────────────────────────────────────────────────── flags (admin)

export async function listFlags(): Promise<FlagDef[]> {
  if (!isCloudConfigured) return DEFAULT_FLAGS;
  const res = await sb().from('flags').select('*').order('sort_order');
  if (res.error || !res.data || !res.data.length) return DEFAULT_FLAGS;
  return res.data.map(toFlag);
}

export async function saveFlag(flag: FlagDef): Promise<void> {
  const id = flag.id.trim().replace(/[^\p{L}\p{N}_-]/gu, '_').slice(0, 40);
  if (!id) throw new CloudError('flag', 'اكتب معرّفًا للعلم.');
  check(
    await sb().from('flags').upsert({
      id,
      label: flag.label.trim().slice(0, 40),
      kind: flag.kind,
      active: flag.active,
      sort_order: flag.order,
    })
  );
}

export async function deleteFlag(id: string): Promise<void> {
  check(await sb().from('flags').delete().eq('id', id));
}

// ─────────────────────────────────────────────────────────────── password recovery

/** The trusted person (by code) who can approve a password reset. */
export async function getRecoveryContact(): Promise<{ uid: string; code: string; name: string } | null> {
  const rows = check(await sb().rpc('my_recovery_contact'));
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row ? { uid: row.uid, code: shownCode(row.code), name: row.name } : null;
}

export async function setRecoveryContact(code: string): Promise<{ uid: string; code: string; name: string } | null> {
  const clean = code ? normalizeCode(code) : '';
  if (clean && !isValidUserCode(clean)) throw new CloudError('code', 'الكود يتكون من 7 أحرف وأرقام.');
  const res = await sb().rpc('set_recovery_contact', { p_code: storedCode(clean) });
  if (res.error) {
    const m = (res.error.message || '').toLowerCase();
    if (m.includes('not found')) throw new CloudError('not_found', 'لا يوجد حساب بهذا الكود.');
    if (m.includes('yourself')) throw new CloudError('self', 'لا يمكن أن تكون مرجع نفسك.');
    throw toArabicError(res.error);
  }
  const rows = res.data;
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row ? { uid: row.uid, code: shownCode(row.code), name: row.name } : null;
}

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ResetTicket {
  requestId: string;
  token: string;
  code: string;
}

const RESET_TICKET_KEY = 'RAQIM_PASSWORD_RESET_TICKET_V1';

export function loadResetTicket(): ResetTicket | null {
  try {
    const raw = localStorage.getItem(RESET_TICKET_KEY);
    return raw ? (JSON.parse(raw) as ResetTicket) : null;
  } catch {
    return null;
  }
}

export function clearResetTicket(): void {
  try {
    localStorage.removeItem(RESET_TICKET_KEY);
  } catch {
    // ignore
  }
}

/** Step 1: ask the recovery contact to approve a reset. Keeps a secret ticket on this device. */
export async function requestPasswordReset(code: string): Promise<ResetTicket> {
  const clean = normalizeCode(code);
  if (!isValidUserCode(clean)) throw new CloudError('code', 'الكود يتكون من 7 أحرف وأرقام.');
  const token = randomToken();
  const res = await sb().rpc('request_password_reset', { p_code: storedCode(clean), p_token: token });
  if (res.error) {
    const m = res.error.message || '';
    if (m.includes('no_account')) throw new CloudError('no_account', 'لا يوجد حساب بهذا الكود.');
    if (m.includes('no_contact'))
      throw new CloudError('no_contact', 'هذا الحساب لم يضف مرجع استرجاع، فلا يمكن إعادة تعيين رقمه السري.');
    if (m.includes('too_soon')) throw new CloudError('too_soon', 'أُرسل طلب قبل قليل، انتظر 10 دقائق.');
    throw toArabicError(res.error);
  }
  const ticket: ResetTicket = { requestId: String(res.data), token, code: clean };
  try {
    localStorage.setItem(RESET_TICKET_KEY, JSON.stringify(ticket));
  } catch {
    // ignore
  }
  return ticket;
}

export async function passwordResetStatus(ticket: ResetTicket): Promise<'pending' | 'approved' | 'denied' | 'done' | null> {
  const res = await sb().rpc('password_reset_status', { p_request: ticket.requestId, p_token: ticket.token });
  if (res.error) return null;
  return (res.data as 'pending' | 'approved' | 'denied' | 'done' | null) || null;
}

/** Step 3: after approval, set the new password and sign in. */
export async function completePasswordReset(ticket: ResetTicket, newPassword: string): Promise<void> {
  if (newPassword.length < MIN_PASSWORD_LENGTH)
    throw new CloudError('password', `الرقم السري ${MIN_PASSWORD_LENGTH} خانات على الأقل.`);
  const res = await sb().rpc('complete_password_reset', {
    p_request: ticket.requestId,
    p_token: ticket.token,
    p_new_password: newPassword,
  });
  if (res.error) {
    if ((res.error.message || '').includes('not_allowed'))
      throw new CloudError('not_allowed', 'انتهت مهلة الموافقة، اطلب إعادة التعيين من جديد.');
    throw toArabicError(res.error);
  }
  clearResetTicket();
  await loginWithCode(ticket.code, newPassword);
}

/** The recovery contact approves or refuses. */
export async function answerPasswordReset(requestId: string, approve: boolean): Promise<void> {
  const res = await sb().rpc('answer_password_reset', { p_request: requestId, p_approve: approve });
  if (res.error) throw new CloudError('not_allowed', 'انتهت صلاحية هذا الطلب.');
}

// ─────────────────────────────────────────────────────────────── shared library (admin)

/** The library every new account starts with: verses, dhikr and duas. */
export async function loadSharedLibrary(): Promise<string | null> {
  if (!isCloudConfigured) return null;
  const res = await sb().from('shared_library').select('data').eq('id', 'main').maybeSingle();
  if (res.error || !res.data) return null;
  return String((res.data as { data: string }).data);
}

export async function publishSharedLibrary(json: string): Promise<void> {
  check(await sb().from('shared_library').upsert({ id: 'main', data: json, updated_at: new Date().toISOString() }));
}

// ─────────────────────────────────────────────────────────────── notebooks shared by code

/** A notebook shared by a code is a row in `posts` that no list shows: found by an id derived from the code,
 *  with its content encrypted by a key derived from the same code (utils/notebookCode). */
const NOTEBOOK_ROW = 'notebook';
/** The database refuses an image column of 700,000 characters or more. */
const NOTEBOOK_MAX = 690000;
const notebookFlag = (id: string) => `nb:${id}`;

export async function shareNotebook(me: CloudProfile, code: string, json: string): Promise<void> {
  const { id, key } = await notebookKeys(code);
  const image = await sealText(key, json);
  if (image.length > NOTEBOOK_MAX) throw new CloudError('too_big', 'الدفتر أكبر من حد المشاركة. تقسيمه على دفترين يكفي.');
  const row = {
    author: me.uid, author_code: storedCode(me.code), author_name: me.name, title: '', text: '', image,
    flags: [notebookFlag(id)], visibility: 'public', date_str: NOTEBOOK_ROW,
  };
  const old = check(await sb().from('posts').select('id').eq('author', me.uid).contains('flags', [notebookFlag(id)]).limit(1)) as { id: string }[];
  if (old?.length) check(await sb().from('posts').update(row).eq('id', old[0].id).eq('author', me.uid));
  else check(await sb().from('posts').insert(row));
}

/** The notebook behind a code, or null when no notebook has it. */
export async function fetchNotebook(code: string): Promise<SharedNotebook | null> {
  const { id, key } = await notebookKeys(code);
  const rows = check(
    await sb().from('posts').select('image,author_name').eq('date_str', NOTEBOOK_ROW).contains('flags', [notebookFlag(id)]).order('created_at').limit(5)
  ) as { image: string | null; author_name: string }[];
  for (const r of rows || []) {
    const book = r.image ? await openText(key, r.image).then(unpackNotebook).catch(() => null) : null;
    if (book) return { ...book, by: book.by || r.author_name };
  }
  return null;
}

export async function stopSharingNotebook(myUid: string, code: string): Promise<void> {
  const { id } = await notebookKeys(code);
  check(await sb().from('posts').delete().eq('author', myUid).contains('flags', [notebookFlag(id)]));
}

// ─────────────────────────────────────────────────────────────── images

/** Re-encodes an image data URL so it stays small in the database. */
export async function compressImageDataUrl(
  dataUrl: string,
  maxDim = 1080,
  quality = 0.72,
  mime: 'image/jpeg' | 'image/webp' = 'image/jpeg'
): Promise<string> {
  if (!dataUrl.startsWith('data:image/') || typeof document === 'undefined') return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image'));
      el.src = dataUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    const out = canvas.toDataURL(mime, quality);
    return out.length < dataUrl.length ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}

export async function flowImportToken():Promise<string>{const {data,error}=await sb().auth.getSession();if(error||!data.session)throw Error('يلزم الدخول بالكود لاستيراد الصور، أو لصق النص يدوياً.');return data.session.access_token;}

// ─────────────────────────────────────────────────────────────── «الجمهور» (supabase/admin_stats.sql)

export interface AudienceCounts { opens: number; code: number; gmail: number }
export interface AdminStats {
  today: string;
  totals: AudienceCounts;
  /** Last 30 days, newest first. */
  days: Array<AudienceCounts & { day: string }>;
  sources: Array<{ source: string; opens: number; last: string }>;
}

export async function recordVisit(source: string): Promise<void> {
  if (!isCloudConfigured) return;
  check(await sb().rpc('record_visit', { p_source: source }));
}

export async function loadAdminStats(): Promise<AdminStats> {
  return check(await sb().rpc('admin_stats')) as AdminStats;
}
