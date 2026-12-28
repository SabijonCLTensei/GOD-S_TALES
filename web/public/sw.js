// GOD'S TALES Web Push Notification Service Worker
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch (_) {
    data = { title: "GOD'S TALES", body: event.data.text() };
  }

  const title = data.title || "GOD'S TALES";
  const tag = data.tag || data.data?.notificationId || `${data.category || "gt"}-${data.data?.targetId || "general"}`;
  const options = {
    body: data.body || "New activity in your celestial universe.",
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    tag,
    renotify: false,
    data: data.data || {},
    vibrate: data.category === "INCOMING_CALL" ? [250, 100, 250, 100, 250] : [100, 50, 100],
    requireInteraction: data.category === "INCOMING_CALL",
    actions: data.actions || []
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const payload = event.notification.data || {};
  const urlToOpen = payload.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.postMessage({ type: "GT_NOTIFICATION_CLICK", payload });
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});
