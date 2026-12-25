/**
 * The first thing آن shows to someone not signed in: Lama's light screen (aan-login, 1512 × 2268)
 * with live controls on its drawn fields — code, password, «الدخول بواسطة Gmail», «أنشئ حساب»;
 * the marks at the top and the strip's names (مرقوم · محفوظ) explore without an account.
 * After signing in, her three introduction pages follow (AanSlides): the map, ذكر Flow, كليم.
 */
import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  CloudError, MIN_PASSWORD_LENGTH, linkGoogleEmail, loadResetTicket, loginAsAdmin, loginWithCode, loginWithGoogleEmail, reserveCodeAccount,
} from '../../cloud/cloud';
import { markNextAccountFresh, useCloudSession } from '../../cloud/CloudSession';
import { generateRandomUserCode, normalizeCode } from '../../utils/userCodeAuth';
import { ForgotPasswordPanel } from './AccountModal';
import loginUrl from '../../assets/brand/aan-login.webp';
import { AAN_LAST_PAGE, AanPills, AanSlides, AanStage, abox, preloadTour } from './AanTour';

const GREEN = '#1E5A2A';

export const NEW_GOOGLE_ACCOUNT_KEY = 'RAQIM_NEW_GOOGLE_ACCOUNT_V1';
export const DEDICATION =
  'هذا المشروع صدقةٌ جارية لي ولوالديّ ووالديهما، ولكم ولوالديكم ولكل من ساهم في نشره واستخدامه بالخير، اللهم اجعله شاهداً لنا خالصاً لوجهك الكريم، وتقبّله منّا، واجعل لنا ولوالدينا ومن نحب نصيباً من كل خيره.';

