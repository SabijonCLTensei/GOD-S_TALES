const express = require("express");
const bcrypt = require("bcryptjs");
const speakeasy = require("speakeasy");
const { rateLimit } = require("express-rate-limit");
const { pool, withTransaction } = require("../config/db");
const { getAccountMediaUrls, removeAccountMediaFiles } = require("../utils/deleteAccountMedia");
const {
  createGodSession,
  setSessionCookie,
  clearSessionCookie,
  requireAuth
} = require("../middleware/auth");

const router = express.Router();
const loginAttempts = new Map();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many failed sign-in requests. Try again in 15 minutes." }
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many registration requests. Try again later." }
});

function normalizeName(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

function containsDangerousKey(value) {
  if (!value || typeof value !== "object") return false;
  return Object.keys(value).some((key) =>
    ["__proto__", "prototype", "constructor"].includes(key.toLowerCase())
  );
}

// POST /api/auth/register — "Register as God"
router.post("/register", registrationLimiter, async (req, res) => {
  try {
    if (containsDangerousKey(req.body)) {
      return res.status(400).json({ error: "Invalid registration fields." });
    }
    const { email, godname, weakness, domain_name, concept_id, concept_name, platform, device_label, age_confirmed, privacy_consent, terms_consent } = req.body;
    if (!email || !godname || !weakness || (!concept_id && !concept_name)) {
      return res.status(400).json({ error: "Email, Godname, Weakness (password), and a valid Primary Concept are required." });
    }
    if (age_confirmed !== true) {
      return res.status(400).json({ error: "You must confirm that you are at least 18 years old to use this service." });
    }
    if (privacy_consent !== true || terms_consent !== true) {
      return res.status(400).json({ error: "Privacy Policy and Terms of Service consent are required." });
    }
    if (String(weakness).length < 6) {
      return res.status(400).json({ error: "Weakness must be at least 6 characters." });
    }
    const cleanGodname = normalizeName(godname);
    if (cleanGodname.length < 3 || cleanGodname.length > 20) {
      return res.status(400).json({ error: "Godname must be between 3 and 20 characters." });
    }
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(cleanGodname)) {
      return res.status(400).json({ error: "Godname contains unsupported characters." });
    }
    if (/https?:|script|<[^>]*>/i.test(cleanGodname)) {
      return res.status(400).json({ error: "Godname contains unsafe text." });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      return res.status(400).json({ error: "A valid email address is required." });
    }

    const result = await withTransaction(async (client) => {
      const conceptQuery = concept_id
        ? await client.query("SELECT * FROM concept WHERE concept_id = $1 AND status = 'APPROVED' AND is_admin_only = FALSE", [concept_id])
        : await client.query("SELECT * FROM concept WHERE LOWER(name) = LOWER($1) AND status = 'APPROVED' AND is_admin_only = FALSE", [concept_name.trim()]);

      if (conceptQuery.rows.length === 0) {
        const err = new Error("Selected Concept is not in the approved Concept Dictionary.");
        err.status = 400;
        throw err;
      }
      const primaryConcept = conceptQuery.rows[0];

      const weaknessHash = await bcrypt.hash(weakness, 10);
      const finalDomainName = normalizeName(domain_name) || `${cleanGodname}'s Domain`;
      if (finalDomainName.length > 100) {
        const err = new Error("Domain name must be 100 characters or fewer.");
        err.status = 400;
        throw err;
      }

      const godRes = await client.query(
        `INSERT INTO god (email, godname, weakness_hash, domain_name, role, is_admin)
         VALUES ($1, $2, $3, $4, 'USER', FALSE)
         RETURNING god_id, email, godname, domain_name, domain_rename_count, role, is_admin, admin_aspect, created_at`,
        [cleanEmail, cleanGodname, weaknessHash, finalDomainName]
      );
      const newGod = godRes.rows[0];

      await client.query(
        `INSERT INTO god_profile (god_id, bio) VALUES ($1, $2)`,
        [newGod.god_id, `Sovereign of ${primaryConcept.name} and architect of ${finalDomainName}.`]
      );

      await client.query(
        `INSERT INTO god_concept (god_id, concept_id, association_role) VALUES ($1, $2, 'PRIMARY')`,
        [newGod.god_id, primaryConcept.concept_id]
      );

      await client.query(
        `INSERT INTO dp_account (god_id, balance, total_earned) VALUES ($1, 200.00, 200.00)`,
        [newGod.god_id]
      );
      await client.query(
        `INSERT INTO dp_transaction (tx_type, recipient_god_id, recipient_credit, newly_issued_amount, note)
         VALUES ('GENESIS_GRANT', $1, 200.00, 200.00, 'Initial Divine Power awakening grant')`,
        [newGod.god_id]
      );

      return {
        god: {
          ...newGod,
          bio: `Sovereign of ${primaryConcept.name} and architect of ${finalDomainName}.`,
          avatar_url: "",
          cover_url: "",
          aura_theme: "CELESTIAL_GOLD",
          dp_balance: "200.00"
        },
        primaryConcept
      };
    });

    const { token, sessionId } = await createGodSession(result.god, req, platform || "WEB", device_label || "");
    setSessionCookie(req, res, token);
    return res.status(201).json({
      message: "Ascension complete. Entering your Domain.",
      token,
      session_id: sessionId,
      god: result.god,
      primary_concept: result.primaryConcept
    });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "Godname, Email, or Domain name is already claimed." });
    }
    return res.status(err.status || 500).json({ error: err.message || "Registration failed." });
  }
});

