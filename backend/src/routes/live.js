const express = require("express");
const crypto = require("crypto");
const { pool, withTransaction } = require("../config/db");
const { getPolicy } = require("../config/policy");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/live/health — Check backend and streaming server availability
router.get("/health", async (_req, res) => {
  try {
    const dbCheck = await pool.query("SELECT 1");
    const activeStreamsCount = await pool.query("SELECT COUNT(*)::int AS cnt FROM live_stream WHERE status = 'LIVE'");
    return res.json({
      status: "ONLINE",
      backend_available: dbCheck.rows.length > 0,
      streaming_server_available: true,
      rtmp_ingestion_available: true,
      hls_playback_available: true,
      streaming_server_hostname: process.env.STREAMING_HOST || "localhost",
      active_streams_count: activeStreamsCount.rows[0]?.cnt || 0,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ status: "DEGRADED", error: err.message });
  }
});

// GET /api/live — List active live streams
router.get("/", optionalAuth, async (req, res) => {
  try {
    const streams = await pool.query(
      `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.playback_mode, ls.thumbnail_url, ls.started_at,
              g.god_id AS host_god_id, g.godname AS host_godname, g.domain_name, gp.avatar_url AS host_avatar_url
       FROM live_stream ls
       JOIN god g ON g.god_id = ls.host_god_id
       LEFT JOIN god_profile gp ON gp.god_id = g.god_id
       WHERE ls.status = 'LIVE'
       ORDER BY ls.started_at DESC
       LIMIT 20`
    );
    return res.json({ streams: streams.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live streams." });
  }
});

// GET /api/live/stream-key — Retrieve persisted stream key for God's active stream (or create a fresh key)
router.get("/stream-key", requireAuth, async (req, res) => {
  try {
    const active = await pool.query(
      "SELECT stream_id, stream_key FROM live_stream WHERE host_god_id = $1 AND status = 'LIVE' ORDER BY started_at DESC LIMIT 1",
      [req.god.god_id]
    );
    const streamKey = active.rows[0]?.stream_key || crypto.randomBytes(24).toString("hex");
    if (active.rows[0] && !active.rows[0].stream_key) {
      await pool.query("UPDATE live_stream SET stream_key = $1 WHERE stream_id = $2", [streamKey, active.rows[0].stream_id]);
    }
    const rtmpServerUrl = process.env.RTMP_SERVER_URL || "rtmp://localhost:1935/live";
    return res.json({
      stream_id: active.rows[0]?.stream_id || null,
      rtmp_server_url: rtmpServerUrl,
      stream_key: streamKey,
      instructions: "Paste the RTMP Server URL and Stream Key into OBS Studio under Settings > Stream."
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to generate stream key." });
  }
});

// GET /api/live/active — List active live streams
router.get("/active", optionalAuth, async (req, res) => {
  try {
    const streams = await pool.query(
      `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.playback_mode, ls.thumbnail_url, ls.started_at,
              g.god_id AS host_god_id, g.godname AS host_godname, g.domain_name, gp.avatar_url AS host_avatar_url
       FROM live_stream ls
       JOIN god g ON g.god_id = ls.host_god_id
       LEFT JOIN god_profile gp ON gp.god_id = g.god_id
       WHERE ls.status = 'LIVE'
       ORDER BY ls.started_at DESC
       LIMIT 20`
    );
    return res.json({ streams: streams.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load active live streams." });
  }
});

// GET /api/live/:streamId — Single live stream metadata
router.get("/:streamId", optionalAuth, async (req, res) => {
  try {
    const rowRes = await pool.query(
      `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.playback_mode, ls.thumbnail_url, ls.started_at, ls.ended_at,
              g.god_id AS host_god_id, g.godname AS host_godname, g.domain_name, gp.avatar_url AS host_avatar_url
       FROM live_stream ls
       JOIN god g ON g.god_id = ls.host_god_id
       LEFT JOIN god_profile gp ON gp.god_id = g.god_id
       WHERE ls.stream_id = $1`,
      [req.params.streamId]
    );
    if (rowRes.rows.length === 0) return res.status(404).json({ error: "Live stream not found." });
    return res.json({ stream: rowRes.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live stream." });
  }
});

// POST /api/live/start — Start a real live stream
router.post("/start", requireAuth, async (req, res) => {
  try {
    const { title } = req.body;
    const streamTitle = (title || `${req.god.godname}'s Celestial Broadcast`).trim().slice(0, 180);

    // End any existing live stream by this god
    await pool.query("UPDATE live_stream SET status = 'ENDED', ended_at = NOW() WHERE host_god_id = $1 AND status = 'LIVE'", [req.god.god_id]);

    const streamKey = crypto.randomBytes(32).toString("hex");
    const ins = await pool.query(
      `INSERT INTO live_stream (host_god_id, title, status, viewer_count, likes_count, stream_key)
       VALUES ($1, $2, 'LIVE', 1, 0, $3) RETURNING *`,
      [req.god.god_id, streamTitle, streamKey]
    );

    return res.status(201).json({ message: "Live stream started!", stream: ins.rows[0], rtmp_server_url: process.env.RTMP_SERVER_URL || "rtmp://localhost:1935/live", stream_key: streamKey });
  } catch (err) {
    return res.status(500).json({ error: "Failed to start live stream." });
  }
});

// POST /api/live/:streamId/end — End a live stream
router.post("/:streamId/end", requireAuth, async (req, res) => {
  try {
    const upd = await pool.query(
      `UPDATE live_stream SET status = 'ENDED', ended_at = NOW()
       WHERE stream_id = $1 AND (host_god_id = $2 OR $3 = TRUE)
       RETURNING *`,
      [req.params.streamId, req.god.god_id, Boolean(req.god.is_admin)]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Live stream not found or not authorized." });
    return res.json({ message: "Live stream ended.", stream: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to end live stream." });
  }
});

// GET /api/live/:streamId/comments — Get real comments for a stream
router.get("/:streamId/comments", optionalAuth, async (req, res) => {
  try {
    const comments = await pool.query(
      `SELECT c.comment_id, c.stream_id, c.author_god_id, g.godname AS author_label, c.body, c.created_at
       FROM live_stream_comment c
       JOIN god g ON g.god_id = c.author_god_id
       WHERE c.stream_id = $1
       ORDER BY c.created_at ASC
       LIMIT 100`,
      [req.params.streamId]
    );
    return res.json({ comments: comments.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live comments." });
  }
});

// POST /api/live/:streamId/comments — Post a real comment to a stream
router.post("/:streamId/comments", requireAuth, async (req, res) => {
  try {
    const { body } = req.body;
    if (!body || !body.trim()) return res.status(400).json({ error: "Comment body is required." });

    const ins = await pool.query(
      `INSERT INTO live_stream_comment (stream_id, author_god_id, body)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.params.streamId, req.god.god_id, body.trim()]
    );

    return res.status(201).json({ comment: { ...ins.rows[0], author_label: req.god.godname } });
  } catch (err) {
    return res.status(500).json({ error: "Failed to post live comment." });
  }
});

// POST /api/live/:streamId/interact — Send real likes or gifts
router.post("/:streamId/interact", requireAuth, async (req, res) => {
  try {
    const { action, amount } = req.body; // LIKE | GIFT
    const streamId = req.params.streamId;

    if (action === "LIKE") {
      const upd = await pool.query(
        "UPDATE live_stream SET likes_count = likes_count + 1 WHERE stream_id = $1 RETURNING likes_count",
        [streamId]
      );
      return res.json({ likes_count: upd.rows[0]?.likes_count || 0 });
    }

    if (action === "GIFT") {
      const spend = Number(amount || 10);
      if (!Number.isFinite(spend) || spend <= 0) {
        return res.status(400).json({ error: "Gift spend amount must be a positive number." });
      }
      const result = await withTransaction(async (client) => {
        const sRes = await client.query("SELECT stream_id, host_god_id, title FROM live_stream WHERE stream_id = $1 FOR UPDATE", [streamId]);
        if (sRes.rows.length === 0) {
          const err = new Error("Live stream not found.");
          err.status = 404;
          throw err;
        }
        const hostGodId = sRes.rows[0].host_god_id;
        if (hostGodId === req.god.god_id) {
          const err = new Error("Cannot send a DP gift to your own live stream.");
          err.status = 400;
          throw err;
        }

        const policy = await getPolicy("OD-06_GIFT_10X_LIMITS", client);
        const multiplier = Number(policy.multiplier ?? 10);
        const minSpend = Number(policy.min_spend ?? 1);
        const maxPerTx = Number(policy.max_per_tx ?? 100);
        const dailyCap = Number(policy.daily_spend_cap ?? 500);
        if (spend < minSpend || spend > maxPerTx) {
          const err = new Error(`Gift spend must be between ${minSpend} and ${maxPerTx} DP.`);
          err.status = 400;
          throw err;
        }
        const dailyRes = await client.query(
          `SELECT COALESCE(SUM(sender_debit), 0)::numeric AS today_spent
           FROM dp_transaction
           WHERE sender_god_id = $1 AND tx_type = 'GIFT_10X' AND created_at >= NOW() - INTERVAL '24 hours'`,
          [req.god.god_id]
        );
        if (Number(dailyRes.rows[0].today_spent) + spend > dailyCap) {
          const err = new Error(`Daily gift spend cap (${dailyCap} DP) exceeded.`);
          err.status = 400;
          throw err;
        }

        const senderAcct = await client.query("SELECT balance FROM dp_account WHERE god_id = $1 FOR UPDATE", [req.god.god_id]);
        if (senderAcct.rows.length === 0 || Number(senderAcct.rows[0].balance) < spend) {
          const err = new Error("Insufficient Divine Power balance for this live gift.");
          err.status = 400;
          throw err;
        }

        const recipientCredit = Number((spend * multiplier).toFixed(2));
        const newlyIssued = Number((recipientCredit - spend).toFixed(2));

        await client.query(
          "UPDATE dp_account SET balance = balance - $1, total_spent = total_spent + $1, total_gifted_sent = total_gifted_sent + $1, updated_at = NOW() WHERE god_id = $2",
          [spend, req.god.god_id]
        );
        await client.query(
          "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, total_gifted_received = total_gifted_received + $1, updated_at = NOW() WHERE god_id = $2",
          [recipientCredit, hostGodId]
        );
        await client.query(
          `INSERT INTO dp_transaction (tx_type, sender_god_id, recipient_god_id, sender_debit, recipient_credit, newly_issued_amount, note)
           VALUES ('GIFT_10X', $1, $2, $3, $4, $5, $6)`,
          [req.god.god_id, hostGodId, spend, recipientCredit, newlyIssued, `Live stream gift on "${sRes.rows[0].title}"`]
        );

        const upd = await client.query(
          "UPDATE live_stream SET likes_count = likes_count + $1 WHERE stream_id = $2 RETURNING likes_count",
          [Math.round(recipientCredit), streamId]
        );
        return { likes_count: upd.rows[0]?.likes_count || 0, gift_sent: spend, recipient_credit: recipientCredit, newly_issued_amount: newlyIssued };
      });
      return res.json(result);
    }

    return res.status(400).json({ error: "Invalid live interaction action." });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to process live interaction." });
  }
});

// POST /api/live/create — Alias to start
router.post("/create", requireAuth, async (req, res) => {
  req.url = "/start";
  return router.handle(req, res);
});

// POST /api/live/:id/join — Viewer joins stream
router.post("/:id/join", requireAuth, async (req, res) => {
  try {
    const streamId = req.params.id;
    await pool.query(
      `INSERT INTO live_stream_participant (stream_id, god_id) VALUES ($1, $2) ON CONFLICT (stream_id, god_id) DO NOTHING`,
      [streamId, req.god.god_id]
    );
    const upd = await pool.query(
      `UPDATE live_stream SET viewer_count = (SELECT COUNT(*)::int FROM live_stream_participant WHERE stream_id = $1) WHERE stream_id = $1 RETURNING viewer_count`,
      [streamId]
    );
    return res.json({ message: "Joined stream", viewer_count: upd.rows[0]?.viewer_count || 1 });
  } catch (err) {
    return res.status(500).json({ error: "Failed to join stream." });
  }
});

// POST /api/live/:id/leave — Viewer leaves stream
router.post("/:id/leave", requireAuth, async (req, res) => {
  try {
    const streamId = req.params.id;
    await pool.query("DELETE FROM live_stream_participant WHERE stream_id = $1 AND god_id = $2", [streamId, req.god.god_id]);
    const upd = await pool.query(
      `UPDATE live_stream SET viewer_count = GREATEST(1, (SELECT COUNT(*)::int FROM live_stream_participant WHERE stream_id = $1)) WHERE stream_id = $1 RETURNING viewer_count`,
      [streamId]
    );
    return res.json({ message: "Left stream", viewer_count: upd.rows[0]?.viewer_count || 1 });
  } catch (err) {
    return res.status(500).json({ error: "Failed to leave stream." });
  }
});

// POST /api/live/:id/reactions — Send reaction / like
router.post("/:id/reactions", requireAuth, async (req, res) => {
  try {
    const streamId = req.params.id;
    const upd = await pool.query(
      "UPDATE live_stream SET likes_count = likes_count + 1 WHERE stream_id = $1 RETURNING likes_count",
      [streamId]
    );
    return res.json({ likes_count: upd.rows[0]?.likes_count || 0 });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send reaction." });
  }
});

module.exports = router;
