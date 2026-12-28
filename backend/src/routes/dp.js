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

const DEFAULT_DP_PACKAGES = [
  { package_id: "DP_10K", dp_amount: 10000, php_amount: 100.00, title: "10,000 DP", description: "₱100 PHP — Basic Divine Spark", enabled: true },
  { package_id: "DP_50K", dp_amount: 50000, php_amount: 450.00, title: "50,000 DP", description: "₱450 PHP — Realm Builder (10% Bonus)", enabled: true },
  { package_id: "DP_100K", dp_amount: 100000, php_amount: 800.00, title: "100,000 DP", description: "₱800 PHP — Celestial Supreme (20% Bonus)", enabled: true }
];

async function getConfiguredPackages() {
  try {
    const r = await pool.query(
      "SELECT setting_value FROM platform_setting WHERE setting_key = 'DP_PACKAGES' LIMIT 1"
    );
    const val = r.rows[0]?.setting_value;
    if (Array.isArray(val) && val.length > 0) {
      return val.filter((p) => p && p.enabled !== false);
    }
  } catch (_) {}
  return DEFAULT_DP_PACKAGES;
}

function getWebhookSecret() {
  return (process.env.PAYMONGO_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || "").trim();
}

function verifyWebhookSignature(rawPayload, signatureHeader, secret) {
  if (!secret || !signatureHeader) return false;
  const crypto = require("crypto");
  // Support raw hex HMAC-SHA256 or PayMongo-style "t=...,te=...,li=..." header
  let candidate = String(signatureHeader).trim();
  let signedBody = rawPayload;
  if (candidate.includes("te=") || candidate.includes("li=")) {
    const parts = {};
    candidate.split(",").forEach((kv) => {
      const [k, v] = kv.split("=");
      if (k && v) parts[k.trim()] = v.trim();
    });
    const ts = parts.t || "";
    candidate = parts.li || parts.te || "";
    signedBody = `${ts}.${rawPayload}`;
  }
  const expected = crypto.createHmac("sha256", secret).update(signedBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(candidate, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// GET /api/dp/packages — Configurable DP purchasing packages (Admin-managed via platform_setting)
router.get("/packages", async (_req, res) => {
  const packages = await getConfiguredPackages();
  const providerConfigured = Boolean((process.env.PAYMONGO_SECRET_KEY || "").trim());
  const webhookConfigured = Boolean(getWebhookSecret());
  return res.json({
    packages,
    payment_provider: "PAYMONGO",
    provider_configured: providerConfigured,
    webhook_configured: webhookConfigured
  });
});

// GET /api/dp/orders — Get purchase history for authenticated God
router.get("/orders", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const r = await pool.query(
      "SELECT order_id, god_id, dp_amount, php_amount, payment_provider, provider_tx_id, status, created_at, completed_at FROM dp_purchase_order WHERE god_id = $1 ORDER BY created_at DESC LIMIT 50",
      [godId]
    );
    return res.json({ orders: r.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load DP purchase history." });
  }
});

// POST /api/dp/purchase/initiate — Initiate DP purchase order (never credits DP before verified payment!)
router.post("/purchase/initiate", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const { package_id, payment_provider, idempotency_key } = req.body || {};

    const packages = await getConfiguredPackages();
    const pkg = packages.find((p) => p.package_id === package_id);
    if (!pkg) {
      return res.status(400).json({ error: "Selected DP package is invalid or unavailable." });
    }

    const dpAmount = Number(pkg.dp_amount);
    const phpAmount = Number(pkg.php_amount);
    const provider = String(payment_provider || "PAYMONGO").toUpperCase();
    const key = idempotency_key || `ORDER_${godId}_${package_id}_${Date.now()}`;

    const ins = await pool.query(
      `INSERT INTO dp_purchase_order (god_id, dp_amount, php_amount, payment_provider, status, idempotency_key)
       VALUES ($1, $2, $3, $4, 'PENDING', $5)
       ON CONFLICT (idempotency_key) DO UPDATE SET status = dp_purchase_order.status
       RETURNING *`,
      [godId, dpAmount, phpAmount, provider, key]
    );
    const order = ins.rows[0];

    const paymongoKey = (process.env.PAYMONGO_SECRET_KEY || "").trim();
    if (!paymongoKey) {
      return res.status(201).json({
        message: "Order recorded as PENDING. Live payment provider credentials (PAYMONGO_SECRET_KEY) are not configured yet — DP will NOT be credited until payment is verified.",
        order,
        provider_configured: false,
        checkout_url: null
      });
    }

    // Create real PayMongo Checkout Session when secret key is configured
    const authHeader = "Basic " + Buffer.from(`${paymongoKey}:`).toString("base64");
    const webOrigin = (process.env.PUBLIC_WEB_ORIGIN || "https://godstales.dpdns.org").replace(/\/+$/, "");
    const pmResp = await fetch("https://api.paymongo.com/v1/checkout_sessions", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        data: {
          attributes: {
            description: `GOD'S TALES — ${dpAmount.toLocaleString()} DP`,
            send_email_receipt: true,
            payment_method_types: ["gcash", "paymaya", "card"],
            line_items: [{
              currency: "PHP",
              amount: Math.round(phpAmount * 100),
              name: pkg.title || `${dpAmount} DP`,
              quantity: 1
            }],
            metadata: { order_id: order.order_id, god_id: godId },
            success_url: `${webOrigin}/?tab=DP&order=${encodeURIComponent(order.order_id)}&status=pending`,
            cancel_url: `${webOrigin}/?tab=DP&order=${encodeURIComponent(order.order_id)}&status=cancelled`
          }
        }
      })
    });
    const pmData = await pmResp.json().catch(() => ({}));
    if (!pmResp.ok || !pmData?.data?.attributes?.checkout_url) {
      await pool.query("UPDATE dp_purchase_order SET status = 'FAILED' WHERE order_id = $1", [order.order_id]).catch(() => {});
      return res.status(502).json({ error: "Payment provider failed to create checkout session." });
    }

    return res.status(201).json({
      message: "Checkout session created. DP will be credited after verified payment confirmation.",
      order,
      provider_configured: true,
      checkout_url: pmData.data.attributes.checkout_url
    });
  } catch (err) {
    console.error("[POST /api/dp/purchase/initiate]", err);
    return res.status(500).json({ error: "Failed to initiate DP purchase." });
  }
});

