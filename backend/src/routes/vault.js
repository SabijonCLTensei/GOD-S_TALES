const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { logActivity } = require("../config/activity");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/vault/bookmarks — Enriched saved Tales, Media, Heavenly Posts & Games with live target metadata & privacy checks
router.get("/bookmarks", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const rows = await pool.query(
      `SELECT
         b.bookmark_id,
         b.god_id,
         b.target_type,
         b.target_id,
         b.title,
         b.subtitle,
         b.created_at,
         -- Heavenly Post target fields
         hp.post_id AS hp_post_id,
         hp.title AS hp_title,
         hp.body AS hp_body,
         hp.post_type AS hp_post_type,
         hp.media_url AS hp_media_url,
         hp.visibility AS hp_visibility,
         hp.likes_count AS hp_likes_count,
         hp.author_god_id AS hp_author_god_id,
         hpg.godname AS hp_author_godname,
         hpp.avatar_url AS hp_author_avatar_url,
         (SELECT COUNT(*)::int FROM heavenly_post_comment hpc WHERE hpc.post_id = hp.post_id) AS hp_comments_count,
         (SELECT reaction_type FROM heavenly_post_reaction hpr WHERE hpr.post_id = hp.post_id AND hpr.god_id = $1 LIMIT 1) AS hp_my_reaction,
         CASE
           WHEN hp.post_id IS NULL THEN FALSE
           WHEN hp.visibility = 'PUBLIC' THEN TRUE
           WHEN hp.author_god_id = $1 THEN TRUE
           WHEN EXISTS (
             SELECT 1 FROM neighbor n
             WHERE ((n.requester_god_id = $1 AND n.addressee_god_id = hp.author_god_id)
                 OR (n.requester_god_id = hp.author_god_id AND n.addressee_god_id = $1))
               AND n.status = 'ACCEPTED'
           ) THEN TRUE
           ELSE FALSE
         END AS hp_accessible,
         -- World Media target fields
         m.media_id AS m_media_id,
         m.world_id AS m_world_id,
         mw.name AS m_world_name,
         mw.visibility AS m_world_visibility,
         m.title AS m_title,
         m.description AS m_description,
         m.media_type AS m_media_type,
         m.file_url AS m_file_url,
         m.likes_count AS m_likes_count,
         mg.godname AS m_uploader_godname,
         mp.avatar_url AS m_uploader_avatar_url,
         m.uploader_avatar_id AS m_uploader_avatar_id,
         ma.avatar_name AS m_avatar_name,
         ma.is_identity_revealed AS m_avatar_revealed,
         m.uploader_god_id AS m_uploader_god_id,
         (SELECT COUNT(*)::int FROM media_comment mc WHERE mc.media_id = m.media_id) AS m_comments_count,
         EXISTS (SELECT 1 FROM media_reaction mr WHERE mr.media_id = m.media_id AND mr.god_id = $1) AS m_is_liked,
         -- Tale target fields
         t.tale_id AS t_tale_id,
         t.world_id AS t_world_id,
         tw.name AS t_world_name,
         t.title AS t_title,
         t.summary AS t_summary,
         t.likes_count AS t_likes_count,
         EXISTS (SELECT 1 FROM tale_reaction tr WHERE tr.tale_id = t.tale_id AND tr.god_id = $1) AS t_is_liked,
         -- Game target fields
         pg.game_id AS g_game_id,
         pg.title AS g_title,
         pg.description AS g_description,
         pg.status AS g_status,
         pg.thumbnail_url AS g_thumbnail_url
       FROM god_bookmark b
       LEFT JOIN heavenly_post hp ON b.target_type = 'HEAVENLY_POST' AND hp.post_id = b.target_id
       LEFT JOIN god hpg ON hpg.god_id = hp.author_god_id
       LEFT JOIN god_profile hpp ON hpp.god_id = hp.author_god_id
       LEFT JOIN media m ON b.target_type = 'MEDIA' AND m.media_id = b.target_id
       LEFT JOIN world mw ON mw.world_id = m.world_id
       LEFT JOIN god mg ON mg.god_id = m.uploader_god_id
       LEFT JOIN god_profile mp ON mp.god_id = m.uploader_god_id
       LEFT JOIN avatar ma ON ma.avatar_id = m.uploader_avatar_id
       LEFT JOIN tale t ON b.target_type = 'TALE' AND t.tale_id = b.target_id
       LEFT JOIN world tw ON tw.world_id = t.world_id
       LEFT JOIN paas_game pg ON b.target_type = 'GAME' AND pg.game_id = b.target_id
       WHERE b.god_id = $1
       ORDER BY b.created_at DESC
       LIMIT 200`,
      [godId]
    );

    const bookmarks = rows.rows.map((r) => {
      let mediaType = r.target_type;
      let mediaUrl = "";
      let body = "";
      let authorGodId = null;
      let authorGodname = "";
      let authorAvatarUrl = "";
      let worldId = null;
      let worldName = "";
      let likesCount = 0;
      let commentsCount = 0;
      let isLiked = false;
      let isUnavailable = false;
      let unavailableReason = "";
      let displayTitle = r.title;

      if (r.target_type === "HEAVENLY_POST") {
        if (!r.hp_post_id) {
          isUnavailable = true;
          unavailableReason = "This saved post has been deleted.";
        } else if (!r.hp_accessible) {
          isUnavailable = true;
          unavailableReason = "This saved post is private or restricted to Neighbors.";
        } else {
          displayTitle = r.hp_title || r.title;
          mediaType = r.hp_post_type || "TEXT";
          mediaUrl = r.hp_media_url || "";
          body = r.hp_body || "";
          authorGodId = r.hp_author_god_id;
          authorGodname = r.hp_author_godname || "";
          authorAvatarUrl = r.hp_author_avatar_url || "";
          likesCount = Number(r.hp_likes_count || 0);
          commentsCount = Number(r.hp_comments_count || 0);
          isLiked = Boolean(r.hp_my_reaction);
        }
      } else if (r.target_type === "MEDIA") {
        if (!r.m_media_id) {
          isUnavailable = true;
          unavailableReason = "This saved media item has been deleted.";
        } else {
          displayTitle = r.m_title || r.title;
          mediaType = r.m_media_type || "VIDEO";
          mediaUrl = r.m_file_url || "";
          body = r.m_description || "";
          worldId = r.m_world_id;
          worldName = r.m_world_name || "";
          const revealed = !r.m_uploader_avatar_id || r.m_avatar_revealed === true;
          authorGodId = revealed ? r.m_uploader_god_id : null;
          authorGodname = revealed ? (r.m_uploader_godname || "Creator") : (r.m_avatar_name || "Anonymous Avatar");
          authorAvatarUrl = revealed ? (r.m_uploader_avatar_url || "") : "";
          likesCount = Number(r.m_likes_count || 0);
          commentsCount = Number(r.m_comments_count || 0);
          isLiked = Boolean(r.m_is_liked);
        }
      } else if (r.target_type === "TALE") {
        if (!r.t_tale_id) {
          isUnavailable = true;
          unavailableReason = "This saved tale has been deleted.";
        } else {
          displayTitle = r.t_title || r.title;
          mediaType = "TALE";
          body = r.t_summary || "";
          worldId = r.t_world_id;
          worldName = r.t_world_name || "";
          likesCount = Number(r.t_likes_count || 0);
          isLiked = Boolean(r.t_is_liked);
        }
      } else if (r.target_type === "GAME") {
        if (!r.g_game_id) {
          isUnavailable = true;
          unavailableReason = "This saved game is no longer available.";
        } else {
          displayTitle = r.g_title || r.title;
          mediaType = "GAME";
          body = r.g_description || "";
        }
      }

      return {
        bookmark_id: r.bookmark_id,
        god_id: r.god_id,
        target_type: r.target_type,
        target_id: r.target_id,
        title: displayTitle,
        subtitle: r.subtitle || (worldName ? worldName : authorGodname ? `@${authorGodname}` : ""),
        created_at: r.created_at,
        media_type: mediaType,
        media_url: isUnavailable ? "" : mediaUrl,
        body: isUnavailable ? "" : body,
        author_god_id: authorGodId,
        author_godname: authorGodname,
        author_avatar_url: authorAvatarUrl,
        world_id: worldId,
        world_name: worldName,
        likes_count: likesCount,
        comments_count: commentsCount,
        is_liked: isLiked,
        is_unavailable: isUnavailable,
        unavailable_reason: unavailableReason
      };
    });

    return res.json({ bookmarks });
  } catch (err) {
    console.error("[GET /api/vault/bookmarks]", err);
    return res.status(500).json({ error: "Failed to load Cosmic Vault bookmarks." });
  }
});

