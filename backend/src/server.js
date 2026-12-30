const express = require("express");
const path = require("path");
const crypto = require("crypto");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const { WebSocketServer } = require("ws");
require("dotenv").config();

const { pool } = require("./config/db");
const { requireAuth, verifyTokenAndSession, parseCookies, SESSION_COOKIE_NAME, touchGodPresence, checkBlockedIp } = require("./middleware/auth");
const authRoutes = require("./routes/auth");
const domainRoutes = require("./routes/domain");
const conceptRoutes = require("./routes/concepts");
const socialRoutes = require("./routes/social");
const dpRoutes = require("./routes/dp");
const worldRoutes = require("./routes/worlds");
const avatarRoutes = require("./routes/avatars");
const contentRoutes = require("./routes/content");
const heavenlyRoutes = require("./routes/heavenly");
const adminRoutes = require("./routes/admin");
const godsRoutes = require("./routes/gods");
const reportRoutes = require("./routes/reports");
const uploadRoutes = require("./routes/uploads");
const gameRoutes = require("./routes/games");
const vaultRoutes = require("./routes/vault");
const liveRoutes = require("./routes/live");
const storiesRoutes = require("./routes/stories");
const activityRoutes = require("./routes/activity");
const callsRoutes = require("./routes/calls");
const notificationsRoutes = require("./routes/notifications");
const exMachinaPersonasRoutes = require("./routes/exMachinaPersonas");

