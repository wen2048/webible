/* Old-Safari-safe Service Worker (no optional chaining / ES2020 syntax) */
var CACHE_NAME = 'webible-ipad-shell-v3';
var SHELL_ASSETS = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './manifest.json',
  './data/meta.json',
  './data/plans/a365ot.json',
  './data/plans/a365nt.json',
  './data/plans/b365ot.json',
  './data/plans/b365nt.json',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS).catch(function () {});
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (k) {
          if (k !== CACHE_NAME) {
            return caches.delete(k);
          }
          return Promise.resolve();
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  // Never intercept cross-origin APIs (e.g. cloud sync worker)
  if (req.url.indexOf(self.location.origin) !== 0) return;

  // Never cache version.json so update checks stay fresh
  if (req.url.indexOf('version.json') !== -1) {
    event.respondWith(fetch(req));
    return;
  }

  // Cache-first for static books, plans, maps, icons; network-with-cache-fallback for shell
  var isStaticData =
    req.url.indexOf('/data/') !== -1 ||
    req.url.indexOf('/maps/') !== -1 ||
    req.url.indexOf('/icons/') !== -1;

  if (isStaticData) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (resp) {
          if (resp && resp.status === 200) {
            var copy = resp.clone();
            caches.open(CACHE_NAME).then(function (c) {
              c.put(req, copy);
            });
          }
          return resp;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then(function (resp) {
        if (resp && resp.status === 200) {
          var copy = resp.clone();
          caches.open(CACHE_NAME).then(function (c) {
            c.put(req, copy);
          });
        }
        return resp;
      })
      .catch(function () {
        return caches.match(req).then(function (cached) {
          return cached || caches.match('./index.html');
        });
      })
  );
});
