const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "change_this_divine_jwt_secret_in_production";
const lastSeenByGodId = new Map(); // godId -> epoch ms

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

function signGodToken(god) {
  return jwt.sign(
    {
      god_id: god.god_id,
      godname: god.godname,
      is_admin: Boolean(god.is_admin),
      admin_aspect: god.admin_aspect || null
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Authentication required to enter this Domain." });
  }
  try {
    req.god = jwt.verify(token, JWT_SECRET);
    touchGodPresence(req.god.god_id);
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired divine session token." });
  }
}

function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token) {
    try {
      req.god = jwt.verify(token, JWT_SECRET);
      touchGodPresence(req.god.god_id);
    } catch (_) {}
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.god || !req.god.is_admin) {
    return res.status(403).json({ error: "Platform Administrator authority required." });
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
    // Strictly omit God identity unless explicitly revealed or viewed by owning God
    revealed_god: (isRevealed || isOwner)
      ? { god_id: row.god_id, godname: row.godname }
      : null,
    is_mine: Boolean(isOwner),
    created_at: row.created_at
  };
}

module.exports = {
  signGodToken,
  requireAuth,
  optionalAuth,
  requireAdmin,
  sanitizeAvatarDTO,
  touchGodPresence,
  isGodOnline,
  getGodLastSeenAt
};
