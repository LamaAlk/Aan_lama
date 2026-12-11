/**
 * Welcome (shown whenever nobody is signed in) — Lama's frame (welcome-frame-2, 1986 × 1404) with live
 * controls placed on its drawn fields:
 *   Right, top:    sign in with code + password, or with a linked / new Gmail.
 *   Right, bottom: create an account (name, password twice, optional Gmail, then generate the code).
 *   Left:          the Raqim logo, the three parts (tap = explore without an account), the dedication.
 *   Top marks:     explore that part without an account; the dash = explore.
 *   Pills:         page 1 of 6 — the three intro pages and the two user-guide pages follow (WelcomeTour).
 */
import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  CloudError, MIN_PASSWORD_LENGTH, linkGoogleEmail, loadResetTicket, loginAsAdmin, loginWithCode, loginWithGoogleEmail, reserveCodeAccount,
} from '../../cloud/cloud';
import { markNextAccountFresh, useCloudSession } from '../../cloud/CloudSession';
import { generateRandomUserCode, normalizeCode } from '../../utils/userCodeAuth';
import { ForgotPasswordPanel } from './AccountModal';
import frameUrl from '../../assets/brand/welcome-frame-2.webp';
import { FRAME_H, FRAME_W, GREEN, Pills, TOP_MARKS, WelcomeTour, box } from './WelcomeTour';

const CONTACT_EMAIL = 'Qurankpis@gmail.com';
export const NEW_GOOGLE_ACCOUNT_KEY = 'RAQIM_NEW_GOOGLE_ACCOUNT_V1';
export const DEDICATION =
  'هذا المشروع صدقةٌ جارية لي ولوالديّ ووالديهما، ولكم ولوالديكم ولكل من ساهم في نشره واستخدامه بالخير، اللهم اجعله شاهداً لنا خالصاً لوجهك الكريم، وتقبّله منّا، واجعل لنا ولوالدينا ومن نحب نصيباً من كل خيره.';

const errText = (err: unknown) => (err instanceof CloudError ? err.message : 'حدث خطأ غير متوقع، حاول مرة أخرى.');
type Page = 'library' | 'sahifa' | 'stats';
const isGmail = (v: string) => /^[^\s@]+@(gmail|googlemail)\.com$/i.test(v.trim());

const CARD_W = `min(96vw, calc((100dvh - 56px) * ${FRAME_W / FRAME_H}))`;

