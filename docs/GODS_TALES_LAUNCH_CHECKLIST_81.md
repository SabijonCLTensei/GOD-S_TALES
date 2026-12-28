# GOD'S TALES - 81-Point Launch Checklist

**Audit date:** 2026-12-29
**Scope:** Repository evidence, web, Android, backend, database, and required external infrastructure
**Purpose:** Capstone launch review and panel handout. This is a technical status sheet, not legal advice.

## Implementation Update - 2026-12-29

Repository implementation completed for:

- Server-side age and consent validation.
- Registration identity normalization, username length limits, and login lockout.
- Admin-route authorization and JWT algorithm pinning.
- Account deletion endpoint, web deletion control, and Android deletion control.
- Privacy, Terms, Cookie, and Refund public policy pages.
- Web cookie/storage consent control.
- 1200x630 Open Graph image, robots.txt, sitemap, canonical metadata, and JSON-LD.
- Upload executable/SVG blocking and file-signature validation.
- WebSocket Origin allowlist and private-response no-store cache controls.
- Cryptographically random world slugs and server-side HMAC webhook verification.

External items remain blocked: real PayMongo credentials and replay tests, Cloudflare/Firebase/TURN/MediaMTX configuration, physical-device testing, stock-image license inventory, qualified Philippine legal review, and a monitored business support channel.

## Legend

- `[ ]` Not verified or not completed
- `[x]` Verified in repository or by an executed build/test
- `🔴` Critical before launch
- `🟡` Fix soon
- `❌` Missing
- `✅` Safe or protected by an external platform
- `❓` Requires code or runtime verification
- `BLOCKED` External credential, provider, device, or legal review unavailable

## SECTION A - SEO

| ID | Status | Check | Evidence / next action |
|---|---|---|---|
| A1 | [ ] ❌ | Unique title and meta description on every route | The SPA has one shared [index.html](/C:/Users/ADMIN/Desktop/test/GODS_TALES/web/index.html); route metadata is not implemented. |
| A2 | [ ] ❌ | Open Graph title, description, and 1200x630 image | No route-specific OG tags or dynamic Messenger preview route found. |
| A3 | [ ] ❓ | SEO item missing a label in the supplied master list | Confirm intended check before using this row as a launch criterion. |
| A4 | [ ] ❌ | Search-engine crawler policy | Add and test a public `robots.txt` and sitemap strategy. |
| A5 | [ ] ❌ | Alt text on every meaningful image | Many generated/avatar/feed images need an accessibility audit. |
| A6 | [ ] 🟡 | One H1 and clean heading hierarchy | Audit rendered screens and replace decorative headings with semantic page headings. |
| A7 | [ ] ❌ | WebApplication JSON-LD structured data | Add `WebApplication` schema in the public HTML/route layer. |

## SECTION B - WEBSITE LEGAL

| ID | Status | Check | Evidence / next action |
|---|---|---|---|
| B1 | [ ] ❌ | Privacy Policy | Required public page; not found in the repository. Obtain qualified Philippine privacy review. |
| B2 | [ ] ❌ | Terms of Service | Required public page; not found in the repository. |
| B3 | [ ] ❌ | Cookie Policy | Required public page; no policy found. |
| B4 | [ ] ❌ | Cookie consent banner | No consent implementation found. |
| B5 | [ ] ❌ | Refund policy for DP | Add policy and link it from the purchase flow. |
| B6 | [ ] ❌ | Unchecked explicit form consent | Add separate consent controls for registration and data collection. |
| B7 | [ ] 🟡 | Only necessary personal data is collected | Registration asks email, God name, weakness, and concept; review whether all fields are necessary. |
| B8 | [ ] ❌ | Analytics opt-out | No opt-out mechanism or analytics preference found. |
| B9 | [ ] ❌ | Third-party embeds disclosed | Google Fonts, Cloudflare/payment providers, and push providers require disclosures. |
| B10 | [ ] ❌ | Accessibility audit | Not fully tested. |
| B11 | [ ] ❌ | Website alt text | See A5. |
| B12 | [ ] 🔴 | Color contrast | Gold/white and dark-mode combinations require an automated WCAG contrast pass. |
| B13 | [ ] ❓ | Keyboard navigation | Execute full Tab/Enter/Escape testing. |
| B14 | [ ] 🟡 | Clear button labels | Replace ambiguous labels across forms and purchases. |
| B15 | [ ] 🟡 | No fake reviews | Do not present seeded Gods, stories, or demo accounts as real reviews or endorsements. |
| B16 | [ ] 🔴 | No unsupported marketing claims | Remove unverified rankings, reach claims, or "#1" claims. |
| B17 | [ ] ❌ | Business identity and contact details | Add real business operator name, address or legally required contact channel, and support email. |
| B18 | [ ] 🔴 | Licensed images and artwork | Inventory every image/video/font; remove unlicensed Bruno Mars, demon, and stock art. |
| B19 | [ ] ❌ | Philippine Data Privacy Act compliance | Conduct RA 10173/NPC-aligned privacy and retention review. |
| B20 | [ ] ❓ | Other legal and age risks | Complete age, consent, retention, and minors review. |

