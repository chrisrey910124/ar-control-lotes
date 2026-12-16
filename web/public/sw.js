const CACHE_NAME = 'ar-control-lotes-v6';
const MEDIA_CACHE = 'ar-control-media-v2';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/app_logo_action.png',
  '/ar_control_lotes_logo.png'
];

function fetchWithTimeout(request, timeoutMs = 2000) {
  if (typeof AbortController === 'undefined') {
    return fetch(request);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('message', (event) => {
  if (event?.data?.action === 'skipWaiting') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== MEDIA_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never serve stale video bytes across byte-range requests; bypass SW cache for ranged media
  if (request.headers.has('range') || url.pathname.endsWith('.mp4')) {
    event.respondWith(
      fetch(request).catch(() => caches.match(request))
    );
    return;
  }

  // HTML / navigation requests: network with 2s max timeout and immediate cache fallback so PWA never hangs on slow/null internet
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetchWithTimeout(request, 2000)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy)).catch(() => {});
            return resp;
          }
          return caches.match('/index.html').then((cached) => cached || resp);
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match(request)))
    );
    return;
  }

  // Static JS/CSS/Image assets: stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
