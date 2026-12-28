const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { getAllPolicies } = require("../config/policy");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();

// GET /api/admin/overview — Creation, Destruction & Modification governance center
router.get("/overview", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [policies, pendingConcepts, reports, godsRes, auditLogs, gamesRes, dpOrdersRes, liveRes, metrics] = await Promise.all([
      getAllPolicies(),
      pool.query("SELECT * FROM concept WHERE status = 'PENDING' ORDER BY created_at ASC"),
      pool.query(
        `SELECT r.*, g.godname AS reporter_godname
         FROM content_report r
         JOIN god g ON g.god_id = r.reporter_god_id
         ORDER BY CASE r.status WHEN 'OPEN' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 50`
      ),
      pool.query(
        `SELECT g.god_id, g.godname, g.email, g.domain_name, g.status, g.is_admin, g.admin_aspect, dp.balance AS dp_balance
         FROM god g JOIN dp_account dp ON dp.god_id = g.god_id
         ORDER BY g.created_at DESC LIMIT 50`
      ),
      pool.query(
        `SELECT a.*, g.godname AS actor_godname
         FROM audit_log a
         LEFT JOIN god g ON g.god_id = a.actor_god_id
         ORDER BY a.created_at DESC LIMIT 50`
      ),
      pool.query(
        `SELECT pg.*, g.godname AS creator_godname
         FROM paas_game pg
         JOIN god g ON g.god_id = pg.creator_god_id
         ORDER BY CASE pg.status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, pg.created_at DESC`
      ),
      pool.query(
        `SELECT o.order_id, o.god_id, g.godname, o.dp_amount, o.php_amount, o.payment_provider, o.provider_tx_id, o.status, o.created_at, o.completed_at
         FROM dp_purchase_order o
         JOIN god g ON g.god_id = o.god_id
         ORDER BY o.created_at DESC LIMIT 50`
      ).catch(() => ({ rows: [] })),
      pool.query(
        `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.started_at, g.godname AS host_godname
         FROM live_stream ls
         JOIN god g ON g.god_id = ls.host_god_id
         ORDER BY ls.started_at DESC LIMIT 25`
      ).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM god) AS total_gods,
          (SELECT COUNT(*)::int FROM world WHERE status <> 'DELETED') AS total_worlds,
          (SELECT COUNT(*)::int FROM avatar) AS total_avatars,
          (SELECT COALESCE(SUM(newly_issued_amount), 0)::numeric FROM dp_transaction) AS total_issued_dp,
          (SELECT COUNT(*)::int FROM live_stream WHERE status = 'LIVE') AS active_lives,
          (SELECT COUNT(*)::int FROM content_report WHERE status = 'OPEN') AS open_reports
      `)
    ]);
    const { getPushConfigStatus } = require("../config/notify");
    return res.json({
      policies,
      pending_concepts: pendingConcepts.rows,
      reports: reports.rows,
      gods: godsRes.rows,
      audit_logs: auditLogs.rows,
      games: gamesRes.rows,
      dp_orders: dpOrdersRes.rows,
      live_streams: liveRes.rows,
      metrics: metrics.rows[0],
      system_status: {
        ...getPushConfigStatus(),
        paymongoConfigured: Boolean((process.env.PAYMONGO_SECRET_KEY || "").trim()),
        paymongoWebhookConfigured: Boolean((process.env.PAYMONGO_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || "").trim()),
        turnConfigured: Boolean((process.env.TURN_URL || "").trim()),
        dbMode: process.env.USE_EMBEDDED_DB === "true" ? "EMBEDDED_PG" : "POSTGRES"
      }
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Admin Console." });
  }
});

const ALLOWED_ADMIN_SETTINGS = new Set([
  "DP_PACKAGES",
  "MODE_CONFIG",
  "AUTOPLAY_CONFIG",
  "WHISPER_CONFIG",
  "LIVE_CONFIG",
  "OD-01_WORLD_CREATE_THRESHOLDS",
  "OD-02_WORLD_CREATE_LOGIC",
  "OD-01_WORLD_THRESHOLD",
  "OD-02_WORLD_COOLDOWN",
  "OD-03_ANGEL_FOLLOW_COST",
  "OD-04_POST_REWARD",
  "OD-04_REACTION_DAILY_CAP",
  "OD-05_DOMAIN_RENAME",
  "OD-05_RENAME_POLICY",
  "OD-06_GIFT_10X_LIMITS",
  "OD-07_UNFOLLOW_PENALTY",
  "OD-10_MEDIA_LIMITS"
]);

// PATCH /api/admin/policies/:key — MODIFICATION aspect: update allowlisted configurable rules only (never secrets)
router.patch("/policies/:key", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { key } = req.params;
    if (!ALLOWED_ADMIN_SETTINGS.has(key)) {
      return res.status(400).json({ error: `Setting key '${key}' is not configurable through the admin API.` });
    }
    const { value } = req.body;
    await pool.query(
      `INSERT INTO platform_setting (setting_key, setting_value, description, updated_by, updated_at)
       VALUES ($3, $1::jsonb, $4, $2, NOW())
       ON CONFLICT (setting_key)
       DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify(value), req.god.god_id, key, `Admin-configured ${key}`]
    );
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, 'MODIFICATION_POLICY_UPDATE', 'POLICY', $2, $3::jsonb)`,
      [req.god.god_id, key, JSON.stringify(value)]
    );
    return res.json({ message: `Policy ${key} updated.` });
  } catch (err) {
    console.error("[PATCH /api/admin/policies/:key]", err);
    return res.status(500).json({ error: "Failed to update policy." });
  }
});

// POST /api/admin/concepts/:conceptId/review — CREATION / DESTRUCTION aspect: approve or reject proposed concepts
router.post("/concepts/:conceptId/review", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { conceptId } = req.params;
    const { status } = req.body; // APPROVED | REJECTED
    if (!["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ error: "Status must be APPROVED or REJECTED." });
    }
    await pool.query(
      "UPDATE concept SET status = $1, approved_by = $2 WHERE concept_id = $3",
      [status, req.god.god_id, conceptId]
    );
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, $2, 'CONCEPT', $3, '{}'::jsonb)`,
      [req.god.god_id, status === "APPROVED" ? "CREATION_CONCEPT_APPROVED" : "DESTRUCTION_CONCEPT_REJECTED", conceptId]
    );
    return res.json({ message: `Concept marked as ${status}.` });
  } catch (err) {
    return res.status(500).json({ error: "Failed to review concept." });
  }
});

