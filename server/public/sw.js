const CACHE = 'duvly-contingencia-v12';
const ARCHIVOS = ['/contingencia.html', '/cuenta-offline-shell', '/js/contingencia-db.js',
  '/js/contingencia.js', '/js/pwa.js', '/js/rotulos.js', '/js/nombres-productos.js', '/config-restaurante.js',
  '/js/tema.js', '/js/api.js', '/js/nav.js', '/js/dialogos.js', '/css/estilo.css', '/css/nav-lateral.css'];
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
  const navegacion = req.mode === 'navigate';
  if (navegacion && ['/','/index.html','/cuenta.html','/contingencia.html'].includes(url.pathname)) {
    const alterno = url.pathname === '/cuenta.html' ? '/cuenta-offline-shell' : '/contingencia.html';
    event.respondWith(fetch(req, { signal: AbortSignal.timeout(8000) }).then(res => {
      if (res.status >= 500) throw new Error('Servidor no disponible');
      return res;
    }).catch(async () => (await caches.open(CACHE)).match(alterno)));
  } else if (ARCHIVOS.includes(url.pathname)) {
    if (['/js/nav.js', '/css/nav-lateral.css'].includes(url.pathname)) {
      event.respondWith(fetch(req).then(res => { if (res.ok) caches.open(CACHE).then(cache => cache.put(url.pathname, res.clone())).catch(() => {}); return res; }).catch(() => caches.open(CACHE).then(cache => cache.match(url.pathname))));
    } else event.respondWith(caches.open(CACHE).then(cache => cache.match(url.pathname)).then(saved => saved || fetch(req)));
  }
});