export const WelcomeGate: React.FC<{ deviceHasData?: boolean }> = ({ deviceHasData }) => {
  const session = useCloudSession();

  // ── sign in ──
  const [loginMode, setLoginMode] = useState<'code' | 'admin' | 'forgot'>(() => (loadResetTicket() ? 'forgot' : 'code'));
  const [code, setCode] = useState('');
  const [adminName, setAdminName] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // ── create ──
  const [name, setName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPassword2, setNewPassword2] = useState('');
  const [gmail, setGmail] = useState('');
  const [offeredCode, setOfferedCode] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [reservedCode, setReservedCode] = useState<string | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);

  // ── the pages after the welcome card ──
  const [tour, setTour] = useState<number | null>(null);
  const [tip, setTip] = useState(false);
  const [newGoogleCode, setNewGoogleCode] = useState<string | null>(null);
  const pendingPage = React.useRef<Page | undefined>(undefined);

  // a brand-new Gmail account arrives back from Google: show its code and the tour
  useEffect(() => {
    if (!session.user || !session.profile) return;
    try {
      const flag = localStorage.getItem(NEW_GOOGLE_ACCOUNT_KEY);
      if (flag && flag === session.user.uid) {
        localStorage.removeItem(NEW_GOOGLE_ACCOUNT_KEY);
        setNewGoogleCode(session.profile.code);
        setTour(2);
      }
    } catch { /* storage blocked */ }
  }, [session.user, session.profile]);
  // «دليل الاستخدام» in the app settings opens the tour again
  useEffect(() => {
    const open = () => setTour(2);
    window.addEventListener('raqim:open-tour', open);
    return () => window.removeEventListener('raqim:open-tour', open);
  }, []);

  const signedIn = !!session.user || session.guest;
  const closeTour = () => {
    setTour(null);
    if (signedIn) setTip(true);
  };

  const card = (content: React.ReactNode) => (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="الدخول إلى آن" className="fixed inset-0 z-[80] overflow-y-auto bg-[#1A1917]/[0.12] dark:bg-black/40">
      <div className="flex min-h-full flex-col items-center justify-center px-2 py-3">
        <div className="relative select-none" style={{ width: CARD_W, aspectRatio: `${FRAME_W} / ${FRAME_H}`, containerType: 'inline-size' }}>{content}</div>
        <div className="flex items-center justify-between gap-2 pt-1.5" style={{ width: CARD_W }}>
          {!signedIn && <button type="button" dir="ltr" onClick={() => { setLoginMode(loginMode === 'admin' ? 'code' : 'admin'); setLoginError(null); setTour(null); }}
            className="cursor-pointer px-3 text-[11px] text-[#3F3A33] hover:underline dark:text-[#D9D4CA]">
            {loginMode === 'admin' ? 'Sign in with a code' : 'Sign in as admin'}</button>}
          {deviceHasData && !signedIn && <p className="px-3 text-[11px] text-[#7A3A12] dark:text-[#E2B985]">على هذا الجهاز بيانات سابقة. إذا كانت لك فادخل بحسابك لتُحفظ فيه.</p>}
        </div>
      </div>
    </div>
  );

  if (tip) return <div dir="rtl" role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-white p-6 text-black">
    <h2 className="text-2xl font-bold">نصيحة</h2>
    <p className="my-5 text-center">ضع آن على الشاشة الرئيسية حتى لا تواجه مشاكل في وضع ملء الشاشة.</p>
    <button type="button" className="rounded bg-[#1E5A2A] p-3 text-white" onClick={() => { setTip(false); if (pendingPage.current) window.dispatchEvent(new CustomEvent('raqim:go', { detail: pendingPage.current })); }}>متابعة إلى آن</button>
  </div>;

  if (tour !== null && tour >= 2) {
    const banner = newGoogleCode ? <div className="rounded-2xl bg-white text-right" style={{ padding: '1.2cqw 1.6cqw' }}>
      <p className="font-bold" style={{ fontSize: '1.3cqw', color: GREEN }}>حسابك جاهز، وهذا كودك:</p>
      <p dir="ltr" className="font-mono font-bold" style={{ fontSize: '2cqw', letterSpacing: '.3em', color: GREEN }}>{newGoogleCode}</p>
      <p className="text-[#7A3A12]" style={{ fontSize: '1.05cqw' }}>تدخلين ببريد Gmail، والكود يعرّف بك عند صديقاتك.</p>
    </div> : undefined;
    return card(<WelcomeTour page={tour} onPage={(p) => setTour(p === 1 && signedIn ? 2 : p === 1 ? null : p)} onClose={closeTour} banner={tour === 2 ? banner : undefined} />);
  }

  if (!session.configured || !session.authReady || session.user || session.guest) return null;

  const explore = (page?: Page) => {
    pendingPage.current = page;
    session.setGuest(true);
    setTour(2);
  };

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      if (loginMode === 'admin') {
        await loginAsAdmin(adminName, password);
        await session.refreshProfile();
      } else {
        await loginWithCode(code, password);
      }
      setTour(2);
      setPassword('');
    } catch (err) {
      setTour(null);
      setLoginError(errText(err));
    } finally {
      setLoginBusy(false);
    }
  };

  const signInGmail = async () => {
    setLoginError(null);
    setLoginBusy(true);
    try { await loginWithGoogleEmail(); } // leaves for Google and comes back signed in
    catch (err) { setLoginError(errText(err) || 'تعذّر الدخول بـ Gmail.'); setLoginBusy(false); }
  };

  const createAccount = async () => {
    setCreateError(null);
    if (name.trim().length < 2) return setCreateError('اكتب اسمك (حرفان على الأقل).');
    if (newPassword.length < MIN_PASSWORD_LENGTH) return setCreateError(`الرقم السري ${MIN_PASSWORD_LENGTH} خانات على الأقل.`);
    if (newPassword !== newPassword2) return setCreateError('الرقمان السريان غير متطابقين.');
    if (gmail.trim() && !isGmail(gmail)) return setCreateError('اكتب بريد Gmail صحيحًا، أو اتركه فارغًا.');
    if (!offeredCode) return setCreateError('انقر لتوليد الكود أولًا.');
    setCreateBusy(true);
    try {
      markNextAccountFresh(); // a newcomer starts clean (plus the basic plans and the public library)
      const prof = await reserveCodeAccount({ name, password: newPassword, preferredCode: offeredCode });
      setReservedCode(prof.code);
      await session.refreshProfile();
    } catch (err) {
      setCreateError(errText(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const copyEmail = () => {
    const done = () => { setEmailCopied(true); window.setTimeout(() => setEmailCopied(false), 1800); };
    navigator.clipboard?.writeText(CONTACT_EMAIL).then(done, () => undefined);
  };

  const field = 'absolute rounded-full border-0 focus:outline-none focus:ring-2 focus:ring-[#1E5A2A]/40';
  const loginField = `${field} bg-[#F7F7F7] text-[#1A1917] placeholder:text-[#9a9a9a] text-center`;
  const createField = `${field} bg-white text-[#1A1917] placeholder:text-[#1E5A2A] text-right`;
  const txt = (size = 1.3) => ({ fontSize: `${size}cqw`, paddingInline: '2.4cqw' }) as React.CSSProperties;

  return card(<>
    <img src={frameUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" style={{ filter: 'drop-shadow(0 18px 40px rgba(0,0,0,0.25))' }} />

    {/* top marks and dash: explore without an account */}
    {TOP_MARKS.map((m) => <button key={m.id} type="button" onClick={() => explore(m.id)} aria-label={`استكشاف ${m.label} بدون حساب`} title={m.label}
      className="absolute cursor-pointer rounded-md hover:bg-[#1E5A2A]/10" style={box(...m.box)} />)}
    <button type="button" onClick={() => explore()} aria-label="الاستكشاف بدون حساب" title="الاستكشاف بدون حساب" className="absolute cursor-pointer rounded-md hover:bg-black/5" style={box(1862, 36, 1916, 88)} />
    {/* the three parts on the left */}
    {([['sahifa', 'مسطور', [215, 505, 300, 630]], ['stats', 'مرقوم', [430, 515, 530, 625]], ['library', 'محفوظ', [655, 530, 750, 635]]] as const).map(([id, label, b]) =>
      <button key={id} type="button" onClick={() => explore(id)} aria-label={`استكشاف ${label} بدون حساب`} title={label} className="absolute cursor-pointer rounded-xl hover:bg-black/5" style={box(b[0], b[1], b[2], b[3])} />)}

    {/* ───── sign in ───── */}
    {loginMode === 'forgot' ? (
      <div className="absolute overflow-y-auto rounded-3xl bg-[#F2F2F2] text-[#1A1917]" style={{ ...box(1180, 230, 1840, 720), fontSize: '1.1cqw' }}>
        <ForgotPasswordPanel initialCode={code} onDone={() => setLoginMode('code')} />
        <button type="button" onClick={() => setLoginMode('code')} className="mt-2 cursor-pointer text-[#8A8378] hover:underline" style={{ fontSize: '1cqw' }}>رجوع لتسجيل الدخول</button>
      </div>
    ) : (
      <form onSubmit={submitLogin}>
        {loginMode === 'admin'
          ? <input dir="ltr" value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="admin" autoComplete="username" aria-label="اسم دخول المشرفة"
            className={loginField} style={{ ...box(1190, 246, 1828, 320), ...txt() }} />
          : <input value={code} onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 7))} placeholder="أدخل الكود الخاص بك" autoComplete="username" aria-label="الكود"
            className={`${loginField} tracking-[0.25em] placeholder:tracking-normal`} style={{ ...box(1190, 246, 1828, 320), ...txt() }} />}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="ادخل الرقم السري" autoComplete="current-password" aria-label="الرقم السري"
          className={loginField} style={{ ...box(1190, 350, 1828, 426), ...txt() }} />
        {/* the drawn buttons stay visible; these sit on them */}
        <button type="submit" disabled={loginBusy} aria-label="تسجيل الدخول" className="absolute cursor-pointer rounded-full hover:bg-white/10 disabled:opacity-60" style={box(1486, 458, 1823, 514)}>
          {loginBusy && <span className="absolute inset-0 grid place-items-center rounded-full font-alexandria font-semibold text-white" style={{ background: GREEN, fontSize: '1.3cqw' }}>لحظة…</span>}
        </button>
        {loginMode !== 'admin' && <button type="button" disabled={loginBusy} onClick={() => void signInGmail()} aria-label="الدخول أو الاشتراك بواسطة Gmail"
          title="يدخل بحسابك المرتبط، أو ينشئ حسابًا جديدًا بكود" className="absolute cursor-pointer rounded-full hover:bg-[#1E5A2A]/10 disabled:opacity-60" style={box(1188, 458, 1486, 514)} />}
        <div className="absolute flex items-start justify-between text-right" style={{ ...box(1196, 524, 1828, 640), gap: '1cqw' }}>
          <button type="button" onClick={() => { setLoginMode('forgot'); setLoginError(null); }} className="cursor-pointer text-[#8A8378] hover:underline" style={{ fontSize: '1.05cqw' }}>نسيت الرقم السري؟</button>
          {loginError && <p className="text-[#8E2F3C]" style={{ fontSize: '1.05cqw' }} role="alert">{loginError}</p>}
        </div>
      </form>
    )}

    {/* ───── create an account ───── */}
    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="الأسم" aria-label="الاسم" className={createField} style={{ ...box(1165, 819, 1830, 883), ...txt(1.25) }} />
    <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="ادخل الرقم السري" autoComplete="new-password" aria-label="الرقم السري الجديد"
      className={createField} style={{ ...box(1165, 894, 1830, 955), ...txt(1.25) }} />
    <input type="password" value={newPassword2} onChange={(e) => setNewPassword2(e.target.value)} placeholder="تأكيد الرقم السري" autoComplete="new-password" aria-label="تأكيد الرقم السري"
      className={createField} style={{ ...box(1165, 972, 1830, 1035), ...txt(1.25) }} />
    <input type="email" dir="auto" value={gmail} onChange={(e) => setGmail(e.target.value)} placeholder="Email" autoComplete="email" aria-label="بريد Gmail (اختياري)"
      className={createField} style={{ ...box(1164, 1055, 1830, 1117), ...txt(1.25) }} />
    {offeredCode ? (
      <div className="absolute flex items-center justify-between rounded-full bg-white" style={{ ...box(1170, 1132, 1834, 1194), paddingInline: '0.6cqw 2cqw', color: GREEN }}>
        <span dir="ltr" className="font-mono font-bold" style={{ fontSize: '1.6cqw', letterSpacing: '0.35em' }}>{offeredCode}</span>
        <span className="flex items-center" style={{ gap: '0.6cqw' }}>
          <button type="button" onClick={() => setOfferedCode(generateRandomUserCode())} aria-label="توليد كود آخر" title="كود آخر"
            className="flex cursor-pointer items-center justify-center rounded-full hover:bg-black/5" style={{ width: '2.6cqw', height: '2.6cqw' }}>
            <RefreshCw style={{ width: '1.3cqw', height: '1.3cqw' }} /></button>
          <button type="button" onClick={() => void createAccount()} disabled={createBusy} className="cursor-pointer rounded-full font-alexandria font-semibold text-white hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: GREEN, fontSize: '1.05cqw', height: '2.5cqw', paddingInline: '1.4cqw' }}>{createBusy ? 'لحظة…' : 'أنشئ الحساب'}</button>
        </span>
      </div>
    ) : <button type="button" onClick={() => setOfferedCode(generateRandomUserCode())} aria-label="أنقر لتوليد الكود" className="absolute cursor-pointer rounded-full hover:bg-[#1E5A2A]/[0.05]" style={box(1170, 1132, 1834, 1194)} />}
    {createError && <p role="alert" className="absolute text-right text-[#8E2F3C]" style={{ ...box(1170, 1200, 1834, 1240), fontSize: '1.05cqw' }}>{createError}</p>}

    {reservedCode && <div className="absolute flex flex-col justify-center rounded-3xl bg-[#F2F2F2] text-right" style={{ ...box(1150, 730, 1850, 1250), gap: '1.1cqw', padding: '0 1cqw' }}>
      <p className="font-alexandria font-semibold text-[#1A1917]" style={{ fontSize: '1.4cqw' }}>تم إنشاء حسابك، وهذا كودك:</p>
      <div dir="ltr" className="flex items-center justify-center rounded-full bg-white font-mono font-bold" style={{ height: '4cqw', fontSize: '2.2cqw', letterSpacing: '0.35em', color: GREEN }}>{reservedCode}</div>
      <p className="text-[#7A3A12]" style={{ fontSize: '1.05cqw' }}>احفظ الكود والرقم السري. لا توجد وسيلة استرجاع إلا بإضافة «مرجع استرجاع» من حسابك، أو بربط بريد Gmail.</p>
      <div className="flex flex-wrap items-center" style={{ gap: '0.8cqw' }}>
        {gmail.trim() && <button type="button" onClick={() => void linkGoogleEmail(gmail.trim()).catch((err) => setCreateError(errText(err)))}
          className="cursor-pointer rounded-full border bg-white font-semibold" style={{ fontSize: '1.05cqw', padding: '0.6cqw 1.4cqw', color: GREEN, borderColor: GREEN }}>ربط {gmail.trim()}</button>}
        <button type="button" onClick={() => setTour(2)} className="cursor-pointer rounded-full font-semibold text-white" style={{ fontSize: '1.05cqw', padding: '0.6cqw 1.4cqw', background: GREEN }}>متابعة</button>
      </div>
    </div>}

    {/* the dedication's e-mail: tap to copy */}
    <button type="button" onClick={copyEmail} aria-label={`نسخ البريد ${CONTACT_EMAIL}`} title="انقر للنسخ" className="absolute cursor-copy rounded hover:bg-black/5" style={box(1505, 1330, 1838, 1362)}>
      {emailCopied && <span className="absolute right-full top-1/2 mr-2 -translate-y-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-white" style={{ fontSize: '0.9cqw', background: GREEN }}>تم النسخ ✓</span>}
    </button>

    <Pills page={1} onPage={(p) => { if (p > 1) setTour(p); }} />
  </>);
};