// POST /api/admin/concepts/relations — Approve new Concept Evolution / Combination recipe with cycle guard
router.post("/concepts/relations", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { source_concept_id, target_concept_id, relation_type, secondary_input_id } = req.body;
    if (!source_concept_id || !target_concept_id || source_concept_id === target_concept_id || secondary_input_id === target_concept_id) {
      return res.status(400).json({ error: "Valid distinct source and target concepts are required." });
    }
    // Multi-hop cycle guard: ensure target cannot already reach source or secondary_input
    const edgesRes = await pool.query("SELECT source_concept_id, secondary_input_id, target_concept_id FROM concept_relation");
    const adj = new Map();
    for (const e of edgesRes.rows) {
      if (!adj.has(e.source_concept_id)) adj.set(e.source_concept_id, []);
      adj.get(e.source_concept_id).push(e.target_concept_id);
      if (e.secondary_input_id) {
        if (!adj.has(e.secondary_input_id)) adj.set(e.secondary_input_id, []);
        adj.get(e.secondary_input_id).push(e.target_concept_id);
      }
    }
    const sources = new Set([source_concept_id, secondary_input_id].filter(Boolean));
    const visited = new Set();
    const stack = [target_concept_id];
    while (stack.length > 0) {
      const node = stack.pop();
      if (sources.has(node)) {
        return res.status(400).json({ error: "Cycle detected in concept lineage. Relation rejected." });
      }
      if (visited.has(node)) continue;
      visited.add(node);
      for (const next of adj.get(node) || []) {
        stack.push(next);
      }
    }
    const ins = await pool.query(
      `INSERT INTO concept_relation (source_concept_id, target_concept_id, relation_type, secondary_input_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [source_concept_id, target_concept_id, relation_type || "COMBINES_INTO", secondary_input_id || null]
    );
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, 'MODIFICATION_CONCEPT_RECIPE', 'CONCEPT', $2, $3::jsonb)`,
      [req.god.god_id, target_concept_id, JSON.stringify({ source_concept_id, secondary_input_id, relation_type })]
    );
    return res.status(201).json({ relation: ins.rows[0] });
  } catch (err) {
    return res.status(400).json({ error: "Failed to create concept relation." });
  }
});