// POST /api/dp/purchase/webhook — Fail-closed signed webhook for crediting DP ONLY after verified payment
router.post("/purchase/webhook", async (req, res) => {
  try {
    const secret = getWebhookSecret();
    if (!secret) {
      return res.status(503).json({ error: "Payment webhook secret is not configured on the server." });
    }
    const sigHeader = req.headers["paymongo-signature"] || req.headers["x-webhook-signature"] || req.body?.signature || "";
    const rawBody = JSON.stringify(req.body || {});
    if (!verifyWebhookSignature(rawBody, sigHeader, secret)) {
      return res.status(401).json({ error: "Invalid webhook signature." });
    }

    const { order_id, provider_tx_id, status } = req.body || {};
    const nextStatus = String(status || "COMPLETED").toUpperCase();
    if (!order_id) {
      return res.status(400).json({ error: "Missing order_id." });
    }

    if (nextStatus === "FAILED" || nextStatus === "CANCELLED") {
      await pool.query(
        "UPDATE dp_purchase_order SET status = 'FAILED' WHERE order_id = $1 AND status = 'PENDING'",
        [order_id]
      );
      return res.json({ message: "Order marked as failed.", order_id });
    }

    if (nextStatus !== "COMPLETED" && nextStatus !== "PAID") {
      return res.status(400).json({ error: "Unsupported webhook payment status." });
    }

    const result = await withTransaction(async (client) => {
      const orderRes = await client.query(
        "SELECT * FROM dp_purchase_order WHERE order_id = $1 FOR UPDATE",
        [order_id]
      );
      if (orderRes.rows.length === 0) {
        const err = new Error("Purchase order not found.");
        err.status = 404;
        throw err;
      }

      const order = orderRes.rows[0];
      if (order.status === "COMPLETED") {
        return { message: "Order already completed.", order, duplicate: true };
      }
      if (order.status === "REFUNDED") {
        return { message: "Order was already refunded.", order, duplicate: true };
      }

      const dpToCredit = Number(order.dp_amount);

      await client.query(
        `UPDATE dp_purchase_order
         SET status = 'COMPLETED', provider_tx_id = $1, completed_at = NOW()
         WHERE order_id = $2`,
        [provider_tx_id || `TX_${Date.now()}`, order_id]
      );

      await client.query(
        `UPDATE dp_account
         SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW()
         WHERE god_id = $2`,
        [dpToCredit, order.god_id]
      );

      await client.query(
        `INSERT INTO dp_transaction
         (idempotency_key, tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
         VALUES ($1, 'GENESIS_GRANT', $2, $3, $3, $4)`,
        [
          `WEBHOOK_${order_id}`,
          order.god_id,
          dpToCredit,
          `Purchased ${dpToCredit} DP for ₱${order.php_amount} PHP via ${order.payment_provider}`
        ]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body, target_tab)
         VALUES ($1, 'GIFT_RECEIVED', 'Divine Power Purchase Verified!', $2, 'DP')`,
        [order.god_id, `+${dpToCredit} DP has been added to your celestial balance!`]
      );

      return { message: "Payment verified. DP credited successfully.", dp_credited: dpToCredit };
    });

    return res.json(result);
  } catch (err) {
    console.error("[POST /api/dp/purchase/webhook]", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to process webhook." });
  }
});

module.exports = router;
