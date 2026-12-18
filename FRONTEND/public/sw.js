const CACHE_NAME = 'wms-cache-v2';
const ICON_VERSION = Math.random().toString(36).substring(2, 8);
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/default-app-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Don't cache API calls
  if (req.url.includes('/api/')) return;
  // Cache bust for branding assets
  const brandingReq = req.url.includes('/app-icon') || req.url.includes('/manifest');
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            if (brandingReq) {
              // Add version query for cache freshness on next install
              const versionedUrl = new URL(req.url, 'http://localhost');
              versionedUrl.searchParams.set('v', ICON_VERSION);
              caches.open(CACHE_NAME).then((c) => c.put(versionedUrl, clone));
            } else {
              caches.open(CACHE_NAME).then((c) => c.put(req, clone));
            }
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});