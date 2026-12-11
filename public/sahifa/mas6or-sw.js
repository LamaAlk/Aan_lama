/* «مسطور» — load once, then it opens from the device.
 * Everything the page needs (the page, its scripts, its data, three.js, the path tracer) is kept in this cache the
 * first time; after that the page opens from the cache, also with no network, and quietly refreshes what changed
 * for the next visit. The admin's published look (Supabase) always comes from the network. */
const CACHE = 'mas6or-v1';
const CDN = 'https://cdn.jsdelivr.net/';
const MODELS = 'https://itisiwyimvozktusidyp.supabase.co/storage/v1/object/public/mas6or-models/';   // what she sends from Blender
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const mine = url.origin === self.location.origin && url.pathname.startsWith(new URL('./', self.registration.scope).pathname);
  const model = req.url.startsWith(MODELS);
  if (!mine && !model && !req.url.startsWith(CDN)) return;   // Supabase and anything else: straight to the network
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(req, { ignoreSearch: mine && url.pathname.endsWith('.html') });
    // the CDN files are pinned versions (never change): from the device first
    if (!mine && hit) return hit;   // models are asked for with ?v=<their hash>: a new hash is a new file
    // her own files change with every publish: the newest copy when online (and kept), the device copy when offline.
    // (Cache-first here froze her on an old version: new buttons never appeared.)
    const fresh = await fetch(req, mine ? { cache: 'no-cache' } : undefined).then(r => { if (r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
    return fresh || hit || new Response('', { status: 504 });
  })());
});
