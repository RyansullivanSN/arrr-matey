// Keeps a copy of the game on the device so it opens instantly, even offline.
// Bump VERSION whenever the ?v= tags in index.html change.
const VERSION = 'v10';
const CACHE = 'arrr-' + VERSION;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css?v=10',
  'js/words.js?v=10',
  'js/scoring.js?v=10',
  'js/audio.js?v=10',
  'js/listener.js?v=10',
  'js/game.js?v=10',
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

  // The page and app info: always try for the newest copy, and use the saved one
  // only if the internet is missing or slower than 4 seconds.
  // Versioned files and fonts: saved copy first, network if missing.
  const isPage = req.mode === 'navigate';
  const latestFirst = isPage || url.pathname.endsWith('.webmanifest');
  e.respondWith(caches.open(CACHE).then(async cache => {
    const key = isPage ? 'index.html' : req;
    const fresh = fetch(req).then(res => {
      if (res && !res.redirected && (res.ok || res.type === 'opaque')) cache.put(key, res.clone());
      return res;
    });
    if (latestFirst) {
      const late = new Promise(r => setTimeout(r, 4000)).then(() => cache.match(key, { ignoreSearch: true }));
      const backup = () => cache.match(key, { ignoreSearch: true });
      return Promise.race([fresh.catch(backup), late.then(saved => saved || fresh)])
        .then(res => res || fresh);
    }
    const saved = await cache.match(key);
    return saved || fresh;
  }));
});