// POST /api/admin/reports/:reportId/resolve — Resolve or dismiss content report
router.post("/reports/:reportId/resolve", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status, resolution_note } = req.body; // RESOLVED | DISMISSED
    if (!["RESOLVED", "DISMISSED"].includes(status)) {
      return res.status(400).json({ error: "Status must be RESOLVED or DISMISSED." });
    }
    const upd = await pool.query(
      `UPDATE content_report SET status = $1, resolved_by = $2, resolution_note = $3
       WHERE report_id = $4 RETURNING *`,
      [status, req.god.god_id, resolution_note || "", reportId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Report not found." });
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, 'MODERATION_REPORT_RESOLVED', 'REPORT', $2, $3::jsonb)`,
      [req.god.god_id, reportId, JSON.stringify({ status, resolution_note })]
    );
    return res.json({ report: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to resolve report." });
  }
});

// PATCH /api/admin/gods/:godId/status — Suspend or reactivate a God account
router.patch("/gods/:godId/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { godId } = req.params;
    const { status } = req.body; // ACTIVE | SUSPENDED
    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ error: "Status must be ACTIVE or SUSPENDED." });
    }
    if (godId === req.god.god_id) {
      return res.status(400).json({ error: "Administrators cannot suspend their own account." });
    }
    const upd = await withTransaction(async (client) => {
      const resGod = await client.query(
        "UPDATE god SET status = $1, updated_at = NOW() WHERE god_id = $2 RETURNING god_id, godname, status",
        [status, godId]
      );
      if (resGod.rows.length === 0) {
        const err = new Error("God not found.");
        err.status = 404;
        throw err;
      }
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, $2, 'GOD', $3, $4::jsonb)`,
        [req.god.god_id, status === "SUSPENDED" ? "DESTRUCTION_GOD_SUSPENDED" : "CREATION_GOD_REACTIVATED", godId, JSON.stringify({ status })]
      );
      return resGod.rows[0];
    });
    return res.json({ god: upd });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update God status." });
  }
});

// POST /api/admin/dp/adjust — CREATION / DESTRUCTION / MODIFICATION of Divine Power (DP)
router.post("/dp/adjust", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { target_god_id, action, amount, reason } = req.body || {};
    const mode = String(action || "").toUpperCase();
    const val = Number(amount);

    if (!target_god_id || !["CREATE", "ERASE", "MODIFY"].includes(mode)) {
      return res.status(400).json({ error: "target_god_id and action (CREATE | ERASE | MODIFY) are required." });
    }
    if (!Number.isFinite(val) || val < 0 || (mode !== "MODIFY" && val <= 0)) {
      return res.status(400).json({ error: "Provide a valid non-negative DP amount." });
    }

    const result = await withTransaction(async (client) => {
      const acctRes = await client.query(
        `SELECT dp.balance, g.godname FROM dp_account dp JOIN god g ON g.god_id = dp.god_id WHERE dp.god_id = $1 FOR UPDATE`,
        [target_god_id]
      );
      if (acctRes.rows.length === 0) {
        const err = new Error("Target God account not found.");
        err.status = 404;
        throw err;
      }

      const currentBal = Number(acctRes.rows[0].balance);
      const godname = acctRes.rows[0].godname;
      let nextBal = currentBal;
      let credit = 0;
      let debit = 0;
      let newlyIssued = 0;
      let auditType = "MODIFICATION_DP_SET";

      if (mode === "CREATE") {
        nextBal = Number((currentBal + val).toFixed(2));
        credit = val;
        newlyIssued = val;
        auditType = "CREATION_DP_MINTED";
      } else if (mode === "ERASE") {
        debit = Math.min(currentBal, val);
        nextBal = Number((currentBal - debit).toFixed(2));
        auditType = "DESTRUCTION_DP_ERASED";
      } else {
        nextBal = Number(val.toFixed(2));
        if (nextBal >= currentBal) {
          credit = Number((nextBal - currentBal).toFixed(2));
          newlyIssued = credit;
        } else {
          debit = Number((currentBal - nextBal).toFixed(2));
        }
        auditType = "MODIFICATION_DP_SET";
      }

      await client.query(
        `UPDATE dp_account
         SET balance = $1,
             total_earned = total_earned + $2,
             total_spent = total_spent + $3,
             updated_at = NOW()
         WHERE god_id = $4`,
        [nextBal, credit, debit, target_god_id]
      );

      const noteText = reason?.trim() || `GOD ${mode} Divine Power (${currentBal} → ${nextBal} DP)`;
      await client.query(
        `INSERT INTO dp_transaction (tx_type, sender_god_id, recipient_god_id, sender_debit, recipient_credit, newly_issued_amount, note)
         VALUES ('ADMIN_ADJUSTMENT', $1, $2, $3, $4, $5, $6)`,
        [debit > 0 ? target_god_id : req.god.god_id, target_god_id, debit, credit, newlyIssued, noteText]
      );

      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, $2, 'DP_ACCOUNT', $3, $4::jsonb)`,
        [req.god.god_id, auditType, target_god_id, JSON.stringify({ action: mode, old_balance: currentBal, new_balance: nextBal, reason: noteText })]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'DIVINE_POWER', $2, $3)`,
        [target_god_id, `GOD ${mode} Divine Power`, `${noteText}. New balance: ${nextBal} DP.`]
      );

      return { god_id: target_god_id, godname, old_balance: currentBal, new_balance: nextBal, action: mode };
    });

    return res.json({
      message: `Divine Power ${result.action} applied to ${result.godname}: ${result.old_balance} → ${result.new_balance} DP.`,
      ...result
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to adjust Divine Power." });
  }
});

