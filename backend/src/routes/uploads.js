const express = require("express");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
let sharp = null;
try {
  sharp = require("sharp");
} catch (_) {
  sharp = null;
}

const MAX_IMAGE_WIDTH = 800;
const MAX_IMAGE_BYTES = 200 * 1024;
const COMPRESSIBLE_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

async function compressImageToWebp(inputBuffer, ext) {
  if (!sharp || !COMPRESSIBLE_IMAGE_EXTS.has(ext)) {
    return { buffer: inputBuffer, ext, compressed: false };
  }
  try {
    let best = null;
    for (const quality of [76, 66, 56, 46]) {
      const out = await sharp(inputBuffer)
        .rotate()
        .resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      best = out;
      if (out.length <= MAX_IMAGE_BYTES) break;
    }
    if (best && best.length < inputBuffer.length) {
      return { buffer: best, ext: ".webp", compressed: true };
    }
    return { buffer: inputBuffer, ext, compressed: false };
  } catch (_) {
    // Graceful fallback (e.g. tiny synthetic test buffers or malformed metadata)
    return { buffer: inputBuffer, ext, compressed: false };
  }
}
const { getPolicy } = require("../config/policy");
const { assertNoSymlinkPath, getActiveUploadDir } = require("../config/mediaStorage");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const MIME_MAP = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".ogg": "video/ogg",
  ".ogv": "video/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
  ".tar": "application/x-tar",
  ".gz": "application/gzip",
  ".7z": "application/x-7z-compressed",
  ".rar": "application/vnd.rar",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".pck": "application/octet-stream",
  ".unityweb": "application/octet-stream"
};

const BLOCKED_EXECUTABLES = new Set([
  ".exe", ".bat", ".cmd", ".sh", ".ps1", ".vbs", ".msi", ".dll", ".apk", ".ipa", ".jar", ".scr", ".com"
]);

const EXT_FROM_MIME = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/ogg": ".ogv",
  "audio/mpeg": ".mp3",
  "audio/wav": ".wav",
  "audio/mp4": ".m4a",
  "audio/aac": ".aac",
  "audio/flac": ".flac",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "application/zip": ".zip",
  "application/gzip": ".gz",
  "text/html": ".html",
  "text/css": ".css",
  "text/javascript": ".js",
  "application/javascript": ".js",
  "application/json": ".json",
  "application/wasm": ".wasm"
};

function inferMediaType(ext, mime) {
  const m = String(mime || "").toLowerCase();
  if (m.startsWith("video/") || [".mp4", ".webm", ".mov", ".m4v", ".ogv", ".ogg"].includes(ext)) return "VIDEO";
  if (m.startsWith("audio/") || [".mp3", ".wav", ".m4a", ".aac", ".flac"].includes(ext)) return "AUDIO";
  if (m.startsWith("image/") || [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext)) return "IMAGE";
  return "DOCUMENT";
}

