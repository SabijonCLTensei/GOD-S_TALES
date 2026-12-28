const express = require("express");
const crypto = require("crypto");
const net = require("net");
const { pool, withTransaction } = require("../config/db");
const { getPolicy } = require("../config/policy");
const { logActivity, logLiveInteraction } = require("../config/activity");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { sendNotification } = require("../config/notify");

const router = express.Router();

const DEFAULT_STREAMING_HOST = process.env.STREAMING_HOST || "localhost";
const DEFAULT_RTMP_PORT = Number(process.env.RTMP_PORT || 1935);
const DEFAULT_HLS_PORT = Number(process.env.HLS_PORT || 8888);
const DEFAULT_WEBRTC_PORT = Number(process.env.WEBRTC_PORT || 8889);

function getRequestPublicHost(req) {
  const hostHeader = String(req?.headers?.host || "").split(":")[0].trim();
  if (process.env.STREAMING_HOST) return process.env.STREAMING_HOST;
  if (hostHeader && hostHeader !== "127.0.0.1") return hostHeader;
  return DEFAULT_STREAMING_HOST;
}

function getStreamingUrls(stream, req = null) {
  const publicHost = getRequestPublicHost(req);
  const pathKey = stream?.stream_key || stream?.stream_id || "";
  const streamPath = `live/${pathKey}`;
  const playbackPath = `live/${stream?.stream_id || pathKey}`;
  const rtmpBase = (process.env.RTMP_SERVER_URL || `rtmp://${publicHost}:${DEFAULT_RTMP_PORT}/live`).replace(/\/+$/, "");
  const hlsBase = (process.env.HLS_BASE_URL || `http://${publicHost}:${DEFAULT_HLS_PORT}`).replace(/\/+$/, "");
  const whipBase = (process.env.WHIP_BASE_URL || process.env.WEBRTC_BASE_URL || `http://${publicHost}:${DEFAULT_WEBRTC_PORT}`).replace(/\/+$/, "");
  const whepBase = (process.env.WHEP_BASE_URL || process.env.WEBRTC_BASE_URL || `http://${publicHost}:${DEFAULT_WEBRTC_PORT}`).replace(/\/+$/, "");
  const proto = req?.headers?.["x-forwarded-proto"] || (req?.secure ? "https" : "http");
  const apiHost = req?.headers?.host || `localhost:${process.env.PORT || 4000}`;
  const wsProto = proto === "https" ? "wss" : "ws";

  return {
    streaming_host: publicHost,
    stream_path: streamPath,
    rtmp_server_url: rtmpBase,
    whip_url: `${whipBase}/${streamPath}/whip`,
    whep_url: `${whepBase}/${playbackPath}/whep`,
    hls_url: `${hlsBase}/${playbackPath}/index.m3u8`,
    bridge_url: `${proto}://${apiHost}/live-bridge?streamId=${encodeURIComponent(stream?.stream_id || "")}`,
    ws_url: `${wsProto}://${apiHost}/ws/live`
  };
}

function probeTcp(host, port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    try {
      socket.connect(port, host);
    } catch (_) {
      finish(false);
    }
  });
}

