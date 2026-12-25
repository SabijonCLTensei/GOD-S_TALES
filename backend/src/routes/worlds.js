const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { logActivity } = require("../config/activity");
const { getPolicy } = require("../config/policy");
const { requireAuth, optionalAuth, sanitizeAvatarDTO } = require("../middleware/auth");

const router = express.Router();

async function getWorldActorPermissions(client, worldId, godId) {
  if (!godId) return { isCreator: false, member: null, permissions: null };
  const wRes = await client.query("SELECT creator_god_id FROM world WHERE world_id = $1", [worldId]);
  if (wRes.rows.length === 0) return { isCreator: false, member: null, permissions: null };
  if (wRes.rows[0].creator_god_id === godId) {
    return {
      isCreator: true,
      member: null,
      permissions: {
        can_read: true,
        can_post_convo: true,
        can_upload_media: true,
        can_submit_tales: true,
        can_publish_canon: true,
        can_review_entry: true,
        can_promote_roles: true,
        can_remove_members: true,
        can_edit_rules: true,
        rank_order: 999
      }
    };
  }
  const mRes = await client.query(
    `SELECT wm.member_id, wm.status, a.avatar_id, a.avatar_name, wr.*
     FROM world_member wm
     JOIN avatar a ON a.avatar_id = wm.avatar_id
     JOIN world_role wr ON wr.role_id = wm.role_id
     WHERE wm.world_id = $1 AND a.god_id = $2`,
    [worldId, godId]
  );
  if (mRes.rows.length === 0) return { isCreator: false, member: null, permissions: null };
  const row = mRes.rows[0];
  return {
    isCreator: false,
    member: {
      member_id: row.member_id,
      status: row.status,
      avatar_id: row.avatar_id,
      avatar_name: row.avatar_name,
      role_id: row.role_id,
      role_name: row.name,
      rank_order: row.rank_order
    },
    permissions: row.status === "ACTIVE" ? row : null
  };
}

