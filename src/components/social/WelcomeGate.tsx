/**
 * The first thing آن shows to someone not signed in: Lama's black screen (aan-black, 1512 × 2268)
 * with live controls on its drawn fields — code, password, «الدخول بواسطة Gmail», «أنشئ حساب»;
 * the marks at the top and the strip's names (مرقوم · مسطور · محفوظ) explore without an account.
 * After signing in, her three introduction pages follow (AanTour): the map, ذكر Flow, كليم.
 */
import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  CloudError, MIN_PASSWORD_LENGTH, linkGoogleEmail, loadResetTicket, loginAsAdmin, loginWithCode, loginWithGoogleEmail, reserveCodeAccount,
} from '../../cloud/cloud';
import { markNextAccountFresh, useCloudSession } from '../../cloud/CloudSession';
import { generateRandomUserCode, normalizeCode } from '../../utils/userCodeAuth';
import { ForgotPasswordPanel } from './AccountModal';
import blackUrl from '../../assets/brand/aan-black.webp';
import { AanPills, AanStage, AanTour, abox } from './AanTour';

const GREEN = '#1E5A2A';

const CONTACT_EMAIL = 'Qurankpis@gmail.com';
export const NEW_GOOGLE_ACCOUNT_KEY = 'RAQIM_NEW_GOOGLE_ACCOUNT_V1';
export const DEDICATION =
  'هذا المشروع صدقةٌ جارية لي ولوالديّ ووالديهما، ولكم ولوالديكم ولكل من ساهم في نشره واستخدامه بالخير، اللهم اجعله شاهداً لنا خالصاً لوجهك الكريم، وتقبّله منّا، واجعل لنا ولوالدينا ومن نحب نصيباً من كل خيره.';

