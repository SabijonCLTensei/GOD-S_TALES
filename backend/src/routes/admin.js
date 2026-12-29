const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const os = require("os");
const bcrypt = require("bcryptjs");
const speakeasy = require("speakeasy");
const QRCode = require("qrcode");
const { pool, withTransaction } = require("../config/db");
const { getAllPolicies } = require("../config/policy");
const {
  assertNoSymlinkPath,
  getStorageConfig,
  getStorageRoot,
  isWithinDirectory,
  resolveStoragePath,
  saveStorageConfig
} = require("../config/mediaStorage");
const { requireAuth, requireAdmin, requireGOD, requireModerator } = require("../middleware/auth");

const router = express.Router();

function pathsOverlap(first, second) {
  return isWithinDirectory(first, second) || isWithinDirectory(second, first);
}

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function copyMediaTree(sourceDir, destinationDir, relativeDir = "", files = [], skippedSymlinks = 0) {
  assertNoSymlinkPath(sourceDir);
  const entries = await fs.promises.readdir(sourceDir, { withFileTypes: true });
  let skipped = skippedSymlinks;
  for (const entry of entries) {
    if (!relativeDir && entry.name === "backup-manifest.json") continue;
    const relativePath = path.join(relativeDir, entry.name);
    const sourcePath = path.join(sourceDir, entry.name);
    const targetPath = path.join(destinationDir, relativePath);
    if (entry.isSymbolicLink()) {
      skipped += 1;
      continue;
    }
    assertNoSymlinkPath(sourcePath);
    if (entry.isDirectory()) {
      await fs.promises.mkdir(targetPath, { recursive: true });
      skipped = await copyMediaTree(sourcePath, destinationDir, relativePath, files, skipped);
      continue;
    }
    if (!entry.isFile()) continue;
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.promises.copyFile(sourcePath, targetPath);
    const sourceHash = await hashFile(sourcePath);
    const backupHash = await hashFile(targetPath);
    if (sourceHash !== backupHash) {
      throw new Error(`Backup verification failed for ${relativePath}.`);
    }
    const stat = await fs.promises.stat(targetPath);
    files.push({ path: relativePath.split(path.sep).join("/"), size_bytes: stat.size, sha256: backupHash });
  }
  return skipped;
}

async function collectBackupFiles(directory, relativeDir = "", files = []) {
  const entries = await fs.promises.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const relativePath = path.join(relativeDir, entry.name);
    const absolutePath = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error("Verified backups cannot contain symbolic links.");
    assertNoSymlinkPath(absolutePath);
    if (entry.isDirectory()) {
      await collectBackupFiles(absolutePath, relativePath, files);
    } else if (entry.isFile() && relativePath !== "backup-manifest.json") {
      files.push(relativePath.split(path.sep).join("/"));
    }
  }
  return files;
}

async function verifyMediaBackup(backupDir) {
  assertNoSymlinkPath(backupDir);
  const manifestPath = path.join(backupDir, "backup-manifest.json");
  assertNoSymlinkPath(manifestPath);
  const manifest = JSON.parse(await fs.promises.readFile(manifestPath, "utf8"));
  if (manifest.version !== 1 || !Array.isArray(manifest.files)) {
    throw new Error("Backup manifest is invalid or unsupported.");
  }
  const actualFiles = (await collectBackupFiles(backupDir)).sort();
  const manifestFiles = manifest.files.map((file) => String(file.path || "")).sort();
  if (
    actualFiles.length !== manifestFiles.length ||
    actualFiles.some((filePath, index) => filePath !== manifestFiles[index])
  ) {
    throw new Error("Backup contents changed after its manifest was created. Create a new backup before promoting it.");
  }
  let totalBytes = 0;
  for (const file of manifest.files) {
    const relative = String(file.path || "").replace(/[\\/]+/g, path.sep);
    if (!relative || path.isAbsolute(relative) || relative.split(path.sep).some((part) => part === ".." || part === ".")) {
      throw new Error("Backup manifest contains an unsafe file path.");
    }
    const filePath = path.resolve(backupDir, relative);
    if (!isWithinDirectory(backupDir, filePath)) throw new Error("Backup manifest path escaped its folder.");
    assertNoSymlinkPath(filePath);
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile() || stat.size !== Number(file.size_bytes) || await hashFile(filePath) !== file.sha256) {
      throw new Error(`Backup verification failed for ${file.path}.`);
    }
    totalBytes += stat.size;
  }
  return { file_count: manifest.files.length, total_bytes: totalBytes, created_at: manifest.created_at };
}

router.get("/storage", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const config = await getStorageConfig();
    const root = getStorageRoot();
    await fs.promises.mkdir(root, { recursive: true });
    assertNoSymlinkPath(root);
    return res.json({
      storage: {
        active_relative_path: config.active_relative_path,
        backup_relative_path: config.backup_relative_path,
        last_backup_relative_path: config.last_backup_relative_path,
        last_backup_at: config.last_backup_at,
        root_ready: true
      }
    });
  } catch (err) {
    console.error("[GET /api/admin/storage]", err);
    return res.status(500).json({ error: err.message || "Failed to load storage settings." });
  }
});

