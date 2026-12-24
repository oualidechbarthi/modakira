/* Works offline: fetch the newest version when online, use the saved copy otherwise.
   Change the number after editing the list of files. */
const CACHE = 'modakira-18';
const FILES = ['./', 'index.html', 'css/style.css', 'js/data.js', 'js/i18n.js', 'js/core.js', 'js/sync.js', 'js/config.js', 'js/vendor/supabase.js', 'js/files.js', 'js/reports.js', 'js/app.js', 'img/logo.png', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/aref-ruqaa-arabic-700-normal.woff2', 'fonts/aref-ruqaa-latin-700-normal.woff2', 'fonts/readex-pro-arabic-wght-normal.woff2', 'fonts/readex-pro-latin-wght-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('modakira-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
