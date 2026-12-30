const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { getPolicy } = require("../config/policy");
const { logActivity } = require("../config/activity");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { sendNotification } = require("../config/notify");

const router = express.Router();

async function getReactionCountsMap(postIds) {
  const map = new Map();
  if (!postIds || postIds.length === 0) return map;
  const rowsRes = await pool.query(
    `SELECT post_id, reaction_type, COUNT(*)::int AS cnt
     FROM heavenly_post_reaction
     WHERE post_id = ANY($1::uuid[])
     GROUP BY post_id, reaction_type`,
    [postIds]
  );
  for (const r of rowsRes.rows) {
    if (!map.has(r.post_id)) {
      map.set(r.post_id, { LIKE: 0, FIRE: 0, COSMIC: 0, CROWN: 0 });
    }
    const counts = map.get(r.post_id);
    if (counts[r.reaction_type] !== undefined) counts[r.reaction_type] = r.cnt;
  }
  return map;
}

async function resolveEchoPreviews(posts) {
  const hpIds = [];
  const taleIds = [];
  const mediaIds = [];
  for (const p of posts) {
    if (!p.echo_target_id || !p.echo_target_type) continue;
    if (p.echo_target_type === "HEAVENLY_POST") hpIds.push(p.echo_target_id);
    else if (p.echo_target_type === "TALE") taleIds.push(p.echo_target_id);
    else if (p.echo_target_type === "MEDIA") mediaIds.push(p.echo_target_id);
  }

  const [hpRes, taleRes, mediaRes] = await Promise.all([
    hpIds.length
      ? pool.query(
          `SELECT hp.post_id, hp.title, hp.body, hp.post_type, hp.media_url, g.godname AS author_label, c.name AS concept_name
           FROM heavenly_post hp
           JOIN god g ON g.god_id = hp.author_god_id
           LEFT JOIN concept c ON c.concept_id = hp.concept_id
           WHERE hp.post_id = ANY($1::uuid[])`,
          [hpIds]
        )
      : { rows: [] },
    taleIds.length
      ? pool.query(
          `SELECT t.tale_id, t.world_id, t.title, t.summary, t.canon_status, w.name AS world_name,
                  (SELECT LEFT(ch.content, 220) FROM tale_chapter ch WHERE ch.tale_id = t.tale_id ORDER BY ch.chapter_number ASC LIMIT 1) AS excerpt,
                  CASE
                    WHEN t.author_is_creator THEN g.godname || ' (Creator)'
                    WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                    ELSE COALESCE(a.avatar_name, 'Anonymous Avatar')
                  END AS author_label
           FROM tale t
           JOIN world w ON w.world_id = t.world_id
           JOIN god g ON g.god_id = t.author_god_id
           LEFT JOIN avatar a ON a.avatar_id = t.author_avatar_id
           WHERE t.tale_id = ANY($1::uuid[]) AND w.visibility = 'PUBLIC'`,
          [taleIds]
        )
      : { rows: [] },
    mediaIds.length
      ? pool.query(
          `SELECT m.media_id, m.world_id, m.title, m.description, m.media_type, m.file_url, w.name AS world_name,
                  CASE
                    WHEN m.uploader_avatar_id IS NULL THEN g.godname || ' (Creator)'
                    WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                    ELSE COALESCE(a.avatar_name, m.uploader_label, 'Anonymous Avatar')
                  END AS author_label
           FROM media m
           JOIN world w ON w.world_id = m.world_id
           JOIN god g ON g.god_id = m.uploader_god_id
           LEFT JOIN avatar a ON a.avatar_id = m.uploader_avatar_id
           WHERE m.media_id = ANY($1::uuid[]) AND w.visibility = 'PUBLIC'`,
          [mediaIds]
        )
      : { rows: [] }
  ]);

  const previewMap = new Map();
  for (const row of hpRes.rows) {
    previewMap.set(`HEAVENLY_POST:${row.post_id}`, {
      target_type: "HEAVENLY_POST",
      target_id: row.post_id,
      title: row.title,
      excerpt: row.body,
      author_label: row.author_label,
      media_type: row.post_type,
      media_url: row.media_url,
      concept_name: row.concept_name || null
    });
  }
  for (const row of taleRes.rows) {
    previewMap.set(`TALE:${row.tale_id}`, {
      target_type: "TALE",
      target_id: row.tale_id,
      world_id: row.world_id,
      world_name: row.world_name,
      title: row.title,
      excerpt: row.excerpt || row.summary,
      author_label: row.author_label,
      media_type: "TALE"
    });
  }
  for (const row of mediaRes.rows) {
    previewMap.set(`MEDIA:${row.media_id}`, {
      target_type: "MEDIA",
      target_id: row.media_id,
      world_id: row.world_id,
      world_name: row.world_name,
      title: row.title,
      excerpt: row.description,
      author_label: row.author_label,
      media_type: row.media_type,
      media_url: row.file_url
    });
  }
  return previewMap;
}

function extractTrendingTags(heavenlyPosts, recentTales) {
  const counts = new Map();
  const regex = /#([A-Za-z0-9_]{2,32})/g;
  const collect = (text) => {
    if (!text) return;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const tag = `#${m[1]}`;
      const key = tag.toLowerCase();
      const prev = counts.get(key) || { tag, count: 0 };
      prev.count += 1;
      counts.set(key, prev);
    }
  };
  for (const p of heavenlyPosts) {
    collect(p.title);
    collect(p.body);
  }
  for (const t of recentTales) {
    collect(t.title);
    collect(t.summary);
    collect(t.excerpt);
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 12);
}

