const scope = self.registration.scope;
const prefix = 'tagwerk:' + scope + ':';
const cacheName = prefix + '5';
const shell = ['./', './index.html', './styles.css', './app.js', './planner.js', './photo-parser.js?v=5', './photo.js?v=5', './manifest.webmanifest',
  './assets/arbeitsplatz.webp', './assets/tagwerk.svg', './assets/icon-180.png', './assets/icon-192.png', './assets/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell.map(path =>
    new Request(new URL(path, scope), { cache: 'reload' })
  ))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    const saved = await cache.match(request);
    if (saved) return saved;
    try { return await fetch(request); }
    catch (error) {
      if (request.mode === 'navigate') return await cache.match(new URL('./index.html', scope));
      throw error;
    }
  }));
});
