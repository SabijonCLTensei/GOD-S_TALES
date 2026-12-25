const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { getPolicy } = require("../config/policy");
const { logActivity } = require("../config/activity");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/dp/ledger — Balance and immutable transaction ledger
router.get("/ledger", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const [acct, txs, giftPolicy] = await Promise.all([
      pool.query("SELECT * FROM dp_account WHERE god_id = $1", [godId]),
      pool.query(
        `SELECT t.*, s.godname AS sender_godname, r.godname AS recipient_godname
         FROM dp_transaction t
         LEFT JOIN god s ON s.god_id = t.sender_god_id
         LEFT JOIN god r ON r.god_id = t.recipient_god_id
         WHERE t.sender_god_id = $1 OR t.recipient_god_id = $1
         ORDER BY t.created_at DESC
         LIMIT 100`,
        [godId]
      ),
      getPolicy("OD-06_GIFT_10X_LIMITS")
    ]);
    return res.json({
      account: acct.rows[0],
      transactions: txs.rows,
      gift_policy: giftPolicy
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch Divine Power ledger." });
  }
});

// POST /api/dp/gift — Confirmed Decision #5: 10:100 DP Gift Rule (Spend X -> Recipient gets 10X, 9X newly issued)
router.post("/gift", requireAuth, async (req, res) => {
  try {
    const { recipient_god_id, spend_amount, idempotency_key, note } = req.body;
    const senderGodId = req.god.god_id;
    const spend = Number(spend_amount);

    if (!recipient_god_id || recipient_god_id === senderGodId) {
      return res.status(400).json({ error: "Valid recipient God is required." });
    }
    if (!Number.isFinite(spend) || spend <= 0) {
      return res.status(400).json({ error: "Gift spend amount must be a positive number." });
    }

    const txRecord = await withTransaction(async (client) => {
      // Idempotency protection against double clicks
      if (idempotency_key) {
        const dup = await client.query("SELECT * FROM dp_transaction WHERE idempotency_key = $1", [idempotency_key]);
        if (dup.rows.length > 0) return dup.rows[0];
      }

      const policy = await getPolicy("OD-06_GIFT_10X_LIMITS", client);
      const multiplier = Number(policy.multiplier ?? 10);
      const minSpend = Number(policy.min_spend ?? 1);
      const maxPerTx = Number(policy.max_per_tx ?? 100);
      const dailyCap = Number(policy.daily_spend_cap ?? 500);

      if (spend < minSpend) {
        const err = new Error(`Minimum single gift spend is ${minSpend} DP.`);
        err.status = 400;
        throw err;
      }

      if (spend > maxPerTx) {
        const err = new Error(`Maximum single gift spend is ${maxPerTx} DP (delivers ${maxPerTx * multiplier} DP).`);
        err.status = 400;
        throw err;
      }

      const dailyRes = await client.query(
        `SELECT COALESCE(SUM(sender_debit), 0)::numeric AS today_spent
         FROM dp_transaction
         WHERE sender_god_id = $1 AND tx_type = 'GIFT_10X' AND created_at >= NOW() - INTERVAL '24 hours'`,
        [senderGodId]
      );
      if (Number(dailyRes.rows[0].today_spent) + spend > dailyCap) {
        const err = new Error(`Daily gift spend cap (${dailyCap} DP) exceeded.`);
        err.status = 400;
        throw err;
      }

      const senderAcct = await client.query("SELECT balance FROM dp_account WHERE god_id = $1 FOR UPDATE", [senderGodId]);
      if (senderAcct.rows.length === 0 || Number(senderAcct.rows[0].balance) < spend) {
        const err = new Error("Insufficient Divine Power balance for this gift.");
        err.status = 400;
        throw err;
      }

      const recipientCheck = await client.query("SELECT god_id, godname FROM god WHERE god_id = $1", [recipient_god_id]);
      if (recipientCheck.rows.length === 0) {
        const err = new Error("Recipient God does not exist.");
        err.status = 404;
        throw err;
      }

      const recipientCredit = Number((spend * multiplier).toFixed(2));
      const newlyIssued = Number((recipientCredit - spend).toFixed(2));

      await client.query(
        `UPDATE dp_account
         SET balance = balance - $1, total_spent = total_spent + $1, total_gifted_sent = total_gifted_sent + $1, updated_at = NOW()
         WHERE god_id = $2`,
        [spend, senderGodId]
      );

      await client.query(
        `UPDATE dp_account
         SET balance = balance + $1, total_earned = total_earned + $1, total_gifted_received = total_gifted_received + $1, updated_at = NOW()
         WHERE god_id = $2`,
        [recipientCredit, recipient_god_id]
      );

      const ins = await client.query(
        `INSERT INTO dp_transaction
         (idempotency_key, tx_type, sender_god_id, recipient_god_id, sender_debit, recipient_credit, newly_issued_amount, note)
         VALUES ($1, 'GIFT_10X', $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          idempotency_key || null,
          senderGodId,
          recipient_god_id,
          spend,
          recipientCredit,
          newlyIssued,
          note || `Divine Blessing Gift (${spend} DP spent -> ${recipientCredit} DP received; ${newlyIssued} DP newly issued)`
        ]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'DP_GIFT', 'Divine Power Blessing Received!', $2)`,
        [recipient_god_id, `${req.god.godname} gifted you ${spend} DP, multiplied 10x into +${recipientCredit} DP!`]
      );

      await logActivity({
        actorGodId: senderGodId,
        category: "GIFT",
        actionType: "GIFT_10X_SENT",
        targetType: "GOD",
        targetId: recipient_god_id,
        targetOwnerGodId: recipient_god_id,
        title: `Sent ${spend} DP Blessing (+${recipientCredit} DP)`,
        summary: note || `10:100 DP gift to ${recipientCheck.rows[0].godname}`,
        metadata: { spend, recipient_credit: recipientCredit, newly_issued: newlyIssued }
      }, client);

      await logActivity({
        actorGodId: recipient_god_id,
        category: "GIFT",
        actionType: "GIFT_10X_RECEIVED",
        targetType: "GOD",
        targetId: senderGodId,
        targetOwnerGodId: senderGodId,
        title: `Received +${recipientCredit} DP Blessing`,
        summary: `${req.god.godname} gifted ${spend} DP (multiplied 10x)`,
        metadata: { spend, recipient_credit: recipientCredit, newly_issued: newlyIssued }
      }, client);

      return ins.rows[0];
    });

    return res.status(201).json({
      message: `Gift sent: -${txRecord.sender_debit} DP from your balance, +${txRecord.recipient_credit} DP to recipient (${txRecord.newly_issued_amount} DP newly issued).`,
      transaction: txRecord
    });
  } catch (err) {
    if (err.code === "23505" && req.body?.idempotency_key) {
      const existing = await pool.query(
        "SELECT * FROM dp_transaction WHERE idempotency_key = $1",
        [req.body.idempotency_key]
      );
      if (existing.rows.length > 0) {
        const txRecord = existing.rows[0];
        return res.status(200).json({
          message: `Gift already processed: -${txRecord.sender_debit} DP from your balance, +${txRecord.recipient_credit} DP to recipient (${txRecord.newly_issued_amount} DP newly issued).`,
          transaction: txRecord,
          idempotent_replay: true
        });
      }
    }
    return res.status(err.status || 500).json({ error: err.message || "Failed to send DP gift." });
  }
});

module.exports = router;
