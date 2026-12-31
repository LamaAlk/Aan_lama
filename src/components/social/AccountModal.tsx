/**
 * Account window: reserve a code / sign in, friends (add by code or barcode picture),
 * and privacy (gifts, per-plan follow / details / posts).
 */
import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { setAside } from '../../utils/deviceStats';
import {
  Camera,
  Check,
  Copy,
  Eye,
  ImagePlus,
  KeyRound,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppState, PlanSharing, PrivacyLevel } from '../../types';
import {
  CloudError,
  MIN_PASSWORD_LENGTH,
  ResetTicket,
  addFriendByCode,
  changePassword,
  clearResetTicket,
  completePasswordReset,
  getRecoveryContact,
  loadResetTicket,
  passwordResetStatus,
  requestPasswordReset,
  setRecoveryContact,
  loginAsAdmin,
  loginWithCode,
  sendAdminEmailCode,
  verifyAdminEmailCode,
  logout,
  removeFriend,
  reserveCodeAccount,
  updateMyProfile,
} from '../../cloud/cloud';
import { markNextAccountFresh, useCloudSession } from '../../cloud/CloudSession';
import { planSharingOf } from '../../cloud/planSharing';
import {
  decodeFriendPayload,
  decodeQrFromImageFile,
  generateRandomUserCode,
  normalizeCode,
} from '../../utils/userCodeAuth';
import { UserBarcodeCard } from '../UserBarcodeCard';
import { GoogleEmailLink, GoogleSignInButton } from './GoogleLink';
import { Btn, Card, Modal, NameWithCode, Notice, SectionTitle, Tabs, TextField } from './ui';

type Section = 'account' | 'friends' | 'privacy';
/** ما تفتح عليه النافذة من قائمة البروفايل */
export type AccountTarget = 'account' | 'code' | 'friends' | 'add' | 'privacy' | 'logout';
const SECTION_OF: Record<AccountTarget, Section> = { account: 'account', code: 'account', logout: 'account', friends: 'friends', add: 'friends', privacy: 'privacy' };

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  /** Wipes this device's copy after signing out. */
  onSignedOut: () => void;
  target?: AccountTarget;
}

