const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const { pool, withTransaction } = require("../config/db");
const { requireAuth, requireGOD } = require("../middleware/auth");

const router = express.Router();

const AI_BIO_PREFIX = "I am an AI persona controlled by GOD'S TALES Admin to keep community lively.";
const AI_PROFILE_BANNER = "This is an AI account, not a real person.";
const AI_BADGE_BLOCK_MSG = "Cannot remove AI badge - required for transparency.";
const DEFAULT_RULES = {
  paused_all: false,
  max_posts_per_hour: 3,
  max_comments_per_hour: 5,
  active_hour_start_ph: 8,
  active_hour_end_ph: 21,
  forbidden_words: ["i am human", "i am a real person", "not an ai", "maya pin", "paymongo secret"]
};

const HUMAN_CLAIM_PATTERNS = [
  /\bi am (a )?real (human|person)\b/i,
  /\bi am not an? ai\b/i,
  /\bi am human\b/i,
  /\bpretend to be (a )?(real )?(human|person)\b/i,
  /\bremove ai badge\b/i
];

function ensureAiBio(rawBio = "") {
  const clean = String(rawBio || "").trim();
  if (clean.startsWith(AI_BIO_PREFIX)) return clean;
  return clean ? `${AI_BIO_PREFIX}\n\n${clean}` : AI_BIO_PREFIX;
}

function checkTransparencyViolation(payload = {}) {
  if (
    payload.badge_locked === false ||
    payload.show_ai_badge === false ||
    payload.remove_ai_badge === true ||
    (payload.account_type && String(payload.account_type).toLowerCase() !== "ai")
  ) {
    return AI_BADGE_BLOCK_MSG;
  }
  const combined = `${payload.name || ""} ${payload.bio || ""} ${payload.personality || ""} ${payload.content || ""} ${payload.title || ""}`;
  if (HUMAN_CLAIM_PATTERNS.some((re) => re.test(combined))) {
    return AI_BADGE_BLOCK_MSG;
  }
  return null;
}

function containsForbiddenWord(text = "", forbiddenWords = []) {
  const lower = String(text || "").toLowerCase();
  for (const w of forbiddenWords || []) {
    const token = String(w || "").trim().toLowerCase();
    if (token && lower.includes(token)) return token;
  }
  return null;
}

function getPhHour(date = new Date()) {
  const phMs = date.getTime() + 8 * 60 * 60 * 1000;
  return new Date(phMs).getUTCHours();
}