// GET /api/worlds — Discoverable Worlds + Caller's own non-deleted Worlds
router.get("/", optionalAuth, async (req, res) => {
  try {
    const requesterGodId = req.god?.god_id || null;
    const worlds = await pool.query(
      `SELECT w.*, g.godname AS creator_godname, c.name AS primary_concept_name,
              (SELECT COUNT(*)::int FROM world_member wm WHERE wm.world_id = w.world_id AND wm.status = 'ACTIVE') AS member_count,
              (SELECT COUNT(*)::int FROM tale t WHERE t.world_id = w.world_id) AS tale_count
       FROM world w
       JOIN god g ON g.god_id = w.creator_god_id
       LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
       WHERE w.status <> 'DELETED'
         AND (
           (w.visibility IN ('PUBLIC', 'RESTRICTED') AND w.status IN ('PUBLISHED', 'ACTIVE', 'PAUSED', 'ARCHIVED'))
           OR w.creator_god_id = $1
         )
       ORDER BY w.created_at DESC`,
      [requesterGodId]
    );
    return res.json({ worlds: worlds.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to list Worlds." });
  }
});

// POST /api/worlds — Confirmed Decision #1: Multi-World creation with configurable DP/Angel thresholds
router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      name, tagline, description, main_scenario, template_type,
      visibility, primary_concept_id, rules, roles
    } = req.body;

    if (!name || !main_scenario) {
      return res.status(400).json({ error: "World name and main scenario are required." });
    }

    const created = await withTransaction(async (client) => {
      const godId = req.god.god_id;
      const existingWorlds = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM world WHERE creator_god_id = $1 AND status <> 'DELETED'",
        [godId]
      );
      const worldCount = existingWorlds.rows[0].cnt;

      const thresholdPolicy = await getPolicy("OD-01_WORLD_CREATE_THRESHOLDS", client);
      const logicPolicy = await getPolicy("OD-02_WORLD_CREATE_LOGIC", client);

      let dpSpent = 0;
      const requiresThreshold = !(worldCount === 0 && thresholdPolicy.free_first_world);

      if (requiresThreshold) {
        const angelRes = await client.query(
          "SELECT COUNT(*)::int AS cnt FROM angel_follow WHERE followed_god_id = $1 AND is_active = TRUE",
          [godId]
        );
        const dpRes = await client.query("SELECT balance FROM dp_account WHERE god_id = $1 FOR UPDATE", [godId]);

        const angelCount = angelRes.rows[0].cnt;
        const dpBalance = Number(dpRes.rows[0].balance);
        const minAngels = Number(thresholdPolicy.min_angels ?? 500);
        const minDp = Number(thresholdPolicy.min_dp ?? 5000);
        const op = (logicPolicy.operator || "OR").toUpperCase();

        const meetsAngels = angelCount >= minAngels;
        const meetsDp = dpBalance >= minDp;
        const eligible = op === "AND" ? (meetsAngels && meetsDp) : (meetsAngels || meetsDp);

        if (!eligible) {
          const err = new Error(
            `Creating additional Worlds requires ${minAngels} Angels ${op} ${minDp} DP. You currently have ${angelCount} Angels and ${dpBalance} DP.`
          );
          err.status = 403;
          throw err;
        }

        if (meetsDp && (!meetsAngels || op === "AND")) {
          dpSpent = minDp;
          await client.query(
            "UPDATE dp_account SET balance = balance - $1, total_spent = total_spent + $1, updated_at = NOW() WHERE god_id = $2",
            [dpSpent, godId]
          );
          await client.query(
            `INSERT INTO dp_transaction (tx_type, sender_god_id, sender_debit, note)
             VALUES ('WORLD_CREATE_SPEND', $1, $2, $3)`,
            [godId, dpSpent, `Created additional World "${name.trim()}"`]
          );
        }
      }

      const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.floor(100 + Math.random() * 900);
      const wRes = await client.query(
        `INSERT INTO world (creator_god_id, name, slug, tagline, description, main_scenario, template_type, visibility, status, primary_concept_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9)
         RETURNING *`,
        [
          godId,
          name.trim(),
          slug,
          tagline || "",
          description || "",
          main_scenario.trim(),
          (template_type || "CUSTOM").toUpperCase(),
          (visibility || "PUBLIC").toUpperCase(),
          primary_concept_id || null
        ]
      );
      const world = wRes.rows[0];

      const initialRules = Array.isArray(rules) && rules.length > 0
        ? rules
        : [
            { category: "IDENTITY", title: "Respect Avatar Anonymity", body: "Avatars are sovereign identities within this World." },
            { category: "CANON", title: "Canon Approval", body: "Only approved roles may ratify contributions into official Canon." }
          ];

      for (let i = 0; i < initialRules.length; i++) {
        await client.query(
          `INSERT INTO world_rule (world_id, rule_order, category, title, body) VALUES ($1, $2, $3, $4, $5)`,
          [world.world_id, i + 1, initialRules[i].category || "GENERAL", initialRules[i].title, initialRules[i].body]
        );
      }

      const initialRoles = Array.isArray(roles) && roles.length > 0
        ? roles
        : [
            { name: "Villager", rank_order: 1, is_default: true, is_moderator: false, can_publish_canon: false, can_review_entry: false, can_promote_roles: false, can_remove_members: false, can_edit_rules: false },
            { name: "Noble", rank_order: 2, is_default: false, is_moderator: false, can_publish_canon: false, can_review_entry: false, can_promote_roles: false, can_remove_members: false, can_edit_rules: false },
            { name: "Priest / Moderator", rank_order: 3, is_default: false, is_moderator: true, can_publish_canon: true, can_review_entry: true, can_promote_roles: true, can_remove_members: true, can_edit_rules: false }
          ];

      for (const r of initialRoles) {
        await client.query(
          `INSERT INTO world_role
           (world_id, name, rank_order, is_default, is_moderator, can_publish_canon, can_review_entry, can_promote_roles, can_remove_members, can_edit_rules)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            world.world_id,
            r.name,
            r.rank_order || 1,
            Boolean(r.is_default),
            Boolean(r.is_moderator),
            Boolean(r.can_publish_canon),
            Boolean(r.can_review_entry),
            Boolean(r.can_promote_roles),
            Boolean(r.can_remove_members ?? r.is_moderator),
            Boolean(r.can_edit_rules)
          ]
        );
      }

      await client.query(
        `INSERT INTO convo_channel (world_id, name, category, description) VALUES
         ($1, 'general', 'GENERAL', 'General World discussion'),
         ($1, 'story-ideas', 'STORY_IDEAS', 'Propose future scenarios and Tales')`,
        [world.world_id]
      );

      await logActivity({
        actorGodId: godId,
        category: "POST",
        actionType: "WORLD_CREATED",
        targetType: "WORLD",
        targetId: world.world_id,
        targetOwnerGodId: godId,
        title: `Forged World "${world.name}"`,
        summary: (tagline || "").slice(0, 180)
      }, client);

      return { world, dpSpent };
    });

    return res.status(201).json({
      message: `World "${created.world.name}" forged!`,
      ...created
    });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "A World with that name already exists." });
    return res.status(err.status || 500).json({ error: err.message || "Failed to create World." });
  }
});

// GET /api/worlds/:worldId — Full World workspace
router.get("/:worldId", optionalAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const requesterGodId = req.god?.god_id || null;

    const wRes = await pool.query(
      `SELECT w.*, g.godname AS creator_godname, c.name AS primary_concept_name
       FROM world w
       JOIN god g ON g.god_id = w.creator_god_id
       LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
       WHERE w.world_id = $1 AND w.status <> 'DELETED'`,
      [worldId]
    );
    if (wRes.rows.length === 0) return res.status(404).json({ error: "World not found." });
    const world = wRes.rows[0];

    const actor = await getWorldActorPermissions(pool, worldId, requesterGodId);

    const [rulesRes, rolesRes, membersRes] = await Promise.all([
      pool.query("SELECT * FROM world_rule WHERE world_id = $1 ORDER BY rule_order ASC, created_at ASC", [worldId]),
      pool.query("SELECT * FROM world_role WHERE world_id = $1 ORDER BY rank_order ASC", [worldId]),
      pool.query(
        `SELECT a.*, g.godname, wr.name AS role_name, wr.rank_order, wm.status AS member_status, c.name AS assigned_concept_name
         FROM world_member wm
         JOIN avatar a ON a.avatar_id = wm.avatar_id
         JOIN god g ON g.god_id = a.god_id
         JOIN world_role wr ON wr.role_id = wm.role_id
         LEFT JOIN concept c ON c.concept_id = a.assigned_concept_id
         WHERE wm.world_id = $1 AND wm.status IN ('ACTIVE', 'SUSPENDED')
         ORDER BY wr.rank_order DESC, wm.joined_at ASC`,
        [worldId]
      )
    ]);

    let pendingRequests = [];
    if (actor.isCreator || actor.permissions?.can_review_entry) {
      const reqRes = await pool.query(
        `SELECT r.request_id, r.application_message, r.status, r.submitted_at,
                a.avatar_id, a.avatar_name, a.character_bio, c.name AS concept_name
         FROM world_entry_request r
         JOIN avatar a ON a.avatar_id = r.avatar_id
         LEFT JOIN concept c ON c.concept_id = a.assigned_concept_id
         WHERE r.world_id = $1 AND r.status = 'PENDING'
         ORDER BY r.submitted_at ASC`,
        [worldId]
      );
      pendingRequests = reqRes.rows;
    }

    let myPendingRequest = null;
    if (requesterGodId && !actor.isCreator) {
      const mine = await pool.query(
        `SELECT r.request_id, r.status, r.application_message, r.submitted_at, a.avatar_name
         FROM world_entry_request r
         JOIN avatar a ON a.avatar_id = r.avatar_id
         WHERE r.world_id = $1 AND r.god_id = $2
         ORDER BY r.submitted_at DESC LIMIT 1`,
        [worldId, requesterGodId]
      );
      if (mine.rows.length > 0) myPendingRequest = mine.rows[0];
    }

    const sanitizedMembers = membersRes.rows.map((m) => sanitizeAvatarDTO(m, requesterGodId));

    return res.json({
      world,
      rules: rulesRes.rows,
      roles: rolesRes.rows,
      members: sanitizedMembers,
      pending_requests: pendingRequests,
      my_membership: actor.member,
      my_permissions: actor.permissions,
      my_entry_request: myPendingRequest,
      is_creator: actor.isCreator
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load World." });
  }
});

// PATCH /api/worlds/:worldId — Update World settings or lifecycle status
router.patch("/:worldId", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const { tagline, description, main_scenario, visibility, status } = req.body;
    const wRes = await pool.query("SELECT creator_god_id FROM world WHERE world_id = $1", [worldId]);
    if (wRes.rows.length === 0 || wRes.rows[0].creator_god_id !== req.god.god_id) {
      return res.status(403).json({ error: "Only the World Creator can edit World settings." });
    }
    const upd = await pool.query(
      `UPDATE world
       SET tagline = COALESCE($1, tagline),
           description = COALESCE($2, description),
           main_scenario = COALESCE($3, main_scenario),
           visibility = COALESCE($4, visibility),
           status = COALESCE($5, status),
           updated_at = NOW()
       WHERE world_id = $6
       RETURNING *`,
      [tagline, description, main_scenario, visibility?.toUpperCase(), status?.toUpperCase(), worldId]
    );
    return res.json({ world: upd.rows[0] });
  } catch (err) {
    return res.status(400).json({ error: "Failed to update World settings." });
  }
});

// POST /api/worlds/:worldId/rules — Add World rule
router.post("/:worldId/rules", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const { category, title, body } = req.body;
    if (!title || !body) return res.status(400).json({ error: "Rule title and body are required." });

    const actor = await getWorldActorPermissions(pool, worldId, req.god.god_id);
    if (!actor.isCreator && !actor.permissions?.can_edit_rules) {
      return res.status(403).json({ error: "Permission denied to edit World rules." });
    }
    const countRes = await pool.query("SELECT COALESCE(MAX(rule_order), 0)::int + 1 AS next_order FROM world_rule WHERE world_id = $1", [worldId]);
    const ins = await pool.query(
      `INSERT INTO world_rule (world_id, rule_order, category, title, body) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [worldId, countRes.rows[0].next_order, (category || "GENERAL").toUpperCase(), title.trim(), body.trim()]
    );
    return res.status(201).json({ rule: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to add World rule." });
  }
});

// DELETE /api/worlds/:worldId/rules/:ruleId
router.delete("/:worldId/rules/:ruleId", requireAuth, async (req, res) => {
  try {
    const { worldId, ruleId } = req.params;
    const actor = await getWorldActorPermissions(pool, worldId, req.god.god_id);
    if (!actor.isCreator && !actor.permissions?.can_edit_rules) {
      return res.status(403).json({ error: "Permission denied to delete World rules." });
    }
    await pool.query("DELETE FROM world_rule WHERE rule_id = $1 AND world_id = $2", [ruleId, worldId]);
    return res.json({ message: "Rule removed." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to remove World rule." });
  }
});

// POST /api/worlds/:worldId/roles — Creator adds a custom role
router.post("/:worldId/roles", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const {
      name, rank_order, is_default, is_moderator,
      can_read, can_post_convo, can_upload_media, can_submit_tales,
      can_publish_canon, can_review_entry, can_promote_roles, can_remove_members, can_edit_rules
    } = req.body;

    const wRes = await pool.query("SELECT creator_god_id FROM world WHERE world_id = $1", [worldId]);
    if (wRes.rows.length === 0 || wRes.rows[0].creator_god_id !== req.god.god_id) {
      return res.status(403).json({ error: "Only the World Creator can define roles." });
    }
    if (!name || !name.trim()) return res.status(400).json({ error: "Role name is required." });

    const role = await withTransaction(async (client) => {
      if (is_default) {
        await client.query("UPDATE world_role SET is_default = FALSE WHERE world_id = $1", [worldId]);
      }
      const ins = await client.query(
        `INSERT INTO world_role
         (world_id, name, rank_order, is_default, is_moderator, can_read, can_post_convo, can_upload_media, can_submit_tales,
          can_publish_canon, can_review_entry, can_promote_roles, can_remove_members, can_edit_rules)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          worldId, name.trim(), Number(rank_order || 2), Boolean(is_default), Boolean(is_moderator),
          can_read !== false, can_post_convo !== false, can_upload_media !== false, can_submit_tales !== false,
          Boolean(can_publish_canon), Boolean(can_review_entry), Boolean(can_promote_roles), Boolean(can_remove_members), Boolean(can_edit_rules)
        ]
      );
      return ins.rows[0];
    });
    return res.status(201).json({ role });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Role name already exists in this World." });
    return res.status(500).json({ error: "Failed to create role." });
  }
});

// POST /api/worlds/:worldId/requests/:requestId/review — Confirmed Decision #4: Approve or Reject entry request
router.post("/:worldId/requests/:requestId/review", requireAuth, async (req, res) => {
  try {
    const { worldId, requestId } = req.params;
    const { decision, role_id, decision_note } = req.body; // APPROVED | REJECTED

    if (!["APPROVED", "REJECTED"].includes(decision)) {
      return res.status(400).json({ error: "Decision must be APPROVED or REJECTED." });
    }

    const result = await withTransaction(async (client) => {
      const wRes = await client.query("SELECT * FROM world WHERE world_id = $1", [worldId]);
      if (wRes.rows.length === 0) {
        const err = new Error("World not found.");
        err.status = 404;
        throw err;
      }
      const world = wRes.rows[0];

      const actor = await getWorldActorPermissions(client, worldId, req.god.god_id);
      if (!actor.isCreator && !actor.permissions?.can_review_entry) {
        const err = new Error("Only the World Creator or authorized Moderators may review entry requests.");
        err.status = 403;
        throw err;
      }

      const rRes = await client.query(
        "SELECT * FROM world_entry_request WHERE request_id = $1 AND world_id = $2 AND status = 'PENDING' FOR UPDATE",
        [requestId, worldId]
      );
      if (rRes.rows.length === 0) {
        const err = new Error("Pending entry request not found.");
        err.status = 404;
        throw err;
      }
      const entryReq = rRes.rows[0];

      await client.query(
        `UPDATE world_entry_request
         SET status = $1, reviewer_god_id = $2, decision_note = $3, reviewed_at = NOW()
         WHERE request_id = $4`,
        [decision, req.god.god_id, decision_note || null, requestId]
      );

      if (decision === "APPROVED") {
        let assignedRoleId = role_id;
        if (!assignedRoleId) {
          const defRole = await client.query(
            "SELECT role_id FROM world_role WHERE world_id = $1 ORDER BY is_default DESC, rank_order ASC LIMIT 1",
            [worldId]
          );
          assignedRoleId = defRole.rows[0].role_id;
        }

        await client.query(
          `INSERT INTO world_member (world_id, avatar_id, role_id, status)
           VALUES ($1, $2, $3, 'ACTIVE')
           ON CONFLICT (world_id, avatar_id) DO UPDATE SET role_id = $3, status = 'ACTIVE'`,
          [worldId, entryReq.avatar_id, assignedRoleId]
        );

        await client.query(
          `INSERT INTO avatar_history (avatar_id, world_id, event_type, summary, actor_label)
           VALUES ($1, $2, 'WORLD_ENTRY_APPROVED', 'Entered World as an approved Avatar', 'World Authority')`,
          [entryReq.avatar_id, worldId]
        );
      }

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'WORLD_ENTRY', $2, $3)`,
        [
          entryReq.god_id,
          `World Entry ${decision}: ${world.name}`,
          decision === "APPROVED"
            ? `Your Avatar has been granted entry into ${world.name}.`
            : `Your entry request to ${world.name} was declined.`
        ]
      );

      return { decision };
    });

    return res.json({ message: `Entry request ${result.decision.toLowerCase()}.`, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to review entry request." });
  }
});

// POST /api/worlds/:worldId/members/:avatarId/promote — Promote/demote Avatar role (Creator or Moderator with can_promote_roles)
router.post("/:worldId/members/:avatarId/promote", requireAuth, async (req, res) => {
  try {
    const { worldId, avatarId } = req.params;
    const { role_id } = req.body;

    const actor = await getWorldActorPermissions(pool, worldId, req.god.god_id);
    if (!actor.isCreator && !actor.permissions?.can_promote_roles) {
      return res.status(403).json({ error: "Only the World Creator or authorized Moderators can assign roles here." });
    }

    const roleRes = await pool.query("SELECT * FROM world_role WHERE role_id = $1 AND world_id = $2", [role_id, worldId]);
    if (roleRes.rows.length === 0) return res.status(404).json({ error: "Role not found in this World." });
    const targetRole = roleRes.rows[0];

    if (!actor.isCreator && targetRole.rank_order >= actor.permissions.rank_order) {
      return res.status(403).json({ error: "Moderators cannot promote members to or above their own rank." });
    }

    const upd = await pool.query(
      "UPDATE world_member SET role_id = $1 WHERE world_id = $2 AND avatar_id = $3 RETURNING *",
      [role_id, worldId, avatarId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Member not found in this World." });

    const avRes = await pool.query("SELECT god_id FROM avatar WHERE avatar_id = $1", [avatarId]);
    await pool.query(
      `INSERT INTO avatar_history (avatar_id, world_id, event_type, summary, actor_label)
       VALUES ($1, $2, 'ROLE_CHANGED', $3, $4)`,
      [avatarId, worldId, `Assigned role: ${targetRole.name}`, actor.isCreator ? "World Creator" : actor.member.avatar_name]
    );
    if (avRes.rows.length > 0) {
      await pool.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'ROLE_CHANGED', 'World Role Updated', $2)`,
        [avRes.rows[0].god_id, `Your Avatar's role was updated to ${targetRole.name}.`]
      );
    }

    return res.json({ message: `Avatar role updated to ${targetRole.name}.` });
  } catch (err) {
    return res.status(500).json({ error: "Failed to promote Avatar." });
  }
});

// POST /api/worlds/:worldId/members/:avatarId/status — Suspend, remove, or restore member
router.post("/:worldId/members/:avatarId/status", requireAuth, async (req, res) => {
  try {
    const { worldId, avatarId } = req.params;
    const { status } = req.body; // ACTIVE | SUSPENDED | REMOVED
    if (!["ACTIVE", "SUSPENDED", "REMOVED"].includes(status)) {
      return res.status(400).json({ error: "Status must be ACTIVE, SUSPENDED, or REMOVED." });
    }
    const actor = await getWorldActorPermissions(pool, worldId, req.god.god_id);
    if (!actor.isCreator && !actor.permissions?.can_remove_members) {
      return res.status(403).json({ error: "Permission denied to manage World members." });
    }
    await pool.query(
      "UPDATE world_member SET status = $1 WHERE world_id = $2 AND avatar_id = $3",
      [status, worldId, avatarId]
    );
    await pool.query(
      `INSERT INTO avatar_history (avatar_id, world_id, event_type, summary, actor_label)
       VALUES ($1, $2, 'MEMBERSHIP_STATUS', $3, $4)`,
      [avatarId, worldId, `Membership status changed to ${status}`, actor.isCreator ? "World Creator" : "Moderator"]
    );
    return res.json({ message: `Member status set to ${status}.` });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update member status." });
  }
});

// POST /api/worlds/:worldId/invitations — Invite a God to a World
router.post("/:worldId/invitations", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const { invitee_god_id, message } = req.body;
    const wRes = await pool.query("SELECT * FROM world WHERE world_id = $1", [worldId]);
    if (wRes.rows.length === 0 || wRes.rows[0].creator_god_id !== req.god.god_id) {
      return res.status(403).json({ error: "Only the World Creator can issue invitations." });
    }
    const ins = await pool.query(
      `INSERT INTO world_invitation (world_id, inviter_god_id, invitee_god_id, message)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [worldId, req.god.god_id, invitee_god_id, message || `Invited to join ${wRes.rows[0].name}`]
    );
    await pool.query(
      `INSERT INTO notification (god_id, category, title, body)
       VALUES ($1, 'WORLD_INVITATION', 'World Invitation Received', $2)`,
      [invitee_god_id, `${req.god.godname} invited you to enter "${wRes.rows[0].name}".`]
    );
    return res.status(201).json({ invitation: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send invitation." });
  }
});

// POST /api/worlds/:worldId/invitations/:invitationId/respond — Accept invitation with new Avatar
router.post("/:worldId/invitations/:invitationId/respond", requireAuth, async (req, res) => {
  try {
    const { worldId, invitationId } = req.params;
    const { decision, avatar_name, character_bio } = req.body; // ACCEPTED | DECLINED
    if (!["ACCEPTED", "DECLINED"].includes(decision)) {
      return res.status(400).json({ error: "Decision must be ACCEPTED or DECLINED." });
    }

    const outcome = await withTransaction(async (client) => {
      const invRes = await client.query(
        `SELECT * FROM world_invitation WHERE invitation_id = $1 AND world_id = $2 AND invitee_god_id = $3 AND status = 'PENDING' FOR UPDATE`,
        [invitationId, worldId, req.god.god_id]
      );
      if (invRes.rows.length === 0) {
        const err = new Error("Pending invitation not found.");
        err.status = 404;
        throw err;
      }

      await client.query(
        `UPDATE world_invitation SET status = $1, responded_at = NOW() WHERE invitation_id = $2`,
        [decision, invitationId]
      );

      if (decision === "ACCEPTED") {
        if (!avatar_name || !avatar_name.trim()) {
          const err = new Error("Avatar name is required to accept a World invitation.");
          err.status = 400;
          throw err;
        }
        const avRes = await client.query(
          `INSERT INTO avatar (god_id, world_id, avatar_name, character_bio, is_identity_revealed)
           VALUES ($1, $2, $3, $4, FALSE) RETURNING *`,
          [req.god.god_id, worldId, avatar_name.trim(), character_bio || ""]
        );
        const defRole = await client.query(
          "SELECT role_id FROM world_role WHERE world_id = $1 ORDER BY is_default DESC, rank_order ASC LIMIT 1",
          [worldId]
        );
        await client.query(
          `INSERT INTO world_member (world_id, avatar_id, role_id, status) VALUES ($1, $2, $3, 'ACTIVE')`,
          [worldId, avRes.rows[0].avatar_id, defRole.rows[0].role_id]
        );
        return { decision, avatar: sanitizeAvatarDTO(avRes.rows[0], req.god.god_id) };
      }
      return { decision };
    });

    return res.json(outcome);
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Avatar name taken or you already belong to this World." });
    return res.status(err.status || 500).json({ error: err.message || "Failed to respond to invitation." });
  }
});

module.exports = router;
