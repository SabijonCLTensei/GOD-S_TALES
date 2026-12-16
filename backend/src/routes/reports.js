const express = require("express");
const { pool } = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const ALLOWED_TARGET_TYPES = new Set(["GOD", "AVATAR", "WORLD", "TALE", "MEDIA", "CONVO"]);

// POST /api/reports — Submit safety/moderation report
router.post("/", requireAuth, async (req, res) => {
  try {
    const { target_type, target_id, reason } = req.body;
    const normalizedType = String(target_type || "").toUpperCase();
    if (!ALLOWED_TARGET_TYPES.has(normalizedType) || !target_id || !reason || !reason.trim()) {
      return res.status(400).json({
        error: "Valid target_type (GOD, AVATAR, WORLD, TALE, MEDIA, CONVO), target_id, and reason are required."
      });
    }

    const ins = await pool.query(
      `INSERT INTO content_report (reporter_god_id, target_type, target_id, reason, status)
       VALUES ($1, $2, $3, $4, 'OPEN')
       RETURNING *`,
      [req.god.god_id, normalizedType, target_id, reason.trim()]
    );

    return res.status(201).json({
      message: "Report submitted to Platform Guardians for review.",
      report: ins.rows[0]
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to submit report." });
  }
});

module.exports = router;
