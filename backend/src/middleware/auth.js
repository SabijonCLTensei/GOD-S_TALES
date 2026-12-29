const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { pool } = require("../config/db");

const JWT_SECRET = process.env.JWT_SECRET || "change_this_divine_jwt_secret_in_production";
if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error("JWT_SECRET must be set to at least 32 characters in production.");
}
const SESSION_COOKIE_NAME = "gt_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const lastSeenByGodId = new Map(); // godId -> epoch ms

function hashSessionToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

function parseCookies(cookieHeader) {
  const out = {};
  const raw = String(cookieHeader || "");
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch (_) {
      out[key] = val;
    }
  }
  return out;
}

function extractToken(req) {
  const header = req?.headers?.authorization || "";
  if (header.startsWith("Bearer ")) {
    const t = header.slice(7).trim();
    if (t && t !== "null" && t !== "undefined") return { token: t, source: "bearer" };
  }
  const cookies = parseCookies(req?.headers?.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: "cookie" };
  }
  if (req?.body?.auth_token && typeof req.body.auth_token === "string") {
    return { token: req.body.auth_token.trim(), source: "body" };
  }
  return { token: null, source: null };
}

function setSessionCookie(req, res, token) {
  const isHttps = Boolean(req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.COOKIE_SECURE === "true");
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps) attrs.push("Secure");
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearSessionCookie(req, res) {
  const isHttps = Boolean(req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.COOKIE_SECURE === "true");
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ];
  if (isHttps) attrs.push("Secure");
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function touchGodPresence(godId) {
  if (!godId) return;
  lastSeenByGodId.set(String(godId), Date.now());
  if (lastSeenByGodId.size > 5000) {
    const oldestKey = lastSeenByGodId.keys().next().value;
    if (oldestKey) lastSeenByGodId.delete(oldestKey);
  }
}

function isGodOnline(godId, windowMs = 120_000) {
  if (!godId) return false;
  const ts = lastSeenByGodId.get(String(godId));
  return Boolean(ts && Date.now() - ts <= windowMs);
}

function getGodLastSeenAt(godId) {
  if (!godId) return null;
  const ts = lastSeenByGodId.get(String(godId));
  return ts ? new Date(ts).toISOString() : null;
}

function signGodToken(god, sessionId = null) {
  const resolvedRole = god.role || (god.is_admin ? "GOD" : "USER");
  const payload = {
    god_id: god.god_id,
    godname: god.godname,
    role: resolvedRole,
    is_admin: Boolean(god.is_admin || resolvedRole === "GOD"),
    admin_aspect: god.admin_aspect || null
  };
  if (sessionId) payload.sid = sessionId;
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d", algorithm: "HS256" });
}

