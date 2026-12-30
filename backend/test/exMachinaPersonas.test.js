process.env.NODE_ENV = "test";
process.env.USE_EMBEDDED_DB = "true";
delete process.env.EMBEDDED_DB_DIR;

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { resetEmbeddedDb, pool } = require("../src/config/db");
const { createApp } = require("../src/server");
const { AI_BADGE_BLOCK_MSG, AI_BIO_PREFIX } = require("../src/routes/exMachinaPersonas");

let app;

async function loginAs(godname, weakness = "dev1234") {
  const res = await request(app).post("/api/auth/login").send({ godname, weakness });
  assert.equal(res.status, 200, `Login failed for ${godname}`);
  return { token: res.body.token, god: res.body.god };
}

describe("EX MACHINA AI — Admin-Controlled Offline Persona System", () => {
  let admin, user, ateGrace, approvedPostId;

  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
    admin = await loginAs("GOD");
    user = await loginAs("Chronos Prime");
  });

  after(async () => {
    await pool.end();
  });

  it("1. Blocks non-admin users from Ex Machina admin panel API (403)", async () => {
    const r = await request(app)
      .get("/api/ex-machina-personas/overview")
      .set("Authorization", `Bearer ${user.token}`);
    assert.equal(r.status, 403);
  });

  it("2. Admin creates AI 'Ate Grace' (3 posts/hr) with locked badge & disclosure bio", async () => {
    const r = await request(app)
      .post("/api/ex-machina-personas/accounts")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Ate Grace",
        personality: "Kind, loves Bible stories",
        max_posts_per_hour: 3,
        max_comments_per_hour: 5
      });
    assert.equal(r.status, 201);
    ateGrace = r.body.account;
    assert.equal(ateGrace.name, "Ate Grace");
    assert.equal(ateGrace.badge_locked, true);
    assert.equal(ateGrace.max_posts_per_hour, 3);
    assert.ok(ateGrace.bio.startsWith(AI_BIO_PREFIX));
  });

  it("3. Draft -> Admin Queue -> Approve -> Goes live with author_type='ai'", async () => {
    const draftRes = await request(app)
      .post("/api/ex-machina-personas/drafts/generate")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        ai_id: ateGrace.id,
        action_type: "POST",
        topic: "A Story of Kindness",
        override_hours: true
      });
    assert.equal(draftRes.status, 201);
    assert.equal(draftRes.body.status, "PENDING");

    const revRes = await request(app)
      .post(`/api/ex-machina-personas/drafts/${draftRes.body.draft.draft_id}/review`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ decision: "APPROVE" });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.body.status, "APPROVED");
    assert.equal(revRes.body.published.author_type, "ai");
    approvedPostId = revRes.body.published.post_id;

    // User sees AI post with author_type='ai' and account_type='ai'
    const feedRes = await request(app)
      .get("/api/heavenly/feed")
      .set("Authorization", `Bearer ${user.token}`);
    const found = feedRes.body.feed.find((i) => i.post_id === approvedPostId);
    assert.ok(found, "Approved AI post should appear in feed");
    assert.equal(found.author_type, "ai");
    assert.equal(found.account_type, "ai");
  });

  it("4. Real user interacting with AI post triggers AI response (auto-reply & queued DM)", async () => {
    // Enable auto_approve for Ate Grace so public reply goes live immediately
    await request(app)
      .patch(`/api/ex-machina-personas/accounts/${ateGrace.id}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ auto_approve: true });

    const cRes = await request(app)
      .post(`/api/heavenly/posts/${approvedPostId}/comments`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ body: "Thank you for this lovely reflection!" });
    assert.equal(cRes.status, 201);

    const ov = await request(app)
      .get("/api/ex-machina-personas/overview")
      .set("Authorization", `Bearer ${admin.token}`);
    assert.ok(ov.body.audit_logs.length >= 2);
  });

  it("5. Private DM draft ALWAYS goes to PENDING even when auto_approve=true", async () => {
    const dmDraft = await request(app)
      .post("/api/ex-machina-personas/drafts/generate")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        ai_id: ateGrace.id,
        action_type: "DM",
        user_message: "Hello!",
        override_hours: true
      });
    assert.equal(dmDraft.status, 201);
    assert.equal(dmDraft.body.status, "PENDING");
  });

  it("6. Blocks removing AI badge or claiming human identity (400)", async () => {
    const bad1 = await request(app)
      .patch(`/api/ex-machina-personas/accounts/${ateGrace.id}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ badge_locked: false });
    assert.equal(bad1.status, 400);
    assert.equal(bad1.body.error, AI_BADGE_BLOCK_MSG);

    const bad2 = await request(app)
      .patch(`/api/ex-machina-personas/accounts/${ateGrace.id}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ bio: "I am a real human person, not an AI" });
    assert.equal(bad2.status, 400);
    assert.equal(bad2.body.error, AI_BADGE_BLOCK_MSG);
  });

  it("7. Control as AI stamps [Admin Controlled] and blocks impersonating real user (403)", async () => {
    const realTakeover = await request(app)
      .post(`/api/ex-machina-personas/accounts/${user.god.god_id}/control`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ content: "Fake real user message" });
    assert.equal(realTakeover.status, 403);

    const aiTakeover = await request(app)
      .post(`/api/ex-machina-personas/accounts/${ateGrace.id}/control`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ title: "Admin Note", content: "Hello from Admin via Ate Grace!" });
    assert.equal(aiTakeover.status, 201);
    assert.equal(aiTakeover.body.admin_controlled, true);
    assert.equal(aiTakeover.body.published.posted_by_ai_admin_controlled, true);
  });

  it("8. Hide AI accounts user toggle hides AI posts from feed & FYP", async () => {
    const tog = await request(app)
      .patch("/api/ex-machina-personas/preferences/hide-ai")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ hide_ai_accounts: true });
    assert.equal(tog.status, 200);
    assert.equal(tog.body.hide_ai_accounts, true);

    const feedRes = await request(app)
      .get("/api/heavenly/feed")
      .set("Authorization", `Bearer ${user.token}`);
    assert.equal(feedRes.body.feed.some((i) => i.post_id === approvedPostId), false);
  });

  it("9. PAUSE ALL stops AI instantly (409) & audit log has no DELETE route", async () => {
    const pRes = await request(app)
      .post("/api/ex-machina-personas/pause-all")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ paused_all: true });
    assert.equal(pRes.status, 200);
    assert.equal(pRes.body.paused_all, true);

    const blocked = await request(app)
      .post("/api/ex-machina-personas/drafts/generate")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ ai_id: ateGrace.id, action_type: "POST", override_hours: true });
    assert.equal(blocked.status, 409);

    const delAudit = await request(app)
      .delete("/api/ex-machina-personas/audit-log")
      .set("Authorization", `Bearer ${admin.token}`);
    assert.equal(delAudit.status, 404);
  });
});
