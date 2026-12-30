process.env.NODE_ENV = "test";
process.env.USE_EMBEDDED_DB = "true";
delete process.env.EMBEDDED_DB_DIR;

const fs = require("fs");
const os = require("os");
const path = require("path");
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const testMediaRoot = fs.mkdtempSync(path.join(os.tmpdir(), "gods-tales-v3-media-"));
process.env.MEDIA_STORAGE_ROOT = testMediaRoot;
process.env.UPLOAD_DIR = path.join(testMediaRoot, "uploads");

const { resetEmbeddedDb, pool } = require("../src/config/db");
const { createApp } = require("../src/server");

let app;
const uploadedFilesToClean = [];

async function loginAs(godname, weakness = "dev1234") {
  const res = await request(app).post("/api/auth/login").send({ godname, weakness });
  assert.equal(res.status, 200);
  return { token: res.body.token, god: res.body.god };
}

describe("GOD'S TALES V3 Features — Video Upload, Direct Heavenly Posts, PaaS Games & Sovereign DP", () => {
  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
  });

  after(async () => {
    for (const filePath of uploadedFilesToClean) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (_) {}
    }
    await pool.end();
    fs.rmSync(testMediaRoot, { recursive: true, force: true });
  });

  it("1. Uploads local video bytes and streams with HTTP 206 Range + cross-origin header", async () => {
    const chronos = await loginAs("Chronos Prime");
    const sampleBytes = Buffer.concat([Buffer.from([0,0,0,24]), Buffer.from("ftypmp42"), Buffer.from("0123456789ABCDEFVIDEO_TEST_STREAM")]);

    const up = await request(app)
      .post("/api/media/upload")
      .set("Authorization", `Bearer ${chronos.token}`)
      .set("Content-Type", "video/mp4")
      .set("X-Filename", "celestial-clip.mp4")
      .send(sampleBytes);

    assert.equal(up.status, 201);
    assert.equal(up.body.media_type, "VIDEO");
    assert.ok(up.body.file_url.startsWith("/api/uploads/"));
    uploadedFilesToClean.push(path.join(process.env.UPLOAD_DIR, up.body.filename));

    const rangeRes = await request(app)
      .get(up.body.file_url)
      .set("Range", "bytes=0-9");
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers["cross-origin-resource-policy"], "cross-origin");
    assert.equal(rangeRes.headers["accept-ranges"], "bytes");
    assert.equal(rangeRes.headers["content-range"], `bytes 0-9/${sampleBytes.length}`);
    assert.equal(Buffer.from(rangeRes.body).toString(), sampleBytes.subarray(0, 10).toString());

    const missingMediaPost = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ title: "Missing image test", post_type: "IMAGE" });
    assert.equal(missingMediaPost.status, 400);

    const publishedPost = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ title: "Uploaded media visibility test", post_type: "VIDEO", media_url: up.body.file_url });
    assert.equal(publishedPost.status, 201);

    const fyp = await request(app)
      .get("/api/heavenly/fyp")
      .set("Authorization", `Bearer ${chronos.token}`);
    assert.equal(fyp.status, 200);
    assert.ok(fyp.body.heavenly_posts.some(
      (post) => post.post_id === publishedPost.body.post.post_id && post.media_url === up.body.file_url
    ));
  });

  it("2. Any God can post directly to Heavenly Realm without a World, react, and comment", async () => {
    const nerissa = await loginAs("Nerissa Tide"); // Owns 0 Worlds

    const postRes = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({
        title: "Tidal Resonance Video",
        body: "Sharing directly to Heavenly Realm without any World!",
        post_type: "VIDEO",
        media_url: "/api/uploads/sample.mp4"
      });
    assert.equal(postRes.status, 201);
    const postId = postRes.body.post.post_id;

    const chronos = await loginAs("Chronos Prime");
    const reactRes = await request(app)
      .post(`/api/heavenly/posts/${postId}/react`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ reaction_type: "FIRE" });
    assert.equal(reactRes.status, 200);
    assert.equal(reactRes.body.likes_count, 1);

    const cmRes = await request(app)
      .post(`/api/heavenly/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ body: "Incredible dispatch!" });
    assert.equal(cmRes.status, 201);

    const fyp = await request(app).get("/api/heavenly/fyp");
    assert.equal(fyp.status, 200);
    assert.ok(fyp.body.heavenly_posts.some((p) => p.post_id === postId));
  });

  it("3. GOD exercises Creation, Destruction, and Modification over Divine Power", async () => {
    const admin = await loginAs("GOD");
    const vaelen = await loginAs("Vaelen Shade");
    const startBal = Number(vaelen.god.dp_balance);

    // CREATE +150 DP
    const createDp = await request(app)
      .post("/api/admin/dp/adjust")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ target_god_id: vaelen.god.god_id, action: "CREATE", amount: 150, reason: "Mint blessing" });
    assert.equal(createDp.status, 200);
    assert.equal(createDp.body.new_balance, startBal + 150);

    // ERASE -50 DP
    const eraseDp = await request(app)
      .post("/api/admin/dp/adjust")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ target_god_id: vaelen.god.god_id, action: "ERASE", amount: 50, reason: "Decay test" });
    assert.equal(eraseDp.status, 200);
    assert.equal(eraseDp.body.new_balance, startBal + 100);

    // MODIFY exact 777 DP
    const modDp = await request(app)
      .post("/api/admin/dp/adjust")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ target_god_id: vaelen.god.god_id, action: "MODIFY", amount: 777, reason: "Exact decree" });
    assert.equal(modDp.status, 200);
    assert.equal(modDp.body.new_balance, 777);

    // Non-admin blocked
    const forbidden = await request(app)
      .post("/api/admin/dp/adjust")
      .set("Authorization", `Bearer ${vaelen.token}`)
      .send({ target_god_id: vaelen.god.god_id, action: "CREATE", amount: 999 });
    assert.equal(forbidden.status, 403);
  });

  it("4. Celestial Game PaaS: God deploys game -> GOD approves -> Player wins DP", async () => {
    const ignis = await loginAs("Ignis Sol");
    const admin = await loginAs("GOD");
    const nerissa = await loginAs("Nerissa Tide");

    const deploy = await request(app)
      .post("/api/games")
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({
        title: "Solar Dash Mini",
        description: "Test PaaS mini-game",
        runtime_type: "SANDBOX_HTML",
        html_bundle: "<html><body><button>Win</button></body></html>",
        dp_reward_per_win: 7,
        daily_win_cap: 3
      });
    assert.equal(deploy.status, 201);
    assert.equal(deploy.body.game.status, "PENDING_APPROVAL");
    const gameId = deploy.body.game.game_id;

    // Cannot claim DP before GOD approval
    const preWin = await request(app)
      .post(`/api/games/${gameId}/win`)
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({ score: 50 });
    assert.equal(preWin.status, 403);

    // GOD approves
    const approve = await request(app)
      .post(`/api/admin/games/${gameId}/review`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ status: "APPROVED", review_note: "Looks fun!" });
    assert.equal(approve.status, 200);
    assert.equal(approve.body.game.status, "APPROVED");

    // Player wins with server-issued session nonce and gets +7 DP
    const beforeBal = Number((await loginAs("Nerissa Tide")).god.dp_balance);
    const sess = await request(app)
      .post(`/api/games/${gameId}/session`)
      .set("Authorization", `Bearer ${nerissa.token}`);
    assert.equal(sess.status, 201);
    const win = await request(app)
      .post(`/api/games/${gameId}/win`)
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({
        outcome: "WON",
        score: 120,
        session_id: sess.body.session.session_id,
        nonce: sess.body.session.nonce
      });
    assert.equal(win.status, 201);
    assert.equal(win.body.dp_awarded, 7);

    const afterBal = Number((await loginAs("Nerissa Tide")).god.dp_balance);
    assert.equal(afterBal, beforeBal + 7);
  });

  it("5. Cosmic Vault Bookmarks & Daily Celestial Check-In Streak", async () => {
    const chronos = await loginAs("Chronos Prime");

    const bm1 = await request(app)
      .post("/api/vault/bookmarks")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({
        target_type: "TALE",
        target_id: "66666666-6666-6666-6666-666666666601",
        title: "Chronicle I",
        subtitle: "Eternal Winter"
      });
    assert.equal(bm1.status, 201);
    assert.equal(bm1.body.saved, true);

    const listBm = await request(app)
      .get("/api/vault/bookmarks")
      .set("Authorization", `Bearer ${chronos.token}`);
    assert.equal(listBm.status, 200);
    assert.ok(listBm.body.bookmarks.length >= 1);

    const chk1 = await request(app)
      .post("/api/vault/checkin")
      .set("Authorization", `Bearer ${chronos.token}`);
    assert.equal(chk1.status, 200);
    assert.equal(chk1.body.dp_awarded, 5);
    assert.equal(chk1.body.streak_count, 1);

    const chk2 = await request(app)
      .post("/api/vault/checkin")
      .set("Authorization", `Bearer ${chronos.token}`);
    assert.equal(chk2.status, 200);
    assert.equal(chk2.body.already_claimed, true);
    assert.equal(chk2.body.dp_awarded, 0);
  });
});
