const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { logActivity } = require("../config/activity");
const { getPolicy } = require("../config/policy");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// Helper: Verify requester is World Creator or active approved Avatar with required role permission
async function resolveWorldActor(client, worldId, godId, requiredPermission = null, isWrite = true) {
  const wRes = await client.query("SELECT * FROM world WHERE world_id = $1 AND status <> 'DELETED'", [worldId]);
  if (wRes.rows.length === 0) {
    const err = new Error("World not found.");
    err.status = 404;
    throw err;
  }
  const world = wRes.rows[0];
  if (isWrite && world.status === "ARCHIVED") {
    const err = new Error("This World is archived and read-only.");
    err.status = 403;
    throw err;
  }
  if (world.creator_god_id === godId) {
    const gRes = await client.query("SELECT godname FROM god WHERE god_id = $1", [godId]);
    return {
      isCreator: true,
      avatarId: null,
      displayName: `${gRes.rows[0].godname} (Creator)`,
      roleBadge: "World Creator",
      canPublishCanon: true,
      isModerator: true
    };
  }
  if (isWrite && world.status === "PAUSED") {
    const err = new Error("This World is currently paused for new contributions.");
    err.status = 403;
    throw err;
  }

  const mRes = await client.query(
    `SELECT a.avatar_id, a.avatar_name, wr.*
     FROM world_member wm
     JOIN avatar a ON a.avatar_id = wm.avatar_id
     JOIN world_role wr ON wr.role_id = wm.role_id
     WHERE wm.world_id = $1 AND a.god_id = $2 AND wm.status = 'ACTIVE'`,
    [worldId, godId]
  );

  if (mRes.rows.length === 0) {
    const err = new Error("Access denied: You must submit an Avatar entry request and be approved before participating in this World.");
    err.status = 403;
    throw err;
  }

  const banRes = await client.query(
    "SELECT 1 FROM world_ban WHERE world_id = $1 AND god_id = $2",
    [worldId, godId]
  ).catch(() => ({ rows: [] }));
  if (banRes.rows.length > 0) {
    const err = new Error("Access denied: You have been banned from this World.");
    err.status = 403;
    throw err;
  }

  const m = mRes.rows[0];
  if (requiredPermission && !m[requiredPermission]) {
    const err = new Error(`Your World role (${m.name}) does not permit this action (${requiredPermission}).`);
    err.status = 403;
    throw err;
  }

  return {
    isCreator: false,
    avatarId: m.avatar_id,
    displayName: m.avatar_name,
    roleBadge: m.name,
    canPublishCanon: Boolean(m.can_publish_canon),
    isModerator: Boolean(m.is_moderator)
  };
}

// Helper: Award 0.1 DP post/like reward under OD-04 daily cap
async function grantDpReward(client, godId, txType, amount, dailyCap, label) {
  const todayRes = await client.query(
    `SELECT COALESCE(SUM(recipient_credit), 0)::numeric AS earned_today
     FROM dp_transaction
     WHERE recipient_god_id = $1 AND tx_type = $2 AND created_at >= NOW() - INTERVAL '24 hours'`,
    [godId, txType]
  );
  if (Number(todayRes.rows[0].earned_today) + amount > dailyCap) return 0;

  await client.query(
    "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, updated_at = NOW() WHERE god_id = $2",
    [amount, godId]
  );
  await client.query(
    `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
     VALUES ($1, $2, $3, $3, $4)`,
    [txType, godId, amount, label]
  );
  return amount;
}

async function grantPostReward(client, godId, type, label) {
  const policy = await getPolicy("OD-04_POST_REWARD", client);
  const reward = Number(type === "MEDIA" ? (policy.media_dp ?? 0.1) : (policy.text_dp ?? 0.1));
  const dailyCap = Number(policy.daily_cap_dp ?? 25);
  return grantDpReward(client, godId, "POST_REWARD", reward, dailyCap, label);
}

