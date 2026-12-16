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
    "ALTER TABLE notification ADD COLUMN IF NOT EXISTS target_id UUID NULL"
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
