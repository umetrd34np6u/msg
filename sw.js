const CACHE_NAME = 'msg-v4';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.json',
  './img/default.png',
  './img/user1.png',
  './img/user2.png',
  './img/logo192.png',
  './img/logo512.png'
];
 
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, networkResponse);
              });
            }
          })
          .catch(() => {});
        return cachedResponse;
      }

      return fetch(event.request).catch(() => {
        if (event.request.headers.get('accept')?.includes('text/html')) {
          return caches.match('./index.html');
        }
      });
    })
  );
});

// self.addEventListener('push', (event) => {
//   let data = { title: 'title', body: 'body' };

//   if (event.data) {
//     try {
//       data = event.data.json();
//     } catch (e) {
//       data.body = event.data.text();
//     }
//   }

//   const options = {
//     body: data.body,
//     icon: './img/logo192.png',
//     badge: './img/logo192.png',
//     vibrate: [200, 100, 200],
//     tag: 'link-notification',
//     renotify: true,
//     data: { url: data.url || './' }
//   };

//   event.waitUntil(
//     self.registration.showNotification(data.title, options)
//   );
// });

self.addEventListener('push', (event) => {
  let data = { title: 'title', body: 'body' };

  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const notificationTag = 'link-notification';

  event.waitUntil(
    self.registration.getNotifications({ tag: notificationTag }).then((activeNotifications) => {
      const previousBodies = activeNotifications
        .map((notif) => notif.body)
        .filter(Boolean);

      const combinedBody = [...previousBodies, data.body]
        .filter(Boolean)
        .join('\n');

      const options = {
        body: combinedBody,
        icon: './img/logo192.png',
        badge: './img/logo192.png',
        vibrate: [200, 100, 200],
        tag: notificationTag,
        renotify: true,
        data: { url: data.url || './' }
      };

      return self.registration.showNotification(data.title, options);
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || './', self.registration.scope).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          return client.focus().then((focusedClient) => {
            if (focusedClient && 'navigate' in focusedClient) {
              return focusedClient.navigate(targetUrl);
            }
            return focusedClient;
          });
        }
      }

      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});