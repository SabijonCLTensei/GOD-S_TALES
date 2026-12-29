# GOD'S TALES — Full-Stack Monorepo (Web, Backend API, PostgreSQL Schema & Android App)

> *"Every God can create Worlds; every World has its own story; every Avatar participates in a World-specific identity; and all Worlds exist within one interconnected universe — GOD'S TALES."*

This archive contains a complete, production-structured MVP implementation derived from **GOD'S TALES Master Product Specification V2.0** and the **18-sketch design blueprint**.

## Repository Structure

```text
gods-tales-app/
├── docker-compose.yml             # One-command PostgreSQL 16 + Redis 7 + Backend + Web stack
├── database/
│   ├── schema.sql                 # Complete normalized PostgreSQL DDL (30+ tables, constraints, indexes)
│   └── seed.sql                   # Controlled Concept Dictionary, lineage, admin account & sample universe
├── backend/                       # Node.js + Express + PostgreSQL REST API
│   ├── package.json
│   ├── Dockerfile
│   ├── .env.example
│   └── src/
│       ├── server.js              # Express entry point & WebSocket/HTTP server
│       ├── config/
│       │   ├── db.js              # PostgreSQL connection pool & atomic transaction helper
│       │   └── policy.js          # Configurable Open Decisions (OD-01 through OD-10)
│       ├── middleware/
│       │   └── auth.js            # JWT auth, God identity isolation & RBAC guards
│       └── routes/
│           ├── auth.js            # Register as God, Enter Domain (Weakness auth), Concept validation
│           ├── domain.js          # God Profile, Domain dashboard, Rename policy, Delegation tasks
│           ├── concepts.js        # Controlled dictionary, lineage, evolution & combination engine
│           ├── social.js          # Neighbors (friends) & Angels (followers + atomic concept link)
│           ├── dp.js              # Immutable DP Ledger, earning rules & confirmed 10:100 gift engine
│           ├── worlds.js          # Multi-World creation, rules, custom role hierarchy & entry approval
│           ├── avatars.js         # World-specific Avatars, strict backend anonymity & explicit reveal
│           ├── content.js         # Tales (canon/chapters/versions), Media library & Convo channels
│           ├── heavenly.js        # Heavenly Realm FYP (concept-similarity engine), Leaderboard & PMs
│           ├── gods.js            # Privacy-scoped God profiles & universal anonymity-safe search
│           ├── reports.js         # Safety & content reporting endpoint
│           └── admin.js           # Platform Administration (Creation, Destruction, Modification) & Audit
├── web/                           # React 18 + Vite Celestial UI (Live API + Separate Offline Sandbox)
│   ├── package.json
│   ├── Dockerfile
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── api.js                 # Live REST API client with cookie auth and in-memory bearer token
│       ├── App.jsx                # Live API-connected application shell
│       ├── DemoSandbox.jsx        # Separate standalone offline demo sandbox
│       ├── components/            # Modular views (Domain, Heavenly, Worlds, Social, Concepts, DP, Admin)
│       └── styles.css             # Custom cosmic/divine theme styling
└── android/                       # Native Android App (Kotlin + Jetpack Compose + Material 3)
    ├── settings.gradle.kts
    ├── build.gradle.kts
    ├── gradle.properties
    └── app/
        ├── build.gradle.kts
        └── src/main/
            ├── AndroidManifest.xml
            ├── res/values/strings.xml
            └── java/com/godstales/app/
                ├── MainActivity.kt
                ├── model/Models.kt
                ├── network/ApiClient.kt
                ├── data/UniverseRepository.kt
                └── ui/
                    ├── theme/Theme.kt
                    └── screens/GodsTalesScreens.kt
```

## Confirmed Design Rules Implemented

