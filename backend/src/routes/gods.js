const express = require("express");
const { pool } = require("../config/db");
const { optionalAuth, isGodOnline, getGodLastSeenAt } = require("../middleware/auth");

const router = express.Router();

// GET /api/gods/:godId — Privacy-controlled public/neighbor God profile
router.get("/gods/:godId", optionalAuth, async (req, res) => {
  try {
    const { godId } = req.params;
    const viewerGodId = req.god?.god_id || null;
    const isSelf = viewerGodId === godId;

    const gRes = await pool.query(
      `SELECT g.god_id, g.godname, g.domain_name, g.status, g.account_type, g.created_at,
              p.bio, p.avatar_url, p.cover_url, p.aura_theme, p.hide_ai_accounts,
              p.profile_visibility, p.concept_visibility, p.world_visibility, p.follower_visibility, p.allow_pm_from,
              p.video_visibility, p.liked_visibility, p.echo_visibility, p.following_visibility, p.comment_visibility, p.activity_visibility,
              dp.balance AS dp_balance, dp.total_earned AS earned_dp,
              (SELECT COUNT(*)::int FROM angel_follow af WHERE af.followed_god_id = g.god_id AND af.is_active = TRUE) AS angel_count,
              (SELECT COUNT(*)::int FROM neighbor n WHERE (n.requester_god_id = g.god_id OR n.addressee_god_id = g.god_id) AND n.status = 'ACCEPTED') AS neighbor_count
       FROM god g
       JOIN god_profile p ON p.god_id = g.god_id
       JOIN dp_account dp ON dp.god_id = g.god_id
       WHERE g.god_id = $1 AND g.status = 'ACTIVE'`,
      [godId]
    );

    if (gRes.rows.length === 0) {
      return res.status(404).json({ error: "God not found." });
    }
    const god = gRes.rows[0];

    // Check relationship & block status with viewer
    let isNeighbor = false;
    let neighborStatus = "NONE";
    let isFollowing = false;
    let isBlocked = false;

    if (viewerGodId && !isSelf) {
      const [nbRes, flRes, blkRes] = await Promise.all([
        pool.query(
          `SELECT status, requester_god_id FROM neighbor
           WHERE ((requester_god_id = $1 AND addressee_god_id = $2) OR (requester_god_id = $2 AND addressee_god_id = $1))
           ORDER BY updated_at DESC LIMIT 1`,
          [viewerGodId, godId]
        ),
        pool.query(
          `SELECT 1 FROM angel_follow WHERE angel_god_id = $1 AND followed_god_id = $2 AND is_active = TRUE`,
          [viewerGodId, godId]
        ),
        pool.query(
          `SELECT 1 FROM god_block
           WHERE (blocker_god_id = $1 AND blocked_god_id = $2) OR (blocker_god_id = $2 AND blocked_god_id = $1)`,
          [viewerGodId, godId]
        )
      ]);
      if (nbRes.rows.length > 0) {
        const nb = nbRes.rows[0];
        if (nb.status === "ACCEPTED") {
          isNeighbor = true;
          neighborStatus = "ACCEPTED";
        } else if (nb.status === "PENDING") {
          neighborStatus = nb.requester_god_id === viewerGodId ? "PENDING_SENT" : "PENDING_RECEIVED";
        }
      }
      isFollowing = flRes.rows.length > 0;
      isBlocked = blkRes.rows.length > 0;
    }

    const canSee = (vis) => {
      if (isSelf) return true;
      if (vis === "PUBLIC") return true;
      if (vis === "NEIGHBORS") return isNeighbor;
      return false;
    };

    if (!canSee(god.profile_visibility)) {
      return res.status(403).json({ error: "This God's Domain profile is restricted." });
    }

    const concepts = canSee(god.concept_visibility)
      ? (
          await pool.query(
            `SELECT gc.association_role, c.concept_id, c.name, c.category
             FROM god_concept gc
             JOIN concept c ON c.concept_id = gc.concept_id
             WHERE gc.god_id = $1`,
            [godId]
          )
        ).rows
      : [];

    const angelConcepts = canSee(god.concept_visibility)
      ? (
          await pool.query(
            `SELECT c.name AS concept_name, g.godname AS angel_godname
             FROM angel_concept ac
             JOIN concept c ON c.concept_id = ac.concept_id
             JOIN god g ON g.god_id = ac.angel_god_id
             WHERE ac.followed_god_id = $1 AND ac.is_active = TRUE`,
            [godId]
          )
        ).rows
      : [];

    const worlds = canSee(god.world_visibility)
      ? (
          await pool.query(
            `SELECT w.world_id, w.name, w.tagline, w.visibility, w.status, c.name AS primary_concept_name
             FROM world w
             LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
             WHERE w.creator_god_id = $1 AND w.visibility IN ('PUBLIC', 'RESTRICTED') AND w.status IN ('PUBLISHED', 'ACTIVE')
             ORDER BY w.created_at DESC`,
            [godId]
          )
        ).rows
      : [];

    const heavenlyPosts = (
      await pool.query(
        `SELECT hp.post_id, hp.title, hp.body, hp.post_type, hp.media_url, hp.visibility, hp.likes_count, hp.created_at,
                hp.echo_target_type, hp.echo_target_id,
                c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM heavenly_post_comment hpc WHERE hpc.post_id = hp.post_id) AS comments_count
         FROM heavenly_post hp
         LEFT JOIN concept c ON c.concept_id = hp.concept_id
         WHERE hp.author_god_id = $1
           AND (hp.visibility = 'PUBLIC' OR $2 = TRUE OR $3 = TRUE)
         ORDER BY hp.created_at DESC
         LIMIT 25`,
        [godId, isSelf, isNeighbor]
      )
    ).rows;

    const videos = canSee(god.video_visibility || "PUBLIC")
      ? heavenlyPosts.filter((p) => p.post_type === "VIDEO")
      : [];
    const echoes = canSee(god.echo_visibility || "PUBLIC")
      ? heavenlyPosts.filter((p) => Boolean(p.echo_target_id))
      : [];
    const likedPosts = canSee(god.liked_visibility || "PRIVATE")
      ? (
          await pool.query(
            `SELECT hp.post_id, hp.title, hp.body, hp.post_type, hp.media_url, hp.likes_count, hpr.created_at AS liked_at,
                    g.godname AS author_godname
             FROM heavenly_post_reaction hpr
             JOIN heavenly_post hp ON hp.post_id = hpr.post_id
             JOIN god g ON g.god_id = hp.author_god_id
             WHERE hpr.god_id = $1 AND (hp.visibility = 'PUBLIC' OR $2 = TRUE)
             ORDER BY hpr.created_at DESC
             LIMIT 25`,
            [godId, isSelf]
          )
        ).rows
      : [];
    const publicComments = canSee(god.comment_visibility || "PUBLIC")
      ? (
          await pool.query(
            `SELECT c.comment_id, c.post_id, c.body, c.created_at, hp.title AS post_title
             FROM heavenly_post_comment c
             JOIN heavenly_post hp ON hp.post_id = c.post_id
             WHERE c.author_god_id = $1 AND hp.visibility = 'PUBLIC'
             ORDER BY c.created_at DESC
             LIMIT 20`,
            [godId]
          )
        ).rows
      : [];
    const games = (
      await pool.query(
        `SELECT game_id, title, category, status, dp_reward_per_win, win_count, play_count
         FROM paas_game
         WHERE creator_god_id = $1 AND (status = 'APPROVED' OR $2 = TRUE)
         ORDER BY created_at DESC LIMIT 20`,
        [godId, isSelf]
      )
    ).rows;

    const liveRes = await pool.query(
      `SELECT stream_id, title, status, viewer_count, likes_count, started_at, last_heartbeat_at
       FROM live_stream
       WHERE host_god_id = $1
         AND status IN ('LIVE', 'RECONNECTING')
         AND last_heartbeat_at >= NOW() - INTERVAL '45 seconds'
       ORDER BY started_at DESC
       LIMIT 1`,
      [godId]
    ).catch(() => ({ rows: [] }));

    const liveRow = liveRes.rows[0] || null;
    const isHostConnectedFn = req.app?.locals?.isHostConnectedForStream;
    const genuinelyLive = Boolean(
      liveRow &&
      (
        (typeof isHostConnectedFn === "function" && isHostConnectedFn(liveRow.stream_id)) ||
        (Date.now() - new Date(liveRow.last_heartbeat_at).getTime() <= 45_000)
      )
    );

    const activeLiveStream = genuinelyLive
      ? {
          stream_id: liveRow.stream_id,
          title: liveRow.title,
          status: liveRow.status,
          viewer_count: liveRow.viewer_count,
          likes_count: liveRow.likes_count,
          started_at: liveRow.started_at,
          host_god_id: god.god_id,
          host_godname: god.godname
        }
      : null;
    const isOnline = Boolean(activeLiveStream) || isGodOnline(godId);
    const lastSeenAt = getGodLastSeenAt(godId);

    return res.json({
      god: {
        god_id: god.god_id,
        godname: god.godname,
        domain_name: god.domain_name,
        bio: god.bio,
        avatar_url: god.avatar_url,
        cover_url: god.cover_url,
        aura_theme: god.aura_theme,
        dp_balance: god.dp_balance,
        earned_dp: god.earned_dp,
        angel_count: canSee(god.follower_visibility) ? god.angel_count : null,
        neighbor_count: god.neighbor_count,
        allow_pm_from: god.allow_pm_from,
        created_at: god.created_at,
        is_online: isOnline,
        last_seen_at: lastSeenAt
      },
      active_live_stream: activeLiveStream,
      concepts,
      angel_contributed_concepts: angelConcepts,
      worlds,
      heavenly_posts: heavenlyPosts,
      videos,
      echoes,
      liked_posts: likedPosts,
      public_comments: publicComments,
      games,
      privacy: {
        video_visibility: god.video_visibility || "PUBLIC",
        liked_visibility: god.liked_visibility || "PRIVATE",
        echo_visibility: god.echo_visibility || "PUBLIC",
        follower_visibility: god.follower_visibility || "PUBLIC",
        following_visibility: god.following_visibility || "PUBLIC",
        comment_visibility: god.comment_visibility || "PUBLIC",
        activity_visibility: god.activity_visibility || "PRIVATE"
      },
      relationship: { is_self: isSelf, is_neighbor: isNeighbor, neighbor_status: neighborStatus, is_following: isFollowing, is_blocked: isBlocked }
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load God profile." });
  }
});

// GET /api/search?q=&type= — Universal search preserving Avatar anonymity
router.get("/search", optionalAuth, async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    const type = (req.query.type || "ALL").toUpperCase();
    if (q.length < 1) {
      return res.json({ gods: [], worlds: [], concepts: [], tales: [], heavenly_posts: [] });
    }
    const like = `%${q}%`;

    const [gods, worlds, concepts, tales, heavenlyPosts] = await Promise.all([
      type === "ALL" || type === "GODS"
        ? pool.query(
            `SELECT g.god_id, g.godname, g.domain_name, p.avatar_url, c.name AS primary_concept_name,
                    (SELECT COUNT(*)::int FROM angel_follow af WHERE af.followed_god_id = g.god_id AND af.is_active = TRUE) AS angel_count
             FROM god g
             JOIN god_profile p ON p.god_id = g.god_id
             LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
             LEFT JOIN concept c ON c.concept_id = gc.concept_id
             WHERE g.status = 'ACTIVE' AND p.profile_visibility = 'PUBLIC'
               AND (g.godname ILIKE $1 OR g.domain_name ILIKE $1 OR c.name ILIKE $1 OR CAST(g.god_id AS TEXT) = $2)
             LIMIT 15`,
            [like, q]
          )
        : { rows: [] },
      type === "ALL" || type === "WORLDS"
        ? pool.query(
            `SELECT w.world_id, w.name, w.tagline, w.visibility, g.godname AS creator_godname, c.name AS primary_concept_name
             FROM world w
             JOIN god g ON g.god_id = w.creator_god_id
             LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
             WHERE w.visibility IN ('PUBLIC', 'RESTRICTED') AND w.status IN ('PUBLISHED', 'ACTIVE')
               AND (w.name ILIKE $1 OR w.tagline ILIKE $1 OR c.name ILIKE $1 OR g.godname ILIKE $1)
             LIMIT 15`,
            [like]
          )
        : { rows: [] },
      type === "ALL" || type === "CONCEPTS"
        ? pool.query(
            `SELECT concept_id, name, category, description, concept_type
             FROM concept
             WHERE status = 'APPROVED' AND is_admin_only = FALSE
               AND (name ILIKE $1 OR category ILIKE $1 OR description ILIKE $1)
             LIMIT 15`,
            [like]
          )
        : { rows: [] },
      type === "ALL" || type === "TALES"
        ? pool.query(
            `SELECT t.tale_id, t.world_id, t.title, t.summary, t.canon_status, w.name AS world_name,
                    CASE
                      WHEN t.author_is_creator THEN g.godname || ' (Creator)'
                      WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                      ELSE COALESCE(a.avatar_name, 'Anonymous Avatar')
                    END AS author_display_name
             FROM tale t
             JOIN world w ON w.world_id = t.world_id
             JOIN god g ON g.god_id = t.author_god_id
             LEFT JOIN avatar a ON a.avatar_id = t.author_avatar_id
             WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
               AND (t.title ILIKE $1 OR t.summary ILIKE $1)
             LIMIT 15`,
            [like]
          )
        : { rows: [] },
      type === "ALL" || type === "POSTS"
        ? pool.query(
            `SELECT hp.post_id, hp.author_god_id, hp.title, hp.body, hp.post_type, hp.likes_count, hp.created_at,
                    g.godname AS author_godname, c.name AS primary_concept_name
             FROM heavenly_post hp
             JOIN god g ON g.god_id = hp.author_god_id
             LEFT JOIN concept c ON c.concept_id = hp.concept_id
             WHERE g.status = 'ACTIVE' AND hp.visibility = 'PUBLIC'
               AND (hp.title ILIKE $1 OR hp.body ILIKE $1 OR g.godname ILIKE $1 OR c.name ILIKE $1)
             ORDER BY hp.created_at DESC
             LIMIT 15`,
            [like]
          )
        : { rows: [] }
    ]);

    return res.json({
      gods: gods.rows,
      worlds: worlds.rows,
      concepts: concepts.rows,
      tales: tales.rows,
      heavenly_posts: heavenlyPosts.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Search failed." });
  }
});

module.exports = router;
