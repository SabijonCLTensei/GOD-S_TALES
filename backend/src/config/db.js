const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const isTestEnv = process.env.NODE_ENV === "test";
if (!isTestEnv) {
  require("dotenv").config();
}

const useEmbedded = process.env.USE_EMBEDDED_DB === "true";

let embeddedInstance = null;
let embeddedReadyPromise = null;
let embeddedTxLock = Promise.resolve();

async function ensureSchemaUpgrades(executor) {
  const statements = [
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS echo_target_type VARCHAR(24) NULL",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS echo_target_id UUID NULL",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
    "ALTER TABLE notification ADD COLUMN IF NOT EXISTS target_tab VARCHAR(32) NOT NULL DEFAULT ''",
    "ALTER TABLE notification ADD COLUMN IF NOT EXISTS target_id UUID NULL",
    "CREATE TABLE IF NOT EXISTS live_stream (stream_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), host_god_id UUID NOT NULL, title VARCHAR(180) NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'LIVE', viewer_count INT NOT NULL DEFAULT 1, likes_count INT NOT NULL DEFAULT 0, stream_key VARCHAR(64) NULL, playback_mode VARCHAR(24) NOT NULL DEFAULT 'WEBRTC_WS', thumbnail_url TEXT NOT NULL DEFAULT '', started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ended_at TIMESTAMPTZ NULL)",
    "ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS stream_key VARCHAR(64) NULL",
    "ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS playback_mode VARCHAR(24) NOT NULL DEFAULT 'WEBRTC_WS'",
    "ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS thumbnail_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS carousel_urls JSONB NOT NULL DEFAULT '[]'::jsonb",
    "CREATE TABLE IF NOT EXISTS live_stream_comment (comment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), stream_id UUID NOT NULL, author_god_id UUID NOT NULL, body TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE TABLE IF NOT EXISTS live_stream_participant (participant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), stream_id UUID NOT NULL, god_id UUID NOT NULL, joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (stream_id, god_id))",
    "CREATE TABLE IF NOT EXISTS god_story (story_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NOT NULL, media_type VARCHAR(16) NOT NULL DEFAULT 'IMAGE', media_url TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '', concept_id UUID NULL, bg_gradient VARCHAR(64) NOT NULL DEFAULT 'CELESTIAL_GOLD', view_count INT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'))",
    "CREATE TABLE IF NOT EXISTS god_story_view (story_id UUID NOT NULL, viewer_god_id UUID NOT NULL, viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (story_id, viewer_god_id))",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS video_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS liked_visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS echo_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS following_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS comment_visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS activity_visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE'",
    "CREATE TABLE IF NOT EXISTS user_activity (activity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), actor_god_id UUID NOT NULL, category VARCHAR(32) NOT NULL, action_type VARCHAR(48) NOT NULL, target_type VARCHAR(32) NOT NULL DEFAULT '', target_id VARCHAR(80) NOT NULL DEFAULT '', target_owner_god_id UUID NULL, title VARCHAR(200) NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', metadata JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE TABLE IF NOT EXISTS live_interaction_log (interaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), stream_id UUID NOT NULL, host_god_id UUID NOT NULL, actor_god_id UUID NOT NULL, interaction_type VARCHAR(24) NOT NULL, gift_type VARCHAR(40) NULL, dp_spent NUMERIC(14, 2) NOT NULL DEFAULT 0.00, body TEXT NOT NULL DEFAULT '', metadata JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS category VARCHAR(32) NOT NULL DEFAULT 'CASUAL'",
    "ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS orientation VARCHAR(20) NOT NULL DEFAULT 'RESPONSIVE'",
    "ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS controls_hint TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS version VARCHAR(24) NOT NULL DEFAULT '1.0.0'",
    "ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS thumbnail_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE paas_game ADD COLUMN IF NOT EXISTS manifest JSONB NOT NULL DEFAULT '{}'::jsonb",
    "CREATE TABLE IF NOT EXISTS paas_game_session (session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), game_id UUID NOT NULL, player_god_id UUID NOT NULL, nonce VARCHAR(64) NOT NULL UNIQUE, status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', score INT NOT NULL DEFAULT 0, dp_awarded NUMERIC(10, 2) NOT NULL DEFAULT 0.00, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), completed_at TIMESTAMPTZ NULL)",
    "ALTER TABLE paas_game DROP CONSTRAINT IF EXISTS paas_game_runtime_type_check",
    "ALTER TABLE paas_game ADD CONSTRAINT paas_game_runtime_type_check CHECK (runtime_type IN ('SANDBOX_HTML', 'EXTERNAL_URL', 'UPLOADED_HTML', 'WASM_WEB', 'UNITY_WEBGL', 'GODOT_HTML5'))",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS reply_to_pm_id UUID NULL",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ NULL",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{}'::jsonb",
    "ALTER TABLE live_stream ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
    "ALTER TABLE live_stream DROP CONSTRAINT IF EXISTS live_stream_status_check",
    "ALTER TABLE live_stream ADD CONSTRAINT live_stream_status_check CHECK (status IN ('LIVE', 'CONNECTING', 'RECONNECTING', 'ENDED', 'FAILED'))",
    "CREATE TABLE IF NOT EXISTS whisper_call (call_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), caller_god_id UUID NOT NULL, recipient_god_id UUID NOT NULL, call_type VARCHAR(16) NOT NULL DEFAULT 'VIDEO', status VARCHAR(24) NOT NULL DEFAULT 'RINGING', started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), answered_at TIMESTAMPTZ NULL, ended_at TIMESTAMPTZ NULL, duration_sec INT NOT NULL DEFAULT 0, end_reason VARCHAR(40) NOT NULL DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS user_session (session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NOT NULL, token_hash VARCHAR(64) NOT NULL UNIQUE, platform VARCHAR(16) NOT NULL DEFAULT 'WEB', device_label VARCHAR(120) NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ NULL)",
    "ALTER TABLE world ADD COLUMN IF NOT EXISTS category VARCHAR(48) NOT NULL DEFAULT 'GENERAL'",
    "ALTER TABLE world ADD COLUMN IF NOT EXISTS entry_questions JSONB NOT NULL DEFAULT '[]'::jsonb",
    "ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS is_announcement BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS media_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE convo_message ADD COLUMN IF NOT EXISTS media_type VARCHAR(16) NOT NULL DEFAULT ''",
    "ALTER TABLE tale ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE",
    "CREATE TABLE IF NOT EXISTS world_ban (ban_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), world_id UUID NOT NULL, god_id UUID NOT NULL, banned_by_god_id UUID NULL, reason TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (world_id, god_id))",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS live_status VARCHAR(20) NOT NULL DEFAULT 'OFFLINE'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS active_stream_id UUID NULL",
    "CREATE TABLE IF NOT EXISTS dp_purchase_order (order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NOT NULL, dp_amount NUMERIC(16, 2) NOT NULL, php_amount NUMERIC(10, 2) NOT NULL, payment_provider VARCHAR(40) NOT NULL DEFAULT 'PAYMONGO', provider_tx_id VARCHAR(120) NULL, status VARCHAR(24) NOT NULL DEFAULT 'PENDING', idempotency_key VARCHAR(120) UNIQUE NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), completed_at TIMESTAMPTZ NULL)",
    "CREATE TABLE IF NOT EXISTS user_push_subscription (subscription_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NOT NULL, endpoint TEXT NOT NULL, keys_json JSONB NOT NULL DEFAULT '{}'::jsonb, platform VARCHAR(16) NOT NULL DEFAULT 'WEB', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (god_id, endpoint))",
    "CREATE TABLE IF NOT EXISTS user_notification_setting (setting_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NOT NULL, category VARCHAR(40) NOT NULL, enabled BOOLEAN NOT NULL DEFAULT TRUE, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (god_id, category))",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS attachment_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255) NOT NULL DEFAULT ''",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS attachment_mime VARCHAR(120) NOT NULL DEFAULT ''",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS attachment_size_bytes BIGINT NOT NULL DEFAULT 0",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS attachment_type VARCHAR(24) NOT NULL DEFAULT ''",
    "ALTER TABLE private_message ADD COLUMN IF NOT EXISTS deleted_for_god_ids JSONB NOT NULL DEFAULT '[]'::jsonb",
    `INSERT INTO platform_setting (setting_key, setting_value, description) VALUES
      ('DP_PACKAGES', '[{"package_id":"DP_10K","dp_amount":10000,"php_amount":100,"title":"10,000 DP","description":"₱100 PHP — Basic Divine Spark","enabled":true},{"package_id":"DP_50K","dp_amount":50000,"php_amount":450,"title":"50,000 DP","description":"₱450 PHP — Realm Builder (10% Bonus)","enabled":true},{"package_id":"DP_100K","dp_amount":100000,"php_amount":800,"title":"100,000 DP","description":"₱800 PHP — Celestial Supreme (20% Bonus)","enabled":true}]'::jsonb, 'Configurable PHP-to-DP purchase packages'),
      ('MODE_CONFIG', '{"CLASSIC":true,"GRAM":true,"PANTHEON":true,"default_mode":"CLASSIC"}'::jsonb, 'Enabled platform modes and default mode'),
      ('AUTOPLAY_CONFIG', '{"gram_reels_autoplay":true,"pantheon_feed_autoplay":false,"visibility_threshold":0.6,"default_muted":true}'::jsonb, 'Viewport autoplay thresholds per mode'),
      ('WHISPER_CONFIG', '{"max_attachment_mb":25,"allow_voice_calls":true,"allow_video_calls":true,"ring_timeout_sec":30}'::jsonb, 'Whisper messaging, attachment, and calling settings'),
      ('LIVE_CONFIG', '{"heartbeat_ttl_sec":45,"max_concurrent_per_god":1,"default_fit":"contain"}'::jsonb, 'Live streaming configuration and defaults'),
      ('MAINTENANCE_MODE', '{"enabled":false,"message":"GOD''S TALES is down for maintenance, back soon."}'::jsonb, 'Site-wide maintenance/brownout banner toggle'),
      ('CHECKIN_REWARDS', '{"day_1":10,"day_2":15,"day_3":20,"day_4":25,"day_5":35,"day_6":50,"day_7":100}'::jsonb, 'Daily streak DP rewards')
     ON CONFLICT (setting_key) DO NOTHING`,
    // Performance hot-path indexes
    "CREATE INDEX IF NOT EXISTS idx_heavenly_post_comment_post ON heavenly_post_comment(post_id)",
    "CREATE INDEX IF NOT EXISTS idx_heavenly_post_reaction_post_god ON heavenly_post_reaction(post_id, god_id)",
    "CREATE INDEX IF NOT EXISTS idx_tale_comment_tale ON tale_comment(tale_id)",
    "CREATE INDEX IF NOT EXISTS idx_media_comment_media ON media_comment(media_id)",
    "CREATE INDEX IF NOT EXISTS idx_media_world_created ON media(world_id, created_at DESC)",
    // Track 2: GOD / Moderator governance & security schema extensions
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS role VARCHAR(16) NOT NULL DEFAULT 'USER'",
    "UPDATE god SET role = 'GOD' WHERE is_admin = TRUE AND role = 'USER'",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS totp_secret TEXT NULL",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS banned_until TIMESTAMPTZ NULL",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS ban_reason TEXT NULL",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS failed_login_count INT NOT NULL DEFAULT 0",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ NULL",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL",
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(64) NULL",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS hidden_reason TEXT NULL",
    "CREATE TABLE IF NOT EXISTS user_warning (warning_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NOT NULL, issued_by_god_id UUID NULL, reason TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE INDEX IF NOT EXISTS idx_user_warning_god ON user_warning(god_id, created_at DESC)",
    "CREATE TABLE IF NOT EXISTS banned_word (word VARCHAR(80) PRIMARY KEY, added_by_god_id UUID NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE TABLE IF NOT EXISTS dp_coupon (code VARCHAR(40) PRIMARY KEY, dp_amount NUMERIC(12, 2) NOT NULL, max_uses INT NOT NULL DEFAULT 100, uses INT NOT NULL DEFAULT 0, expires_at TIMESTAMPTZ NULL, created_by_god_id UUID NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE TABLE IF NOT EXISTS dp_coupon_redemption (code VARCHAR(40) NOT NULL, god_id UUID NOT NULL, redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (code, god_id))",
    "CREATE TABLE IF NOT EXISTS platform_announcement (announcement_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title VARCHAR(160) NOT NULL, message TEXT NOT NULL, is_active BOOLEAN NOT NULL DEFAULT TRUE, created_by_god_id UUID NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE TABLE IF NOT EXISTS failed_login_log (log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), identifier VARCHAR(255) NOT NULL DEFAULT '', ip_address VARCHAR(64) NOT NULL DEFAULT '', reason VARCHAR(120) NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE INDEX IF NOT EXISTS idx_failed_login_created ON failed_login_log(created_at DESC)",
    "CREATE TABLE IF NOT EXISTS blocked_ip (ip_address VARCHAR(64) PRIMARY KEY, reason TEXT NOT NULL DEFAULT '', blocked_by_god_id UUID NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE TABLE IF NOT EXISTS prompt_injection_log (log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NULL, ip_address VARCHAR(64) NOT NULL DEFAULT '', payload_excerpt TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    // Ex Machina Offline AI Persona System (separate from Orchestrator & external LLM runner)
    "ALTER TABLE god ADD COLUMN IF NOT EXISTS account_type VARCHAR(10) NOT NULL DEFAULT 'real'",
    "ALTER TABLE god_profile ADD COLUMN IF NOT EXISTS hide_ai_accounts BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS author_type VARCHAR(10) NOT NULL DEFAULT 'real'",
    "ALTER TABLE heavenly_post ADD COLUMN IF NOT EXISTS posted_by_ai_admin_controlled BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE heavenly_post_comment ADD COLUMN IF NOT EXISTS author_type VARCHAR(10) NOT NULL DEFAULT 'real'",
    "ALTER TABLE heavenly_post_comment ADD COLUMN IF NOT EXISTS posted_by_ai_admin_controlled BOOLEAN NOT NULL DEFAULT FALSE",
    "CREATE TABLE IF NOT EXISTS ai_accounts (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), god_id UUID NULL REFERENCES god(god_id) ON DELETE SET NULL, name VARCHAR(80) NOT NULL, avatar TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', personality TEXT NOT NULL DEFAULT '', created_by_admin UUID NULL, status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'disabled')), auto_approve BOOLEAN NOT NULL DEFAULT FALSE, badge_locked BOOLEAN NOT NULL DEFAULT TRUE CHECK (badge_locked = TRUE), max_posts_per_hour INT NOT NULL DEFAULT 3, max_comments_per_hour INT NOT NULL DEFAULT 5, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE INDEX IF NOT EXISTS idx_ai_accounts_god ON ai_accounts(god_id)",
    "CREATE TABLE IF NOT EXISTS ai_draft_queue (draft_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), ai_id UUID NOT NULL REFERENCES ai_accounts(id) ON DELETE CASCADE, action_type VARCHAR(24) NOT NULL CHECK (action_type IN ('POST', 'COMMENT', 'REPLY', 'DM', 'DAILY_PROMPT', 'WELCOME')), target_type VARCHAR(24) NULL, target_id UUID NULL, title VARCHAR(180) NOT NULL DEFAULT '', content TEXT NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')), admin_controlled BOOLEAN NOT NULL DEFAULT FALSE, reviewed_by UUID NULL, reviewed_at TIMESTAMPTZ NULL, published_ref_id UUID NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    "CREATE INDEX IF NOT EXISTS idx_ai_draft_queue_status ON ai_draft_queue(status, created_at DESC)",
    "CREATE TABLE IF NOT EXISTS ai_audit_log (log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ai_id UUID NULL, ai_name VARCHAR(80) NOT NULL, action VARCHAR(48) NOT NULL, admin_status VARCHAR(120) NOT NULL, admin_god_id UUID NULL, content TEXT NOT NULL DEFAULT '')",
    "CREATE INDEX IF NOT EXISTS idx_ai_audit_log_created ON ai_audit_log(created_at DESC)",
    `INSERT INTO platform_setting (setting_key, setting_value, description)
     VALUES ('EX_MACHINA_PERSONA_RULES', '{"paused_all":false,"max_posts_per_hour":3,"max_comments_per_hour":5,"active_hour_start_ph":8,"active_hour_end_ph":21,"forbidden_words":["i am human","i am a real person","not an ai","maya pin","paymongo secret"]}'::jsonb, 'Offline Ex Machina AI persona guardrails and PAUSE ALL switch')
     ON CONFLICT (setting_key) DO NOTHING`
  ];
  for (const sql of statements) {
    await executor.query(sql);
  }
}

