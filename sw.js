// Keeps a copy of the game on the device so it opens instantly, even offline.
// Bump VERSION whenever the ?v= tags in index.html change.
const VERSION = 'v8';
const CACHE = 'arrr-' + VERSION;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css?v=8',
  'js/words.js?v=8',
  'js/scoring.js?v=8',
  'js/audio.js?v=8',
  'js/listener.js?v=8',
  'js/game.js?v=8',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('arrr-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;

  // Pages: show the saved copy at once, and fetch a fresh one for next time.
  // Everything else (versioned files, fonts): saved copy first, network if missing.
  const isPage = req.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(async cache => {
    const key = isPage ? 'index.html' : req;
    const saved = await cache.match(key, { ignoreSearch: isPage });
    const fresh = fetch(req).then(res => {
      if (res && !res.redirected && (res.ok || res.type === 'opaque')) cache.put(key, res.clone());
      return res;
    });
    if (saved) {
      if (isPage) e.waitUntil(fresh.catch(() => {}));
      return saved;
    }
    return fresh;
  }));
});
