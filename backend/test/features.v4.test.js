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
  assert.equal(res.status, 200);
  return { token: res.body.token, god: res.body.god };
}

describe("GOD'S TALES V4 Features — Login DP Balance, Post Edit, Reaction Toggle, Echo & Search", () => {
  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
  });

  after(async () => {
    await pool.end();
  });

  it("1. Login returns dp_balance and profile fields; author can edit post & toggle reactions", async () => {
    const chronos = await loginAs("Chronos Prime");
    assert.ok(Number.isFinite(Number(chronos.god.dp_balance)));

    const postRes = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({
        title: "Chronos Dispatch #TimeWeave",
        body: "Testing #TimeWeave #WinterLore hashtags!",
        post_type: "TEXT"
      });
    assert.equal(postRes.status, 201);
    const postId = postRes.body.post.post_id;

    // Edit post
    const patchRes = await request(app)
      .patch(`/api/heavenly/posts/${postId}`)
      .set("Authorization", `Bearer ${chronos.token}`)
      .send({ title: "Chronos Edited Dispatch #TimeWeave" });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.post.title, "Chronos Edited Dispatch #TimeWeave");

    // React FIRE, switch to COSMIC, then toggle off COSMIC
    const ignis = await loginAs("Ignis Sol");
    const r1 = await request(app)
      .post(`/api/heavenly/posts/${postId}/react`)
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ reaction_type: "FIRE" });
    assert.equal(r1.status, 200);
    assert.equal(r1.body.likes_count, 1);
    assert.equal(r1.body.reaction_counts.FIRE, 1);

    const r2 = await request(app)
      .post(`/api/heavenly/posts/${postId}/react`)
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ reaction_type: "COSMIC" });
    assert.equal(r2.status, 200);
    assert.equal(r2.body.reaction_counts.FIRE, 0);
    assert.equal(r2.body.reaction_counts.COSMIC, 1);

    const r3 = await request(app)
      .post(`/api/heavenly/posts/${postId}/react`)
      .set("Authorization", `Bearer ${ignis.token}`)
      .send({ reaction_type: "COSMIC" });
    assert.equal(r3.status, 200);
    assert.equal(r3.body.removed, true);
    assert.equal(r3.body.likes_count, 0);
    assert.equal(r3.body.reaction_counts.COSMIC, 0);
  });

  it("2. Echo/Repost preserves anonymous Avatar identity & FYP returns trending_tags + search finds posts", async () => {
    const nerissa = await loginAs("Nerissa Tide");
    const fypBefore = await request(app).get("/api/heavenly/fyp");
    assert.equal(fypBefore.status, 200);

    // Find an anonymous Tale from seed data
    const anonTale = fypBefore.body.recent_tales.find((t) => !t.revealed_author_god_id);
    assert.ok(anonTale, "Expected at least one anonymous seeded Tale");

    const echoRes = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${nerissa.token}`)
      .send({
        body: "Worth reading! #TidalEcho",
        post_type: "TEXT",
        echo_target_type: "TALE",
        echo_target_id: anonTale.tale_id
      });
    assert.equal(echoRes.status, 201);

    const fypAfter = await request(app).get("/api/heavenly/fyp");
    assert.equal(fypAfter.status, 200);
    const echoedPost = fypAfter.body.heavenly_posts.find((p) => p.post_id === echoRes.body.post.post_id);
    assert.ok(echoedPost.echo_preview);
    assert.equal(echoedPost.echo_preview.target_type, "TALE");
    assert.equal(echoedPost.echo_preview.author_label, anonTale.author_display_name);
    assert.ok(fypAfter.body.trending_tags.some((t) => t.tag.toLowerCase() === "#tidalecho"));

    const searchRes = await request(app).get("/api/search?q=TidalEcho");
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.heavenly_posts.some((p) => p.post_id === echoRes.body.post.post_id));

    const profRes = await request(app).get(`/api/gods/${nerissa.god.god_id}`);
    assert.equal(profRes.status, 200);
    assert.ok(profRes.body.heavenly_posts.some((p) => p.post_id === echoRes.body.post.post_id));
  });
});