// POST /api/auth/login — "Enter Domain"
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { godname, weakness, platform, device_label, totp_code } = req.body;
    if (!godname || !weakness) {
      return res.status(400).json({ error: "Godname (or Email) and Weakness are required." });
    }
    const clientIp = String(req.headers["cf-connecting-ip"] || req.ip || "").split(",")[0].trim().slice(0, 64);
    const identityKey = normalizeName(godname).toLowerCase();
    const now = Date.now();
    const entry = loginAttempts.get(identityKey) || { count: 0, lockedUntil: 0 };
    if (entry.lockedUntil > now) {
      const waitSeconds = Math.ceil((entry.lockedUntil - now) / 1000);
      return res.status(429).json({ error: `Too many login attempts. Try again in ${waitSeconds} seconds.` });
    }
    if (entry.lockedUntil && entry.lockedUntil <= now) {
      entry.count = 0;
      entry.lockedUntil = 0;
    }

    const logFailure = (reason) => {
      pool.query(
        `INSERT INTO failed_login_log (identifier, ip_address, reason) VALUES ($1, $2, $3)`,
        [identityKey.slice(0, 255), clientIp, String(reason).slice(0, 120)]
      ).catch(() => {});
    };

    const resGod = await pool.query(
      `SELECT g.*, p.bio, p.avatar_url, p.cover_url, p.aura_theme, dp.balance AS dp_balance
       FROM god g
       LEFT JOIN god_profile p ON p.god_id = g.god_id
       LEFT JOIN dp_account dp ON dp.god_id = g.god_id
       WHERE LOWER(g.godname) = LOWER($1) OR LOWER(g.email) = LOWER($1)`,
      [godname.trim()]
    );
    if (resGod.rows.length === 0) {
      entry.count += 1;
      if (entry.count >= 5) entry.lockedUntil = now + 15 * 60 * 1000;
      loginAttempts.set(identityKey, entry);
      logFailure("UNKNOWN_ACCOUNT");
      return res.status(401).json({ error: "Unknown Godname or invalid Weakness." });
    }

    const god = resGod.rows[0];
    if (god.locked_until && new Date(god.locked_until).getTime() > now) {
      const waitMins = Math.ceil((new Date(god.locked_until).getTime() - now) / 60000);
      return res.status(429).json({ error: `Account temporarily locked. Try again in ${waitMins} minute(s).` });
    }
    if (god.banned_until && new Date(god.banned_until).getTime() > now) {
      return res.status(403).json({
        error: `Account banned until ${new Date(god.banned_until).toISOString()}${god.ban_reason ? `: ${god.ban_reason}` : "."}`
      });
    }
    if (god.status !== "ACTIVE") {
      return res.status(403).json({ error: `Account status is ${god.status}.` });
    }

    const valid = await bcrypt.compare(weakness, god.weakness_hash);
    if (!valid) {
      entry.count += 1;
      if (entry.count >= 5) entry.lockedUntil = now + 15 * 60 * 1000;
      loginAttempts.set(identityKey, entry);
      const nextCount = Number(god.failed_login_count || 0) + 1;
      const shouldLock = nextCount >= 5;
      pool.query(
        `UPDATE god SET failed_login_count = $1, locked_until = $2 WHERE god_id = $3`,
        [shouldLock ? 0 : nextCount, shouldLock ? new Date(now + 15 * 60 * 1000).toISOString() : null, god.god_id]
      ).catch(() => {});
      logFailure(shouldLock ? "LOCKED_AFTER_5_ATTEMPTS" : "INVALID_PASSWORD");
      return res.status(401).json({ error: "Unknown Godname or invalid Weakness." });
    }

    // Opt-in GOD-only TOTP 2FA verification
    const isGodRole = Boolean(god.is_admin || String(god.role || "").toUpperCase() === "GOD");
    if (isGodRole && god.totp_enabled && god.totp_secret) {
      if (!totp_code) {
        return res.status(401).json({ error: "6-digit 2FA code required.", requires_2fa: true });
      }
      const totpOk = speakeasy.totp.verify({
        secret: god.totp_secret,
        encoding: "base32",
        token: String(totp_code).trim(),
        window: 1
      });
      if (!totpOk) {
        logFailure("INVALID_2FA_CODE");
        return res.status(401).json({ error: "Invalid 2FA code.", requires_2fa: true });
      }
    }

    loginAttempts.delete(identityKey);
    pool.query(
      `UPDATE god SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW(), last_login_ip = $1 WHERE god_id = $2`,
      [clientIp, god.god_id]
    ).catch(() => {});

    const { token, sessionId } = await createGodSession(god, req, platform || "WEB", device_label || "");
    setSessionCookie(req, res, token);
    delete god.weakness_hash;
    delete god.totp_secret;
    return res.json({
      message: "Welcome back to your Domain.",
      token,
      session_id: sessionId,
      god
    });
  } catch (err) {
    console.error("[POST /api/auth/login]", err);
    return res.status(500).json({ error: "Failed to enter Domain." });
  }
});

