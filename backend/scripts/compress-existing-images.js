#!/usr/bin/env node
/**
 * One-off image optimizer for existing uploads in GOD'S TALES.
 * Converts .jpg / .jpeg / .png / .webp images larger than 200KB
 * to max-width 800px WebP (<= 200KB target), keeping originals backed up.
 *
 * Usage:
 *   node backend/scripts/compress-existing-images.js --dry-run
 *   node backend/scripts/compress-existing-images.js --apply
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const UPLOADS_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, "../uploads");
const BACKUP_DIR = path.resolve(UPLOADS_DIR, "../uploads-originals-backup");
const APPLY = process.argv.includes("--apply");
const TARGET_BYTES = 200 * 1024;
const MAX_WIDTH = 800;
const EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

async function run() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    console.log("Uploads directory not found:", UPLOADS_DIR);
    return;
  }
  const files = fs.readdirSync(UPLOADS_DIR);
  let savedBytes = 0;
  let processed = 0;

  for (const name of files) {
    const ext = path.extname(name).toLowerCase();
    if (!EXTS.has(ext)) continue;
    const fullPath = path.join(UPLOADS_DIR, name);
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || stat.size <= TARGET_BYTES) continue;

    const input = fs.readFileSync(fullPath);
    let out = null;
    for (const quality of [76, 66, 56, 46]) {
      out = await sharp(input)
        .rotate()
        .resize({ width: MAX_WIDTH, withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      if (out.length <= TARGET_BYTES) break;
    }

    if (!out || out.length >= stat.size) continue;
    const delta = stat.size - out.length;
    processed += 1;
    savedBytes += delta;
    console.log(
      `${APPLY ? "[APPLY]" : "[DRY-RUN]"} ${name}: ${(stat.size / 1024).toFixed(1)}KB -> ${(out.length / 1024).toFixed(1)}KB`
    );

    if (APPLY) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      const backupPath = path.join(BACKUP_DIR, name);
      if (!fs.existsSync(backupPath)) fs.copyFileSync(fullPath, backupPath);
      fs.writeFileSync(fullPath, out);
    }
  }

  console.log(
    `\nDone (${APPLY ? "APPLIED" : "DRY-RUN"}). Files: ${processed}, Total saved: ${(savedBytes / 1024 / 1024).toFixed(2)} MB`
  );
  if (!APPLY) console.log("Re-run with --apply to write compressed files (originals saved to uploads-originals-backup).");
}

run().catch((err) => {
  console.error("Image compression failed:", err);
  process.exit(1);
});