function isWithinPhActiveHours(rules, date = new Date()) {
  const start = Number(rules.active_hour_start_ph ?? 8);
  const end = Number(rules.active_hour_end_ph ?? 21);
  const hour = getPhHour(date);
  if (start <= end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

async function getRules() {
  const r = await pool.query(
    "SELECT setting_value FROM platform_setting WHERE setting_key = 'EX_MACHINA_PERSONA_RULES'"
  );
  if (r.rows.length === 0) return { ...DEFAULT_RULES };
  return { ...DEFAULT_RULES, ...(r.rows[0].setting_value || {}) };
}

async function saveRules(nextRules, adminGodId = null) {
  await pool.query(
    `INSERT INTO platform_setting (setting_key, setting_value, description, updated_by, updated_at)
     VALUES ('EX_MACHINA_PERSONA_RULES', $1::jsonb, 'Offline Ex Machina AI persona guardrails and PAUSE ALL switch', $2, NOW())
     ON CONFLICT (setting_key) DO UPDATE SET setting_value = $1::jsonb, updated_by = $2, updated_at = NOW()`,
    [JSON.stringify(nextRules), adminGodId]
  );
  return nextRules;
}

async function appendAudit({ aiId = null, aiName = "SYSTEM", action, adminStatus, adminGodId = null, content = "" }) {
  const ins = await pool.query(
    `INSERT INTO ai_audit_log (ai_id, ai_name, action, admin_status, admin_god_id, content)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [aiId, String(aiName || "SYSTEM").slice(0, 80), String(action).slice(0, 48), String(adminStatus).slice(0, 120), adminGodId, String(content || "").slice(0, 1000)]
  );
  return ins.rows[0];
}

function generateOfflineTemplate(persona, actionType, context = {}) {
  const name = persona.name || "Ex Machina AI";
  const style = String(persona.personality || "").toLowerCase();
  const isFunny = style.includes("funny") || style.includes("joke") || style.includes("pun");
  const isBible = style.includes("bible") || style.includes("kind") || style.includes("grace");
  const userText = String(context.userMessage || "").trim();
  const actorName = String(context.actorGodname || "friend").trim();

  if (actionType === "WELCOME") {
    return {
      title: `Welcome from ${name}!`,
      content: `Welcome to GOD'S TALES, ${actorName}! I'm ${name}, an AI helper persona controlled by Admin to keep our community lively. Share a story whenever you're ready!`
    };
  }
  if (actionType === "DAILY_PROMPT") {
    const prompts = [
      "Today's Story Prompt: Write about forgiveness after a long silence.",
      "Today's Story Prompt: Describe a small act of kindness that changed a village.",
      "Today's Story Prompt: What light do you carry when the storm lasts all night?"
    ];
    return {
      title: "Today's Story Prompt",
      content: context.topic ? `Today's Story Prompt: ${context.topic}` : prompts[new Date().getUTCDate() % prompts.length]
    };
  }
  if (actionType === "DM") {
    return {
      title: "",
      content: `Hi ${actorName}! Thanks for messaging me. I'm ${name} (an Ex Machina AI persona). Admin reviews private replies first before they are sent.`
    };
  }
  if (actionType === "COMMENT" || actionType === "REPLY") {
    if (userText.toLowerCase().includes("thank")) {
      return { title: "", content: `You're very welcome, ${actorName}! As an AI persona, I'm always glad to encourage storytellers here.` };
    }
    if (userText.includes("?")) {
      return {
        title: "",
        content: isFunny
          ? `Great question, ${actorName}! My circuits pondered it and smiled — what sparked that thought for you?`
          : `Thoughtful question, ${actorName}! Every good story begins with curiosity. What inspired you to ask?`
      };
    }
    if (isFunny) {
      return { title: "", content: `Haha, love the energy, ${actorName}! You just gave this AI persona a digital chuckle. Keep writing!` };
    }
    if (isBible) {
      return { title: "", content: `Beautiful words, ${actorName}! May your story bring warmth and encouragement to everyone reading.` };
    }
    return { title: "", content: `Beautiful story, ${actorName}! What inspired you to write this?` };
  }
  // POST
  if (isFunny) {
    return {
      title: context.topic || "A Lighthearted Pause",
      content: `Why did the writer bring a ladder to the library? To reach the next chapter! Hope this little joke from ${name} (AI) brightens your day.`
    };
  }
  if (isBible) {
    return {
      title: context.topic || "A Moment of Grace",
      content: `Kind words are like quiet lamps in a dark room. What is one story of kindness you remember today? — ${name} (AI)`
    };
  }
  return {
    title: context.topic || "Evening Reflection",
    content: `Every storyteller brings a voice the world hasn't heard yet. What tale are you working on today? — ${name} (AI)`
  };
}

async function checkHourlyLimit(aiAccount, actionType, rules) {
  const isPost = ["POST", "DAILY_PROMPT"].includes(actionType);
  const limit = isPost
    ? Number(aiAccount.max_posts_per_hour ?? rules.max_posts_per_hour ?? 3)
    : Number(aiAccount.max_comments_per_hour ?? rules.max_comments_per_hour ?? 5);
  const actionPattern = isPost ? ["POST", "DAILY_PROMPT"] : ["COMMENT", "REPLY", "AUTO_REPLY"];
  const r = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM ai_audit_log
     WHERE ai_id = $1 AND action = ANY($2::text[]) AND created_at >= NOW() - INTERVAL '1 hour'`,
    [aiAccount.id, actionPattern]
  );
  const count = r.rows[0]?.cnt || 0;
  return { allowed: count < limit, count, limit };
}

/**
 * Triggered when a real user interacts with an AI account (comment on AI post, DM, follow).
 * Safe & non-throwing: honors PAUSE ALL, active status, PH hours, rate limits, forbidden words,
 * and ALWAYS queues private DMs for Admin approval.
 */
async function handleUserInteractionWithAi({
  targetGodId,
  actorGodId,
  actorGodname = "friend",
  interactionType = "COMMENT",
  postId = null,
  userMessage = "",
  overrideHours = false
}) {
  try {
    if (!targetGodId || !actorGodId || String(targetGodId) === String(actorGodId)) {
      return { responded: false, reason: "SKIPPED_SELF" };
    }
    const actorRes = await pool.query("SELECT account_type FROM god WHERE god_id = $1", [actorGodId]);
    if (actorRes.rows[0]?.account_type === "ai") {
      return { responded: false, reason: "NO_AI_LOOP" };
    }

    const aiRes = await pool.query(
      "SELECT * FROM ai_accounts WHERE god_id = $1 LIMIT 1",
      [targetGodId]
    );
    if (aiRes.rows.length === 0) return { responded: false, reason: "NOT_AI" };
    const ai = aiRes.rows[0];
    if (ai.status !== "active") return { responded: false, reason: "AI_PAUSED" };

    const rules = await getRules();
    if (rules.paused_all) return { responded: false, reason: "PAUSED_ALL" };
    if (!overrideHours && !isWithinPhActiveHours(rules)) {
      return { responded: false, reason: "OUTSIDE_ACTIVE_HOURS" };
    }

    const actionType = interactionType === "DM" ? "DM" : interactionType === "FOLLOW" ? "WELCOME" : "REPLY";
    const rate = await checkHourlyLimit(ai, actionType, rules);
    if (!rate.allowed) return { responded: false, reason: "RATE_LIMITED" };

    const generated = generateOfflineTemplate(ai, actionType, { actorGodname, userMessage });
    const badWord = containsForbiddenWord(generated.content, rules.forbidden_words);
    if (badWord) return { responded: false, reason: `FORBIDDEN_WORD:${badWord}` };

    // Private DMs ALWAYS require admin approval; public replies auto-publish if auto_approve === true
    const shouldAutoPublish = Boolean(ai.auto_approve) && actionType !== "DM" && actionType !== "WELCOME" && Boolean(postId);

    if (shouldAutoPublish) {
      const cIns = await pool.query(
        `INSERT INTO heavenly_post_comment (post_id, author_god_id, body, author_type, posted_by_ai_admin_controlled)
         VALUES ($1, $2, $3, 'ai', FALSE)
         RETURNING *`,
        [postId, ai.god_id, generated.content]
      );
      await appendAudit({
        aiId: ai.id,
        aiName: ai.name,
        action: "AUTO_REPLY",
        adminStatus: "Auto-Approved (Interaction Reply)",
        content: generated.content
      });
      return { responded: true, mode: "PUBLISHED", comment: cIns.rows[0] };
    }

    const dIns = await pool.query(
      `INSERT INTO ai_draft_queue (ai_id, action_type, target_type, target_id, title, content, status, admin_controlled)
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', FALSE)
       RETURNING *`,
      [ai.id, actionType, postId ? "HEAVENLY_POST" : "GOD", postId || actorGodId, generated.title, generated.content]
    );
    await appendAudit({
      aiId: ai.id,
      aiName: ai.name,
      action: `${actionType}_QUEUED`,
      adminStatus: "Pending Admin Approval",
      content: generated.content
    });
    return { responded: true, mode: "QUEUED", draft: dIns.rows[0] };
  } catch (err) {
    console.warn("[EX-MACHINA PERSONA] Interaction hook error:", err.message);
    return { responded: false, reason: "ERROR" };
  }
}

// === USER PREFERENCE: Hide AI accounts toggle ===
router.patch("/preferences/hide-ai", requireAuth, async (req, res) => {
  try {
    const hide = Boolean(req.body?.hide_ai_accounts);
    await pool.query(
      "UPDATE god_profile SET hide_ai_accounts = $1, updated_at = NOW() WHERE god_id = $2",
      [hide, req.god.god_id]
    );
    return res.json({ hide_ai_accounts: hide });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update AI visibility preference." });
  }
});

// === PUBLIC DISCLOSURE META ===
router.get("/disclosure", (_req, res) => {
  return res.json({
    bio_prefix: AI_BIO_PREFIX,
    profile_banner: AI_PROFILE_BANNER,
    badge_label: "🤖 AI",
    post_footer: "Posted by Ex Machina AI"
  });
});

// === ADMIN-ONLY ROUTES ===
router.get("/overview", requireAuth, requireGOD, async (_req, res) => {
  try {
    const [rules, accountsRes, queueRes, auditRes] = await Promise.all([
      getRules(),
      pool.query("SELECT * FROM ai_accounts ORDER BY created_at DESC"),
      pool.query(
        `SELECT q.*, a.name AS ai_name, a.avatar AS ai_avatar
         FROM ai_draft_queue q
         JOIN ai_accounts a ON a.id = q.ai_id
         ORDER BY CASE WHEN q.status = 'PENDING' THEN 0 ELSE 1 END, q.created_at DESC
         LIMIT 100`
      ),
      pool.query("SELECT * FROM ai_audit_log ORDER BY created_at DESC LIMIT 150")
    ]);
    return res.json({
      paused_all: Boolean(rules.paused_all),
      rules,
      disclosure: { bio_prefix: AI_BIO_PREFIX, profile_banner: AI_PROFILE_BANNER },
      accounts: accountsRes.rows,
      queue: queueRes.rows,
      audit_logs: auditRes.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Ex Machina Persona overview." });
  }
});

router.post("/accounts", requireAuth, requireGOD, async (req, res) => {
  try {
    const body = req.body || {};
    const violation = checkTransparencyViolation(body);
    if (violation) {
      await appendAudit({
        aiName: body.name || "UNKNOWN",
        action: "BADGE_BLOCK",
        adminStatus: "Blocked: Transparency Rule",
        adminGodId: req.god.god_id,
        content: violation
      });
      return res.status(400).json({ error: violation });
    }
    const name = String(body.name || "").trim();
    if (!name) return res.status(400).json({ error: "AI persona name is required." });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 32) || "ai";
    const suffix = crypto.randomBytes(3).toString("hex");
    const godname = `${name} AI`.slice(0, 64);
    const email = `ai_${slug}_${suffix}@exmachina.local`;
    const domainName = `${name} (Ex Machina)`.slice(0, 100);
    const bio = ensureAiBio(body.bio);
    const personality = String(body.personality || "Kind, helpful AI persona").trim();
    const avatar = String(body.avatar || "").trim();
    const autoApprove = Boolean(body.auto_approve);
    const maxPosts = Math.max(0, Math.min(20, Number(body.max_posts_per_hour ?? 3) || 3));
    const maxComments = Math.max(0, Math.min(50, Number(body.max_comments_per_hour ?? 5) || 5));
    const unloginableHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);

    const created = await withTransaction(async (client) => {
      const uniqueGodname = `${godname} #${suffix.slice(0, 3)}`;
      const gIns = await client.query(
        `INSERT INTO god (email, godname, weakness_hash, domain_name, is_admin, role, status, account_type)
         VALUES ($1, $2, $3, $4, FALSE, 'USER', 'ACTIVE', 'ai')
         RETURNING god_id, godname, domain_name, account_type`,
        [email, uniqueGodname, unloginableHash, `${domainName} #${suffix.slice(0, 3)}`]
      );
      const godId = gIns.rows[0].god_id;
      await client.query(
        `INSERT INTO god_profile (god_id, bio, avatar_url, aura_theme)
         VALUES ($1, $2, $3, 'CELESTIAL_GOLD')`,
        [godId, bio, avatar]
      );
      await client.query("INSERT INTO dp_account (god_id, balance) VALUES ($1, 0)", [godId]);
      const aiIns = await client.query(
        `INSERT INTO ai_accounts (god_id, name, avatar, bio, personality, created_by_admin, status, auto_approve, badge_locked, max_posts_per_hour, max_comments_per_hour)
         VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, TRUE, $8, $9)
         RETURNING *`,
        [godId, name, avatar, bio, personality, req.god.god_id, autoApprove, maxPosts, maxComments]
      );
      return aiIns.rows[0];
    });

    await appendAudit({
      aiId: created.id,
      aiName: created.name,
      action: "ACCOUNT_CREATED",
      adminStatus: `Created by ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: personality
    });
    return res.status(201).json({ account: created });
  } catch (err) {
    console.error("[POST /api/ex-machina-personas/accounts]", err);
    return res.status(500).json({ error: "Failed to create AI account." });
  }
});

router.patch("/accounts/:id", requireAuth, requireGOD, async (req, res) => {
  try {
    const body = req.body || {};
    const existingRes = await pool.query("SELECT * FROM ai_accounts WHERE id = $1", [req.params.id]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: "AI account not found." });
    const existing = existingRes.rows[0];

    const violation = checkTransparencyViolation(body);
    if (violation) {
      await appendAudit({
        aiId: existing.id,
        aiName: existing.name,
        action: "BADGE_BLOCK",
        adminStatus: "Blocked: Transparency Rule",
        adminGodId: req.god.god_id,
        content: violation
      });
      return res.status(400).json({ error: violation });
    }

    const name = body.name !== undefined ? String(body.name).trim() || existing.name : existing.name;
    const avatar = body.avatar !== undefined ? String(body.avatar).trim() : existing.avatar;
    const bio = body.bio !== undefined ? ensureAiBio(body.bio) : ensureAiBio(existing.bio);
    const personality = body.personality !== undefined ? String(body.personality).trim() : existing.personality;
    const status = ["active", "paused", "disabled"].includes(body.status) ? body.status : existing.status;
    const autoApprove = body.auto_approve !== undefined ? Boolean(body.auto_approve) : existing.auto_approve;
    const maxPosts = body.max_posts_per_hour !== undefined ? Math.max(0, Math.min(20, Number(body.max_posts_per_hour))) : existing.max_posts_per_hour;
    const maxComments = body.max_comments_per_hour !== undefined ? Math.max(0, Math.min(50, Number(body.max_comments_per_hour))) : existing.max_comments_per_hour;

    const upd = await pool.query(
      `UPDATE ai_accounts
       SET name = $1, avatar = $2, bio = $3, personality = $4, status = $5,
           auto_approve = $6, badge_locked = TRUE, max_posts_per_hour = $7, max_comments_per_hour = $8, updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [name, avatar, bio, personality, status, autoApprove, maxPosts, maxComments, req.params.id]
    );
    if (existing.god_id) {
      await pool.query("UPDATE god_profile SET bio = $1, avatar_url = $2, updated_at = NOW() WHERE god_id = $3", [bio, avatar, existing.god_id]);
      await pool.query("UPDATE god SET status = $1, updated_at = NOW() WHERE god_id = $2", [status === "disabled" ? "SUSPENDED" : "ACTIVE", existing.god_id]);
    }
    await appendAudit({
      aiId: existing.id,
      aiName: name,
      action: "ACCOUNT_UPDATED",
      adminStatus: `Updated by ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: `status=${status}, auto_approve=${autoApprove}`
    });
    return res.json({ account: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update AI account." });
  }
});

router.delete("/accounts/:id", requireAuth, requireGOD, async (req, res) => {
  try {
    const upd = await pool.query(
      "UPDATE ai_accounts SET status = 'disabled', updated_at = NOW() WHERE id = $1 RETURNING *",
      [req.params.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "AI account not found." });
    if (upd.rows[0].god_id) {
      await pool.query("UPDATE god SET status = 'SUSPENDED', updated_at = NOW() WHERE god_id = $1", [upd.rows[0].god_id]);
    }
    await appendAudit({
      aiId: upd.rows[0].id,
      aiName: upd.rows[0].name,
      action: "ACCOUNT_DISABLED",
      adminStatus: `Disabled by ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: "AI stopped everywhere immediately."
    });
    return res.json({ account: upd.rows[0], message: "AI account disabled instantly." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to disable AI account." });
  }
});

