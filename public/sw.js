self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if (client.url === targetUrl || client.url.includes('/r/')) {
            return client.focus();
          }
        }
      }
      if (clientList.length > 0 && 'focus' in clientList[0]) {
        const first = clientList[0];
        if ('navigate' in first && typeof first.navigate === 'function') {
          return first.navigate(targetUrl).then(() => first.focus());
        }
        return first.focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
