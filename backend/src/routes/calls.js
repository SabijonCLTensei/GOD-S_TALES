const express = require("express");
const { pool } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const { sendNotification } = require("../config/notify");

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TERMINAL_STATUSES = new Set(["ENDED", "MISSED", "DECLINED", "BUSY", "FAILED"]);
const ALLOWED_STATUSES = new Set([
  "RINGING", "CONNECTING", "ACTIVE", "RECONNECTING",
  "ENDED", "MISSED", "DECLINED", "BUSY", "FAILED"
]);

function notifyUser(req, godId, payload) {
  const push = req.app?.locals?.pushToUser;
  if (typeof push === "function") {
    push(String(godId), payload);
  }
}

function isUserInCall(req, godId) {
  const fn = req.app?.locals?.isUserBusyInCall;
  if (typeof fn === "function") return fn(String(godId));
  return false;
}

// GET /api/calls/history?peerId=... — Private call history accessible only to authorized participants
router.get("/history", requireAuth, async (req, res) => {
  try {
    const me = req.god.god_id;
    const peerId = String(req.query.peerId || "").trim();
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || "40", 10) || 40));

    const params = [me];
    let peerFilter = "";
    if (peerId) {
      if (!UUID_RE.test(peerId)) {
        return res.status(400).json({ error: "Invalid peerId format." });
      }
      params.push(peerId);
      peerFilter = `AND ((c.caller_god_id = $1 AND c.recipient_god_id = $2) OR (c.caller_god_id = $2 AND c.recipient_god_id = $1))`;
    }
    params.push(limit);

    const rows = await pool.query(
      `SELECT c.call_id, c.caller_god_id, c.recipient_god_id, c.call_type, c.status,
              c.started_at, c.answered_at, c.ended_at, c.duration_sec, c.end_reason,
              g1.godname AS caller_godname, p1.avatar_url AS caller_avatar_url, g1.status AS caller_status,
              g2.godname AS recipient_godname, p2.avatar_url AS recipient_avatar_url, g2.status AS recipient_status,
              EXISTS (
                SELECT 1 FROM god_block b
                WHERE (b.blocker_god_id = c.caller_god_id AND b.blocked_god_id = c.recipient_god_id)
                   OR (b.blocker_god_id = c.recipient_god_id AND b.blocked_god_id = c.caller_god_id)
              ) AS is_blocked
       FROM whisper_call c
       JOIN god g1 ON g1.god_id = c.caller_god_id
       LEFT JOIN god_profile p1 ON p1.god_id = c.caller_god_id
       JOIN god g2 ON g2.god_id = c.recipient_god_id
       LEFT JOIN god_profile p2 ON p2.god_id = c.recipient_god_id
       WHERE (c.caller_god_id = $1 OR c.recipient_god_id = $1)
         ${peerFilter}
       ORDER BY c.started_at DESC
       LIMIT $${params.length}`,
      params
    );

    const calls = rows.rows.map((row) => {
      const peerIsActive = String(row.caller_god_id) === String(me)
        ? row.recipient_status === "ACTIVE"
        : row.caller_status === "ACTIVE";
      return { ...row, peer_active: peerIsActive && !row.is_blocked };
    });

    return res.json({ calls });
  } catch (err) {
    console.error("[GET /api/calls/history]", err);
    return res.status(500).json({ error: "Failed to load call history." });
  }
});

// GET /api/calls/:callId — Authorized single call fetch
router.get("/:callId", requireAuth, async (req, res) => {
  try {
    const { callId } = req.params;
    if (!UUID_RE.test(callId)) return res.status(400).json({ error: "Invalid call ID." });

    const r = await pool.query(
      `SELECT c.*, g1.godname AS caller_godname, p1.avatar_url AS caller_avatar_url,
              g2.godname AS recipient_godname, p2.avatar_url AS recipient_avatar_url
       FROM whisper_call c
       JOIN god g1 ON g1.god_id = c.caller_god_id
       LEFT JOIN god_profile p1 ON p1.god_id = c.caller_god_id
       JOIN god g2 ON g2.god_id = c.recipient_god_id
       LEFT JOIN god_profile p2 ON p2.god_id = c.recipient_god_id
       WHERE c.call_id = $1`,
      [callId]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: "Call session not found." });
    const call = r.rows[0];
    if (call.caller_god_id !== req.god.god_id && call.recipient_god_id !== req.god.god_id) {
      return res.status(403).json({ error: "Not authorized to access this private call." });
    }
    return res.json({ call });
  } catch (err) {
    console.error("[GET /api/calls/:callId]", err);
    return res.status(500).json({ error: "Failed to load call." });
  }
});

