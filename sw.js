/* HTML Games offline cache — network-first with cache fallback.
   Served from the repo root so one SW covers the hub and every game.
   ?v= cache-busting queries fall back to ignoreSearch when offline. */
'use strict';
var CACHE = 'hg-v1';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || req.url.indexOf(self.location.origin) !== 0) return;
  e.respondWith(
    fetch(req).then(function (res) {
      var copy = res.clone();
      e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(req, copy); }));
      return res;
    }).catch(function () {
      return caches.match(req).then(function (exact) {
        return exact || caches.match(req, { ignoreSearch: true }).then(function (any) {
          return any || Response.error();
        });
      });
    })
  );
});