router.patch("/storage", requireAuth, requireAdmin, async (req, res) => {
  try {
    const current = await getStorageConfig();
    const backupRelative = String(req.body?.backup_relative_path || "").trim();
    const backupPath = resolveStoragePath(backupRelative);
    const activePath = resolveStoragePath(current.active_relative_path);
    if (pathsOverlap(activePath, backupPath)) {
      return res.status(400).json({ error: "Backup destination cannot overlap the active upload folder." });
    }
    assertNoSymlinkPath(backupPath);

    const updated = { ...current, backup_relative_path: backupRelative.replace(/[\\/]+/g, "/") };
    const saved = await withTransaction(async (client) => {
      const value = await saveStorageConfig(client, updated, req.god.god_id);
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, 'MEDIA_BACKUP_DESTINATION_UPDATED', 'MEDIA_STORAGE', 'CONFIG', $2::jsonb)`,
        [req.god.god_id, JSON.stringify({ backup_relative_path: updated.backup_relative_path })]
      );
      return value;
    });
    return res.json({ message: "Backup destination saved.", storage: saved });
  } catch (err) {
    console.error("[PATCH /api/admin/storage]", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to save backup destination." });
  }
});

router.post("/storage/backup", requireAuth, requireAdmin, async (req, res) => {
  let createdBackupDir = null;
  try {
    const config = await getStorageConfig();
    if (!config.backup_relative_path) {
      return res.status(400).json({ error: "Set a backup destination before creating a backup." });
    }
    const root = getStorageRoot();
    const sourceDir = resolveStoragePath(config.active_relative_path);
    const backupBase = resolveStoragePath(config.backup_relative_path);
    if (pathsOverlap(sourceDir, backupBase)) {
      return res.status(400).json({ error: "Backup destination cannot overlap the active upload folder." });
    }
    await fs.promises.mkdir(sourceDir, { recursive: true });
    await fs.promises.mkdir(backupBase, { recursive: true });
    assertNoSymlinkPath(sourceDir);
    assertNoSymlinkPath(backupBase);

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const folderName = `${stamp}-${crypto.randomBytes(3).toString("hex")}`;
    createdBackupDir = path.join(backupBase, folderName);
    await fs.promises.mkdir(createdBackupDir);
    const files = [];
    const skippedSymlinks = await copyMediaTree(sourceDir, createdBackupDir, "", files);
    const createdAt = new Date().toISOString();
    const manifest = { version: 1, created_at: createdAt, files };
    await fs.promises.writeFile(
      path.join(createdBackupDir, "backup-manifest.json"),
      JSON.stringify(manifest, null, 2),
      { flag: "wx" }
    );
    const verified = await verifyMediaBackup(createdBackupDir);
    const relativeBackup = path.relative(root, createdBackupDir).split(path.sep).join("/");
    const updated = {
      ...config,
      last_backup_relative_path: relativeBackup,
      last_backup_at: createdAt
    };
    const saved = await withTransaction(async (client) => {
      const value = await saveStorageConfig(client, updated, req.god.god_id);
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, 'MEDIA_BACKUP_CREATED', 'MEDIA_STORAGE', $2, $3::jsonb)`,
        [req.god.god_id, relativeBackup, JSON.stringify({ ...verified, skipped_symlinks: skippedSymlinks })]
      );
      return value;
    });
    return res.status(201).json({
      message: "Media backup created and verified.",
      storage: saved,
      verification: { ...verified, skipped_symlinks: skippedSymlinks }
    });
  } catch (err) {
    if (createdBackupDir) {
      try {
        await fs.promises.rm(createdBackupDir, { recursive: true, force: true });
      } catch (cleanupError) {
        console.error("[POST /api/admin/storage/backup] Failed to remove incomplete backup:", cleanupError);
      }
    }
    console.error("[POST /api/admin/storage/backup]", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to create and verify media backup." });
  }
});

router.post("/storage/promote-backup", requireAuth, requireAdmin, async (req, res) => {
  try {
    const config = await getStorageConfig();
    const relativeBackup = String(req.body?.backup_relative_path || "").trim();
    if (!relativeBackup || relativeBackup !== config.last_backup_relative_path) {
      return res.status(400).json({ error: "Only the latest verified backup can be promoted." });
    }
    const backupDir = resolveStoragePath(relativeBackup);
    const activeDir = resolveStoragePath(config.active_relative_path);
    if (pathsOverlap(activeDir, backupDir)) {
      return res.status(400).json({ error: "The selected backup overlaps the current active upload folder." });
    }
    const verification = await verifyMediaBackup(backupDir);
    const updated = { ...config, active_relative_path: relativeBackup };
    const saved = await withTransaction(async (client) => {
      const value = await saveStorageConfig(client, updated, req.god.god_id);
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, 'MEDIA_BACKUP_PROMOTED', 'MEDIA_STORAGE', $2, $3::jsonb)`,
        [req.god.god_id, relativeBackup, JSON.stringify(verification)]
      );
      return value;
    });
    return res.json({
      message: "Verified backup is now the active upload storage. The previous storage folder was not deleted.",
      storage: saved,
      verification
    });
  } catch (err) {
    console.error("[POST /api/admin/storage/promote-backup]", err);
    return res.status(err.status || 500).json({ error: err.message || "Failed to promote verified backup." });
  }
});

// GET /api/admin/overview — Creation, Destruction & Modification governance center
router.get("/overview", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [policies, pendingConcepts, reports, godsRes, auditLogs, gamesRes, dpOrdersRes, liveRes, metrics] = await Promise.all([
      getAllPolicies(),
      pool.query("SELECT * FROM concept WHERE status = 'PENDING' ORDER BY created_at ASC"),
      pool.query(
        `SELECT r.*, g.godname AS reporter_godname
         FROM content_report r
         JOIN god g ON g.god_id = r.reporter_god_id
         ORDER BY CASE r.status WHEN 'OPEN' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 50`
      ),
      pool.query(
        `SELECT g.god_id, g.godname, g.email, g.domain_name, g.status, g.is_admin, g.admin_aspect, dp.balance AS dp_balance
         FROM god g JOIN dp_account dp ON dp.god_id = g.god_id
         ORDER BY g.created_at DESC LIMIT 50`
      ),
      pool.query(
        `SELECT a.*, g.godname AS actor_godname
         FROM audit_log a
         LEFT JOIN god g ON g.god_id = a.actor_god_id
         ORDER BY a.created_at DESC LIMIT 50`
      ),
      pool.query(
        `SELECT pg.*, g.godname AS creator_godname
         FROM paas_game pg
         JOIN god g ON g.god_id = pg.creator_god_id
         ORDER BY CASE pg.status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, pg.created_at DESC`
      ),
      pool.query(
        `SELECT o.order_id, o.god_id, g.godname, o.dp_amount, o.php_amount, o.payment_provider, o.provider_tx_id, o.status, o.created_at, o.completed_at
         FROM dp_purchase_order o
         JOIN god g ON g.god_id = o.god_id
         ORDER BY o.created_at DESC LIMIT 50`
      ).catch(() => ({ rows: [] })),
      pool.query(
        `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.started_at, g.godname AS host_godname
         FROM live_stream ls
         JOIN god g ON g.god_id = ls.host_god_id
         ORDER BY ls.started_at DESC LIMIT 25`
      ).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM god) AS total_gods,
          (SELECT COUNT(*)::int FROM world WHERE status <> 'DELETED') AS total_worlds,
          (SELECT COUNT(*)::int FROM avatar) AS total_avatars,
          (SELECT COALESCE(SUM(newly_issued_amount), 0)::numeric FROM dp_transaction) AS total_issued_dp,
          (SELECT COUNT(*)::int FROM live_stream WHERE status = 'LIVE') AS active_lives,
          (SELECT COUNT(*)::int FROM content_report WHERE status = 'OPEN') AS open_reports
      `)
    ]);
    const { getPushConfigStatus } = require("../config/notify");
    return res.json({
      policies,
      pending_concepts: pendingConcepts.rows,
      reports: reports.rows,
      gods: godsRes.rows,
      audit_logs: auditLogs.rows,
      games: gamesRes.rows,
      dp_orders: dpOrdersRes.rows,
      live_streams: liveRes.rows,
      metrics: metrics.rows[0],
      system_status: {
        ...getPushConfigStatus(),
        paymongoConfigured: Boolean((process.env.PAYMONGO_SECRET_KEY || "").trim()),
        paymongoWebhookConfigured: Boolean((process.env.PAYMONGO_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || "").trim()),
        turnConfigured: Boolean((process.env.TURN_URL || "").trim()),
        dbMode: process.env.USE_EMBEDDED_DB === "true" ? "EMBEDDED_PG" : "POSTGRES"
      }
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load Admin Console." });
  }
});