const errText = (err: unknown) => (err instanceof CloudError ? err.message : 'حدث خطأ غير متوقع، حاول مرة أخرى.');

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  state,
  onUpdateState,
  onSignedOut,
  target = 'account',
}) => {
  const session = useCloudSession();
  const [section, setSection] = useState<Section>(SECTION_OF[target]);

  useEffect(() => {
    if (!isOpen) return;
    setSection(SECTION_OF[target]);
    const t = window.setTimeout(() => document.querySelector(`[data-acc="${target}"]`)?.scrollIntoView({ block: 'center' }), 120);
    return () => window.clearTimeout(t);
  }, [isOpen, target]);

  if (!isOpen) return null;

  const { user, profile } = session;
  const signedIn = Boolean(user && profile);

  return (
    <Modal
      title={signedIn ? profile!.name : 'الحساب'}
      subtitle={signedIn ? `الكود: ${profile!.code}` : 'احجز كودك أو ادخل بكودك ورقمك السري'}
      onClose={onClose}
      icon={<span className="text-sm font-bold">{signedIn ? Array.from(profile!.name)[0] : '؟'}</span>}
    >
      {!session.configured ? (
        <Notice>
          الحسابات المشتركة غير مفعّلة بعد في هذه النسخة. بياناتك محفوظة على هذا الجهاز فقط حتى يتم ربط قاعدة البيانات.
        </Notice>
      ) : !signedIn ? (
        user ? (
          <Notice ok>جاري تحميل الحساب…</Notice>
        ) : (
          <>
            {session.guest && (
              <Notice ok>
                تستخدم التطبيق بدون حساب: بياناتك على هذا المتصفح فقط، ولا تظهر لك ميزات المجتمع. احجز كودًا لتنتقل بياناتك
                إلى حسابك.
              </Notice>
            )}
            <SignInPanel />
          </>
        )
      ) : (
        <>
          <Tabs<Section>
            value={section}
            onChange={setSection}
            items={[
              { id: 'account', label: 'حسابي', icon: <QrCode className="w-3.5 h-3.5" /> },
              { id: 'friends', label: `الأصدقاء (${session.friends.length})`, icon: <UserPlus className="w-3.5 h-3.5" /> },
              { id: 'privacy', label: 'الصلاحيات (قريبًا)', icon: <Shield className="w-3.5 h-3.5" /> },
            ]}
          />
          {section === 'account' && <MyAccountPanel isDark={state.theme === 'dark'} onSignedOut={onSignedOut} askLogout={target === 'logout'} />}
          {section === 'friends' && <FriendsPanel onVisit={(uid) => { session.visitProfile(uid); onClose(); }} />}
          {section === 'privacy' && <PrivacyPanel state={state} onUpdateState={onUpdateState} />}
        </>
      )}
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────── sign in / reserve

export const SignInPanel: React.FC<{ welcome?: boolean; startWithLogin?: boolean }> = ({ welcome, startWithLogin }) => {
  const session = useCloudSession();
  const [mode, setMode] = useState<'reserve' | 'login' | 'admin' | 'forgot'>(() =>
    loadResetTicket() ? 'forgot' : startWithLogin ? 'login' : 'reserve'
  );
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [adminName, setAdminName] = useState('');
  const [offeredCode, setOfferedCode] = useState(() => generateRandomUserCode());
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reservedCode, setReservedCode] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const byEmail = mode === 'admin' && adminName.includes('@');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'reserve') {
        if (password !== password2) throw new CloudError('mismatch', 'الرقمان السريان غير متطابقين.');
        // A guest keeps what they already did on this device; a newcomer starts clean.
        if (!session.guest) markNextAccountFresh();
        const prof = await reserveCodeAccount({ name, password, preferredCode: offeredCode });
        setReservedCode(prof.code);
        await session.refreshProfile();
      } else if (mode === 'login') {
        await loginWithCode(code, password);
      } else if (byEmail) {
        if (!password) {
          await sendAdminEmailCode(adminName);
          setSentTo(adminName);
          return;
        }
        await verifyAdminEmailCode(adminName, password);
      } else {
        await loginAsAdmin(adminName, password);
        await session.refreshProfile();
      }
      setPassword('');
      setPassword2('');
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };

  if (reservedCode) {
    return (
      <Card>
        <SectionTitle>تم حجز كودك 🎉</SectionTitle>
        <div dir="ltr" className="text-center text-3xl font-mono font-bold tracking-[0.3em] py-2">
          {reservedCode}
        </div>
        <Notice>احفظ الكود والرقم السري في مكان آمن. لا يوجد بريد لاسترجاع الحساب.</Notice>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <Tabs<'reserve' | 'login'>
        value={mode === 'reserve' ? 'reserve' : 'login'}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        items={[
          { id: 'reserve', label: 'كود جديد', icon: <KeyRound className="w-3.5 h-3.5" /> },
          { id: 'login', label: 'عندي كود', icon: <LogIn className="w-3.5 h-3.5" /> },
        ]}
      />
      {mode === 'forgot' ? (
        <ForgotPasswordPanel initialCode={code} onDone={() => setMode('login')} />
      ) : (
      <Card>
        <form onSubmit={submit} className="space-y-2.5">
          {mode === 'reserve' && (
            <>
              <SectionTitle hint="هذا كودك العشوائي. احجزه باسمك ورقم سري، وادخل به من أي جهاز. لا نطلب بريدًا ولا جوالًا.">
                {welcome ? 'أهلًا بك في آن' : 'حساب جديد'}
              </SectionTitle>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F4EF] dark:bg-[#191816] border border-dashed border-[#C5A572] px-3 py-2">
                <span dir="ltr" className="text-2xl font-mono font-bold tracking-[0.3em]">
                  {offeredCode}
                </span>
                <button
                  type="button"
                  onClick={() => setOfferedCode(generateRandomUserCode())}
                  aria-label="توليد كود آخر"
                  data-tip="كود آخر"
                  className="p-2 rounded-lg hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
              <TextField label="الاسم الذي يظهر للآخرين" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
            </>
          )}
          {mode === 'login' && (
            <TextField
              label="الكود (7 أحرف وأرقام)"
              ltr
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 7))}
              placeholder="K7M2Q9X"
              autoComplete="username"
              required
            />
          )}
          {mode === 'admin' && (
            <TextField label="بريد المشرفة" ltr value={adminName} onChange={(e) => setAdminName(e.target.value)} autoComplete="username" required />
          )}
          <TextField
            label={byEmail ? 'رمز البريد' : 'الرقم السري'}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'reserve' ? 'new-password' : 'current-password'}
            minLength={mode === 'admin' ? 1 : MIN_PASSWORD_LENGTH}
            required={!byEmail}
          />
          {byEmail && <Notice ok>{sentTo === adminName ? 'أُرسلت الرسالة إلى البريد: يُكتب الرمز ثم «دخول»، أو يُفتح الرابط الذي فيها.' : '«دخول» يرسل الرمز إلى البريد.'}</Notice>}
          {mode === 'reserve' && (
            <TextField
              label="أعد الرقم السري"
              type="password"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              required
            />
          )}
          {error && <Notice>{error}</Notice>}
          {mode === 'reserve' && (
            <div className="text-[11px] leading-relaxed rounded-xl bg-[#FBF1E6] dark:bg-[#33261A] text-[#7A3A12] dark:text-[#E2B985] p-2.5">
              لا توجد وسيلة لاسترجاع الحساب إلا إذا أضفت «مرجع استرجاع» من حسابك، مثل كود أمك: إذا نسيت رقمك السري
              يوافق هو فتعيد تعيينه. أما إذا ضاع الكود نفسه فلا يمكن استرجاعه، لذلك أضف أصدقاء يعرفون كودك.
            </div>
          )}
          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? 'لحظة…' : mode === 'reserve' ? 'احجز الكود' : 'دخول'}
          </Btn>
          {mode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError(null);
              }}
              className="block mx-auto text-[11px] text-[#8A8378] hover:text-[#964112] dark:hover:text-[#C5A572] cursor-pointer"
            >
              نسيت الرقم السري؟
            </button>
          )}
        </form>
      </Card>
      )}
      {mode === 'login' && <GoogleSignInButton className="mx-auto" onError={(m) => setError(m)} />}
      <button
        type="button"
        onClick={() => {
          setMode(mode === 'admin' || mode === 'forgot' ? 'login' : 'admin');
          setError(null);
        }}
        className="block mx-auto text-[11px] text-[#8A8378] hover:text-[#964112] dark:hover:text-[#C5A572] cursor-pointer"
      >
        {mode === 'admin' || mode === 'forgot' ? 'رجوع لدخول الكود' : 'دخول المشرفة'}
      </button>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────── forgot password

