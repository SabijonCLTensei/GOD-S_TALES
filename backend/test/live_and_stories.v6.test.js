const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const WebSocket = require("ws");
const request = require("supertest");

process.env.USE_EMBEDDED_DB = "true";
process.env.JWT_SECRET = "test_secret_v6_live_gram";
delete process.env.EMBEDDED_DB_DIR;

const { createApp, attachLiveSignaling } = require("../src/server");
const { pool, resetEmbeddedDb } = require("../src/config/db");

function nextMsg(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WS message timeout")), 5000);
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

describe("GOD'S TALES V6 — Cross-Platform Live Signaling, Live Bridge, Stories & Carousels", () => {
  let app;
  let server;
  let port;
  let godAToken;
  let godBToken;

  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
    server = http.createServer(app);
    attachLiveSignaling(server, app.locals.liveTelemetry);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;

    const aRes = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "dev1234" });
    assert.equal(aRes.status, 200);
    godAToken = aRes.body.token;

    const bRes = await request(app).post("/api/auth/login").send({ godname: "Ignis Sol", weakness: "dev1234" });
    assert.equal(bRes.status, 200);
    godBToken = bRes.body.token;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it("1. Serves same-origin /live-bridge HTML page for Android WebView & browsers", async () => {
    const res = await request(app).get("/live-bridge?streamId=abc&role=VIEWER");
    assert.equal(res.status, 200);
    assert.match(res.text, /AndroidLiveBridge/);
    assert.match(res.text, /RTCPeerConnection/);
  });

  it("2. Routes addressed WebRTC OFFER/ANSWER/ICE, tracks viewerCount, survives malformed JSON, and broadcasts STREAM_ENDED", async () => {
    const startRes = await request(app)
      .post("/api/live/start")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ title: "Cross-Platform WebRTC Test" });
    assert.equal(startRes.status, 201);
    const streamId = startRes.body.stream.stream_id;

    const keyRes = await request(app).get("/api/live/stream-key").set("Authorization", `Bearer ${godAToken}`);
    assert.equal(keyRes.status, 200);
    assert.equal(keyRes.body.stream_id, streamId);
    assert.equal(keyRes.body.stream_key, startRes.body.stream.stream_key);

    const hostWs = new WebSocket(`ws://127.0.0.1:${port}/ws/live`);
    const viewerWs = new WebSocket(`ws://127.0.0.1:${port}/ws/live`);
    await Promise.all([
      new Promise((r) => hostWs.once("open", r)),
      new Promise((r) => viewerWs.once("open", r))
    ]);

    const hostStatePromise = nextMsg(hostWs, (d) => d.type === "ROOM_STATE");
    hostWs.send(JSON.stringify({ type: "JOIN_STREAM", streamId, role: "HOST", godname: "Chronos Prime" }));
    const hostState = await hostStatePromise;
    assert.ok(hostState.clientId);

    const hostSawViewer = nextMsg(hostWs, (d) => d.type === "VIEWER_JOINED");
    const viewerStatePromise = nextMsg(viewerWs, (d) => d.type === "ROOM_STATE");
    viewerWs.send(JSON.stringify({ type: "JOIN_STREAM", streamId, role: "VIEWER", godname: "Ignis Sol" }));
    const [joined, viewerState] = await Promise.all([hostSawViewer, viewerStatePromise]);
    assert.equal(joined.viewerCount, 1);
    assert.equal(viewerState.hostClientId, hostState.clientId);

    // Send malformed frame — server must stay alive and keep relaying
    viewerWs.send("{{{not-valid-json");

    const viewerGotOffer = nextMsg(viewerWs, (d) => d.type === "OFFER");
    hostWs.send(JSON.stringify({ type: "OFFER", streamId, targetClientId: joined.clientId, sdp: { type: "offer", sdp: "fake-sdp" } }));
    const offer = await viewerGotOffer;
    assert.equal(offer.fromClientId, hostState.clientId);

    const hostGotAnswer = nextMsg(hostWs, (d) => d.type === "ANSWER");
    viewerWs.send(JSON.stringify({ type: "ANSWER", streamId, targetClientId: hostState.clientId, sdp: { type: "answer", sdp: "fake-answer" } }));
    const answer = await hostGotAnswer;
    assert.equal(answer.fromClientId, joined.clientId);

    const hostGotReqOffer = nextMsg(hostWs, (d) => d.type === "REQUEST_OFFER");
    viewerWs.send(JSON.stringify({ type: "REQUEST_OFFER", streamId, preferredCodec: "vp8" }));
    const reqOffer = await hostGotReqOffer;
    assert.equal(reqOffer.preferredCodec, "vp8");

    viewerWs.send(JSON.stringify({ type: "TELEMETRY", streamId, payload: { ice: "connected", vKB: 120, frames: 30, codec: "vp8" } }));
    await new Promise((r) => setTimeout(r, 40));

    const iceRes = await request(app).get("/api/live/ice-config").set("Authorization", `Bearer ${godAToken}`);
    assert.equal(iceRes.status, 200);
    assert.ok(Array.isArray(iceRes.body.iceServers) && iceRes.body.iceServers.length >= 1);

    const debugRes = await request(app).get(`/api/live/debug/${streamId}`);
    assert.equal(debugRes.status, 200);
    assert.equal(debugRes.body.clients.length, 1);
    assert.equal(debugRes.body.clients[0].codec, "vp8");

    // Verify real MediaMTX probe endpoint & DB join/leave lifecycle while stream is still LIVE
    const healthRes = await request(app).get("/api/live/health");
    assert.equal(healthRes.status, 200);
    assert.equal(typeof healthRes.body.streaming_server_available, "boolean");
    assert.equal(typeof healthRes.body.webrtc_whip_whep_available, "boolean");

    const joinRes = await request(app).post(`/api/live/${streamId}/join`).set("Authorization", `Bearer ${godBToken}`);
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.body.viewer_count, 1);

    const leaveRes = await request(app).post(`/api/live/${streamId}/leave`).set("Authorization", `Bearer ${godBToken}`);
    assert.equal(leaveRes.status, 200);
    assert.equal(leaveRes.body.viewer_count, 0);

    // WS END_STREAM broadcasts STREAM_ENDED AND marks DB row ENDED cleanly (fixes Chronos Prime ghost stream bug)
    const viewerGotEnd = nextMsg(viewerWs, (d) => d.type === "STREAM_ENDED");
    hostWs.send(JSON.stringify({ type: "END_STREAM", streamId }));
    await viewerGotEnd;
    hostWs.close();
    viewerWs.close();

    const endRes = await request(app).post(`/api/live/${streamId}/end`).set("Authorization", `Bearer ${godAToken}`);
    assert.equal(endRes.status, 200);
    assert.equal(endRes.body.stream.status, "ENDED");

    const joinEnded = await request(app).post(`/api/live/${streamId}/join`).set("Authorization", `Bearer ${godBToken}`);
    assert.equal(joinEnded.status, 409);

    const badIdRes = await request(app).get("/api/live/not-a-uuid");
    assert.equal(badIdRes.status, 400);
  });

  it("3. Supports 24h Stories create, list, unique view count, delete, and carousel_urls posts", async () => {
    const createStory = await request(app)
      .post("/api/stories")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ media_type: "TEXT", caption: "Dawn over Chronos Citadel" });
    assert.equal(createStory.status, 201);
    const storyId = createStory.body.story.story_id;

    const listRes = await request(app).get("/api/stories").set("Authorization", `Bearer ${godBToken}`);
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.trays.length >= 1);

    const view1 = await request(app).post(`/api/stories/${storyId}/view`).set("Authorization", `Bearer ${godBToken}`);
    assert.equal(view1.status, 200);
    assert.equal(view1.body.new_view, true);

    const view2 = await request(app).post(`/api/stories/${storyId}/view`).set("Authorization", `Bearer ${godBToken}`);
    assert.equal(view2.status, 200);
    assert.equal(view2.body.new_view, false);

    const del = await request(app).delete(`/api/stories/${storyId}`).set("Authorization", `Bearer ${godAToken}`);
    assert.equal(del.status, 200);

    // Carousel post
    const carouselPost = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({
        title: "Olympus Trio",
        body: "3-slide carousel check",
        post_type: "IMAGE",
        carousel_urls: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"]
      });
    assert.equal(carouselPost.status, 201);
    assert.equal(carouselPost.body.post.carousel_urls.length, 3);

    const fypRes = await request(app).get("/api/heavenly/fyp");
    assert.equal(fypRes.status, 200);
    const found = fypRes.body.heavenly_posts.find((p) => p.post_id === carouselPost.body.post.post_id);
    assert.ok(found);
    assert.equal(found.carousel_urls.length, 3);
  });
});