// GET /api/worlds/:worldId/tales — Anonymity-safe Tales & Chapters
router.get("/:worldId/tales", optionalAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const viewerGodId = req.god?.god_id || null;

    const talesRes = await pool.query(
      `SELECT t.tale_id, t.world_id, t.author_avatar_id, t.author_is_creator, t.title, t.summary,
              t.canon_status, t.likes_count, COALESCE(t.is_pinned, FALSE) AS is_pinned, t.created_at, t.updated_at,
              COALESCE(a.is_identity_revealed, FALSE) AS is_identity_revealed,
              CASE
                WHEN t.author_is_creator THEN g.godname || ' (Creator)'
                WHEN a.is_identity_revealed = TRUE THEN COALESCE(a.avatar_name, 'Avatar') || ' (' || g.godname || ')'
                ELSE COALESCE(a.avatar_name, 'Anonymous Avatar')
              END AS author_display_name,
              CASE
                WHEN t.author_is_creator OR a.is_identity_revealed = TRUE OR t.author_god_id = $2 THEN t.author_god_id
                ELSE NULL
              END AS revealed_author_god_id,
              (t.author_god_id = $2) AS is_mine,
              EXISTS(SELECT 1 FROM tale_reaction tr WHERE tr.tale_id = t.tale_id AND tr.god_id = $2) AS viewer_liked,
              (SELECT COUNT(*)::int FROM tale_comment tc WHERE tc.tale_id = t.tale_id) AS comments_count
       FROM tale t
       JOIN god g ON g.god_id = t.author_god_id
       LEFT JOIN avatar a ON a.avatar_id = t.author_avatar_id
       WHERE t.world_id = $1
       ORDER BY COALESCE(t.is_pinned, FALSE) DESC, t.created_at DESC`,
      [worldId, viewerGodId]
    );

    const chaptersRes = await pool.query(
      `SELECT tc.* FROM tale_chapter tc
       JOIN tale t ON t.tale_id = tc.tale_id
       WHERE t.world_id = $1
       ORDER BY tc.chapter_number ASC`,
      [worldId]
    );

    const chaptersByTale = {};
    for (const ch of chaptersRes.rows) {
      if (!chaptersByTale[ch.tale_id]) chaptersByTale[ch.tale_id] = [];
      chaptersByTale[ch.tale_id].push(ch);
    }

    const tales = talesRes.rows.map((t) => ({
      ...t,
      chapters: chaptersByTale[t.tale_id] || []
    }));

    return res.json({ tales });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Tales." });
  }
});

// POST /api/worlds/:worldId/tales — Publish Tale or submit Contribution
router.post("/:worldId/tales", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const { title, summary, chapter_title, content, requested_canon_status } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: "Tale title and chapter content are required." });
    }

    const created = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_submit_tales", true);
      const canonStatus = actor.canPublishCanon
        ? (requested_canon_status || "CANON")
        : "CONTRIBUTION";

      const tRes = await client.query(
        `INSERT INTO tale (world_id, author_avatar_id, author_god_id, author_is_creator, title, summary, canon_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING tale_id, world_id, author_avatar_id, author_is_creator, title, summary, canon_status, likes_count, created_at, updated_at`,
        [worldId, actor.avatarId, req.god.god_id, actor.isCreator, title.trim(), summary || "", canonStatus]
      );
      const tale = tRes.rows[0];

      const chRes = await client.query(
        `INSERT INTO tale_chapter (tale_id, chapter_number, title, content, canon_status, version_number)
         VALUES ($1, 1, $2, $3, $4, 1) RETURNING *`,
        [tale.tale_id, (chapter_title || "Chapter 1").trim(), content.trim(), canonStatus]
      );
      const chapter = chRes.rows[0];

      await client.query(
        `INSERT INTO tale_version (chapter_id, version_number, title, content, canon_status)
         VALUES ($1, 1, $2, $3, $4)`,
        [chapter.chapter_id, chapter.title, chapter.content, canonStatus]
      );

      const dpEarned = await grantPostReward(client, req.god.god_id, "TEXT", `Published Tale: ${title.trim()}`);
      await logActivity({
        actorGodId: req.god.god_id,
        category: "POST",
        actionType: "TALE_PUBLISHED",
        targetType: "WORLD",
        targetId: worldId,
        title: `Published Tale "${title.trim()}"`,
        summary: (summary || "").slice(0, 180),
        metadata: { tale_id: tale.tale_id, world_id: worldId }
      }, client);
      return { tale, chapter, dpEarned, actor };
    });

    return res.status(201).json({
      message: created.dpEarned > 0 ? `Tale published! (+${created.dpEarned} DP)` : "Tale published!",
      ...created
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to publish Tale." });
  }
});

