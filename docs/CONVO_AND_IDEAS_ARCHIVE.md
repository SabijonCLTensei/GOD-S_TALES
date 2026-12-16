# GOD'S TALES — Conversation & Design Ideas Archive

> Saved directly in your repository (`docs/CONVO_AND_IDEAS_ARCHIVE.md`) so you can review, share, or copy-paste everything anytime.

---

## 1. How to Run the App Locally (Windows / Embedded PostgreSQL)

- **Terminal 1 — Start Backend API (Persistent Embedded PostgreSQL in `backend/.pglite-data`)**:
  ```powershell
  npm --prefix backend run dev:embedded
  ```
  Health check: `http://localhost:4000/api/health` (`mode: "EMBEDDED_PG"`, `status: "ONLINE"`).
  *(For a clean in-memory reset: `npm --prefix backend run dev:embedded:fresh`.)*
- **Terminal 2 — Start Web UI (Vite)**:
  ```powershell
  npm --prefix web run dev
  ```
  Open **`http://localhost:5173`**.
- **Seeded Login Accounts** (Weakness: `dev1234`):
  - `Chronos Prime` (Time • Creator of *The Kingdom of Eternal Winter*)
  - `Lyra Astra` (Space • Creator of *The Astral Observatory*)
  - `Ignis Sol` (Fire), `Nerissa Tide` (Water), `Vaelen Shade` (Shadow)
  - `GOD` (Admin Governance — Creation, Destruction, Modification)

---

## 2. UX & UI Blueprint — TikTok + Facebook + YouTube + Game PaaS

### A. Local Video Uploads & Playback Everywhere
- **File Upload + HTTP `Range` (`206`) Streaming** (`backend/src/routes/uploads.js`):
  - Upload `.mp4`, `.webm`, `.mov`, `.m4v`, images, `.pdf`, or `.html` mini-games up to `100 MB` (`OD-10_MEDIA_LIMITS`) with live progress bars (`MediaUploadPicker.jsx`).
  - Stored on disk in `backend/uploads/` and persisted in `backend/.pglite-data`.
- **Unified `VideoPlayer.jsx`**:
  - **TikTok Shorts**: Auto-plays & loops active vertical video slides with tap-to-pause and mute/unmute toggle.
  - **Facebook Pantheon Feed**: Plays videos inline inside feed cards with standard playback controls.
  - **YouTube Media Theater**: 16:9 Theater stage + Up Next sidebar + live `<video>` thumbnails in the Media grid.

### B. Direct Heavenly Realm Posting (No World Needed)
- Any God can post **Text, Images, or Videos** directly to the Heavenly Realm (`POST /api/heavenly/posts`) right from the top Quick Composer without owning or joining a World.
- Supports **Cosmic Reactions** (`❤️`, `🔥`, `✨`, `👑`), inline comments, and automatic appearance in both **Pantheon Feed** and **Celestial Shorts**.

### C. GOD Sovereign Control of Divine Power (`Creation`, `Destruction`, `Modification`)
- Inside **Admin Governance** (`POST /api/admin/dp/adjust`), `GOD` can **CREATE** (mint +DP), **ERASE** (burn -DP), or **MODIFY** (set exact balance) for any God—logged in `dp_transaction` (`ADMIN_ADJUSTMENT`), `audit_log`, and notifications.

### D. Celestial Game PaaS ("Realm Arcade & App Forge")
- Any God can build/upload/link a mini-game app in **Game PaaS Arcade** (`GameArcadeView.jsx`) -> enters `PENDING_APPROVAL`.
- **`GOD` approves/rejects** games in **Admin Governance** (`POST /api/admin/games/:gameId/review`).
- Approved games run inside a sandboxed `<iframe>` (`GODS_TALES_GAME_WIN` `postMessage` bridge) and award real **Divine Power (`GAME_WIN_REWARD`)** when players win!
- Includes 2 pre-approved playable mini-games (*Chrono-Shard Catcher* & *Elemental Rune Clash*) plus 1 pending game (*Starlight Orbit Defender*) ready for `GOD` to approve.

### E. Cosmic Vault Bookmarks & Daily Celestial Check-In Streak
- **Save / Bookmark** favorite Tales, Videos, Heavenly Posts, and Games to your personal **Cosmic Vault** (`DomainView`).
- **Daily Check-In Streak** in the top bar awards `+5 DP` once per day and tracks consecutive days.