// GET /api/heavenly/fyp — Universal Lobby & Concept-Aware For You Page (FYP)
router.get("/fyp", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;

    let viewerConcepts = [];
    if (viewerGodId) {
      const vc = await pool.query(
        `SELECT c.concept_id, c.name FROM god_concept gc
         JOIN concept c ON c.concept_id = gc.concept_id
         WHERE gc.god_id = $1`,
        [viewerGodId]
      );
      viewerConcepts = vc.rows;
    }
    const viewerConceptIds = new Set(viewerConcepts.map((c) => c.concept_id));

    const [godsRes, worldsRes, talesRes, mediaRes, heavenlyPostsRes, followedRes] = await Promise.all([
      pool.query(
        `SELECT g.god_id, g.godname, g.domain_name, p.bio, p.avatar_url, p.aura_theme, dp.balance AS dp_balance, dp.total_earned AS earned_dp,
                c.concept_id AS primary_concept_id, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM angel_follow af WHERE af.followed_god_id = g.god_id AND af.is_active = TRUE) AS angel_count,
                (SELECT COUNT(*)::int FROM neighbor n WHERE (n.requester_god_id = g.god_id OR n.addressee_god_id = g.god_id) AND n.status = 'ACCEPTED') AS neighbor_count
         FROM god g
         JOIN god_profile p ON p.god_id = g.god_id
         JOIN dp_account dp ON dp.god_id = g.god_id
         LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
         LEFT JOIN concept c ON c.concept_id = gc.concept_id
         WHERE g.status = 'ACTIVE' AND p.profile_visibility = 'PUBLIC'
           AND NOT EXISTS (
             SELECT 1 FROM god_block gb
             WHERE (gb.blocker_god_id = $1 AND gb.blocked_god_id = g.god_id)
                OR (gb.blocker_god_id = g.god_id AND gb.blocked_god_id = $1)
           )
         ORDER BY angel_count DESC, dp.total_earned DESC
         LIMIT 25`,
        [viewerGodId]
      ),
      pool.query(
        `SELECT w.*, g.godname AS creator_godname, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM world_member wm WHERE wm.world_id = w.world_id AND wm.status = 'ACTIVE') AS member_count
         FROM world w
         JOIN god g ON g.god_id = w.creator_god_id
         LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
         WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
         ORDER BY w.created_at DESC
         LIMIT 15`
      ),
      pool.query(
        `SELECT t.tale_id, t.world_id, t.title, t.summary, t.canon_status, t.likes_count, t.created_at,
                w.name AS world_name, c.concept_id AS primary_concept_id, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM tale_comment tc WHERE tc.tale_id = t.tale_id) AS comments_count,
                ($1::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM tale_reaction tr WHERE tr.tale_id = t.tale_id AND tr.god_id = $1::uuid)) AS is_liked,
                (SELECT ch.title FROM tale_chapter ch WHERE ch.tale_id = t.tale_id ORDER BY ch.chapter_number ASC LIMIT 1) AS chapter_title,
                (SELECT LEFT(ch.content, 360) FROM tale_chapter ch WHERE ch.tale_id = t.tale_id ORDER BY ch.chapter_number ASC LIMIT 1) AS excerpt,
                CASE
                  WHEN t.author_is_creator THEN g.godname || ' (Creator)'
                  WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                  ELSE COALESCE(a.avatar_name, 'Anonymous Avatar')
                END AS author_display_name,
                CASE
                  WHEN t.author_is_creator OR a.is_identity_revealed = TRUE THEN t.author_god_id
                  ELSE NULL
                END AS revealed_author_god_id
         FROM tale t
         JOIN world w ON w.world_id = t.world_id
         JOIN god g ON g.god_id = t.author_god_id
         LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
         LEFT JOIN avatar a ON a.avatar_id = t.author_avatar_id
         WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
         ORDER BY t.created_at DESC
         LIMIT 50`,
        [viewerGodId]
      ),
      pool.query(
        `SELECT m.media_id, m.world_id, m.title, m.description, m.category, m.media_type, m.file_url,
                m.allow_download, m.likes_count, m.created_at,
                w.name AS world_name, c.concept_id AS primary_concept_id, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM media_comment mc WHERE mc.media_id = m.media_id) AS comments_count,
                ($1::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM media_reaction mr WHERE mr.media_id = m.media_id AND mr.god_id = $1::uuid)) AS is_liked,
                CASE
                  WHEN m.uploader_avatar_id IS NULL THEN g.godname || ' (Creator)'
                  WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                  ELSE COALESCE(a.avatar_name, m.uploader_label, 'Anonymous Avatar')
                END AS uploader_label,
                CASE
                  WHEN m.uploader_avatar_id IS NULL OR a.is_identity_revealed = TRUE THEN m.uploader_god_id
                  ELSE NULL
                END AS revealed_uploader_god_id
         FROM media m
         JOIN world w ON w.world_id = m.world_id
         JOIN god g ON g.god_id = m.uploader_god_id
         LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
         LEFT JOIN avatar a ON a.avatar_id = m.uploader_avatar_id
         WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
         ORDER BY m.created_at DESC
         LIMIT 50`,
        [viewerGodId]
      ),
      pool.query(
        `SELECT hp.*, g.godname AS author_godname, g.domain_name, g.account_type, gp.avatar_url AS author_avatar_url,
                c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM heavenly_post_comment hpc WHERE hpc.post_id = hp.post_id) AS comments_count,
                (SELECT reaction_type FROM heavenly_post_reaction hpr WHERE hpr.post_id = hp.post_id AND hpr.god_id = $1 LIMIT 1) AS my_reaction
         FROM heavenly_post hp
         JOIN god g ON g.god_id = hp.author_god_id
         LEFT JOIN god_profile gp ON gp.god_id = g.god_id
         LEFT JOIN concept c ON c.concept_id = hp.concept_id
         WHERE g.status = 'ACTIVE'
           AND (
             $1::uuid IS NULL
             OR COALESCE((SELECT hide_ai_accounts FROM god_profile WHERE god_id = $1::uuid), FALSE) = FALSE
             OR (g.account_type <> 'ai' AND hp.author_type <> 'ai')
           )
           AND (
             hp.visibility = 'PUBLIC'
             OR hp.author_god_id = $1
             OR (
               $1 IS NOT NULL AND EXISTS (
                 SELECT 1 FROM neighbor n
                 WHERE ((n.requester_god_id = $1 AND n.addressee_god_id = hp.author_god_id)
                     OR (n.requester_god_id = hp.author_god_id AND n.addressee_god_id = $1))
                   AND n.status = 'ACCEPTED'
               )
             )
           )
         ORDER BY hp.created_at DESC
         LIMIT 100`,
        [viewerGodId]
      ),
      viewerGodId
        ? pool.query(
            `SELECT followed_god_id AS god_id FROM angel_follow WHERE angel_god_id = $1 AND is_active = TRUE
             UNION
             SELECT CASE WHEN requester_god_id = $1 THEN addressee_god_id ELSE requester_god_id END AS god_id
             FROM neighbor WHERE (requester_god_id = $1 OR addressee_god_id = $1) AND status = 'ACCEPTED'`,
            [viewerGodId]
          )
        : Promise.resolve({ rows: [] })
    ]);

    const connectedGodIds = new Set((followedRes.rows || []).map((r) => r.god_id));

    const recommendedGods = godsRes.rows
      .filter((g) => g.god_id !== viewerGodId)
      .map((g) => {
        const sharedConcept = g.primary_concept_id && viewerConceptIds.has(g.primary_concept_id);
        return {
          ...g,
          recommendation_reason: sharedConcept
            ? `Recommended because you both resonate with ${g.primary_concept_name}`
            : `Active Sovereign of ${g.primary_concept_name || "the Realm"}`
        };
      });

    const recommendedWorlds = worldsRes.rows.map((w) => {
      const sharedConcept = w.primary_concept_id && viewerConceptIds.has(w.primary_concept_id);
      return {
        ...w,
        recommendation_reason: sharedConcept
          ? `Aligned with your Concept of ${w.primary_concept_name}`
          : `Featured World by ${w.creator_godname}`
      };
    });

    const recentTales = talesRes.rows.map((t) => ({
      ...t,
      recommendation_reason: t.primary_concept_id && viewerConceptIds.has(t.primary_concept_id)
        ? `Resonates with your Concept of ${t.primary_concept_name}`
        : `Chronicle from ${t.world_name}`
    }));

    const recentMedia = mediaRes.rows.map((m) => ({
      ...m,
      recommendation_reason: m.primary_concept_id && viewerConceptIds.has(m.primary_concept_id)
        ? `Visual Lore in ${m.primary_concept_name}`
        : `Media from ${m.world_name}`
    }));

    const [reactionCountsMap, echoPreviewMap] = await Promise.all([
      getReactionCountsMap(heavenlyPostsRes.rows.map((p) => p.post_id)),
      resolveEchoPreviews(heavenlyPostsRes.rows)
    ]);

    const heavenlyPosts = heavenlyPostsRes.rows.map((p) => ({
      ...p,
      reaction_counts: reactionCountsMap.get(p.post_id) || { LIKE: 0, FIRE: 0, COSMIC: 0, CROWN: 0 },
      echo_preview: p.echo_target_type && p.echo_target_id
        ? echoPreviewMap.get(`${p.echo_target_type}:${p.echo_target_id}`) || null
        : null,
      recommendation_reason: p.concept_id && viewerConceptIds.has(p.concept_id)
        ? `Heavenly Post in ${p.primary_concept_name}`
        : `Direct dispatch from ${p.author_godname}`
    }));

    // Following feed strictly uses revealed identities, direct God posts, or connected World Creators
    const followingFeed = [
      ...heavenlyPosts
        .filter((p) => connectedGodIds.has(p.author_god_id) || p.author_god_id === viewerGodId)
        .map((p) => ({ feed_type: "HEAVENLY_POST", ...p })),
      ...recentTales
        .filter((t) => t.revealed_author_god_id && (connectedGodIds.has(t.revealed_author_god_id) || t.revealed_author_god_id === viewerGodId))
        .map((t) => ({ feed_type: "TALE", ...t })),
      ...recentMedia
        .filter((m) => m.revealed_uploader_god_id && (connectedGodIds.has(m.revealed_uploader_god_id) || m.revealed_uploader_god_id === viewerGodId))
        .map((m) => ({ feed_type: "MEDIA", ...m }))
    ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const trendingTags = extractTrendingTags(heavenlyPosts, recentTales);

    return res.json({
      recommended_gods: recommendedGods,
      recommended_worlds: recommendedWorlds,
      recent_tales: recentTales,
      recent_media: recentMedia,
      heavenly_posts: heavenlyPosts,
      following_feed: followingFeed,
      trending_tags: trendingTags
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Heavenly Realm FYP." });
  }
});

// GET /api/heavenly/feed — Personalized timeline (follows, neighbors, joined worlds)
router.get("/feed", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;
    const viewerIsPrivileged = Boolean(req.god?.is_admin || String(req.god?.role || "").toUpperCase() === "MODERATOR");
    const filter = String(req.query.filter || "ALL").toUpperCase(); // ALL | FOLLOWS | NEIGHBORS | WORLDS
    const hasPageParam = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const limit = hasPageParam
      ? Math.min(30, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10))
      : 60;
    const offset = (page - 1) * limit;
    const fetchCount = limit + 1;

    const [followedRes, postsRes, talesRes, mediaRes] = await Promise.all([
      viewerGodId
        ? pool.query(
            `SELECT followed_god_id AS god_id FROM angel_follow WHERE angel_god_id = $1 AND is_active = TRUE
             UNION
             SELECT CASE WHEN requester_god_id = $1 THEN addressee_god_id ELSE requester_god_id END AS god_id
             FROM neighbor WHERE (requester_god_id = $1 OR addressee_god_id = $1) AND status = 'ACCEPTED'`,
            [viewerGodId]
          )
        : Promise.resolve({ rows: [] }),
      pool.query(
        `SELECT hp.post_id, hp.author_god_id, hp.title, hp.body, hp.post_type, hp.media_url,
                hp.carousel_urls, hp.visibility, hp.concept_id, hp.likes_count,
                hp.echo_target_type, hp.echo_target_id, hp.is_pinned, hp.is_hidden, hp.hidden_reason,
                hp.author_type, hp.posted_by_ai_admin_controlled,
                hp.created_at, hp.updated_at,
                g.godname AS author_godname, g.domain_name, g.account_type, gp.avatar_url AS author_avatar_url,
                c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM heavenly_post_comment hpc WHERE hpc.post_id = hp.post_id) AS comments_count,
                (SELECT reaction_type FROM heavenly_post_reaction hpr WHERE hpr.post_id = hp.post_id AND hpr.god_id = $1 LIMIT 1) AS my_reaction
         FROM heavenly_post hp
         JOIN god g ON g.god_id = hp.author_god_id
         LEFT JOIN god_profile gp ON gp.god_id = g.god_id
         LEFT JOIN concept c ON c.concept_id = hp.concept_id
         WHERE g.status = 'ACTIVE'
           AND (
             $1::uuid IS NULL
             OR COALESCE((SELECT hide_ai_accounts FROM god_profile WHERE god_id = $1::uuid), FALSE) = FALSE
             OR (g.account_type <> 'ai' AND hp.author_type <> 'ai')
           )
           AND (
             hp.author_god_id = $1
             OR $1 IS NULL
             OR hp.author_god_id IN (
               SELECT followed_god_id FROM angel_follow WHERE angel_god_id = $1 AND is_active = TRUE
               UNION
               SELECT CASE WHEN requester_god_id = $1 THEN addressee_god_id ELSE requester_god_id END
               FROM neighbor WHERE (requester_god_id = $1 OR addressee_god_id = $1) AND status = 'ACCEPTED'
             )
             OR hp.visibility = 'PUBLIC'
           )
         ORDER BY hp.is_pinned DESC, hp.created_at DESC
         LIMIT $2 OFFSET $3`,
        [viewerGodId, fetchCount, offset]
      ),
      pool.query(
        `SELECT t.tale_id, t.world_id, t.title, t.summary, t.canon_status, t.likes_count, t.created_at,
                w.name AS world_name, c.concept_id AS primary_concept_id, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM tale_comment tc WHERE tc.tale_id = t.tale_id) AS comments_count,
                ($1::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM tale_reaction tr WHERE tr.tale_id = t.tale_id AND tr.god_id = $1::uuid)) AS is_liked,
                (SELECT ch.title FROM tale_chapter ch WHERE ch.tale_id = t.tale_id ORDER BY ch.chapter_number ASC LIMIT 1) AS chapter_title,
                (SELECT LEFT(ch.content, 360) FROM tale_chapter ch WHERE ch.tale_id = t.tale_id ORDER BY ch.chapter_number ASC LIMIT 1) AS excerpt,
                CASE
                  WHEN t.author_is_creator THEN g.godname || ' (Creator)'
                  WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                  ELSE COALESCE(a.avatar_name, 'Anonymous Avatar')
                END AS author_display_name,
                CASE
                  WHEN t.author_is_creator OR a.is_identity_revealed = TRUE THEN t.author_god_id
                  ELSE NULL
                END AS revealed_author_god_id
         FROM tale t
         JOIN world w ON w.world_id = t.world_id
         JOIN god g ON g.god_id = t.author_god_id
         LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
         LEFT JOIN avatar a ON a.avatar_id = t.author_avatar_id
         WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
         ORDER BY t.created_at DESC
         LIMIT 40`,
        [viewerGodId]
      ),
      pool.query(
        `SELECT m.media_id, m.world_id, m.title, m.description, m.category, m.media_type, m.file_url,
                m.allow_download, m.likes_count, m.created_at,
                w.name AS world_name, c.concept_id AS primary_concept_id, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM media_comment mc WHERE mc.media_id = m.media_id) AS comments_count,
                ($1::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM media_reaction mr WHERE mr.media_id = m.media_id AND mr.god_id = $1::uuid)) AS is_liked,
                CASE
                  WHEN m.uploader_avatar_id IS NULL THEN g.godname || ' (Creator)'
                  WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                  ELSE COALESCE(a.avatar_name, m.uploader_label, 'Anonymous Avatar')
                END AS uploader_label,
                CASE
                  WHEN m.uploader_avatar_id IS NULL OR a.is_identity_revealed = TRUE THEN m.uploader_god_id
                  ELSE NULL
                END AS revealed_uploader_god_id
         FROM media m
         JOIN world w ON w.world_id = m.world_id
         JOIN god g ON g.god_id = m.uploader_god_id
         LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
         LEFT JOIN avatar a ON a.avatar_id = m.uploader_avatar_id
         WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
         ORDER BY m.created_at DESC
         LIMIT 40`,
        [viewerGodId]
      )
    ]);

    const connectedGodIds = new Set((followedRes.rows || []).map((r) => r.god_id));

    const [reactionCountsMap, echoPreviewMap] = await Promise.all([
      getReactionCountsMap(postsRes.rows.map((p) => p.post_id)),
      resolveEchoPreviews(postsRes.rows)
    ]);

    const rawPosts = postsRes.rows;
    const hasMorePosts = rawPosts.length > limit;
    const pagePosts = hasMorePosts ? rawPosts.slice(0, limit) : rawPosts;

    const posts = pagePosts.map((p) => {
      const hidden = Boolean(p.is_hidden) && !viewerIsPrivileged;
      return {
        feed_type: "HEAVENLY_POST",
        ...p,
        title: hidden ? "Removed by GOD" : p.title,
        body: hidden ? (p.hidden_reason ? `Removed by GOD: ${p.hidden_reason}` : "This dispatch was removed by GOD.") : p.body,
        media_url: hidden ? "" : p.media_url,
        carousel_urls: hidden ? [] : p.carousel_urls,
        reaction_counts: reactionCountsMap.get(p.post_id) || { LIKE: 0, FIRE: 0, COSMIC: 0, CROWN: 0 },
        echo_preview: !hidden && p.echo_target_type && p.echo_target_id
          ? echoPreviewMap.get(`${p.echo_target_type}:${p.echo_target_id}`) || null
          : null,
        recommendation_reason: p.is_pinned
          ? "Featured GOD'S TALE"
          : (connectedGodIds.has(p.author_god_id) ? "From your followed connection" : "Dispatch from Celestial Realm")
      };
    });

    const tales = hasPageParam && page > 1 ? [] : talesRes.rows.slice(0, hasPageParam ? limit : 40).map((t) => ({
      feed_type: "TALE",
      ...t,
      recommendation_reason: `World Chronicle from ${t.world_name}`
    }));

    const media = hasPageParam && page > 1 ? [] : mediaRes.rows.slice(0, hasPageParam ? limit : 40).map((m) => ({
      feed_type: "MEDIA",
      ...m,
      recommendation_reason: `Visual Lore in ${m.world_name}`
    }));

    // Deduplicated timeline (pinned posts always surface first)
    const combined = [...posts, ...tales, ...media].sort((a, b) => {
      const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
      if (pinDiff !== 0) return pinDiff;
      return new Date(b.created_at) - new Date(a.created_at);
    });
    const hasMore = hasMorePosts || (hasPageParam && page === 1 && (talesRes.rows.length > limit || mediaRes.rows.length > limit));
    return res.json({ feed: combined, page, limit, hasMore });
  } catch (err) {
    console.error("[GET /api/heavenly/feed]", err);
    return res.status(500).json({ error: "Failed to load personalized timeline feed." });
  }
});