const ALLOWED_ADMIN_SETTINGS = new Set([
  "DP_PACKAGES",
  "MODE_CONFIG",
  "AUTOPLAY_CONFIG",
  "WHISPER_CONFIG",
  "LIVE_CONFIG",
  "OD-01_WORLD_CREATE_THRESHOLDS",
  "OD-02_WORLD_CREATE_LOGIC",
  "OD-01_WORLD_THRESHOLD",
  "OD-02_WORLD_COOLDOWN",
  "OD-03_ANGEL_FOLLOW_COST",
  "OD-04_POST_REWARD",
  "OD-04_REACTION_DAILY_CAP",
  "OD-05_DOMAIN_RENAME",
  "OD-05_RENAME_POLICY",
  "OD-06_GIFT_10X_LIMITS",
  "OD-07_UNFOLLOW_PENALTY",
  "OD-10_MEDIA_LIMITS"
]);

// PATCH /api/admin/policies/:key — MODIFICATION aspect: update allowlisted configurable rules only (never secrets)
router.patch("/policies/:key", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { key } = req.params;
    if (!ALLOWED_ADMIN_SETTINGS.has(key)) {
      return res.status(400).json({ error: `Setting key '${key}' is not configurable through the admin API.` });
    }
    const { value } = req.body;
    await pool.query(
      `INSERT INTO platform_setting (setting_key, setting_value, description, updated_by, updated_at)
       VALUES ($3, $1::jsonb, $4, $2, NOW())
       ON CONFLICT (setting_key)
       DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify(value), req.god.god_id, key, `Admin-configured ${key}`]
    );
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, 'MODIFICATION_POLICY_UPDATE', 'POLICY', $2, $3::jsonb)`,
      [req.god.god_id, key, JSON.stringify(value)]
    );
    return res.json({ message: `Policy ${key} updated.` });
  } catch (err) {
    console.error("[PATCH /api/admin/policies/:key]", err);
    return res.status(500).json({ error: "Failed to update policy." });
  }
});

// POST /api/admin/concepts/:conceptId/review — CREATION / DESTRUCTION aspect: approve or reject proposed concepts
router.post("/concepts/:conceptId/review", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { conceptId } = req.params;
    const { status } = req.body; // APPROVED | REJECTED
    if (!["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ error: "Status must be APPROVED or REJECTED." });
    }
    await pool.query(
      "UPDATE concept SET status = $1, approved_by = $2 WHERE concept_id = $3",
      [status, req.god.god_id, conceptId]
    );
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, $2, 'CONCEPT', $3, '{}'::jsonb)`,
      [req.god.god_id, status === "APPROVED" ? "CREATION_CONCEPT_APPROVED" : "DESTRUCTION_CONCEPT_REJECTED", conceptId]
    );
    return res.json({ message: `Concept marked as ${status}.` });
  } catch (err) {
    return res.status(500).json({ error: "Failed to review concept." });
  }
});

// POST /api/admin/concepts/relations — Approve new Concept Evolution / Combination recipe with cycle guard
router.post("/concepts/relations", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { source_concept_id, target_concept_id, relation_type, secondary_input_id } = req.body;
    if (!source_concept_id || !target_concept_id || source_concept_id === target_concept_id || secondary_input_id === target_concept_id) {
      return res.status(400).json({ error: "Valid distinct source and target concepts are required." });
    }
    // Multi-hop cycle guard: ensure target cannot already reach source or secondary_input
    const edgesRes = await pool.query("SELECT source_concept_id, secondary_input_id, target_concept_id FROM concept_relation");
    const adj = new Map();
    for (const e of edgesRes.rows) {
      if (!adj.has(e.source_concept_id)) adj.set(e.source_concept_id, []);
      adj.get(e.source_concept_id).push(e.target_concept_id);
      if (e.secondary_input_id) {
        if (!adj.has(e.secondary_input_id)) adj.set(e.secondary_input_id, []);
        adj.get(e.secondary_input_id).push(e.target_concept_id);
      }
    }
    const sources = new Set([source_concept_id, secondary_input_id].filter(Boolean));
    const visited = new Set();
    const stack = [target_concept_id];
    while (stack.length > 0) {
      const node = stack.pop();
      if (sources.has(node)) {
        return res.status(400).json({ error: "Cycle detected in concept lineage. Relation rejected." });
      }
      if (visited.has(node)) continue;
      visited.add(node);
      for (const next of adj.get(node) || []) {
        stack.push(next);
      }
    }
    const ins = await pool.query(
      `INSERT INTO concept_relation (source_concept_id, target_concept_id, relation_type, secondary_input_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [source_concept_id, target_concept_id, relation_type || "COMBINES_INTO", secondary_input_id || null]
    );
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, 'MODIFICATION_CONCEPT_RECIPE', 'CONCEPT', $2, $3::jsonb)`,
      [req.god.god_id, target_concept_id, JSON.stringify({ source_concept_id, secondary_input_id, relation_type })]
    );
    return res.status(201).json({ relation: ins.rows[0] });
  } catch (err) {
    return res.status(400).json({ error: "Failed to create concept relation." });
  }
});

// POST /api/admin/reports/:reportId/resolve — Resolve or dismiss content report
router.post("/reports/:reportId/resolve", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status, resolution_note } = req.body; // RESOLVED | DISMISSED
    if (!["RESOLVED", "DISMISSED"].includes(status)) {
      return res.status(400).json({ error: "Status must be RESOLVED or DISMISSED." });
    }
    const upd = await pool.query(
      `UPDATE content_report SET status = $1, resolved_by = $2, resolution_note = $3
       WHERE report_id = $4 RETURNING *`,
      [status, req.god.god_id, resolution_note || "", reportId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Report not found." });
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, 'MODERATION_REPORT_RESOLVED', 'REPORT', $2, $3::jsonb)`,
      [req.god.god_id, reportId, JSON.stringify({ status, resolution_note })]
    );
    return res.json({ report: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to resolve report." });
  }
});

