const express = require("express");
const { pool } = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

function parsePaging(query) {
  const page = Math.max(1, parseInt(query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit || "30", 10) || 30));
  return { page, limit, offset: (page - 1) * limit };
}

// GET /api/activity — Paginated personal activity history (strictly scoped to caller)
router.get("/", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const { page, limit, offset } = parsePaging(req.query);
    const category = String(req.query.category || "ALL").trim().toUpperCase();
    const q = String(req.query.q || "").trim();
    const fromDate = String(req.query.from || "").trim();
    const toDate = String(req.query.to || "").trim();

    const params = [godId];
    const conds = ["ua.actor_god_id = $1"];

    if (category && category !== "ALL") {
      params.push(category);
      conds.push(`ua.category = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conds.push(`(ua.title ILIKE $${params.length} OR ua.summary ILIKE $${params.length} OR ua.action_type ILIKE $${params.length})`);
    }
    if (fromDate) {
      params.push(fromDate);
      conds.push(`ua.created_at >= $${params.length}::timestamptz`);
    }
    if (toDate) {
      params.push(toDate);
      conds.push(`ua.created_at <= $${params.length}::timestamptz`);
    }

    const where = conds.join(" AND ");
    const [countRes, rowsRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM user_activity ua WHERE ${where}`, params),
      pool.query(
        `SELECT ua.*, g.godname AS target_owner_godname
         FROM user_activity ua
         LEFT JOIN god g ON g.god_id = ua.target_owner_god_id
         WHERE ${where}
         ORDER BY ua.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      )
    ]);

    const total = countRes.rows[0]?.total || 0;
    return res.json({
      items: rowsRes.rows,
      page,
      limit,
      total,
      has_more: offset + rowsRes.rows.length < total
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load activity history." });
  }
});

// GET /api/activity/live/mine — Caller's own live-stream interactions (comments, likes, gifts, joins)
router.get("/live/mine", requireAuth, async (req, res) => {
  try {
    const { page, limit, offset } = parsePaging(req.query);
    const type = String(req.query.type || "ALL").trim().toUpperCase();
    const params = [req.god.god_id];
    const conds = ["lil.actor_god_id = $1"];
    if (type && type !== "ALL") {
      params.push(type);
      conds.push(`lil.interaction_type = $${params.length}`);
    }
    const where = conds.join(" AND ");

    const [countRes, rowsRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM live_interaction_log lil WHERE ${where}`, params),
      pool.query(
        `SELECT lil.*, ls.title AS stream_title, ls.status AS stream_status, hg.godname AS host_godname
         FROM live_interaction_log lil
         LEFT JOIN live_stream ls ON ls.stream_id = lil.stream_id
         LEFT JOIN god hg ON hg.god_id = lil.host_god_id
         WHERE ${where}
         ORDER BY lil.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      )
    ]);
    const total = countRes.rows[0]?.total || 0;
    return res.json({ items: rowsRes.rows, page, limit, total, has_more: offset + rowsRes.rows.length < total });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load your live interaction history." });
  }
});

// GET /api/activity/live/hosted — Host-only private analytics & interaction records across broadcasts
router.get("/live/hosted", requireAuth, async (req, res) => {
  try {
    const { page, limit, offset } = parsePaging(req.query);
    const streamId = String(req.query.stream_id || "").trim();
    const type = String(req.query.type || "ALL").trim().toUpperCase();
    const actorQuery = String(req.query.actor || "").trim();
    const fromDate = String(req.query.from || "").trim();
    const toDate = String(req.query.to || "").trim();
    const requestedHostId = String(req.query.host_god_id || "").trim();

    // Only owning host or platform admin may access private host broadcast analytics
    let hostGodId = req.god.god_id;
    if (requestedHostId && requestedHostId !== req.god.god_id) {
      if (!req.god.is_admin) {
        return res.status(403).json({ error: "Private host broadcast analytics are restricted to the owning host or administrators." });
      }
      hostGodId = requestedHostId;
    }

    const params = [hostGodId];
    const conds = ["lil.host_god_id = $1"];
    if (streamId) {
      params.push(streamId);
      conds.push(`lil.stream_id = $${params.length}`);
    }
    if (type && type !== "ALL") {
      params.push(type);
      conds.push(`lil.interaction_type = $${params.length}`);
    }
    if (actorQuery) {
      params.push(`%${actorQuery}%`);
      conds.push(`ag.godname ILIKE $${params.length}`);
    }
    if (fromDate) {
      params.push(fromDate);
      conds.push(`lil.created_at >= $${params.length}::timestamptz`);
    }
    if (toDate) {
      params.push(toDate);
      conds.push(`lil.created_at <= $${params.length}::timestamptz`);
    }

    const where = conds.join(" AND ");
    const [streamsRes, countRes, rowsRes, summaryRes] = await Promise.all([
      pool.query(
        `SELECT stream_id, title, status, viewer_count, likes_count, started_at, ended_at
         FROM live_stream
         WHERE host_god_id = $1
         ORDER BY started_at DESC
         LIMIT 50`,
        [hostGodId]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM live_interaction_log lil
         JOIN god ag ON ag.god_id = lil.actor_god_id
         WHERE ${where}`,
        params
      ),
      pool.query(
        `SELECT lil.*, ls.title AS stream_title, ls.status AS stream_status, ag.godname AS actor_godname
         FROM live_interaction_log lil
         JOIN god ag ON ag.god_id = lil.actor_god_id
         LEFT JOIN live_stream ls ON ls.stream_id = lil.stream_id
         WHERE ${where}
         ORDER BY lil.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE interaction_type = 'COMMENT')::int AS total_comments,
           COUNT(*) FILTER (WHERE interaction_type = 'LIKE')::int AS total_likes,
           COUNT(*) FILTER (WHERE interaction_type = 'GIFT')::int AS total_gifts,
           COUNT(*) FILTER (WHERE interaction_type = 'JOIN')::int AS total_joins,
           COALESCE(SUM(dp_spent), 0)::numeric AS total_dp_spent
         FROM live_interaction_log
         WHERE host_god_id = $1`,
        [hostGodId]
      )
    ]);

    const total = countRes.rows[0]?.total || 0;
    return res.json({
      streams: streamsRes.rows,
      summary: summaryRes.rows[0] || {},
      items: rowsRes.rows,
      page,
      limit,
      total,
      has_more: offset + rowsRes.rows.length < total
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load hosted live analytics." });
  }
});

