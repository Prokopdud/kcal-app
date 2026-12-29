/* Offline Service Worker pro Kcal + Osobni aplikaci 2027 */
const CACHE_NAME = 'prokop-os2027-v10';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles.css?v=13',
  './design/tokens.css?v=1',
  './design/components.css?v=2',
  './gym/gym.css?v=5',
  './os2027/os2027.css?v=7',
  './config.js?v=9',
  './data.js?v=9',
  './app.js?v=12',
  './os2027/os2027-ics.js?v=5',
  './os2027/os2027-data.js?v=5r',
  './os2027/os2027-edit.css?v=1',
  './os2027/os2027-edit-core.js?v=1',
  './os2027/os2027-edit.js?v=1',
  './os2027/os2027-link.css?v=1',
  './os2027/os2027-link-core.js?v=1',
  './os2027/os2027-link.js?v=1',
  './os2027/os2027.js?v=8',
  './os2027/os2027-pages.css?v=1',
  './os2027/os2027-pages-core.js?v=1',
  './os2027/os2027-pages-store.js?v=1',
  './os2027/os2027-pages.js?v=1',
  './icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
