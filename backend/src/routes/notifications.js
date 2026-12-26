const express = require("express");
const { pool } = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const DEFAULT_CATEGORIES = [
  "PRIVATE_MESSAGE",
  "MISSED_CALL",
  "NEW_FOLLOWER",
  "FOLLOW_REQUEST",
  "LIKE",
  "COMMENT",
  "REPLY",
  "MENTION",
  "ECHO",
  "GIFT_RECEIVED",
  "LIVE_INVITATION",
  "LIVE_BROADCAST",
  "WORLD_INVITATION",
  "WORLD_UPDATE"
];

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

    return res.json({ preferences: map, categories: DEFAULT_CATEGORIES });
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

    await pool.query(
      `INSERT INTO user_notification_setting (god_id, category, enabled, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (god_id, category)
       DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()`,
      [godId, String(category).toUpperCase(), enabled]
    );

    return res.json({ message: "Notification preference updated.", category, enabled });
  } catch (err) {
    console.error("[POST /api/notifications/preferences]", err);
    return res.status(500).json({ error: "Failed to update notification preference." });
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
