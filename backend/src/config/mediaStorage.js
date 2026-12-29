const fs = require("fs");
const path = require("path");
const { pool } = require("./db");

const STORAGE_SETTING_KEY = "MEDIA_STORAGE_ADMIN_CONFIG";

function getConfiguredUploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, "../../uploads"));
}

function getStorageRoot() {
  return path.resolve(process.env.MEDIA_STORAGE_ROOT || path.dirname(getConfiguredUploadDir()));
}

function isWithinDirectory(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function assertNoPathTraversal(relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    const error = new Error("Choose a non-empty folder path relative to the configured storage root.");
    error.status = 400;
    throw error;
  }
  const normalized = relativePath.trim().replace(/[\\/]+/g, path.sep);
  if (
    path.isAbsolute(normalized) ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.split(path.sep).some((part) => part === ".." || part === "." || part.includes("\0"))
  ) {
    const error = new Error("Storage folder must be a safe relative path without dot segments.");
    error.status = 400;
    throw error;
  }
  return normalized;
}

function resolveStoragePath(relativePath) {
  const safeRelative = assertNoPathTraversal(relativePath);
  const root = getStorageRoot();
  const absolute = path.resolve(root, safeRelative);
  if (!isWithinDirectory(root, absolute)) {
    throw new Error("Storage folder must stay inside the configured storage root.");
  }
  return absolute;
}

function assertNoSymlinkPath(target) {
  const root = getStorageRoot();
  const absolute = path.resolve(target);
  if (!isWithinDirectory(root, absolute)) {
    throw new Error("Storage path escaped the configured storage root.");
  }
  try {
    const rootStat = fs.lstatSync(root);
    if (rootStat.isSymbolicLink() || (rootStat.isDirectory() && (rootStat.attributes & 0x400))) {
      throw new Error("The configured storage root cannot be a symbolic link or junction.");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let current = root;
  const relative = path.relative(root, absolute);
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    try {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || (stat.isDirectory() && (stat.attributes & 0x400))) {
        throw new Error("Storage folders cannot contain symbolic links or junctions.");
      }
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
  }
}

function defaultConfig() {
  const root = getStorageRoot();
  const active = getConfiguredUploadDir();
  if (!isWithinDirectory(root, active)) {
    throw new Error("UPLOAD_DIR must be inside MEDIA_STORAGE_ROOT before admin storage management can be used.");
  }
  return {
    active_relative_path: path.relative(root, active).split(path.sep).join("/"),
    backup_relative_path: "",
    last_backup_relative_path: "",
    last_backup_at: null
  };
}

async function getStorageConfig() {
  const defaults = defaultConfig();
  const result = await pool.query(
    "SELECT setting_value FROM platform_setting WHERE setting_key = $1 LIMIT 1",
    [STORAGE_SETTING_KEY]
  );
  const saved = result.rows[0]?.setting_value || {};
  const config = { ...defaults, ...saved };
  resolveStoragePath(config.active_relative_path);
  if (config.backup_relative_path) resolveStoragePath(config.backup_relative_path);
  if (config.last_backup_relative_path) resolveStoragePath(config.last_backup_relative_path);
  return config;
}

async function getActiveUploadDir() {
  const config = await getStorageConfig();
  const active = resolveStoragePath(config.active_relative_path);
  assertNoSymlinkPath(active);
  return active;
}

async function saveStorageConfig(client, config, adminGodId) {
  const result = await client.query(
    `INSERT INTO platform_setting (setting_key, setting_value, description, updated_by, updated_at)
     VALUES ($1, $2::jsonb, $3, $4, NOW())
     ON CONFLICT (setting_key) DO UPDATE
     SET setting_value = EXCLUDED.setting_value,
         description = EXCLUDED.description,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
     RETURNING setting_value`,
    [
      STORAGE_SETTING_KEY,
      JSON.stringify(config),
      "Admin-managed relative upload backup and active storage folders.",
      adminGodId
    ]
  );
  return result.rows[0].setting_value;
}

module.exports = {
  STORAGE_SETTING_KEY,
  assertNoSymlinkPath,
  defaultConfig,
  getActiveUploadDir,
  getStorageConfig,
  getStorageRoot,
  isWithinDirectory,
  resolveStoragePath,
  saveStorageConfig
};