// GET /api/heavenly/discover — Exploration, trending topics, creators, featured worlds
router.get("/discover", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;

    const [godsRes, worldsRes, talesRes, mediaRes, postsRes, lbRes] = await Promise.all([
      pool.query(
        `SELECT g.god_id, g.godname, g.domain_name, p.bio, p.avatar_url, p.aura_theme, dp.balance AS dp_balance, dp.total_earned AS earned_dp,
                c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM angel_follow af WHERE af.followed_god_id = g.god_id AND af.is_active = TRUE) AS angel_count
         FROM god g
         JOIN god_profile p ON p.god_id = g.god_id
         JOIN dp_account dp ON dp.god_id = g.god_id
         LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
         LEFT JOIN concept c ON c.concept_id = gc.concept_id
         WHERE g.status = 'ACTIVE' AND p.profile_visibility = 'PUBLIC'
         ORDER BY angel_count DESC, dp.total_earned DESC
         LIMIT 20`
      ),
      pool.query(
        `SELECT w.*, g.godname AS creator_godname, c.name AS primary_concept_name,
                (SELECT COUNT(*)::int FROM world_member wm WHERE wm.world_id = w.world_id AND wm.status = 'ACTIVE') AS member_count
         FROM world w
         JOIN god g ON g.god_id = w.creator_god_id
         LEFT JOIN concept c ON c.concept_id = w.primary_concept_id
         WHERE w.visibility = 'PUBLIC' AND w.status IN ('PUBLISHED', 'ACTIVE')
         ORDER BY member_count DESC, w.created_at DESC
         LIMIT 12`
      ),
      pool.query(
        `SELECT t.tale_id, t.world_id, t.title, t.summary, t.likes_count, t.created_at, w.name AS world_name, g.godname AS author_display_name
         FROM tale t
         JOIN world w ON w.world_id = t.world_id
         JOIN god g ON g.god_id = t.author_god_id
         WHERE w.visibility = 'PUBLIC'
         ORDER BY t.likes_count DESC, t.created_at DESC
         LIMIT 15`
      ),
      pool.query(
        `SELECT m.media_id, m.world_id, m.title, m.description, m.media_type, m.file_url, m.likes_count, m.created_at, w.name AS world_name
         FROM media m
         JOIN world w ON w.world_id = m.world_id
         WHERE w.visibility = 'PUBLIC'
         ORDER BY m.likes_count DESC, m.created_at DESC
         LIMIT 20`
      ),
      pool.query(
        `SELECT hp.title, hp.body FROM heavenly_post hp JOIN god g ON g.god_id = hp.author_god_id WHERE g.status = 'ACTIVE' ORDER BY hp.created_at DESC LIMIT 50`
      ),
      pool.query(
        `SELECT g.god_id, g.godname, g.domain_name, c.name AS primary_concept, dp.total_earned AS earned_dp,
                (SELECT COUNT(*)::int FROM angel_follow af WHERE af.followed_god_id = g.god_id AND af.is_active = TRUE) AS angel_count
         FROM god g
         JOIN dp_account dp ON dp.god_id = g.god_id
         LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
         LEFT JOIN concept c ON c.concept_id = gc.concept_id
         WHERE g.status = 'ACTIVE' AND g.is_admin = FALSE
         ORDER BY angel_count DESC
         LIMIT 10`
      )
    ]);

    const trendingTags = extractTrendingTags(postsRes.rows, talesRes.rows);

    return res.json({
      recommended_gods: godsRes.rows,
      recommended_worlds: worldsRes.rows,
      trending_tags: trendingTags,
      popular_tales: talesRes.rows,
      popular_media: mediaRes.rows,
      leaderboard: lbRes.rows
    });
  } catch (err) {
    console.error("[GET /api/heavenly/discover]", err);
    return res.status(500).json({ error: "Failed to load Discover page." });
  }
});