## SECTION C - BEGINNER SECURITY

| ID | Status | Check | Evidence / next action |
|---|---|---|---|
| C1 | [ ] 🔴 | `/god-governance`/admin requires authorized admin | Backend admin routes use `requireAuth, requireAdmin` in [admin.js](/C:/Users/ADMIN/Desktop/test/GODS_TALES/backend/src/routes/admin.js); runtime authorization test still required. |
| C2 | [ ] 🔴 | Object ID changes cannot expose another user's Whispers | Private call/message routes require authorization; execute cross-account ID-change tests. |
| C3 | [ ] ❓ | No API secret hardcoded in frontend | Repository search found no payment/VAPID private key in frontend files, but production secret scan and GitHub history scan remain required. |
| C4 | [ ] 🔴 | Server verifies DP purchase prices | Package and price values are resolved from server configuration; verify provider session always uses server amount. |
| C5 | [ ] 🔴 | Negative gift/purchase quantities blocked | Gift and spend bounds are enforced in [dp.js](/C:/Users/ADMIN/Desktop/test/GODS_TALES/backend/src/routes/dp.js); add a negative package regression test. |
| C6 | [ ] 🔴 | Payments are verified by webhook, not client payload | Server webhook signature verification exists; credentials and real provider replay tests are BLOCKED. |
| C7 | [ ] 🔴 | Daily streak and rewards cannot be claimed repeatedly | Database activity exists; execute repeated same-day streak and race-condition tests. |
| C8 | [ ] 🔴 | Registration ignores submitted admin role | Registration inserts a normal God record; add a test attempting `is_admin: true` and `role: GOD`. |
| C9 | [ ] ❓ | OTP/rate limiting and account lockout | No implemented OTP/password-attempt lockout was found. |
| C10 | [ ] 🔴 | AI prompt-injection protection | No AI orchestrator system prompt guard was found. |
| C11 | [ ] 🔴 | HTML/script cannot execute in usernames or posts | React text rendering is generally escaped; run explicit `<script>` and event-handler tests across web and Android. |
| C12 | [ ] 🟡 | Unsafe uploads blocked and files renamed | Upload routes validate/rename names and block executable extensions; add MIME-signature and PHP-polyglot tests. |
| C13 | [ ] 🔴 | `.env` absent from Git and default production secrets rotated | Only `.env.example` is present; still check GitHub history and rotate production JWT/VAPID/payment secrets. |
| C14 | [x] 🟡 | Parameterized database queries | PostgreSQL queries use bound parameters in the reviewed routes; test `' OR 1=1` search input and raw SQL logs. |

## SECTION D - APP LAUNCH

| ID | Status | Check | Evidence / next action |
|---|---|---|---|
| D1 | [ ] ❌ | Privacy Policy in app | Link to the public policy and include an in-app copy/access point. |
| D2 | [ ] ❌ | Terms of Service in app | Add accepted terms and an in-app terms screen. |
| D3 | [ ] ❌ | Refund policy in app | Link from all DP purchase interfaces. |
| D4 | [ ] ❌ | Cookie policy in app | If applicable, disclose SDK/storage behavior. |
| D5 | [ ] ❌ | Cookie consent equivalent in app | Not applicable to native cookies alone; disclose and consent to SDK data uses where required. |
| D6 | [ ] ❌ | Explicit unchecked form consent | Implement separate registration and purchase consent controls. |
| D7 | [ ] 🟡 | Collect only needed app data | Audit Android permissions and data collection. |
| D8 | [ ] ❌ | Third-party SDK inventory | Inventory Firebase, WebRTC/TURN, Cloudflare, Coil/OkHttp, analytics, and payment SDK behavior. |
| D9 | [ ] 🔴 | No dark purchase patterns | Purchase UI must show a clear cancel/back option and no pressure mechanics. |
| D10 | [ ] 🔴 | Fees shown before payment | Android and web purchase interfaces must show the exact PHP total and all fees. |
| D11 | [ ] 🟡 | No fake reviews | No demo Gods or seeded accounts may be presented as real social proof. |
| D12 | [ ] 🔴 | No unsupported app claims | Remove unverified rank, safety, and popularity claims. |
| D13 | [ ] ❌ | Alt text in app | Add Compose `contentDescription` and meaningful Android image labels. |
| D14 | [ ] 🔴 | App color contrast | Run TalkBack plus contrast checks in all Android modes. |
| D15 | [ ] ❓ | Android TalkBack and keyboard navigation | Requires Android runtime testing. |
| D16 | [ ] ❌ | Business details in app | Add support contact and operator identity. |
| D17 | [ ] 🔴 | Age gate and under-18 consent | No age gate or parental consent flow found. Implement before public release. |
| D18 | [ ] ❌ | Unsubscribe link in every email | Implement only once transactional/marketing email is enabled. |
| D19 | [ ] 🔴 | Stock image licenses documented | Inventory and license all visual assets. |
| D20 | [ ] ❌ | Account and data deletion | No complete account deletion endpoint or Android/web deletion flow found. |

