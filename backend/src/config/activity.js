const { pool } = require("./db");

async function logActivity(
  {
    actorGodId,
    category,
    actionType,
    targetType = "",
    targetId = "",
    targetOwnerGodId = null,
    title = "",
    summary = "",
    metadata = {}
  },
  client = pool
) {
  if (!actorGodId || !category || !actionType) return;
  try {
    await client.query(
      `INSERT INTO user_activity
       (actor_god_id, category, action_type, target_type, target_id, target_owner_god_id, title, summary, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        actorGodId,
        String(category).toUpperCase().slice(0, 32),
        String(actionType).toUpperCase().slice(0, 48),
        String(targetType || "").toUpperCase().slice(0, 32),
        String(targetId || "").slice(0, 80),
        targetOwnerGodId || null,
        String(title || "").slice(0, 200),
        String(summary || "").slice(0, 500),
        JSON.stringify(metadata || {})
      ]
    );
  } catch (err) {
    console.warn("[activity] logActivity skipped:", err?.message || err);
  }
}

async function logLiveInteraction(
  {
    streamId,
    hostGodId,
    actorGodId,
    interactionType,
    giftType = null,
    dpSpent = 0,
    body = "",
    metadata = {}
  },
  client = pool
) {
  if (!streamId || !hostGodId || !actorGodId || !interactionType) return;
  try {
    await client.query(
      `INSERT INTO live_interaction_log
       (stream_id, host_god_id, actor_god_id, interaction_type, gift_type, dp_spent, body, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        streamId,
        hostGodId,
        actorGodId,
        String(interactionType).toUpperCase().slice(0, 24),
        giftType ? String(giftType).slice(0, 40) : null,
        Number(dpSpent || 0),
        String(body || "").slice(0, 500),
        JSON.stringify(metadata || {})
      ]
    );
  } catch (err) {
    console.warn("[activity] logLiveInteraction skipped:", err?.message || err);
  }
}

module.exports = { logActivity, logLiveInteraction };