// PATCH /api/admin/gods/:godId/status — Suspend or reactivate a God account
router.patch("/gods/:godId/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { godId } = req.params;
    const { status } = req.body; // ACTIVE | SUSPENDED
    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ error: "Status must be ACTIVE or SUSPENDED." });
    }
    if (godId === req.god.god_id) {
      return res.status(400).json({ error: "Administrators cannot suspend their own account." });
    }
    const upd = await withTransaction(async (client) => {
      const resGod = await client.query(
        "UPDATE god SET status = $1, updated_at = NOW() WHERE god_id = $2 RETURNING god_id, godname, status",
        [status, godId]
      );
      if (resGod.rows.length === 0) {
        const err = new Error("God not found.");
        err.status = 404;
        throw err;
      }
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, $2, 'GOD', $3, $4::jsonb)`,
        [req.god.god_id, status === "SUSPENDED" ? "DESTRUCTION_GOD_SUSPENDED" : "CREATION_GOD_REACTIVATED", godId, JSON.stringify({ status })]
      );
      return resGod.rows[0];
    });
    return res.json({ god: upd });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update God status." });
  }
});

// POST /api/admin/dp/adjust — CREATION / DESTRUCTION / MODIFICATION of Divine Power (DP)
router.post("/dp/adjust", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { target_god_id, action, amount, reason } = req.body || {};
    const mode = String(action || "").toUpperCase();
    const val = Number(amount);

    if (!target_god_id || !["CREATE", "ERASE", "MODIFY"].includes(mode)) {
      return res.status(400).json({ error: "target_god_id and action (CREATE | ERASE | MODIFY) are required." });
    }
    if (!Number.isFinite(val) || val < 0 || (mode !== "MODIFY" && val <= 0)) {
      return res.status(400).json({ error: "Provide a valid non-negative DP amount." });
    }

    const result = await withTransaction(async (client) => {
      const acctRes = await client.query(
        `SELECT dp.balance, g.godname FROM dp_account dp JOIN god g ON g.god_id = dp.god_id WHERE dp.god_id = $1 FOR UPDATE`,
        [target_god_id]
      );
      if (acctRes.rows.length === 0) {
        const err = new Error("Target God account not found.");
        err.status = 404;
        throw err;
      }

      const currentBal = Number(acctRes.rows[0].balance);
      const godname = acctRes.rows[0].godname;
      let nextBal = currentBal;
      let credit = 0;
      let debit = 0;
      let newlyIssued = 0;
      let auditType = "MODIFICATION_DP_SET";

      if (mode === "CREATE") {
        nextBal = Number((currentBal + val).toFixed(2));
        credit = val;
        newlyIssued = val;
        auditType = "CREATION_DP_MINTED";
      } else if (mode === "ERASE") {
        debit = Math.min(currentBal, val);
        nextBal = Number((currentBal - debit).toFixed(2));
        auditType = "DESTRUCTION_DP_ERASED";
      } else {
        nextBal = Number(val.toFixed(2));
        if (nextBal >= currentBal) {
          credit = Number((nextBal - currentBal).toFixed(2));
          newlyIssued = credit;
        } else {
          debit = Number((currentBal - nextBal).toFixed(2));
        }
        auditType = "MODIFICATION_DP_SET";
      }

      await client.query(
        `UPDATE dp_account
         SET balance = $1,
             total_earned = total_earned + $2,
             total_spent = total_spent + $3,
             updated_at = NOW()
         WHERE god_id = $4`,
        [nextBal, credit, debit, target_god_id]
      );

      const noteText = reason?.trim() || `GOD ${mode} Divine Power (${currentBal} → ${nextBal} DP)`;
      await client.query(
        `INSERT INTO dp_transaction (tx_type, sender_god_id, recipient_god_id, sender_debit, recipient_credit, newly_issued_amount, note)
         VALUES ('ADMIN_ADJUSTMENT', $1, $2, $3, $4, $5, $6)`,
        [debit > 0 ? target_god_id : req.god.god_id, target_god_id, debit, credit, newlyIssued, noteText]
      );

      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, $2, 'DP_ACCOUNT', $3, $4::jsonb)`,
        [req.god.god_id, auditType, target_god_id, JSON.stringify({ action: mode, old_balance: currentBal, new_balance: nextBal, reason: noteText })]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'DIVINE_POWER', $2, $3)`,
        [target_god_id, `GOD ${mode} Divine Power`, `${noteText}. New balance: ${nextBal} DP.`]
      );

      return { god_id: target_god_id, godname, old_balance: currentBal, new_balance: nextBal, action: mode };
    });

    return res.json({
      message: `Divine Power ${result.action} applied to ${result.godname}: ${result.old_balance} → ${result.new_balance} DP.`,
      ...result
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to adjust Divine Power." });
  }
});

// POST /api/admin/games/:gameId/review — GOD approves/rejects/suspends submitted PaaS mini-games
router.post("/games/:gameId/review", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { gameId } = req.params;
    const { status, review_note, dp_reward_per_win, daily_win_cap } = req.body || {};
    const nextStatus = String(status || "").toUpperCase();
    if (!["APPROVED", "REJECTED", "SUSPENDED"].includes(nextStatus)) {
      return res.status(400).json({ error: "Status must be APPROVED, REJECTED, or SUSPENDED." });
    }

    const game = await withTransaction(async (client) => {
      const existing = await client.query("SELECT * FROM paas_game WHERE game_id = $1 FOR UPDATE", [gameId]);
      if (existing.rows.length === 0) {
        const err = new Error("Game app not found.");
        err.status = 404;
        throw err;
      }
      const cur = existing.rows[0];
      const reward = dp_reward_per_win !== undefined ? Math.max(0, Number(dp_reward_per_win)) : cur.dp_reward_per_win;
      const cap = daily_win_cap !== undefined ? Math.max(1, parseInt(daily_win_cap, 10) || 5) : cur.daily_win_cap;

      const upd = await client.query(
        `UPDATE paas_game
         SET status = $1, approved_by = $2, review_note = $3, dp_reward_per_win = $4, daily_win_cap = $5, updated_at = NOW()
         WHERE game_id = $6 RETURNING *`,
        [nextStatus, req.god.god_id, (review_note || "").trim(), reward, cap, gameId]
      );

      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, $2, 'PAAS_GAME', $3, $4::jsonb)`,
        [
          req.god.god_id,
          nextStatus === "APPROVED" ? "CREATION_GAME_APPROVED" : "DESTRUCTION_GAME_REVIEWED",
          gameId,
          JSON.stringify({ status: nextStatus, dp_reward_per_win: reward })
        ]
      );

      await client.query(
        `INSERT INTO notification (god_id, category, title, body)
         VALUES ($1, 'PAAS_GAME', $2, $3)`,
        [
          cur.creator_god_id,
          `Game App ${nextStatus}`,
          `GOD marked your PaaS game "${cur.title}" as ${nextStatus}. ${review_note || ""}`
        ]
      );
      return upd.rows[0];
    });

    return res.json({ message: `Game "${game.title}" marked as ${nextStatus}.`, game });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to review PaaS game." });
  }
});

