const express = require("express");
const { pool } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const {
  NOTIFICATION_CATEGORIES,
  getPushConfigStatus,
  normalizeCategory
} = require("../config/notify");

const router = express.Router();

const DEFAULT_CATEGORIES = NOTIFICATION_CATEGORIES.map((c) => c.key);

// GET /api/notifications/vapid-public-key — Public key for Web Push subscription
router.get("/vapid-public-key", (_req, res) => {
  const status = getPushConfigStatus();
  return res.json({
    enabled: status.webPushEnabled,
    publicKey: status.vapidPublicKey,
    fcmEnabled: status.fcmEnabled
  });
});

// GET /api/notifications/preferences — Get user's notification settings
router.get("/preferences", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const r = await pool.query(
      "SELECT category, enabled FROM user_notification_setting WHERE god_id = $1",
      [godId]
    );

    const map = {};
    for (const c of DEFAULT_CATEGORIES) {
      map[c] = true; // default enabled
    }
    for (const row of r.rows) {
      map[row.category] = row.enabled;
    }

    return res.json({
      preferences: map,
      categories: DEFAULT_CATEGORIES,
      categoryMeta: NOTIFICATION_CATEGORIES,
      push: getPushConfigStatus()
    });
  } catch (err) {
    console.error("[GET /api/notifications/preferences]", err);
    return res.status(500).json({ error: "Failed to fetch notification preferences." });
  }
});

// POST /api/notifications/preferences — Update category preference
router.post("/preferences", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const { category, enabled } = req.body || {};
    if (!category || typeof enabled !== "boolean") {
      return res.status(400).json({ error: "category and boolean enabled are required." });
    }

    const cat = normalizeCategory(category);
    await pool.query(
      `INSERT INTO user_notification_setting (god_id, category, enabled, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (god_id, category)
       DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()`,
      [godId, cat, enabled]
    );

    return res.json({ message: "Notification preference updated.", category: cat, enabled });
  } catch (err) {
    console.error("[POST /api/notifications/preferences]", err);
    return res.status(500).json({ error: "Failed to update notification preference." });
  }
});

// POST /api/notifications/preferences/bulk — Update multiple categories at once
router.post("/preferences/bulk", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const { preferences } = req.body || {};
    if (!preferences || typeof preferences !== "object") {
      return res.status(400).json({ error: "preferences object is required." });
    }

    for (const [k, v] of Object.entries(preferences)) {
      if (typeof v !== "boolean") continue;
      const cat = normalizeCategory(k);
      await pool.query(
        `INSERT INTO user_notification_setting (god_id, category, enabled, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (god_id, category)
         DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()`,
        [godId, cat, v]
      );
    }

    return res.json({ message: "Notification preferences updated." });
  } catch (err) {
    console.error("[POST /api/notifications/preferences/bulk]", err);
    return res.status(500).json({ error: "Failed to update notification preferences." });
  }
});

// POST /api/notifications/push-token — Register push subscription / device token
router.post("/push-token", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const { endpoint, keys, platform } = req.body || {};
    if (!endpoint) {
      return res.status(400).json({ error: "Push endpoint or token is required." });
    }

    const plat = String(platform || "WEB").toUpperCase();
    const keysJson = JSON.stringify(keys || {});

    await pool.query(
      `INSERT INTO user_push_subscription (god_id, endpoint, keys_json, platform, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (god_id, endpoint)
       DO UPDATE SET keys_json = EXCLUDED.keys_json, platform = EXCLUDED.platform, updated_at = NOW()`,
      [godId, String(endpoint), keysJson, plat]
    );

    return res.status(201).json({ message: "Push token registered successfully." });
  } catch (err) {
    console.error("[POST /api/notifications/push-token]", err);
    return res.status(500).json({ error: "Failed to register push token." });
  }
});

// DELETE /api/notifications/push-token — Unregister device token
router.delete("/push-token", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const { endpoint } = req.body || {};
    if (!endpoint) return res.status(400).json({ error: "Endpoint required." });

    await pool.query(
      "DELETE FROM user_push_subscription WHERE god_id = $1 AND endpoint = $2",
      [godId, String(endpoint)]
    );

    return res.json({ message: "Push subscription removed." });
  } catch (err) {
    console.error("[DELETE /api/notifications/push-token]", err);
    return res.status(500).json({ error: "Failed to remove push subscription." });
  }
});

module.exports = router;