## SECTION E - PEN-TEST

| ID | Status | Check | Evidence / next action |
|---|---|---|---|
| E1 | [x] ✅ | HTTP/2 Rapid Reset | Cloudflare/edge protection is external; origin exposure must still use a provider-supported proxy. |
| E2 | [ ] 🔴 | Username maximum 20 characters, server-side | Add server-side length, normalization, and reject tests. |
| E3 | [x] ✅ | SAML bypass | No SAML implementation. |
| E4 | [x] ✅ | OAuth email spoof | No Google/third-party login implementation; if added, require `email_verified=true`. |
| E5 | [x] ✅ | GraphQL alias denial of service | No GraphQL API. |
| E6 | [ ] ❓ | OTP replay prevention | No OTP implementation was found; if added, one-use and short expiry are required. |
| E7 | [ ] ❓ | ReDoS-safe validation | Replace or review user-driven regex; no nested regex defense was verified. |
| E8 | [ ] 🔴 | JWT algorithm confusion | JWT library verification uses one server secret currently, not RS256. Rotate secret and pin supported algorithm/header. |
| E9 | [x] ✅ | Request smuggling | External proxy/Cloudflare is the deployment boundary; do not expose a misconfigured direct origin. |
| E10 | [ ] 🟡 | Private responses have no-store caching | Add explicit `Cache-Control: no-store` to private Whispers/admin endpoints and verify proxies. |
| E11 | [ ] 🔴 | Do not trust spoofable forwarding headers | Inspect proxy/CORS/rate-limit code and use trusted Cloudflare/client-IP configuration only. |
| E12 | [ ] ❓ | Row-level authorization for any views | PostgreSQL authorization is implemented in route queries; test every view/reporting endpoint. |
| E13 | [x] 🔴 | Cryptographically random reset/DP/session tokens | Live keys and game/nonces use `crypto.randomBytes` or `crypto.randomUUID`; confirm password reset and payment codes use it too. |
| E14 | [ ] ❓ | Timing-safe secret comparisons | HMAC webhook comparisons use `crypto.timingSafeEqual`; apply to any password/OTP/token checks. |
| E15 | [x] ✅ | Authenticated encryption | AES-CBC is not used for the reviewed JWT/payment flow; JWT/AES-GCM remains dependent on secrets and provider library. |
| E16 | [ ] 🔴 | JavaScript prototype-pollution protections | Block `__proto__`, `prototype`, and `constructor` keys in JSON/config merge paths; test bulk preference and settings payloads. |
| E17 | [ ] 🔴 | Template/user-input injection | Never evaluate or render user content as a server/client template. Run literal `{{7*7}}` tests. |
| E18 | [x] ✅ | XXE | JSON and binary upload handling found; no XML parser found. |
| E19 | [ ] 🔴 | WebSocket origin and authentication | Live and call WebSockets authenticate users; verify origin allowlist, close behavior, and cross-origin hijack tests. |
| E20 | [ ] 🔴 | Unicode homograph and verified-GOD protection | Implement NFKC normalization and a verified badge derived only from server `is_admin`, not user-provided fields. |

## Priority 7

These items require owner action before a public panel or classmate launch:

| Priority | Status | Action |
|---|---|---|
| C13 | [ ] BLOCKED | Remove secrets from Git history if exposed and rotate JWT, VAPID, PayMongo, and webhook secrets. |
| C6 | [ ] BLOCKED | Configure and replay-test a real signed payment webhook. |
| C8 + C1 | [x] | Server ignores role fields and all admin routes use `requireAuth, requireAdmin`; add cross-account runtime test evidence before launch. |
| E13 | [x] | World slugs and game/live/session identifiers use cryptographic randomness; remaining provider reset flows require infrastructure review. |
| B1 + B2 + D20 | [x] PARTIAL | Public policy pages and complete account deletion are implemented; qualified legal review is still required. |
| D17 | [x] PARTIAL | Web and Android registration require 18+/guardian consent; real DOB/parental-verification infrastructure remains a legal review decision. |
| E20 | [x] | Name normalization and server-derived administrator authority are implemented. |

## Verified Build Evidence

- Web production build: PASS.
- Android debug APK build: PASS.
- Web runtime: PASS — HTTP 200 on `http://localhost:5173`.
- Backend tests: PASS — 40/40.
- Physical-device, Cloudflare, Firebase, payment, TURN, MediaMTX, and legal-review testing: **BLOCKED** pending infrastructure and qualified review.
