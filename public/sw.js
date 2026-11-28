const CACHE_NAME = 'dream-public-shell-v1';
const SHELL = ['/', '/dream-logo.png', '/icons/dream-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('dream-public-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.mode !== 'navigate') return;

  event.respondWith(fetch(request).then((response) => {
    if (url.pathname === '/' && response.ok) {
      const copy = response.clone();
      void caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
    }
    return response;
  }).catch(async () => (await caches.match(request)) || (await caches.match('/')) || Response.error()));
});
