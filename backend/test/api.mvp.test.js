process.env.NODE_ENV = "test";
process.env.USE_EMBEDDED_DB = "true";
delete process.env.EMBEDDED_DB_DIR;

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { resetEmbeddedDb, pool } = require("../src/config/db");
const { createApp } = require("../src/server");

let app;

async function loginAs(godname, weakness = "dev1234") {
  const res = await request(app).post("/api/auth/login").send({ godname, weakness });
  assert.equal(res.status, 200, `Login failed for ${godname}: ${JSON.stringify(res.body)}`);
  return { token: res.body.token, god: res.body.god };
}

describe("GOD'S TALES Master Spec V2.0 MVP Integration Suite", () => {
  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
  });

  after(async () => {
    await pool.end();
  });

  it("1. Health check & seeded login with dev1234", async () => {
    const health = await request(app).get("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.status, "ONLINE");

    const chronos = await loginAs("Chronos Prime", "dev1234");
    assert.equal(chronos.god.godname, "Chronos Prime");
    const admin = await loginAs("GOD", "dev1234");
    assert.equal(admin.god.is_admin, true);

    const bad = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "wrongpass" });
    assert.equal(bad.status, 401);
  });

  it("2. Registration validates Concept Dictionary & grants 200 Genesis DP", async () => {
    const invalidConcept = await request(app).post("/api/auth/register").send({
      email: "bad@universe.test",
      godname: "InvalidGod",
      weakness: "dev1234",
      concept_name: "NonExistentConcept",
      age_confirmed: true,
      privacy_consent: true,
      terms_consent: true
    });
    assert.equal(invalidConcept.status, 400);

    const reg = await request(app).post("/api/auth/register").send({
      email: "astra@universe.test",
      godname: "Astra Nova",
      weakness: "dev1234",
      domain_name: "Starlight Bastion",
      concept_name: "Space",
      age_confirmed: true,
      privacy_consent: true,
      terms_consent: true
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.body.token);
    assert.equal(reg.body.primary_concept.name, "Space");

    const dash = await request(app)
      .get("/api/domain/dashboard")
      .set("Authorization", `Bearer ${reg.body.token}`);
    assert.equal(dash.status, 200);
    assert.equal(Number(dash.body.god.dp_balance), 200);

    const deleted = await request(app)
      .delete("/api/auth/account")
      .set("Authorization", `Bearer ${reg.body.token}`)
      .send({ confirmation: "DELETE MY ACCOUNT" });
    assert.equal(deleted.status, 200);
    const deletedLogin = await request(app).post("/api/auth/login").send({ godname: "Astra Nova", weakness: "dev1234" });
    assert.equal(deletedLogin.status, 401);
  });

  it("3. Neighbor request/accept & Angel atomic follow + concept contribution + unfollow (OD-03 & OD-07)", async () => {
    const ignis = await loginAs("Ignis Sol");
    const nerissa = await loginAs("Nerissa Tide");

    // Neighbor flow
    const nbReq = await request(app)
      .post("/api/social/neighbors/request")
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ target_god_id: nerissa.god.god_id });
    assert.equal(nbReq.status, 201);

    const nbAccept = await request(app)
      .post(`/api/social/neighbors/${nbReq.body.neighbor.neighbor_id}/respond`)
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({ action: "ACCEPTED" });
    assert.equal(nbAccept.status, 200);
    assert.equal(nbAccept.body.neighbor.status, "ACCEPTED");

    // Angel follow: Ignis (Fire) follows Nerissa (Water) -> -50 DP & links Fire to Nerissa
    const follow = await request(app)
      .post("/api/social/angels/follow")
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ target_god_id: nerissa.god.god_id });
    assert.equal(follow.status, 201);
    assert.equal(follow.body.contributedConcept.name, "Fire");

    const nerissaDash = await request(app)
      .get("/api/domain/dashboard")
      .set("Authorization", `Bearer ${nerissa.token}`);
    assert.ok(nerissaDash.body.angel_contributed_concepts.some((c) => c.concept_name === "Fire"));

    // Unfollow deactivates active link
    const unfollow = await request(app)
      .post("/api/social/angels/unfollow")
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ target_god_id: nerissa.god.god_id });
    assert.equal(unfollow.status, 200);

    const nerissaDashAfter = await request(app)
      .get("/api/domain/dashboard")
      .set("Authorization", `Bearer ${nerissa.token}`);
    assert.equal(nerissaDashAfter.body.angel_contributed_concepts.some((c) => c.concept_name === "Fire"), false);
  });

  it("4. Confirmed 10:100 DP Gift rule, 9x newly issued ledgering & idempotency (OD-06)", async () => {
    const chronos = await loginAs("Chronos Prime");
    const nerissa = await loginAs("Nerissa Tide");

    const beforeNerissa = await request(app)
      .get("/api/dp/ledger")
      .set("Authorization", `Bearer ${nerissa.token}`);
    const startBal = Number(beforeNerissa.body.account.balance);

    const key = "gift-idem-101";
    const g1 = await request(app)
      .post("/api/dp/gift")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ recipient_god_id: nerissa.god.god_id, spend_amount: 10, idempotency_key: key });
    assert.equal(g1.status, 201);
    assert.equal(Number(g1.body.transaction.sender_debit), 10);
    assert.equal(Number(g1.body.transaction.recipient_credit), 100);
    assert.equal(Number(g1.body.transaction.newly_issued_amount), 90);

    // Retry with same idempotency key does NOT double-credit
    const g2 = await request(app)
      .post("/api/dp/gift")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ recipient_god_id: nerissa.god.god_id, spend_amount: 10, idempotency_key: key });
    assert.equal(g2.status, 201);

    const afterNerissa = await request(app)
      .get("/api/dp/ledger")
      .set("Authorization", `Bearer ${nerissa.token}`);
    assert.equal(Number(afterNerissa.body.account.balance), startBal + 100);
  });

  it("5. Multi-World threshold (OD-01/OD-02), Entry approval gating & Strict Avatar Anonymity (Decisions #1, #2, #4, #7)", async () => {
    const chronos = await loginAs("Chronos Prime"); // Has 5390 DP -> eligible for 2nd World
    const nerissa = await loginAs("Nerissa Tide");
    const ignis = await loginAs("Ignis Sol");

    // Chronos creates 2nd World
    const w2 = await request(app)
      .post("/api/worlds")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({
        name: "The Astral Clockwork",
        tagline: "Gears turning across timeless stars.",
        main_scenario: "Each orbit rewrites a lost century."
      });
    assert.equal(w2.status, 201);
    const worldId = w2.body.world.world_id;

    // Ignis (800 DP, 0 Angels) cannot create a 2nd World if already owns 1, or let's test Nerissa creating 1st (free) then blocked on 2nd
    const nW1 = await request(app)
      .post("/api/worlds")
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({ name: "Tidal Sanctum", main_scenario: "Waves remember every oath." });
    assert.equal(nW1.status, 201);
    assert.equal(nW1.body.dpSpent, 0);

    const nW2 = await request(app)
      .post("/api/worlds")
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({ name: "Blocked Second World", main_scenario: "Should be blocked." });
    assert.equal(nW2.status, 403);

    // Ignis creates Avatar in Chronos's 2nd World -> blocked from Tale/Convo before approval
    const avRes = await request(app)
      .post("/api/avatars")
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({
        world_id: worldId,
        avatar_name: "Cinder Watchman",
        character_bio: "Keeps the furnace alive.",
        application_message: "Humbly seeking entry."
      });
    assert.equal(avRes.status, 201);
    const avatarId = avRes.body.avatar.avatar_id;
    const requestId = avRes.body.request.request_id;

    const blockedTale = await request(app)
      .post(`/api/worlds/${worldId}/tales`)
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ title: "Unauthorized Tale", content: "Should fail." });
    assert.equal(blockedTale.status, 403);

    // Chronos approves Ignis's entry request
    const approve = await request(app)
      .post(`/api/worlds/${worldId}/requests/${requestId}/review`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ decision: "APPROVED" });
    assert.equal(approve.status, 200);

    // Now Ignis publishes a Tale contribution & Convo Story Idea
    const tale = await request(app)
      .post(`/api/worlds/${worldId}/tales`)
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ title: "Sparks in the Gears", content: "A lone watchman lights the mainspring." });
    assert.equal(tale.status, 201);
    assert.equal(tale.body.tale.canon_status, "CONTRIBUTION");

    // Verify strict Avatar anonymity for Nerissa (third-party viewer) on BOTH World members & Tales!
    const worldViewAsNerissa = await request(app)
      .get(`/api/worlds/${worldId}`)
      .set("Authorization", `Bearer ${nerissa.token}`);
    const member = worldViewAsNerissa.body.members.find((m) => m.avatar_id === avatarId);
    assert.equal(member.avatar_name, "Cinder Watchman");
    assert.equal(member.is_identity_revealed, false);
    assert.equal(member.revealed_god, null);

    const talesAsNerissa = await request(app)
      .get(`/api/worlds/${worldId}/tales`)
      .set("Authorization", `Bearer ${nerissa.token}`);
    const postedTale = talesAsNerissa.body.tales.find((t) => t.tale_id === tale.body.tale.tale_id);
    assert.equal(postedTale.author_display_name, "Cinder Watchman");
    assert.equal(postedTale.revealed_author_god_id, null);
    assert.equal(postedTale.author_god_id, undefined);

    // Explicit identity reveal exposes Godname
    const reveal = await request(app)
      .post(`/api/avatars/${avatarId}/reveal`)
      .set("Authorization", `Bearer ${ignis.token}`);
    assert.equal(reveal.status, 200);

    const worldAfterReveal = await request(app)
      .get(`/api/worlds/${worldId}`)
      .set("Authorization", `Bearer ${nerissa.token}`);
    const revealedMember = worldAfterReveal.body.members.find((m) => m.avatar_id === avatarId);
    assert.equal(revealedMember.is_identity_revealed, true);
    assert.equal(revealedMember.revealed_god.godname, "Ignis Sol");
  });

  it("6. Tale Likes, Comments, Chapter Versioning, Convo Idea-to-Tale & Concept Synthesis", async () => {
    const chronos = await loginAs("Chronos Prime");
    const nerissa = await loginAs("Nerissa Tide");
    const winterWorldId = "33333333-3333-3333-3333-333333333301";
    const seededTaleId = "66666666-6666-6666-6666-666666666601";
    const seededChapterId = "77777777-7777-7777-7777-777777777701";

    // Edit chapter -> increments version & creates tale_version
    const editCh = await request(app)
      .patch(`/api/worlds/${winterWorldId}/tales/${seededTaleId}/chapters/${seededChapterId}`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ title: "Chapter 1: Ashen Snow (Revised)" });
    assert.equal(editCh.status, 200);
    assert.equal(editCh.body.chapter.version_number, 2);

    const vers = await request(app).get(`/api/worlds/${winterWorldId}/tales/${seededTaleId}/versions`);
    assert.equal(vers.status, 200);
    assert.ok(vers.body.versions.length >= 2);

    // Like Tale (idempotent) -> awards 0.1 DP once
    const like1 = await request(app)
      .post(`/api/worlds/${winterWorldId}/tales/${seededTaleId}/like`)
      .set("Authorization", `Bearer ${nerissa.token}`);
    assert.equal(like1.status, 200);
    assert.equal(like1.body.already_liked, false);
    assert.equal(like1.body.dp_rewarded, 0.1);

    const like2 = await request(app)
      .post(`/api/worlds/${winterWorldId}/tales/${seededTaleId}/like`)
      .set("Authorization", `Bearer ${nerissa.token}`);
    assert.equal(like2.status, 200);
    assert.equal(like2.body.already_liked, true);

    // Convo Idea -> Converted to Tale
    const ideaMsg = await request(app)
      .post(`/api/worlds/${winterWorldId}/convo`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ body: "A frozen Leviathan awakens beneath the Sun-Hearth.", is_idea_proposal: true });
    assert.equal(ideaMsg.status, 201);

    const conv = await request(app)
      .patch(`/api/worlds/${winterWorldId}/convo/${ideaMsg.body.message_item.message_id}/idea`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ idea_status: "CONVERTED_TO_TALE", tale_title: "Awakening of the Leviathan" });
    assert.equal(conv.status, 200);
    assert.equal(conv.body.converted_tale.canon_status, "CONTRIBUTION");

    // Concept synthesis: Fire + Water -> Steam
    const synth = await request(app)
      .post("/api/concepts/combine")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({
        concept_a_id: "11111111-1111-1111-1111-111111111102",
        concept_b_id: "11111111-1111-1111-1111-111111111103"
      });
    assert.equal(synth.status, 200);
    assert.equal(synth.body.concept.name, "Steam");
  });

  it("7. Search, Heavenly FYP, PM privacy & Admin Governance", async () => {
    const chronos = await loginAs("Chronos Prime");
    const admin = await loginAs("GOD");

    const fyp = await request(app)
      .get("/api/heavenly/fyp")
      .set("Authorization", `Bearer ${chronos.token}`);
    assert.equal(fyp.status, 200);
    assert.ok(fyp.body.recommended_gods.length > 0);

    const search = await request(app).get("/api/search?q=Winter");
    assert.equal(search.status, 200);
    assert.ok(search.body.worlds.some((w) => w.name.includes("Eternal Winter")));

    // User submits report -> Admin resolves it
    const rep = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ target_type: "WORLD", target_id: "33333333-3333-3333-3333-333333333301", reason: "Test audit" });
    assert.equal(rep.status, 201);

    const resolve = await request(app)
      .post(`/api/admin/reports/${rep.body.report.report_id}/resolve`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ status: "DISMISSED", resolution_note: "Verified harmless." });
    assert.equal(resolve.status, 200);
    assert.equal(resolve.body.report.status, "DISMISSED");

    const nonAdmin = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${chronos.token}`);
    assert.equal(nonAdmin.status, 403);
  });
});
