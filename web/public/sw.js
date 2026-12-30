// GOD'S TALES Service Worker — Web Push + 7-Day Image/Story Cover Cache
const MEDIA_CACHE = "gt-media-v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function isCacheableImage(url, req) {
  if (req.method !== "GET") return false;
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  // Never cache private API, auth, messages, DP, or admin routes
  if (
    p.startsWith("/api/heavenly/messages") ||
    p.startsWith("/api/admin") ||
    p.startsWith("/api/auth") ||
    p.startsWith("/api/dp") ||
    p.startsWith("/api/calls") ||
    p.startsWith("/ws/")
  ) {
    return false;
  }
  if (p.startsWith("/api/uploads/") || p.startsWith("/images/")) {
    return /\.(webp|png|jpe?g|gif|svg|ico)$/i.test(p);
  }
  return /\.(webp|png|jpe?g|svg|ico)$/i.test(p);
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== MEDIA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (!isCacheableImage(url, req)) return;

  event.respondWith(
    caches.open(MEDIA_CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) {
        const cachedAt = Number(cached.headers.get("x-sw-cached-at") || 0);
        if (cachedAt && Date.now() - cachedAt < SEVEN_DAYS_MS) {
          return cached;
        }
      }
      try {
        const resp = await fetch(req);
        if (resp && resp.ok && resp.type === "basic") {
          const headers = new Headers(resp.headers);
          headers.set("x-sw-cached-at", String(Date.now()));
          const body = await resp.clone().blob();
          const stamped = new Response(body, { status: resp.status, statusText: resp.statusText, headers });
          cache.put(req, stamped).catch(() => {});
        }
        return resp;
      } catch (err) {
        if (cached) return cached;
        throw err;
      }
    })
  );
});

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