1. **Multiple Worlds per God**: Configurable threshold (`OD-01` & `OD-02`, defaulting to `500 Angels OR 5,000 DP` for 2nd+ Worlds) enforced cleanly via `backend/src/config/policy.js`.
2. **Multiple Avatars & Strict Anonymity**: Each God creates distinct Avatars per World. Backend DTO mappers strip `god_id` and `godname` from all Avatar endpoints unless `is_identity_revealed = TRUE` via an explicit authenticated reveal action.
3. **Automatic Angel Concept Contribution**: Following a God atomically deducts the configurable follow cost (`OD-03`, default `50 DP`), creates the `ANGEL_FOLLOW` record, and links the Angel's primary concept into `ANGEL_CONCEPT` without transferring ownership.
4. **World Entry Request-and-Approval**: Avatars submit `WORLD_ENTRY_REQUEST` records; participation in `Tales`, `Media`, and `Convo` is blocked until approved by the World Creator or a Moderator with `can_review_entry`.
5. **Confirmed 10:100 DP Gifting**: Spending `X` DP debits `X` from the sender, credits `10 * X` to the recipient, and explicitly records `9 * X` as `newly_issued_amount` in `DP_TRANSACTION` with idempotency keys and configurable caps (`OD-06`).
6. **Controlled Concept Evolution & Combination**: Validated dictionary lookup, cycle prevention, recipe combinations (e.g., `Fire + Water -> Steam`), and full lineage audit history.
7. **Complete Social + World + Storytelling MVP**: Covers Domain, Heavenly Realm (FYP + Leaderboard + PMs), Neighbors, Angels, Delegation, Divine Power Ledger, Worlds, Roles, Avatars, Tales, Media, Convo, Notifications, and Admin governance.

## Quick Start

### Option A: Run Full Stack with Docker
```bash
docker-compose up --build
```
- **Web Client**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000/api/health`
- **PostgreSQL**: `localhost:5432` (auto-initialized with `database/schema.sql` and `database/seed.sql`)

#### Store uploads on a Windows external drive
The API stores uploaded media and private-message attachments in its upload directory. To use an external drive with Docker Desktop:

1. Assign the drive a stable letter in Windows Disk Management and create a storage root on it, for example `D:\GODS_TALES_MEDIA`.
2. Create a root `.env` file next to `docker-compose.yml` with:
   ```dotenv
   UPLOAD_HOST_PATH=D:/GODS_TALES_MEDIA
   UPLOAD_RELATIVE_PATH=backend/uploads
   ```
3. Keep the drive connected before starting the stack with `docker-compose up --build`. Compose will refuse to start if the configured root is missing. Reconnect it with the same drive letter before restarting the stack; media URLs will work again once the drive is available.
4. In the admin Media & Storage panel, set a backup folder relative to that root, such as `backups`. Both uploads and backups then persist on the external drive, and the admin panel can promote a verified backup as active storage.

`UPLOAD_HOST_PATH` now means the **storage root**, not the upload folder. If an existing root `.env` points it at `D:/GODS_TALES_MEDIA/backend/uploads`, change it to `D:/GODS_TALES_MEDIA` and set `UPLOAD_RELATIVE_PATH=backend/uploads` so existing media remains in the same host folder.

For a backend started directly on Windows instead of Docker, set `MEDIA_STORAGE_ROOT=D:/GODS_TALES_MEDIA` and `UPLOAD_DIR=D:/GODS_TALES_MEDIA/backend/uploads` in `backend/.env`, then restart the backend. The admin backup folder is chosen relative to `MEDIA_STORAGE_ROOT`, for example `backups`. The default remains `backend/uploads`. If the drive is disconnected, uploads will fail rather than being redirected to the default folder.

### Option B: Run Locally Without Docker (Embedded PostgreSQL)
You can run the full Express + PostgreSQL schema locally using the built-in embedded PostgreSQL engine (`@electric-sql/pglite`) and start the Web client (or use its separate Offline Demo Sandbox):
```bash
npm --prefix backend install
npm --prefix backend test
npm --prefix backend run dev:embedded

# In another terminal:
npm --prefix web install
npm --prefix web run dev
```
Demo accounts (`Chronos Prime`, `Ignis Sol`, `Nerissa Tide`, `GOD`) use Weakness `dev1234`.

### Option C: Open Android App in Android Studio
Open the `android/` directory in Android Studio (Ladybug or newer), sync Gradle, and run on an emulator (`10.0.2.2:4000` connects automatically to the local backend, with offline/local state fallback included).
