/** عدّاد فتح الرابط: مرة واحدة لكل تبويب في اليوم، ومعه الموقع أو التطبيق الذي جاء منه الزائر إن عُرف. */
import { recordVisit, todayKey } from '../cloud/cloud';

const DONE = 'aan_visit_counted';

const APPS: Array<[RegExp, string]> = [
  [/Instagram/i, 'instagram.com'], [/Snapchat/i, 'snapchat.com'], [/FBAN|FBAV|FB_IAB/i, 'facebook.com'],
  [/TikTok|musical_ly|BytedanceWebview/i, 'tiktok.com'], [/Twitter/i, 'x.com'], [/LinkedInApp/i, 'linkedin.com'],
  [/Telegram/i, 'telegram.org'], [/WhatsApp/i, 'whatsapp.com'],
];

function source(): string | null {
  let host = '';
  try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch { /* فتح مباشر */ }
  // الرجوع من دخول قوقل أو تحديث الصفحة من داخل الموقع ليس زيارة جديدة
  if (host === 'accounts.google.com' || host.endsWith('.supabase.co') || host === window.location.hostname) return null;
  if (host === 't.co') return 'x.com';
  return host || APPS.find(([re]) => re.test(navigator.userAgent))?.[1] || 'direct';
}

export function countVisit() {
  try {
    if (window.self !== window.top || /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return;
    if (sessionStorage.getItem(DONE) === todayKey()) return;
    const from = source();
    if (!from) return;
    sessionStorage.setItem(DONE, todayKey());
    void recordVisit(from).catch(() => { /* بلا اتصال */ });
  } catch { /* التخزين محجوب */ }
}
