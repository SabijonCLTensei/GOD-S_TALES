const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

process.env.USE_EMBEDDED_DB = "true";
process.env.JWT_SECRET = "test_secret_v7_expansion";
delete process.env.EMBEDDED_DB_DIR;

const { createApp } = require("../src/server");
const { pool, resetEmbeddedDb } = require("../src/config/db");

describe("GOD'S TALES V7 — Activity History, Host Live Analytics, Privacy & Arcade Anti-Replay", () => {
  let app;
  let hostToken;
  let hostId;
  let viewerToken;
  let viewerId;

  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
    const hRes = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "dev1234" });
    assert.equal(hRes.status, 200);
    hostToken = hRes.body.token;
    hostId = hRes.body.god.god_id;

    const vRes = await request(app).post("/api/auth/login").send({ godname: "Ignis Sol", weakness: "dev1234" });
    assert.equal(vRes.status, 200);
    viewerToken = vRes.body.token;
    viewerId = vRes.body.god.god_id;
  });

  after(async () => {
    await pool.end();
  });

  it("1. Records live interactions for both user & host, enforcing private host analytics (403 for non-host)", async () => {
    const start = await request(app).post("/api/live/start").set("Authorization", `Bearer ${hostToken}`).send({ title: "Analytics Test Stream" });
    assert.equal(start.status, 201);
    const streamId = start.body.stream.stream_id;

    await request(app).post(`/api/live/${streamId}/join`).set("Authorization", `Bearer ${viewerToken}`);
    await request(app).post(`/api/live/${streamId}/comments`).set("Authorization", `Bearer ${viewerToken}`).send({ body: "Epic stream!" });
    await request(app).post(`/api/live/${streamId}/interact`).set("Authorization", `Bearer ${viewerToken}`).send({ action: "LIKE" });
    await request(app).post(`/api/live/${streamId}/interact`).set("Authorization", `Bearer ${viewerToken}`).send({ action: "GIFT", amount: 10 });

    const mine = await request(app).get("/api/activity/live/mine").set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(mine.status, 200);
    assert.ok(mine.body.items.length >= 4);

    const hosted = await request(app).get(`/api/activity/live/hosted?stream_id=${streamId}`).set("Authorization", `Bearer ${hostToken}`);
    assert.equal(hosted.status, 200);
    assert.equal(hosted.body.summary.total_comments, 1);
    assert.equal(hosted.body.summary.total_likes, 1);
    assert.equal(hosted.body.summary.total_gifts, 1);
    assert.equal(Number(hosted.body.summary.total_dp_spent), 10);

    // Non-host attempting to read another host's private analytics -> 403
    const forbidden = await request(app).get(`/api/activity/live/hosted?host_god_id=${hostId}`).set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(forbidden.status, 403);

    // Paginated general activity scoped to caller
    const act = await request(app).get("/api/activity?limit=2&page=1").set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(act.status, 200);
    assert.equal(act.body.items.length, 2);
    assert.equal(act.body.has_more, true);
  });

  it("2. Enforces profile privacy defaults (liked_visibility = PRIVATE by default)", async () => {
    const post = await request(app).post("/api/heavenly/posts").set("Authorization", `Bearer ${hostToken}`).send({ title: "Privacy Post", body: "Hello cosmos" });
    assert.equal(post.status, 201);
    const postId = post.body.post.post_id;

    await request(app).post(`/api/heavenly/posts/${postId}/react`).set("Authorization", `Bearer ${viewerToken}`).send({ reaction_type: "LIKE" });

    // Other user cannot see viewer's liked_posts by default (PRIVATE)
    const asOther = await request(app).get(`/api/gods/${viewerId}`).set("Authorization", `Bearer ${hostToken}`);
    assert.equal(asOther.status, 200);
    assert.equal(asOther.body.liked_posts.length, 0);
    assert.equal(asOther.body.privacy.liked_visibility, "PRIVATE");

    // Viewer sees their own liked_posts
    const asSelf = await request(app).get(`/api/gods/${viewerId}`).set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(asSelf.status, 200);
    assert.ok(asSelf.body.liked_posts.length >= 1);

    // Opening liked_visibility to PUBLIC exposes it
    await request(app).patch("/api/domain/profile").set("Authorization", `Bearer ${viewerToken}`).send({ liked_visibility: "PUBLIC" });
    const asOtherAfter = await request(app).get(`/api/gods/${viewerId}`).set("Authorization", `Bearer ${hostToken}`);
    assert.ok(asOtherAfter.body.liked_posts.length >= 1);
  });

  it("3. Arcade issues single-use game session nonce, rejects replay (409), and logs history & leaderboards", async () => {
    const gameId = "20202020-1111-1111-1111-111111111101";
    const sessRes = await request(app).post(`/api/games/${gameId}/session`).set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(sessRes.status, 201);
    const { session_id, nonce } = sessRes.body.session;

    const win1 = await request(app)
      .post(`/api/games/${gameId}/win`)
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ outcome: "WON", score: 250, session_id, nonce });
    assert.equal(win1.status, 201);
    assert.equal(win1.body.dp_awarded, 5);

    // Replay same session nonce -> 409 Conflict!
    const replay = await request(app)
      .post(`/api/games/${gameId}/win`)
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ outcome: "WON", score: 999, session_id, nonce });
    assert.equal(replay.status, 409);

    const hist = await request(app).get("/api/games/history").set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(hist.status, 200);
    assert.ok(hist.body.history.length >= 1);

    const lb = await request(app).get("/api/games/leaderboards?period=daily");
    assert.equal(lb.status, 200);
    assert.ok(lb.body.leaderboard.length >= 1);
  });
});