// POST /api/admin/dp/orders/:orderId/refund — Authorized admin refund marker & ledger reversal
router.post("/dp/orders/:orderId/refund", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    const reason = String(req.body?.reason || "Admin refund").trim().slice(0, 180);
    const result = await withTransaction(async (client) => {
      const ordRes = await client.query(
        "SELECT * FROM dp_purchase_order WHERE order_id = $1 FOR UPDATE",
        [orderId]
      );
      if (ordRes.rows.length === 0) {
        const err = new Error("Order not found.");
        err.status = 404;
        throw err;
      }
      const order = ordRes.rows[0];
      if (order.status !== "COMPLETED") {
        const err = new Error("Only COMPLETED orders can be refunded.");
        err.status = 400;
        throw err;
      }
      const dpAmount = Number(order.dp_amount);
      await client.query(
        "UPDATE dp_purchase_order SET status = 'REFUNDED' WHERE order_id = $1",
        [orderId]
      );
      await client.query(
        "UPDATE dp_account SET balance = GREATEST(0, balance - $1), updated_at = NOW() WHERE god_id = $2",
        [dpAmount, order.god_id]
      );
      await client.query(
        `INSERT INTO dp_transaction (idempotency_key, tx_type, sender_god_id, sender_debit, newly_issued_amount, note)
         VALUES ($1, 'ADMIN_ERASE', $2, $3, $4, $5)`,
        [`REFUND_${orderId}`, order.god_id, dpAmount, -dpAmount, `Refunded DP order ${orderId}: ${reason}`]
      );
      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, 'DP_ORDER_REFUND', 'DP_ORDER', $2, $3::jsonb)`,
        [req.god.god_id, orderId, JSON.stringify({ dp_amount: dpAmount, php_amount: order.php_amount, reason })]
      );
      return { order_id: orderId, dp_reversed: dpAmount };
    });
    return res.json({ message: `Order refunded (-${result.dp_reversed} DP).`, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to refund order." });
  }
});

// =============================================================================
// TRACK 2 — EXPANDED GOD & MODERATOR GOVERNANCE, 2FA, COUPONS, SYSTEM & SAFETY
// =============================================================================

async function logAdminAudit(actorGodId, actionType, targetType, targetId, metadata = {}) {
  try {
    await pool.query(
      `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [actorGodId, actionType, targetType, String(targetId || ""), JSON.stringify(metadata)]
    );
  } catch (_) {}
}

// --- Moderator + GOD Routes ---

router.get("/reports", requireAuth, requireModerator, async (req, res) => {
  try {
    const status = String(req.query.status || "").toUpperCase();
    const params = [];
    let where = "";
    if (["OPEN", "RESOLVED", "DISMISSED"].includes(status)) {
      params.push(status);
      where = "WHERE cr.status = $1";
    }
    const r = await pool.query(
      `SELECT cr.*, g.godname AS reporter_godname
       FROM content_report cr
       JOIN god g ON g.god_id = cr.reporter_god_id
       ${where}
       ORDER BY cr.created_at DESC
       LIMIT 100`,
      params
    );
    return res.json({ reports: r.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load reports queue." });
  }
});

router.post("/gods/:godId/warn", requireAuth, requireModerator, async (req, res) => {
  try {
    const reason = String(req.body?.reason || "").trim().slice(0, 400);
    if (!reason) return res.status(400).json({ error: "Warning reason is required." });
    await pool.query(
      `INSERT INTO user_warning (god_id, issued_by_god_id, reason) VALUES ($1, $2, $3)`,
      [req.params.godId, req.god.god_id, reason]
    );
    const cntRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM user_warning WHERE god_id = $1`,
      [req.params.godId]
    );
    const total = cntRes.rows[0]?.total || 1;
    await logAdminAudit(req.god.god_id, "GOD_WARNED", "GOD", req.params.godId, { reason, total_warnings: total });
    return res.json({ message: `Warning #${total} issued.`, total_warnings: total });
  } catch (err) {
    return res.status(500).json({ error: "Failed to warn user." });
  }
});

router.post("/gods/:godId/ban", requireAuth, requireModerator, async (req, res) => {
  try {
    const isGod = Boolean(req.god.is_admin || String(req.god.role || "").toUpperCase() === "GOD");
    const duration = String(req.body?.duration || "1d").toLowerCase(); // 1d | 7d | permanent
    const reason = String(req.body?.reason || "Policy violation").trim().slice(0, 400);
    if (!isGod && duration !== "1d") {
      return res.status(403).json({ error: "Moderators can only issue 1-day bans." });
    }
    const targetRes = await pool.query("SELECT god_id, is_admin, role FROM god WHERE god_id = $1", [req.params.godId]);
    if (targetRes.rows.length === 0) return res.status(404).json({ error: "User not found." });
    if (targetRes.rows[0].is_admin || targetRes.rows[0].role === "GOD") {
      return res.status(403).json({ error: "Cannot ban a GOD account." });
    }

    let bannedUntil = null;
    if (duration === "1d") bannedUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    else if (duration === "7d") bannedUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    else if (duration === "permanent") bannedUntil = "2099-12-31T23:59:59.000Z";
    else return res.status(400).json({ error: "duration must be 1d, 7d, or permanent." });

    await pool.query(
      `UPDATE god SET banned_until = $1, ban_reason = $2 WHERE god_id = $3`,
      [bannedUntil, reason, req.params.godId]
    );
    await logAdminAudit(req.god.god_id, "GOD_BANNED", "GOD", req.params.godId, { duration, reason, banned_until: bannedUntil });
    return res.json({ message: `User banned (${duration}).`, banned_until: bannedUntil });
  } catch (err) {
    return res.status(500).json({ error: "Failed to ban user." });
  }
});

router.post("/posts/:postId/hide", requireAuth, requireModerator, async (req, res) => {
  try {
    const hidden = req.body?.hidden !== false;
    const reason = String(req.body?.reason || "Removed by GOD").trim().slice(0, 240);
    const r = await pool.query(
      `UPDATE heavenly_post SET is_hidden = $1, hidden_reason = $2 WHERE post_id = $3 RETURNING post_id`,
      [hidden, hidden ? reason : null, req.params.postId]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: "Post not found." });
    await logAdminAudit(req.god.god_id, hidden ? "POST_HIDDEN" : "POST_UNHIDDEN", "HEAVENLY_POST", req.params.postId, { reason });
    return res.json({ message: hidden ? "Post hidden (Removed by GOD)." : "Post restored." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update post visibility." });
  }
});

router.delete("/posts/:postId", requireAuth, requireModerator, async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM heavenly_post WHERE post_id = $1 RETURNING post_id", [req.params.postId]);
    if (r.rows.length === 0) return res.status(404).json({ error: "Post not found." });
    await logAdminAudit(req.god.god_id, "POST_DELETED", "HEAVENLY_POST", req.params.postId);
    return res.json({ message: "Post deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete post." });
  }
});

router.delete("/comments/:commentId", requireAuth, requireModerator, async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM heavenly_post_comment WHERE comment_id = $1 RETURNING comment_id", [req.params.commentId]);
    if (r.rows.length === 0) return res.status(404).json({ error: "Comment not found." });
    await logAdminAudit(req.god.god_id, "COMMENT_DELETED", "COMMENT", req.params.commentId);
    return res.json({ message: "Comment deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete comment." });
  }
});

// --- GOD-Only User Governance ---

