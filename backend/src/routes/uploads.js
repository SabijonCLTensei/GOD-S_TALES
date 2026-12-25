const express = require("express");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const { getPolicy } = require("../config/policy");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
const UPLOAD_DIR = path.resolve(__dirname, "../../uploads");

const MIME_MAP = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".ogg": "video/ogg",
  ".ogv": "video/ogg",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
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

const EXT_FROM_MIME = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/ogg": ".ogv",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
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
  if (m.startsWith("image/") || [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext)) return "IMAGE";
  return "DOCUMENT";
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

      const mediaType = inferMediaType(ext, contentType);
      const allowedTypes = policy.allowed_types || ["IMAGE", "VIDEO", "DOCUMENT"];
      if (ext !== ".html" && !allowedTypes.includes(mediaType)) {
        return res.status(400).json({ error: `Media type ${mediaType} is disabled by policy.` });
      }

      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const storedName = `${uuidv4()}${ext}`;
      const targetPath = path.join(UPLOAD_DIR, storedName);
      fs.writeFileSync(targetPath, req.body);

      return res.status(201).json({
        file_url: `/api/uploads/${storedName}`,
        filename: storedName,
        original_name: origName,
        media_type: mediaType,
        mime_type: MIME_MAP[ext],
        file_size_bytes: req.body.length
      });
    } catch (err) {
      return res.status(500).json({ error: "Failed to store uploaded file." });
    }
  }
);

// GET /api/uploads/:filename — Stream uploaded videos/media with HTTP 206 Range support
router.get("/uploads/:filename", (req, res) => {
  try {
    const safeName = path.basename(req.params.filename);
    const filePath = path.join(UPLOAD_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Uploaded file not found." });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";

    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=3600");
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
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return res.status(500).json({ error: "Failed to stream media file." });
  }
});

module.exports = router;