const errText = (err: unknown) => (err instanceof CloudError ? err.message : 'حدث خطأ غير متوقع، حاول مرة أخرى.');
type Page = 'library' | 'stats';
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
  const [offeredCode, setOfferedCode] = useState<string | null>(() => generateRandomUserCode());
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // Lama (Dec 2026): «أنشئ حساب» is the first page; signing in is one tap away
  const [creating, setCreating] = useState(true);
  const [reservedCode, setReservedCode] = useState<string | null>(null);

  // ── the pages after the welcome card ──
  const [tour, setTour] = useState<number | null>(null);
  const [tip, setTip] = useState(false);
  // «استكشاف»: the cards turn by themselves, two seconds each, then back to this page
  const [turning, setTurning] = useState(false);
  useEffect(() => { void preloadTour(); }, []);
  useEffect(() => {
    if (!turning || tour === null) return;
    const t = window.setTimeout(() => {
      if (tour >= AAN_LAST_PAGE) { setTurning(false); setTour(null); } else setTour(tour + 1);
    }, 2000);
    return () => window.clearTimeout(t);
  }, [turning, tour]);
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
    setTurning(false);
    setTour(null);
    if (signedIn) setTip(true);
  };

  if (tip) return <div dir="rtl" role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-white p-6 text-black">
    <h2 className="text-2xl font-bold">نصيحة</h2>
    <p className="my-5 text-center">ضع آن على الشاشة الرئيسية حتى لا تواجه مشاكل في وضع ملء الشاشة.</p>
    <button type="button" className="rounded bg-[#1E5A2A] p-3 text-white" onClick={() => { setTip(false); if (pendingPage.current) window.dispatchEvent(new CustomEvent('raqim:go', { detail: pendingPage.current })); }}>متابعة إلى آن</button>
  </div>;

  // a new account stays on this page until its code has been shown
  const showLogin = session.configured && session.authReady && !session.guest && (!session.user || !!reservedCode);
  if (tour === null && !showLogin) return null;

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

  const fs = (size: number) => ({ fontSize: `${size}cqw` }) as React.CSSProperties;
  // الحقول شفافة فوق ما رسمته لمى؛ النص يقف قبل الرمز
  const field = 'absolute border-0 bg-transparent text-center text-[#1A1917] focus:outline-none';
  const panelField = 'w-full rounded-full border-0 bg-white px-[3cqw] text-right text-[#1A1917] placeholder:text-[#8f8f8f] focus:outline-none focus:ring-2 focus:ring-black/10';

  const login = <AanStage bg="#F2F2F2" label="الدخول إلى آن">
    <img src={loginUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />

    {/* the marks at the top and «آن»: explore without an account */}
    {([['stats', 'مرقوم', [1200, 60, 1270, 145]], ['library', 'محفوظ', [1295, 60, 1370, 145]]] as const).map(([id, label, b]) =>
      <button key={id} type="button" onClick={() => explore(id)} aria-label={`استكشاف ${label} بدون حساب`} title={label} className="absolute cursor-pointer rounded-md hover:bg-black/5" style={abox(b[0], b[1], b[2], b[3])} />)}
    <button type="button" onClick={() => explore()} aria-label="الاستكشاف بدون حساب" title="الاستكشاف بدون حساب" className="absolute cursor-pointer rounded-md hover:bg-black/5" style={abox(270, 450, 418, 662)} />
    {/* the strip's names */}
    {([['stats', 'مرقوم', [1000, 710, 1180, 764]], ['library', 'محفوظ', [345, 710, 572, 764]]] as const).map(([id, label, b]) =>
      <button key={'s' + id} type="button" onClick={() => explore(id)} aria-label={`استكشاف ${label} بدون حساب`} title={label} className="absolute cursor-pointer rounded-lg hover:bg-black/5" style={abox(b[0], b[1], b[2], b[3])} />)}

    {/* ───── sign in ───── */}
    {loginMode === 'forgot' ? (
      <div className="absolute overflow-y-auto rounded-3xl bg-white p-[2cqw] text-[#1A1917]" style={{ ...abox(257, 890, 1262, 1500), ...fs(2.1) }}>
        <ForgotPasswordPanel initialCode={code} onDone={() => setLoginMode('code')} />
        <button type="button" onClick={() => setLoginMode('code')} className="mt-2 cursor-pointer text-[#8A8378] hover:underline">رجوع لتسجيل الدخول</button>
      </div>
    ) : !creating && (
      <form onSubmit={submitLogin}>
        {loginMode === 'admin'
          ? <input dir="ltr" value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="admin" autoComplete="username" aria-label="اسم دخول المشرفة"
            className={field} style={{ ...abox(300, 918, 1160, 1002), ...fs(2.8) }} />
          : <input value={code} onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 7))} autoComplete="username" aria-label="الكود" title="الكود"
            className={`${field} tracking-[0.25em]`} style={{ ...abox(300, 918, 1160, 1002), ...fs(2.8) }} />}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" aria-label="الرقم السري" title="الرقم السري"
          className={field} style={{ ...abox(300, 1032, 1150, 1115), ...fs(2.8) }} />
        <button type="submit" disabled={loginBusy || !password || (loginMode === 'admin' ? !adminName : !code)} aria-label="تسجيل الدخول" title="دخول"
          className={`absolute cursor-pointer rounded-full disabled:cursor-default ${loginBusy ? 'animate-pulse bg-white/50' : 'enabled:hover:bg-white/20'}`} style={abox(1086, 1136, 1246, 1192)} />
        {loginMode !== 'admin' && <>
          <button type="button" disabled={loginBusy} onClick={() => void signInGmail()} aria-label="الدخول أو الاشتراك بواسطة Gmail"
            title="يدخل بحسابك المرتبط، أو ينشئ حسابًا جديدًا بكود" className="absolute cursor-pointer rounded-md hover:bg-black/5 disabled:opacity-60" style={abox(730, 1315, 1026, 1367)} />
          <button type="button" onClick={() => { setCreating(true); setCreateError(null); if (!offeredCode) setOfferedCode(generateRandomUserCode()); }} aria-label="أنشئ حساب"
            className="absolute cursor-pointer rounded-md hover:bg-black/5" style={abox(485, 1315, 660, 1367)} />
        </>}
        <div className="absolute flex flex-col items-center text-center" style={{ ...abox(300, 1390, 1212, 1500), gap: '.8cqw' }}>
          <button type="button" onClick={() => { setLoginMode('forgot'); setLoginError(null); }} className="cursor-pointer text-[#6a6a6a] hover:underline" style={fs(1.7)}>نسيت الرقم السري؟</button>
          {loginError && <p className="text-[#B42318]" style={fs(1.8)} role="alert">{loginError}</p>}
        </div>
      </form>
    )}

    {/* ───── create an account ───── */}
    {creating && loginMode !== 'forgot' && <div className="absolute flex flex-col bg-[#F2F2F2] text-right text-[#1A1917]" style={{ ...abox(250, 880, 1270, 1500), gap: '1.3cqw', padding: '1cqw 0.5cqw', ...fs(2.1) }}>
      {reservedCode ? <>
        <p className="font-semibold" style={fs(2.4)}>تم إنشاء حسابك، وهذا كودك:</p>
        <div dir="ltr" className="flex items-center justify-center rounded-full bg-white font-mono font-bold" style={{ height: '6cqw', ...fs(3.4), letterSpacing: '0.35em', color: GREEN }}>{reservedCode}</div>
        <p className="text-[#7A3A12]" style={fs(1.75)}>احفظ الكود والرقم السري. لا توجد وسيلة استرجاع إلا بإضافة «مرجع استرجاع» من حسابك، أو بربط بريد Gmail.</p>
        <div className="flex flex-wrap items-center" style={{ gap: '1.2cqw' }}>
          {gmail.trim() && <button type="button" onClick={() => void linkGoogleEmail(gmail.trim()).catch((err) => setCreateError(errText(err)))}
            className="cursor-pointer rounded-full bg-white px-[2.2cqw] py-[1cqw]">ربط {gmail.trim()}</button>}
          <button type="button" onClick={() => { setReservedCode(null); setTour(2); }} className="cursor-pointer rounded-full bg-[#1E5A2A] px-[2.6cqw] py-[1cqw] font-semibold text-white">متابعة</button>
        </div>
      </> : <>
        <p className="font-semibold text-[#5c5c5c]" style={fs(2.2)}>أنشئ حساب</p>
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
            <button type="button" onClick={() => void createAccount()} disabled={createBusy} className="cursor-pointer whitespace-nowrap rounded-full font-semibold text-white hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: GREEN, ...fs(1.8), height: '4.4cqw', paddingInline: '2.4cqw' }}>{createBusy ? 'لحظة…' : 'أنشئ الحساب'}</button>
          </span>
        </div>
        {createError && <p role="alert" className="text-[#B42318]" style={fs(1.8)}>{createError}</p>}
        <button type="button" onClick={() => setCreating(false)} className="mt-auto cursor-pointer self-start text-[#6a6a6a] hover:underline" style={fs(1.8)}>لديك حساب؟ تسجيل الدخول</button>
      </>}
    </div>}

    {loginMode !== 'forgot' && (
      <button type="button" onClick={() => void preloadTour().then(() => { setTurning(true); setTour(2); })}
        className="absolute flex cursor-pointer items-center justify-center rounded-full text-[#1A1917] hover:bg-black/5" style={{ ...abox(596, 1610, 916, 1700), gap: '1.4cqw', ...fs(2.4) }}>
        <span>استكشاف</span>
        <svg viewBox="0 0 64 40" fill="none" stroke="#4fdc62" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" style={{ width: '4.2cqw' }} aria-hidden="true"><path d="M20 4 4 20l16 16M38 4 22 20l16 16M24 20h36" /></svg>
      </button>
    )}

    {/* straight into the app, without an account and without the cards */}
    {loginMode !== 'forgot' && !reservedCode && (
      <button type="button" onClick={() => { setTurning(false); setTour(null); session.setGuest(true); }}
        className="absolute flex cursor-pointer items-center justify-center rounded-full text-[#1A1917] hover:bg-black/5" style={{ ...abox(596, 1716, 916, 1800), ...fs(2.2) }}>دخول كزائر</button>
    )}

    {/* her dedication, small, at the foot of the page */}
    <p className="absolute text-center text-[#6a6a6a]" style={{ ...abox(330, 1985, 1182, 2110), ...fs(1.6), lineHeight: 1.55 }}>
      «محفوظ» صدقةٌ جارية لي ولوالديّ ووالديهما، ولكم ولوالديكم ولكل من ساهم في نشره، اللهم اجعله شاهدًا لنا خالصًا لوجهك الكريم، وتقبّله منّا واجعل لنا ولوالدينا ومن نحب نصيبًا من كل خيره.
    </p>

    {/* below the picture's text: admin sign-in, and a note when this device already has data */}
    <div className="absolute flex items-center justify-between" style={{ ...abox(60, 2200, 1452, 2250) }}>
      <button type="button" dir="ltr" onClick={() => { setLoginMode(loginMode === 'admin' ? 'code' : 'admin'); setCreating(false); setLoginError(null); }}
        className="cursor-pointer text-[#8a8a8a] hover:text-[#1A1917] hover:underline" style={fs(1.4)}>{loginMode === 'admin' ? 'Sign in with a code' : 'Sign in as admin'}</button>
      {deviceHasData && <p className="text-[#7A3A12]" style={fs(1.4)}>على هذا الجهاز بيانات سابقة. إذا كانت لك فادخل بحسابك لتُحفظ فيه.</p>}
    </div>

    <AanPills top={2115} onPage={(p) => { if (p > 1) setTour(p); }} />
  </AanStage>;

  return <>
    <AanSlides key={showLogin ? 'login' : 'in'} pages={showLogin ? [1, 2, 3, 4] : [2, 3, 4]} page={tour ?? 1} first={login}
      onPage={(p) => setTour(p > 1 ? p : showLogin ? null : 2)} onClose={closeTour} onTouch={() => setTurning(false)} />
    {newGoogleCode && tour === 2 && <div dir="rtl" className="fixed left-1/2 top-3 z-[85] -translate-x-1/2 rounded-2xl bg-white px-5 py-3 text-right shadow-xl">
      <p className="font-bold" style={{ color: GREEN }}>حسابك جاهز، وهذا كودك:</p>
      <p dir="ltr" className="font-mono text-xl font-bold tracking-[.3em]" style={{ color: GREEN }}>{newGoogleCode}</p>
      <p className="text-xs text-[#7A3A12]">تدخلين ببريد Gmail، والكود يعرّف بك عند صديقاتك.</p>
    </div>}
  </>;
};
