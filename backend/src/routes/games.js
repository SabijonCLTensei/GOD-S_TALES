const express = require("express");
const crypto = require("crypto");
const { pool, withTransaction } = require("../config/db");
const { logActivity } = require("../config/activity");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

const ALLOWED_RUNTIMES = new Set([
  "SANDBOX_HTML",
  "EXTERNAL_URL",
  "UPLOADED_HTML",
  "WASM_WEB",
  "UNITY_WEBGL",
  "GODOT_HTML5"
]);

const ALLOWED_CATEGORIES = new Set([
  "FEATURED", "TRENDING", "ACTION", "PUZZLE", "CASUAL",
  "STRATEGY", "MULTIPLAYER", "ARCADE", "COMMUNITY"
]);

const ALLOWED_ORIENTATIONS = new Set(["RESPONSIVE", "PORTRAIT", "LANDSCAPE"]);

function isSafeGameUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return false;
  if (value.startsWith("/api/uploads/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// GET /api/games — List approved PaaS mini-games + caller's own submissions (searchable/filterable)
router.get("/", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;
    const category = String(req.query.category || "ALL").trim().toUpperCase();
    const q = String(req.query.q || "").trim();
    const sort = String(req.query.sort || "popular").trim().toLowerCase();

    const params = [viewerGodId];
    const conds = ["(pg.status = 'APPROVED' OR pg.creator_god_id = $1)"];
    if (category && category !== "ALL" && ALLOWED_CATEGORIES.has(category)) {
      params.push(category);
      conds.push(`pg.category = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conds.push(`(pg.title ILIKE $${params.length} OR pg.description ILIKE $${params.length})`);
    }
    const orderBy =
      sort === "newest"
        ? "pg.created_at DESC"
        : sort === "reward"
        ? "pg.dp_reward_per_win DESC, pg.win_count DESC"
        : "pg.win_count DESC, pg.play_count DESC, pg.created_at DESC";

    const [gamesRes, leadersRes] = await Promise.all([
      pool.query(
        `SELECT pg.*, g.godname AS creator_godname, c.name AS concept_name,
                (SELECT COUNT(*)::int FROM paas_game_play gp
                 WHERE gp.game_id = pg.game_id AND gp.player_god_id = $1
                   AND gp.dp_awarded > 0 AND gp.created_at >= NOW() - INTERVAL '24 hours') AS my_rewarded_wins_today
         FROM paas_game pg
         JOIN god g ON g.god_id = pg.creator_god_id
         LEFT JOIN concept c ON c.concept_id = pg.concept_id
         WHERE ${conds.join(" AND ")}
         ORDER BY CASE pg.status WHEN 'APPROVED' THEN 0 WHEN 'PENDING_APPROVAL' THEN 1 ELSE 2 END, ${orderBy}`,
        params
      ),
      pool.query(
        `SELECT gp.game_id, g.godname AS player_godname, MAX(gp.score)::int AS top_score,
                COUNT(*) FILTER (WHERE gp.outcome = 'WON')::int AS wins
         FROM paas_game_play gp
         JOIN god g ON g.god_id = gp.player_god_id
         GROUP BY gp.game_id, g.godname
         ORDER BY top_score DESC
         LIMIT 50`
      )
    ]);

    const games = gamesRes.rows.map((g) => ({
      ...g,
      runtime_supported: ALLOWED_RUNTIMES.has(String(g.runtime_type || "").toUpperCase())
    }));

    return res.json({
      games,
      high_scores: leadersRes.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Celestial Game PaaS." });
  }
});

// GET /api/games/leaderboards?period=daily|weekly|monthly|all&game_id=
router.get("/leaderboards", optionalAuth, async (req, res) => {
  try {
    const period = String(req.query.period || "all").toLowerCase();
    const gameId = String(req.query.game_id || "").trim();
    const params = [];
    const conds = ["1=1"];
    if (period === "daily") conds.push("gp.created_at >= NOW() - INTERVAL '24 hours'");
    else if (period === "weekly") conds.push("gp.created_at >= NOW() - INTERVAL '7 days'");
    else if (period === "monthly") conds.push("gp.created_at >= NOW() - INTERVAL '30 days'");
    if (gameId) {
      params.push(gameId);
      conds.push(`gp.game_id = $${params.length}`);
    }
    const rows = await pool.query(
      `SELECT gp.game_id, pg.title AS game_title, g.god_id AS player_god_id, g.godname AS player_godname,
              MAX(gp.score)::int AS top_score,
              COUNT(*) FILTER (WHERE gp.outcome = 'WON')::int AS wins,
              COALESCE(SUM(gp.dp_awarded), 0)::numeric AS total_dp_earned
       FROM paas_game_play gp
       JOIN paas_game pg ON pg.game_id = gp.game_id
       JOIN god g ON g.god_id = gp.player_god_id
       WHERE ${conds.join(" AND ")}
       GROUP BY gp.game_id, pg.title, g.god_id, g.godname
       ORDER BY top_score DESC, wins DESC
       LIMIT 50`,
      params
    );
    return res.json({ period, leaderboard: rows.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load game leaderboards." });
  }
});

// GET /api/games/history — Caller's recently played games and rewards
router.get("/history", requireAuth, async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || "30", 10) || 30));
    const rows = await pool.query(
      `SELECT gp.play_id, gp.game_id, gp.outcome, gp.score, gp.dp_awarded, gp.created_at,
              pg.title AS game_title, pg.category, pg.thumbnail_url
       FROM paas_game_play gp
       JOIN paas_game pg ON pg.game_id = gp.game_id
       WHERE gp.player_god_id = $1
       ORDER BY gp.created_at DESC
       LIMIT $2`,
      [req.god.god_id, limit]
    );
    return res.json({ history: rows.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load game history." });
  }
});

// POST /api/games — Any God submits a mini-game app (enters PENDING_APPROVAL for GOD review)
router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      title,
      description,
      concept_id,
      runtime_type,
      app_url,
      html_bundle,
      dp_reward_per_win,
      daily_win_cap,
      category,
      orientation,
      controls_hint,
      version,
      thumbnail_url,
      manifest
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "Game title is required." });
    }
    const mode = (runtime_type || "SANDBOX_HTML").toUpperCase();
    if (!ALLOWED_RUNTIMES.has(mode)) {
      return res.status(400).json({ error: `Invalid runtime_type. Supported: ${Array.from(ALLOWED_RUNTIMES).join(", ")}` });
    }
    if (mode === "SANDBOX_HTML" && (!html_bundle || !html_bundle.trim())) {
      return res.status(400).json({ error: "HTML/JS bundle code is required for SANDBOX_HTML games." });
    }
    if (mode !== "SANDBOX_HTML" && (!app_url || !app_url.trim())) {
      return res.status(400).json({ error: "App URL or uploaded package file is required for this runtime." });
    }
    if (mode !== "SANDBOX_HTML" && !isSafeGameUrl(app_url)) {
      return res.status(400).json({ error: "Invalid game URL. Only http(s) URLs or /api/uploads/ paths are allowed." });
    }

    const cleanCategory = ALLOWED_CATEGORIES.has(String(category || "CASUAL").toUpperCase())
      ? String(category || "CASUAL").toUpperCase()
      : "CASUAL";
    const cleanOrientation = ALLOWED_ORIENTATIONS.has(String(orientation || "RESPONSIVE").toUpperCase())
      ? String(orientation || "RESPONSIVE").toUpperCase()
      : "RESPONSIVE";
    const reward = Math.min(25, Math.max(0, Number(dp_reward_per_win ?? 5)));
    const cap = Math.min(20, Math.max(1, parseInt(daily_win_cap ?? 5, 10) || 5));
    const baseSlug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game";
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    const created = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO paas_game
         (creator_god_id, title, slug, description, concept_id, runtime_type, app_url, html_bundle, dp_reward_per_win, daily_win_cap, status,
          category, orientation, controls_hint, version, thumbnail_url, manifest)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING_APPROVAL', $11, $12, $13, $14, $15, $16::jsonb)
         RETURNING *`,
        [
          req.god.god_id,
          title.trim(),
          slug,
          (description || "").trim(),
          concept_id || null,
          mode,
          (app_url || "").trim(),
          html_bundle || "",
          reward,
          cap,
          cleanCategory,
          cleanOrientation,
          String(controls_hint || "").slice(0, 240),
          String(version || "1.0.0").slice(0, 24),
          String(thumbnail_url || "").trim(),
          JSON.stringify(manifest && typeof manifest === "object" ? manifest : { runtime: mode, orientation: cleanOrientation, entry: mode === "SANDBOX_HTML" ? "index.html" : app_url || "" })
        ]
      );

      await logActivity({
        actorGodId: req.god.god_id,
        category: "GAME",
        actionType: "GAME_SUBMITTED",
        targetType: "GAME",
        targetId: ins.rows[0].game_id,
        targetOwnerGodId: req.god.god_id,
        title: title.trim(),
        summary: `Submitted ${mode} game (${cleanCategory}) for GOD approval.`
      }, client);

      const admins = await client.query("SELECT god_id FROM god WHERE is_admin = TRUE AND status = 'ACTIVE'");
      for (const adm of admins.rows) {
        await client.query(
          `INSERT INTO notification (god_id, category, title, body, target_tab, target_id)
           VALUES ($1, 'PAAS_GAME', 'New Game App Pending Approval', $2, 'ADMIN', $3)`,
          [adm.god_id, `${req.god.godname} deployed "${title.trim()}" to the Celestial Game PaaS for your review.`, ins.rows[0].game_id]
        );
      }

      return ins.rows[0];
    });

    return res.status(201).json({
      message: "Game submitted to Celestial PaaS! Awaiting GOD approval before players can win DP.",
      game: created
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to deploy game app." });
  }
});

// POST /api/games/:gameId/session — Issue single-use server nonce for anti-replay reward verification
router.post("/:gameId/session", requireAuth, async (req, res) => {
  try {
    const { gameId } = req.params;
    const gRes = await pool.query("SELECT game_id, title, status FROM paas_game WHERE game_id = $1", [gameId]);
    if (gRes.rows.length === 0) return res.status(404).json({ error: "Game app not found." });

    const nonce = crypto.randomBytes(24).toString("hex");
    const ins = await pool.query(
      `INSERT INTO paas_game_session (game_id, player_god_id, nonce, status)
       VALUES ($1, $2, $3, 'ACTIVE')
       RETURNING session_id, game_id, nonce, status, created_at`,
      [gameId, req.god.god_id, nonce]
    );
    return res.status(201).json({ session: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to start game session." });
  }
});

// POST /api/games/:gameId/win — Claim win/play & award Divine Power (with optional single-use session anti-replay)
router.post("/:gameId/win", requireAuth, async (req, res) => {
  try {
    const { gameId } = req.params;
    const score = Math.min(1000000, Math.max(0, parseInt(req.body?.score ?? 0, 10) || 0));
    const outcome = (req.body?.outcome || "WON").toUpperCase() === "PLAYED" ? "PLAYED" : "WON";
    const sessionId = req.body?.session_id || null;
    const nonce = req.body?.nonce || null;

    const result = await withTransaction(async (client) => {
      const gRes = await client.query("SELECT * FROM paas_game WHERE game_id = $1 FOR UPDATE", [gameId]);
      if (gRes.rows.length === 0) {
        const err = new Error("Game app not found.");
        err.status = 404;
        throw err;
      }
      const game = gRes.rows[0];
      if (game.status !== "APPROVED") {
        const err = new Error("This game must be approved by GOD before awarding wins.");
        err.status = 403;
        throw err;
      }

      // Require single-use server-issued session nonce to prevent replay farming
      if (!sessionId || !nonce) {
        const err = new Error("A server-issued game session_id and nonce are required. Call POST /api/games/:gameId/session first.");
        err.status = 400;
        throw err;
      }
      const sRes = await client.query(
        `SELECT * FROM paas_game_session
         WHERE session_id = $1 AND game_id = $2 AND player_god_id = $3 AND nonce = $4
         FOR UPDATE`,
        [sessionId, gameId, req.god.god_id, nonce]
      );
      if (sRes.rows.length === 0) {
        const err = new Error("Invalid game session identifier.");
        err.status = 403;
        throw err;
      }
      if (sRes.rows[0].status !== "ACTIVE") {
        const err = new Error("Game session already claimed (replay rejected).");
        err.status = 409;
        throw err;
      }

      let dpAwarded = 0;
      let capReached = false;
      if (outcome === "WON" && Number(game.dp_reward_per_win) > 0) {
        const todayWins = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM paas_game_play
           WHERE game_id = $1 AND player_god_id = $2 AND dp_awarded > 0
             AND created_at >= NOW() - INTERVAL '24 hours'`,
          [gameId, req.god.god_id]
        );
        if (todayWins.rows[0].cnt < game.daily_win_cap) {
          dpAwarded = Number(game.dp_reward_per_win);
          await client.query(
            "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
            [dpAwarded, req.god.god_id]
          );
          await client.query(
            `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, reference_type, reference_id, note)
             VALUES ('GAME_WIN_REWARD', $1, $2, $2, 'PAAS_GAME', $3, $4)`,
            [req.god.god_id, dpAwarded, gameId, `Won "${game.title}" (Score: ${score})`]
          );
        } else {
          capReached = true;
        }
      }

      if (sessionId && nonce) {
        await client.query(
          `UPDATE paas_game_session SET status = 'COMPLETED', score = $1, dp_awarded = $2, completed_at = NOW()
           WHERE session_id = $3`,
          [score, dpAwarded, sessionId]
        );
      }

      const playIns = await client.query(
        `INSERT INTO paas_game_play (game_id, player_god_id, outcome, score, dp_awarded)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [gameId, req.god.god_id, outcome, score, dpAwarded]
      );

      await client.query(
        `UPDATE paas_game
         SET play_count = play_count + 1,
             win_count = win_count + $1,
             updated_at = NOW()
         WHERE game_id = $2`,
        [outcome === "WON" ? 1 : 0, gameId]
      );

      await logActivity({
        actorGodId: req.god.god_id,
        category: "GAME",
        actionType: outcome === "WON" ? "GAME_WON" : "GAME_PLAYED",
        targetType: "GAME",
        targetId: gameId,
        targetOwnerGodId: game.creator_god_id,
        title: game.title,
        summary: `Score: ${score}${dpAwarded > 0 ? ` • +${dpAwarded} DP earned` : ""}`,
        metadata: { score, outcome, dp_awarded: dpAwarded }
      }, client);

      if (dpAwarded > 0) {
        await logActivity({
          actorGodId: req.god.god_id,
          category: "DP",
          actionType: "GAME_WIN_REWARD",
          targetType: "GAME",
          targetId: gameId,
          targetOwnerGodId: req.god.god_id,
          title: `+${dpAwarded} DP from ${game.title}`,
          summary: `Game victory reward (Score: ${score})`,
          metadata: { amount: dpAwarded, score }
        }, client);
      }

      return {
        play: playIns.rows[0],
        dp_awarded: dpAwarded,
        daily_cap_reached: capReached,
        message: dpAwarded > 0
          ? `Victory in ${game.title}! +${dpAwarded} DP granted!`
          : capReached
          ? `Victory recorded! Daily DP win cap (${game.daily_win_cap}) reached for this game.`
          : "Match recorded!"
      };
    });

    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to record game result." });
  }
});

// DELETE /api/games/:gameId — Creator or Admin deletes a game app
router.delete("/:gameId", requireAuth, async (req, res) => {
  try {
    const del = await pool.query(
      "DELETE FROM paas_game WHERE game_id = $1 AND (creator_god_id = $2 OR $3 = TRUE) RETURNING game_id",
      [req.params.gameId, req.god.god_id, Boolean(req.god.is_admin)]
    );
    if (del.rows.length === 0) return res.status(404).json({ error: "Game not found or not authorized." });
    return res.json({ message: "Game deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete game." });
  }
});

module.exports = router;