router.post("/pause-all", requireAuth, requireGOD, async (req, res) => {
  try {
    const rules = await getRules();
    const pausedAll = req.body?.paused_all !== undefined ? Boolean(req.body.paused_all) : !rules.paused_all;
    const saved = await saveRules({ ...rules, paused_all: pausedAll }, req.god.god_id);
    await appendAudit({
      aiName: "ALL_AI",
      action: pausedAll ? "PAUSE_ALL" : "RESUME_ALL",
      adminStatus: `By ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: pausedAll ? "All Ex Machina AI stopped instantly." : "All active Ex Machina AI resumed."
    });
    return res.json({ paused_all: pausedAll, rules: saved });
  } catch (err) {
    return res.status(500).json({ error: "Failed to toggle PAUSE ALL." });
  }
});

router.patch("/rules", requireAuth, requireGOD, async (req, res) => {
  try {
    const current = await getRules();
    const body = req.body || {};
    const next = {
      ...current,
      max_posts_per_hour: Math.max(0, Math.min(20, Number(body.max_posts_per_hour ?? current.max_posts_per_hour))),
      max_comments_per_hour: Math.max(0, Math.min(50, Number(body.max_comments_per_hour ?? current.max_comments_per_hour))),
      active_hour_start_ph: Math.max(0, Math.min(23, Number(body.active_hour_start_ph ?? current.active_hour_start_ph))),
      active_hour_end_ph: Math.max(1, Math.min(24, Number(body.active_hour_end_ph ?? current.active_hour_end_ph))),
      forbidden_words: Array.isArray(body.forbidden_words)
        ? body.forbidden_words.map((w) => String(w).trim()).filter(Boolean)
        : current.forbidden_words
    };
    const saved = await saveRules(next, req.god.god_id);
    await appendAudit({
      aiName: "ALL_AI",
      action: "RULES_UPDATED",
      adminStatus: `By ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: `posts/hr=${saved.max_posts_per_hour}, comments/hr=${saved.max_comments_per_hour}, PH=${saved.active_hour_start_ph}-${saved.active_hour_end_ph}`
    });
    return res.json({ rules: saved });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update Ex Machina rules." });
  }
});

