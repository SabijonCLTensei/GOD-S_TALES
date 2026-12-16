const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/vault/bookmarks — Personal saved Tales, Media, Heavenly Posts & Games
router.get("/bookmarks", requireAuth, async (req, res) => {
  try {
    const rows = await pool.query(
      "SELECT * FROM god_bookmark WHERE god_id = $1 ORDER BY created_at DESC LIMIT 100",
      [req.god.god_id]
    );
    return res.json({ bookmarks: rows.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Cosmic Vault bookmarks." });
  }
});

// POST /api/vault/bookmarks — Toggle bookmark
router.post("/bookmarks", requireAuth, async (req, res) => {
  try {
    const { target_type, target_id, title, subtitle } = req.body || {};
    if (!target_type || !target_id) {
      return res.status(400).json({ error: "target_type and target_id are required." });
    }
    const existing = await pool.query(
      "SELECT bookmark_id FROM god_bookmark WHERE god_id = $1 AND target_type = $2 AND target_id = $3",
      [req.god.god_id, target_type, target_id]
    );
    if (existing.rows.length > 0) {
      await pool.query("DELETE FROM god_bookmark WHERE bookmark_id = $1", [existing.rows[0].bookmark_id]);
      return res.json({ saved: false, message: "Removed from Cosmic Vault." });
    }
    const ins = await pool.query(
      `INSERT INTO god_bookmark (god_id, target_type, target_id, title, subtitle)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.god.god_id, target_type, target_id, (title || "Saved Lore").slice(0, 180), (subtitle || "").slice(0, 180)]
    );
    return res.status(201).json({ saved: true, bookmark: ins.rows[0], message: "Saved to Cosmic Vault!" });
  } catch (err) {
    return res.status(500).json({ error: "Failed to toggle bookmark." });
  }
});

// GET /api/vault/checkin — Check daily blessing status
router.get("/checkin", requireAuth, async (req, res) => {
  try {
    const resRow = await pool.query(
      "SELECT streak_count, last_checkin_date, (last_checkin_date = CURRENT_DATE) AS claimed_today FROM god_checkin WHERE god_id = $1",
      [req.god.god_id]
    );
    if (resRow.rows.length === 0) {
      return res.json({ streak_count: 0, claimed_today: false });
    }
    return res.json(resRow.rows[0]);
  } catch (err) {
    return res.status(500).json({ error: "Failed to load check-in status." });
  }
});

// POST /api/vault/checkin — Claim +5 DP daily celestial check-in streak
router.post("/checkin", requireAuth, async (req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      const existing = await client.query("SELECT * FROM god_checkin WHERE god_id = $1 FOR UPDATE", [req.god.god_id]);
      const todayCheck = await client.query("SELECT CURRENT_DATE AS today, (CURRENT_DATE - INTERVAL '1 day')::date AS yesterday");
      const today = String(todayCheck.rows[0].today).slice(0, 10);
      const yesterday = String(todayCheck.rows[0].yesterday).slice(0, 10);

      let newStreak = 1;
      if (existing.rows.length > 0) {
        const lastDate = existing.rows[0].last_checkin_date
          ? String(existing.rows[0].last_checkin_date).slice(0, 10)
          : null;
        if (lastDate === today) {
          return { already_claimed: true, streak_count: existing.rows[0].streak_count, dp_awarded: 0 };
        }
        newStreak = lastDate === yesterday ? existing.rows[0].streak_count + 1 : 1;
        await client.query(
          "UPDATE god_checkin SET streak_count = $1, last_checkin_date = CURRENT_DATE, updated_at = NOW() WHERE god_id = $2",
          [newStreak, req.god.god_id]
        );
      } else {
        await client.query(
          "INSERT INTO god_checkin (god_id, streak_count, last_checkin_date) VALUES ($1, 1, CURRENT_DATE)",
          [req.god.god_id]
        );
      }

      const bonus = 5;
      await client.query(
        "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
        [bonus, req.god.god_id]
      );
      await client.query(
        `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
         VALUES ('DAILY_CHECKIN', $1, $2, $2, $3)`,
        [req.god.god_id, bonus, `Daily Celestial Blessing (Day ${newStreak} Streak)`]
      );
      return { already_claimed: false, streak_count: newStreak, dp_awarded: bonus };
    });

    return res.json({
      ...result,
      message: result.already_claimed
        ? `Already claimed today! (Day ${result.streak_count} streak)`
        : `Daily Celestial Blessing claimed! +${result.dp_awarded} DP (Day ${result.streak_count} streak)`
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to claim daily blessing." });
  }
});

module.exports = router;
