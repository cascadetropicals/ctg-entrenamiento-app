// Network-first app shell. Bump the version here AND in config.js on every release (build.sh fails on a mismatch).
const V = 'entren-v2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'app.css', 'main.js', 'ui.js', 'store.js', 'api.js', 'feedback.js', 'demo.js', 'i18n.js', 'format.js', 'config.js',
  'figtree-latin-wght-normal.woff2', 'bricolage-grotesque-latin-wght-normal.woff2', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Network first (4 s race), cache only as the offline fallback, so a new release shows on the next open.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    const fresh = fetch(new Request(e.request, { cache: 'no-store' })).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    try { return await Promise.race([fresh, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]); }
    catch (err) { const hit = await c.match(e.request, { ignoreSearch: true }); return hit || fresh; }
  })());
});
