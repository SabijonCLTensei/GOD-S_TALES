const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
require("dotenv").config();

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
    "CREATE TABLE IF NOT EXISTS god_story_view (story_id UUID NOT NULL, viewer_god_id UUID NOT NULL, viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (story_id, viewer_god_id))"
  ];
  for (const sql of statements) {
    await executor.query(sql);
  }
}

async function initEmbeddedDb(dataDir = process.env.EMBEDDED_DB_DIR || undefined) {
  const { PGlite } = require("@electric-sql/pglite");
  if (dataDir) {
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
  } else {
    await ensureSchemaUpgrades(db);
  }
  return db;
}

function getEmbeddedDb() {
  if (!embeddedReadyPromise) {
    embeddedReadyPromise = initEmbeddedDb().then((db) => {
      embeddedInstance = db;
      return db;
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