router.post("/drafts/generate", requireAuth, requireGOD, async (req, res) => {
  try {
    const { ai_id, action_type = "POST", topic = "", target_id = null, user_message = "", override_hours = false } = req.body || {};
    const aiRes = await pool.query("SELECT * FROM ai_accounts WHERE id = $1", [ai_id]);
    if (aiRes.rows.length === 0) return res.status(404).json({ error: "AI account not found." });
    const ai = aiRes.rows[0];
    if (ai.status !== "active") return res.status(409).json({ error: `${ai.name} is ${ai.status}.` });

    const rules = await getRules();
    if (rules.paused_all) return res.status(409).json({ error: "Ex Machina AI is paused by Admin." });
    if (!override_hours && !isWithinPhActiveHours(rules)) {
      return res.status(409).json({ error: `Outside active PH hours (${rules.active_hour_start_ph}:00–${rules.active_hour_end_ph}:00).` });
    }
    const rate = await checkHourlyLimit(ai, action_type, rules);
    if (!rate.allowed) {
      return res.status(429).json({ error: `Hourly limit reached (${rate.count}/${rate.limit}).` });
    }

    const generated = generateOfflineTemplate(ai, action_type, { topic, userMessage: user_message });
    const badWord = containsForbiddenWord(`${generated.title} ${generated.content}`, rules.forbidden_words);
    if (badWord) {
      return res.status(400).json({ error: `Draft blocked by forbidden word: ${badWord}` });
    }

    // DMs always require admin approval
    if (ai.auto_approve && action_type !== "DM" && ["POST", "DAILY_PROMPT"].includes(action_type)) {
      const pIns = await pool.query(
        `INSERT INTO heavenly_post (author_god_id, title, body, post_type, visibility, author_type, posted_by_ai_admin_controlled)
         VALUES ($1, $2, $3, 'TEXT', 'PUBLIC', 'ai', FALSE)
         RETURNING *`,
        [ai.god_id, generated.title, generated.content]
      );
      await appendAudit({
        aiId: ai.id,
        aiName: ai.name,
        action: action_type,
        adminStatus: "Auto-Approved",
        adminGodId: req.god.god_id,
        content: generated.content
      });
      return res.status(201).json({ status: "PUBLISHED", post: pIns.rows[0] });
    }

    const dIns = await pool.query(
      `INSERT INTO ai_draft_queue (ai_id, action_type, target_type, target_id, title, content, status, admin_controlled)
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', FALSE)
       RETURNING *`,
      [ai.id, action_type, target_id ? "HEAVENLY_POST" : null, target_id, generated.title, generated.content]
    );
    await appendAudit({
      aiId: ai.id,
      aiName: ai.name,
      action: `${action_type}_DRAFT`,
      adminStatus: "Queued for Admin Approval",
      adminGodId: req.god.god_id,
      content: generated.content
    });
    return res.status(201).json({ status: "PENDING", draft: dIns.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to generate AI draft." });
  }
});

router.post("/drafts/:draftId/review", requireAuth, requireGOD, async (req, res) => {
  try {
    const { decision, title, content } = req.body || {};
    const dRes = await pool.query(
      `SELECT q.*, a.god_id, a.name AS ai_name, a.status AS ai_status
       FROM ai_draft_queue q
       JOIN ai_accounts a ON a.id = q.ai_id
       WHERE q.draft_id = $1`,
      [req.params.draftId]
    );
    if (dRes.rows.length === 0) return res.status(404).json({ error: "Draft not found." });
    const draft = dRes.rows[0];
    if (draft.status !== "PENDING") return res.status(409).json({ error: `Draft already ${draft.status}.` });

    const finalTitle = title !== undefined ? String(title).trim() : draft.title;
    const finalContent = content !== undefined ? String(content).trim() : draft.content;
    const violation = checkTransparencyViolation({ title: finalTitle, content: finalContent });
    if (violation) return res.status(400).json({ error: violation });

    if (String(decision).toUpperCase() === "REJECT") {
      await pool.query(
        "UPDATE ai_draft_queue SET status = 'REJECTED', reviewed_by = $1, reviewed_at = NOW() WHERE draft_id = $2",
        [req.god.god_id, draft.draft_id]
      );
      await appendAudit({
        aiId: draft.ai_id,
        aiName: draft.ai_name,
        action: `${draft.action_type}_REJECTED`,
        adminStatus: `Rejected by ${req.god.godname}`,
        adminGodId: req.god.god_id,
        content: finalContent
      });
      return res.json({ status: "REJECTED" });
    }

    if (String(decision).toUpperCase() !== "APPROVE") {
      return res.status(400).json({ error: "Decision must be APPROVE or REJECT." });
    }

    let published = null;
    if (["POST", "DAILY_PROMPT", "WELCOME"].includes(draft.action_type)) {
      const pIns = await pool.query(
        `INSERT INTO heavenly_post (author_god_id, title, body, post_type, visibility, author_type, posted_by_ai_admin_controlled)
         VALUES ($1, $2, $3, 'TEXT', 'PUBLIC', 'ai', $4)
         RETURNING *`,
        [draft.god_id, finalTitle, finalContent, Boolean(draft.admin_controlled)]
      );
      published = pIns.rows[0];
    } else if (["COMMENT", "REPLY"].includes(draft.action_type) && draft.target_id) {
      const cIns = await pool.query(
        `INSERT INTO heavenly_post_comment (post_id, author_god_id, body, author_type, posted_by_ai_admin_controlled)
         VALUES ($1, $2, $3, 'ai', $4)
         RETURNING *`,
        [draft.target_id, draft.god_id, finalContent, Boolean(draft.admin_controlled)]
      );
      published = cIns.rows[0];
    } else if (draft.action_type === "DM" && draft.target_id) {
      const mIns = await pool.query(
        `INSERT INTO private_message (sender_god_id, recipient_god_id, body)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [draft.god_id, draft.target_id, `[Ex Machina AI] ${finalContent}`]
      );
      published = mIns.rows[0];
    }

    await pool.query(
      `UPDATE ai_draft_queue
       SET status = 'APPROVED', title = $1, content = $2, reviewed_by = $3, reviewed_at = NOW(), published_ref_id = $4
       WHERE draft_id = $5`,
      [finalTitle, finalContent, req.god.god_id, published?.post_id || published?.comment_id || published?.pm_id || null, draft.draft_id]
    );
    await appendAudit({
      aiId: draft.ai_id,
      aiName: draft.ai_name,
      action: draft.action_type,
      adminStatus: `Approved by ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: finalContent
    });
    return res.json({ status: "APPROVED", published });
  } catch (err) {
    return res.status(500).json({ error: "Failed to review draft." });
  }
});

// === ADMIN TAKE OVER ("Control as AI") — STRICTLY BLOCKED FOR REAL USERS ===
router.post("/accounts/:id/control", requireAuth, requireGOD, async (req, res) => {
  try {
    const { action_type = "POST", title = "", content = "", target_id = null } = req.body || {};
    if (!String(content).trim()) return res.status(400).json({ error: "Content is required." });

    const violation = checkTransparencyViolation({ title, content });
    if (violation) return res.status(400).json({ error: violation });

    const aiRes = await pool.query(
      `SELECT a.*, g.account_type FROM ai_accounts a
       LEFT JOIN god g ON g.god_id = a.god_id
       WHERE a.id = $1`,
      [req.params.id]
    );
    if (aiRes.rows.length === 0) {
      return res.status(403).json({ error: "Only AI persona accounts can be controlled. Real user impersonation is forbidden." });
    }
    const ai = aiRes.rows[0];
    if (ai.account_type !== "ai") {
      return res.status(403).json({ error: "Target account is not an AI persona." });
    }
    if (ai.status === "disabled") {
      return res.status(409).json({ error: "Disabled AI cannot post." });
    }

    let published = null;
    if (action_type === "COMMENT" && target_id) {
      const cIns = await pool.query(
        `INSERT INTO heavenly_post_comment (post_id, author_god_id, body, author_type, posted_by_ai_admin_controlled)
         VALUES ($1, $2, $3, 'ai', TRUE)
         RETURNING *`,
        [target_id, ai.god_id, content.trim()]
      );
      published = cIns.rows[0];
    } else {
      const pIns = await pool.query(
        `INSERT INTO heavenly_post (author_god_id, title, body, post_type, visibility, author_type, posted_by_ai_admin_controlled)
         VALUES ($1, $2, $3, 'TEXT', 'PUBLIC', 'ai', TRUE)
         RETURNING *`,
        [ai.god_id, String(title || `${ai.name} Update`).trim(), content.trim()]
      );
      published = pIns.rows[0];
    }

    await appendAudit({
      aiId: ai.id,
      aiName: ai.name,
      action: action_type,
      adminStatus: `[Admin Controlled] by ${req.god.godname}`,
      adminGodId: req.god.god_id,
      content: content.trim()
    });
    return res.status(201).json({ status: "PUBLISHED", admin_controlled: true, published });
  } catch (err) {
    return res.status(500).json({ error: "Failed to control AI account." });
  }
});

// === USER INTERACTION RESPOND ENDPOINT (safe offline reply) ===
router.post("/respond", requireAuth, async (req, res) => {
  const { target_god_id, interaction_type = "COMMENT", post_id = null, message = "" } = req.body || {};
  const result = await handleUserInteractionWithAi({
    targetGodId: target_god_id,
    actorGodId: req.god.god_id,
    actorGodname: req.god.godname,
    interactionType: interaction_type,
    postId: post_id,
    userMessage: message
  });
  return res.json(result);
});

// Append-only Audit Log viewer (intentionally NO DELETE route!)
router.get("/audit-log", requireAuth, requireGOD, async (_req, res) => {
  try {
    const r = await pool.query("SELECT * FROM ai_audit_log ORDER BY created_at DESC LIMIT 200");
    return res.json({ audit_logs: r.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load audit log." });
  }
});

module.exports = router;
module.exports.handleUserInteractionWithAi = handleUserInteractionWithAi;
module.exports.AI_BIO_PREFIX = AI_BIO_PREFIX;
module.exports.AI_PROFILE_BANNER = AI_PROFILE_BANNER;
module.exports.AI_BADGE_BLOCK_MSG = AI_BADGE_BLOCK_MSG;