function validateFileSignature(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (ext === ".png") return buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (ext === ".jpg" || ext === ".jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === ".gif") return buffer.subarray(0, 6).toString("ascii").match(/^GIF8[7|9]a/);
  if (ext === ".webp") return buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  if (ext === ".pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (ext === ".mp4" || ext === ".m4v") return buffer.subarray(4, 8).toString("ascii") === "ftyp";
  if (ext === ".webm") return buffer.subarray(0, 4).toString("hex") === "1a45dfa3";
  if (ext === ".mov") return buffer.subarray(4, 8).toString("ascii") === "ftyp" || buffer.subarray(4, 8).toString("ascii") === "moov";
  return true;
}

// POST /api/media/upload — Upload raw local video, image, PDF, or HTML game bundle
router.post(
  "/media/upload",
  requireAuth,
  express.raw({
    type: [
      "video/*", "image/*", "application/pdf", "text/html", "text/plain",
      "text/css", "text/javascript", "application/javascript", "application/json",
      "application/wasm", "application/octet-stream"
    ],
    limit: "110mb"
  }),
  async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: "No file bytes received." });
      }

      const policy = await getPolicy("OD-10_MEDIA_LIMITS");
      const maxMb = Number(policy.max_mb ?? 100);
      const maxBytes = maxMb * 1024 * 1024;
      if (req.body.length > maxBytes) {
        return res.status(400).json({ error: `File exceeds limit of ${maxMb} MB.` });
      }

      const origName = path.basename(String(req.headers["x-filename"] || "upload.bin"));
      const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      let ext = path.extname(origName).toLowerCase();
      if (!ext || !MIME_MAP[ext]) {
        ext = EXT_FROM_MIME[contentType] || "";
      }
      if (!ext || !MIME_MAP[ext]) {
        return res.status(400).json({
          error: "Unsupported file extension. Supported: mp4, webm, mov, png, jpg, webp, gif, pdf, html."
        });
      }
      if (BLOCKED_EXECUTABLES.has(ext) || ext === ".svg" || ext === ".php" || ext === ".phtml") {
        return res.status(400).json({ error: "This file type is not allowed." });
      }
      if (!validateFileSignature(req.body, ext)) {
        return res.status(400).json({ error: "File content does not match its declared file type." });
      }

      const mediaType = inferMediaType(ext, contentType);
      const allowedTypes = policy.allowed_types || ["IMAGE", "VIDEO", "DOCUMENT"];
      if (ext !== ".html" && !allowedTypes.includes(mediaType)) {
        return res.status(400).json({ error: `Media type ${mediaType} is disabled by policy.` });
      }

      const uploadDir = await getActiveUploadDir();
      fs.mkdirSync(uploadDir, { recursive: true });
      const optimized = mediaType === "IMAGE"
        ? await compressImageToWebp(req.body, ext)
        : { buffer: req.body, ext, compressed: false };
      const finalExt = optimized.ext;
      const finalBuf = optimized.buffer;
      const storedName = `${uuidv4()}${finalExt}`;
      const targetPath = path.join(uploadDir, storedName);
      assertNoSymlinkPath(targetPath);
      fs.writeFileSync(targetPath, finalBuf);

      return res.status(201).json({
        file_url: `/api/uploads/${storedName}`,
        filename: storedName,
        original_name: origName,
        media_type: mediaType,
        mime_type: MIME_MAP[finalExt],
        file_size_bytes: finalBuf.length,
        compressed: optimized.compressed,
        original_size_bytes: req.body.length
      });
    } catch (err) {
      console.error("[POST /api/media/upload] Failed to store uploaded file:", err);
      return res.status(500).json({ error: "Failed to store uploaded file." });
    }
  }
);

// GET /api/uploads/:filename — Stream uploaded videos/media with HTTP 206 Range support
router.get("/uploads/:filename", async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename);
    const uploadDir = await getActiveUploadDir();
    const filePath = path.join(uploadDir, safeName);
    assertNoSymlinkPath(filePath);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Uploaded file not found." });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";

    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=604800, immutable");
    res.setHeader("Content-Type", contentType);
    if ([".wasm", ".data", ".pck", ".unityweb"].includes(ext)) {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
    }

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? Math.min(parseInt(parts[1], 10), fileSize - 1) : fileSize - 1;
      if (Number.isNaN(start) || start < 0 || start >= fileSize || end < start) {
        res.setHeader("Content-Range", `bytes */${fileSize}`);
        return res.status(416).end();
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
      res.setHeader("Content-Length", chunkSize);
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.setHeader("Content-Length", fileSize);
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (![".mp4", ".webm", ".mov", ".m4v", ".ogg", ".ogv", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".html", ".css", ".js", ".mjs", ".json", ".wasm", ".data", ".pck", ".unityweb"].includes(ext)) {
      res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    }
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return res.status(500).json({ error: "Failed to stream media file." });
  }
});