// POST /api/worlds/:worldId/tales/:taleId/chapters — Append new chapter to existing Tale
router.post("/:worldId/tales/:taleId/chapters", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId } = req.params;
    const { title, content } = req.body;
    if (!title || !content) return res.status(400).json({ error: "Chapter title and content are required." });

    const created = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_submit_tales", true);
      const tRes = await client.query("SELECT * FROM tale WHERE tale_id = $1 AND world_id = $2", [taleId, worldId]);
      if (tRes.rows.length === 0) {
        const err = new Error("Tale not found.");
        err.status = 404;
        throw err;
      }
      const tale = tRes.rows[0];
      if (!actor.isCreator && !actor.canPublishCanon && tale.author_god_id !== req.god.god_id) {
        const err = new Error("Only the Tale author, Creator, or Canon Moderator can add chapters.");
        err.status = 403;
        throw err;
      }
      const numRes = await client.query(
        "SELECT COALESCE(MAX(chapter_number), 0)::int + 1 AS next_num FROM tale_chapter WHERE tale_id = $1",
        [taleId]
      );
      const chRes = await client.query(
        `INSERT INTO tale_chapter (tale_id, chapter_number, title, content, canon_status, version_number)
         VALUES ($1, $2, $3, $4, $5, 1) RETURNING *`,
        [taleId, numRes.rows[0].next_num, title.trim(), content.trim(), tale.canon_status]
      );
      const chapter = chRes.rows[0];
      await client.query(
        `INSERT INTO tale_version (chapter_id, version_number, title, content, canon_status)
         VALUES ($1, 1, $2, $3, $4)`,
        [chapter.chapter_id, chapter.title, chapter.content, chapter.canon_status]
      );
      return chapter;
    });
    return res.status(201).json({ chapter: created });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to add chapter." });
  }
});

// PATCH /api/worlds/:worldId/tales/:taleId/chapters/:chapterId — Edit chapter & append tale_version
router.patch("/:worldId/tales/:taleId/chapters/:chapterId", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId, chapterId } = req.params;
    const { title, content } = req.body;
    if (!title && !content) return res.status(400).json({ error: "Provide title or content to update." });

    const updated = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_submit_tales", true);
      const tRes = await client.query("SELECT * FROM tale WHERE tale_id = $1 AND world_id = $2", [taleId, worldId]);
      if (tRes.rows.length === 0) {
        const err = new Error("Tale not found.");
        err.status = 404;
        throw err;
      }
      if (!actor.isCreator && !actor.canPublishCanon && tRes.rows[0].author_god_id !== req.god.god_id) {
        const err = new Error("Only the Tale author or Canon authority may edit this chapter.");
        err.status = 403;
        throw err;
      }
      const chRes = await client.query("SELECT * FROM tale_chapter WHERE chapter_id = $1 AND tale_id = $2 FOR UPDATE", [chapterId, taleId]);
      if (chRes.rows.length === 0) {
        const err = new Error("Chapter not found.");
        err.status = 404;
        throw err;
      }
      const ch = chRes.rows[0];
      const existingVer = await client.query(
        "SELECT 1 FROM tale_version WHERE chapter_id = $1 AND version_number = $2",
        [chapterId, ch.version_number]
      );
      if (existingVer.rows.length === 0) {
        await client.query(
          `INSERT INTO tale_version (chapter_id, version_number, title, content, canon_status)
           VALUES ($1, $2, $3, $4, $5)`,
          [chapterId, ch.version_number, ch.title, ch.content, ch.canon_status]
        );
      }

      const nextVersion = ch.version_number + 1;
      const newTitle = title ? title.trim() : ch.title;
      const newContent = content ? content.trim() : ch.content;

      const upd = await client.query(
        `UPDATE tale_chapter SET title = $1, content = $2, version_number = $3, updated_at = NOW()
         WHERE chapter_id = $4 RETURNING *`,
        [newTitle, newContent, nextVersion, chapterId]
      );
      await client.query(
        `INSERT INTO tale_version (chapter_id, version_number, title, content, canon_status)
         VALUES ($1, $2, $3, $4, $5)`,
        [chapterId, nextVersion, newTitle, newContent, ch.canon_status]
      );
      return upd.rows[0];
    });
    return res.json({ chapter: updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update chapter." });
  }
});