const errText = (err: unknown) => (err instanceof CloudError ? err.message : 'حدث خطأ غير متوقع، حاول مرة أخرى.');
type Page = 'library' | 'sahifa' | 'stats';
const isGmail = (v: string) => /^[^\s@]+@(gmail|googlemail)\.com$/i.test(v.trim());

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
  const [creating, setCreating] = useState(false);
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

  if (tip) return <div dir="rtl" role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-white p-6 text-black">
    <h2 className="text-2xl font-bold">نصيحة</h2>
    <p className="my-5 text-center">ضع آن على الشاشة الرئيسية حتى لا تواجه مشاكل في وضع ملء الشاشة.</p>
    <button type="button" className="rounded bg-[#1E5A2A] p-3 text-white" onClick={() => { setTip(false); if (pendingPage.current) window.dispatchEvent(new CustomEvent('raqim:go', { detail: pendingPage.current })); }}>متابعة إلى آن</button>
  </div>;

  if (tour !== null && tour >= 2) {
    return <>
      <AanTour page={tour} onPage={(p) => setTour(p === 1 && signedIn ? 2 : p === 1 ? null : p)} onClose={closeTour} />
      {newGoogleCode && tour === 2 && <div dir="rtl" className="fixed left-1/2 top-3 z-[85] -translate-x-1/2 rounded-2xl bg-white px-5 py-3 text-right shadow-xl">
        <p className="font-bold" style={{ color: GREEN }}>حسابك جاهز، وهذا كودك:</p>
        <p dir="ltr" className="font-mono text-xl font-bold tracking-[.3em]" style={{ color: GREEN }}>{newGoogleCode}</p>
        <p className="text-xs text-[#7A3A12]">تدخلين ببريد Gmail، والكود يعرّف بك عند صديقاتك.</p>
      </div>}
    </>;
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

  const fs = (size: number) => ({ fontSize: `${size}cqw` }) as React.CSSProperties;
  const darkField = 'absolute rounded-full border-0 bg-[#262626] text-center text-[#EDEDED] placeholder:text-[#A6A6A6] focus:outline-none focus:ring-2 focus:ring-white/25';
  const panelField = 'w-full rounded-full border-0 bg-[#262626] px-[3cqw] text-right text-[#EDEDED] placeholder:text-[#8f8f8f] focus:outline-none focus:ring-2 focus:ring-white/25';

  return <AanStage bg="#171717" label="الدخول إلى آن">
    <img src={blackUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />

    {/* the marks at the top: explore that part without an account; آن's mark: explore */}
    {([['sahifa', 'مسطور', [1105, 60, 1165, 155]], ['stats', 'مرقوم', [1200, 60, 1265, 155]], ['library', 'محفوظ', [1295, 60, 1365, 155]]] as const).map(([id, label, b]) =>
      <button key={id} type="button" onClick={() => explore(id)} aria-label={`استكشاف ${label} بدون حساب`} title={label} className="absolute cursor-pointer rounded-md hover:bg-white/10" style={abox(b[0], b[1], b[2], b[3])} />)}
    <button type="button" onClick={() => explore()} aria-label="الاستكشاف بدون حساب" title="الاستكشاف بدون حساب" className="absolute cursor-pointer rounded-md hover:bg-white/10" style={abox(1385, 60, 1450, 155)} />
    {/* the strip's names */}
    {([['stats', 'مرقوم', [1010, 1785, 1200, 1852]], ['sahifa', 'مسطور', [690, 1785, 1000, 1852]], ['library', 'محفوظ', [330, 1785, 570, 1852]]] as const).map(([id, label, b]) =>
      <button key={'s' + id} type="button" onClick={() => explore(id)} aria-label={`استكشاف ${label} بدون حساب`} title={label} className="absolute cursor-pointer rounded-lg hover:bg-white/10" style={abox(b[0], b[1], b[2], b[3])} />)}

    {/* ───── sign in ───── */}
    {loginMode === 'forgot' ? (
      <div className="absolute overflow-y-auto rounded-3xl bg-[#F2F2F2] p-[2cqw] text-[#1A1917]" style={{ ...abox(420, 330, 1095, 900), ...fs(2.1) }}>
        <ForgotPasswordPanel initialCode={code} onDone={() => setLoginMode('code')} />
        <button type="button" onClick={() => setLoginMode('code')} className="mt-2 cursor-pointer text-[#8A8378] hover:underline">رجوع لتسجيل الدخول</button>
      </div>
    ) : !creating && (
      <form onSubmit={submitLogin}>
        {loginMode === 'admin'
          ? <input dir="ltr" value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="admin" autoComplete="username" aria-label="اسم دخول المشرفة"
            className={darkField} style={{ ...abox(494, 449, 1014, 516), ...fs(2.3) }} />
          : <input value={code} onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 7))} placeholder="أدخل الكود الخاص بك" autoComplete="username" aria-label="الكود"
            className={`${darkField} tracking-[0.25em] placeholder:tracking-normal`} style={{ ...abox(494, 449, 1014, 516), ...fs(2.3) }} />}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="ادخل الرقم السري" autoComplete="current-password" aria-label="الرقم السري"
          className={darkField} style={{ ...abox(499, 551, 1020, 619), ...fs(2.3) }} />
        <button type="submit" disabled={loginBusy || !password || (loginMode === 'admin' ? !adminName : !code)} aria-label="تسجيل الدخول" title="دخول"
          className="absolute grid cursor-pointer place-items-center rounded-full bg-white text-[#171717] transition-opacity disabled:pointer-events-none disabled:opacity-0"
          style={{ ...abox(510, 560, 560, 610), ...fs(2.2) }}>{loginBusy ? '…' : '←'}</button>
        {loginMode !== 'admin' && <>
          <button type="button" disabled={loginBusy} onClick={() => void signInGmail()} aria-label="الدخول أو الاشتراك بواسطة Gmail"
            title="يدخل بحسابك المرتبط، أو ينشئ حسابًا جديدًا بكود" className="absolute cursor-pointer rounded-md hover:bg-white/10 disabled:opacity-60" style={abox(735, 660, 990, 705)} />
          <button type="button" onClick={() => { setCreating(true); setCreateError(null); if (!offeredCode) setOfferedCode(generateRandomUserCode()); }} aria-label="أنشئ حساب"
            className="absolute cursor-pointer rounded-md hover:bg-white/10" style={abox(522, 660, 672, 705)} />
        </>}
        <div className="absolute flex flex-col items-center text-center" style={{ ...abox(470, 722, 1045, 830), gap: '.8cqw' }}>
          <button type="button" onClick={() => { setLoginMode('forgot'); setLoginError(null); }} className="cursor-pointer text-[#8a8a8a] hover:underline" style={fs(1.7)}>نسيت الرقم السري؟</button>
          {loginError && <p className="text-[#F08A8A]" style={fs(1.8)} role="alert">{loginError}</p>}
        </div>
      </form>
    )}

    {/* ───── create an account ───── */}
    {creating && loginMode !== 'forgot' && <div className="absolute flex flex-col rounded-[3cqw] bg-[#1d1d1d] text-right text-[#EDEDED]" style={{ ...abox(440, 330, 1075, 905), gap: '1.3cqw', padding: '2.2cqw 2.6cqw', ...fs(2.1) }}>
      {reservedCode ? <>
        <p className="font-semibold" style={fs(2.4)}>تم إنشاء حسابك، وهذا كودك:</p>
        <div dir="ltr" className="flex items-center justify-center rounded-full bg-white font-mono font-bold" style={{ height: '6cqw', ...fs(3.4), letterSpacing: '0.35em', color: GREEN }}>{reservedCode}</div>
        <p className="text-[#E2B985]" style={fs(1.75)}>احفظ الكود والرقم السري. لا توجد وسيلة استرجاع إلا بإضافة «مرجع استرجاع» من حسابك، أو بربط بريد Gmail.</p>
        <div className="flex flex-wrap items-center" style={{ gap: '1.2cqw' }}>
          {gmail.trim() && <button type="button" onClick={() => void linkGoogleEmail(gmail.trim()).catch((err) => setCreateError(errText(err)))}
            className="cursor-pointer rounded-full border border-white/40 px-[2.2cqw] py-[1cqw]">ربط {gmail.trim()}</button>}
          <button type="button" onClick={() => setTour(2)} className="cursor-pointer rounded-full bg-white px-[2.6cqw] py-[1cqw] font-semibold text-[#171717]">متابعة</button>
        </div>
      </> : <>
        <p className="font-semibold text-[#A6A6A6]" style={fs(2.2)}>أنشئ حساب</p>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="الاسم" aria-label="الاسم" className={panelField} style={{ height: '6cqw' }} />
        <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="الرقم السري" autoComplete="new-password" aria-label="الرقم السري الجديد" className={panelField} style={{ height: '6cqw' }} />
        <input type="password" value={newPassword2} onChange={(e) => setNewPassword2(e.target.value)} placeholder="تأكيد الرقم السري" autoComplete="new-password" aria-label="تأكيد الرقم السري" className={panelField} style={{ height: '6cqw' }} />
        <input type="email" dir="auto" value={gmail} onChange={(e) => setGmail(e.target.value)} placeholder="Gmail (اختياري)" autoComplete="email" aria-label="بريد Gmail (اختياري)" className={panelField} style={{ height: '6cqw' }} />
        <div className="flex items-center justify-between rounded-full bg-white" style={{ height: '6cqw', paddingInline: '1cqw 3cqw', color: GREEN }}>
          <span dir="ltr" className="font-mono font-bold" style={{ ...fs(2.6), letterSpacing: '0.35em' }}>{offeredCode}</span>
          <span className="flex items-center" style={{ gap: '1cqw' }}>
            <button type="button" onClick={() => setOfferedCode(generateRandomUserCode())} aria-label="توليد كود آخر" title="كود آخر"
              className="flex cursor-pointer items-center justify-center rounded-full hover:bg-black/5" style={{ width: '4.4cqw', height: '4.4cqw' }}>
              <RefreshCw style={{ width: '2.2cqw', height: '2.2cqw' }} /></button>
            <button type="button" onClick={() => void createAccount()} disabled={createBusy} className="cursor-pointer rounded-full font-semibold text-white hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: GREEN, ...fs(1.8), height: '4.4cqw', paddingInline: '2.4cqw' }}>{createBusy ? 'لحظة…' : 'أنشئ الحساب'}</button>
          </span>
        </div>
        {createError && <p role="alert" className="text-[#F08A8A]" style={fs(1.8)}>{createError}</p>}
        <button type="button" onClick={() => setCreating(false)} className="mt-auto cursor-pointer self-start text-[#8a8a8a] hover:underline" style={fs(1.8)}>رجوع لتسجيل الدخول</button>
      </>}
    </div>}

    {/* the dedication's e-mail: tap to copy */}
    <button type="button" onClick={copyEmail} aria-label={`نسخ البريد ${CONTACT_EMAIL}`} title="انقر للنسخ" className="absolute cursor-copy rounded hover:bg-white/5" style={abox(540, 2135, 985, 2182)}>
      {emailCopied && <span className="absolute right-full top-1/2 mr-2 -translate-y-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-white" style={{ ...fs(1.5), background: GREEN }}>تم النسخ ✓</span>}
    </button>

    {/* below the picture's text: admin sign-in, and a note when this device already has data */}
    <div className="absolute flex items-center justify-between" style={{ ...abox(60, 2200, 1452, 2250) }}>
      <button type="button" dir="ltr" onClick={() => { setLoginMode(loginMode === 'admin' ? 'code' : 'admin'); setCreating(false); setLoginError(null); }}
        className="cursor-pointer text-[#5c5c5c] hover:text-[#a6a6a6] hover:underline" style={fs(1.4)}>{loginMode === 'admin' ? 'Sign in with a code' : 'Sign in as admin'}</button>
      {deviceHasData && <p className="text-[#E2B985]" style={fs(1.4)}>على هذا الجهاز بيانات سابقة. إذا كانت لك فادخل بحسابك لتُحفظ فيه.</p>}
    </div>

    <AanPills onPage={(p) => { if (p > 1) setTour(p); }} />
  </AanStage>;
};
