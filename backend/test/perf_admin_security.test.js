process.env.USE_EMBEDDED_DB = "true";
delete process.env.EMBEDDED_DB_DIR;
process.env.JWT_SECRET = "test_secret_perf_admin";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const speakeasy = require("speakeasy");
const { createApp } = require("../src/server");
const { pool } = require("../src/config/db");

describe("GOD'S TALES — Performance, GOD/Moderator RBAC, Coupons & 2FA Security", () => {
  let app;
  let adminToken;
  let userToken;
  let modToken;
  let normalGodId;
  let createdPostId;

  before(async () => {
    app = createApp();
    await pool.query("SELECT 1");

    // Seeded admin account is "GOD" (is_admin = TRUE -> role='GOD')
    const adminLogin = await request(app).post("/api/auth/login").send({ godname: "GOD", weakness: "dev1234" });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;
  });

  after(async () => {
    await pool.end();
  });

  it("1. Ignores client-supplied role='GOD' and is_admin=true on signup", async () => {
    const res = await request(app).post("/api/auth/register").send({
      email: "escalate_test@godstales.local",
      godname: "Escalate Test",
      weakness: "safePass123",
      concept_name: "Time",
      role: "GOD",
      is_admin: true,
      age_confirmed: true,
      privacy_consent: true,
      terms_consent: true
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.god.is_admin, false);
    assert.equal(res.body.god.role, "USER");
    userToken = res.body.token;
    normalGodId = res.body.god.god_id;
  });

  it("2. Sets Cache-Control: no-store on whispers/admin and supports pagination on /api/heavenly/feed", async () => {
    const msgRes = await request(app)
      .get("/api/heavenly/messages")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(msgRes.status, 200);
    assert.equal(msgRes.headers["cache-control"], "no-store");

    const feedRes = await request(app)
      .get("/api/heavenly/feed?page=1&limit=10")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(feedRes.status, 200);
    assert.equal(feedRes.body.page, 1);
    assert.equal(feedRes.body.limit, 10);
    assert.equal(typeof feedRes.body.hasMore, "boolean");
  });

  it("3. Enforces RBAC: USER denied admin routes; MODERATOR limited to 1d ban & moderation", async () => {
    const deniedUser = await request(app)
      .get("/api/admin/audit-log")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(deniedUser.status, 403);

    // Create second user and promote to MODERATOR as GOD
    const modReg = await request(app).post("/api/auth/register").send({
      email: "mod_test@godstales.local",
      godname: "Mod Tester",
      weakness: "safePass123",
      concept_name: "Time",
      age_confirmed: true,
      privacy_consent: true,
      terms_consent: true
    });
    assert.equal(modReg.status, 201);
    const modId = modReg.body.god.god_id;

    const promote = await request(app)
      .patch(`/api/admin/gods/${modId}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "MODERATOR" });
    assert.equal(promote.status, 200);

    const modLogin = await request(app).post("/api/auth/login").send({ godname: "Mod Tester", weakness: "safePass123" });
    assert.equal(modLogin.status, 200);
    modToken = modLogin.body.token;

    // Moderator CAN view reports and warn
    const modReports = await request(app).get("/api/admin/reports").set("Authorization", `Bearer ${modToken}`);
    assert.equal(modReports.status, 200);

    const warnRes = await request(app)
      .post(`/api/admin/gods/${normalGodId}/warn`)
      .set("Authorization", `Bearer ${modToken}`)
      .send({ reason: "Test warning" });
    assert.equal(warnRes.status, 200);
    assert.equal(warnRes.body.total_warnings, 1);

    // Moderator CANNOT issue permanent ban or access audit-log or coupons
    const permBan = await request(app)
      .post(`/api/admin/gods/${normalGodId}/ban`)
      .set("Authorization", `Bearer ${modToken}`)
      .send({ duration: "permanent", reason: "Not allowed" });
    assert.equal(permBan.status, 403);

    const modAudit = await request(app).get("/api/admin/audit-log").set("Authorization", `Bearer ${modToken}`);
    assert.equal(modAudit.status, 403);

    const modCoupon = await request(app)
      .post("/api/admin/coupons")
      .set("Authorization", `Bearer ${modToken}`)
      .send({ code: "HACK100", dp_amount: 100 });
    assert.equal(modCoupon.status, 403);
  });

  it("4. Supports post pin & hide (Removed by GOD) for normal users", async () => {
    const postRes = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ title: "Secret Test", body: "Original visible text", post_type: "TEXT" });
    assert.equal(postRes.status, 201);
    createdPostId = postRes.body.post?.post_id;
    assert.ok(createdPostId);

    await request(app)
      .post(`/api/admin/posts/${createdPostId}/pin`)
      .set("Authorization", `Bearer ${adminToken}`);
    await request(app)
      .post(`/api/admin/posts/${createdPostId}/hide`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ hidden: true, reason: "Rule check" });

    const feedUser = await request(app)
      .get("/api/heavenly/feed?page=1&limit=10")
      .set("Authorization", `Bearer ${userToken}`);
    const hiddenPost = feedUser.body.feed.find((x) => x.post_id === createdPostId);
    assert.ok(hiddenPost);
    assert.equal(hiddenPost.title, "Removed by GOD");
  });

  it("5. Supports DP coupon CRUD + 1x-per-user transactional redemption", async () => {
    const create = await request(app)
      .post("/api/admin/coupons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ code: "PASKO100", dp_amount: 100, max_uses: 10 });
    assert.equal(create.status, 201);

    const first = await request(app)
      .post("/api/dp/coupons/redeem")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ code: "pasko100" });
    assert.equal(first.status, 200);
    assert.equal(first.body.dp_credited, 100);

    const second = await request(app)
      .post("/api/dp/coupons/redeem")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ code: "PASKO100" });
    assert.equal(second.status, 409);
  });

  it("6. Requires 'DELETE' confirmation to delete a user and supports GOD-only opt-in 2FA", async () => {
    const badDel = await request(app)
      .delete(`/api/admin/gods/${normalGodId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ confirm: "NO" });
    assert.equal(badDel.status, 400);

    const setup = await request(app)
      .post("/api/admin/2fa/setup")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(setup.status, 200);
    assert.ok(setup.body.base32);
    assert.ok(setup.body.qr_data_url.startsWith("data:image/png;base64,"));

    const code = speakeasy.totp({ secret: setup.body.base32, encoding: "base32" });
    const enable = await request(app)
      .post("/api/admin/2fa/enable")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ totp_code: code });
    assert.equal(enable.status, 200);

    // Login without 2FA should now fail with requires_2fa: true
    const no2fa = await request(app).post("/api/auth/login").send({ godname: "GOD", weakness: "dev1234" });
    assert.equal(no2fa.status, 401);
    assert.equal(no2fa.body.requires_2fa, true);

    const with2fa = await request(app).post("/api/auth/login").send({ godname: "GOD", weakness: "dev1234", totp_code: code });
    assert.equal(with2fa.status, 200);

    // Cleanly disable 2FA after test
    await request(app).post("/api/admin/2fa/disable").set("Authorization", `Bearer ${adminToken}`);
  });
});
