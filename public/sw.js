// Önce internetten al; internet yoksa son kaydedilen hali göster.
const CACHE = 'smimega-v3';
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (new URL(request.url).pathname.startsWith('/yonetim')) return; // panel asla telefonda saklanmaz
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit || Response.error()))
  );
});

self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('smimega', {
    body: 'Yayın açıldı, takım oyunda!',
    icon: '/icons/smg-192.png',
    tag: 'canli'
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
