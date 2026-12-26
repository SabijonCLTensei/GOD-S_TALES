const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { getPolicy } = require("../config/policy");
const { logActivity } = require("../config/activity");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/social/overview — Neighbors (friends), Angels (followers / following), Blocked
router.get("/overview", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const [neighbors, angels, following, blocked] = await Promise.all([
      pool.query(
        `SELECT n.neighbor_id, n.status, n.requester_god_id, n.addressee_god_id, n.created_at,
                g.god_id, g.godname, g.domain_name,
                c.name AS primary_concept
         FROM neighbor n
         JOIN god g ON g.god_id = CASE WHEN n.requester_god_id = $1 THEN n.addressee_god_id ELSE n.requester_god_id END
         LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
         LEFT JOIN concept c ON c.concept_id = gc.concept_id
         WHERE (n.requester_god_id = $1 OR n.addressee_god_id = $1) AND n.status IN ('ACCEPTED', 'PENDING')
         ORDER BY n.updated_at DESC`,
        [godId]
      ),
      pool.query(
        `SELECT af.follow_id, af.dp_paid, af.created_at,
                g.god_id, g.godname, g.domain_name,
                c.name AS contributed_concept
         FROM angel_follow af
         JOIN god g ON g.god_id = af.angel_god_id
         LEFT JOIN angel_concept ac ON ac.follow_id = af.follow_id AND ac.is_active = TRUE
         LEFT JOIN concept c ON c.concept_id = ac.concept_id
         WHERE af.followed_god_id = $1 AND af.is_active = TRUE
         ORDER BY af.created_at DESC`,
        [godId]
      ),
      pool.query(
        `SELECT af.follow_id, af.dp_paid, af.created_at,
                g.god_id, g.godname, g.domain_name,
                c.name AS primary_concept
         FROM angel_follow af
         JOIN god g ON g.god_id = af.followed_god_id
         LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
         LEFT JOIN concept c ON c.concept_id = gc.concept_id
         WHERE af.angel_god_id = $1 AND af.is_active = TRUE
         ORDER BY af.created_at DESC`,
        [godId]
      ),
      pool.query(
        `SELECT gb.blocked_god_id AS god_id, g.godname, gb.created_at
         FROM god_block gb
         JOIN god g ON g.god_id = gb.blocked_god_id
         WHERE gb.blocker_god_id = $1
         ORDER BY gb.created_at DESC`,
        [godId]
      )
    ]);

    return res.json({
      neighbors: neighbors.rows,
      angels: angels.rows,
      following: following.rows,
      blocked: blocked.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load social connections." });
  }
});