// POST /api/calls — Create a 1-to-1 Whisper call session
router.post("/", requireAuth, async (req, res) => {
  try {
    const callerId = req.god.god_id;
    const { recipient_god_id, call_type } = req.body || {};
    if (!recipient_god_id || !UUID_RE.test(recipient_god_id)) {
      return res.status(400).json({ error: "Valid recipient_god_id is required." });
    }
    if (recipient_god_id === callerId) {
      return res.status(400).json({ error: "Cannot call yourself." });
    }

    const type = String(call_type || "VIDEO").toUpperCase() === "AUDIO" ? "AUDIO" : "VIDEO";

    const [peerRes, blockRes, callerRes, activeRes, dupRes] = await Promise.all([
      pool.query(
        `SELECT g.god_id, g.godname, p.avatar_url
         FROM god g
         LEFT JOIN god_profile p ON p.god_id = g.god_id
         WHERE g.god_id = $1 AND g.status = 'ACTIVE'`,
        [recipient_god_id]
      ),
      pool.query(
        `SELECT 1 FROM god_block
         WHERE (blocker_god_id = $1 AND blocked_god_id = $2) OR (blocker_god_id = $2 AND blocked_god_id = $1)`,
        [callerId, recipient_god_id]
      ),
      pool.query(
        `SELECT g.god_id, g.godname, p.avatar_url
         FROM god g
         LEFT JOIN god_profile p ON p.god_id = g.god_id
         WHERE g.god_id = $1`,
        [callerId]
      ),
      pool.query(
        `SELECT call_id, status FROM whisper_call
         WHERE (caller_god_id = $1 OR recipient_god_id = $1)
           AND status IN ('RINGING', 'CONNECTING', 'ACTIVE', 'RECONNECTING')
           AND started_at > NOW() - INTERVAL '2 minutes'
         LIMIT 1`,
        [recipient_god_id]
      ),
      pool.query(
        `SELECT call_id, status FROM whisper_call
         WHERE caller_god_id = $1 AND recipient_god_id = $2
           AND status IN ('RINGING', 'CONNECTING', 'ACTIVE', 'RECONNECTING')
           AND started_at > NOW() - INTERVAL '45 seconds'
         LIMIT 1`,
        [callerId, recipient_god_id]
      )
    ]);

    if (peerRes.rows.length === 0) return res.status(404).json({ error: "Recipient not found." });
    if (blockRes.rows.length > 0) return res.status(403).json({ error: "Cannot place a call to this user." });
    if (dupRes.rows.length > 0) {
      return res.status(409).json({
        error: "A call session with this user is already in progress.",
        existing_call_id: dupRes.rows[0].call_id
      });
    }

    const recipientBusy = activeRes.rows.length > 0 || isUserInCall(req, recipient_god_id);
    const initialStatus = recipientBusy ? "BUSY" : "RINGING";

    const ins = await pool.query(
      `INSERT INTO whisper_call (caller_god_id, recipient_god_id, call_type, status, ended_at, end_reason)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        callerId,
        recipient_god_id,
        type,
        initialStatus,
        recipientBusy ? new Date().toISOString() : null,
        recipientBusy ? "BUSY" : ""
      ]
    );

    const call = {
      ...ins.rows[0],
      caller_godname: callerRes.rows[0]?.godname || req.god.godname,
      caller_avatar_url: callerRes.rows[0]?.avatar_url || "",
      recipient_godname: peerRes.rows[0].godname,
      recipient_avatar_url: peerRes.rows[0].avatar_url || ""
    };

    if (!recipientBusy) {
      // Real-time incoming call ring via WS /ws/calls
      notifyUser(req, recipient_god_id, {
        type: "CALL_INVITE",
        call
      });
      await sendNotification({
        req,
        godId: recipient_god_id,
        actorGodId: callerId,
        category: "INCOMING_CALL",
        title: `Incoming ${type === "AUDIO" ? "Voice" : "Video"} Call`,
        body: `${call.caller_godname} is calling you on Whisper.`,
        targetTab: "WHISPERS",
        targetId: callerId,
        dedupeKey: `call-invite:${call.call_id}`,
        data: {
          action: "INCOMING_CALL",
          callId: call.call_id,
          callerId,
          callerName: call.caller_godname,
          callType: type
        }
      }).catch(() => {});

      // Schedule server-side 30s ring timeout -> MISSED
      const callId = call.call_id;
      const timer = setTimeout(async () => {
        try {
          const miss = await pool.query(
            `UPDATE whisper_call
             SET status = 'MISSED', ended_at = NOW(), end_reason = 'NO_ANSWER'
             WHERE call_id = $1 AND status = 'RINGING'
             RETURNING *`,
            [callId]
          );
          if (miss.rows.length > 0) {
            const payload = { type: "CALL_MISSED", callId, call: miss.rows[0] };
            notifyUser(req, callerId, payload);
            notifyUser(req, recipient_god_id, payload);
            notifyUser(req, callerId, { type: "CALL_HISTORY_UPDATED", callId });
            notifyUser(req, recipient_god_id, { type: "CALL_HISTORY_UPDATED", callId });
            await sendNotification({
              req,
              godId: recipient_god_id,
              actorGodId: callerId,
              category: "MISSED_CALL",
              title: `Missed ${type === "AUDIO" ? "Voice" : "Video"} Call`,
              body: `You missed a ${type.toLowerCase()} call from ${call.caller_godname}.`,
              targetTab: "WHISPERS",
              targetId: callerId,
              dedupeKey: `call-missed:${callId}`,
              data: { action: "MISSED_CALL", callId, callerId, callType: type }
            }).catch(() => {});
          }
        } catch (_) {}
      }, 30_000);
      if (typeof timer.unref === "function") timer.unref();
    }

    return res.status(201).json({ call, busy: recipientBusy });
  } catch (err) {
    console.error("[POST /api/calls]", err);
    return res.status(500).json({ error: "Failed to initiate call." });
  }
});

// PATCH /api/calls/:callId — Update call status (strictly validated for caller/recipient only)
router.patch("/:callId", requireAuth, async (req, res) => {
  try {
    const { callId } = req.params;
    const nextStatus = String(req.body?.status || "").toUpperCase();
    const endReason = String(req.body?.end_reason || "").slice(0, 40);

    if (!UUID_RE.test(callId)) return res.status(400).json({ error: "Invalid call ID." });
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: "Invalid call status." });
    }

    const existing = await pool.query("SELECT * FROM whisper_call WHERE call_id = $1", [callId]);
    if (existing.rows.length === 0) return res.status(404).json({ error: "Call session not found." });
    const call = existing.rows[0];

    const me = req.god.god_id;
    const isCaller = call.caller_god_id === me;
    const isRecipient = call.recipient_god_id === me;
    if (!isCaller && !isRecipient) {
      return res.status(403).json({ error: "Not authorized to modify this private call." });
    }

    // Only recipient may accept/decline a ringing call
    if (nextStatus === "DECLINED" && !isRecipient) {
      return res.status(403).json({ error: "Only the recipient can decline a call." });
    }
    if ((nextStatus === "CONNECTING" || nextStatus === "ACTIVE") && call.status === "RINGING" && !isRecipient) {
      return res.status(403).json({ error: "Only the recipient can accept a ringing call." });
    }

    let answeredAt = call.answered_at;
    let endedAt = call.ended_at;
    let durationSec = call.duration_sec || 0;

    if ((nextStatus === "ACTIVE" || nextStatus === "CONNECTING") && !answeredAt) {
      answeredAt = new Date();
    }
    if (TERMINAL_STATUSES.has(nextStatus)) {
      endedAt = endedAt || new Date();
      if (answeredAt) {
        durationSec = Math.max(0, Math.round((new Date(endedAt).getTime() - new Date(answeredAt).getTime()) / 1000));
      }
    }

    const upd = await pool.query(
      `UPDATE whisper_call
       SET status = $1,
           answered_at = $2,
           ended_at = $3,
           duration_sec = $4,
           end_reason = COALESCE(NULLIF($5, ''), end_reason)
       WHERE call_id = $6
       RETURNING *`,
      [
        nextStatus,
        answeredAt ? new Date(answeredAt).toISOString() : null,
        endedAt ? new Date(endedAt).toISOString() : null,
        durationSec,
        endReason || nextStatus,
        callId
      ]
    );
    const updated = upd.rows[0];
    const peerId = isCaller ? call.recipient_god_id : call.caller_god_id;

    const eventType =
      nextStatus === "CONNECTING" ? "CALL_ACCEPT"
      : nextStatus === "DECLINED" ? "CALL_DECLINE"
      : nextStatus === "MISSED" ? "CALL_MISSED"
      : nextStatus === "BUSY" ? "CALL_BUSY"
      : TERMINAL_STATUSES.has(nextStatus) ? "CALL_END"
      : "CALL_STATE";

    notifyUser(req, peerId, {
      type: eventType,
      callId,
      status: nextStatus,
      call: updated,
      fromGodId: me
    });
    if (TERMINAL_STATUSES.has(nextStatus)) {
      notifyUser(req, call.caller_god_id, { type: "CALL_HISTORY_UPDATED", callId, peerId: call.recipient_god_id });
      notifyUser(req, call.recipient_god_id, { type: "CALL_HISTORY_UPDATED", callId, peerId: call.caller_god_id });
    }

    if (TERMINAL_STATUSES.has(nextStatus) && (nextStatus === "MISSED" || nextStatus === "DECLINED") && isCaller) {
      await sendNotification({
        req,
        godId: call.recipient_god_id,
        actorGodId: call.caller_god_id,
        category: "MISSED_CALL",
        title: nextStatus === "MISSED" ? "Missed Whisper Call" : "Call Declined",
        body: `${req.god.godname} tried to call you on Whisper.`,
        targetTab: "WHISPERS",
        targetId: call.caller_god_id,
        dedupeKey: `call-missed:${callId}`,
        data: { action: "MISSED_CALL", callId, callerId: call.caller_god_id, callType: call.call_type }
      }).catch(() => {});
    }

    return res.json({ call: updated });
  } catch (err) {
    console.error("[PATCH /api/calls/:callId]", err);
    return res.status(500).json({ error: "Failed to update call." });
  }
});

module.exports = router;
