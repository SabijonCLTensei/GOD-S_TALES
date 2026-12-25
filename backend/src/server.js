const express = require("express");
const path = require("path");
const crypto = require("crypto");
const cors = require("cors");
const helmet = require("helmet");
const { WebSocketServer } = require("ws");
require("dotenv").config();

const { pool } = require("./config/db");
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

function createApp() {
  const app = express();

  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false
  }));
  const corsOptions = {
    origin: process.env.CORS_ORIGIN || true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-Filename"],
    credentials: true
  };
  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));
  app.use(express.json({ limit: "10mb" }));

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

  app.get("/api/live/ice-config", (_req, res) => {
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
    return res.json({ iceServers });
  });

  app.get("/api/live/debug/:streamId", (req, res) => {
    if (process.env.NODE_ENV === "production" && process.env.LIVE_DEBUG !== "true") {
      return res.status(404).json({ error: "Not found" });
    }
    const room = liveTelemetry.get(req.params.streamId);
    const clients = room ? Array.from(room.values()) : [];
    return res.json({ streamId: req.params.streamId, clients });
  });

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
  app.use("/api", uploadRoutes);
  app.use("/api", godsRoutes);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal celestial server error." });
  });

  return app;
}

function attachLiveSignaling(server, liveTelemetry = new Map()) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/ws/live" || pathname === "/") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  // streamId -> Map<clientId, { ws, role, godname, preferredCodec }>
  const rooms = new Map();
  // streamId -> Set<clientId> (viewers requesting LIVE_FRAME WebP fallback)
  const frameSubscribers = new Map();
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
    try {
      await pool.query("UPDATE live_stream SET viewer_count = $1 WHERE stream_id = $2", [viewerCount, streamId]);
    } catch (_) {
      // Ignore non-UUID test room IDs or transient DB issues
    }
  }

  wss.on("connection", (ws) => {
    const clientId = crypto.randomUUID();
    let currentStreamId = null;
    let currentRole = "VIEWER";

    ws.on("message", (rawMessage) => {
      let data;
      try {
        data = JSON.parse(rawMessage.toString());
      } catch (_) {
        // Ignore malformed non-JSON frames safely without crashing server
        return;
      }

      if (data.type === "JOIN_STREAM") {
        const streamId = String(data.streamId || "").trim();
        if (!streamId) return;
        currentStreamId = streamId;
        currentRole = String(data.role || "VIEWER").toUpperCase() === "HOST" ? "HOST" : "VIEWER";
        const preferredCodec = sanitizeCodec(data.preferredCodec);
        if (!rooms.has(streamId)) rooms.set(streamId, new Map());
        const room = rooms.get(streamId);
        room.set(clientId, { ws, role: currentRole, godname: data.godname || "God", preferredCodec });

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

      // Addressed WebRTC signaling (prevents room-wide SDP/ICE flooding)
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
        frameSubscribers.delete(targetStreamId);
        broadcast(room, { type: "STREAM_ENDED", streamId: targetStreamId }, clientId);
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
        frameSubscribers.delete(currentStreamId);
        broadcast(room, { type: "STREAM_ENDED", streamId: currentStreamId });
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

  return wss;
}

function startServer(port = process.env.PORT || 4000) {
  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`GOD'S TALES API running on http://localhost:${port}`);
  });
  attachLiveSignaling(server, app.locals.liveTelemetry);

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[SERVER] Received ${signal}, shutting down cleanly...`);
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

module.exports = { createApp, startServer, attachLiveSignaling };
