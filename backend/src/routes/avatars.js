const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { requireAuth, sanitizeAvatarDTO } = require("../middleware/auth");

const router = express.Router();

// POST /api/avatars — Confirmed Decision #2 & #4: Create World-specific Avatar & submit entry request
router.post("/", requireAuth, async (req, res) => {
  try {
    const { world_id, avatar_name, character_bio, assigned_concept_id, application_message } = req.body;
    if (!world_id || !avatar_name) {
      return res.status(400).json({ error: "Target World and Avatar name are required." });
    }

    const result = await withTransaction(async (client) => {
      const wRes = await client.query("SELECT * FROM world WHERE world_id = $1", [world_id]);
      if (wRes.rows.length === 0) {
        const err = new Error("World not found.");
        err.status = 404;
        throw err;
      }
      const world = wRes.rows[0];

      const avRes = await client.query(
        `INSERT INTO avatar (god_id, world_id, avatar_name, character_bio, assigned_concept_id, is_identity_revealed)
         VALUES ($1, $2, $3, $4, $5, FALSE)
         RETURNING *`,
        [req.god.god_id, world_id, avatar_name.trim(), character_bio || "", assigned_concept_id || null]
      );
      const avatar = avRes.rows[0];

      // Create pending entry request (Confirmed Decision #4)
      const reqRes = await client.query(
        `INSERT INTO world_entry_request (world_id, god_id, avatar_id, application_message, status)
         VALUES ($1, $2, $3, $4, 'PENDING')
         RETURNING *`,
        [world_id, req.god.god_id, avatar.avatar_id, application_message || "Requesting passage into your World."]
      );

      await client.query(
        `INSERT INTO avatar_history (avatar_id, world_id, event_type, summary, actor_label)
         VALUES ($1, $2, 'AVATAR_BORN', 'Avatar manifested and submitted entry request', $3)`,
        [avatar.avatar_id, world_id, avatar.avatar_name]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'WORLD_ENTRY_REQUEST', $2, $3)`,
        [
          world.creator_god_id,
          `New Entry Request in ${world.name}`,
          `An anonymous Avatar named "${avatar.avatar_name}" seeks entry into ${world.name}.`
        ]
      );

      return { avatar, request: reqRes.rows[0] };
    });

    return res.status(201).json({
      message: "Avatar created and entry request submitted for World Creator/Moderator approval.",
      avatar: sanitizeAvatarDTO(result.avatar, req.god.god_id),
      request: result.request
    });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "You already have an Avatar in this World, or that Avatar name is taken." });
    }
    return res.status(err.status || 500).json({ error: err.message || "Failed to create Avatar." });
  }
});

// POST /api/avatars/:avatarId/reveal — Confirmed Decision #7: Explicit authenticated identity disclosure
router.post("/:avatarId/reveal", requireAuth, async (req, res) => {
  try {
    const { avatarId } = req.params;
    const upd = await withTransaction(async (client) => {
      const avRes = await client.query(
        "SELECT * FROM avatar WHERE avatar_id = $1 AND god_id = $2 FOR UPDATE",
        [avatarId, req.god.god_id]
      );
      if (avRes.rows.length === 0) {
        const err = new Error("Avatar not found or you are not the owning God.");
        err.status = 404;
        throw err;
      }

      const revealed = await client.query(
        `UPDATE avatar SET is_identity_revealed = TRUE, revealed_at = NOW()
         WHERE avatar_id = $1 RETURNING *`,
        [avatarId]
      );

      await client.query(
        `INSERT INTO avatar_history (avatar_id, world_id, event_type, summary, actor_label)
         VALUES ($1, $2, 'IDENTITY_REVEALED', $3, $4)`,
        [avatarId, revealed.rows[0].world_id, `True divine identity revealed as ${req.god.godname}`, revealed.rows[0].avatar_name]
      );

      return revealed.rows[0];
    });

    return res.json({
      message: `Your Avatar "${upd.avatar_name}" has officially revealed your Godname (${req.god.godname}).`,
      avatar: sanitizeAvatarDTO({ ...upd, godname: req.god.godname }, req.god.god_id)
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to reveal Avatar identity." });
  }
});

// GET /api/avatars/:avatarId/history
router.get("/:avatarId/history", requireAuth, async (req, res) => {
  try {
    const hist = await pool.query(
      "SELECT * FROM avatar_history WHERE avatar_id = $1 ORDER BY created_at DESC",
      [req.params.avatarId]
    );
    return res.json({ history: hist.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Avatar history." });
  }
});

module.exports = router;