// GET /api/heavenly/leaderboard — Multi-category Leaderboard
router.get("/leaderboard", async (req, res) => {
  try {
    const sort = String(req.query.sort || "angels").toLowerCase();
    const conceptFilter = (req.query.concept || "").trim();

    const orderClause =
      sort === "earned_dp"
        ? "earned_dp DESC, angel_count DESC"
        : sort === "neighbors"
        ? "neighbor_count DESC, angel_count DESC"
        : sort === "worlds"
        ? "world_count DESC, angel_count DESC"
        : "angel_count DESC, earned_dp DESC";

    const params = [];
    let conceptWhere = "";
    if (conceptFilter) {
      params.push(conceptFilter);
      conceptWhere = "AND LOWER(c.name) = LOWER($1)";
    }

    const rankings = await pool.query(
      `SELECT g.god_id, g.godname, g.domain_name,
              c.name AS primary_concept,
              dp.balance AS dp_balance,
              dp.total_earned AS earned_dp,
              (SELECT COUNT(*)::int FROM angel_follow af WHERE af.followed_god_id = g.god_id AND af.is_active = TRUE) AS angel_count,
              (SELECT COUNT(*)::int FROM neighbor n WHERE (n.requester_god_id = g.god_id OR n.addressee_god_id = g.god_id) AND n.status = 'ACCEPTED') AS neighbor_count,
              (SELECT COUNT(*)::int FROM world w WHERE w.creator_god_id = g.god_id AND w.status <> 'DELETED') AS world_count
       FROM god g
       JOIN dp_account dp ON dp.god_id = g.god_id
       LEFT JOIN god_concept gc ON gc.god_id = g.god_id AND gc.association_role = 'PRIMARY'
       LEFT JOIN concept c ON c.concept_id = gc.concept_id
       WHERE g.status = 'ACTIVE' AND g.is_admin = FALSE ${conceptWhere}
       ORDER BY ${orderClause}
       LIMIT 50`,
      params
    );
    return res.json({ leaderboard: rankings.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Leaderboard." });
  }
});

// GET /api/heavenly/messages — Private God-to-God Messages (supports ?q= search)
router.get("/messages", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const q = String(req.query.q || "").trim();
    const params = [godId];
    let filterSql = "";
    if (q) {
      params.push(`%${q}%`);
      filterSql = ` AND pm.is_deleted = FALSE AND pm.body ILIKE $${params.length}`;
    }
    const msgs = await pool.query(
      `SELECT pm.*, s.godname AS sender_godname, r.godname AS recipient_godname,
              sp.avatar_url AS sender_avatar_url, rp_prof.avatar_url AS recipient_avatar_url,
              rp.body AS reply_to_body, rs.godname AS reply_to_sender_godname
       FROM private_message pm
       JOIN god s ON s.god_id = pm.sender_god_id
       LEFT JOIN god_profile sp ON sp.god_id = pm.sender_god_id
       JOIN god r ON r.god_id = pm.recipient_god_id
       LEFT JOIN god_profile rp_prof ON rp_prof.god_id = pm.recipient_god_id
       LEFT JOIN private_message rp ON rp.pm_id = pm.reply_to_pm_id
       LEFT JOIN god rs ON rs.god_id = rp.sender_god_id
       WHERE (pm.sender_god_id = $1 OR pm.recipient_god_id = $1)
         AND NOT (COALESCE(pm.deleted_for_god_ids, '[]'::jsonb) ? $1::text)${filterSql}
       ORDER BY pm.created_at DESC
       LIMIT 100`,
      params
    );
    return res.json({ messages: msgs.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Private Messages." });
  }
});

// GET /api/heavenly/conversations — Messenger-style sorted conversation summaries with LIVE status & missed calls
router.get("/conversations", requireAuth, async (req, res) => {
  try {
    const me = req.god.god_id;
    const [msgsRes, callsRes, peersRes, blockedRes] = await Promise.all([
      pool.query(
        `SELECT pm.*, s.godname AS sender_godname, r.godname AS recipient_godname
         FROM private_message pm
         JOIN god s ON s.god_id = pm.sender_god_id
         JOIN god r ON r.god_id = pm.recipient_god_id
         WHERE (pm.sender_god_id = $1 OR pm.recipient_god_id = $1)
           AND NOT (COALESCE(pm.deleted_for_god_ids, '[]'::jsonb) ? $1::text)
         ORDER BY pm.created_at DESC
         LIMIT 300`,
        [me]
      ),
      pool.query(
        `SELECT call_id, caller_god_id, recipient_god_id, call_type, status, started_at, ended_at, duration_sec
         FROM whisper_call
         WHERE caller_god_id = $1 OR recipient_god_id = $1
         ORDER BY started_at DESC
         LIMIT 120`,
        [me]
      ).catch(() => ({ rows: [] })),
      pool.query(
        `SELECT g.god_id, g.godname, g.domain_name,
                COALESCE(p.avatar_url, '') AS avatar_url,
                COALESCE(p.live_status, 'OFFLINE') AS live_status,
                p.active_stream_id
         FROM god g
         LEFT JOIN god_profile p ON p.god_id = g.god_id
         WHERE g.status = 'ACTIVE' AND g.god_id <> $1
         LIMIT 100`,
        [me]
      ),
      pool.query(
        `SELECT blocker_god_id, blocked_god_id FROM god_block WHERE blocker_god_id = $1 OR blocked_god_id = $1`,
        [me]
      ).catch(() => ({ rows: [] }))
    ]);

    const blockedSet = new Set();
    for (const b of blockedRes.rows) {
      blockedSet.add(String(b.blocker_god_id) === String(me) ? String(b.blocked_god_id) : String(b.blocker_god_id));
    }

    const peerMap = new Map();
    for (const p of peersRes.rows) {
      if (!blockedSet.has(String(p.god_id))) {
        peerMap.set(String(p.god_id), p);
      }
    }

    const convoMap = new Map();
    const ensure = (pid, fallbackName = "God") => {
      const key = String(pid);
      if (blockedSet.has(key)) return null;
      if (!convoMap.has(key)) {
        const p = peerMap.get(key);
        convoMap.set(key, {
          peer_god_id: key,
          godname: p?.godname || fallbackName,
          domain_name: p?.domain_name || "",
          avatar_url: p?.avatar_url || "",
          live_status: p?.live_status || "OFFLINE",
          active_stream_id: p?.active_stream_id || null,
          last_message: "",
          last_at: null,
          unread_count: 0,
          has_missed_call: false,
          last_call_status: null
        });
      }
      return convoMap.get(key);
    };

    for (const m of msgsRes.rows) {
      const isMe = String(m.sender_god_id) === String(me);
      const pid = isMe ? m.recipient_god_id : m.sender_god_id;
      const pname = isMe ? m.recipient_godname : m.sender_godname;
      const c = ensure(pid, pname);
      if (!c) continue;
      if (!c.last_at) {
        c.last_at = m.created_at;
        c.last_message = m.is_deleted
          ? "Message removed"
          : (m.attachment_name ? `📎 ${m.attachment_name}` : m.body);
      }
      if (!isMe && !m.read_at && !m.is_deleted) c.unread_count += 1;
    }

    for (const call of callsRes.rows) {
      const isCaller = String(call.caller_god_id) === String(me);
      const pid = isCaller ? call.recipient_god_id : call.caller_god_id;
      const c = ensure(pid);
      if (!c) continue;
      if (!c.last_call_status) c.last_call_status = call.status;
      if (!isCaller && call.status === "MISSED") c.has_missed_call = true;
      const callTs = call.ended_at || call.started_at;
      if (!c.last_at || new Date(callTs) > new Date(c.last_at)) {
        c.last_at = callTs;
        c.last_message = call.status === "MISSED"
          ? `Missed ${call.call_type === "AUDIO" ? "voice" : "video"} call`
          : `${call.call_type === "AUDIO" ? "Voice" : "Video"} call (${call.status})`;
      }
    }

    const conversations = Array.from(convoMap.values()).sort(
      (a, b) => (new Date(b.last_at || 0).getTime()) - (new Date(a.last_at || 0).getTime())
    );
    const chatHeads = Array.from(peerMap.values()).slice(0, 20);
    return res.json({ conversations, chat_heads: chatHeads });
  } catch (err) {
    console.error("[GET /api/heavenly/conversations]", err);
    return res.status(500).json({ error: "Failed to load Whisper conversations." });
  }
});

// POST /api/heavenly/messages — Send Private God-to-God Message (enforces allow_pm_from and god_block)
router.post("/messages", requireAuth, async (req, res) => {
  try {
    const {
      recipient_god_id, body, reply_to_pm_id,
      attachment_url, attachment_name, attachment_mime, attachment_size_bytes, attachment_type
    } = req.body;
    const textBody = String(body || "").trim();
    const safeAttUrl = String(attachment_url || "").trim();
    if (!recipient_god_id || (!textBody && !safeAttUrl) || recipient_god_id === req.god.god_id) {
      return res.status(400).json({ error: "Valid recipient God and message text or attachment are required." });
    }

    const blocked = await pool.query(
      `SELECT 1 FROM god_block
       WHERE (blocker_god_id = $1 AND blocked_god_id = $2) OR (blocker_god_id = $2 AND blocked_god_id = $1)`,
      [req.god.god_id, recipient_god_id]
    );
    if (blocked.rows.length > 0) {
      return res.status(403).json({ error: "Private messaging is blocked between these accounts." });
    }

    const recProfile = await pool.query(
      `SELECT p.allow_pm_from FROM god g JOIN god_profile p ON p.god_id = g.god_id WHERE g.god_id = $1 AND g.status = 'ACTIVE'`,
      [recipient_god_id]
    );
    if (recProfile.rows.length === 0) return res.status(404).json({ error: "Recipient God not found." });

    const pmPolicy = recProfile.rows[0].allow_pm_from;
    if (pmPolicy === "NONE") {
      return res.status(403).json({ error: "This God does not accept private messages." });
    }
    if (pmPolicy === "NEIGHBORS") {
      const nb = await pool.query(
        `SELECT 1 FROM neighbor
         WHERE ((requester_god_id = $1 AND addressee_god_id = $2) OR (requester_god_id = $2 AND addressee_god_id = $1))
           AND status = 'ACCEPTED'`,
        [req.god.god_id, recipient_god_id]
      );
      if (nb.rows.length === 0) {
        return res.status(403).json({ error: "This God only accepts private messages from Neighbors." });
      }
    }

    let validReplyId = null;
    if (reply_to_pm_id) {
      const rpCheck = await pool.query(
        `SELECT pm_id FROM private_message
         WHERE pm_id = $1 AND (sender_god_id = $2 OR recipient_god_id = $2)`,
        [reply_to_pm_id, req.god.god_id]
      );
      if (rpCheck.rows.length > 0) validReplyId = rpCheck.rows[0].pm_id;
    }

    const ins = await pool.query(
      `INSERT INTO private_message (
         sender_god_id, recipient_god_id, body, reply_to_pm_id,
         attachment_url, attachment_name, attachment_mime, attachment_size_bytes, attachment_type
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        req.god.god_id,
        recipient_god_id,
        textBody || (attachment_name ? `Sent attachment: ${attachment_name}` : "Sent an attachment"),
        validReplyId,
        safeAttUrl,
        String(attachment_name || "").slice(0, 255),
        String(attachment_mime || "").slice(0, 120),
        Math.max(0, Number(attachment_size_bytes || 0)),
        String(attachment_type || "").slice(0, 24)
      ]
    );
    await sendNotification({
      req,
      godId: recipient_god_id,
      actorGodId: req.god.god_id,
      category: "PRIVATE_MESSAGE",
      title: `New Whisper from ${req.god.godname}`,
      body: textBody.slice(0, 120) || `Sent attachment: ${attachment_name || "file"}`,
      targetTab: "WHISPERS",
      targetId: req.god.god_id,
      dedupeKey: `whisper:${ins.rows[0].pm_id}`,
      data: { action: "WHISPER_MESSAGE", senderGodId: req.god.god_id, pmId: ins.rows[0].pm_id }
    }).catch(() => {});
    // Queue AI DM reply for Admin approval (AI never sends private DMs automatically)
    const { handleUserInteractionWithAi } = require("./exMachinaPersonas");
    handleUserInteractionWithAi({
      targetGodId: recipient_god_id,
      actorGodId: req.god.god_id,
      actorGodname: req.god.godname,
      interactionType: "DM",
      userMessage: textBody
    }).catch(() => {});
    const push = req.app?.locals?.pushToUser;
    if (typeof push === "function") {
      const wsPayload = {
        type: "WHISPER_MESSAGE",
        message_item: { ...ins.rows[0], sender_godname: req.god.godname }
      };
      push(String(recipient_god_id), wsPayload);
      push(String(req.god.god_id), wsPayload);
    }
    return res.status(201).json({ message_item: ins.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send private message." });
  }
});

// PATCH /api/heavenly/messages/:pmId — Sender edits own whisper
router.patch("/messages/:pmId", requireAuth, async (req, res) => {
  try {
    const body = String(req.body?.body || "").trim();
    if (!body) return res.status(400).json({ error: "Updated message text is required." });
    const upd = await pool.query(
      `UPDATE private_message
       SET body = $1, edited_at = NOW()
       WHERE pm_id = $2 AND sender_god_id = $3 AND is_deleted = FALSE
       RETURNING *`,
      [body, req.params.pmId, req.god.god_id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Message not found or not editable." });
    const push = req.app?.locals?.pushToUser;
    if (typeof push === "function") {
      const m = upd.rows[0];
      push(String(m.recipient_god_id), { type: "WHISPER_EDIT", message_item: m });
      push(String(m.sender_god_id), { type: "WHISPER_EDIT", message_item: m });
    }
    return res.json({ message_item: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to edit private message." });
  }
});

// DELETE /api/heavenly/messages/:pmId — Delete for me (?scope=me) or delete for everyone (sender only)
router.delete("/messages/:pmId", requireAuth, async (req, res) => {
  try {
    const scope = String(req.query.scope || "everyone").toLowerCase();
    if (scope === "me") {
      const upd = await pool.query(
        `UPDATE private_message
         SET deleted_for_god_ids = CASE
           WHEN COALESCE(deleted_for_god_ids, '[]'::jsonb) ? $2::text THEN deleted_for_god_ids
           ELSE COALESCE(deleted_for_god_ids, '[]'::jsonb) || to_jsonb($2::text)
         END
         WHERE pm_id = $1 AND (sender_god_id = $3 OR recipient_god_id = $3)
         RETURNING *`,
        [req.params.pmId, String(req.god.god_id), req.god.god_id]
      );
      if (upd.rows.length === 0) return res.status(404).json({ error: "Message not found or unauthorized." });
      return res.json({ message: "Message hidden for you.", scope: "me", message_item: upd.rows[0] });
    }

    const upd = await pool.query(
      `UPDATE private_message
       SET is_deleted = TRUE, body = '[Message removed]', attachment_url = '', attachment_name = '', edited_at = NOW()
       WHERE pm_id = $1 AND sender_god_id = $2
       RETURNING *`,
      [req.params.pmId, req.god.god_id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Message not found or unauthorized." });
    const push = req.app?.locals?.pushToUser;
    if (typeof push === "function") {
      const m = upd.rows[0];
      push(String(m.recipient_god_id), { type: "WHISPER_DELETE", message_item: m });
      push(String(m.sender_god_id), { type: "WHISPER_DELETE", message_item: m });
    }
    return res.json({ message: "Message deleted for everyone.", scope: "everyone", message_item: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete private message." });
  }
});

// POST /api/heavenly/messages/:pmId/react — Toggle emoji reaction on a whisper
router.post("/messages/:pmId/react", requireAuth, async (req, res) => {
  try {
    const emoji = String(req.body?.emoji || "❤️").trim().slice(0, 8);
    if (!emoji) return res.status(400).json({ error: "Reaction emoji is required." });
    const rowRes = await pool.query(
      `SELECT pm_id, reactions FROM private_message
       WHERE pm_id = $1 AND (sender_god_id = $2 OR recipient_god_id = $2) AND is_deleted = FALSE`,
      [req.params.pmId, req.god.god_id]
    );
    if (rowRes.rows.length === 0) return res.status(404).json({ error: "Message not found." });
    const reactions = rowRes.rows[0].reactions && typeof rowRes.rows[0].reactions === "object"
      ? { ...rowRes.rows[0].reactions }
      : {};
    if (reactions[req.god.god_id] === emoji) {
      delete reactions[req.god.god_id];
    } else {
      reactions[req.god.god_id] = emoji;
    }
    const upd = await pool.query(
      "UPDATE private_message SET reactions = $1::jsonb WHERE pm_id = $2 RETURNING *",
      [JSON.stringify(reactions), req.params.pmId]
    );
    const push = req.app?.locals?.pushToUser;
    if (typeof push === "function") {
      const m = upd.rows[0];
      push(String(m.recipient_god_id), { type: "WHISPER_REACT", message_item: m });
      push(String(m.sender_god_id), { type: "WHISPER_REACT", message_item: m });
    }
    return res.json({ message_item: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to react to message." });
  }
});

// POST /api/heavenly/messages/read — Mark messages from a partner as read (read receipts)
router.post("/messages/read", requireAuth, async (req, res) => {
  try {
    const partnerGodId = String(req.body?.partner_god_id || "").trim();
    const params = [req.god.god_id];
    let partnerSql = "";
    if (partnerGodId) {
      params.push(partnerGodId);
      partnerSql = ` AND sender_god_id = $${params.length}`;
    }
    const upd = await pool.query(
      `UPDATE private_message
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE recipient_god_id = $1 AND is_read = FALSE${partnerSql}
       RETURNING pm_id`,
      params
    );
    if (partnerGodId && upd.rows.length > 0) {
      const push = req.app?.locals?.pushToUser;
      if (typeof push === "function") {
        push(String(partnerGodId), {
          type: "WHISPER_READ",
          reader_god_id: req.god.god_id,
          marked_read: upd.rows.length
        });
      }
    }
    return res.json({ marked_read: upd.rows.length });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update read receipts." });
  }
});

// GET /api/heavenly/notifications
router.get("/notifications", requireAuth, async (req, res) => {
  try {
    const notes = await pool.query(
      "SELECT * FROM notification WHERE god_id = $1 ORDER BY created_at DESC LIMIT 50",
      [req.god.god_id]
    );
    return res.json({ notifications: notes.rows });
  } catch (err) {
    console.error("[GET /api/heavenly/notifications]", err);
    return res.status(500).json({ error: "Failed to load notifications." });
  }
});

// PATCH /api/heavenly/notifications/read — Mark one or all notifications read
router.patch("/notifications/read", requireAuth, async (req, res) => {
  try {
    const { notification_id, all } = req.body || {};
    if (all) {
      await pool.query("UPDATE notification SET is_read = TRUE WHERE god_id = $1", [req.god.god_id]);
    } else if (notification_id) {
      await pool.query(
        "UPDATE notification SET is_read = TRUE WHERE notification_id = $1 AND god_id = $2",
        [notification_id, req.god.god_id]
      );
    }
    return res.json({ message: "Notifications updated." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update notifications." });
  }
});

// POST /api/heavenly/posts — Any God posts text, image, video, or Echo directly to Heavenly Realm (no World required)
router.post("/posts", requireAuth, async (req, res) => {
  try {
    const { title, body, post_type, media_url, carousel_urls, concept_id, visibility, echo_target_type, echo_target_id } = req.body || {};
    const type = (post_type || (media_url || (Array.isArray(carousel_urls) && carousel_urls.length > 0) ? "IMAGE" : "TEXT")).toUpperCase();
    if (!["TEXT", "VIDEO", "IMAGE", "DOCUMENT"].includes(type)) {
      return res.status(400).json({ error: "Invalid post_type." });
    }
    const cleanCarousel = Array.isArray(carousel_urls)
      ? carousel_urls.map((u) => String(u || "").trim()).filter(Boolean).slice(0, 10)
      : [];
    const primaryMediaUrl = String(media_url || cleanCarousel[0] || "").trim();
    if (type !== "TEXT" && !primaryMediaUrl) {
      return res.status(400).json({ error: "Upload or provide a media file before publishing this post." });
    }
    const echoType = echo_target_type ? String(echo_target_type).toUpperCase() : null;
    if (echoType && !["HEAVENLY_POST", "TALE", "MEDIA"].includes(echoType)) {
      return res.status(400).json({ error: "Invalid echo_target_type." });
    }
    const hasEcho = Boolean(echoType && echo_target_id);
    if (!title?.trim() && !body?.trim() && !primaryMediaUrl && !hasEcho) {
      return res.status(400).json({ error: "Provide a title, message body, media/video, or Echo target." });
    }

    const isPureEcho = hasEcho && !title?.trim() && !body?.trim() && !primaryMediaUrl;

    const created = await withTransaction(async (client) => {
      let resolvedConceptId = concept_id || null;
      if (!resolvedConceptId) {
        const pc = await client.query(
          "SELECT concept_id FROM god_concept WHERE god_id = $1 AND association_role = 'PRIMARY' LIMIT 1",
          [req.god.god_id]
        );
        resolvedConceptId = pc.rows[0]?.concept_id || null;
      }

      const ins = await client.query(
        `INSERT INTO heavenly_post (author_god_id, concept_id, title, body, post_type, media_url, carousel_urls, visibility, echo_target_type, echo_target_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10) RETURNING *`,
        [
          req.god.god_id,
          resolvedConceptId,
          (title || "").trim().slice(0, 180),
          (body || "").trim(),
          type,
          primaryMediaUrl,
          JSON.stringify(cleanCarousel),
          visibility === "NEIGHBORS" ? "NEIGHBORS" : "PUBLIC",
          hasEcho ? echoType : null,
          hasEcho ? echo_target_id : null
        ]
      );

      let dpEarned = 0;
      if (!isPureEcho) {
        const policy = await getPolicy("OD-04_POST_REWARD", client);
        const reward = Number(type === "TEXT" ? (policy.text_dp ?? 0.1) : (policy.media_dp ?? 0.1));
        const dailyCap = Number(policy.daily_cap_dp ?? 25);
        const todayRes = await client.query(
          `SELECT COALESCE(SUM(recipient_credit), 0)::numeric AS earned
           FROM dp_transaction WHERE recipient_god_id = $1 AND tx_type = 'POST_REWARD' AND created_at >= NOW() - INTERVAL '24 hours'`,
          [req.god.god_id]
        );
        if (Number(todayRes.rows[0].earned) + reward <= dailyCap) {
          dpEarned = reward;
          await client.query(
            "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
            [dpEarned, req.god.god_id]
          );
          await client.query(
            `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
             VALUES ('POST_REWARD', $1, $2, $2, $3)`,
            [req.god.god_id, dpEarned, `Published direct Heavenly ${type} post`]
          );
        }
      }

      await logActivity({
        actorGodId: req.god.god_id,
        category: hasEcho ? "ECHO" : "POST",
        actionType: hasEcho ? "POST_ECHOED" : `POST_CREATED_${type}`,
        targetType: "HEAVENLY_POST",
        targetId: ins.rows[0].post_id,
        targetOwnerGodId: req.god.god_id,
        title: (title || (hasEcho ? "Echoed dispatch" : `New ${type} post`)).trim().slice(0, 180),
        summary: (body || "").trim().slice(0, 200)
      }, client);

      return { post: ins.rows[0], dpEarned };
    });

    return res.status(201).json({
      message: created.dpEarned > 0
        ? (hasEcho ? `Echoed with commentary! (+${created.dpEarned} DP)` : `Posted to Heavenly Realm! (+${created.dpEarned} DP)`)
        : (hasEcho ? "Echoed to Heavenly Realm!" : "Posted to Heavenly Realm!"),
      ...created
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to publish Heavenly post." });
  }
});

// GET /api/heavenly/posts/:postId — Single post lookup for deep linking (respects visibility & blocks)
router.get("/posts/:postId", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;
    const pRes = await pool.query(
      `SELECT hp.*, g.godname AS author_godname, p.avatar_url AS author_avatar_url,
              c.name AS primary_concept_name,
              (SELECT COUNT(*)::int FROM heavenly_post_comment hpc WHERE hpc.post_id = hp.post_id) AS comments_count
       FROM heavenly_post hp
       JOIN god g ON g.god_id = hp.author_god_id
       LEFT JOIN god_profile p ON p.god_id = hp.author_god_id
       LEFT JOIN concept c ON c.concept_id = hp.concept_id
       WHERE hp.post_id = $1 AND g.status = 'ACTIVE'`,
      [req.params.postId]
    );
    if (pRes.rows.length === 0) return res.status(404).json({ error: "Post not found or deleted." });
    const post = pRes.rows[0];
    if (post.visibility === "NEIGHBORS" && post.author_god_id !== viewerGodId) {
      if (!viewerGodId) return res.status(403).json({ error: "This post is restricted to Neighbors." });
      const nb = await pool.query(
        `SELECT 1 FROM neighbor
         WHERE ((requester_god_id = $1 AND addressee_god_id = $2) OR (requester_god_id = $2 AND addressee_god_id = $1))
           AND status = 'ACCEPTED'`,
        [viewerGodId, post.author_god_id]
      );
      if (nb.rows.length === 0) return res.status(403).json({ error: "This post is restricted to Neighbors." });
    }
    const [commentsRes, countsMap] = await Promise.all([
      pool.query(
        `SELECT c.comment_id, c.post_id, c.author_god_id, g.godname AS author_label, c.body, c.created_at
         FROM heavenly_post_comment c
         JOIN god g ON g.god_id = c.author_god_id
         WHERE c.post_id = $1
         ORDER BY c.created_at ASC`,
        [post.post_id]
      ),
      getReactionCountsMap([post.post_id])
    ]);
    return res.json({
      post: { ...post, reaction_counts: countsMap.get(post.post_id) || { LIKE: 0, FIRE: 0, COSMIC: 0, CROWN: 0 } },
      comments: commentsRes.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load post." });
  }
});

// PATCH /api/heavenly/posts/:postId — Author or Admin updates a Heavenly post
router.patch("/posts/:postId", requireAuth, async (req, res) => {
  try {
    const { title, body, visibility } = req.body || {};
    const vis = visibility ? (visibility === "NEIGHBORS" ? "NEIGHBORS" : "PUBLIC") : null;
    const upd = await pool.query(
      `UPDATE heavenly_post
       SET title = COALESCE($1, title),
           body = COALESCE($2, body),
           visibility = COALESCE($3, visibility),
           updated_at = NOW()
       WHERE post_id = $4 AND (author_god_id = $5 OR $6 = TRUE)
       RETURNING *`,
      [
        title !== undefined ? String(title).trim().slice(0, 180) : null,
        body !== undefined ? String(body).trim() : null,
        vis,
        req.params.postId,
        req.god.god_id,
        Boolean(req.god.is_admin)
      ]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Post not found or not authorized." });
    await logActivity({
      actorGodId: req.god.god_id,
      category: "POST",
      actionType: "POST_UPDATED",
      targetType: "HEAVENLY_POST",
      targetId: upd.rows[0].post_id,
      targetOwnerGodId: upd.rows[0].author_god_id,
      title: upd.rows[0].title || "Updated Heavenly Post"
    });
    return res.json({ message: "Heavenly post updated.", post: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update Heavenly post." });
  }
});

// POST /api/heavenly/posts/:postId/react — Cosmic reactions (LIKE | FIRE | COSMIC | CROWN) with toggle-off
router.post("/posts/:postId/react", requireAuth, async (req, res) => {
  try {
    const { postId } = req.params;
    const reactionType = String(req.body?.reaction_type || "LIKE").toUpperCase();
    if (!["LIKE", "FIRE", "COSMIC", "CROWN"].includes(reactionType)) {
      return res.status(400).json({ error: "Invalid reaction_type." });
    }

    const result = await withTransaction(async (client) => {
      const pRes = await client.query("SELECT post_id, author_god_id, likes_count FROM heavenly_post WHERE post_id = $1 FOR UPDATE", [postId]);
      if (pRes.rows.length === 0) {
        const err = new Error("Post not found.");
        err.status = 404;
        throw err;
      }
      const existing = await client.query(
        "SELECT reaction_id, reaction_type FROM heavenly_post_reaction WHERE post_id = $1 AND god_id = $2",
        [postId, req.god.god_id]
      );
      if (existing.rows.length > 0) {
        if (existing.rows[0].reaction_type === reactionType) {
          await client.query("DELETE FROM heavenly_post_reaction WHERE reaction_id = $1", [existing.rows[0].reaction_id]);
          const upd = await client.query(
            "UPDATE heavenly_post SET likes_count = GREATEST(0, likes_count - 1) WHERE post_id = $1 RETURNING likes_count",
            [postId]
          );
          return { removed: true, already_liked: false, reaction_type: null, likes_count: upd.rows[0].likes_count, dp_rewarded: 0 };
        }
        await client.query(
          "UPDATE heavenly_post_reaction SET reaction_type = $1 WHERE reaction_id = $2",
          [reactionType, existing.rows[0].reaction_id]
        );
        return { removed: false, already_liked: true, reaction_type: reactionType, likes_count: pRes.rows[0].likes_count, dp_rewarded: 0 };
      }

      await client.query(
        "INSERT INTO heavenly_post_reaction (post_id, god_id, reaction_type) VALUES ($1, $2, $3)",
        [postId, req.god.god_id, reactionType]
      );
      await logActivity({
        actorGodId: req.god.god_id,
        category: "LIKE",
        actionType: `POST_REACT_${reactionType}`,
        targetType: "HEAVENLY_POST",
        targetId: postId,
        targetOwnerGodId: pRes.rows[0].author_god_id,
        title: `Reacted (${reactionType}) to Heavenly Post`
      }, client);
      const upd = await client.query("UPDATE heavenly_post SET likes_count = likes_count + 1 WHERE post_id = $1 RETURNING likes_count", [postId]);
      let dpRewarded = 0;
      if (pRes.rows[0].author_god_id !== req.god.god_id) {
        const policy = await getPolicy("OD-04_POST_REWARD", client);
        const reward = Number(policy.text_dp ?? 0.1);
        const dailyCap = Number(policy.daily_cap_dp ?? 25);
        const todayRes = await client.query(
          `SELECT COALESCE(SUM(recipient_credit), 0)::numeric AS earned_today
           FROM dp_transaction
           WHERE recipient_god_id = $1 AND tx_type = 'LIKE_REWARD' AND created_at >= NOW() - INTERVAL '24 hours'`,
          [pRes.rows[0].author_god_id]
        );
        if (Number(todayRes.rows[0].earned_today) + reward <= dailyCap) {
          dpRewarded = reward;
          await client.query(
            "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
            [dpRewarded, pRes.rows[0].author_god_id]
          );
          await client.query(
            `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
             VALUES ('LIKE_REWARD', $1, $2, $2, 'Received reaction on Heavenly post')`,
            [pRes.rows[0].author_god_id, dpRewarded]
          );
        }
      }
      return { removed: false, already_liked: false, reaction_type: reactionType, likes_count: upd.rows[0].likes_count, dp_rewarded: dpRewarded };
    });

    const countsMap = await getReactionCountsMap([postId]);
    return res.json({
      ...result,
      reaction_counts: countsMap.get(postId) || { LIKE: 0, FIRE: 0, COSMIC: 0, CROWN: 0 }
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to react to post." });
  }
});

// GET & POST /api/heavenly/posts/:postId/comments
router.get("/posts/:postId/comments", optionalAuth, async (req, res) => {
  try {
    const comments = await pool.query(
      `SELECT c.comment_id, c.post_id, c.author_god_id, g.godname AS author_label, g.account_type,
              c.author_type, c.posted_by_ai_admin_controlled, c.body, c.created_at
       FROM heavenly_post_comment c
       JOIN god g ON g.god_id = c.author_god_id
       WHERE c.post_id = $1
       ORDER BY c.created_at ASC`,
      [req.params.postId]
    );
    return res.json({ comments: comments.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load post comments." });
  }
});

router.post("/posts/:postId/comments", requireAuth, async (req, res) => {
  try {
    const { body } = req.body || {};
    if (!body || !body.trim()) return res.status(400).json({ error: "Comment text is required." });
    const postRes = await pool.query("SELECT author_god_id, title FROM heavenly_post WHERE post_id = $1", [req.params.postId]);
    if (postRes.rows.length === 0) return res.status(404).json({ error: "Post not found." });
    const ins = await pool.query(
      "INSERT INTO heavenly_post_comment (post_id, author_god_id, body) VALUES ($1, $2, $3) RETURNING *",
      [req.params.postId, req.god.god_id, body.trim()]
    );
    await logActivity({
      actorGodId: req.god.god_id,
      category: "COMMENT",
      actionType: "POST_COMMENTED",
      targetType: "HEAVENLY_POST",
      targetId: req.params.postId,
      targetOwnerGodId: postRes.rows[0].author_god_id,
      title: `Commented on ${postRes.rows[0].title || "Heavenly Post"}`,
      summary: body.trim().slice(0, 200),
      metadata: { comment_id: ins.rows[0].comment_id }
    });
    const { handleUserInteractionWithAi } = require("./exMachinaPersonas");
    const aiReply = await handleUserInteractionWithAi({
      targetGodId: postRes.rows[0].author_god_id,
      actorGodId: req.god.god_id,
      actorGodname: req.god.godname,
      interactionType: "COMMENT",
      postId: req.params.postId,
      userMessage: body.trim()
    });
    return res.status(201).json({
      comment: { ...ins.rows[0], author_label: req.god.godname },
      ai_response: aiReply.responded ? aiReply : undefined
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to add comment." });
  }
});

// DELETE /api/heavenly/posts/:postId
router.delete("/posts/:postId", requireAuth, async (req, res) => {
  try {
    const del = await pool.query(
      "DELETE FROM heavenly_post WHERE post_id = $1 AND (author_god_id = $2 OR $3 = TRUE) RETURNING post_id, title",
      [req.params.postId, req.god.god_id, Boolean(req.god.is_admin)]
    );
    if (del.rows.length === 0) return res.status(404).json({ error: "Post not found or not authorized." });
    await logActivity({
      actorGodId: req.god.god_id,
      category: "POST",
      actionType: "POST_DELETED",
      targetType: "HEAVENLY_POST",
      targetId: del.rows[0].post_id,
      title: `Deleted ${del.rows[0].title || "Heavenly Post"}`
    });
    return res.json({ message: "Heavenly post deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete post." });
  }
});

module.exports = router;