export const ForgotPasswordPanel: React.FC<{ initialCode: string; onDone: () => void }> = ({ initialCode, onDone }) => {
  const [ticket, setTicket] = useState<ResetTicket | null>(() => loadResetTicket());
  const [code, setCode] = useState(initialCode);
  const [status, setStatus] = useState<'pending' | 'approved' | 'denied' | 'done' | null>(null);
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Wait for the recovery contact's answer.
  useEffect(() => {
    if (!ticket) return;
    let stop = false;
    const tick = async () => {
      const st = await passwordResetStatus(ticket).catch(() => null);
      if (stop) return;
      setStatus(st);
      if (st === 'pending' || st === null) timer = window.setTimeout(tick, 5000);
    };
    let timer = window.setTimeout(tick, 0);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [ticket]);

  const startOver = () => {
    clearResetTicket();
    setTicket(null);
    setStatus(null);
    setError(null);
  };

  return (
    <Card>
      <SectionTitle hint="يصل طلبك إلى «مرجع الاسترجاع» الذي أضفته في حسابك، وبعد موافقته تختار رقمًا سريًا جديدًا.">
        إعادة تعيين الرقم السري
      </SectionTitle>
      {!ticket ? (
        <form
          className="space-y-2.5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              setTicket(await requestPasswordReset(code));
              setStatus('pending');
            } catch (err) {
              setError(errText(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <TextField
            label="كودك"
            ltr
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 7))}
            placeholder="K7M2Q9X"
            required
          />
          <Btn type="submit" disabled={busy} className="w-full">
            اطلب الموافقة من مرجعي
          </Btn>
        </form>
      ) : status === 'approved' ? (
        <form
          className="space-y-2.5"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (pwd !== pwd2) {
              setError('الرقمان السريان غير متطابقين.');
              return;
            }
            setBusy(true);
            try {
              await completePasswordReset(ticket, pwd);
              onDone();
            } catch (err) {
              setError(errText(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Notice ok>وافق مرجعك ✓ اختر رقمًا سريًا جديدًا (خلال 30 دقيقة).</Notice>
          <TextField label="الرقم السري الجديد" type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" required />
          <TextField label="أعده" type="password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} autoComplete="new-password" required />
          <Btn type="submit" disabled={busy} className="w-full">
            حفظ والدخول
          </Btn>
        </form>
      ) : status === 'denied' ? (
        <>
          <Notice>رفض مرجعك الطلب.</Notice>
          <Btn tone="soft" className="w-full" onClick={startOver}>
            طلب جديد
          </Btn>
        </>
      ) : status === 'done' ? (
        <>
          <Notice ok>تم تغيير الرقم السري.</Notice>
          <Btn tone="soft" className="w-full" onClick={() => { startOver(); onDone(); }}>
            رجوع للدخول
          </Btn>
        </>
      ) : (
        <>
          <Notice ok>
            أُرسل الطلب لمرجعك (كود {ticket.code}). اطلب منه فتح التنبيهات والموافقة — هذه الصفحة تتحدث وحدها.
          </Notice>
          <Btn tone="soft" className="w-full" onClick={startOver}>
            إلغاء
          </Btn>
        </>
      )}
      {error && <Notice>{error}</Notice>}
    </Card>
  );
};

// ─────────────────────────────────────────────────────────────── recovery contact

const RecoveryContactCard: React.FC = () => {
  const session = useCloudSession();
  const [contact, setContact] = useState<{ uid: string; code: string; name: string } | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getRecoveryContact()
      .then(setContact)
      .catch(() => setContact(null));
  }, []);

  const save = async (value: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const c = await setRecoveryContact(value);
      setContact(c);
      setCode('');
      setMsg({ ok: true, text: c ? `${c.name} مرجعك الآن` : 'أُزيل مرجع الاسترجاع' });
    } catch (err) {
      setMsg({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle hint="شخص تثق فيه (مثل أمك). إذا نسيت رقمك السري يصله طلب، وبعد موافقته تعيد تعيينه. بدون مرجع لا يمكن استرجاع الحساب.">
        مرجع الاسترجاع
      </SectionTitle>
      {contact === undefined ? (
        <div className="text-[11px] text-[#8A8378]">…</div>
      ) : contact ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F4EF] dark:bg-[#191816] px-3 py-2">
          <NameWithCode name={contact.name} code={contact.code} />
          <Btn tone="soft" disabled={busy} onClick={() => void save('')}>
            إزالة
          </Btn>
        </div>
      ) : (
        <Notice>لم تضف مرجعًا بعد — حسابك بلا وسيلة استرجاع.</Notice>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save(code);
        }}
      >
        <TextField ltr value={code} onChange={(e) => setCode(e.target.value)} placeholder="كود المرجع" aria-label="كود المرجع" className="flex-1" />
        <Btn type="submit" disabled={busy || !code.trim()}>
          {contact ? 'تغيير' : 'إضافة'}
        </Btn>
      </form>
      {session.friends.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {session.friends
            .filter((f) => f.uid !== contact?.uid)
            .slice(0, 8)
            .map((f) => (
              <button
                key={f.uid}
                type="button"
                onClick={() => setCode(f.code)}
                className="px-2 py-0.5 rounded-full bg-[#F6F4EF] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] text-[11px] cursor-pointer hover:border-[#C5A572]"
              >
                {f.name}
              </button>
            ))}
        </div>
      )}
      {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
    </Card>
  );
};

// ─────────────────────────────────────────────────────────────── my account

const MyAccountPanel: React.FC<{ isDark: boolean; onSignedOut: () => void; askLogout?: boolean }> = ({ isDark, onSignedOut, askLogout = false }) => {
  const session = useCloudSession();
  const profile = session.profile!;
  const [name, setName] = useState(profile.name);
  const [nowStatus, setNowStatus] = useState(profile.nowStatus);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(askLogout);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await updateMyProfile(profile.uid, { name, nowStatus });
      await session.refreshProfile();
      setMsg({ ok: true, text: 'تم الحفظ' });
    } catch (err) {
      setMsg({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  const savePwd = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await changePassword(profile.code, oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      setShowPwd(false);
      setMsg({ ok: true, text: 'تم تغيير الرقم السري' });
    } catch (err) {
      setMsg({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  const syncLabel: Record<string, string> = {
    local: 'غير متصل',
    loading: 'جاري تحميل بياناتك…',
    synced: 'بياناتك محفوظة في حسابك',
    saving: 'جاري الحفظ…',
    error: 'تعذر الحفظ — سنعيد المحاولة',
  };

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90]">كودك</div>
            <div dir="ltr" className="text-xl font-mono font-bold tracking-[0.25em]">
              {profile.code}
            </div>
          </div>
          <Btn
            tone="soft"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(profile.code);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {
                // ignore
              }
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'نُسخ' : 'نسخ'}
          </Btn>
        </div>
        <div className="text-[11px] text-[#5E584F] dark:text-[#A59D90]">
          {syncLabel[session.syncStatus]}
          {session.isAdmin && ' · حساب المشرفة'}
        </div>
      </Card>

      {!session.isAdmin && <Card><GoogleEmailLink /></Card>}

      <Card>
        <TextField label="الاسم" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <TextField
          label="ماذا أفعل الآن (يظهر لصديقاتك في ملفك)"
          value={nowStatus}
          onChange={(e) => setNowStatus(e.target.value)}
          maxLength={120}
          placeholder="مثال: أقرأ ورد سورة البقرة"
        />
        <Btn onClick={() => void save()} disabled={busy} className="w-full">
          حفظ
        </Btn>
      </Card>

      <div data-acc="code"><UserBarcodeCard code={profile.code} name={profile.name} isDark={isDark} /></div>

      <RecoveryContactCard />

      <Card>
        {!showPwd ? (
          <Btn tone="soft" className="w-full" onClick={() => setShowPwd(true)}>
            <KeyRound className="w-3.5 h-3.5" /> تغيير الرقم السري
          </Btn>
        ) : (
          <>
            <TextField label="الرقم السري الحالي" type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} autoComplete="current-password" />
            <TextField label="الرقم السري الجديد" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} autoComplete="new-password" />
            <div className="flex gap-2">
              <Btn onClick={() => void savePwd()} disabled={busy} className="flex-1">
                تغيير
              </Btn>
              <Btn tone="soft" onClick={() => setShowPwd(false)}>
                إلغاء
              </Btn>
            </div>
          </>
        )}
        {!confirmLogout ? (
          <Btn tone="danger" className="w-full" onClick={() => setConfirmLogout(true)}>
            <LogOut className="w-3.5 h-3.5" /> تسجيل الخروج
          </Btn>
        ) : (
          <div className="space-y-2" data-acc="logout">
            <Notice>
              سيُمسح نسخة بياناتك من هذا الجهاز، وتبقى محفوظة في حسابك وتعود عند دخولك بالكود والرقم السري.
            </Notice>
            <div className="flex gap-2">
              <Btn
                tone="danger"
                className="flex-1"
                onClick={async () => {
                  await session.flushNow().catch(() => undefined);
                  const uid = session.user?.uid;
                  await logout();
                  if (uid) setAside(uid);
                  onSignedOut();
                }}
              >
                خروج ومسح نسخة الجهاز
              </Btn>
              <Btn tone="soft" onClick={() => setConfirmLogout(false)}>
                إلغاء
              </Btn>
            </div>
          </div>
        )}
      </Card>

      {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────── friends

export const FriendsPanel: React.FC<{ onVisit: (uid: string) => void }> = ({ onVisit }) => {
  const session = useCloudSession();
  const profile = session.profile!;
  const [method, setMethod] = useState<'type' | 'image' | 'camera'>('type');
  const [codeInput, setCodeInput] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const add = async (raw: string) => {
    const parsed = decodeFriendPayload(raw);
    const code = parsed?.code || normalizeCode(raw);
    setBusy(true);
    setStatus(null);
    try {
      const rec = await addFriendByCode(profile, code);
      await session.refreshFriends();
      setCodeInput('');
      setStatus({ ok: true, text: `تمت إضافة ${rec.name}` });
    } catch (err) {
      setStatus({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  // Camera scanning
  useEffect(() => {
    if (method !== 'camera') return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus({ ok: false, text: 'الكاميرا غير متوفرة على هذا الجهاز' });
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) return;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const canvas = document.createElement('canvas');
        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          if (v && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const found = jsQR(img.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
              const parsed = found?.data ? decodeFriendPayload(found.data) : null;
              if (parsed) {
                setMethod('type');
                setCodeInput(parsed.code);
                setStatus({ ok: true, text: `تمت قراءة كود ${parsed.name} — اضغط «إضافة»` });
                return;
              }
            }
          }
          timer = window.setTimeout(loop, 300);
        };
        timer = window.setTimeout(loop, 300);
      } catch {
        if (!cancelled) setStatus({ ok: false, text: 'تعذر فتح الكاميرا' });
      }
    })();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [method]);

  return (
    <div className="space-y-3">
      <Card>
        <SectionTitle hint="بكتابة كوده، أو بصورة بطاقته (الباركود)، أو بالكاميرا.">إضافة صديق</SectionTitle>
        <Tabs<'type' | 'image' | 'camera'>
          value={method}
          onChange={(m) => {
            setMethod(m);
            setStatus(null);
          }}
          items={[
            { id: 'type', label: 'كتابة الكود', icon: <KeyRound className="w-3 h-3" /> },
            { id: 'image', label: 'صورة الكود', icon: <ImagePlus className="w-3 h-3" /> },
            { id: 'camera', label: 'كاميرا', icon: <Camera className="w-3 h-3" /> },
          ]}
        />
        {method === 'type' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void add(codeInput);
            }}
            className="flex gap-2"
          >
            <TextField
              ltr
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="K7M2Q9X"
              aria-label="كود الصديق"
              className="flex-1"
            />
            <Btn type="submit" disabled={busy || !codeInput.trim()}>
              <UserPlus className="w-3.5 h-3.5" /> إضافة
            </Btn>
          </form>
        )}
        {method === 'image' && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setBusy(true);
                setStatus(null);
                try {
                  const decoded = await decodeQrFromImageFile(file);
                  if (!decoded) {
                    setStatus({ ok: false, text: 'لم نجد باركودًا واضحًا في الصورة' });
                  } else {
                    await add(decoded.code);
                  }
                } finally {
                  setBusy(false);
                }
              }}
            />
            <Btn tone="soft" className="w-full py-3" disabled={busy} onClick={() => fileRef.current?.click()}>
              <ImagePlus className="w-4 h-4" /> {busy ? 'جاري القراءة…' : 'اختر صورة البطاقة من جهازك'}
            </Btn>
          </>
        )}
        {method === 'camera' && (
          <div className="rounded-xl overflow-hidden bg-[#141311]">
            <video ref={videoRef} className="w-full h-48 object-cover" muted playsInline />
          </div>
        )}
        {status && <Notice ok={status.ok}>{status.text}</Notice>}
      </Card>

      <div data-acc="friends" />
      <Card>
        <SectionTitle>
          <span className="inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5" /> من أضفتهم ({session.friends.length})
          </span>
        </SectionTitle>
        <p className="text-[11px] text-[#5E584F] dark:text-[#A59D90]">
          من تضيفه هنا يعتبر «من أصدقائك»: يرى ما تتيحه للأصدقاء.
        </p>
        {session.friends.length === 0 ? (
          <div className="text-xs text-center py-3 text-[#8A8378]">لم تضف أحدًا بعد</div>
        ) : (
          <div className="space-y-1.5">
            {session.friends.map((f) => (
              <div key={f.uid} className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F4EF] dark:bg-[#191816] px-3 py-2">
                <NameWithCode name={f.name} code={f.code} onClick={() => onVisit(f.uid)} />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onVisit(f.uid)}
                    aria-label={`زيارة ملف ${f.name}`}
                    data-tip="زيارة الملف"
                    className="p-1.5 rounded-lg hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeFriend(profile.uid, f.uid).catch(() => undefined);
                      await session.refreshFriends();
                    }}
                    aria-label={`حذف ${f.name}`}
                    data-tip="حذف"
                    className="p-1.5 rounded-lg hover:bg-[#F6ECEE] text-[#8E2F3C] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────── privacy

const PRIVACY_TABS = [['only_me', 'أنا فقط'], ['friends', 'المتابعون'], ['public', 'العامة']] as const;
const PLAN_KEYS: Array<[keyof PlanSharing, string]> = [['follow', 'المتابعة'], ['details', 'التفاصيل والمهام'], ['posts', 'المنشورات']];

/** ثلاثة تبويبات: أنا فقط · المتابعون · العامة (غير متاحة حاليًا). الأصل أن كل ما لم يُصرَّح به خاص. */
export const PrivacyPanel: React.FC<{
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
}> = ({ state, onUpdateState }) => {
  const [tab, setTab] = useState<'only_me' | 'friends'>('only_me');

  const setPlanSharing = (planId: string, key: keyof PlanSharing, v: PrivacyLevel) => {
    onUpdateState((prev) => ({
      ...prev,
      projects: (prev.projects || []).map((p) =>
        p.id === planId ? { ...p, sharing: { ...planSharingOf(p), [key]: v } } : p
      ),
    }));
  };

  const plans = state.projects || [];
  const chip = 'px-2.5 h-7 rounded-lg text-[11px] font-alexandria';

  return (
    <div className="space-y-3">
      <p className="text-center text-base font-alexandria font-bold text-[#146c3a] dark:text-[#4ADE80]">قريبًا</p>
      {/* لمى: الصلاحيات قريبًا — تظهر ولا تُستعمل بعد */}
      <div inert className="space-y-3 opacity-45 select-none">
      <div role="tablist" className="grid grid-cols-3 gap-1">
        {PRIVACY_TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} disabled={id === 'public'} onClick={() => id !== 'public' && setTab(id)}
            className={`min-h-10 rounded-lg text-[11px] font-semibold leading-4 cursor-pointer disabled:opacity-45 disabled:cursor-default ${tab === id ? 'bg-[#dff5e7] text-[#146c3a]' : 'bg-[#F3F3F3] dark:bg-[#24211D]'}`}>
            {label}
            {id === 'public' && <span className="block text-[9px] font-normal">غير متاحة حاليًا</span>}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-center text-[#5E584F] dark:text-[#A59D90]">
        {tab === 'only_me' ? 'كل ما لم يُصرَّح به خاص، ولا يظهر لأحد. والإحصائيات (مرقوم) خاصة دائمًا.' : 'المحدَّد بالأخضر فقط يظهر للمتابعين.'}
      </p>
      {plans.length === 0 ? (
        <div className="text-xs text-center py-3 text-[#8A8378]">لا توجد خطط بعد</div>
      ) : (
        plans.map((p) => {
          const sh = planSharingOf(p);
          const keys = tab === 'only_me' ? PLAN_KEYS.filter(([key]) => sh[key] === 'only_me') : PLAN_KEYS;
          if (!keys.length) return null;
          return (
            <div key={p.id} className="rounded-xl bg-[#F6F4EF] dark:bg-[#191816] p-2.5 space-y-2">
              <div className="text-xs font-alexandria font-bold truncate">{p.name}</div>
              <div className="flex flex-wrap gap-1">
                {keys.map(([key, label]) => tab === 'only_me' ? (
                  <span key={key} className={`${chip} flex items-center bg-white dark:bg-[#211F1B]`}>{label}</span>
                ) : (
                  <button key={key} type="button" aria-pressed={sh[key] === 'friends'} onClick={() => setPlanSharing(p.id, key, sh[key] === 'friends' ? 'only_me' : 'friends')}
                    className={`${chip} cursor-pointer ${sh[key] === 'friends' ? 'bg-[#dff5e7] text-[#146c3a] font-bold' : 'bg-white dark:bg-[#211F1B]'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          );
        })
      )}
      </div>
    </div>
  );
};
