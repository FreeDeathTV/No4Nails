/* Offline support. scripts/build-sw.mjs fills in the two placeholders at build time. */
const CACHE = 'no4nails-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('no4nails-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const isHead = request.method === 'HEAD'; // the app checks a page exists before opening it
  if (!(isHead || request.method === 'GET') || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(request, { ignoreSearch: true, ignoreMethod: true });
      if (saved) return isHead ? new Response(null, { status: saved.status, headers: saved.headers }) : saved;
      try {
        return await fetch(request);
      } catch (error) {
        const home = request.mode === 'navigate' && (await cache.match('/'));
        if (home) return home;
        throw error;
      }
    })
  );
});

// Alerts arrive with no words in them (postbox/alerts.ts), so the wording lives here.
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Booking request', {
      body: 'A client is waiting for your answer. Tap to open.',
      icon: '/icons/icon-192.png',
      tag: 'booking-request', // several at once show as one
      renotify: true,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      // Never open a second window: only one may hold the diary.
      const app = windows.find((w) => !new URL(w.url).pathname.startsWith('/book/'));
      if (!app) return self.clients.openWindow('/bookings/');
      await app.focus();
      app.postMessage('show-requests');
    })
  );
});