async function initEmbeddedDb(dataDir = (!isTestEnv && process.env.EMBEDDED_DB_DIR) || undefined) {
  const { PGlite } = require("@electric-sql/pglite");
  if (dataDir) {
    const root = path.parse(path.resolve(dataDir)).root;
    if (root && !fs.existsSync(root)) {
      throw new Error(`Database drive "${root}" is not mounted (EMBEDDED_DB_DIR=${dataDir}). Plug in your external drive and restart.`);
    }
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const db = new PGlite(dataDir);
  const schemaPath = path.resolve(__dirname, "../../../database/schema.sql");
  const seedPath = path.resolve(__dirname, "../../../database/seed.sql");

  let schemaSql = fs.readFileSync(schemaPath, "utf8");
  // gen_random_uuid() is built into PostgreSQL 14+; strip pgcrypto extension if unavailable in WASM
  schemaSql = schemaSql.replace(/CREATE EXTENSION IF NOT EXISTS "pgcrypto";\s*/i, "");
  const seedSql = fs.readFileSync(seedPath, "utf8");

  const check = await db.query("SELECT to_regclass('public.god') AS tbl");
  if (!check.rows[0]?.tbl) {
    await db.exec(schemaSql);
    await db.exec(seedSql);
  }
  await ensureSchemaUpgrades(db);
  return db;
}

function getEmbeddedDb() {
  if (!embeddedReadyPromise) {
    embeddedReadyPromise = initEmbeddedDb()
      .then((db) => {
        embeddedInstance = db;
        return db;
      })
      .catch((err) => {
        embeddedReadyPromise = null;
        console.error("[DB] Failed to initialize embedded PGlite:", err);
        throw err;
      });
  }
  return embeddedReadyPromise;
}

async function resetEmbeddedDb() {
  if (embeddedInstance) {
    try {
      await embeddedInstance.close();
    } catch (_) {}
  }
  embeddedInstance = null;
  embeddedReadyPromise = null;
  embeddedTxLock = Promise.resolve();
  return getEmbeddedDb();
}

const pgPool = useEmbedded
  ? null
  : new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        "postgres://gods_tales:divine_secret_password@localhost:5432/gods_tales_universe",
    });

const pool = {
  async query(text, params) {
    if (useEmbedded) {
      const db = await getEmbeddedDb();
      return db.query(text, params);
    }
    return pgPool.query(text, params);
  },

  async connect() {
    if (!useEmbedded) {
      return pgPool.connect();
    }
    // Serialize single-connection WASM PostgreSQL transactions cleanly
    let releaseLock;
    const prevLock = embeddedTxLock;
    embeddedTxLock = new Promise((resolve) => {
      releaseLock = resolve;
    });
    await prevLock;
    const db = await getEmbeddedDb();
    return {
      query: (text, params) => db.query(text, params),
      release: () => releaseLock(),
    };
  },

  async end() {
    if (useEmbedded && embeddedInstance) {
      await embeddedInstance.close();
      embeddedInstance = null;
      embeddedReadyPromise = null;
    } else if (pgPool) {
      await pgPool.end();
    }
  },
};

/**
 * Executes a callback inside an atomic PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 * Ensures ledger integrity, atomic Angel-follow + concept linking, and membership consistency.
 */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, withTransaction, resetEmbeddedDb, getEmbeddedDb };
