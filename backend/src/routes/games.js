const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/games — List approved PaaS mini-games + caller's own submissions
router.get("/", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;
    const [gamesRes, leadersRes] = await Promise.all([
      pool.query(
        `SELECT pg.*, g.godname AS creator_godname, c.name AS concept_name,
                (SELECT COUNT(*)::int FROM paas_game_play gp
                 WHERE gp.game_id = pg.game_id AND gp.player_god_id = $1
                   AND gp.dp_awarded > 0 AND gp.created_at >= NOW() - INTERVAL '24 hours') AS my_rewarded_wins_today
         FROM paas_game pg
         JOIN god g ON g.god_id = pg.creator_god_id
         LEFT JOIN concept c ON c.concept_id = pg.concept_id
         WHERE pg.status = 'APPROVED' OR pg.creator_god_id = $1
         ORDER BY CASE pg.status WHEN 'APPROVED' THEN 0 WHEN 'PENDING_APPROVAL' THEN 1 ELSE 2 END, pg.win_count DESC, pg.created_at DESC`,
        [viewerGodId]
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

    return res.json({
      games: gamesRes.rows,
      high_scores: leadersRes.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Celestial Game PaaS." });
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
      daily_win_cap
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "Game title is required." });
    }
    const mode = (runtime_type || "SANDBOX_HTML").toUpperCase();
    if (!["SANDBOX_HTML", "EXTERNAL_URL", "UPLOADED_HTML"].includes(mode)) {
      return res.status(400).json({ error: "Invalid runtime_type." });
    }
    if (mode === "SANDBOX_HTML" && (!html_bundle || !html_bundle.trim())) {
      return res.status(400).json({ error: "HTML/JS bundle code is required for SANDBOX_HTML games." });
    }
    if ((mode === "EXTERNAL_URL" || mode === "UPLOADED_HTML") && (!app_url || !app_url.trim())) {
      return res.status(400).json({ error: "App URL or uploaded HTML file is required." });
    }

    const reward = Math.min(25, Math.max(0, Number(dp_reward_per_win ?? 5)));
    const cap = Math.min(20, Math.max(1, parseInt(daily_win_cap ?? 5, 10) || 5));
    const baseSlug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game";
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    const created = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO paas_game
         (creator_god_id, title, slug, description, concept_id, runtime_type, app_url, html_bundle, dp_reward_per_win, daily_win_cap, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING_APPROVAL')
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
          cap
        ]
      );

      // Notify GOD administrators
      const admins = await client.query("SELECT god_id FROM god WHERE is_admin = TRUE AND status = 'ACTIVE'");
      for (const adm of admins.rows) {
        await client.query(
          `INSERT INTO notification (god_id, category, title, body)
           VALUES ($1, 'PAAS_GAME', 'New Game App Pending Approval', $2)`,
          [adm.god_id, `${req.god.godname} deployed "${title.trim()}" to the Celestial Game PaaS for your review.`]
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

// POST /api/games/:gameId/win — Claim win/play & award Divine Power (if APPROVED & under daily cap)
router.post("/:gameId/win", requireAuth, async (req, res) => {
  try {
    const { gameId } = req.params;
    const score = Math.max(0, parseInt(req.body?.score ?? 0, 10) || 0);
    const outcome = (req.body?.outcome || "WON").toUpperCase() === "PLAYED" ? "PLAYED" : "WON";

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

module.exports = router;
