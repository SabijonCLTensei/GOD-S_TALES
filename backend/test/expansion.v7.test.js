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

    // Omitting session_id & nonce must be rejected (400)
    const missingSess = await request(app)
      .post(`/api/games/${gameId}/win`)
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ outcome: "WON", score: 100 });
    assert.equal(missingSess.status, 400);
  });

  it("4. Allows WASM_WEB/UNITY_WEBGL/GODOT_HTML5 runtimes and blocks unsafe javascript: URLs", async () => {
    const unsafe = await request(app)
      .post("/api/games")
      .set("Authorization", `Bearer ${hostToken}`)
      .send({
        title: "Bad Scheme Game",
        runtime_type: "EXTERNAL_URL",
        app_url: "javascript:alert(1)"
      });
    assert.equal(unsafe.status, 400);

    for (const rt of ["WASM_WEB", "UNITY_WEBGL", "GODOT_HTML5"]) {
      const ok = await request(app)
        .post("/api/games")
        .set("Authorization", `Bearer ${hostToken}`)
        .send({
          title: `Export ${rt}`,
          runtime_type: rt,
          app_url: `https://games.example/${rt.toLowerCase()}/index.html`,
          category: "ACTION",
          orientation: "LANDSCAPE",
          controls_hint: "WASD / Touch"
        });
      assert.equal(ok.status, 201);
      assert.equal(ok.body.game.runtime_type, rt);
    }
  });

  it("5. Logs gift recipient, comment metadata, story/check-in activity, and single-post deep link", async () => {
    const giftRes = await request(app)
      .post("/api/dp/gift")
      .set("Authorization", `Bearer ${hostToken}`)
      .send({ recipient_god_id: viewerId, spend_amount: 10, note: "Blessing" });
    assert.equal(giftRes.status, 201);

    const viewerGiftAct = await request(app)
      .get("/api/activity?category=GIFT")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(viewerGiftAct.status, 200);
    assert.ok(viewerGiftAct.body.items.some((i) => i.action_type === "GIFT_10X_RECEIVED"));

    const post = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${hostToken}`)
      .send({ title: "Deep Link Target", body: "Find this comment" });
    assert.equal(post.status, 201);
    const postId = post.body.post.post_id;

    const commentRes = await request(app)
      .post(`/api/heavenly/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ body: "Exact highlight comment" });
    assert.equal(commentRes.status, 201);
    const commentId = commentRes.body.comment.comment_id;

    const commentAct = await request(app)
      .get("/api/activity?category=COMMENT")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(commentAct.status, 200);
    const matched = commentAct.body.items.find((i) => i.target_id === postId);
    assert.ok(matched);
    assert.equal(matched.metadata.comment_id, commentId);

    const singlePost = await request(app)
      .get(`/api/heavenly/posts/${postId}`)
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(singlePost.status, 200);
    assert.equal(singlePost.body.post.post_id, postId);
    assert.ok(singlePost.body.comments.some((c) => c.comment_id === commentId));

    const storyRes = await request(app)
      .post("/api/stories")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ media_type: "TEXT", caption: "Hello 24h story" });
    assert.equal(storyRes.status, 201);
    const checkinRes = await request(app)
      .post("/api/vault/checkin")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(checkinRes.status, 200);

    const dpAct = await request(app)
      .get("/api/activity?category=DP")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.ok(dpAct.body.items.some((i) => i.action_type === "DAILY_CHECKIN_REWARD"));
  });

  it("6. Supports Messenger replies, edits, reactions, search, read receipts, and soft delete", async () => {
    const m1 = await request(app)
      .post("/api/heavenly/messages")
      .set("Authorization", `Bearer ${hostToken}`)
      .send({ recipient_god_id: viewerId, body: "Greetings traveler" });
    assert.equal(m1.status, 201);
    const pmId1 = m1.body.message_item.pm_id;

    const reply = await request(app)
      .post("/api/heavenly/messages")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ recipient_god_id: hostId, body: "Hello back!", reply_to_pm_id: pmId1 });
    assert.equal(reply.status, 201);
    assert.equal(reply.body.message_item.reply_to_pm_id, pmId1);

    const edited = await request(app)
      .patch(`/api/heavenly/messages/${pmId1}`)
      .set("Authorization", `Bearer ${hostToken}`)
      .send({ body: "Greetings celestial traveler" });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.message_item.body, "Greetings celestial traveler");

    const react = await request(app)
      .post(`/api/heavenly/messages/${pmId1}/react`)
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ emoji: "🔥" });
    assert.equal(react.status, 200);
    assert.equal(react.body.message_item.reactions[viewerId], "🔥");

    const search = await request(app)
      .get("/api/heavenly/messages?q=celestial")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(search.status, 200);
    assert.ok(search.body.messages.some((m) => m.pm_id === pmId1));

    const readRes = await request(app)
      .post("/api/heavenly/messages/read")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ partner_god_id: hostId });
    assert.equal(readRes.status, 200);
    assert.ok(readRes.body.marked_read >= 1);

    const del = await request(app)
      .delete(`/api/heavenly/messages/${pmId1}`)
      .set("Authorization", `Bearer ${hostToken}`);
    assert.equal(del.status, 200);
    assert.equal(del.body.message_item.is_deleted, true);
  });

  it("7. Enriches saved bookmarks with playable media & privacy checks, and returns FYP is_liked for tales/media", async () => {
    const vidPost = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${hostToken}`)
      .send({
        title: "Saved Video Test",
        body: "Playable saved clip",
        post_type: "VIDEO",
        media_url: "/api/uploads/sample-video.mp4"
      });
    assert.equal(vidPost.status, 201);
    const vidPostId = vidPost.body.post.post_id;

    const saveRes = await request(app)
      .post("/api/vault/bookmarks")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ target_type: "HEAVENLY_POST", target_id: vidPostId, title: "Saved Video Test" });
    assert.equal(saveRes.status, 201);

    // Save a non-existent post ID to verify unavailable fallback never leaks URLs
    const deadId = "99999999-9999-9999-9999-999999999999";
    await request(app)
      .post("/api/vault/bookmarks")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ target_type: "HEAVENLY_POST", target_id: deadId, title: "Deleted Clip" });

    const bmRes = await request(app)
      .get("/api/vault/bookmarks")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(bmRes.status, 200);

    const liveBm = bmRes.body.bookmarks.find((b) => b.target_id === vidPostId);
    assert.ok(liveBm);
    assert.equal(liveBm.media_type, "VIDEO");
    assert.equal(liveBm.media_url, "/api/uploads/sample-video.mp4");
    assert.equal(liveBm.author_godname, "Chronos Prime");
    assert.equal(liveBm.is_unavailable, false);

    const deadBm = bmRes.body.bookmarks.find((b) => b.target_id === deadId);
    assert.ok(deadBm);
    assert.equal(deadBm.is_unavailable, true);
    assert.equal(deadBm.media_url, "");

    // Confirm FYP returns is_liked: true for a seeded liked tale (Chronos Prime liked ...6602 in seed.sql)
    const taleId = "66666666-6666-6666-6666-666666666602";
    const fyp = await request(app)
      .get("/api/heavenly/fyp")
      .set("Authorization", `Bearer ${hostToken}`);
    assert.equal(fyp.status, 200);
    const likedTale = fyp.body.recent_tales.find((t) => t.tale_id === taleId);
    assert.ok(likedTale);
    assert.equal(likedTale.is_liked, true);

    // And confirm is_liked: false for viewerToken who did NOT like it
    const fypViewer = await request(app)
      .get("/api/heavenly/fyp")
      .set("Authorization", `Bearer ${viewerToken}`);
    assert.equal(fypViewer.status, 200);
    const viewerTale = fypViewer.body.recent_tales.find((t) => t.tale_id === taleId);
    assert.ok(viewerTale);
    assert.equal(viewerTale.is_liked, false);
  });
});
