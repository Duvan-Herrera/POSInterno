const CACHE = 'duvly-contingencia-v1';
const ARCHIVOS = ['/contingencia.html', '/js/contingencia-db.js', '/js/contingencia.js', '/js/pwa.js'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('duvly-contingencia-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || req.method !== 'GET') return;
  if (ARCHIVOS.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(url.pathname)).then(saved => saved || fetch(req)));
  } else if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () =>
      (await caches.open(CACHE)).match('/contingencia.html')));
  }
});
