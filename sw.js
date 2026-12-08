'use strict';

const cachePrefix = `putt-tracker:${self.registration.scope}:`;
const cacheName = `${cachePrefix}v13`;
const appFiles = [
  'index.html',
  'round.html',
  'styles.css',
  'theme.js',
  'app.js',
  'round-data.js',
  'round.js',
  'pwa.js',
  'manifest.webmanifest',
];
const scope = self.registration.scope;
const appURLs = new Set(appFiles.map((path) => new URL(path, scope).href));
const homeURL = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  const requests = [...appURLs].map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)),
    )),
  ]));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.hash = '';
  if (request.mode === 'navigate') url.search = '';
  const cacheURL = request.mode === 'navigate' && url.href === scope ? homeURL : url.href;
  if (!appURLs.has(cacheURL)) return;

  event.respondWith(caches.open(cacheName).then(async (cache) => {
    try {
      const response = await fetch(request, { cache: 'no-store' });
      if (response.ok) await cache.put(cacheURL, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(cacheURL);
      if (cached) return cached;
      throw error;
    }
  }));
});
