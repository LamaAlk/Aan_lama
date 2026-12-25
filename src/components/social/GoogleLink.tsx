import { useEffect, useState } from 'react';
import { linkGoogleEmail, linkedGoogleEmail, loginWithGoogleEmail, unlinkGoogleEmail } from '../../cloud/cloud';

const G = () => <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>;

/** In the account: link a Gmail to this code account (same account, same data), or unlink it. */
export function GoogleEmailLink() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { let alive = true; void linkedGoogleEmail().then((v) => { if (alive) setEmail(v); }).catch(() => {}); return () => { alive = false; }; }, []);
  return <div className="flex flex-col gap-2 text-xs">
    <strong className="text-sm">الدخول ببريد Gmail</strong>
    {email ? <>
      <p>مربوط بـ <span dir="ltr" className="font-bold">{email}</span>. الدخول به متاح بدل الكود وكلمة المرور.</p>
      <button type="button" disabled={busy} className="self-start rounded-lg border px-3 py-1.5" onClick={async () => { setBusy(true); setMsg(''); try { await unlinkGoogleEmail(); setEmail(''); setMsg('أُلغي الربط.'); } catch { setMsg('تعذّر إلغاء الربط.'); } finally { setBusy(false); } }}>إلغاء الربط</button>
    </> : <>
      <p>اربطي بريد Gmail بحسابك، فيبقى نفس الكود ونفس بياناتك وتدخلين بضغطة. البريد لا يظهر للأصدقاء.</p>
      <button type="button" disabled={busy} className="flex items-center justify-center gap-2 rounded-lg border bg-white px-3 py-2 font-bold text-[#1a1917]" onClick={async () => { setBusy(true); setMsg(''); try { await linkGoogleEmail(); } catch (e) { setMsg(e instanceof Error && /admin|المشرفة/.test(e.message) ? e.message : 'تعذّر الربط. يلزم أن يكون الدخول بـ Google مفعّلًا في إعدادات آن.'); setBusy(false); } }}><G /> ربط بريد Gmail</button>
    </>}
    {msg && <span role="status">{msg}</span>}
  </div>;
}

/** On the sign-in screens: sign in with a Gmail that was linked from the account. */
export function GoogleSignInButton({ onError, className = '' }: { onError?: (msg: string) => void; className?: string }) {
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} className={'flex items-center justify-center gap-2 rounded-full border bg-white px-4 py-2 text-xs font-bold text-[#1a1917] ' + className}
    onClick={async () => { setBusy(true); try { await loginWithGoogleEmail(); } catch { onError?.('تعذّر الدخول بـ Gmail. يلزم الدخول بالكود أول مرة ثم ربط البريد من الحساب.'); setBusy(false); } }}>
    <G /> {busy ? 'لحظة…' : 'الدخول ببريد Gmail المرتبط'}
  </button>;
}
