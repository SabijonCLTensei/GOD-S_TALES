const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { getPolicy, getAllPolicies } = require("../config/policy");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/domain/dashboard — Complete personal Domain view
router.get("/dashboard", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const [godRes, conceptsRes, angelConceptsRes, countsRes, worldsRes, avatarsRes, tasksRes, renameHistRes, invitationsRes, policies] =
      await Promise.all([
        pool.query(
          `SELECT g.god_id, g.email, g.godname, g.domain_name, g.domain_rename_count, g.is_admin, g.admin_aspect, g.created_at,
                  p.bio, p.avatar_url, p.cover_url, p.aura_theme, p.profile_visibility, p.concept_visibility, p.world_visibility, p.follower_visibility, p.allow_pm_from,
                  p.video_visibility, p.liked_visibility, p.echo_visibility, p.following_visibility, p.comment_visibility, p.activity_visibility,
                  dp.balance AS dp_balance, dp.total_earned, dp.total_spent
           FROM god g
           JOIN god_profile p ON p.god_id = g.god_id
           JOIN dp_account dp ON dp.god_id = g.god_id
           WHERE g.god_id = $1`,
          [godId]
        ),
        pool.query(
          `SELECT gc.association_role, gc.acquired_at, c.concept_id, c.name, c.category, c.description, c.concept_type
           FROM god_concept gc
           JOIN concept c ON c.concept_id = gc.concept_id
           WHERE gc.god_id = $1
           ORDER BY CASE gc.association_role WHEN 'PRIMARY' THEN 1 ELSE 2 END, gc.acquired_at ASC`,
          [godId]
        ),
        pool.query(
          `SELECT ac.angel_concept_id, ac.contributed_at, c.concept_id, c.name AS concept_name, c.category,
                  g.god_id AS angel_god_id, g.godname AS angel_godname
           FROM angel_concept ac
           JOIN concept c ON c.concept_id = ac.concept_id
           JOIN god g ON g.god_id = ac.angel_god_id
           WHERE ac.followed_god_id = $1 AND ac.is_active = TRUE
           ORDER BY ac.contributed_at DESC`,
          [godId]
        ),
        pool.query(
          `SELECT
             (SELECT COUNT(*)::int FROM angel_follow WHERE followed_god_id = $1 AND is_active = TRUE) AS angel_count,
             (SELECT COUNT(*)::int FROM angel_follow WHERE angel_god_id = $1 AND is_active = TRUE) AS following_count,
             (SELECT COUNT(*)::int FROM neighbor WHERE (requester_god_id = $1 OR addressee_god_id = $1) AND status = 'ACCEPTED') AS neighbor_count,
             (SELECT COUNT(*)::int FROM notification WHERE god_id = $1 AND is_read = FALSE) AS unread_notifications`,
          [godId]
        ),
        pool.query(
          `SELECT w.*, c.name AS primary_concept_name,
                  (SELECT COUNT(*)::int FROM world_member wm WHERE wm.world_id = w.world_id AND wm.status = 'ACTIVE') AS member_count
           FROM world w
           LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
           WHERE w.creator_god_id = $1 AND w.status <> 'DELETED'
           ORDER BY w.created_at DESC`,
          [godId]
        ),
        pool.query(
          `SELECT a.*, w.name AS world_name, wr.name AS role_name, wm.status AS member_status, c.name AS assigned_concept_name
           FROM avatar a
           JOIN world w ON w.world_id = a.world_id
           LEFT JOIN world_member wm ON wm.avatar_id = a.avatar_id
           LEFT JOIN world_role wr ON wr.role_id = wm.role_id
           LEFT JOIN concept c ON c.concept_id = a.assigned_concept_id
           WHERE a.god_id = $1
           ORDER BY a.created_at DESC`,
          [godId]
        ),
        pool.query(
          `SELECT t.*, g1.godname AS assigner_godname, g2.godname AS angel_godname
           FROM angel_task t
           JOIN god g1 ON g1.god_id = t.assigner_god_id
           JOIN god g2 ON g2.god_id = t.angel_god_id
           WHERE t.assigner_god_id = $1 OR t.angel_god_id = $1
           ORDER BY t.created_at DESC`,
          [godId]
        ),
        pool.query(
          `SELECT * FROM god_domain_history WHERE god_id = $1 ORDER BY changed_at DESC LIMIT 20`,
          [godId]
        ),
        pool.query(
          `SELECT wi.*, w.name AS world_name, g.godname AS inviter_godname
           FROM world_invitation wi
           JOIN world w ON w.world_id = wi.world_id
           JOIN god g ON g.god_id = wi.inviter_god_id
           WHERE wi.invitee_god_id = $1 AND wi.status = 'PENDING'
           ORDER BY wi.created_at DESC`,
          [godId]
        ),
        getAllPolicies()
      ]);

    return res.json({
      god: godRes.rows[0],
      concepts: conceptsRes.rows,
      angel_contributed_concepts: angelConceptsRes.rows,
      stats: countsRes.rows[0],
      my_worlds: worldsRes.rows,
      my_avatars: avatarsRes.rows,
      delegated_tasks: tasksRes.rows,
      domain_history: renameHistRes.rows,
      pending_invitations: invitationsRes.rows,
      policies
    });
  } catch (err) {
    console.error("[GET /api/domain/dashboard]", err);
    return res.status(500).json({ error: "Failed to load Domain dashboard." });
  }
});

