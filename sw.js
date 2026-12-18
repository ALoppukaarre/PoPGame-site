'use strict';

// Serves the games that app.js has decrypted on this device.

const CACHE = 'popgame-games';
const PLAY = new URL('play/', self.registration.scope).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  if (!event.request.url.startsWith(PLAY)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const found = await cache.match(event.request, { ignoreSearch: true });
    if (found) return found;
    // Not opened on this device yet: go through the password page
    if (event.request.mode === 'navigate') return Response.redirect(self.registration.scope);
    return new Response('Not found', { status: 404 });
  })());
});
