const { pool } = require("./db");

let webpush = null;
try {
  webpush = require("web-push");
} catch (_) {
  webpush = null;
}

let vapidInitialized = false;
let vapidEnabled = false;

function ensureVapid() {
  if (vapidInitialized) return vapidEnabled;
  vapidInitialized = true;
  const pub = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (process.env.VAPID_SUBJECT || "mailto:admin@godstales.dpdns.org").trim();
  if (webpush && pub && priv) {
    try {
      webpush.setVapidDetails(subject, pub, priv);
      vapidEnabled = true;
    } catch (err) {
      console.warn("[NOTIFY] Invalid VAPID config:", err.message);
      vapidEnabled = false;
    }
  }
  return vapidEnabled;
}

let firebaseAdmin = null;
let fcmInitialized = false;
let fcmEnabled = false;

function ensureFcm() {
  if (fcmInitialized) return fcmEnabled;
  fcmInitialized = true;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
  const credPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim();
  if (!raw && !credPath) return false;
  try {
    firebaseAdmin = require("firebase-admin");
    if (!firebaseAdmin.apps.length) {
      if (raw) {
        const parsed = JSON.parse(raw);
        firebaseAdmin.initializeApp({ credential: firebaseAdmin.credential.cert(parsed) });
      } else {
        firebaseAdmin.initializeApp();
      }
    }
    fcmEnabled = true;
  } catch (err) {
    console.warn("[NOTIFY] FCM disabled:", err.message);
    fcmEnabled = false;
  }
  return fcmEnabled;
}

const NOTIFICATION_CATEGORIES = [
  { key: "INCOMING_CALL", label: "Incoming Whisper Calls", description: "Alerts when someone calls you on Whisper." },
  { key: "PRIVATE_MESSAGE", label: "Whisper Messages", description: "New private messages in Whisper." },
  { key: "MISSED_CALL", label: "Missed Calls", description: "Missed or unanswered Whisper calls." },
  { key: "NEW_FOLLOWER", label: "New Followers & Angels", description: "When a God follows you or ascends as an Angel." },
  { key: "FOLLOW_REQUEST", label: "Follow & Neighbor Requests", description: "Incoming Neighbor or follow requests." },
  { key: "LIKE", label: "Likes & Reactions", description: "Reactions on your posts, tales, and media." },
  { key: "COMMENT", label: "Comments", description: "Comments on your posts, tales, and media." },
  { key: "REPLY", label: "Replies", description: "Replies to your comments or whispers." },
  { key: "MENTION", label: "Mentions", description: "When someone mentions your Godname." },
  { key: "ECHO", label: "Echoes & Reposts", description: "When someone echoes or reposts your content." },
  { key: "GIFT_RECEIVED", label: "Gifts & Divine Power", description: "DP gifts, blessings, and rewards received." },
  { key: "LIVE_INVITATION", label: "Live Invitations", description: "Direct invitations to join a live broadcast." },
  { key: "LIVE_BROADCAST", label: "Live Streams", description: "When Gods you follow go live." },
  { key: "WORLD_INVITATION", label: "World Invitations", description: "Invitations to join a World." },
  { key: "WORLD_UPDATE", label: "World & Role Updates", description: "Entry approvals, role changes, and World updates." }
];

const CATEGORY_ALIASES = {
  ANGEL: "NEW_FOLLOWER",
  NEIGHBOR: "FOLLOW_REQUEST",
  DP_GIFT: "GIFT_RECEIVED",
  DIVINE_POWER: "GIFT_RECEIVED",
  WORLD_ENTRY: "WORLD_UPDATE",
  WORLD_ENTRY_REQUEST: "WORLD_UPDATE",
  ROLE_CHANGED: "WORLD_UPDATE",
  LIVE_STREAM: "LIVE_BROADCAST",
  CALL: "INCOMING_CALL"
};

