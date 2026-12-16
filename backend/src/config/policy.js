const { pool } = require("./db");

// Default fallback configuration matching Open Decisions OD-01 through OD-10
const DEFAULT_POLICIES = {
  "OD-01_WORLD_CREATE_THRESHOLDS": { min_angels: 500, min_dp: 5000, free_first_world: true },
  "OD-02_WORLD_CREATE_LOGIC": { operator: "OR" },
  "OD-03_ANGEL_FOLLOW_COST": { dp_cost: 50 },
  "OD-04_POST_REWARD": { text_dp: 0.1, media_dp: 0.1, daily_cap_dp: 25 },
  "OD-05_DOMAIN_RENAME": { free_edits: 1, dp_cost: 500, alt_angel_threshold: 50 },
  "OD-06_GIFT_10X_LIMITS": { multiplier: 10, min_spend: 1, max_per_tx: 100, daily_spend_cap: 500 },
  "OD-07_UNFOLLOW_CONCEPT_BEHAVIOR": { deactivate_active_link: true, retain_history: true },
  "OD-08_CONCEPT_COMBINATION_AUTH": { require_approved_inputs: true, admin_approval_for_new: true },
  "OD-09_WORLD_SUCCESSION_DAYS": { inactivity_days: 180 },
  "OD-10_MEDIA_LIMITS": { max_mb: 100, allowed_types: ["IMAGE", "VIDEO", "DOCUMENT"] }
};

async function getPolicy(key, client = pool) {
  try {
    const res = await client.query("SELECT setting_value FROM platform_setting WHERE setting_key = $1", [key]);
    if (res.rows.length > 0) return res.rows[0].setting_value;
  } catch (_) {
    // Fallback if DB is initializing
  }
  return DEFAULT_POLICIES[key] || {};
}

async function getAllPolicies(client = pool) {
  const merged = { ...DEFAULT_POLICIES };
  try {
    const res = await client.query("SELECT setting_key, setting_value FROM platform_setting");
    for (const row of res.rows) {
      merged[row.setting_key] = row.setting_value;
    }
  } catch (_) {}
  return merged;
}

module.exports = { DEFAULT_POLICIES, getPolicy, getAllPolicies };