// POST /api/social/neighbors/request — Send Neighbor (friendship) request
router.post("/neighbors/request", requireAuth, async (req, res) => {
  try {
    const { target_god_id } = req.body;
    if (!target_god_id || target_god_id === req.god.god_id) {
      return res.status(400).json({ error: "Valid target God ID required." });
    }

    const blocked = await pool.query(
      `SELECT 1 FROM god_block
       WHERE (blocker_god_id = $1 AND blocked_god_id = $2) OR (blocker_god_id = $2 AND blocked_god_id = $1)`,
      [req.god.god_id, target_god_id]
    );
    if (blocked.rows.length > 0) {
      return res.status(403).json({ error: "Cannot connect with a blocked God." });
    }

    const existing = await pool.query(
      `SELECT * FROM neighbor
       WHERE (requester_god_id = $1 AND addressee_god_id = $2)
          OR (requester_god_id = $2 AND addressee_god_id = $1)`,
      [req.god.god_id, target_god_id]
    );
    if (existing.rows.length > 0) {
      if (existing.rows[0].status === "DECLINED") {
        const re = await pool.query(
          `UPDATE neighbor SET requester_god_id = $1, addressee_god_id = $2, status = 'PENDING', updated_at = NOW()
           WHERE neighbor_id = $3 RETURNING *`,
          [req.god.god_id, target_god_id, existing.rows[0].neighbor_id]
        );
        return res.status(201).json({ neighbor: re.rows[0] });
      }
      if (existing.rows[0].status === "PENDING" || existing.rows[0].status === "ACCEPTED") {
        return res.status(200).json({ message: `Neighbor relation already ${existing.rows[0].status}.`, neighbor: existing.rows[0] });
      }
      return res.status(409).json({ error: `Neighbor relation already ${existing.rows[0].status}.` });
    }

    const ins = await pool.query(
      `INSERT INTO neighbor (requester_god_id, addressee_god_id, status)
       VALUES ($1, $2, 'PENDING') RETURNING *`,
      [req.god.god_id, target_god_id]
    );
    await pool.query(
      `INSERT INTO notification (god_id, category, title, body)
       VALUES ($1, 'NEIGHBOR', 'New Neighbor Request', $2)`,
      [target_god_id, `${req.god.godname} wishes to become your Neighbor.`]
    );
    return res.status(201).json({ neighbor: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send Neighbor request." });
  }
});

// POST /api/social/neighbors/:id/respond — Accept or decline Neighbor request
router.post("/neighbors/:id/respond", requireAuth, async (req, res) => {
  try {
    const { action } = req.body; // ACCEPTED | DECLINED
    if (!["ACCEPTED", "DECLINED"].includes(action)) {
      return res.status(400).json({ error: "Action must be ACCEPTED or DECLINED." });
    }
    const upd = await pool.query(
      `UPDATE neighbor SET status = $1, updated_at = NOW()
       WHERE neighbor_id = $2 AND addressee_god_id = $3 AND status = 'PENDING'
       RETURNING *`,
      [action, req.params.id, req.god.god_id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Pending Neighbor request not found." });

    if (action === "ACCEPTED") {
      await pool.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'NEIGHBOR', 'Neighbor Request Accepted', $2)`,
        [upd.rows[0].requester_god_id, `${req.god.godname} accepted your Neighbor request.`]
      );
    }
    return res.json({ neighbor: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to respond to Neighbor request." });
  }
});

// DELETE /api/social/neighbors/:godId — Remove Neighbor connection
router.delete("/neighbors/:godId", requireAuth, async (req, res) => {
  try {
    await pool.query(
      `DELETE FROM neighbor
       WHERE (requester_god_id = $1 AND addressee_god_id = $2)
          OR (requester_god_id = $2 AND addressee_god_id = $1)`,
      [req.god.god_id, req.params.godId]
    );
    return res.json({ message: "Neighbor connection removed." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to remove Neighbor." });
  }
});

// POST /api/social/block — Block another God (removes Neighbor and blocks PMs)
router.post("/block", requireAuth, async (req, res) => {
  try {
    const { target_god_id } = req.body;
    if (!target_god_id || target_god_id === req.god.god_id) {
      return res.status(400).json({ error: "Valid target God ID required." });
    }
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO god_block (blocker_god_id, blocked_god_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [req.god.god_id, target_god_id]
      );
      await client.query(
        `DELETE FROM neighbor
         WHERE (requester_god_id = $1 AND addressee_god_id = $2)
            OR (requester_god_id = $2 AND addressee_god_id = $1)`,
        [req.god.god_id, target_god_id]
      );
    });
    return res.json({ message: "God blocked." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to block God." });
  }
});

// DELETE /api/social/block/:godId — Unblock
router.delete("/block/:godId", requireAuth, async (req, res) => {
  try {
    await pool.query(
      `DELETE FROM god_block WHERE blocker_god_id = $1 AND blocked_god_id = $2`,
      [req.god.god_id, req.params.godId]
    );
    return res.json({ message: "God unblocked." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to unblock God." });
  }
});

// POST /api/social/angels/follow — Confirmed Decision #3: Atomic follow + DP spend + Concept contribution
router.post("/angels/follow", requireAuth, async (req, res) => {
  try {
    const { target_god_id } = req.body;
    const angelGodId = req.god.god_id;
    if (!target_god_id || target_god_id === angelGodId) {
      return res.status(400).json({ error: "Cannot follow yourself." });
    }

    const result = await withTransaction(async (client) => {
      const blocked = await client.query(
        `SELECT 1 FROM god_block
         WHERE (blocker_god_id = $1 AND blocked_god_id = $2) OR (blocker_god_id = $2 AND blocked_god_id = $1)`,
        [angelGodId, target_god_id]
      );
      if (blocked.rows.length > 0) {
        const err = new Error("Cannot follow a blocked God.");
        err.status = 403;
        throw err;
      }

      const followPolicy = await getPolicy("OD-03_ANGEL_FOLLOW_COST", client);
      const dpCost = Number(followPolicy.dp_cost ?? 50);

      const already = await client.query(
        "SELECT * FROM angel_follow WHERE angel_god_id = $1 AND followed_god_id = $2 AND is_active = TRUE",
        [angelGodId, target_god_id]
      );
      if (already.rows.length > 0) {
        const err = new Error("You are already an Angel of this God.");
        err.status = 409;
        throw err;
      }

      const dpRes = await client.query("SELECT balance FROM dp_account WHERE god_id = $1 FOR UPDATE", [angelGodId]);
      if (dpRes.rows.length === 0 || Number(dpRes.rows[0].balance) < dpCost) {
        const err = new Error(`Insufficient Divine Power. Following requires ${dpCost} DP.`);
        err.status = 400;
        throw err;
      }

      // 1. Deduct DP from follower
      await client.query(
        "UPDATE dp_account SET balance = balance - $1, total_spent = total_spent + $1, updated_at = NOW() WHERE god_id = $2",
        [dpCost, angelGodId]
      );
      await client.query(
        `INSERT INTO dp_transaction (tx_type, sender_god_id, recipient_god_id, sender_debit, note)
         VALUES ('ANGEL_FOLLOW_SPEND', $1, $2, $3, 'Became an Angel follower')`,
        [angelGodId, target_god_id, dpCost]
      );

      // 2. Create or reactivate Angel follow record
      const followRes = await client.query(
        `INSERT INTO angel_follow (angel_god_id, followed_god_id, dp_paid, is_active, created_at, unfollowed_at)
         VALUES ($1, $2, $3, TRUE, NOW(), NULL)
         ON CONFLICT (angel_god_id, followed_god_id)
         DO UPDATE SET is_active = TRUE, dp_paid = $3, created_at = NOW(), unfollowed_at = NULL
         RETURNING *`,
        [angelGodId, target_god_id, dpCost]
      );
      const follow = followRes.rows[0];

      // 3. Automatically associate Angel's primary concept with the followed God (ownership remains with Angel)
      const angelPrimary = await client.query(
        `SELECT gc.concept_id, c.name
         FROM god_concept gc
         JOIN concept c ON c.concept_id = gc.concept_id
         WHERE gc.god_id = $1 AND gc.association_role = 'PRIMARY'
         LIMIT 1`,
        [angelGodId]
      );

      let contributedConcept = null;
      if (angelPrimary.rows.length > 0) {
        contributedConcept = angelPrimary.rows[0];
        await client.query(
          `INSERT INTO angel_concept (follow_id, angel_god_id, followed_god_id, concept_id, is_active)
           VALUES ($1, $2, $3, $4, TRUE)`,
          [follow.follow_id, angelGodId, target_god_id, contributedConcept.concept_id]
        );
      }

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'ANGEL', 'New Angel Ascended', $2)`,
        [
          target_god_id,
          `${req.god.godname} became your Angel and linked the concept of ${contributedConcept ? contributedConcept.name : "Divinity"} to your hierarchy.`
        ]
      );

      await logActivity({
        actorGodId: angelGodId,
        category: "FOLLOW",
        actionType: "ANGEL_FOLLOWED",
        targetType: "GOD",
        targetId: target_god_id,
        targetOwnerGodId: target_god_id,
        title: "Followed God as Angel",
        summary: `Paid ${dpCost} DP${contributedConcept ? ` • Linked ${contributedConcept.name}` : ""}`
      }, client);

      return { follow, contributedConcept, dpCost };
    });

    return res.status(201).json({
      message: `You are now an Angel (-${result.dpCost} DP). Your concept has been linked!`,
      ...result
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to follow God." });
  }
});

// POST /api/social/angels/unfollow — OD-07: Deactivate active link while retaining historical lineage
router.post("/angels/unfollow", requireAuth, async (req, res) => {
  try {
    const { target_god_id } = req.body;
    await withTransaction(async (client) => {
      const upd = await client.query(
        `UPDATE angel_follow SET is_active = FALSE, unfollowed_at = NOW()
         WHERE angel_god_id = $1 AND followed_god_id = $2 AND is_active = TRUE
         RETURNING follow_id`,
        [req.god.god_id, target_god_id]
      );
      if (upd.rows.length > 0) {
        await client.query(
          `UPDATE angel_concept SET is_active = FALSE, deactivated_at = NOW()
           WHERE follow_id = $1 AND is_active = TRUE`,
          [upd.rows[0].follow_id]
        );
        await logActivity({
          actorGodId: req.god.god_id,
          category: "FOLLOW",
          actionType: "ANGEL_UNFOLLOWED",
          targetType: "GOD",
          targetId: target_god_id,
          targetOwnerGodId: target_god_id,
          title: "Unfollowed God"
        }, client);
      }
    });
    return res.json({ message: "Unfollowed God. Active concept link deactivated while historical record is preserved." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to unfollow God." });
  }
});

// POST /api/social/angels/delegate — Assign a task to an Angel
router.post("/angels/delegate", requireAuth, async (req, res) => {
  try {
    const { angel_god_id, title, description, dp_reward, world_id } = req.body;
    if (!angel_god_id || !title || !description) {
      return res.status(400).json({ error: "Angel, title, and description are required." });
    }
    const isAngel = await pool.query(
      "SELECT 1 FROM angel_follow WHERE angel_god_id = $1 AND followed_god_id = $2 AND is_active = TRUE",
      [angel_god_id, req.god.god_id]
    );
    if (isAngel.rows.length === 0) {
      return res.status(400).json({ error: "You can only delegate tasks to Gods who follow you as Angels." });
    }

    const ins = await pool.query(
      `INSERT INTO angel_task (assigner_god_id, angel_god_id, world_id, title, description, dp_reward)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.god.god_id, angel_god_id, world_id || null, title.trim(), description.trim(), Number(dp_reward || 15)]
    );
    await pool.query(
      `INSERT INTO notification (god_id, category, title, body)
       VALUES ($1, 'DELEGATION', 'New Delegated Mandate', $2)`,
      [angel_god_id, `${req.god.godname} assigned you a task: "${title.trim()}" (+${Number(dp_reward || 15)} DP).`]
    );
    return res.status(201).json({ task: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delegate task." });
  }
});

// POST /api/social/angels/tasks/:taskId/complete — Angel submits or God approves/rejects completion
router.post("/angels/tasks/:taskId/complete", requireAuth, async (req, res) => {
  try {
    const { action, submission_note } = req.body; // SUBMIT | APPROVE | REJECT
    const outcome = await withTransaction(async (client) => {
      const tRes = await client.query("SELECT * FROM angel_task WHERE task_id = $1 FOR UPDATE", [req.params.taskId]);
      if (tRes.rows.length === 0) {
        const err = new Error("Task not found.");
        err.status = 404;
        throw err;
      }
      const task = tRes.rows[0];

      if (action === "SUBMIT" && task.angel_god_id === req.god.god_id && task.status === "ASSIGNED") {
        const upd = await client.query(
          `UPDATE angel_task SET status = 'SUBMITTED', submission_note = $1 WHERE task_id = $2 RETURNING *`,
          [submission_note || "Work completed.", task.task_id]
        );
        await client.query(
          `INSERT INTO notification (god_id, category, title, body)
           VALUES ($1, 'DELEGATION', 'Delegated Task Submitted', $2)`,
          [task.assigner_god_id, `${req.god.godname} submitted "${task.title}" for your review.`]
        );
        return upd.rows[0];
      }

      if (action === "APPROVE" && task.assigner_god_id === req.god.god_id && task.status !== "APPROVED") {
        const reward = Number(task.dp_reward);
        const upd = await client.query(
          `UPDATE angel_task SET status = 'APPROVED', completed_at = NOW() WHERE task_id = $1 RETURNING *`,
          [task.task_id]
        );
        await client.query(
          "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
          [reward, task.angel_god_id]
        );
        await client.query(
          `INSERT INTO dp_transaction (tx_type, sender_god_id, recipient_god_id, recipient_credit, newly_issued_amount, note)
           VALUES ('DELEGATION_REWARD', $1, $2, $3, $3, $4)`,
          [task.assigner_god_id, task.angel_god_id, reward, `Completed delegated task: ${task.title}`]
        );
        await client.query(
          `INSERT INTO notification (god_id, category, title, body)
           VALUES ($1, 'DELEGATION', 'Delegation Reward Earned', $2)`,
          [task.angel_god_id, `Your task "${task.title}" was approved! (+${reward} DP)`]
        );
        return upd.rows[0];
      }

      if (action === "REJECT" && task.assigner_god_id === req.god.god_id && task.status !== "APPROVED") {
        const upd = await client.query(
          `UPDATE angel_task SET status = 'REJECTED' WHERE task_id = $1 RETURNING *`,
          [task.task_id]
        );
        return upd.rows[0];
      }

      const err = new Error("Unauthorized or invalid task transition.");
      err.status = 403;
      throw err;
    });
    return res.json({ task: outcome });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update task." });
  }
});

// ============================================================================
// WHISPER MESSENGER (DIRECT PRIVATE MESSAGING, ATTACHMENTS, REACTIONS, REPLIES)
// ============================================================================

// GET /api/social/pm/conversations — List all active 1-to-1 conversations sorted by latest activity
router.get("/pm/conversations", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const rows = await pool.query(
      `SELECT DISTINCT ON (peer_god_id)
              peer_god_id, godname, domain_name, avatar_url, live_status,
              last_body, last_created_at, is_read, is_incoming, unread_count, last_call_status
       FROM (
         SELECT
           CASE WHEN pm.sender_god_id = $1 THEN pm.recipient_god_id ELSE pm.sender_god_id END AS peer_god_id,
           g.godname, g.domain_name, COALESCE(p.avatar_url, '') AS avatar_url, COALESCE(p.live_status, 'OFFLINE') AS live_status,
           pm.body AS last_body, pm.created_at AS last_created_at, pm.is_read,
           (pm.recipient_god_id = $1) AS is_incoming,
           (SELECT COUNT(*)::int FROM private_message u WHERE u.recipient_god_id = $1 AND u.sender_god_id = g.god_id AND u.is_read = FALSE AND u.is_deleted = FALSE) AS unread_count,
           NULL::text AS last_call_status
         FROM private_message pm
         JOIN god g ON g.god_id = CASE WHEN pm.sender_god_id = $1 THEN pm.recipient_god_id ELSE pm.sender_god_id END
         LEFT JOIN god_profile p ON p.god_id = g.god_id
         WHERE (pm.sender_god_id = $1 OR pm.recipient_god_id = $1) AND pm.is_deleted = FALSE

         UNION ALL

         SELECT
           CASE WHEN c.caller_god_id = $1 THEN c.recipient_god_id ELSE c.caller_god_id END AS peer_god_id,
           g.godname, g.domain_name, COALESCE(p.avatar_url, '') AS avatar_url, COALESCE(p.live_status, 'OFFLINE') AS live_status,
           CASE
             WHEN c.status = 'MISSED' AND c.recipient_god_id = $1 THEN 'Missed video call'
             WHEN c.status = 'MISSED' AND c.caller_god_id = $1 THEN 'Outgoing video call (no answer)'
             ELSE 'Call ended'
           END AS last_body,
           c.started_at AS last_created_at, TRUE AS is_read,
           (c.recipient_god_id = $1) AS is_incoming,
           0 AS unread_count,
           c.status AS last_call_status
         FROM whisper_call c
         JOIN god g ON g.god_id = CASE WHEN c.caller_god_id = $1 THEN c.recipient_god_id ELSE c.caller_god_id END
         LEFT JOIN god_profile p ON p.god_id = g.god_id
         WHERE (c.caller_god_id = $1 OR c.recipient_god_id = $1)
       ) sub
       ORDER BY peer_god_id, last_created_at DESC`,
      [godId]
    );

    // Sort final list by overall recency
    const sorted = rows.rows.sort((a, b) => new Date(b.last_created_at) - new Date(a.last_created_at));
    return res.json({ conversations: sorted });
  } catch (err) {
    console.error("[GET /api/social/pm/conversations]", err);
    return res.status(500).json({ error: "Failed to load conversations." });
  }
});

// GET /api/social/pm/messages/:peerId — Get direct message history with a peer
router.get("/pm/messages/:peerId", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const peerId = req.params.peerId;
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || "50", 10) || 50));

    // Mark unread messages from this peer as read
    await pool.query(
      `UPDATE private_message SET is_read = TRUE, read_at = NOW()
       WHERE recipient_god_id = $1 AND sender_god_id = $2 AND is_read = FALSE`,
      [godId, peerId]
    );

    const [msgRes, callRes, peerRes] = await Promise.all([
      pool.query(
        `SELECT pm.pm_id, pm.sender_god_id, pm.recipient_god_id, pm.body, pm.is_read, pm.created_at,
                pm.edited_at, pm.is_deleted, pm.reply_to_pm_id,
                COALESCE(pm.reactions, '{}'::jsonb) AS reactions,
                COALESCE(pm.attachments, '[]'::jsonb) AS attachments,
                g.godname AS sender_godname, p.avatar_url AS sender_avatar_url
         FROM private_message pm
         JOIN god g ON g.god_id = pm.sender_god_id
         LEFT JOIN god_profile p ON p.god_id = pm.sender_god_id
         WHERE ((pm.sender_god_id = $1 AND pm.recipient_god_id = $2) OR (pm.sender_god_id = $2 AND pm.recipient_god_id = $1))
           AND pm.is_deleted = FALSE
         ORDER BY pm.created_at DESC
         LIMIT $3`,
        [godId, peerId, limit]
      ),
      pool.query(
        `SELECT c.call_id, c.caller_god_id, c.recipient_god_id, c.call_type, c.status,
                c.started_at, c.answered_at, c.ended_at, c.duration_sec, c.end_reason,
                g.godname AS caller_godname
         FROM whisper_call c
         JOIN god g ON g.god_id = c.caller_god_id
         WHERE ((c.caller_god_id = $1 AND c.recipient_god_id = $2) OR (c.caller_god_id = $2 AND c.recipient_god_id = $1))
         ORDER BY c.started_at DESC
         LIMIT $3`,
        [godId, peerId, limit]
      ),
      pool.query(
        `SELECT g.god_id, g.godname, g.domain_name, COALESCE(p.avatar_url, '') AS avatar_url, COALESCE(p.live_status, 'OFFLINE') AS live_status
         FROM god g LEFT JOIN god_profile p ON p.god_id = g.god_id
         WHERE g.god_id = $1`,
        [peerId]
      )
    ]);

    if (peerRes.rows.length === 0) {
      return res.status(404).json({ error: "Participant not found." });
    }

    // Combine PMs and calls into a unified timeline
    const pms = msgRes.rows.map((m) => ({ ...m, item_type: "MESSAGE" }));
    const calls = callRes.rows.map((c) => ({
      pm_id: `CALL_${c.call_id}`,
      sender_god_id: c.caller_god_id,
      recipient_god_id: c.recipient_god_id,
      body: c.status === "MISSED" ? "Missed video call" : `Video call (${c.status})`,
      created_at: c.started_at,
      item_type: "CALL_RECORD",
      call_data: c
    }));

    const unified = [...pms, ...calls].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    return res.json({
      peer: peerRes.rows[0],
      messages: unified
    });
  } catch (err) {
    console.error("[GET /api/social/pm/messages/:peerId]", err);
    return res.status(500).json({ error: "Failed to load chat history." });
  }
});

// POST /api/social/pm/messages — Send direct private message with attachments and replies
router.post("/pm/messages", requireAuth, async (req, res) => {
  try {
    const senderGodId = req.god.god_id;
    const { recipient_god_id, body, reply_to_pm_id, attachments } = req.body || {};

    if (!recipient_god_id) {
      return res.status(400).json({ error: "Recipient ID required." });
    }

    const text = String(body || "").trim();
    const atts = Array.isArray(attachments) ? attachments : [];

    if (!text && atts.length === 0) {
      return res.status(400).json({ error: "Message body or attachment required." });
    }

    const blocked = await pool.query(
      `SELECT 1 FROM god_block
       WHERE (blocker_god_id = $1 AND blocked_god_id = $2) OR (blocker_god_id = $2 AND blocked_god_id = $1)`,
      [senderGodId, recipient_god_id]
    );
    if (blocked.rows.length > 0) {
      return res.status(403).json({ error: "Cannot send message to a blocked God." });
    }

    const ins = await pool.query(
      `INSERT INTO private_message (sender_god_id, recipient_god_id, body, reply_to_pm_id, attachments)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING *`,
      [senderGodId, recipient_god_id, text, reply_to_pm_id || null, JSON.stringify(atts)]
    );

    const pm = ins.rows[0];

    // Dispatch system notification
    await pool.query(
      `INSERT INTO notification (god_id, category, title, body, target_tab, target_id)
       VALUES ($1, 'PRIVATE_MESSAGE', 'New Message from ' || $2, $3, 'whisper', $4)`,
      [recipient_god_id, req.god.godname, text || "Sent an attachment", senderGodId]
    );

    return res.status(201).json({ message: pm });
  } catch (err) {
    console.error("[POST /api/social/pm/messages]", err);
    return res.status(500).json({ error: "Failed to send message." });
  }
});

// PUT /api/social/pm/messages/:pmId — Edit message body
router.put("/pm/messages/:pmId", requireAuth, async (req, res) => {
  try {
    const { pmId } = req.params;
    const { body } = req.body || {};
    if (!body || !String(body).trim()) return res.status(400).json({ error: "Message text required." });

    const upd = await pool.query(
      `UPDATE private_message
       SET body = $1, edited_at = NOW()
       WHERE pm_id = $2 AND sender_god_id = $3 AND is_deleted = FALSE
       RETURNING *`,
      [String(body).trim(), pmId, req.god.god_id]
    );

    if (upd.rows.length === 0) return res.status(404).json({ error: "Message not found or unauthorized to edit." });
    return res.json({ message: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to edit message." });
  }
});

// DELETE /api/social/pm/messages/:pmId — Delete message
router.delete("/pm/messages/:pmId", requireAuth, async (req, res) => {
  try {
    const { pmId } = req.params;
    const upd = await pool.query(
      `UPDATE private_message
       SET is_deleted = TRUE
       WHERE pm_id = $1 AND (sender_god_id = $2 OR recipient_god_id = $2)
       RETURNING *`,
      [pmId, req.god.god_id]
    );

    if (upd.rows.length === 0) return res.status(404).json({ error: "Message not found." });
    return res.json({ message: "Message deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete message." });
  }
});

// POST /api/social/pm/messages/:pmId/react — React to a message
router.post("/pm/messages/:pmId/react", requireAuth, async (req, res) => {
  try {
    const { pmId } = req.params;
    const { emoji } = req.body || {}; // e.g. "❤️", "👍", "🔥", "😂", "👑"
    if (!emoji) return res.status(400).json({ error: "Emoji required." });

    const godId = req.god.god_id;
    const r = await pool.query("SELECT reactions FROM private_message WHERE pm_id = $1", [pmId]);
    if (r.rows.length === 0) return res.status(404).json({ error: "Message not found." });

    let reactions = r.rows[0].reactions || {};
    const existing = reactions[godId];
    if (existing === emoji) {
      delete reactions[godId]; // Toggle off
    } else {
      reactions[godId] = emoji;
    }

    const upd = await pool.query(
      `UPDATE private_message SET reactions = $1::jsonb WHERE pm_id = $2 RETURNING *`,
      [JSON.stringify(reactions), pmId]
    );

    return res.json({ message: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update reaction." });
  }
});

module.exports = router;
