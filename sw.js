const CACHE = 'tosan-transaction-bank-v29';
const SHELL = './index.html';
const ASSETS = [
  './', SHELL, './manifest.json', './design.css?v=27', './company-geography.js?v=27',
  './smart-selection.css?v=29', './smart-selection.js?v=29', './smart-selection-engine.js?v=27',
  './smart-city-statistics.js?v=29', './techno-broker-workbook.js?v=29',
  './logo-tosan-transparent.png', './logo-tosan-white.png',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './apple-touch-icon.png', './favicon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('tosan-transaction-bank-') && key !== CACHE)
      .map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(SHELL)) ?? Response.error();
    }));
    return;
  }

  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok || response.type === 'opaque') {
      event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
    }
    return response;
  }));
});