function createApp() {
  const app = express();

  if (process.env.TRUST_PROXY) {
    app.set("trust proxy", process.env.TRUST_PROXY);
  }
  app.set("etag", "weak");

  app.use(compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) return false;
      return compression.filter(req, res);
    }
  }));

  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false
  }));
  const defaultAllowedOrigins = new Set([
    "https://godstales.dpdns.org",
    "https://www.godstales.dpdns.org",
    "https://api.godstales.dpdns.org",
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ]);
  const envOrigins = String(process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  envOrigins.forEach((o) => defaultAllowedOrigins.add(o));

  const corsOptions = {
    origin: (origin, callback) => {
      // Allow same-origin / non-browser requests (Android OkHttp, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (process.env.CORS_ORIGIN === "*" && process.env.NODE_ENV !== "production") return callback(null, true);
      if (defaultAllowedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-Filename"],
    credentials: true
  };
  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));
  app.use(express.json({
    limit: "10mb",
    verify: (req, _res, buffer) => {
      if (req.originalUrl.split("?")[0] === "/api/dp/purchase/webhook") {
        req.rawBody = Buffer.from(buffer);
      }
    }
  }));
  app.use((req, res, next) => {
    const scan = (value) => {
      if (!value || typeof value !== "object") return false;
      for (const key of Object.keys(value)) {
        if (["__proto__", "prototype", "constructor"].includes(String(key).toLowerCase())) return true;
        if (typeof value[key] === "object" && scan(value[key])) return true;
      }
      return false;
    };
    if (scan(req.body) || scan(req.query) || scan(req.params)) {
      return res.status(400).json({ error: "Unsafe object keys are not allowed." });
    }
    const cleanPath = String(req.originalUrl || req.path || "").split("?")[0];
    const isCacheableMedia = cleanPath.startsWith("/api/uploads/") || cleanPath.startsWith("/assets/");
    if (isCacheableMedia) {
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
    } else {
      res.setHeader("Cache-Control", "no-store");
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  app.get("/", (_req, res) => {
    res.json({
      name: "GOD'S TALES API Server",
      status: "ONLINE",
      health_endpoint: "/api/health",
      live_bridge: "/live-bridge",
      repository: "https://github.com/SabijonCLTensei/GOD-S_TALES"
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      service: "GOD'S TALES API",
      version: "2.1.0",
      mode: process.env.USE_EMBEDDED_DB === "true" ? "EMBEDDED_PG" : "POSTGRES",
      status: "ONLINE",
      timestamp: new Date().toISOString()
    });
  });

  // Same-origin WebRTC Host/Viewer bridge page used by Android WebView & embedded viewers
  app.get("/live-bridge", (_req, res) => {
    res.sendFile(path.join(__dirname, "live-bridge.html"));
  });

  // In-memory live WebRTC telemetry for diagnosing black-screen / ICE / codec issues
  const liveTelemetry = new Map(); // streamId -> Map<clientId, snapshot>
  app.locals.liveTelemetry = liveTelemetry;

  app.get("/api/live/ice-config", requireAuth, (_req, res) => {
    const iceServers = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" }
    ];
    if (process.env.TURN_URL) {
      const turn = { urls: process.env.TURN_URL };
      if (process.env.TURN_USERNAME) turn.username = process.env.TURN_USERNAME;
      if (process.env.TURN_CREDENTIAL) turn.credential = process.env.TURN_CREDENTIAL;
      iceServers.push(turn);
    }
    return res.json({ iceServers, turn_configured: Boolean(process.env.TURN_URL) });
  });

  app.get("/api/live/debug/:streamId", (req, res) => {
    if (process.env.NODE_ENV === "production" && process.env.LIVE_DEBUG !== "true") {
      return res.status(404).json({ error: "Not found" });
    }
    const room = liveTelemetry.get(req.params.streamId);
    const clients = room ? Array.from(room.values()) : [];
    return res.json({ streamId: req.params.streamId, clients });
  });

  app.use(checkBlockedIp);
  app.use("/api/auth", authRoutes);
  app.use("/api/domain", domainRoutes);
  app.use("/api/concepts", conceptRoutes);
  app.use("/api/social", socialRoutes);
  app.use("/api/dp", dpRoutes);
  app.use("/api/worlds", worldRoutes);
  app.use("/api/avatars", avatarRoutes);
  app.use("/api/worlds", contentRoutes);
  app.use("/api/heavenly", heavenlyRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/games", gameRoutes);
  app.use("/api/vault", vaultRoutes);
  app.use("/api/live", liveRoutes);
  app.use("/api/stories", storiesRoutes);
  app.use("/api/activity", activityRoutes);
  app.use("/api/calls", callsRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/ex-machina-personas", exMachinaPersonasRoutes);
  app.use("/api", uploadRoutes);
  app.use("/api", godsRoutes);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal celestial server error." });
  });

  return app;
}

function attachSignalingServers(server, app) {
  const liveTelemetry = app.locals.liveTelemetry || new Map();
  const wssLive = new WebSocketServer({ noServer: true });
  const wssCalls = new WebSocketServer({ noServer: true });

  // godId -> Set<ws> (authenticated /ws/calls sockets for presence, Whisper push, and 1-to-1 calling)
  const userSockets = new Map();
  // callId -> { callerId, recipientId, lastActiveAt }
  const activeCallPeers = new Map();

  function pushToUser(godId, payload) {
    const set = userSockets.get(String(godId));
    if (!set || set.size === 0) return false;
    const raw = JSON.stringify(payload);
    let sent = false;
    for (const sock of set) {
      if (sock.readyState === sock.OPEN) {
        sock.send(raw);
        sent = true;
      }
    }
    return sent;
  }

  function isUserBusyInCall(godId) {
    const id = String(godId);
    const now = Date.now();
    for (const [cid, info] of activeCallPeers.entries()) {
      if (now - info.lastActiveAt > 120_000 && !info.connected) {
        activeCallPeers.delete(cid);
        continue;
      }
      if (info.callerId === id || info.recipientId === id) return true;
    }
    return false;
  }

  function broadcastPresence(godId, online) {
    const msg = JSON.stringify({ type: "PRESENCE_UPDATE", godId: String(godId), is_online: online, at: new Date().toISOString() });
    for (const [, set] of userSockets.entries()) {
      for (const sock of set) {
        if (sock.readyState === sock.OPEN) sock.send(msg);
      }
    }
  }

  async function extractWsAuth(request) {
    try {
      const url = new URL(request.url, "http://localhost");
      const queryToken = url.searchParams.get("token");
      const header = request.headers.authorization || "";
      const bearerToken = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
      const cookies = parseCookies(request.headers.cookie);
      const token = bearerToken || queryToken || cookies[SESSION_COOKIE_NAME] || null;
      if (!token) return null;
      return await verifyTokenAndSession(token);
    } catch (_) {
      return null;
    }
  }

  function broadcastLiveStatus(godId, liveStatus, streamId = null) {
    const msg = JSON.stringify({
      type: "LIVE_STATUS_CHANGE",
      godId: String(godId),
      live_status: liveStatus,
      active_stream_id: streamId,
      at: new Date().toISOString()
    });
    for (const [, set] of userSockets.entries()) {
      for (const sock of set) {
        if (sock.readyState === sock.OPEN) sock.send(msg);
      }
    }
  }

  app.locals.pushToUser = pushToUser;
  app.locals.isUserBusyInCall = isUserBusyInCall;
  app.locals.getOnlineGodIds = () => Array.from(userSockets.keys());
  app.locals.broadcastLiveStatus = broadcastLiveStatus;

  server.on("upgrade", async (request, socket, head) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const origin = String(request.headers.origin || "").trim();
    if (origin) {
      const allowedOrigins = new Set([
        "https://godstales.dpdns.org",
        "https://www.godstales.dpdns.org",
        "https://api.godstales.dpdns.org",
        "http://localhost:5173",
        "http://127.0.0.1:5173"
      ]);
      String(process.env.CORS_ORIGIN || "").split(",").map((v) => v.trim()).filter(Boolean).forEach((v) => allowedOrigins.add(v));
      const isPrivateLocal = /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(origin);
      const isApprovedDomain = /^https:\/\/([a-z0-9-]+\.)?godstales\.dpdns\.org$/i.test(origin);
      if (!allowedOrigins.has(origin) && !isPrivateLocal && !isApprovedDomain) {
        socket.write("HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\n\r\nForbidden Origin\r\n");
        socket.destroy();
        return;
      }
    }
    if (pathname === "/ws/calls") {
      const decoded = await extractWsAuth(request);
      if (!decoded?.god_id) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nContent-Type: text/plain\r\n\r\nUnauthorized\r\n");
        socket.destroy();
        return;
      }
      wssCalls.handleUpgrade(request, socket, head, (ws) => {
        ws.god = decoded;
        wssCalls.emit("connection", ws, request);
      });
    } else if (pathname === "/ws/live" || pathname === "/") {
      const decoded = await extractWsAuth(request).catch(() => null);
      wssLive.handleUpgrade(request, socket, head, (ws) => {
        ws.god = decoded || null;
        wssLive.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  // ---- Authenticated /ws/calls: Presence, Whisper Real-Time Push, & Private 1-to-1 WebRTC Signaling ----
  const CALL_SIGNAL_TYPES = new Set([
    "CALL_RINGING", "CALL_ACCEPT", "CALL_DECLINE", "CALL_BUSY",
    "CALL_OFFER", "CALL_ANSWER", "CALL_ICE", "CALL_END",
    "CALL_RECONNECT", "CALL_MEDIA_STATE"
  ]);
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  wssCalls.on("connection", (ws) => {
    const godId = String(ws.god.god_id);
    touchGodPresence(godId);
    const wasOnline = userSockets.has(godId) && userSockets.get(godId).size > 0;
    if (!userSockets.has(godId)) userSockets.set(godId, new Set());
    userSockets.get(godId).add(ws);

    pool.query(
      `SELECT host_god_id, stream_id FROM live_stream
       WHERE status IN ('LIVE', 'RECONNECTING')
         AND last_heartbeat_at >= NOW() - INTERVAL '45 seconds'`
    ).then((lr) => {
      const liveGodMap = {};
      for (const row of lr.rows) {
        if (!liveGodMap[row.host_god_id]) liveGodMap[row.host_god_id] = row.stream_id;
      }
      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({
          type: "CALL_WS_READY",
          godId,
          onlineGodIds: Array.from(userSockets.keys()),
          liveGodMap
        }));
      }
    }).catch(() => {
      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({
          type: "CALL_WS_READY",
          godId,
          onlineGodIds: Array.from(userSockets.keys()),
          liveGodMap: {}
        }));
      }
    });
    if (!wasOnline) broadcastPresence(godId, true);

    ws.on("message", async (rawMessage) => {
      touchGodPresence(godId);
      let data;
      try {
        data = JSON.parse(rawMessage.toString());
      } catch (_) {
        return;
      }

      if (data.type === "PING") {
        ws.send(JSON.stringify({ type: "PONG", ts: Date.now() }));
        return;
      }

      if (data.type === "WHISPER_TYPING") {
        const peerId = String(data.peerId || "").trim();
        if (UUID_RE.test(peerId) && peerId !== godId) {
          pushToUser(peerId, {
            type: "WHISPER_TYPING",
            fromGodId: godId,
            typing: Boolean(data.typing)
          });
        }
        return;
      }

      if (CALL_SIGNAL_TYPES.has(data.type)) {
        const callId = String(data.callId || "").trim();
        if (!UUID_RE.test(callId)) return;

        let pair = activeCallPeers.get(callId);
        if (!pair) {
          try {
            const r = await pool.query(
              "SELECT caller_god_id, recipient_god_id, status FROM whisper_call WHERE call_id = $1",
              [callId]
            );
            if (r.rows.length === 0) return;
            pair = {
              callerId: String(r.rows[0].caller_god_id),
              recipientId: String(r.rows[0].recipient_god_id),
              connected: r.rows[0].status === "ACTIVE",
              lastActiveAt: Date.now()
            };
            activeCallPeers.set(callId, pair);
          } catch (_) {
            return;
          }
        }

        // Strict authorization: only the caller or recipient of this call may exchange signals
        if (godId !== pair.callerId && godId !== pair.recipientId) {
          ws.send(JSON.stringify({ type: "CALL_ERROR", callId, error: "Not authorized for this private call." }));
          return;
        }
        pair.lastActiveAt = Date.now();
        if (data.type === "CALL_ACCEPT" || data.type === "CALL_ANSWER") pair.connected = true;

        const targetGodId = godId === pair.callerId ? pair.recipientId : pair.callerId;
        pushToUser(targetGodId, {
          ...data,
          callId,
          fromGodId: godId
        });

        if (["CALL_END", "CALL_DECLINE", "CALL_BUSY"].includes(data.type)) {
          activeCallPeers.delete(callId);
        }
      }
    });

    ws.on("close", () => {
      const set = userSockets.get(godId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          userSockets.delete(godId);
          broadcastPresence(godId, false);
        }
      }
    });
  });

  // ---- /ws/live: Broadcast Streaming Signaling (kept separate from /ws/calls) ----
  const rooms = new Map();
  const frameSubscribers = new Map();
  const hostDisconnectTimers = new Map(); // streamId -> Timeout (grace window before marking ENDED)
  const VALID_CODECS = new Set(["vp8", "h264", "vp9", "auto"]);

  function sanitizeCodec(val) {
    const c = String(val || "auto").toLowerCase();
    return VALID_CODECS.has(c) ? c : "auto";
  }

  function getRoomSummary(room) {
    let hostClientId = null;
    const viewerIds = [];
    const viewerCodecs = {};
    for (const [cid, entry] of room.entries()) {
      if (entry.role === "HOST" && !hostClientId) hostClientId = cid;
      else {
        viewerIds.push(cid);
        viewerCodecs[cid] = entry.preferredCodec || "auto";
      }
    }
    return { hostClientId, viewerIds, viewerCodecs, viewerCount: viewerIds.length };
  }

  function isHostConnectedForStream(streamId) {
    const room = rooms.get(String(streamId));
    if (!room) return false;
    for (const entry of room.values()) {
      if (entry.role === "HOST" && entry.ws.readyState === entry.ws.OPEN) return true;
    }
    return false;
  }

  function broadcastLiveEnded(streamId) {
    const key = String(streamId);
    const pendingTimer = hostDisconnectTimers.get(key);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      hostDisconnectTimers.delete(key);
    }
    frameSubscribers.delete(key);
    const room = rooms.get(key);
    if (room) {
      broadcast(room, { type: "STREAM_ENDED", streamId: key });
    }
  }

  async function markStreamEndedInDb(streamId) {
    if (!UUID_RE.test(String(streamId || ""))) return;
    try {
      const upd = await pool.query(
        `UPDATE live_stream
         SET status = 'ENDED', ended_at = COALESCE(ended_at, NOW()), viewer_count = 0
         WHERE stream_id = $1 AND status IN ('LIVE', 'CONNECTING', 'RECONNECTING')
         RETURNING host_god_id`,
        [streamId]
      );
      await pool.query("DELETE FROM live_stream_participant WHERE stream_id = $1", [streamId]).catch(() => {});
      if (upd.rows.length > 0 && typeof liveRoutes.clearGodLiveStatus === "function") {
        await liveRoutes.clearGodLiveStatus(upd.rows.map((r) => r.host_god_id), { app });
      }
    } catch (_) {}
  }

  app.locals.isHostConnectedForStream = isHostConnectedForStream;
  app.locals.broadcastLiveEnded = broadcastLiveEnded;

  function notifyHostFrameDemand(streamId, room) {
    const summary = getRoomSummary(room);
    const host = summary.hostClientId ? room.get(summary.hostClientId) : null;
    if (!host || host.ws.readyState !== host.ws.OPEN) return;
    const subs = frameSubscribers.get(streamId);
    const count = subs ? subs.size : 0;
    host.ws.send(JSON.stringify({
      type: "FRAME_MODE_DEMAND",
      streamId,
      active: count > 0,
      count
    }));
  }

  function broadcast(room, payload, excludeClientId = null) {
    const raw = JSON.stringify(payload);
    for (const [cid, entry] of room.entries()) {
      if (cid === excludeClientId) continue;
      if (entry.ws.readyState === entry.ws.OPEN) {
        entry.ws.send(raw);
      }
    }
  }

  async function syncViewerCount(streamId, viewerCount) {
    if (!UUID_RE.test(String(streamId || ""))) return;
    try {
      await pool.query("UPDATE live_stream SET viewer_count = $1 WHERE stream_id = $2", [viewerCount, streamId]);
    } catch (_) {}
  }

  wssLive.on("connection", (ws) => {
    const clientId = crypto.randomUUID();
    let currentStreamId = null;
    let currentRole = "VIEWER";

    ws.on("message", async (rawMessage) => {
      let data;
      try {
        data = JSON.parse(rawMessage.toString());
      } catch (_) {
        return;
      }

      if (data.type === "JOIN_STREAM") {
        const streamId = String(data.streamId || "").trim();
        if (!streamId) return;
        const requestedRole = String(data.role || "VIEWER").toUpperCase() === "HOST" ? "HOST" : "VIEWER";

        // Verify HOST ownership against live_stream when joining a real UUID stream
        if (requestedRole === "HOST" && UUID_RE.test(streamId)) {
          try {
            const sRes = await pool.query("SELECT host_god_id FROM live_stream WHERE stream_id = $1", [streamId]);
            if (sRes.rows.length > 0) {
              const hostGodId = String(sRes.rows[0].host_god_id);
              const callerGodId = ws.god?.god_id ? String(ws.god.god_id) : null;
              if (callerGodId && callerGodId !== hostGodId) {
                ws.send(JSON.stringify({ type: "ERROR", error: "Only the stream host may join with HOST role." }));
                return;
              }
            }
          } catch (_) {}
        }

        currentStreamId = streamId;
        currentRole = requestedRole;
        const preferredCodec = sanitizeCodec(data.preferredCodec);
        if (!rooms.has(streamId)) rooms.set(streamId, new Map());
        const room = rooms.get(streamId);
        room.set(clientId, { ws, role: currentRole, godname: data.godname || ws.god?.godname || "God", preferredCodec });

        if (currentRole === "HOST") {
          const pendingTimer = hostDisconnectTimers.get(streamId);
          if (pendingTimer) {
            clearTimeout(pendingTimer);
            hostDisconnectTimers.delete(streamId);
          }
          if (UUID_RE.test(streamId)) {
            pool.query(
              "UPDATE live_stream SET last_heartbeat_at = NOW(), status = 'LIVE' WHERE stream_id = $1 AND status IN ('LIVE', 'CONNECTING', 'RECONNECTING')",
              [streamId]
            ).catch(() => {});
          }
        }

        const summary = getRoomSummary(room);
        ws.send(JSON.stringify({ type: "ROOM_STATE", clientId, streamId, ...summary }));

        if (currentRole === "VIEWER") {
          broadcast(room, { type: "VIEWER_JOINED", clientId, godname: data.godname || "Viewer", preferredCodec, viewerCount: summary.viewerCount }, clientId);
        } else {
          broadcast(room, { type: "HOST_READY", hostClientId: clientId, viewerCount: summary.viewerCount }, clientId);
          notifyHostFrameDemand(streamId, room);
        }
        syncViewerCount(streamId, summary.viewerCount);
        return;
      }

      const targetStreamId = data.streamId || currentStreamId;
      if (!targetStreamId || !rooms.has(targetStreamId)) return;
      const room = rooms.get(targetStreamId);

      if (["OFFER", "ANSWER", "ICE"].includes(data.type)) {
        const target = room.get(data.targetClientId);
        if (target && target.ws.readyState === target.ws.OPEN) {
          target.ws.send(JSON.stringify({ ...data, fromClientId: clientId }));
        } else {
          broadcast(room, { ...data, fromClientId: clientId }, clientId);
        }
        return;
      }

      if (data.type === "REQUEST_OFFER") {
        const preferredCodec = sanitizeCodec(data.preferredCodec);
        const meEntry = room.get(clientId);
        if (meEntry) meEntry.preferredCodec = preferredCodec;
        const summary = getRoomSummary(room);
        const host = summary.hostClientId ? room.get(summary.hostClientId) : null;
        if (host && host.ws.readyState === host.ws.OPEN) {
          host.ws.send(JSON.stringify({
            type: "REQUEST_OFFER",
            streamId: targetStreamId,
            fromClientId: clientId,
            preferredCodec
          }));
        }
        return;
      }

      if (data.type === "SET_FRAME_MODE" && currentRole === "VIEWER") {
        const enabled = Boolean(data.enabled);
        if (!frameSubscribers.has(targetStreamId)) frameSubscribers.set(targetStreamId, new Set());
        const subs = frameSubscribers.get(targetStreamId);
        const prevSize = subs.size;
        if (enabled) subs.add(clientId);
        else subs.delete(clientId);
        if (subs.size === 0) frameSubscribers.delete(targetStreamId);
        if (subs.size !== prevSize) {
          notifyHostFrameDemand(targetStreamId, room);
        }
        return;
      }

      if (data.type === "LIVE_FRAME" && currentRole === "HOST") {
        const subs = frameSubscribers.get(targetStreamId);
        if (!subs || subs.size === 0) return;
        const dataUrl = data.dataUrl;
        if (
          typeof dataUrl !== "string" ||
          dataUrl.length > 220_000 ||
          !(dataUrl.startsWith("data:image/webp;base64,") || dataUrl.startsWith("data:image/jpeg;base64,"))
        ) {
          return;
        }
        const raw = JSON.stringify({ type: "LIVE_FRAME", streamId: targetStreamId, dataUrl });
        for (const subId of subs) {
          const viewer = room.get(subId);
          if (viewer && viewer.ws.readyState === viewer.ws.OPEN && viewer.ws.bufferedAmount < 512_000) {
            viewer.ws.send(raw);
          }
        }
        return;
      }

      if (data.type === "TELEMETRY") {
        if (!liveTelemetry.has(targetStreamId)) liveTelemetry.set(targetStreamId, new Map());
        const tRoom = liveTelemetry.get(targetStreamId);
        if (tRoom.size >= 20 && !tRoom.has(clientId)) {
          const oldestKey = tRoom.keys().next().value;
          tRoom.delete(oldestKey);
        }
        const snap = {
          clientId,
          role: currentRole,
          updatedAt: new Date().toISOString(),
          ...(data.payload && typeof data.payload === "object" ? data.payload : {})
        };
        tRoom.set(clientId, snap);
        console.log(
          `[LIVE ${String(targetStreamId).slice(0, 8)}] ${currentRole} ice=${snap.ice || "-"} pair=${snap.pair || "-"} v=${snap.vTracks ?? 0}(${snap.vTrackState || "-"}) a=${snap.aTracks ?? 0} codec=${snap.codec || "-"} req=${snap.codecMode || "-"} render=${snap.renderMode || "video"} luma=${snap.avgLuma ?? "-"} nonBlk=${snap.nonBlackPct ?? "-"}% vKB=${snap.vKB ?? 0} f=${snap.frames ?? 0} wf=${snap.frameRx ?? 0} aKB=${snap.aKB ?? 0} vw=${snap.videoWidth ?? 0}x${snap.videoHeight ?? 0} paused=${snap.paused} muted=${snap.muted} rs=${snap.readyState ?? "-"} err=${snap.err || "-"}`
        );
        return;
      }

      if (["CHAT", "INTERACT"].includes(data.type)) {
        broadcast(room, { ...data, fromClientId: clientId }, clientId);
      } else if (data.type === "END_STREAM" && currentRole === "HOST") {
        broadcastLiveEnded(targetStreamId);
        await markStreamEndedInDb(targetStreamId);
      }
    });

    ws.on("close", () => {
      if (!currentStreamId || !rooms.has(currentStreamId)) return;
      const room = rooms.get(currentStreamId);
      const entry = room.get(clientId);
      room.delete(clientId);

      const subs = frameSubscribers.get(currentStreamId);
      if (subs && subs.delete(clientId)) {
        if (subs.size === 0) frameSubscribers.delete(currentStreamId);
        notifyHostFrameDemand(currentStreamId, room);
      }

      const summary = getRoomSummary(room);
      if (entry?.role === "HOST") {
        const sid = currentStreamId;
        frameSubscribers.delete(sid);
        // 15s reconnect grace window before marking ENDED in DB & broadcasting STREAM_ENDED
        if (hostDisconnectTimers.has(sid)) clearTimeout(hostDisconnectTimers.get(sid));
        const timer = setTimeout(async () => {
          hostDisconnectTimers.delete(sid);
          if (!isHostConnectedForStream(sid)) {
            const activeRoom = rooms.get(sid);
            if (activeRoom) broadcast(activeRoom, { type: "STREAM_ENDED", streamId: sid });
            await markStreamEndedInDb(sid);
          }
        }, 15_000);
        if (typeof timer.unref === "function") timer.unref();
        hostDisconnectTimers.set(sid, timer);
      } else {
        broadcast(room, { type: "VIEWER_LEFT", clientId, viewerCount: summary.viewerCount });
      }
      syncViewerCount(currentStreamId, summary.viewerCount);

      if (room.size === 0) {
        rooms.delete(currentStreamId);
        frameSubscribers.delete(currentStreamId);
      }
      const tRoom = liveTelemetry.get(currentStreamId);
      if (tRoom) {
        tRoom.delete(clientId);
        if (tRoom.size === 0) liveTelemetry.delete(currentStreamId);
      }
    });
  });

  // Return cleanup helper for graceful shutdown
  return {
    wssLive,
    wssCalls,
    cleanupAll: () => {
      for (const timer of hostDisconnectTimers.values()) clearTimeout(timer);
      hostDisconnectTimers.clear();
      try { wssLive.close(); } catch (_) {}
      try { wssCalls.close(); } catch (_) {}
    }
  };
}