// GET /api/worlds/:worldId/tales/:taleId/versions — Revision history
router.get("/:worldId/tales/:taleId/versions", optionalAuth, async (req, res) => {
  try {
    const versions = await pool.query(
      `SELECT tv.* FROM tale_version tv
       JOIN tale_chapter tc ON tc.chapter_id = tv.chapter_id
       WHERE tc.tale_id = $1
       ORDER BY tc.chapter_number ASC, tv.version_number DESC`,
      [req.params.taleId]
    );
    return res.json({ versions: versions.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load version history." });
  }
});

// PATCH /api/worlds/:worldId/tales/:taleId/canon — Approve Contribution into Canon
router.patch("/:worldId/tales/:taleId/canon", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId } = req.params;
    const { canon_status } = req.body;
    const actor = await resolveWorldActor(pool, worldId, req.god.god_id, "can_publish_canon", true);
    if (!actor.isCreator && !actor.canPublishCanon) {
      return res.status(403).json({ error: "Only the World Creator or Canon Moderator can ratify Canon status." });
    }
    const upd = await pool.query(
      `UPDATE tale SET canon_status = $1, updated_at = NOW()
       WHERE tale_id = $2 AND world_id = $3
       RETURNING tale_id, world_id, title, summary, canon_status, likes_count, updated_at`,
      [canon_status || "CANON", taleId, worldId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Tale not found." });
    await pool.query("UPDATE tale_chapter SET canon_status = $1 WHERE tale_id = $2", [canon_status || "CANON", taleId]);
    return res.json({ tale: upd.rows[0] });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update Canon status." });
  }
});

// POST /api/worlds/:worldId/tales/:taleId/like — Idempotent Like + LIKE_REWARD DP
router.post("/:worldId/tales/:taleId/like", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId } = req.params;
    const result = await withTransaction(async (client) => {
      const tRes = await client.query("SELECT tale_id, author_god_id, title, likes_count FROM tale WHERE tale_id = $1 AND world_id = $2 FOR UPDATE", [taleId, worldId]);
      if (tRes.rows.length === 0) {
        const err = new Error("Tale not found.");
        err.status = 404;
        throw err;
      }
      const tale = tRes.rows[0];
      const ins = await client.query(
        `INSERT INTO tale_reaction (tale_id, god_id, reaction_type) VALUES ($1, $2, 'LIKE')
         ON CONFLICT (tale_id, god_id) DO NOTHING RETURNING reaction_id`,
        [taleId, req.god.god_id]
      );
      if (ins.rows.length === 0) {
        return { already_liked: true, likes_count: tale.likes_count, dp_rewarded: 0 };
      }
      const upd = await client.query("UPDATE tale SET likes_count = likes_count + 1 WHERE tale_id = $1 RETURNING likes_count", [taleId]);
      await logActivity({
        actorGodId: req.god.god_id,
        category: "LIKE",
        actionType: "TALE_LIKED",
        targetType: "WORLD",
        targetId: req.params.worldId,
        targetOwnerGodId: tale.author_god_id,
        title: `Liked Tale "${tale.title}"`,
        metadata: { tale_id: taleId, world_id: req.params.worldId }
      }, client);
      let dpRewarded = 0;
      if (tale.author_god_id !== req.god.god_id) {
        const policy = await getPolicy("OD-04_POST_REWARD", client);
        dpRewarded = await grantDpReward(
          client,
          tale.author_god_id,
          "LIKE_REWARD",
          Number(policy.text_dp ?? 0.1),
          Number(policy.daily_cap_dp ?? 25),
          `Received Like on Tale "${tale.title}"`
        );
      }
      return { already_liked: false, likes_count: upd.rows[0].likes_count, dp_rewarded: dpRewarded };
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to like Tale." });
  }
});

