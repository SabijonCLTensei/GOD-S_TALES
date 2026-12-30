const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "gods-tales-storage-"));
const mediaRoot = path.join(tempRoot, "media");
process.env.NODE_ENV = "test";
process.env.USE_EMBEDDED_DB = "true";
delete process.env.EMBEDDED_DB_DIR;
process.env.MEDIA_STORAGE_ROOT = mediaRoot;
process.env.UPLOAD_DIR = path.join(mediaRoot, "uploads");
process.env.PAYMONGO_SECRET_KEY = "sk_test_storage_suite";
process.env.PAYMONGO_WEBHOOK_SECRET = "test-only-webhook-secret";

const { resetEmbeddedDb, pool } = require("../src/config/db");
const { getActiveUploadDir } = require("../src/config/mediaStorage");
const { createApp } = require("../src/server");

let app;

async function loginAs(godname, weakness = "dev1234") {
  const res = await request(app).post("/api/auth/login").send({ godname, weakness });
  assert.equal(res.status, 200);
  return { token: res.body.token, god: res.body.god };
}

describe("Admin media backup and account deletion", () => {
  before(async () => {
    await resetEmbeddedDb();
    app = createApp();
    fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(process.env.UPLOAD_DIR, "sample-media.dat"), Buffer.from("backup fixture bytes"));
  });

  after(async () => {
    await pool.end();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it("ignores client admin claims and rejects unconfigured browser origins", async () => {
    const concepts = await request(app).get("/api/concepts");
    assert.equal(concepts.status, 200);
    const concept = concepts.body.concepts.find((item) => !item.is_admin_only);
    assert.ok(concept);

    const registration = await request(app)
      .post("/api/auth/register")
      .send({
        email: "pretender@example.test",
        godname: "Pretender",
        weakness: "dev1234",
        domain_name: "Pretender Domain",
        concept_id: concept.concept_id,
        age_confirmed: true,
        privacy_consent: true,
        terms_consent: true,
        role: "GOD",
        is_admin: true
      });
    assert.equal(registration.status, 201);
    assert.equal(registration.body.god.is_admin, false);

    const disallowedOrigin = await request(app)
      .get("/api/health")
      .set("Origin", "https://not-allowed.example");
    assert.equal(disallowedOrigin.status, 200);
    assert.equal(disallowedOrigin.headers["access-control-allow-origin"], undefined);
  });

  it("restricts storage management, verifies backups, and promotes without deleting the original", async () => {
    const admin = await loginAs("GOD");
    const member = await loginAs("Chronos Prime");

    const denied = await request(app)
      .get("/api/admin/storage")
      .set("Authorization", `Bearer ${member.token}`);
    assert.equal(denied.status, 403);

    const initial = await request(app)
      .get("/api/admin/storage")
      .set("Authorization", `Bearer ${admin.token}`);
    assert.equal(initial.status, 200);
    assert.equal(initial.body.storage.active_relative_path, "uploads");

    const traversal = await request(app)
      .patch("/api/admin/storage")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ backup_relative_path: "../outside" });
    assert.equal(traversal.status, 400);

    const saved = await request(app)
      .patch("/api/admin/storage")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ backup_relative_path: "backups/external-drive" });
    assert.equal(saved.status, 200);

    const backup = await request(app)
      .post("/api/admin/storage/backup")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({});
    assert.equal(backup.status, 201);
    assert.equal(backup.body.verification.file_count, 1);
    const backupPath = path.join(mediaRoot, ...backup.body.storage.last_backup_relative_path.split("/"));
    assert.equal(fs.readFileSync(path.join(backupPath, "sample-media.dat"), "utf8"), "backup fixture bytes");

    const promoted = await request(app)
      .post("/api/admin/storage/promote-backup")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ backup_relative_path: backup.body.storage.last_backup_relative_path });
    assert.equal(promoted.status, 200);
    assert.equal(promoted.body.storage.active_relative_path, backup.body.storage.last_backup_relative_path);
    assert.equal(fs.readFileSync(path.join(process.env.UPLOAD_DIR, "sample-media.dat"), "utf8"), "backup fixture bytes");

    const activeDir = await getActiveUploadDir();
    assert.equal(activeDir, backupPath);
    fs.writeFileSync(path.join(activeDir, "new-upload.dat"), Buffer.from("new content"));
    const changedBackup = await request(app)
      .post("/api/admin/storage/promote-backup")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ backup_relative_path: backup.body.storage.last_backup_relative_path });
    assert.notEqual(changedBackup.status, 200);
    assert.equal(fs.readFileSync(path.join(process.env.UPLOAD_DIR, "sample-media.dat"), "utf8"), "backup fixture bytes");
  });

  it("requires the typed deletion phrase and removes the account instead of retaining a renamed record", async () => {
    const member = await loginAs("Chronos Prime");
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const upload = await request(app)
      .post("/api/media/upload")
      .set("Authorization", `Bearer ${member.token}`)
      .set("Content-Type", "image/png")
      .set("X-Filename", "account-photo.png")
      .send(pngSignature);
    assert.equal(upload.status, 201);
    const activeDir = await getActiveUploadDir();
    const uploadedPath = path.join(activeDir, upload.body.filename);

    const post = await request(app)
      .post("/api/heavenly/posts")
      .set("Authorization", `Bearer ${member.token}`)
      .send({
        title: "Account deletion media test",
        post_type: "IMAGE",
        media_url: upload.body.file_url
      });
    assert.equal(post.status, 201);

    const rejected = await request(app)
      .delete("/api/auth/account")
      .set("Authorization", `Bearer ${member.token}`)
      .send({ confirmation: "wrong phrase" });
    assert.equal(rejected.status, 400);

    const deleted = await request(app)
      .delete("/api/auth/account")
      .set("Authorization", `Bearer ${member.token}`)
      .send({ confirmation: "DELETE MY ACCOUNT" });
    assert.equal(deleted.status, 200);
    assert.match(deleted.body.message, /database records.*deleted/i);
    assert.equal(fs.existsSync(uploadedPath), false);

    const signedInAgain = await request(app).post("/api/auth/login").send({ godname: "Chronos Prime", weakness: "dev1234" });
    assert.equal(signedInAgain.status, 401);
  });

  it("prevents deleting the last active administrator", async () => {
    const admin = await loginAs("GOD");
    const result = await request(app)
      .delete("/api/auth/account")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ confirmation: "DELETE MY ACCOUNT" });
    assert.equal(result.status, 409);
    assert.match(result.body.error, /last active admin/i);
  });

  it("verifies the raw PayMongo signature, server-side order amount, and event idempotency before crediting DP", async () => {
    const member = await loginAs("Nerissa Tide");
    const before = await pool.query("SELECT balance FROM dp_account WHERE god_id = $1", [member.god.god_id]);
    const order = await pool.query(
      `INSERT INTO dp_purchase_order (god_id, dp_amount, php_amount, payment_provider, status)
       VALUES ($1, 5000, 50, 'PAYMONGO', 'PENDING')
       RETURNING order_id`,
      [member.god.god_id]
    );
    const rawBody = JSON.stringify({
      data: {
        id: "evt_storage_test",
        type: "event",
        attributes: {
          type: "checkout_session.payment.paid",
          livemode: false,
          created_at: Math.floor(Date.now() / 1000),
          data: {
            id: "cs_storage_test",
            type: "checkout_session",
            attributes: {
              reference_number: order.rows[0].order_id,
              payments: [{
                id: "pay_storage_test",
                type: "payment",
                attributes: { amount: 5000, currency: "PHP", status: "paid" }
              }]
            }
          }
        }
      }
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = crypto.createHmac("sha256", process.env.PAYMONGO_WEBHOOK_SECRET)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");

    const invalid = await request(app)
      .post("/api/dp/purchase/webhook")
      .set("Paymongo-Signature", `t=${timestamp},te=${"0".repeat(64)},li=${"0".repeat(64)}`)
      .set("Content-Type", "application/json")
      .send(rawBody);
    assert.equal(invalid.status, 401);

    const staleTimestamp = String(Number(timestamp) - 301);
    const staleSignature = crypto.createHmac("sha256", process.env.PAYMONGO_WEBHOOK_SECRET)
      .update(`${staleTimestamp}.${rawBody}`)
      .digest("hex");
    const stale = await request(app)
      .post("/api/dp/purchase/webhook")
      .set("Paymongo-Signature", `t=${staleTimestamp},te=${staleSignature},li=${"0".repeat(64)}`)
      .set("Content-Type", "application/json")
      .send(rawBody);
    assert.equal(stale.status, 401);

    const wrongAmountBody = rawBody.replace('"amount":5000', '"amount":1000');
    const wrongAmountSignature = crypto.createHmac("sha256", process.env.PAYMONGO_WEBHOOK_SECRET)
      .update(`${timestamp}.${wrongAmountBody}`)
      .digest("hex");
    const wrongAmount = await request(app)
      .post("/api/dp/purchase/webhook")
      .set("Paymongo-Signature", `t=${timestamp},te=${wrongAmountSignature},li=${"0".repeat(64)}`)
      .set("Content-Type", "application/json")
      .send(wrongAmountBody);
    assert.equal(wrongAmount.status, 409);

    const paid = await request(app)
      .post("/api/dp/purchase/webhook")
      .set("Paymongo-Signature", `t=${timestamp},te=${signature},li=${"0".repeat(64)}`)
      .set("Content-Type", "application/json")
      .send(rawBody);
    assert.equal(paid.status, 200);
    assert.equal(paid.body.dp_credited, 5000);

    const duplicate = await request(app)
      .post("/api/dp/purchase/webhook")
      .set("Paymongo-Signature", `t=${timestamp},te=${signature},li=${"0".repeat(64)}`)
      .set("Content-Type", "application/json")
      .send(rawBody);
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.duplicate, true);

    const after = await pool.query("SELECT balance FROM dp_account WHERE god_id = $1", [member.god.god_id]);
    assert.equal(Number(after.rows[0].balance) - Number(before.rows[0].balance), 5000);
  });
});
