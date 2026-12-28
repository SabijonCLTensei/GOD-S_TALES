import { api } from "../api";

const ASKED_KEY = "gods_tales_push_permission_asked";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator
  );
}

export function getPermissionState() {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission; // "default" | "granted" | "denied"
}

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return null;
  }
}

export async function requestAndSubscribePush() {
  if (!isPushSupported()) {
    return { ok: false, reason: "unsupported", message: "Browser notifications are not supported on this device." };
  }
  // Never repeatedly ask once denied
  if (Notification.permission === "denied") {
    return { ok: false, reason: "denied", message: "Notifications are blocked in your browser settings." };
  }

  localStorage.setItem(ASKED_KEY, "1");
  const perm = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();

  if (perm !== "granted") {
    return { ok: false, reason: perm, message: "Notification permission was not granted." };
  }

  const reg = await registerServiceWorker();
  if (!reg) {
    return { ok: true, localOnly: true, message: "Notifications enabled for active sessions." };
  }

  try {
    const keyInfo = await api.getVapidPublicKey();
    if (keyInfo?.enabled && keyInfo?.publicKey && "PushManager" in window) {
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyInfo.publicKey)
        });
      }
      const json = sub.toJSON();
      await api.registerPushToken({
        endpoint: json.endpoint,
        keys: json.keys || {},
        platform: "WEB"
      });
      return { ok: true, webPush: true, message: "Background browser push notifications enabled!" };
    }
  } catch {
    // Fall back gracefully if push server keys are not configured yet
  }

  return { ok: true, localOnly: true, message: "Notifications enabled (server VAPID keys not configured for closed-tab push yet)." };
}

const recentShownTags = new Map();

export function showLocalBrowserNotification({ title, body, tag, targetTab, targetId }) {
  if (!isPushSupported() || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return;
  const key = String(tag || `${title}:${body}`);
  const now = Date.now();
  const prev = recentShownTags.get(key);
  if (prev && now - prev < 15_000) return;
  recentShownTags.set(key, now);

  try {
    const n = new Notification(title || "GOD'S TALES", {
      body: body || "",
      icon: "/favicon.svg",
      tag: key,
      renotify: false
    });
    n.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent("gt:notification-click", { detail: { targetTab, targetId } }));
      n.close();
    };
  } catch {
    // Ignore browser notification restrictions
  }
}