// POST /api/whispers/attachments — Upload a private Whisper attachment (images, video, audio, docs, archives)
router.post(
  "/whispers/attachments",
  requireAuth,
  express.raw({ type: "*/*", limit: "50mb" }),
  async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: "No attachment bytes received." });
      }
      const { pool } = require("../config/db");
      let maxMb = 25;
      try {
        const cfg = await pool.query("SELECT setting_value FROM platform_setting WHERE setting_key = 'WHISPER_CONFIG' LIMIT 1");
        if (cfg.rows[0]?.setting_value?.max_attachment_mb) {
          maxMb = Math.max(1, Math.min(100, Number(cfg.rows[0].setting_value.max_attachment_mb)));
        }
      } catch (_) {}
      if (req.body.length > maxMb * 1024 * 1024) {
        return res.status(400).json({ error: `Attachment exceeds limit of ${maxMb} MB.` });
      }

      const origName = path.basename(String(req.headers["x-filename"] || "attachment.bin")).replace(/[^\w.\- ()]/g, "_");
      const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      let ext = path.extname(origName).toLowerCase();
      if (BLOCKED_EXECUTABLES.has(ext)) {
        return res.status(400).json({ error: "Executable files are blocked for security." });
      }
      if (!ext || !MIME_MAP[ext]) {
        ext = EXT_FROM_MIME[contentType] || "";
      }
      if (!ext || !MIME_MAP[ext] || ext === ".html") {
        return res.status(400).json({ error: "Unsupported attachment file type." });
      }
      if ([".svg", ".php", ".phtml", ...BLOCKED_EXECUTABLES].includes(ext)) {
        return res.status(400).json({ error: "Unsafe attachment file type." });
      }
      if (!validateFileSignature(req.body, ext)) {
        return res.status(400).json({ error: "Attachment content does not match its declared file type." });
      }

      const whisperDir = path.join(await getActiveUploadDir(), "whispers");
      fs.mkdirSync(whisperDir, { recursive: true });
      const storedName = `${uuidv4()}${ext}`;
      const targetPath = path.join(whisperDir, storedName);
      assertNoSymlinkPath(targetPath);
      fs.writeFileSync(targetPath, req.body);

      return res.status(201).json({
        attachment_url: `/api/whispers/attachments/${storedName}`,
        attachment_name: origName,
        attachment_mime: MIME_MAP[ext],
        attachment_type: inferMediaType(ext, contentType),
        attachment_size_bytes: req.body.length
      });
    } catch (err) {
      console.error("[POST /api/whispers/attachments] Failed to store attachment:", err);
      return res.status(500).json({ error: "Failed to store Whisper attachment." });
    }
  }
);

// GET /api/whispers/attachments/:filename — Authenticated private attachment download (sender/recipient only)
router.get("/whispers/attachments/:filename", requireAuth, async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename);
    const whisperDir = path.join(await getActiveUploadDir(), "whispers");
    const filePath = path.join(whisperDir, safeName);
    assertNoSymlinkPath(filePath);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Attachment not found." });
    }

    const { pool } = require("../config/db");
    const attachmentUrl = `/api/whispers/attachments/${safeName}`;
    const check = await pool.query(
      `SELECT sender_god_id, recipient_god_id, attachment_name
       FROM private_message
       WHERE attachment_url = $1
       LIMIT 1`,
      [attachmentUrl]
    );
    if (check.rows.length > 0) {
      const m = check.rows[0];
      if (String(m.sender_god_id) !== String(req.god.god_id) && String(m.recipient_god_id) !== String(req.god.god_id)) {
        return res.status(403).json({ error: "Not authorized to access this private attachment." });
      }
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    const downloadName = path.basename(check.rows[0]?.attachment_name || safeName);
    res.setHeader("Content-Type", contentType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    if (![".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a"].includes(ext)) {
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
    }
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return res.status(500).json({ error: "Failed to retrieve attachment." });
  }
});

module.exports = router;