// GET /api/activity/content — Caller's own published content across posts, videos, echoes, stories, games & comments
router.get("/content", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const [postsRes, storiesRes, gamesRes, commentsRes] = await Promise.all([
      pool.query(
        `SELECT post_id, title, body, post_type, media_url, visibility, echo_target_type, echo_target_id, likes_count, created_at
         FROM heavenly_post
         WHERE author_god_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [godId]
      ),
      pool.query(
        `SELECT story_id, media_type, media_url, caption, view_count, created_at, expires_at
         FROM god_story
         WHERE god_id = $1
         ORDER BY created_at DESC LIMIT 30`,
        [godId]
      ),
      pool.query(
        `SELECT game_id, title, category, runtime_type, status, dp_reward_per_win, play_count, win_count, created_at
         FROM paas_game
         WHERE creator_god_id = $1
         ORDER BY created_at DESC LIMIT 30`,
        [godId]
      ),
      pool.query(
        `SELECT c.comment_id, c.post_id, c.body, c.created_at, hp.title AS post_title
         FROM heavenly_post_comment c
         LEFT JOIN heavenly_post hp ON hp.post_id = c.post_id
         WHERE c.author_god_id = $1
         ORDER BY c.created_at DESC LIMIT 50`,
        [godId]
      )
    ]);
    return res.json({
      posts: postsRes.rows,
      videos: postsRes.rows.filter((p) => p.post_type === "VIDEO"),
      echoes: postsRes.rows.filter((p) => Boolean(p.echo_target_id)),
      stories: storiesRes.rows,
      games: gamesRes.rows,
      comments: commentsRes.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load content history." });
  }
});

module.exports = router;