// GET & POST /api/worlds/:worldId/tales/:taleId/comments
router.get("/:worldId/tales/:taleId/comments", optionalAuth, async (req, res) => {
  try {
    const comments = await pool.query(
      "SELECT comment_id, tale_id, author_label, author_avatar_id, body, created_at FROM tale_comment WHERE tale_id = $1 ORDER BY created_at ASC",
      [req.params.taleId]
    );
    return res.json({ comments: comments.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load comments." });
  }
});

router.post("/:worldId/tales/:taleId/comments", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId } = req.params;
    const { body } = req.body;
    if (!body || !body.trim()) return res.status(400).json({ error: "Comment text is required." });

    const comment = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_read", true);
      const ins = await client.query(
        `INSERT INTO tale_comment (tale_id, author_label, author_avatar_id, body)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [taleId, actor.displayName, actor.avatarId, body.trim()]
      );
      await logActivity({
        actorGodId: req.god.god_id,
        category: "COMMENT",
        actionType: "TALE_COMMENTED",
        targetType: "WORLD",
        targetId: worldId,
        title: "Commented on World Tale",
        summary: body.trim().slice(0, 180),
        metadata: { tale_id: taleId, comment_id: ins.rows[0].comment_id, world_id: worldId }
      }, client);
      return ins.rows[0];
    });
    return res.status(201).json({ comment });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to post comment." });
  }
});

// GET /api/worlds/:worldId/media — Anonymity-safe Media library
router.get("/:worldId/media", optionalAuth, async (req, res) => {
  try {
    const viewerGodId = req.god?.god_id || null;
    const media = await pool.query(
      `SELECT m.media_id, m.world_id, m.uploader_avatar_id, m.uploader_label, m.title, m.description,
              m.category, m.media_type, m.file_url, m.allow_download, m.likes_count, m.created_at,
              CASE
                WHEN m.uploader_avatar_id IS NULL OR a.is_identity_revealed = TRUE OR m.uploader_god_id = $2 THEN m.uploader_god_id
                ELSE NULL
              END AS revealed_uploader_god_id,
              EXISTS(SELECT 1 FROM media_reaction mr WHERE mr.media_id = m.media_id AND mr.god_id = $2) AS viewer_liked,
              (SELECT COUNT(*)::int FROM media_comment mc WHERE mc.media_id = m.media_id) AS comments_count
       FROM media m
       LEFT JOIN avatar a ON a.avatar_id = m.uploader_avatar_id
       WHERE m.world_id = $1
       ORDER BY m.created_at DESC`,
      [req.params.worldId, viewerGodId]
    );
    return res.json({ media: media.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Media library." });
  }
});

// POST /api/worlds/:worldId/media — Upload Media item (+0.1 DP, OD-10 validation)
router.post("/:worldId/media", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const { title, description, category, media_type, file_url, attach_tale_id, allow_download, file_size_bytes } = req.body;
    if (!title || !file_url) {
      return res.status(400).json({ error: "Media title and file URL/data are required." });
    }

    const created = await withTransaction(async (client) => {
      const mediaPolicy = await getPolicy("OD-10_MEDIA_LIMITS", client);
      const allowedTypes = mediaPolicy.allowed_types || ["IMAGE", "VIDEO", "DOCUMENT"];
      const maxBytes = Number(mediaPolicy.max_mb ?? 50) * 1024 * 1024;
      const normalizedType = (media_type || "IMAGE").toUpperCase();

      if (!allowedTypes.includes(normalizedType)) {
        const err = new Error(`Unsupported media type. Allowed: ${allowedTypes.join(", ")}`);
        err.status = 400;
        throw err;
      }
      if (file_size_bytes && Number(file_size_bytes) > maxBytes) {
        const err = new Error(`File exceeds max upload limit of ${mediaPolicy.max_mb ?? 50} MB.`);
        err.status = 400;
        throw err;
      }

      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_upload_media", true);
      const mRes = await client.query(
        `INSERT INTO media (world_id, uploader_avatar_id, uploader_god_id, uploader_label, title, description, category, media_type, file_url, allow_download)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING media_id, world_id, uploader_avatar_id, uploader_label, title, description, category, media_type, file_url, allow_download, likes_count, created_at`,
        [
          worldId,
          actor.avatarId,
          req.god.god_id,
          actor.displayName,
          title.trim(),
          description || "",
          (category || "ILLUSTRATION").toUpperCase(),
          normalizedType,
          file_url.trim(),
          allow_download !== false
        ]
      );
      const mediaItem = mRes.rows[0];

      if (attach_tale_id) {
        await client.query(
          "INSERT INTO media_attachment (media_id, tale_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [mediaItem.media_id, attach_tale_id]
        );
      }

      const dpEarned = await grantPostReward(client, req.god.god_id, "MEDIA", `Uploaded Media: ${title.trim()}`);
      return { media: mediaItem, dpEarned };
    });

    return res.status(201).json({
      message: created.dpEarned > 0 ? `Media added to World library! (+${created.dpEarned} DP)` : "Media added!",
      ...created
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to upload Media." });
  }
});

// POST /api/worlds/:worldId/media/:mediaId/like & comments
router.post("/:worldId/media/:mediaId/like", requireAuth, async (req, res) => {
  try {
    const { worldId, mediaId } = req.params;
    const result = await withTransaction(async (client) => {
      const mRes = await client.query("SELECT media_id, uploader_god_id, title, likes_count FROM media WHERE media_id = $1 AND world_id = $2 FOR UPDATE", [mediaId, worldId]);
      if (mRes.rows.length === 0) {
        const err = new Error("Media not found.");
        err.status = 404;
        throw err;
      }
      const ins = await client.query(
        `INSERT INTO media_reaction (media_id, god_id) VALUES ($1, $2) ON CONFLICT (media_id, god_id) DO NOTHING RETURNING reaction_id`,
        [mediaId, req.god.god_id]
      );
      if (ins.rows.length === 0) {
        return { already_liked: true, likes_count: mRes.rows[0].likes_count, dp_rewarded: 0 };
      }
      const upd = await client.query("UPDATE media SET likes_count = likes_count + 1 WHERE media_id = $1 RETURNING likes_count", [mediaId]);
      let dpRewarded = 0;
      if (mRes.rows[0].uploader_god_id !== req.god.god_id) {
        const policy = await getPolicy("OD-04_POST_REWARD", client);
        dpRewarded = await grantDpReward(
          client,
          mRes.rows[0].uploader_god_id,
          "LIKE_REWARD",
          Number(policy.media_dp ?? 0.1),
          Number(policy.daily_cap_dp ?? 25),
          `Received Like on Media "${mRes.rows[0].title}"`
        );
      }
      return { already_liked: false, likes_count: upd.rows[0].likes_count, dp_rewarded: dpRewarded };
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to like Media." });
  }
});

router.get("/:worldId/media/:mediaId/comments", optionalAuth, async (req, res) => {
  try {
    const comments = await pool.query(
      "SELECT * FROM media_comment WHERE media_id = $1 ORDER BY created_at ASC",
      [req.params.mediaId]
    );
    return res.json({ comments: comments.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Media comments." });
  }
});

router.post("/:worldId/media/:mediaId/comments", requireAuth, async (req, res) => {
  try {
    const { worldId, mediaId } = req.params;
    const { body } = req.body;
    if (!body || !body.trim()) return res.status(400).json({ error: "Comment text is required." });
    const comment = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_read", true);
      const ins = await client.query(
        `INSERT INTO media_comment (media_id, author_label, author_avatar_id, body)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [mediaId, actor.displayName, actor.avatarId, body.trim()]
      );
      return ins.rows[0];
    });
    return res.status(201).json({ comment });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to comment on Media." });
  }
});