// PATCH /api/domain/rename — Configurable Domain rename policy (OD-05)
router.patch("/rename", requireAuth, async (req, res) => {
  try {
    const { new_domain_name, payment_mode } = req.body; // payment_mode: 'AUTO' | 'DP' | 'ANGELS'
    if (!new_domain_name || new_domain_name.trim().length < 3) {
      return res.status(400).json({ error: "New Domain name must be at least 3 characters." });
    }

    const updated = await withTransaction(async (client) => {
      const policy = await getPolicy("OD-05_DOMAIN_RENAME", client);
      const godRes = await client.query("SELECT * FROM god WHERE god_id = $1 FOR UPDATE", [req.god.god_id]);
      const god = godRes.rows[0];

      const isFree = god.domain_rename_count < (policy.free_edits ?? 1);
      let dpCost = 0;

      if (!isFree) {
        const configuredDpCost = Number(policy.dp_cost ?? 500);
        const altAngelThreshold = Number(policy.alt_angel_threshold ?? 50);

        const [dpRes, angelRes] = await Promise.all([
          client.query("SELECT balance FROM dp_account WHERE god_id = $1 FOR UPDATE", [god.god_id]),
          client.query("SELECT COUNT(*)::int AS cnt FROM angel_follow WHERE followed_god_id = $1 AND is_active = TRUE", [god.god_id])
        ]);
        const dpBalance = Number(dpRes.rows[0].balance);
        const angelCount = angelRes.rows[0].cnt;

        const canUseAngels = altAngelThreshold > 0 && angelCount >= altAngelThreshold;
        const canUseDp = dpBalance >= configuredDpCost;

        if (payment_mode === "ANGELS") {
          if (!canUseAngels) {
            const err = new Error(`Domain rename by Angel threshold requires at least ${altAngelThreshold} Angels.`);
            err.status = 400;
            throw err;
          }
          dpCost = 0;
        } else if (canUseDp) {
          dpCost = configuredDpCost;
        } else if (canUseAngels && payment_mode !== "DP") {
          dpCost = 0;
        } else {
          const err = new Error(
            `Insufficient resources. Domain rename requires ${configuredDpCost} DP or ${altAngelThreshold} Angels after your free edit.`
          );
          err.status = 400;
          throw err;
        }
      }

      if (dpCost > 0) {
        await client.query(
          "UPDATE dp_account SET balance = balance - $1, total_spent = total_spent + $1, updated_at = NOW() WHERE god_id = $2",
          [dpCost, god.god_id]
        );
        await client.query(
          `INSERT INTO dp_transaction (tx_type, sender_god_id, sender_debit, note)
           VALUES ('DOMAIN_RENAME_SPEND', $1, $2, $3)`,
          [god.god_id, dpCost, `Renamed Domain from "${god.domain_name}" to "${new_domain_name.trim()}"`]
        );
      }

      const upd = await client.query(
        `UPDATE god SET domain_name = $1, domain_rename_count = domain_rename_count + 1, updated_at = NOW()
         WHERE god_id = $2 RETURNING domain_name, domain_rename_count`,
        [new_domain_name.trim(), god.god_id]
      );

      await client.query(
        `INSERT INTO god_domain_history (god_id, old_domain_name, new_domain_name, dp_cost)
         VALUES ($1, $2, $3, $4)`,
        [god.god_id, god.domain_name, new_domain_name.trim(), dpCost]
      );

      return { ...upd.rows[0], dp_spent: dpCost };
    });

    return res.json({ message: "Domain renamed successfully.", ...updated });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "That Domain name is already taken." });
    return res.status(err.status || 500).json({ error: err.message || "Failed to rename Domain." });
  }
});

// GET /api/domain/rename-history
router.get("/rename-history", requireAuth, async (req, res) => {
  try {
    const hist = await pool.query(
      "SELECT * FROM god_domain_history WHERE god_id = $1 ORDER BY changed_at DESC LIMIT 50",
      [req.god.god_id]
    );
    return res.json({ history: hist.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Domain rename history." });
  }
});

// PATCH /api/domain/profile — Update bio, aura theme, and privacy controls
router.patch("/profile", requireAuth, async (req, res) => {
  try {
    const {
      bio,
      avatar_url,
      cover_url,
      aura_theme,
      profile_visibility,
      concept_visibility,
      world_visibility,
      follower_visibility,
      allow_pm_from,
      video_visibility,
      liked_visibility,
      echo_visibility,
      following_visibility,
      comment_visibility,
      activity_visibility
    } = req.body;
    const result = await pool.query(
      `UPDATE god_profile
       SET bio = COALESCE($1, bio),
           avatar_url = COALESCE($2, avatar_url),
           cover_url = COALESCE($3, cover_url),
           aura_theme = COALESCE($4, aura_theme),
           profile_visibility = COALESCE($5, profile_visibility),
           concept_visibility = COALESCE($6, concept_visibility),
           world_visibility = COALESCE($7, world_visibility),
           follower_visibility = COALESCE($8, follower_visibility),
           allow_pm_from = COALESCE($9, allow_pm_from),
           video_visibility = COALESCE($10, video_visibility),
           liked_visibility = COALESCE($11, liked_visibility),
           echo_visibility = COALESCE($12, echo_visibility),
           following_visibility = COALESCE($13, following_visibility),
           comment_visibility = COALESCE($14, comment_visibility),
           activity_visibility = COALESCE($15, activity_visibility),
           updated_at = NOW()
       WHERE god_id = $16
       RETURNING *`,
      [
        bio,
        avatar_url,
        cover_url,
        aura_theme,
        profile_visibility,
        concept_visibility,
        world_visibility,
        follower_visibility,
        allow_pm_from,
        video_visibility,
        liked_visibility,
        echo_visibility,
        following_visibility,
        comment_visibility,
        activity_visibility,
        req.god.god_id
      ]
    );
    return res.json({ profile: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update God profile." });
  }
});

module.exports = router;