// POST /api/auth/logout — Revoke current session & clear HttpOnly cookie
router.post("/logout", async (req, res) => {
  try {
    const { extractToken, verifyTokenAndSession } = require("../middleware/auth");
    const { token } = extractToken(req);
    if (token) {
      const decoded = await verifyTokenAndSession(token);
      if (decoded?.sid) {
        await pool.query(
          "UPDATE user_session SET revoked_at = NOW() WHERE session_id = $1 AND god_id = $2",
          [decoded.sid, decoded.god_id]
        ).catch(() => {});
      }
    }
    clearSessionCookie(req, res);
    return res.json({ message: "Signed out cleanly." });
  } catch (err) {
    clearSessionCookie(req, res);
    return res.status(500).json({ error: "Failed to sign out." });
  }
});

// GET /api/auth/sessions — List active sessions for caller (never exposes tokens/hashes)
router.get("/sessions", requireAuth, async (req, res) => {
  try {
    const rows = await pool.query(
      `SELECT session_id, platform, device_label, created_at, last_used_at, expires_at,
              (session_id = $2) AS is_current
       FROM user_session
       WHERE god_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY last_used_at DESC`,
      [req.god.god_id, req.god.sid || null]
    );
    return res.json({ sessions: rows.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load active sessions." });
  }
});

// DELETE /api/auth/sessions/:sessionId — Revoke one of caller's sessions
router.delete("/sessions/:sessionId", requireAuth, async (req, res) => {
  try {
    const upd = await pool.query(
      `UPDATE user_session SET revoked_at = NOW()
       WHERE session_id = $1 AND god_id = $2 AND revoked_at IS NULL
       RETURNING session_id`,
      [req.params.sessionId, req.god.god_id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Session not found." });
    if (req.god.sid === req.params.sessionId) {
      clearSessionCookie(req, res);
    }
    return res.json({ message: "Session revoked." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to revoke session." });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  try {
    const godRes = await pool.query(
      `SELECT g.god_id, g.email, g.godname, g.domain_name, g.domain_rename_count, g.is_admin, g.admin_aspect,
              p.bio, p.avatar_url, p.cover_url, p.aura_theme, p.profile_visibility, p.concept_visibility,
              dp.balance AS dp_balance
       FROM god g
       LEFT JOIN god_profile p ON p.god_id = g.god_id
       LEFT JOIN dp_account dp ON dp.god_id = g.god_id
       WHERE g.god_id = $1`,
      [req.god.god_id]
    );
    if (godRes.rows.length === 0) return res.status(404).json({ error: "God not found." });
    return res.json({ god: godRes.rows[0], session_id: req.god.sid || null });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load God profile." });
  }
});

// DELETE /api/auth/account — Permanently close caller account and remove personal data
router.delete("/account", requireAuth, async (req, res) => {
  try {
    const godId = req.god.god_id;
    const confirmation = String(req.body?.confirmation || "").trim();
    if (confirmation !== "DELETE MY ACCOUNT") {
      return res.status(400).json({ error: "Type DELETE MY ACCOUNT to confirm." });
    }
    const accountMediaUrls = await getAccountMediaUrls(godId);

    await withTransaction(async (client) => {
      if (req.god.is_admin) {
        const admins = await client.query(
          "SELECT COUNT(*)::int AS count FROM god WHERE is_admin = TRUE AND status = 'ACTIVE'"
        );
        if (admins.rows[0].count <= 1) {
          const err = new Error("The last active admin account cannot be deleted.");
          err.status = 409;
          throw err;
        }
      }

      const deleted = await client.query(
        "DELETE FROM god WHERE god_id = $1 RETURNING god_id",
        [godId]
      );
      if (deleted.rows.length !== 1) {
        const err = new Error("Account was not found or was already deleted.");
        err.status = 404;
        throw err;
      }
    });

    clearSessionCookie(req, res);
    let cleanupFailures = [];
    try {
      cleanupFailures = await removeAccountMediaFiles(accountMediaUrls);
    } catch (cleanupError) {
      console.error("[DELETE /api/auth/account] Media cleanup failed:", cleanupError);
      cleanupFailures = [cleanupError];
    }
    if (cleanupFailures.length > 0) {
      console.error(`[DELETE /api/auth/account] ${cleanupFailures.length} active media file(s) need manual cleanup.`);
      return res.status(202).json({
        message: "Account and database records were deleted, but some active media files need administrator cleanup.",
        media_cleanup_pending: cleanupFailures.length
      });
    }
    return res.json({
      message: "Account-linked database records and unshared active media files were deleted. Manual backup copies may remain."
    });
  } catch (err) {
    console.error("[DELETE /api/auth/account]", err);
    return res.status(err.status || 500).json({ error: err.status ? err.message : "Failed to delete account." });
  }
});

module.exports = router;
