const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

process.env.USE_EMBEDDED_DB = "true";
process.env.JWT_SECRET = "test_secret_v5_verify";
delete process.env.EMBEDDED_DB_DIR;

const { createApp } = require("../src/server");
const { pool, resetEmbeddedDb } = require("../src/config/db");

describe("GOD'S TALES V5 End-to-End Verification Fixes", () => {
  let app;
  let adminToken;
  let godAToken;
  let godAId;
  let godBToken;
  let godBId;

  before(async () => {
    await resetEmbeddedDb();
    app = createApp();

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ godname: "GOD", weakness: "dev1234" });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;

    const aRes = await request(app)
      .post("/api/auth/login")
      .send({ godname: "Chronos Prime", weakness: "dev1234" });
    assert.equal(aRes.status, 200);
    godAToken = aRes.body.token;
    godAId = aRes.body.god.god_id;

    const bRes = await request(app)
      .post("/api/auth/login")
      .send({ godname: "Ignis Sol", weakness: "dev1234" });
    assert.equal(bRes.status, 200);
    godBToken = bRes.body.token;
    godBId = bRes.body.god.god_id;
  });

  after(async () => {
    await pool.end();
  });

  it("1. Enforces OD-06 min_spend and handles idempotent gift replays cleanly", async () => {
    const tooSmall = await request(app)
      .post("/api/dp/gift")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ recipient_god_id: godBId, spend_amount: 0.2, idempotency_key: "v5-min-spend" });
    assert.equal(tooSmall.status, 400);
    assert.match(tooSmall.body.error, /minimum single gift spend/i);

    const idemKey = `v5-idem-${Date.now()}`;
    const first = await request(app)
      .post("/api/dp/gift")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ recipient_god_id: godBId, spend_amount: 5, idempotency_key: idemKey });
    assert.equal(first.status, 201);
    assert.equal(Number(first.body.transaction.sender_debit), 5);
    assert.equal(Number(first.body.transaction.recipient_credit), 50);
    assert.equal(Number(first.body.transaction.newly_issued_amount), 45);

    const replay = await request(app)
      .post("/api/dp/gift")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ recipient_god_id: godBId, spend_amount: 5, idempotency_key: idemKey });
    assert.equal(replay.status, 201);
    assert.equal(replay.body.transaction.tx_id, first.body.transaction.tx_id);
  });

  it("2. Rejects multi-hop concept lineage cycles (A -> B -> A)", async () => {
    const conceptsRes = await request(app).get("/api/concepts");
    assert.equal(conceptsRes.status, 200);
    const list = conceptsRes.body.concepts.filter((c) => !c.is_admin_only);
    assert.ok(list.length >= 2);
    const c1 = list[0].concept_id;
    const c2 = list[1].concept_id;

    // Pick fresh isolated pending->approved pair so we don't collide with seeded recipes
    const makeConcept = async (name) => {
      const p = await request(app)
        .post("/api/concepts/propose")
        .set("Authorization", `Bearer ${godAToken}`)
        .send({ name, category: "TEST", description: "Cycle guard test" });
      assert.equal(p.status, 201);
      const rev = await request(app)
        .post(`/api/admin/concepts/${p.body.concept.concept_id}/review`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "APPROVED" });
      assert.equal(rev.status, 200);
      return p.body.concept.concept_id;
    };

    const a = await makeConcept(`CycleA-${Date.now()}`);
    const b = await makeConcept(`CycleB-${Date.now()}`);
    const c = await makeConcept(`CycleC-${Date.now()}`);

    const r1 = await request(app)
      .post("/api/admin/concepts/relations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ source_concept_id: a, target_concept_id: b, relation_type: "EVOLVES_INTO" });
    assert.equal(r1.status, 201);

    const r2 = await request(app)
      .post("/api/admin/concepts/relations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ source_concept_id: b, target_concept_id: c, relation_type: "EVOLVES_INTO" });
    assert.equal(r2.status, 201);

    // Attempt C -> A (3-hop cycle)
    const cycleAttempt = await request(app)
      .post("/api/admin/concepts/relations")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ source_concept_id: c, target_concept_id: a, relation_type: "EVOLVES_INTO" });
    assert.equal(cycleAttempt.status, 400);
    assert.match(cycleAttempt.body.error, /cycle/i);
    assert.ok(c1 && c2);
  });

  it("3. Live stream GIFT executes real atomic 10:100 DP transfer & blocks self-gifts", async () => {
    const startRes = await request(app)
      .post("/api/live/start")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ title: "Chronos Live Test" });
    assert.equal(startRes.status, 201);
    const streamId = startRes.body.stream.stream_id;

    // Self-gift blocked
    const selfGift = await request(app)
      .post(`/api/live/${streamId}/interact`)
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ action: "GIFT", amount: 10 });
    assert.equal(selfGift.status, 400);

    const beforeA = await request(app).get("/api/dp/ledger").set("Authorization", `Bearer ${godAToken}`);
    const beforeB = await request(app).get("/api/dp/ledger").set("Authorization", `Bearer ${godBToken}`);

    const giftRes = await request(app)
      .post(`/api/live/${streamId}/interact`)
      .set("Authorization", `Bearer ${godBToken}`)
      .send({ action: "GIFT", amount: 10 });
    assert.equal(giftRes.status, 200);
    assert.equal(Number(giftRes.body.recipient_credit), 100);
    assert.equal(Number(giftRes.body.newly_issued_amount), 90);

    const afterA = await request(app).get("/api/dp/ledger").set("Authorization", `Bearer ${godAToken}`);
    const afterB = await request(app).get("/api/dp/ledger").set("Authorization", `Bearer ${godBToken}`);

    assert.equal(Number(afterB.body.account.balance), Number((Number(beforeB.body.account.balance) - 10).toFixed(2)));
    assert.equal(Number(afterA.body.account.balance), Number((Number(beforeA.body.account.balance) + 100).toFixed(2)));
  });

  it("4. Media uploads return Cache-Control header alongside Range 206 support", async () => {
    const payload = Buffer.concat([Buffer.from([0,0,0,24]), Buffer.from("ftypmp42"), Buffer.from("0123456789abcdef-gods-tales-v5")]);
    const up = await request(app)
      .post("/api/media/upload")
      .set("Authorization", `Bearer ${godAToken}`)
      .set("Content-Type", "video/mp4")
      .set("X-Filename", "v5-test.mp4")
      .send(payload);
    assert.equal(up.status, 201);

    const stream = await request(app)
      .get(up.body.file_url)
      .set("Range", "bytes=0-9");
    assert.equal(stream.status, 206);
    assert.ok(stream.headers["cache-control"]);
    assert.equal(stream.headers["accept-ranges"], "bytes");
  });

  it("5. Heavenly post reaction enforces OD-04 daily_cap_dp", async () => {
    // Tighten daily cap via admin policy update
    const orig = await request(app)
      .patch("/api/admin/policies/OD-04_POST_REWARD")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ value: { text_dp: 0.1, media_dp: 0.1, daily_cap_dp: 0.1 } });
    assert.equal(orig.status, 200);

    const postRes = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ title: "Cap Post 1", body: "Testing OD-04 cap", post_type: "TEXT" });
    assert.equal(postRes.status, 201);

    const post2Res = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${godAToken}`)
      .send({ title: "Cap Post 2", body: "Testing OD-04 cap 2", post_type: "TEXT" });
    assert.equal(post2Res.status, 201);

    const r1 = await request(app)
      .post(`/api/heavenly/posts/${postRes.body.post.post_id}/react`)
      .set("Authorization", `Bearer ${godBToken}`)
      .send({ reaction_type: "LIKE" });
    assert.equal(r1.status, 200);
    assert.equal(Number(r1.body.dp_rewarded), 0.1);

    const r2 = await request(app)
      .post(`/api/heavenly/posts/${post2Res.body.post.post_id}/react`)
      .set("Authorization", `Bearer ${godBToken}`)
      .send({ reaction_type: "LIKE" });
    assert.equal(r2.status, 200);
    assert.equal(Number(r2.body.dp_rewarded), 0);

    assert.ok(godAId && godBId);
  });

  it("6. Admin can save active World and Domain policy keys", async () => {
    const activePolicies = [
      ["OD-01_WORLD_CREATE_THRESHOLDS", { min_angels: 500, min_dp: 5000, free_first_world: true }],
      ["OD-02_WORLD_CREATE_LOGIC", { operator: "OR" }],
      ["OD-05_DOMAIN_RENAME", { free_edits: 1, dp_cost: 500, alt_angel_threshold: 50 }]
    ];

    for (const [key, value] of activePolicies) {
      const response = await request(app)
        .patch(`/api/admin/policies/${key}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ value });
      assert.equal(response.status, 200, `${key} should be configurable`);
    }
  });
});