// GET /api/worlds/:worldId/convo — Convo channels & messages
router.get("/:worldId/convo", optionalAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const [channels, messages] = await Promise.all([
      pool.query("SELECT * FROM convo_channel WHERE world_id = $1 ORDER BY name ASC", [worldId]),
      pool.query(
        `SELECT message_id, channel_id, world_id, sender_avatar_id, sender_display_name,
                sender_role_badge, is_idea_proposal, idea_status, body,
                COALESCE(is_pinned, FALSE) AS is_pinned,
                COALESCE(is_announcement, FALSE) AS is_announcement,
                COALESCE(media_url, '') AS media_url,
                COALESCE(media_type, '') AS media_type,
                (sender_god_id = $2) AS is_mine,
                created_at
         FROM convo_message
         WHERE world_id = $1
         ORDER BY COALESCE(is_pinned, FALSE) DESC, created_at ASC
         LIMIT 200`,
        [worldId, req.god?.god_id || null]
      )
    ]);
    return res.json({ channels: channels.rows, messages: messages.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Convo." });
  }
});

// POST /api/worlds/:worldId/convo — Post message, announcement, media, or scenario idea in Convo
router.post("/:worldId/convo", requireAuth, async (req, res) => {
  try {
    const { worldId } = req.params;
    const { channel_id, body, is_idea_proposal, is_announcement, media_url, media_type } = req.body;
    if ((!body || !body.trim()) && !media_url) {
      return res.status(400).json({ error: "Message text or media attachment is required." });
    }

    const msg = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, "can_post_convo", true);
      const allowAnnouncement = Boolean(is_announcement) && (actor.isCreator || actor.isModerator);
      let targetChannelId = channel_id;
      if (!targetChannelId) {
        const ch = await client.query(
          "SELECT channel_id FROM convo_channel WHERE world_id = $1 ORDER BY CASE WHEN name = 'story-ideas' AND $2 THEN 0 ELSE 1 END, name ASC LIMIT 1",
          [worldId, Boolean(is_idea_proposal)]
        );
        targetChannelId = ch.rows[0].channel_id;
      }

      const ins = await client.query(
        `INSERT INTO convo_message
         (channel_id, world_id, sender_avatar_id, sender_god_id, sender_display_name, sender_role_badge,
          is_idea_proposal, idea_status, body, is_announcement, is_pinned, media_url, media_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $11, $12)
         RETURNING message_id, channel_id, world_id, sender_avatar_id, sender_display_name, sender_role_badge,
                   is_idea_proposal, idea_status, body, is_pinned, is_announcement, media_url, media_type, created_at`,
        [
          targetChannelId,
          worldId,
          actor.avatarId,
          req.god.god_id,
          actor.displayName,
          actor.roleBadge,
          Boolean(is_idea_proposal),
          is_idea_proposal ? "PROPOSED" : null,
          String(body || "").trim(),
          allowAnnouncement,
          String(media_url || "").trim(),
          String(media_type || "").toUpperCase().slice(0, 16)
        ]
      );
      return { ...ins.rows[0], is_mine: true };
    });

    return res.status(201).json({ message_item: msg });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to send Convo message." });
  }
});

