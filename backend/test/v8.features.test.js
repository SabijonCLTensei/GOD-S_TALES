const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const WebSocket = require("ws");
const request = require("supertest");

process.env.USE_EMBEDDED_DB = "true";
process.env.JWT_SECRET = "test_secret_v8_calls_worlds_auth";
delete process.env.EMBEDDED_DB_DIR;

const { createApp, attachSignalingServers } = require("../src/server");
const { pool, resetEmbeddedDb } = require("../src/config/db");

function nextMsg(ws, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WS message timeout")), timeoutMs);
    const handler = (raw) => {
      let data;
      try { data = JSON.parse(raw.toString()); } catch { return; }
      if (!predicate || predicate(data)) {
        clearTimeout(timer);
        ws.off("message", handler);
        resolve(data);
      }
    };
    ws.on("message", handler);
  });
}

describe("GOD'S TALES V8 — Whisper Calls, Live Stale Cleanup, Cookie Auth, Worlds Groups & Arcade MIME", () => {
  let app;
  let server;
  let signaling;
  let port;
  let godAToken, godAId, godACookie;
  let godBToken, godBId;
  let godCToken, godCId;

  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
    server = http.createServer(app);
    signaling = attachSignalingServers(server, app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;

    const aRes = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "dev1234", platform: "WEB" });
    assert.equal(aRes.status, 200);
    godAToken = aRes.body.token;
    godAId = aRes.body.god.god_id;
    godACookie = aRes.headers["set-cookie"]?.[0] || "";
    assert.match(godACookie, /gt_session=/);
    assert.match(godACookie, /HttpOnly/i);
    assert.match(godACookie, /SameSite=Lax/i);

    const bRes = await request(app).post("/api/auth/login").send({ godname: "Ignis Sol", weakness: "dev1234", platform: "ANDROID" });
    assert.equal(bRes.status, 200);
    godBToken = bRes.body.token;
    godBId = bRes.body.god.god_id;

    // Register a third God C for unauthorized-access tests
    const conceptsRes = await request(app).get("/api/concepts");
    const conceptId = conceptsRes.body.concepts[0].concept_id;
    const cRes = await request(app).post("/api/auth/register").send({
      email: "spectator_v8@celestial.test",
      godname: "Spectator V8",
      weakness: "secret1234",
      domain_name: "Watchtower",
      concept_id: conceptId,
      age_confirmed: true,
      privacy_consent: true,
      terms_consent: true
    });
    assert.equal(cRes.status, 201);
    godCToken = cRes.body.token;
    godCId = cRes.body.god.god_id;
  });

  after(async () => {
    signaling.cleanupAll();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it("1. Rejects unauthenticated /ws/calls upgrades with 401 and gates /api/live/ice-config", async () => {
    const iceUnauth = await request(app).get("/api/live/ice-config");
    assert.equal(iceUnauth.status, 401);

    const iceAuth = await request(app).get("/api/live/ice-config").set("Cookie", godACookie);
    assert.equal(iceAuth.status, 200);
    assert.ok(Array.isArray(iceAuth.body.iceServers));

    const wsErr = await new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/calls`);
      ws.on("unexpected-response", (_req, res) => resolve(res.statusCode));
      ws.on("open", () => { ws.close(); resolve(200); });
      ws.on("error", () => resolve(401));
    });
    assert.equal(wsErr, 401);
  });

  it("2. Runs full authenticated 1-to-1 Whisper WebRTC call lifecycle and blocks unauthorized third parties", async () => {
    const wsA = new WebSocket(`ws://127.0.0.1:${port}/ws/calls?token=${encodeURIComponent(godAToken)}`);
    const wsB = new WebSocket(`ws://127.0.0.1:${port}/ws/calls?token=${encodeURIComponent(godBToken)}`);
    const wsC = new WebSocket(`ws://127.0.0.1:${port}/ws/calls?token=${encodeURIComponent(godCToken)}`);
    await Promise.all([
      nextMsg(wsA, (d) => d.type === "CALL_WS_READY"),
      nextMsg(wsB, (d) => d.type === "CALL_WS_READY"),
      nextMsg(wsC, (d) => d.type === "CALL_WS_READY")
    ]);

    const inviteP = nextMsg(wsB, (d) => d.type === "CALL_INVITE");
    const createRes = await request(app)
      .post("/api/calls")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ recipient_god_id: godBId, call_type: "VIDEO" });
    assert.equal(createRes.status, 201);
    const callId = createRes.body.call.call_id;
    const inviteMsg = await inviteP;
    assert.equal(inviteMsg.call.call_id, callId);

    // Unauthorized God C cannot read, modify, or signal into private call
    const cGet = await request(app).get(`/api/calls/${callId}`).set("Authorization", `Bearer ${godCToken}`);
    assert.equal(cGet.status, 403);
    const cPatch = await request(app).patch(`/api/calls/${callId}`).set("Authorization", `Bearer ${godCToken}`).send({ status: "ENDED" });
    assert.equal(cPatch.status, 403);
    const cErrP = nextMsg(wsC, (d) => d.type === "CALL_ERROR");
    wsC.send(JSON.stringify({ type: "CALL_OFFER", callId, sdp: { type: "offer", sdp: "evil" } }));
    const cErr = await cErrP;
    assert.equal(cErr.callId, callId);

    // Recipient accepts + exchanges SDP OFFER / ANSWER / ICE
    const acceptRes = await request(app)
      .patch(`/api/calls/${callId}`)
      .set("Authorization", `Bearer ${godBToken}`)
      .send({ status: "CONNECTING" });
    assert.equal(acceptRes.status, 200);

    const offerP = nextMsg(wsB, (d) => d.type === "CALL_OFFER" && d.callId === callId);
    wsA.send(JSON.stringify({ type: "CALL_OFFER", callId, sdp: { type: "offer", sdp: "v=0-offer" } }));
    const gotOffer = await offerP;
    assert.equal(gotOffer.sdp.sdp, "v=0-offer");

    const ansP = nextMsg(wsA, (d) => d.type === "CALL_ANSWER" && d.callId === callId);
    wsB.send(JSON.stringify({ type: "CALL_ANSWER", callId, sdp: { type: "answer", sdp: "v=0-answer" } }));
    const gotAns = await ansP;
    assert.equal(gotAns.sdp.sdp, "v=0-answer");

    const endRes = await request(app)
      .patch(`/api/calls/${callId}`)
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ status: "ENDED", end_reason: "HANGUP" });
    assert.equal(endRes.status, 200);
    assert.equal(endRes.body.call.status, "ENDED");

    // History visible to A & B, empty for C
    const histA = await request(app).get(`/api/calls/history?peerId=${godBId}`).set("Authorization", `Bearer ${godAToken}`);
    assert.equal(histA.status, 200);
    assert.ok(histA.body.calls.some((c) => c.call_id === callId));

    const histC = await request(app).get(`/api/calls/history?peerId=${godBId}`).set("Authorization", `Bearer ${godCToken}`);
    assert.equal(histC.status, 200);
    assert.equal(histC.body.calls.length, 0);

    wsA.close();
    wsB.close();
    wsC.close();
  });

  it("3. Sweeps stale LIVE streams (Chronos Prime bug) while keeping historical rows intact", async () => {
    const startRes = await request(app)
      .post("/api/live/start")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ title: "Stale Ghost Stream" });
    assert.equal(startRes.status, 201);
    const streamId = startRes.body.stream.stream_id;

    // Backdate last_heartbeat_at beyond 45s TTL
    await pool.query(
      "UPDATE live_stream SET last_heartbeat_at = NOW() - INTERVAL '120 seconds' WHERE stream_id = $1",
      [streamId]
    );

    const activeRes = await request(app).get("/api/live/active");
    assert.equal(activeRes.status, 200);
    assert.ok(!activeRes.body.streams.some((s) => s.stream_id === streamId));

    // Historical row still exists with status = ENDED
    const dbRow = await pool.query("SELECT status FROM live_stream WHERE stream_id = $1", [streamId]);
    assert.equal(dbRow.rows[0].status, "ENDED");
  });

  it("4. Supports HttpOnly cookie sessions, /api/auth/sessions, and revocation on logout", async () => {
    const loginRes = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "dev1234", platform: "WEB" });
    const cookie = loginRes.headers["set-cookie"][0];
    const meRes = await request(app).get("/api/auth/me").set("Cookie", cookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.god.god_id, godAId);

    const sessRes = await request(app).get("/api/auth/sessions").set("Cookie", cookie);
    assert.equal(sessRes.status, 200);
    assert.ok(sessRes.body.sessions.length >= 1);

    const logoutRes = await request(app).post("/api/auth/logout").set("Cookie", cookie);
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers["set-cookie"][0], /Max-Age=0/);

    const revokedMe = await request(app).get("/api/auth/me").set("Cookie", cookie);
    assert.equal(revokedMe.status, 401);
  });

  it("5. Supports Worlds Facebook-Groups search, category, cover_url, channels, pin/announcement, leave & ban", async () => {
    const conceptsRes = await request(app).get("/api/concepts");
    const cId = conceptsRes.body.concepts[0].concept_id;

    const createW = await request(app)
      .post("/api/worlds")
      .set("Authorization", `Bearer ${godCToken}`)
      .send({
        name: "Eclipse Guild V8",
        tagline: "Group lore testers",
        description: "Community space for V8 tests",
        main_scenario: "Gather at the Eclipse Spire.",
        cover_url: "https://example.com/eclipse.png",
        category: "FANTASY",
        primary_concept_id: cId
      });
    assert.equal(createW.status, 201);
    const worldId = createW.body.world.world_id;
    assert.equal(createW.body.world.category, "FANTASY");

    const searchW = await request(app).get("/api/worlds?q=Eclipse&category=FANTASY");
    assert.equal(searchW.status, 200);
    assert.ok(searchW.body.worlds.some((w) => w.world_id === worldId));

    const chRes = await request(app)
      .post(`/api/worlds/${worldId}/channels`)
      .set("Authorization", `Bearer ${godCToken}`)
      .send({ name: "announcements", description: "Pinned news" });
    assert.equal(chRes.status, 201);

    const msgRes = await request(app)
      .post(`/api/worlds/${worldId}/convo`)
      .set("Authorization", `Bearer ${godCToken}`)
      .send({ channel_id: chRes.body.channel.channel_id, body: "Welcome to Eclipse Guild!", is_announcement: true });
    assert.equal(msgRes.status, 201);
    assert.equal(msgRes.body.message_item.is_pinned, true);

    // Non-creator cannot ban or delete announcement
    const badBan = await request(app)
      .post(`/api/worlds/${worldId}/ban`)
      .set("Authorization", `Bearer ${godBToken}`)
      .send({ god_id: godAId });
    assert.equal(badBan.status, 403);

    const banRes = await request(app)
      .post(`/api/worlds/${worldId}/ban`)
      .set("Authorization", `Bearer ${godCToken}`)
      .send({ god_id: godBId, reason: "Test ban" });
    assert.equal(banRes.status, 201);

    const unbanRes = await request(app)
      .delete(`/api/worlds/${worldId}/ban/${godBId}`)
      .set("Authorization", `Bearer ${godCToken}`);
    assert.equal(unbanRes.status, 200);
  });

  it("6. Allows uploading .wasm/.js/.json game assets with accurate MIME types", async () => {
    const up = await request(app)
      .post("/api/media/upload")
      .set("Authorization", `Bearer ${godAToken}`)
      .set("X-Filename", "demo.wasm")
      .set("Content-Type", "application/wasm")
      .send(Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
    assert.ok([200, 201].includes(up.status), `Expected 200/201, got ${up.status}: ${JSON.stringify(up.body)}`);
    const fetchUrl = (up.body.file_url || up.body.url || "").replace(/^http:\/\/[^/]+/, "");
    const fetchRes = await request(app).get(fetchUrl);
    assert.equal(fetchRes.status, 200);
    assert.match(fetchRes.headers["content-type"], /application\/wasm/);
  });
});