async function createGodSession(god, req, platform = "WEB", deviceLabel = "") {
  const sessionId = crypto.randomUUID();
  const cleanPlatform = ["WEB", "ANDROID", "API"].includes(String(platform || "").toUpperCase())
    ? String(platform).toUpperCase()
    : "WEB";
  const label = String(deviceLabel || req?.headers?.["user-agent"] || "").slice(0, 120);
  const token = signGodToken(god, sessionId);
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  try {
    await pool.query(
      `INSERT INTO user_session (session_id, god_id, token_hash, platform, device_label, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [sessionId, god.god_id, tokenHash, cleanPlatform, label, expiresAt.toISOString()]
    );
  } catch (err) {
    console.error("[AUTH] Failed to persist user_session:", err.message);
  }

  return { token, sessionId, expiresAt };
}

async function verifyTokenAndSession(token) {
  if (!token) return null;
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
  } catch (_) {
    return null;
  }
  if (decoded?.sid) {
    try {
      const sRes = await pool.query(
        `SELECT session_id, revoked_at, expires_at
         FROM user_session
         WHERE session_id = $1 AND god_id = $2`,
        [decoded.sid, decoded.god_id]
      );
      if (sRes.rows.length > 0) {
        const s = sRes.rows[0];
        if (s.revoked_at) return null;
        if (new Date(s.expires_at).getTime() <= Date.now()) return null;
        pool.query("UPDATE user_session SET last_used_at = NOW() WHERE session_id = $1", [s.session_id]).catch(() => {});
      }
    } catch (_) {
      // Allow stateless JWT verification if session table lookup transiently fails
    }
  }
  return decoded;
}

async function requireAuth(req, res, next) {
  const { token } = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: "Authentication required to enter this Domain." });
  }
  const decoded = await verifyTokenAndSession(token);
  if (!decoded) {
    return res.status(401).json({ error: "Invalid, revoked, or expired divine session token." });
  }
  req.god = decoded;
  req.authToken = token;
  touchGodPresence(req.god.god_id);
  return next();
}

async function optionalAuth(req, _res, next) {
  const { token } = extractToken(req);
  if (token) {
    const decoded = await verifyTokenAndSession(token);
    if (decoded) {
      req.god = decoded;
      req.authToken = token;
      touchGodPresence(req.god.god_id);
    }
  }
  return next();
}

function requireAdmin(req, res, next) {
  const role = String(req.god?.role || "").toUpperCase();
  if (!req.god || (!req.god.is_admin && role !== "GOD")) {
    return res.status(403).json({ error: "Platform Administrator (GOD) authority required." });
  }
  return next();
}

const requireGOD = requireAdmin;

function requireModerator(req, res, next) {
  const role = String(req.god?.role || "").toUpperCase();
  if (!req.god || (!req.god.is_admin && role !== "GOD" && role !== "MODERATOR")) {
    return res.status(403).json({ error: "Moderator or GOD authority required." });
  }
  return next();
}

async function checkBlockedIp(req, res, next) {
  try {
    const ip = String(req.ip || req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (!ip) return next();
    const hit = await pool.query("SELECT ip_address FROM blocked_ip WHERE ip_address = $1 LIMIT 1", [ip]);
    if (hit.rows.length > 0) {
      return res.status(403).json({ error: "Access denied from this IP address." });
    }
  } catch (_) {
    // Do not break requests if table is not yet initialized in unit test bootstrap
  }
  return next();
}

/**
 * Confirmed Decision #7: Avatar Anonymity Sanitizer
 * Strips god_id and godname from Avatar DTOs unless is_identity_revealed is TRUE
 * OR the requester is the owning God themselves.
 */
function sanitizeAvatarDTO(row, requesterGodId = null) {
  const isOwner = requesterGodId && row.god_id === requesterGodId;
  const isRevealed = Boolean(row.is_identity_revealed);

  return {
    avatar_id: row.avatar_id,
    world_id: row.world_id,
    avatar_name: row.avatar_name,
    avatar_url: row.avatar_url,
    character_bio: row.character_bio,
    self_status: row.self_status,
    assigned_concept_id: row.assigned_concept_id,
    assigned_concept_name: row.assigned_concept_name || null,
    role_name: row.role_name || null,
    member_status: row.member_status || null,
    is_identity_revealed: isRevealed,
    revealed_at: isRevealed ? row.revealed_at : null,
    revealed_god: (isRevealed || isOwner)
      ? { god_id: row.god_id, godname: row.godname }
      : null,
    is_mine: Boolean(isOwner),
    created_at: row.created_at
  };
}

module.exports = {
  SESSION_COOKIE_NAME,
  parseCookies,
  extractToken,
  setSessionCookie,
  clearSessionCookie,
  hashSessionToken,
  signGodToken,
  createGodSession,
  verifyTokenAndSession,
  requireAuth,
  optionalAuth,
  requireAdmin,
  requireGOD,
  requireModerator,
  checkBlockedIp,
  sanitizeAvatarDTO,
  touchGodPresence,
  isGodOnline,
  getGodLastSeenAt
};
