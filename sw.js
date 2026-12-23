const CACHE = 'xuangu-web-6c48925f03';
const CORE = ['./', './index.html', './style.css', './main.js', './App.js', './snapshot.js', './meta.js',
  './vendor/miniapp-react.js', './vendor/miniapp-react-dom.js', './vendor/miniapp-react-dom-client.js',
  './vendor/miniapp-jsx-runtime.js', './vendor/miniapp-shared-Z2RCZV57.js',
  './vendor/miniapp-shared-77G4CY5W.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  if (url.pathname.endsWith('/version.json')) return;
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