router.get("/gods/search", requireAuth, requireGOD, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const pattern = `%${q}%`;
    const r = await pool.query(
      `SELECT g.god_id, g.godname, g.email, g.domain_name, g.role, g.is_admin, g.status,
              g.banned_until, g.ban_reason, g.last_login_at, g.last_login_ip, g.created_at,
              COALESCE(dp.balance, 0) AS dp_balance
       FROM god g
       LEFT JOIN dp_account dp ON dp.god_id = g.god_id
       WHERE $1 = '' OR g.godname ILIKE $2 OR g.email ILIKE $2 OR g.god_id::text ILIKE $2
       ORDER BY g.created_at DESC
       LIMIT 100`,
      [q, pattern]
    );
    return res.json({ gods: r.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to search users." });
  }
});

router.post("/gods/:godId/unban", requireAuth, requireGOD, async (req, res) => {
  try {
    await pool.query("UPDATE god SET banned_until = NULL, ban_reason = NULL, status = 'ACTIVE' WHERE god_id = $1", [req.params.godId]);
    await logAdminAudit(req.god.god_id, "GOD_UNBANNED", "GOD", req.params.godId);
    return res.json({ message: "User unbanned." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to unban user." });
  }
});

router.patch("/gods/:godId/role", requireAuth, requireGOD, async (req, res) => {
  try {
    const nextRole = String(req.body?.role || "").toUpperCase();
    if (!["USER", "MODERATOR", "GOD"].includes(nextRole)) {
      return res.status(400).json({ error: "Role must be USER, MODERATOR, or GOD." });
    }
    const isAdmin = nextRole === "GOD";
    const r = await pool.query(
      "UPDATE god SET role = $1, is_admin = $2 WHERE god_id = $3 RETURNING god_id, godname, role, is_admin",
      [nextRole, isAdmin, req.params.godId]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: "User not found." });
    await logAdminAudit(req.god.god_id, "GOD_ROLE_CHANGED", "GOD", req.params.godId, { role: nextRole });
    return res.json({ message: `Role updated to ${nextRole}.`, god: r.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update role." });
  }
});

router.post("/gods/:godId/reset-password", requireAuth, requireGOD, async (req, res) => {
  try {
    const newPassword = String(req.body?.new_password || "");
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "Temporary password must be at least 8 characters." });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE god SET weakness_hash = $1, failed_login_count = 0, locked_until = NULL WHERE god_id = $2", [hash, req.params.godId]);
    await pool.query("UPDATE user_session SET revoked_at = NOW() WHERE god_id = $1 AND revoked_at IS NULL", [req.params.godId]);
    await logAdminAudit(req.god.god_id, "GOD_PASSWORD_RESET", "GOD", req.params.godId);
    return res.json({ message: "Password reset and active sessions revoked." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to reset password." });
  }
});

router.delete("/gods/:godId", requireAuth, requireGOD, async (req, res) => {
  try {
    if (req.body?.confirm !== "DELETE") {
      return res.status(400).json({ error: 'Confirmation phrase "DELETE" is required.' });
    }
    if (req.params.godId === req.god.god_id) {
      return res.status(400).json({ error: "Cannot delete your own active GOD account from this panel." });
    }
    await pool.query("DELETE FROM god WHERE god_id = $1", [req.params.godId]);
    await logAdminAudit(req.god.god_id, "GOD_DELETED", "GOD", req.params.godId);
    return res.json({ message: "User and associated data deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete user." });
  }
});

router.get("/gods/:godId/activity", requireAuth, requireGOD, async (req, res) => {
  try {
    const [godRes, postsRes, warningsRes] = await Promise.all([
      pool.query("SELECT god_id, godname, last_login_at, last_login_ip, banned_until, ban_reason, created_at FROM god WHERE god_id = $1", [req.params.godId]),
      pool.query("SELECT post_id, title, post_type, is_hidden, created_at FROM heavenly_post WHERE author_god_id = $1 ORDER BY created_at DESC LIMIT 20", [req.params.godId]),
      pool.query("SELECT warning_id, reason, created_at FROM user_warning WHERE god_id = $1 ORDER BY created_at DESC LIMIT 20", [req.params.godId])
    ]);
    if (godRes.rows.length === 0) return res.status(404).json({ error: "User not found." });
    return res.json({ god: godRes.rows[0], posts: postsRes.rows, warnings: warningsRes.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load user activity." });
  }
});

// --- GOD-Only Content & Whispers ---

router.get("/posts", requireAuth, requireGOD, async (_req, res) => {
  try {
    const r = await pool.query(
      `SELECT hp.post_id, hp.author_god_id, g.godname AS author_godname, hp.title, hp.body,
              hp.post_type, hp.is_pinned, hp.is_hidden, hp.hidden_reason, hp.likes_count, hp.created_at
       FROM heavenly_post hp
       JOIN god g ON g.god_id = hp.author_god_id
       ORDER BY hp.is_pinned DESC, hp.created_at DESC
       LIMIT 100`
    );
    return res.json({ posts: r.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load posts." });
  }
});

router.patch("/posts/:postId", requireAuth, requireGOD, async (req, res) => {
  try {
    const title = req.body?.title !== undefined ? String(req.body.title).slice(0, 200) : null;
    const body = req.body?.body !== undefined ? String(req.body.body) : null;
    const r = await pool.query(
      `UPDATE heavenly_post
       SET title = COALESCE($1, title), body = COALESCE($2, body), updated_at = NOW()
       WHERE post_id = $3
       RETURNING post_id, title, body`,
      [title, body, req.params.postId]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: "Post not found." });
    await logAdminAudit(req.god.god_id, "POST_EDITED", "HEAVENLY_POST", req.params.postId);
    return res.json({ message: "Post updated.", post: r.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to edit post." });
  }
});

router.post("/posts/:postId/pin", requireAuth, requireGOD, async (req, res) => {
  try {
    await pool.query("UPDATE heavenly_post SET is_pinned = TRUE WHERE post_id = $1", [req.params.postId]);
    await logAdminAudit(req.god.god_id, "POST_PINNED", "HEAVENLY_POST", req.params.postId);
    return res.json({ message: "Post pinned as Featured GOD'S TALE." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to pin post." });
  }
});

router.post("/posts/:postId/unpin", requireAuth, requireGOD, async (req, res) => {
  try {
    await pool.query("UPDATE heavenly_post SET is_pinned = FALSE WHERE post_id = $1", [req.params.postId]);
    await logAdminAudit(req.god.god_id, "POST_UNPINNED", "HEAVENLY_POST", req.params.postId);
    return res.json({ message: "Post unpinned." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to unpin post." });
  }
});

router.delete("/whispers/:pmId", requireAuth, requireGOD, async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM private_message WHERE pm_id = $1 RETURNING pm_id", [req.params.pmId]);
    if (r.rows.length === 0) return res.status(404).json({ error: "Whisper not found." });
    await logAdminAudit(req.god.god_id, "WHISPER_DELETED", "PRIVATE_MESSAGE", req.params.pmId);
    return res.json({ message: "Whisper deleted." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete whisper." });
  }
});

// --- Banned Words & Prompt Injections ---

router.get("/bad-words", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query("SELECT word, created_at FROM banned_word ORDER BY word ASC");
  return res.json({ words: r.rows });
});

router.post("/bad-words", requireAuth, requireGOD, async (req, res) => {
  const word = String(req.body?.word || "").trim().toLowerCase().slice(0, 80);
  if (!word) return res.status(400).json({ error: "Word is required." });
  await pool.query(
    "INSERT INTO banned_word (word, added_by_god_id) VALUES ($1, $2) ON CONFLICT (word) DO NOTHING",
    [word, req.god.god_id]
  );
  await logAdminAudit(req.god.god_id, "BAD_WORD_ADDED", "BANNED_WORD", word);
  return res.status(201).json({ message: `Added "${word}" to banned words.` });
});

router.delete("/bad-words/:word", requireAuth, requireGOD, async (req, res) => {
  const word = String(req.params.word || "").trim().toLowerCase();
  await pool.query("DELETE FROM banned_word WHERE word = $1", [word]);
  await logAdminAudit(req.god.god_id, "BAD_WORD_REMOVED", "BANNED_WORD", word);
  return res.json({ message: `Removed "${word}".` });
});

router.get("/prompt-injections", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query(
    `SELECT pil.*, g.godname FROM prompt_injection_log pil LEFT JOIN god g ON g.god_id = pil.god_id ORDER BY pil.created_at DESC LIMIT 100`
  );
  return res.json({ logs: r.rows });
});

// --- DP Coupons CRUD ---

router.get("/coupons", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query("SELECT * FROM dp_coupon ORDER BY created_at DESC");
  return res.json({ coupons: r.rows });
});

router.post("/coupons", requireAuth, requireGOD, async (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase().slice(0, 40);
  const dpAmount = Number(req.body?.dp_amount || 0);
  const maxUses = Math.max(1, parseInt(String(req.body?.max_uses || "100"), 10) || 100);
  const expiresAt = req.body?.expires_at || null;
  if (!code || dpAmount <= 0) return res.status(400).json({ error: "Valid code and positive dp_amount required." });
  await pool.query(
    `INSERT INTO dp_coupon (code, dp_amount, max_uses, expires_at, created_by_god_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (code) DO UPDATE SET dp_amount = EXCLUDED.dp_amount, max_uses = EXCLUDED.max_uses, expires_at = EXCLUDED.expires_at`,
    [code, dpAmount, maxUses, expiresAt, req.god.god_id]
  );
  await logAdminAudit(req.god.god_id, "COUPON_SAVED", "DP_COUPON", code, { dp_amount: dpAmount, max_uses: maxUses });
  return res.status(201).json({ message: `Coupon ${code} saved.` });
});

router.delete("/coupons/:code", requireAuth, requireGOD, async (req, res) => {
  const code = String(req.params.code || "").trim().toUpperCase();
  await pool.query("DELETE FROM dp_coupon WHERE code = $1", [code]);
  await logAdminAudit(req.god.god_id, "COUPON_DELETED", "DP_COUPON", code);
  return res.json({ message: `Coupon ${code} deleted.` });
});

// --- System Telemetry, Audit Log, Failed Logins & Announcements ---

function safeDiskFree(targetPath) {
  try {
    if (!fs.existsSync(targetPath) || typeof fs.statfsSync !== "function") return null;
    const stats = fs.statfsSync(targetPath);
    return {
      path: targetPath,
      free_gb: Number(((stats.bavail * stats.bsize) / 1024 ** 3).toFixed(2)),
      total_gb: Number(((stats.blocks * stats.bsize) / 1024 ** 3).toFixed(2))
    };
  } catch (_) {
    return null;
  }
}

router.get("/system", requireAuth, requireGOD, async (_req, res) => {
  const ssdPath = path.resolve(__dirname, "../../uploads");
  const dDrivePath = "D:\\";
  return res.json({
    uptime_sec: Math.round(os.uptime()),
    process_uptime_sec: Math.round(process.uptime()),
    memory_total_gb: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
    memory_free_gb: Number((os.freemem() / 1024 ** 3).toFixed(2)),
    ssd: safeDiskFree(ssdPath),
    hdd: safeDiskFree(dDrivePath),
    node_version: process.version
  });
});

router.get("/audit-log", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query(
    `SELECT al.*, g.godname AS actor_godname
     FROM audit_log al
     LEFT JOIN god g ON g.god_id = al.actor_god_id
     ORDER BY al.created_at DESC
     LIMIT 150`
  );
  return res.json({ logs: r.rows });
});

router.get("/failed-logins", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query("SELECT * FROM failed_login_log ORDER BY created_at DESC LIMIT 100");
  return res.json({ logs: r.rows });
});

router.get("/announcements", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query("SELECT * FROM platform_announcement ORDER BY created_at DESC LIMIT 50");
  return res.json({ announcements: r.rows });
});

router.post("/announcements", requireAuth, requireGOD, async (req, res) => {
  const title = String(req.body?.title || "").trim().slice(0, 160);
  const message = String(req.body?.message || "").trim().slice(0, 1000);
  if (!title || !message) return res.status(400).json({ error: "Title and message are required." });
  const r = await pool.query(
    `INSERT INTO platform_announcement (title, message, created_by_god_id) VALUES ($1, $2, $3) RETURNING *`,
    [title, message, req.god.god_id]
  );
  await logAdminAudit(req.god.god_id, "ANNOUNCEMENT_CREATED", "ANNOUNCEMENT", r.rows[0].announcement_id, { title });
  return res.status(201).json({ announcement: r.rows[0] });
});

router.delete("/announcements/:id", requireAuth, requireGOD, async (req, res) => {
  await pool.query("DELETE FROM platform_announcement WHERE announcement_id = $1", [req.params.id]);
  return res.json({ message: "Announcement deleted." });
});

// --- Opt-in GOD-Only 2FA (TOTP), Sessions, Password Change & IP Blocklist ---

router.post("/2fa/setup", requireAuth, requireGOD, async (req, res) => {
  const secret = speakeasy.generateSecret({ name: `GOD'S TALES (${req.god.godname})` });
  await pool.query("UPDATE god SET totp_secret = $1 WHERE god_id = $2", [secret.base32, req.god.god_id]);
  const qrDataUrl = await QRCode.toDataURL(secret.otpauth_url);
  return res.json({ base32: secret.base32, otpauth_url: secret.otpauth_url, qr_data_url: qrDataUrl });
});

router.post("/2fa/enable", requireAuth, requireGOD, async (req, res) => {
  const code = String(req.body?.totp_code || "").trim();
  const r = await pool.query("SELECT totp_secret FROM god WHERE god_id = $1", [req.god.god_id]);
  const secret = r.rows[0]?.totp_secret;
  if (!secret) return res.status(400).json({ error: "Call /api/admin/2fa/setup first." });
  const ok = speakeasy.totp.verify({ secret, encoding: "base32", token: code, window: 1 });
  if (!ok) return res.status(400).json({ error: "Invalid 6-digit TOTP code." });
  await pool.query("UPDATE god SET totp_enabled = TRUE WHERE god_id = $1", [req.god.god_id]);
  await logAdminAudit(req.god.god_id, "2FA_ENABLED", "GOD", req.god.god_id);
  return res.json({ message: "GOD 2FA enabled." });
});

router.post("/2fa/disable", requireAuth, requireGOD, async (req, res) => {
  await pool.query("UPDATE god SET totp_enabled = FALSE, totp_secret = NULL WHERE god_id = $1", [req.god.god_id]);
  await logAdminAudit(req.god.god_id, "2FA_DISABLED", "GOD", req.god.god_id);
  return res.json({ message: "GOD 2FA disabled." });
});

router.get("/sessions", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query(
    `SELECT s.session_id, s.god_id, g.godname, s.platform, s.device_label, s.created_at, s.last_used_at, s.expires_at
     FROM user_session s
     JOIN god g ON g.god_id = s.god_id
     WHERE s.revoked_at IS NULL AND s.expires_at > NOW()
     ORDER BY s.last_used_at DESC
     LIMIT 100`
  );
  return res.json({ sessions: r.rows });
});

router.post("/sessions/kick-all", requireAuth, requireGOD, async (req, res) => {
  await pool.query("UPDATE user_session SET revoked_at = NOW() WHERE revoked_at IS NULL AND god_id != $1", [req.god.god_id]);
  await logAdminAudit(req.god.god_id, "SESSIONS_KICKED_ALL", "SYSTEM", "ALL");
  return res.json({ message: "All other active sessions revoked." });
});

router.post("/change-password", requireAuth, requireGOD, async (req, res) => {
  const currentPassword = String(req.body?.current_password || "");
  const newPassword = String(req.body?.new_password || "");
  if (newPassword.length < 8) return res.status(400).json({ error: "New password must be at least 8 characters." });
  const r = await pool.query("SELECT weakness_hash FROM god WHERE god_id = $1", [req.god.god_id]);
  const ok = await bcrypt.compare(currentPassword, r.rows[0]?.weakness_hash || "");
  if (!ok) return res.status(401).json({ error: "Current password is incorrect." });
  const hash = await bcrypt.hash(newPassword, 10);
  await pool.query("UPDATE god SET weakness_hash = $1 WHERE god_id = $2", [hash, req.god.god_id]);
  await pool.query("UPDATE user_session SET revoked_at = NOW() WHERE god_id = $1 AND revoked_at IS NULL", [req.god.god_id]);
  await logAdminAudit(req.god.god_id, "GOD_PASSWORD_CHANGED", "GOD", req.god.god_id);
  return res.json({ message: "GOD password changed. Please sign in again." });
});

router.get("/blocked-ips", requireAuth, requireGOD, async (_req, res) => {
  const r = await pool.query("SELECT * FROM blocked_ip ORDER BY created_at DESC");
  return res.json({ blocked_ips: r.rows });
});

router.post("/blocked-ips", requireAuth, requireGOD, async (req, res) => {
  const ip = String(req.body?.ip_address || "").trim().slice(0, 64);
  const reason = String(req.body?.reason || "Blocked by GOD").trim().slice(0, 240);
  if (!ip) return res.status(400).json({ error: "ip_address is required." });
  await pool.query(
    "INSERT INTO blocked_ip (ip_address, reason, blocked_by_god_id) VALUES ($1, $2, $3) ON CONFLICT (ip_address) DO UPDATE SET reason = EXCLUDED.reason",
    [ip, reason, req.god.god_id]
  );
  await logAdminAudit(req.god.god_id, "IP_BLOCKED", "IP", ip, { reason });
  return res.status(201).json({ message: `Blocked IP ${ip}.` });
});

router.delete("/blocked-ips/:ip", requireAuth, requireGOD, async (req, res) => {
  await pool.query("DELETE FROM blocked_ip WHERE ip_address = $1", [decodeURIComponent(req.params.ip)]);
  await logAdminAudit(req.god.god_id, "IP_UNBLOCKED", "IP", req.params.ip);
  return res.json({ message: "IP unblocked." });
});

// --- Ex Machina AI Resident Control (GOD Only) ---

router.get("/ex-machina", requireAuth, requireGOD, async (_req, res) => {
  try {
    const ex = require("../utils/exMachinaRunner");
    const status = await ex.getExMachinaStatus();
    return res.json({ ...status, allowed_actions: ex.ALLOWED_TRIGGER_ACTIONS });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load Ex Machina status." });
  }
});

router.post("/ex-machina/control", requireAuth, requireGOD, async (req, res) => {
  try {
    const action = String(req.body?.action || "").trim().toUpperCase();
    const ex = require("../utils/exMachinaRunner");
    const port = process.env.PORT || 4000;
    if (action === "START") {
      await ex.startExMachina({ port, force: true });
    } else if (action === "STOP") {
      ex.stopExMachina();
    } else if (action === "RESTART_BOT") {
      await ex.restartBotOnly({ port });
    } else if (action === "RESTART") {
      await ex.restartExMachina({ port });
    } else if (action === "CLEAR_LOGS") {
      ex.clearExMachinaLogs();
    } else if (action === "RESET_SEEN") {
      ex.resetExMachinaSeen();
    } else {
      return res.status(400).json({ error: "Invalid control action." });
    }
    await logAdminAudit(req.god.god_id, `EX_MACHINA_${action}`, "EX_MACHINA", "LOCAL_BOT");
    return res.json({ message: `Ex Machina ${action} executed.` });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Control action failed." });
  }
});

router.patch("/ex-machina/config", requireAuth, requireGOD, async (req, res) => {
  try {
    const ex = require("../utils/exMachinaRunner");
    const patch = req.body?.config || {};
    const shouldRestart = req.body?.restart !== false;
    const result = ex.updateExMachinaConfig(patch);
    if (shouldRestart) {
      await ex.restartBotOnly({ port: process.env.PORT || 4000 });
    }
    await logAdminAudit(req.god.god_id, "EX_MACHINA_CONFIG_UPDATED", "EX_MACHINA", "LOCAL_BOT", {
      keys: result.updatedKeys,
      restarted: shouldRestart
    });
    return res.json({
      message: `Saved ${result.updatedKeys.length} setting(s)${shouldRestart ? " and restarted bot" : ""}.`,
      ...result
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update Ex Machina config." });
  }
});

router.post("/ex-machina/trigger", requireAuth, requireGOD, async (req, res) => {
  try {
    const ex = require("../utils/exMachinaRunner");
    const entry = ex.enqueueExMachinaCommand(req.body || {});
    await logAdminAudit(req.god.god_id, "EX_MACHINA_TRIGGER", "EX_MACHINA", entry.action, {
      id: entry.id,
      topic: entry.topic,
      targetName: entry.targetName,
      worldName: entry.worldName
    });
    return res.status(202).json({
      message: `Queued ${entry.action} for Ex Machina (runs within ~3s).`,
      command: entry
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to queue Ex Machina action." });
  }
});

module.exports = router;