// POST /api/vault/bookmarks — Toggle bookmark
router.post("/bookmarks", requireAuth, async (req, res) => {
  try {
    const { target_type, target_id, title, subtitle } = req.body || {};
    if (!target_type || !target_id) {
      return res.status(400).json({ error: "target_type and target_id are required." });
    }
    const existing = await pool.query(
      "SELECT bookmark_id FROM god_bookmark WHERE god_id = $1 AND target_type = $2 AND target_id = $3",
      [req.god.god_id, target_type, target_id]
    );
    if (existing.rows.length > 0) {
      await pool.query("DELETE FROM god_bookmark WHERE bookmark_id = $1", [existing.rows[0].bookmark_id]);
      return res.json({ saved: false, message: "Removed from Cosmic Vault." });
    }
    const ins = await pool.query(
      `INSERT INTO god_bookmark (god_id, target_type, target_id, title, subtitle)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.god.god_id, target_type, target_id, (title || "Saved Lore").slice(0, 180), (subtitle || "").slice(0, 180)]
    );
    await logActivity({
      actorGodId: req.god.god_id,
      category: "POST",
      actionType: "BOOKMARK_SAVED",
      targetType: String(target_type).toUpperCase(),
      targetId: String(target_id),
      title: `Saved ${(title || "Item").slice(0, 160)}`,
      summary: (subtitle || "").slice(0, 160)
    });
    return res.status(201).json({ saved: true, bookmark: ins.rows[0], message: "Saved to Cosmic Vault!" });
  } catch (err) {
    return res.status(500).json({ error: "Failed to toggle bookmark." });
  }
});

// GET /api/vault/checkin — Check daily blessing status
router.get("/checkin", requireAuth, async (req, res) => {
  try {
    const resRow = await pool.query(
      "SELECT streak_count, last_checkin_date, (last_checkin_date = CURRENT_DATE) AS claimed_today FROM god_checkin WHERE god_id = $1",
      [req.god.god_id]
    );
    if (resRow.rows.length === 0) {
      return res.json({ streak_count: 0, claimed_today: false });
    }
    return res.json(resRow.rows[0]);
  } catch (err) {
    return res.status(500).json({ error: "Failed to load check-in status." });
  }
});

// POST /api/vault/checkin — Claim +5 DP daily celestial check-in streak
router.post("/checkin", requireAuth, async (req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      const existing = await client.query("SELECT * FROM god_checkin WHERE god_id = $1 FOR UPDATE", [req.god.god_id]);
      const todayCheck = await client.query("SELECT CURRENT_DATE AS today, (CURRENT_DATE - INTERVAL '1 day')::date AS yesterday");
      const today = String(todayCheck.rows[0].today).slice(0, 10);
      const yesterday = String(todayCheck.rows[0].yesterday).slice(0, 10);

      let newStreak = 1;
      if (existing.rows.length > 0) {
        const lastDate = existing.rows[0].last_checkin_date
          ? String(existing.rows[0].last_checkin_date).slice(0, 10)
          : null;
        if (lastDate === today) {
          return { already_claimed: true, streak_count: existing.rows[0].streak_count, dp_awarded: 0 };
        }
        newStreak = lastDate === yesterday ? existing.rows[0].streak_count + 1 : 1;
        await client.query(
          "UPDATE god_checkin SET streak_count = $1, last_checkin_date = CURRENT_DATE, updated_at = NOW() WHERE god_id = $2",
          [newStreak, req.god.god_id]
        );
      } else {
        await client.query(
          "INSERT INTO god_checkin (god_id, streak_count, last_checkin_date) VALUES ($1, 1, CURRENT_DATE)",
          [req.god.god_id]
        );
      }

      const bonus = 5;
      await client.query(
        "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
        [bonus, req.god.god_id]
      );
      await client.query(
        `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
         VALUES ('DAILY_CHECKIN', $1, $2, $2, $3)`,
        [req.god.god_id, bonus, `Daily Celestial Blessing (Day ${newStreak} Streak)`]
      );
      await logActivity({
        actorGodId: req.god.god_id,
        category: "DP",
        actionType: "DAILY_CHECKIN_REWARD",
        targetType: "GOD",
        targetId: req.god.god_id,
        targetOwnerGodId: req.god.god_id,
        title: `+${bonus} DP Daily Blessing (Day ${newStreak})`,
        summary: "Daily Celestial Check-In reward",
        metadata: { streak_count: newStreak, dp_awarded: bonus }
      }, client);
      return { already_claimed: false, streak_count: newStreak, dp_awarded: bonus };
    });

    return res.json({
      ...result,
      message: result.already_claimed
        ? `Already claimed today! (Day ${result.streak_count} streak)`
        : `Daily Celestial Blessing claimed! +${result.dp_awarded} DP (Day ${result.streak_count} streak)`
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to claim daily blessing." });
  }
});

module.exports = router;