// Backward-compatible alias for any callers importing attachLiveSignaling
function attachLiveSignaling(server, liveTelemetry = new Map()) {
  const fakeApp = { locals: { liveTelemetry } };
  return attachSignalingServers(server, fakeApp).wssLive;
}

function startServer(port = process.env.PORT || 4000) {
  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`GOD'S TALES API running on http://localhost:${port}`);
  });
  const signaling = attachSignalingServers(server, app);

  // Immediate startup sweep: zero host WS connections exist at boot, so any leftover LIVE row is stale (fixes Chronos Prime ghost stream)
  setTimeout(async () => {
    try {
      const bootSweep = await pool.query(
        `UPDATE live_stream SET status = 'ENDED', ended_at = COALESCE(ended_at, NOW()), viewer_count = 0
         WHERE status IN ('LIVE', 'CONNECTING', 'RECONNECTING')
         RETURNING stream_id, host_god_id`
      );
      await pool.query(
        "UPDATE god_profile SET live_status = 'OFFLINE', active_stream_id = NULL WHERE live_status <> 'OFFLINE' OR active_stream_id IS NOT NULL"
      ).catch(() => {});
      if (bootSweep.rows.length > 0) {
        await pool.query("DELETE FROM live_stream_participant WHERE stream_id = ANY($1::uuid[])", [bootSweep.rows.map((r) => r.stream_id)]).catch(() => {});
        console.log(`[LIVE] Boot sweep ended ${bootSweep.rows.length} leftover LIVE stream(s).`);
      }
    } catch (_) {}
  }, 800).unref();

  const runSweep = () => {
    if (typeof liveRoutes.sweepStaleLiveStreams === "function") {
      liveRoutes.sweepStaleLiveStreams({ app }).then((endedCount) => {
        if (endedCount > 0) console.log(`[LIVE] Swept ${endedCount} stale LIVE stream(s) to ENDED.`);
      }).catch(() => {});
    }
  };
  const sweepTimer = setInterval(runSweep, 30_000);
  if (typeof sweepTimer.unref === "function") sweepTimer.unref();

  const { startExMachina, stopExMachina } = require("./utils/exMachinaRunner");
  const exMachinaTimer = setTimeout(() => {
    const boundAddress = server.address();
    const activePort = (boundAddress && typeof boundAddress === "object" && boundAddress.port) ? boundAddress.port : port;
    startExMachina({ port: activePort }).catch(() => {});
  }, 1200);
  if (typeof exMachinaTimer.unref === "function") exMachinaTimer.unref();

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(sweepTimer);
    clearTimeout(exMachinaTimer);
    stopExMachina();
    console.log(`[SERVER] Received ${signal}, shutting down cleanly...`);
    try {
      await pool.query(
        `UPDATE live_stream SET status = 'ENDED', ended_at = COALESCE(ended_at, NOW()), viewer_count = 0
         WHERE status IN ('LIVE', 'CONNECTING', 'RECONNECTING')`
      );
      await pool.query(
        "UPDATE god_profile SET live_status = 'OFFLINE', active_stream_id = NULL WHERE live_status <> 'OFFLINE' OR active_stream_id IS NOT NULL"
      ).catch(() => {});
      await pool.query("DELETE FROM live_stream_participant").catch(() => {});
    } catch (_) {}
    signaling.cleanupAll();
    server.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        console.error("[SERVER] Error closing DB pool:", err);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer, attachLiveSignaling, attachSignalingServers };
