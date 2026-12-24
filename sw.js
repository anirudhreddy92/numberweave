// Network first, so updates show up straight away; the cache covers being offline.
// Files are always checked with the server: mixing an old script with a new page breaks the app.
const CACHE = 'numberweave-v9';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'generator.js', 'progress.js', 'fx.js', 'target.js', 'target-play.js', 'puzzles.js', 'minigames.js', 'tables.js', 'learn.js', 'learn-games.js', 'manifest.json', 'icon.svg',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting(); // don't leave an older worker in charge
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('numberweave-') && k !== CACHE).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