function normalizeCategory(raw) {
  const upper = String(raw || "WORLD_UPDATE").trim().toUpperCase();
  return CATEGORY_ALIASES[upper] || upper;
}

// Short-window in-memory deduplication map (key -> timestamp)
const recentDedupe = new Map();
const DEDUPE_TTL_MS = 30_000;

function isDuplicate(dedupeKey) {
  if (!dedupeKey) return false;
  const now = Date.now();
  // Opportunistic prune
  if (recentDedupe.size > 500) {
    for (const [k, ts] of recentDedupe.entries()) {
      if (now - ts > DEDUPE_TTL_MS) recentDedupe.delete(k);
    }
  }
  const prev = recentDedupe.get(dedupeKey);
  if (prev && now - prev < DEDUPE_TTL_MS) return true;
  recentDedupe.set(dedupeKey, now);
  return false;
}

async function isCategoryEnabled(godId, category, client = null) {
  const db = client || pool;
  try {
    const r = await db.query(
      "SELECT enabled FROM user_notification_setting WHERE god_id = $1 AND category = $2 LIMIT 1",
      [godId, category]
    );
    if (r.rows.length === 0) return true; // default enabled
    return r.rows[0].enabled !== false;
  } catch (_) {
    return true;
  }
}

async function dispatchExternalPushes(godId, payload) {
  const canWeb = ensureVapid();
  const canFcm = ensureFcm();
  if (!canWeb && !canFcm) return { webSent: 0, fcmSent: 0 };

  let subs = [];
  try {
    const r = await pool.query(
      "SELECT subscription_id, endpoint, keys_json, platform FROM user_push_subscription WHERE god_id = $1",
      [godId]
    );
    subs = r.rows || [];
  } catch (_) {
    return { webSent: 0, fcmSent: 0 };
  }

  let webSent = 0;
  let fcmSent = 0;
  const staleIds = [];

  for (const sub of subs) {
    const plat = String(sub.platform || "WEB").toUpperCase();
    if (plat === "WEB" && canWeb) {
      const keys = typeof sub.keys_json === "string"
        ? (() => { try { return JSON.parse(sub.keys_json); } catch (_) { return {}; } })()
        : (sub.keys_json || {});
      if (!sub.endpoint || !keys.p256dh || !keys.auth) continue;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys },
          JSON.stringify({
            title: payload.title,
            body: payload.body,
            tag: payload.tag,
            category: payload.category,
            data: payload.data
          })
        );
        webSent += 1;
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          staleIds.push(sub.subscription_id);
        }
      }
    } else if (plat === "ANDROID" && canFcm && sub.endpoint) {
      try {
        const stringData = {};
        for (const [k, v] of Object.entries(payload.data || {})) {
          if (v !== undefined && v !== null) stringData[k] = String(v);
        }
        await firebaseAdmin.messaging().send({
          token: sub.endpoint,
          notification: {
            title: payload.title,
            body: payload.body
          },
          android: {
            priority: payload.category === "INCOMING_CALL" ? "high" : "normal",
            notification: {
              channelId: payload.category === "INCOMING_CALL"
                ? "gods_tales_calls"
                : payload.category === "PRIVATE_MESSAGE" || payload.category === "MISSED_CALL"
                  ? "gods_tales_messages"
                  : payload.category === "LIVE_BROADCAST" || payload.category === "LIVE_INVITATION"
                    ? "gods_tales_live"
                    : "gods_tales_social",
              tag: payload.tag
            }
          },
          data: {
            title: String(payload.title || ""),
            body: String(payload.body || ""),
            category: String(payload.category || ""),
            tag: String(payload.tag || ""),
            ...stringData
          }
        });
        fcmSent += 1;
      } catch (err) {
        const code = err?.code || "";
        if (code.includes("registration-token-not-registered") || code.includes("invalid-argument")) {
          staleIds.push(sub.subscription_id);
        }
      }
    }
  }

  if (staleIds.length > 0) {
    await pool.query(
      "DELETE FROM user_push_subscription WHERE subscription_id = ANY($1::uuid[])",
      [staleIds]
    ).catch(() => {});
  }

  return { webSent, fcmSent };
}