// PATCH /api/worlds/:worldId/convo/:messageId/idea — Approve, reject, request revision, or convert idea into Tale
router.patch("/:worldId/convo/:messageId/idea", requireAuth, async (req, res) => {
  try {
    const { worldId, messageId } = req.params;
    const { idea_status, tale_title } = req.body;
    const valid = ["APPROVED", "REJECTED", "REVISION_REQUESTED", "CONVERTED_TO_TALE"];
    if (!valid.includes(idea_status)) {
      return res.status(400).json({ error: `idea_status must be one of: ${valid.join(", ")}` });
    }

    const outcome = await withTransaction(async (client) => {
      const actor = await resolveWorldActor(client, worldId, req.god.god_id, null, true);
      if (!actor.isCreator && !actor.canPublishCanon && !actor.isModerator) {
        const err = new Error("Only the World Creator or authorized Moderators can review Story Ideas.");
        err.status = 403;
        throw err;
      }

      const mRes = await client.query(
        "SELECT * FROM convo_message WHERE message_id = $1 AND world_id = $2 AND is_idea_proposal = TRUE FOR UPDATE",
        [messageId, worldId]
      );
      if (mRes.rows.length === 0) {
        const err = new Error("Story Idea message not found.");
        err.status = 404;
        throw err;
      }
      const msgRow = mRes.rows[0];

      await client.query("UPDATE convo_message SET idea_status = $1 WHERE message_id = $2", [idea_status, messageId]);

      let convertedTale = null;
      if (idea_status === "CONVERTED_TO_TALE") {
        const title = (tale_title && tale_title.trim()) || `Contribution: ${msgRow.body.slice(0, 60)}`;
        const tRes = await client.query(
          `INSERT INTO tale (world_id, author_avatar_id, author_god_id, author_is_creator, title, summary, canon_status)
           VALUES ($1, $2, $3, $4, $5, $6, 'CONTRIBUTION')
           RETURNING tale_id, world_id, author_avatar_id, title, summary, canon_status, created_at`,
          [worldId, msgRow.sender_avatar_id, msgRow.sender_god_id, msgRow.sender_avatar_id === null, title, `Converted from Convo idea by ${msgRow.sender_display_name}`]
        );
        convertedTale = tRes.rows[0];
        await client.query(
          `INSERT INTO tale_chapter (tale_id, chapter_number, title, content, canon_status, version_number)
           VALUES ($1, 1, 'Chapter 1: Proposed Scenario', $2, 'CONTRIBUTION', 1)`,
          [convertedTale.tale_id, msgRow.body]
        );
      }

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'STORY_IDEA', $2, $3)`,
        [msgRow.sender_god_id, `Story Idea ${idea_status}`, `Your scenario idea was marked as ${idea_status}.`]
      );

      return { idea_status, converted_tale: convertedTale };
    });

    return res.json(outcome);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to review Story Idea." });
  }
});

// PATCH /api/worlds/:worldId/convo/:messageId/pin — Toggle pin/announcement (Creator/Mod only)
router.patch("/:worldId/convo/:messageId/pin", requireAuth, async (req, res) => {
  try {
    const { worldId, messageId } = req.params;
    const actor = await resolveWorldActor(pool, worldId, req.god.god_id, null, true);
    if (!actor.isCreator && !actor.isModerator) {
      return res.status(403).json({ error: "Only the World Creator or Moderators can pin messages." });
    }
    const isPinned = req.body?.is_pinned !== undefined ? Boolean(req.body.is_pinned) : true;
    const isAnnouncement = req.body?.is_announcement !== undefined ? Boolean(req.body.is_announcement) : isPinned;
    const upd = await pool.query(
      `UPDATE convo_message SET is_pinned = $1, is_announcement = $2
       WHERE message_id = $3 AND world_id = $4
       RETURNING message_id, is_pinned, is_announcement`,
      [isPinned, isAnnouncement, messageId, worldId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Message not found." });
    return res.json({ message_item: upd.rows[0] });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to pin message." });
  }
});

// DELETE /api/worlds/:worldId/convo/:messageId — Delete message (author, Creator, or Mod)
router.delete("/:worldId/convo/:messageId", requireAuth, async (req, res) => {
  try {
    const { worldId, messageId } = req.params;
    const actor = await resolveWorldActor(pool, worldId, req.god.god_id, null, true);
    const mRes = await pool.query("SELECT sender_god_id FROM convo_message WHERE message_id = $1 AND world_id = $2", [messageId, worldId]);
    if (mRes.rows.length === 0) return res.status(404).json({ error: "Message not found." });
    const isAuthor = mRes.rows[0].sender_god_id === req.god.god_id;
    if (!isAuthor && !actor.isCreator && !actor.isModerator) {
      return res.status(403).json({ error: "Permission denied to delete this message." });
    }
    await pool.query("DELETE FROM convo_message WHERE message_id = $1 AND world_id = $2", [messageId, worldId]);
    return res.json({ message: "Message removed." });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to delete message." });
  }
});

// PATCH /api/worlds/:worldId/tales/:taleId/pin — Toggle pinned Tale (Creator/Mod only)
router.patch("/:worldId/tales/:taleId/pin", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId } = req.params;
    const actor = await resolveWorldActor(pool, worldId, req.god.god_id, null, true);
    if (!actor.isCreator && !actor.isModerator) {
      return res.status(403).json({ error: "Only the World Creator or Moderators can pin Tales." });
    }
    const isPinned = req.body?.is_pinned !== undefined ? Boolean(req.body.is_pinned) : true;
    const upd = await pool.query(
      "UPDATE tale SET is_pinned = $1, updated_at = NOW() WHERE tale_id = $2 AND world_id = $3 RETURNING tale_id, is_pinned",
      [isPinned, taleId, worldId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Tale not found." });
    return res.json({ tale: upd.rows[0] });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to pin Tale." });
  }
});

// DELETE /api/worlds/:worldId/tales/:taleId — Delete Tale (author, Creator, or Mod)
router.delete("/:worldId/tales/:taleId", requireAuth, async (req, res) => {
  try {
    const { worldId, taleId } = req.params;
    const actor = await resolveWorldActor(pool, worldId, req.god.god_id, null, true);
    const tRes = await pool.query("SELECT author_god_id FROM tale WHERE tale_id = $1 AND world_id = $2", [taleId, worldId]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: "Tale not found." });
    const isAuthor = tRes.rows[0].author_god_id === req.god.god_id;
    if (!isAuthor && !actor.isCreator && !actor.isModerator) {
      return res.status(403).json({ error: "Permission denied to delete this Tale." });
    }
    await pool.query("DELETE FROM tale WHERE tale_id = $1 AND world_id = $2", [taleId, worldId]);
    return res.json({ message: "Tale removed." });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to delete Tale." });
  }
});

// DELETE /api/worlds/:worldId/media/:mediaId — Delete Media (uploader, Creator, or Mod)
router.delete("/:worldId/media/:mediaId", requireAuth, async (req, res) => {
  try {
    const { worldId, mediaId } = req.params;
    const actor = await resolveWorldActor(pool, worldId, req.god.god_id, null, true);
    const mRes = await pool.query("SELECT uploader_god_id FROM media WHERE media_id = $1 AND world_id = $2", [mediaId, worldId]);
    if (mRes.rows.length === 0) return res.status(404).json({ error: "Media not found." });
    const isUploader = mRes.rows[0].uploader_god_id === req.god.god_id;
    if (!isUploader && !actor.isCreator && !actor.isModerator) {
      return res.status(403).json({ error: "Permission denied to delete this Media item." });
    }
    await pool.query("DELETE FROM media WHERE media_id = $1 AND world_id = $2", [mediaId, worldId]);
    return res.json({ message: "Media removed." });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to delete Media." });
  }
});

module.exports = router;
