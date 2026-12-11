/* «مسطور» — who is the admin, and the published look.
 * The admin is RAQIM's own admin account (admin@raqim.codes), signed in on this site (same origin): her
 * session lives in localStorage['raqim-auth'] (written by RAQIM's Supabase client). Only she sees the studio
 * and camera controls, and only she can write: the database's row-level security allows the shared library
 * to be written by the admin alone. Everyone else wears what she published (shared_library.main → mas6or).
 * Plain REST, no SDK: the page stays light. */
const SB_URL = 'https://itisiwyimvozktusidyp.supabase.co';
const SB_KEY = 'sb_publishable_ZBBqDx9nK5frMWxEL4GOBA_hxyz-Os7';   // publishable (anon) key, safe to ship
const ADMIN_EMAIL = 'admin@raqim.codes';
const STORAGE_KEY = 'raqim-auth';

function readSession() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
}
/** the admin's session on this device, or null */
export function adminSession() {
  const s = readSession();
  return s?.user?.email?.toLowerCase() === ADMIN_EMAIL ? s : null;
}
export const isAdmin = () => !!adminSession();

async function accessToken() {
  let s = adminSession();
  if (!s) throw new Error('سجّلي الدخول بحساب المشرفة في آن أولاً.');
  if (!s.expires_at || s.expires_at * 1000 < Date.now() + 60_000) {
    const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
    if (!r.ok) throw new Error('انتهت جلسة المشرفة: افتحي آن وسجّلي الدخول من جديد.');
    const n = await r.json();
    s = { ...s, ...n, expires_at: n.expires_at || Math.floor(Date.now() / 1000) + (n.expires_in || 3600) };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* the token still works for this call */ }
  }
  return s.access_token;
}
async function readLibrary(token) {
  const r = await fetch(`${SB_URL}/rest/v1/shared_library?id=eq.main&select=data`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${token || SB_KEY}` }, cache: 'no-store' });
  if (!r.ok) throw new Error('تعذّر قراءة المكتبة العامة');
  const rows = await r.json();
  return rows[0]?.data ? JSON.parse(rows[0].data) : null;
}
/** what the admin published for «مسطور» (or null: nothing yet / offline) */
export async function loadPublishedLook() {
  try { return (await readLibrary())?.mas6or || null; } catch { return null; }
}
/** what she sent from Blender (the «Mas6or» add-on): { items: [{ name, file, url, sha, bytes }], sentAt } */
export async function loadPublishedModels() {
  try { return (await readLibrary())?.mas6orModels || null; } catch { return null; }
}
/** admin only: publish the look, keeping everything else in the shared library untouched */
export async function publishLook(look) {
  const token = await accessToken();
  const lib = (await readLibrary(token)) || { version: 1 };
  const next = { ...lib, mas6or: { ...look, publishedAt: Date.now() } };
  const r = await fetch(`${SB_URL}/rest/v1/shared_library`, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 'main', data: JSON.stringify(next), updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'النشر مسموح لحساب المشرفة فقط.' : `تعذّر النشر (${r.status})`);
  return next.mas6or.publishedAt;
}