// POST /api/admin/games/:gameId/review — GOD approves/rejects/suspends submitted PaaS mini-games
router.post("/games/:gameId/review", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { gameId } = req.params;
    const { status, review_note, dp_reward_per_win, daily_win_cap } = req.body || {};
    const nextStatus = String(status || "").toUpperCase();
    if (!["APPROVED", "REJECTED", "SUSPENDED"].includes(nextStatus)) {
      return res.status(400).json({ error: "Status must be APPROVED, REJECTED, or SUSPENDED." });
    }

    const game = await withTransaction(async (client) => {
      const existing = await client.query("SELECT * FROM paas_game WHERE game_id = $1 FOR UPDATE", [gameId]);
      if (existing.rows.length === 0) {
        const err = new Error("Game app not found.");
        err.status = 404;
        throw err;
      }
      const cur = existing.rows[0];
      const reward = dp_reward_per_win !== undefined ? Math.max(0, Number(dp_reward_per_win)) : cur.dp_reward_per_win;
      const cap = daily_win_cap !== undefined ? Math.max(1, parseInt(daily_win_cap, 10) || 5) : cur.daily_win_cap;

      const upd = await client.query(
        `UPDATE paas_game
         SET status = $1, approved_by = $2, review_note = $3, dp_reward_per_win = $4, daily_win_cap = $5, updated_at = NOW()
         WHERE game_id = $6 RETURNING *`,
        [nextStatus, req.god.god_id, (review_note || "").trim(), reward, cap, gameId]
      );

      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, $2, 'PAAS_GAME', $3, $4::jsonb)`,
        [
          req.god.god_id,
          nextStatus === "APPROVED" ? "CREATION_GAME_APPROVED" : "DESTRUCTION_GAME_REVIEWED",
          gameId,
          JSON.stringify({ status: nextStatus, dp_reward_per_win: reward })
        ]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'PAAS_GAME', $2, $3)`,
        [
          cur.creator_god_id,
          `Game App ${nextStatus}`,
          `GOD marked your PaaS game "${cur.title}" as ${nextStatus}. ${review_note || ""}`
        ]
      );
      return upd.rows[0];
    });

    return res.json({ message: `Game "${game.title}" marked as ${nextStatus}.`, game });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to review PaaS game." });
  }
});

// POST /api/admin/dp/orders/:orderId/refund — Authorized admin refund marker & ledger reversal
router.post("/dp/orders/:orderId/refund", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    const reason = String(req.body?.reason || "Admin refund").trim().slice(0, 180);
    const result = await withTransaction(async (client) => {
      const ordRes = await client.query(
        "SELECT * FROM dp_purchase_order WHERE order_id = $1 FOR UPDATE",
        [orderId]
      );
      if (ordRes.rows.length === 0) {
        const err = new Error("Order not found.");
        err.status = 404;
        throw err;
      }
      const order = ordRes.rows[0];
      if (order.status !== "COMPLETED") {
        const err = new Error("Only COMPLETED orders can be refunded.");
        err.status = 400;
        throw err;
      }
      const dpAmount = Number(order.dp_amount);
      await client.query(
        "UPDATE dp_purchase_order SET status = 'REFUNDED' WHERE order_id = $1",
        [orderId]
      );
      await client.query(
        "UPDATE dp_account SET balance = GREATEST(0, balance - $1), updated_at = NOW() WHERE god_id = $2",
        [dpAmount, order.god_id]
      );
      await client.query(
        `INSERT INTO dp_transaction (idempotency_key, tx_type, sender_god_id, sender_debit, newly_issued_amount, note)
         VALUES ($1, 'ADMIN_ERASE', $2, $3, $4, $5)`,
        [`REFUND_${orderId}`, order.god_id, dpAmount, -dpAmount, `Refunded DP order ${orderId}: ${reason}`]
      );
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, 'DP_ORDER_REFUND', 'DP_ORDER', $2, $3::jsonb)`,
        [req.god.god_id, orderId, JSON.stringify({ dp_amount: dpAmount, php_amount: order.php_amount, reason })]
      );
      return { order_id: orderId, dp_reversed: dpAmount };
    });
    return res.json({ message: `Order refunded (-${result.dp_reversed} DP).`, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to refund order." });
  }
});

module.exports = router;
