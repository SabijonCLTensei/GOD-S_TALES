process.env.USE_EMBEDDED_DB = "true";
delete process.env.EMBEDDED_DB_DIR;
process.env.JWT_SECRET = "test_secret_v9";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { createApp } = require("../src/server");
const { pool } = require("../src/config/db");
const { sendNotification, __resetDedupeForTests } = require("../src/config/notify");

describe("GOD'S TALES V9 — Notifications, Call History/Dup Guard, Live FIT & Domain CORS", () => {
  let app;
  let tokenA;
  let tokenB;
  let godA;
  let godB;

  before(async () => {
    app = createApp();
    await pool.query("SELECT 1");

    const loginA = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "dev1234" });
    assert.equal(loginA.status, 200);
    tokenA = loginA.body.token;
    godA = loginA.body.god;

    const loginB = await request(app).post("/api/auth/login").send({ godname: "Ignis Sol", weakness: "dev1234" });
    assert.equal(loginB.status, 200);
    tokenB = loginB.body.token;
    godB = loginB.body.god;
  });

  after(async () => {
    await pool.end();
  });

  it("1. Serves /live-bridge with default FIT (contain) scaling", async () => {
    const res = await request(app).get("/live-bridge?streamId=test&role=VIEWER");
    assert.equal(res.status, 200);
    assert.match(res.text, /let fitMode = "contain"/);
    assert.match(res.text, /video\s*\{[\s\S]*?object-fit:\s*contain/);
    assert.match(res.text, /img#frameImg\s*\{[\s\S]*?object-fit:\s*contain/);
  });

  it("2. Allows godstales.dpdns.org origins via CORS", async () => {
    for (const origin of [
      "https://godstales.dpdns.org",
      "https://www.godstales.dpdns.org",
      "https://api.godstales.dpdns.org"
    ]) {
      const res = await request(app).get("/api/health").set("Origin", origin);
      assert.equal(res.status, 200);
      assert.equal(res.headers["access-control-allow-origin"], origin);
    }
  });

  it("3. Supports notification preferences, bulk updates, and VAPID status endpoint", async () => {
    const vapid = await request(app).get("/api/notifications/vapid-public-key");
    assert.equal(vapid.status, 200);
    assert.equal(typeof vapid.body.enabled, "boolean");

    const prefs = await request(app)
      .get("/api/notifications/preferences")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(prefs.status, 200);
    assert.ok(Array.isArray(prefs.body.categoryMeta));
    assert.ok(prefs.body.categories.includes("INCOMING_CALL"));
    assert.ok(prefs.body.categories.includes("MISSED_CALL"));

    const upd = await request(app)
      .post("/api/notifications/preferences")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ category: "LIKE", enabled: false });
    assert.equal(upd.status, 200);

    const bulk = await request(app)
      .post("/api/notifications/preferences/bulk")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ preferences: { ECHO: false, COMMENT: true } });
    assert.equal(bulk.status, 200);

    const afterPrefs = await request(app)
      .get("/api/notifications/preferences")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(afterPrefs.body.preferences.LIKE, false);
    assert.equal(afterPrefs.body.preferences.ECHO, false);
    assert.equal(afterPrefs.body.preferences.COMMENT, true);
  });

  it("4. sendNotification suppresses self-actions, duplicates, and disabled categories", async () => {
    __resetDedupeForTests();

    const selfRes = await sendNotification({
      godId: godA.god_id,
      actorGodId: godA.god_id,
      category: "COMMENT",
      title: "Self comment",
      body: "Should skip"
    });
    assert.equal(selfRes.skipped, true);
    assert.equal(selfRes.reason, "SELF_ACTION");

    const disabledRes = await sendNotification({
      godId: godA.god_id,
      actorGodId: godB.god_id,
      category: "LIKE",
      title: "Disabled like",
      body: "Should skip"
    });
    assert.equal(disabledRes.skipped, true);
    assert.equal(disabledRes.reason, "DISABLED_BY_PREFERENCE");

    const first = await sendNotification({
      godId: godA.god_id,
      actorGodId: godB.god_id,
      category: "COMMENT",
      title: "New Comment",
      body: "Hello!",
      dedupeKey: "v9-test-dedupe-1"
    });
    assert.equal(first.skipped, false);
    assert.ok(first.notification?.notification_id);

    const second = await sendNotification({
      godId: godA.god_id,
      actorGodId: godB.god_id,
      category: "COMMENT",
      title: "New Comment",
      body: "Hello!",
      dedupeKey: "v9-test-dedupe-1"
    });
    assert.equal(second.skipped, true);
    assert.equal(second.reason, "DUPLICATE");
  });

  it("5. Prevents duplicate active calls and returns peer_active/is_blocked in history", async () => {
    const first = await request(app)
      .post("/api/calls")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipient_god_id: godB.god_id, call_type: "VIDEO" });
    assert.equal(first.status, 201);
    const callId = first.body.call.call_id;

    // Duplicate call while RINGING should return 409
    const dup = await request(app)
      .post("/api/calls")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipient_god_id: godB.god_id, call_type: "VIDEO" });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.existing_call_id, callId);

    // End the call
    const end = await request(app)
      .patch(`/api/calls/${callId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ status: "ENDED", end_reason: "ENDED" });
    assert.equal(end.status, 200);

    // History returns peer_active and is_blocked for callback UI
    const hist = await request(app)
      .get(`/api/calls/history?peerId=${godB.god_id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(hist.status, 200);
    assert.ok(hist.body.calls.length >= 1);
    const rec = hist.body.calls.find((c) => c.call_id === callId);
    assert.ok(rec);
    assert.equal(rec.is_blocked, false);
    assert.equal(rec.peer_active, true);
  });
});