async function probeMediaMtxStatus(req = null) {
  const probeHost = process.env.MEDIAMTX_HOST || process.env.STREAMING_HOST || "127.0.0.1";
  const rtmpPort = Number(process.env.RTMP_PORT || DEFAULT_RTMP_PORT);
  const hlsPort = Number(process.env.HLS_PORT || DEFAULT_HLS_PORT);
  const webrtcPort = Number(process.env.WEBRTC_PORT || DEFAULT_WEBRTC_PORT);

  const [rtmpUp, hlsUp, webrtcUp] = await Promise.all([
    probeTcp(probeHost, rtmpPort),
    probeTcp(probeHost, hlsPort),
    probeTcp(probeHost, webrtcPort)
  ]);

  return {
    probe_host: probeHost,
    streaming_host: getRequestPublicHost(req),
    streaming_server_available: rtmpUp || hlsUp || webrtcUp,
    rtmp_ingestion_available: rtmpUp,
    hls_playback_available: hlsUp,
    webrtc_whip_whep_available: webrtcUp,
    relay_ws_available: true,
    ports: { rtmp: rtmpPort, hls: hlsPort, webrtc: webrtcPort }
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIVE_HEARTBEAT_TTL_SEC = 45;

function filterVerifiedLiveStreams(rows, req) {
  const isHostConnected = req.app?.locals?.isHostConnectedForStream;
  const now = Date.now();
  return rows.filter((s) => {
    const hostWsUp = typeof isHostConnected === "function" && isHostConnected(s.stream_id);
    const hbMs = s.last_heartbeat_at ? new Date(s.last_heartbeat_at).getTime() : new Date(s.started_at).getTime();
    const freshHeartbeat = Number.isFinite(hbMs) && (now - hbMs) <= LIVE_HEARTBEAT_TTL_SEC * 1000;
    return hostWsUp || freshHeartbeat;
  });
}

async function clearGodLiveStatus(godIds, req = null) {
  const uniqueIds = Array.from(new Set((godIds || []).filter(Boolean).map(String)));
  if (uniqueIds.length === 0) return;
  await pool.query(
    `UPDATE god_profile
     SET live_status = 'OFFLINE', active_stream_id = NULL
     WHERE god_id = ANY($1::uuid[])`,
    [uniqueIds]
  ).catch(() => {});
  const broadcast = req?.app?.locals?.broadcastLiveStatus;
  if (typeof broadcast === "function") {
    for (const gid of uniqueIds) {
      broadcast(gid, "OFFLINE", null);
    }
  }
}

async function sweepStaleLiveStreams(req = null) {
  try {
    const isHostConnected = req?.app?.locals?.isHostConnectedForStream;
    const staleRes = await pool.query(
      `SELECT stream_id, host_god_id FROM live_stream
       WHERE status IN ('LIVE', 'CONNECTING', 'RECONNECTING')
         AND last_heartbeat_at < NOW() - INTERVAL '45 seconds'`
    );
    const staleRows = staleRes.rows.filter(
      (r) => !(typeof isHostConnected === "function" && isHostConnected(r.stream_id))
    );
    const toEnd = staleRows.map((r) => r.stream_id);
    const hostIds = staleRows.map((r) => r.host_god_id);
    if (toEnd.length > 0) {
      await pool.query(
        `UPDATE live_stream
         SET status = 'ENDED', ended_at = COALESCE(ended_at, NOW()), viewer_count = 0
         WHERE stream_id = ANY($1::uuid[]) AND status IN ('LIVE', 'CONNECTING', 'RECONNECTING')`,
        [toEnd]
      );
      await pool.query("DELETE FROM live_stream_participant WHERE stream_id = ANY($1::uuid[])", [toEnd]).catch(() => {});
      await clearGodLiveStatus(hostIds, req);
    }
    return toEnd.length;
  } catch (_) {
    return 0;
  }
}

// GET /api/live/status-map — Authoritative live status map for instant UI sync & reconnects
router.get("/status-map", optionalAuth, async (req, res) => {
  try {
    await sweepStaleLiveStreams(req);
    const r = await pool.query(
      `SELECT ls.host_god_id, ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.started_at, ls.last_heartbeat_at
       FROM live_stream ls
       WHERE ls.status IN ('LIVE', 'RECONNECTING')
       ORDER BY ls.started_at DESC`
    );
    const verified = filterVerifiedLiveStreams(r.rows, req);
    const liveMap = {};
    for (const s of verified) {
      if (!liveMap[s.host_god_id]) {
        liveMap[s.host_god_id] = {
          live_status: "LIVE",
          active_stream_id: s.stream_id,
          title: s.title,
          viewer_count: s.viewer_count
        };
      }
    }
    return res.json({ live_map: liveMap });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live status map." });
  }
});

// GET /api/live/health — Actually probes MediaMTX TCP/HTTP ports & sweeps stale DB rows
router.get("/health", async (req, res) => {
  try {
    await sweepStaleLiveStreams(req);
    const [dbCheck, activeRows, mediaStatus] = await Promise.all([
      pool.query("SELECT 1"),
      pool.query("SELECT stream_id, started_at, last_heartbeat_at FROM live_stream WHERE status IN ('LIVE', 'RECONNECTING')"),
      probeMediaMtxStatus(req)
    ]);
    const verifiedActive = filterVerifiedLiveStreams(activeRows.rows, req);
    return res.json({
      status: dbCheck.rows.length > 0 ? "ONLINE" : "DEGRADED",
      backend_available: dbCheck.rows.length > 0,
      streaming_server_available: mediaStatus.streaming_server_available,
      rtmp_ingestion_available: mediaStatus.rtmp_ingestion_available,
      hls_playback_available: mediaStatus.hls_playback_available,
      webrtc_whip_whep_available: mediaStatus.webrtc_whip_whep_available,
      relay_ws_available: mediaStatus.relay_ws_available,
      streaming_server_hostname: mediaStatus.streaming_host,
      probe_host: mediaStatus.probe_host,
      active_streams_count: verifiedActive.length,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ status: "DEGRADED", error: err.message });
  }
});

// GET /api/live — List genuinely active live streams with resolved URLs
router.get("/", optionalAuth, async (req, res) => {
  try {
    await sweepStaleLiveStreams(req);
    const streams = await pool.query(
      `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.playback_mode, ls.thumbnail_url, ls.started_at, ls.last_heartbeat_at,
              g.god_id AS host_god_id, g.godname AS host_godname, g.domain_name, gp.avatar_url AS host_avatar_url
       FROM live_stream ls
       JOIN god g ON g.god_id = ls.host_god_id
       LEFT JOIN god_profile gp ON gp.god_id = g.god_id
       WHERE ls.status IN ('LIVE', 'RECONNECTING')
       ORDER BY ls.started_at DESC
       LIMIT 20`
    );
    const isHostConnected = req.app?.locals?.isHostConnectedForStream;
    const enriched = filterVerifiedLiveStreams(streams.rows, req).map((s) => ({
      ...s,
      host_connected: typeof isHostConnected === "function" ? isHostConnected(s.stream_id) : false,
      stream_state: s.status,
      ...getStreamingUrls(s, req)
    }));
    return res.json({ streams: enriched });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live streams." });
  }
});

// GET /api/live/stream-key — Retrieve persisted stream key for God's active stream (or create a fresh key)
router.get("/stream-key", requireAuth, async (req, res) => {
  try {
    const active = await pool.query(
      "SELECT stream_id, stream_key FROM live_stream WHERE host_god_id = $1 AND status IN ('LIVE', 'RECONNECTING') ORDER BY started_at DESC LIMIT 1",
      [req.god.god_id]
    );
    const streamKey = active.rows[0]?.stream_key || crypto.randomBytes(24).toString("hex");
    if (active.rows[0] && !active.rows[0].stream_key) {
      await pool.query("UPDATE live_stream SET stream_key = $1 WHERE stream_id = $2", [streamKey, active.rows[0].stream_id]);
    }
    const urls = getStreamingUrls({ stream_id: active.rows[0]?.stream_id || streamKey, stream_key: streamKey }, req);
    return res.json({
      stream_id: active.rows[0]?.stream_id || null,
      rtmp_server_url: urls.rtmp_server_url,
      whip_url: urls.whip_url,
      whep_url: urls.whep_url,
      hls_url: urls.hls_url,
      stream_key: streamKey,
      instructions: "Paste the RTMP Server URL and Stream Key into OBS Studio under Settings > Stream."
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to generate stream key." });
  }
});

// GET /api/live/active — List genuinely active live streams with resolved URLs
router.get("/active", optionalAuth, async (req, res) => {
  try {
    await sweepStaleLiveStreams(req);
    const streams = await pool.query(
      `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.playback_mode, ls.thumbnail_url, ls.started_at, ls.last_heartbeat_at,
              g.god_id AS host_god_id, g.godname AS host_godname, g.domain_name, gp.avatar_url AS host_avatar_url
       FROM live_stream ls
       JOIN god g ON g.god_id = ls.host_god_id
       LEFT JOIN god_profile gp ON gp.god_id = g.god_id
       WHERE ls.status IN ('LIVE', 'RECONNECTING')
       ORDER BY ls.started_at DESC
       LIMIT 20`
    );
    const isHostConnected = req.app?.locals?.isHostConnectedForStream;
    const enriched = filterVerifiedLiveStreams(streams.rows, req).map((s) => ({
      ...s,
      host_connected: typeof isHostConnected === "function" ? isHostConnected(s.stream_id) : false,
      stream_state: s.status,
      ...getStreamingUrls(s, req)
    }));
    return res.json({ streams: enriched });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load active live streams." });
  }
});

// POST /api/live/:streamId/heartbeat — Host heartbeat keeps stream genuinely LIVE
router.post("/:streamId/heartbeat", requireAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const nextState = ["LIVE", "CONNECTING", "RECONNECTING"].includes(String(req.body?.status || "").toUpperCase())
      ? String(req.body.status).toUpperCase()
      : "LIVE";
    const upd = await pool.query(
      `UPDATE live_stream
       SET last_heartbeat_at = NOW(), status = $1
       WHERE stream_id = $2 AND host_god_id = $3 AND status IN ('LIVE', 'CONNECTING', 'RECONNECTING')
       RETURNING stream_id, status, last_heartbeat_at`,
      [nextState, req.params.streamId, req.god.god_id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Active live stream not found or not host." });
    return res.json({ ok: true, stream: upd.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to record live heartbeat." });
  }
});

// GET /api/live/:streamId — Single live stream metadata + resolved playback config
router.get("/:streamId", optionalAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const [rowRes, mediaStatus] = await Promise.all([
      pool.query(
        `SELECT ls.stream_id, ls.title, ls.status, ls.viewer_count, ls.likes_count, ls.playback_mode, ls.thumbnail_url, ls.started_at, ls.ended_at,
                g.god_id AS host_god_id, g.godname AS host_godname, g.domain_name, gp.avatar_url AS host_avatar_url
         FROM live_stream ls
         JOIN god g ON g.god_id = ls.host_god_id
         LEFT JOIN god_profile gp ON gp.god_id = g.god_id
         WHERE ls.stream_id = $1`,
        [req.params.streamId]
      ),
      probeMediaMtxStatus(req)
    ]);
    if (rowRes.rows.length === 0) return res.status(404).json({ error: "Live stream not found." });
    const stream = rowRes.rows[0];
    const urls = getStreamingUrls(stream, req);
    return res.json({
      stream: { ...stream, ...urls },
      streaming_status: mediaStatus
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live stream." });
  }
});

// POST /api/live/start — Start a real live stream (ends any stale stream by this God)
router.post("/start", requireAuth, async (req, res) => {
  try {
    const { title, playback_mode } = req.body || {};
    const streamTitle = (title || `${req.god.godname}'s Celestial Broadcast`).trim().slice(0, 180);
    const mediaStatus = await probeMediaMtxStatus(req);
    const requestedMode = String(playback_mode || "WEBRTC_WS").toUpperCase();
    const resolvedMode = ["WEBRTC_WS", "WHIP_WHEP", "HLS", "RTMP_HLS"].includes(requestedMode)
      ? requestedMode
      : "WEBRTC_WS";

    await pool.query(
      "UPDATE live_stream SET status = 'ENDED', ended_at = NOW(), viewer_count = 0 WHERE host_god_id = $1 AND status = 'LIVE'",
      [req.god.god_id]
    );

    const streamKey = crypto.randomBytes(32).toString("hex");
    const ins = await pool.query(
      `INSERT INTO live_stream (host_god_id, title, status, viewer_count, likes_count, stream_key, playback_mode, last_heartbeat_at)
       VALUES ($1, $2, 'LIVE', 0, 0, $3, $4, NOW()) RETURNING *`,
      [req.god.god_id, streamTitle, streamKey, resolvedMode]
    );
    const stream = ins.rows[0];
    const urls = getStreamingUrls(stream, req);

    await pool.query(
      "UPDATE god_profile SET live_status = 'LIVE', active_stream_id = $1 WHERE god_id = $2",
      [stream.stream_id, req.god.god_id]
    ).catch(() => {});

    // Broadcast LIVE status to all connected real-time clients
    if (typeof req.app?.locals?.broadcastLiveStatus === "function") {
      req.app.locals.broadcastLiveStatus(req.god.god_id, "LIVE", stream.stream_id);
    }

    // Push notification to followers (respecting preferences & external push)
    pool.query(
      `SELECT angel_god_id FROM angel_follow WHERE followed_god_id = $1 AND is_active = TRUE`,
      [req.god.god_id]
    ).then((followers) => {
      for (const row of followers.rows) {
        sendNotification({
          req,
          godId: row.angel_god_id,
          actorGodId: req.god.god_id,
          category: "LIVE_BROADCAST",
          title: `${req.god.godname} is NOW LIVE!`,
          body: `Join "${streamTitle}" stream now`,
          targetTab: "live",
          targetId: stream.stream_id,
          dedupeKey: `live:${stream.stream_id}:${row.angel_god_id}`,
          data: { action: "LIVE_BROADCAST", streamId: stream.stream_id, hostGodId: req.god.god_id }
        }).catch(() => {});
      }
    }).catch(() => {});

    await logActivity({
      actorGodId: req.god.god_id,
      category: "LIVE",
      actionType: "LIVE_HOSTED",
      targetType: "LIVE_STREAM",
      targetId: stream.stream_id,
      targetOwnerGodId: req.god.god_id,
      title: stream.title,
      summary: `Started live broadcast (${resolvedMode})`
    });

    return res.status(201).json({
      message: "Live stream started!",
      stream: { ...stream, ...urls },
      rtmp_server_url: urls.rtmp_server_url,
      whip_url: urls.whip_url,
      whep_url: urls.whep_url,
      hls_url: urls.hls_url,
      stream_key: streamKey,
      streaming_status: mediaStatus
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to start live stream." });
  }
});

// POST /api/live/:streamId/end — End a live stream & clear viewer sessions
router.post("/:streamId/end", requireAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const upd = await withTransaction(async (client) => {
      const r = await client.query(
        `UPDATE live_stream SET status = 'ENDED', ended_at = COALESCE(ended_at, NOW()), viewer_count = 0
         WHERE stream_id = $1 AND (host_god_id = $2 OR $3 = TRUE)
         RETURNING *`,
        [req.params.streamId, req.god.god_id, Boolean(req.god.is_admin)]
      );
      if (r.rows.length > 0) {
        await client.query("DELETE FROM live_stream_participant WHERE stream_id = $1", [req.params.streamId]);
        await client.query("UPDATE god_profile SET live_status = 'OFFLINE', active_stream_id = NULL WHERE god_id = $1", [r.rows[0].host_god_id]);
      }
      return r;
    });
    if (upd.rows.length === 0) return res.status(404).json({ error: "Live stream not found or not authorized." });
    const broadcastEnd = req.app?.locals?.broadcastLiveEnded;
    if (typeof broadcastEnd === "function") broadcastEnd(req.params.streamId);
    if (typeof req.app?.locals?.broadcastLiveStatus === "function" && upd.rows[0]) {
      req.app.locals.broadcastLiveStatus(upd.rows[0].host_god_id, "OFFLINE", null);
    }
    return res.json({ message: "Live stream ended.", stream: upd.rows[0] });
  } catch (err) {
    console.error("[POST /api/live/:streamId/end]", err);
    return res.status(500).json({ error: "Failed to end live stream." });
  }
});

// GET /api/live/:streamId/comments — Get real comments for a stream
router.get("/:streamId/comments", optionalAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const comments = await pool.query(
      `SELECT c.comment_id, c.stream_id, c.author_god_id, g.godname AS author_label, c.body, c.created_at
       FROM live_stream_comment c
       JOIN god g ON g.god_id = c.author_god_id
       WHERE c.stream_id = $1
       ORDER BY c.created_at ASC
       LIMIT 100`,
      [req.params.streamId]
    );
    return res.json({ comments: comments.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load live comments." });
  }
});

// POST /api/live/:streamId/comments — Post a real comment to a stream
router.post("/:streamId/comments", requireAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const { body } = req.body || {};
    if (!body || !body.trim()) return res.status(400).json({ error: "Comment body is required." });

    const streamCheck = await pool.query("SELECT status, host_god_id, title FROM live_stream WHERE stream_id = $1", [req.params.streamId]);
    if (streamCheck.rows.length === 0) return res.status(404).json({ error: "Live stream not found." });

    const ins = await pool.query(
      `INSERT INTO live_stream_comment (stream_id, author_god_id, body)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.params.streamId, req.god.god_id, body.trim()]
    );

    const stRow = streamCheck.rows[0];
    await Promise.all([
      logLiveInteraction({
        streamId: req.params.streamId,
        hostGodId: stRow.host_god_id,
        actorGodId: req.god.god_id,
        interactionType: "COMMENT",
        body: body.trim()
      }),
      logActivity({
        actorGodId: req.god.god_id,
        category: "LIVE",
        actionType: "LIVE_COMMENT",
        targetType: "LIVE_STREAM",
        targetId: req.params.streamId,
        targetOwnerGodId: stRow.host_god_id,
        title: `Commented on "${stRow.title}"`,
        summary: body.trim()
      })
    ]);

    return res.status(201).json({ comment: { ...ins.rows[0], author_label: req.god.godname } });
  } catch (err) {
    return res.status(500).json({ error: "Failed to post live comment." });
  }
});

// POST /api/live/:streamId/interact — Send real likes or atomic 10:100 DP gifts
router.post("/:streamId/interact", requireAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const { action, amount } = req.body || {}; // LIKE | GIFT
    const streamId = req.params.streamId;

    if (action === "LIKE") {
      const upd = await pool.query(
        "UPDATE live_stream SET likes_count = likes_count + 1 WHERE stream_id = $1 RETURNING likes_count, host_god_id, title",
        [streamId]
      );
      if (upd.rows.length === 0) return res.status(404).json({ error: "Live stream not found." });
      const row = upd.rows[0];
      await Promise.all([
        logLiveInteraction({
          streamId,
          hostGodId: row.host_god_id,
          actorGodId: req.god.god_id,
          interactionType: "LIKE"
        }),
        logActivity({
          actorGodId: req.god.god_id,
          category: "LIVE",
          actionType: "LIVE_LIKE",
          targetType: "LIVE_STREAM",
          targetId: streamId,
          targetOwnerGodId: row.host_god_id,
          title: `Liked live "${row.title}"`
        })
      ]);
      return res.json({ likes_count: row.likes_count });
    }

    if (action === "GIFT") {
      const spend = Number(amount || 10);
      if (!Number.isFinite(spend) || spend <= 0) {
        return res.status(400).json({ error: "Gift spend amount must be a positive number." });
      }
      const result = await withTransaction(async (client) => {
        const sRes = await client.query("SELECT stream_id, host_god_id, title FROM live_stream WHERE stream_id = $1 FOR UPDATE", [streamId]);
        if (sRes.rows.length === 0) {
          const err = new Error("Live stream not found.");
          err.status = 404;
          throw err;
        }
        const hostGodId = sRes.rows[0].host_god_id;
        if (hostGodId === req.god.god_id) {
          const err = new Error("Cannot send a DP gift to your own live stream.");
          err.status = 400;
          throw err;
        }

        const policy = await getPolicy("OD-06_GIFT_10X_LIMITS", client);
        const multiplier = Number(policy.multiplier ?? 10);
        const minSpend = Number(policy.min_spend ?? 1);
        const maxPerTx = Number(policy.max_per_tx ?? 100);
        const dailyCap = Number(policy.daily_spend_cap ?? 500);
        if (spend < minSpend || spend > maxPerTx) {
          const err = new Error(`Gift spend must be between ${minSpend} and ${maxPerTx} DP.`);
          err.status = 400;
          throw err;
        }
        const dailyRes = await client.query(
          `SELECT COALESCE(SUM(sender_debit), 0)::numeric AS today_spent
           FROM dp_transaction
           WHERE sender_god_id = $1 AND tx_type = 'GIFT_10X' AND created_at >= NOW() - INTERVAL '24 hours'`,
          [req.god.god_id]
        );
        if (Number(dailyRes.rows[0].today_spent) + spend > dailyCap) {
          const err = new Error(`Daily gift spend cap (${dailyCap} DP) exceeded.`);
          err.status = 400;
          throw err;
        }

        const senderAcct = await client.query("SELECT balance FROM dp_account WHERE god_id = $1 FOR UPDATE", [req.god.god_id]);
        if (senderAcct.rows.length === 0 || Number(senderAcct.rows[0].balance) < spend) {
          const err = new Error("Insufficient Divine Power balance for this live gift.");
          err.status = 400;
          throw err;
        }

        const recipientCredit = Number((spend * multiplier).toFixed(2));
        const newlyIssued = Number((recipientCredit - spend).toFixed(2));

        await client.query(
          "UPDATE dp_account SET balance = balance - $1, total_spent = total_spent + $1, total_gifted_sent = total_gifted_sent + $1, updated_at = NOW() WHERE god_id = $2",
          [spend, req.god.god_id]
        );
        await client.query(
          "UPDATE dp_account SET balance = balance + $1, total_earned = total_earned + $1, total_gifted_received = total_gifted_received + $1, updated_at = NOW() WHERE god_id = $2",
          [recipientCredit, hostGodId]
        );
        await client.query(
          `INSERT INTO dp_transaction (tx_type, sender_god_id, recipient_god_id, sender_debit, recipient_credit, newly_issued_amount, note)
           VALUES ('GIFT_10X', $1, $2, $3, $4, $5, $6)`,
          [req.god.god_id, hostGodId, spend, recipientCredit, newlyIssued, `Live stream gift on "${sRes.rows[0].title}"`]
        );

        const upd = await client.query(
          "UPDATE live_stream SET likes_count = likes_count + $1 WHERE stream_id = $2 RETURNING likes_count",
          [Math.round(recipientCredit), streamId]
        );
        await logLiveInteraction({
          streamId,
          hostGodId,
          actorGodId: req.god.god_id,
          interactionType: "GIFT",
          giftType: "DP_GIFT_10X",
          dpSpent: spend,
          body: `Sent ${spend} DP (+${recipientCredit} DP to host)`,
          metadata: { spend, recipient_credit: recipientCredit, newly_issued: newlyIssued }
        }, client);
        await logActivity({
          actorGodId: req.god.god_id,
          category: "GIFT",
          actionType: "LIVE_GIFT_SENT",
          targetType: "LIVE_STREAM",
          targetId: streamId,
          targetOwnerGodId: hostGodId,
          title: `Gifted ${spend} DP on "${sRes.rows[0].title}"`,
          summary: `Host received +${recipientCredit} DP (10:100 rule)`,
          metadata: { spend, recipient_credit: recipientCredit }
        }, client);
        return { likes_count: upd.rows[0]?.likes_count || 0, gift_sent: spend, recipient_credit: recipientCredit, newly_issued_amount: newlyIssued };
      });
      return res.json(result);
    }

    return res.status(400).json({ error: "Invalid live interaction action." });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to process live interaction." });
  }
});

// POST /api/live/create — Alias to start
router.post("/create", requireAuth, async (req, res) => {
  req.url = "/start";
  return router.handle(req, res);
});

// POST /api/live/:id/join — Viewer joins an active stream (accurate DB participant count)
router.post("/:id/join", requireAuth, async (req, res) => {
  try {
    const streamId = req.params.id;
    if (!UUID_RE.test(streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const streamCheck = await pool.query("SELECT status, host_god_id, title FROM live_stream WHERE stream_id = $1", [streamId]);
    if (streamCheck.rows.length === 0) return res.status(404).json({ error: "Live stream not found." });
    if (streamCheck.rows[0].status !== "LIVE") return res.status(409).json({ error: "This live stream has already ended." });

    const blockCheck = await pool.query(
      `SELECT 1 FROM god_block
       WHERE (blocker_god_id = $1 AND blocked_god_id = $2)
          OR (blocker_god_id = $2 AND blocked_god_id = $1)
       LIMIT 1`,
      [streamCheck.rows[0].host_god_id, req.god.god_id]
    );
    if (blockCheck.rows.length > 0) {
      return res.status(403).json({ error: "You cannot join this live stream." });
    }

    const insP = await pool.query(
      `INSERT INTO live_stream_participant (stream_id, god_id) VALUES ($1, $2) ON CONFLICT (stream_id, god_id) DO NOTHING RETURNING participant_id`,
      [streamId, req.god.god_id]
    );
    const upd = await pool.query(
      `UPDATE live_stream SET viewer_count = (SELECT COUNT(*)::int FROM live_stream_participant WHERE stream_id = $1) WHERE stream_id = $1 RETURNING viewer_count`,
      [streamId]
    );
    if (insP.rows.length > 0) {
      await Promise.all([
        logLiveInteraction({
          streamId,
          hostGodId: streamCheck.rows[0].host_god_id,
          actorGodId: req.god.god_id,
          interactionType: "JOIN"
        }),
        logActivity({
          actorGodId: req.god.god_id,
          category: "LIVE",
          actionType: "LIVE_JOINED",
          targetType: "LIVE_STREAM",
          targetId: streamId,
          targetOwnerGodId: streamCheck.rows[0].host_god_id,
          title: `Watched "${streamCheck.rows[0].title}"`
        })
      ]);
    }
    return res.json({ message: "Joined stream", viewer_count: upd.rows[0]?.viewer_count ?? 0 });
  } catch (err) {
    return res.status(500).json({ error: "Failed to join stream." });
  }
});

// POST /api/live/:id/leave — Viewer leaves stream (accurate count down to 0)
router.post("/:id/leave", requireAuth, async (req, res) => {
  try {
    const streamId = req.params.id;
    if (!UUID_RE.test(streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    await pool.query("DELETE FROM live_stream_participant WHERE stream_id = $1 AND god_id = $2", [streamId, req.god.god_id]);
    const upd = await pool.query(
      `UPDATE live_stream SET viewer_count = (SELECT COUNT(*)::int FROM live_stream_participant WHERE stream_id = $1) WHERE stream_id = $1 RETURNING viewer_count`,
      [streamId]
    );
    return res.json({ message: "Left stream", viewer_count: upd.rows[0]?.viewer_count ?? 0 });
  } catch (err) {
    return res.status(500).json({ error: "Failed to leave stream." });
  }
});

// POST /api/live/:id/reactions — Send reaction / like
router.post("/:id/reactions", requireAuth, async (req, res) => {
  try {
    const streamId = req.params.id;
    if (!UUID_RE.test(streamId)) {
      return res.status(400).json({ error: "Invalid stream ID format." });
    }
    const upd = await pool.query(
      "UPDATE live_stream SET likes_count = likes_count + 1 WHERE stream_id = $1 RETURNING likes_count",
      [streamId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: "Live stream not found." });
    return res.json({ likes_count: upd.rows[0].likes_count });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send reaction." });
  }
});

router.sweepStaleLiveStreams = sweepStaleLiveStreams;
router.clearGodLiveStatus = clearGodLiveStatus;
module.exports = router;