/**
 * Central notification creator + preference gate + dedupe + WS + Web Push/FCM dispatcher.
 */
async function sendNotification({
  req = null,
  client = null,
  godId,
  actorGodId = null,
  category,
  title,
  body,
  targetTab = "",
  targetId = "",
  dedupeKey = null,
  allowSelf = false,
  data = {},
  skipDb = false
}) {
  if (!godId) return { skipped: true, reason: "NO_RECIPIENT" };
  if (!allowSelf && actorGodId && String(actorGodId) === String(godId)) {
    return { skipped: true, reason: "SELF_ACTION" };
  }

  const normalizedCat = normalizeCategory(category);
  const safeTargetTab = targetTab == null ? "" : String(targetTab);
  const rawTargetId = targetId == null ? "" : String(targetId).trim();
  const safeTargetId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTargetId)
    ? rawTargetId
    : null;
  const effectiveDedupe = dedupeKey || `${godId}:${normalizedCat}:${safeTargetId || ""}:${title}`;
  if (isDuplicate(effectiveDedupe)) {
    return { skipped: true, reason: "DUPLICATE" };
  }

  const enabled = await isCategoryEnabled(godId, normalizedCat, client);
  if (!enabled) {
    return { skipped: true, reason: "DISABLED_BY_PREFERENCE" };
  }

  const db = client || pool;
  let inserted = null;
  if (!skipDb) {
    try {
      const r = await db.query(
        `INSERT INTO notification (god_id, category, title, body, target_tab, target_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING notification_id, god_id, category, title, body, target_tab, target_id, is_read, created_at`,
        [godId, normalizedCat, String(title || "GOD'S TALES"), String(body || ""), safeTargetTab, safeTargetId]
      );
      inserted = r.rows[0] || null;
    } catch (err) {
      console.warn("[NOTIFY] DB insert failed:", err.message);
    }
  }

  const pushToUser = req?.app?.locals?.pushToUser;
  const tag = String(dedupeKey || inserted?.notification_id || `${normalizedCat}-${targetId || godId}`);
  const mergedData = {
    notificationId: inserted?.notification_id || "",
    category: normalizedCat,
    targetTab: targetTab || "",
    targetId: targetId || "",
    url: targetTab === "WHISPERS"
      ? "/?tab=HEAVENLY&sub=WHISPERS"
      : targetTab === "WORLDS" && targetId
        ? `/?tab=WORLDS&worldId=${encodeURIComponent(targetId)}`
        : "/",
    ...data
  };

  if (typeof pushToUser === "function") {
    pushToUser(String(godId), {
      type: "NOTIFICATION_CREATED",
      notification: inserted || {
        category: normalizedCat,
        title,
        body,
        target_tab: targetTab,
        target_id: targetId,
        created_at: new Date().toISOString()
      },
      tag
    });
  }

  // Fire-and-forget external OS push (Web Push / FCM)
  dispatchExternalPushes(godId, {
    title,
    body,
    category: normalizedCat,
    tag,
    data: mergedData
  }).catch(() => {});

  return { skipped: false, notification: inserted, category: normalizedCat };
}

function getPushConfigStatus() {
  const webEnabled = ensureVapid();
  return {
    webPushEnabled: webEnabled,
    vapidPublicKey: webEnabled ? (process.env.VAPID_PUBLIC_KEY || "").trim() : "",
    fcmEnabled: ensureFcm()
  };
}

module.exports = {
  NOTIFICATION_CATEGORIES,
  normalizeCategory,
  isCategoryEnabled,
  sendNotification,
  getPushConfigStatus,
  __resetDedupeForTests: () => recentDedupe.clear()
};
