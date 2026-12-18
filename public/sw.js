const CACHE_NAME = 'speakai-coach-pwa-v12';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {
        // Ignore individual precache failures on initial install
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve();
          }),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Strictly NEVER cache API requests, Firebase Auth/Firestore, WebSockets, or external AI endpoints
  if (
    url.origin !== self.location.origin ||
    /googleapis\.com|firebaseapp\.com|firebaseio\.com|gstatic\.com|openai\.com|groq\.com|openrouter\.ai|cerebras\.ai|azure\.com|deepseek\.com/i.test(url.hostname) ||
    url.pathname.includes('/v1/') ||
    url.pathname.includes('/v1beta') ||
    url.pathname.includes('/api/')
  ) {
    return;
  }

  // Navigation requests (HTML): Network-first so new deployments take effect immediately
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return res;
        })
        .catch(() => caches.match('./index.html') || caches.match('./')),
    );
    return;
  }

  // Same-origin static assets only (JS, CSS, SVG, PNG, fonts, webmanifest): Stale-While-Revalidate
  const isStaticAsset = /\.(js|css|svg|png|jpg|jpeg|webp|woff2?|ico|webmanifest)$/i.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    }),
  );
});
