// Bump VERSION whenever any file changes so phones replace the old copy.
const VERSION = 'wb-2026-12-17-17';
const FILES = [
  './',
  'index.html',
  'style.css',
  'engine.js',
  'app.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-180.png',
  'icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Serve from the cache (works in airplane mode); fall back to the network.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then((c) =>
      c.match(e.request, { ignoreSearch: true }).then((hit) => {
        if (hit) return hit;
        if (e.request.mode === 'navigate') return c.match('index.html').then((p) => p || fetch(e.request));
        return fetch(e.request);
      })
    )
  );
});
