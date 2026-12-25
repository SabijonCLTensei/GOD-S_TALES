const express = require("express");
const { pool } = require("../config/db");
const { logActivity } = require("../config/activity");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/stories — Active 24h Stories grouped by God (block-safe)
router.get("/", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;
    const rowsRes = await pool.query(
      `SELECT s.*, g.godname, gp.avatar_url, c.name AS concept_name,
              EXISTS(
                SELECT 1 FROM god_story_view sv
                WHERE sv.story_id = s.story_id AND sv.viewer_god_id = $1
              ) AS is_viewed
       FROM god_story s
       JOIN god g ON g.god_id = s.god_id
       LEFT JOIN god_profile gp ON gp.god_id = g.god_id
       LEFT JOIN concept c ON c.concept_id = s.concept_id
       WHERE s.expires_at > NOW()
         AND g.status = 'ACTIVE'
         AND NOT EXISTS (
           SELECT 1 FROM god_block gb
           WHERE (gb.blocker_god_id = $1 AND gb.blocked_god_id = g.god_id)
              OR (gb.blocker_god_id = g.god_id AND gb.blocked_god_id = $1)
         )
       ORDER BY s.created_at ASC`,
      [viewerGodId]
    );

    // Group stories by God
    const byGod = new Map();
    for (const row of rowsRes.rows) {
      if (!byGod.has(row.god_id)) {
        byGod.set(row.god_id, {
          god_id: row.god_id,
          godname: row.godname,
          avatar_url: row.avatar_url || "",
          has_unseen: false,
          stories: []
        });
      }
      const tray = byGod.get(row.god_id);
      if (!row.is_viewed) tray.has_unseen = true;
      tray.stories.push(row);
    }

    // Put viewer's own tray first, then unseen, then seen
    const trays = Array.from(byGod.values()).sort((a, b) => {
      if (a.god_id === viewerGodId) return -1;
      if (b.god_id === viewerGodId) return 1;
      if (a.has_unseen !== b.has_unseen) return a.has_unseen ? -1 : 1;
      return 0;
    });

    return res.json({ trays, stories: rowsRes.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load stories." });
  }
});

// POST /api/stories — Publish a 24h Story (IMAGE, VIDEO, or TEXT)
router.post("/", requireAuth, async (req, res) => {
  try {
    const { media_type, media_url, caption, concept_id, bg_gradient } = req.body || {};
    const type = String(media_type || (media_url ? "IMAGE" : "TEXT")).toUpperCase();
    if (!["IMAGE", "VIDEO", "TEXT"].includes(type)) {
      return res.status(400).json({ error: "media_type must be IMAGE, VIDEO, or TEXT." });
    }
    if (type !== "TEXT" && !String(media_url || "").trim()) {
      return res.status(400).json({ error: "media_url is required for IMAGE/VIDEO stories." });
    }
    if (type === "TEXT" && !String(caption || "").trim()) {
      return res.status(400).json({ error: "caption is required for TEXT stories." });
    }

    const ins = await pool.query(
      `INSERT INTO god_story (god_id, media_type, media_url, caption, concept_id, bg_gradient)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        req.god.god_id,
        type,
        String(media_url || "").trim(),
        String(caption || "").trim().slice(0, 500),
        concept_id || null,
        String(bg_gradient || "CELESTIAL_GOLD").slice(0, 64)
      ]
    );

    await logActivity({
      actorGodId: req.god.god_id,
      category: "POST",
      actionType: "STORY_CREATED",
      targetType: "STORY",
      targetId: ins.rows[0].story_id,
      targetOwnerGodId: req.god.god_id,
      title: `Published 24h ${type} Story`,
      summary: String(caption || "").trim().slice(0, 180)
    });

    return res.status(201).json({ message: "Story posted (live for 24 hours)!", story: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to post story." });
  }
});

// POST /api/stories/:storyId/view — Record unique view
router.post("/:storyId/view", requireAuth, async (req, res) => {
  try {
    const { storyId } = req.params;
    const ins = await pool.query(
      `INSERT INTO god_story_view (story_id, viewer_god_id)
       VALUES ($1, $2)
       ON CONFLICT (story_id, viewer_god_id) DO NOTHING
       RETURNING story_id`,
      [storyId, req.god.god_id]
    );
    if (ins.rows.length > 0) {
      await pool.query("UPDATE god_story SET view_count = view_count + 1 WHERE story_id = $1", [storyId]);
    }
    return res.json({ viewed: true, new_view: ins.rows.length > 0 });
  } catch (err) {
    return res.status(500).json({ error: "Failed to record story view." });
  }
});

// DELETE /api/stories/:storyId — Delete own story
router.delete("/:storyId", requireAuth, async (req, res) => {
  try {
    const del = await pool.query(
      "DELETE FROM god_story WHERE story_id = $1 AND (god_id = $2 OR $3 = TRUE) RETURNING story_id",
      [req.params.storyId, req.god.god_id, Boolean(req.god.is_admin)]
    );
    if (del.rows.length === 0) return res.status(404).json({ error: "Story not found or unauthorized." });
    await logActivity({
      actorGodId: req.god.god_id,
      category: "POST",
      actionType: "STORY_DELETED",
      targetType: "STORY",
      targetId: req.params.storyId,
      title: "Deleted 24h Story"
    });
    return res.json({ message: "Story deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete story." });
  }
});

module.exports = router;
