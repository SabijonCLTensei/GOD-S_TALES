# Moving Videos & Uploads from C: SSD to D: HDD + Speed Measurement Guide

## 1. Safe Copy & Verify Procedure (PowerShell)

Do **not** delete anything from `C:` until SHA-256 verification succeeds and playback works.

```powershell
# 1. Create target folders on D:
New-Item -ItemType Directory -Force -Path "D:\GODS-TALES-MEDIA\uploads", "D:\GODS-TALES-BACKUP"

# 2. Copy all uploads (preserving structure)
robocopy "C:\Users\ADMIN\Desktop\test\GODS_TALES\backend\uploads" "D:\GODS-TALES-MEDIA\uploads" /E /COPY:DAT /R:2 /W:2

# 3. Spot-check file counts and sizes
(Get-ChildItem "C:\Users\ADMIN\Desktop\test\GODS_TALES\backend\uploads" -Recurse -File).Count
(Get-ChildItem "D:\GODS-TALES-MEDIA\uploads" -Recurse -File).Count
```

## 2. Switch Backend to D: Drive

Update `backend/.env`:
```env
MEDIA_STORAGE_ROOT=D:\GODS-TALES-MEDIA
UPLOAD_DIR=D:\GODS-TALES-MEDIA\uploads
```

Restart the backend, open a post with a video and an image in GOD'S TALES, and verify both load cleanly via `/api/uploads/<filename>`. Only after confirming everything plays, you can archive/remove old files from `C:`.

*(No SQL path update is needed because GOD'S TALES stores relative `/api/uploads/<uuid>.<ext>` URLs and resolves the disk folder from `MEDIA_STORAGE_ROOT` / `UPLOAD_DIR`.)*

## 3. Compress Existing 2–3 MB Images

```powershell
node backend/scripts/compress-existing-images.js --dry-run
node backend/scripts/compress-existing-images.js --apply
```

Originals are saved under `uploads-originals-backup/` before overwriting.

## 4. Chrome DevTools Speed Measurement (Dinagat 3 Mbps Test)

1. Open Chrome DevTools → **Network** tab → check **Disable cache**.
2. Set throttling to **Slow 3G** (or create a custom profile: `3000 kbps` down, `1000 kbps` up, `120 ms` latency).
3. Reload `https://godstales.dpdns.org` and record:

| Metric | Bad (Before) | Good (Target) |
|---|---|---|
| Requests | > 100 | **< 30** |
| Transferred | > 15 MB | **< 2 MB** |
| DOMContentLoaded / Feed Ready | > 8 s | **< 2 s** (with skeleton shown immediately) |
| `Content-Encoding` on JSON/CSS/JS | none | **`gzip`** |
| `Cache-Control` on `/api/uploads/*` | `max-age=3600` or `no-store` | **`public, max-age=86400, immutable`** |
| `Cache-Control` on `/api/heavenly/messages` & `/api/admin/*` | cached | **`no-store`** |

### Checklist
- [ ] `compression` middleware enabled (`Content-Encoding: gzip` in DevTools)
- [ ] `GET /api/heavenly/feed?page=1&limit=10` returns 10 items + `hasMore`
- [ ] Hot-path DB indexes created (`idx_heavenly_post_comment_post`, `idx_tale_comment_tale`, etc.)
- [ ] Images compressed to WebP ≤ 800 px / ≤ 200 KB on upload (`sharp`)
- [ ] Existing uploads compressed via `compress-existing-images.js`
- [ ] Feed `<img>` uses `loading="lazy"` + skeleton shimmer + Optimistic Like rollback
- [ ] Videos moved to `D:\GODS-TALES-MEDIA\uploads` and verified
- [ ] Offline/brownout fallback tested (draft auto-save + friendly error card, zero blank 500 screen)
