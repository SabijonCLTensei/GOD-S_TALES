# GOD'S TALES — Capacitor Android App (1:1 Web Wrap)

This Capacitor project wraps the **exact built GOD'S TALES web app** (`web/dist/`) as an Android WebView APK:
- **Package ID:** `com.godstales.app`
- **App Name:** `GOD'S TALES`
- **Version:** `1.0.0` (`versionCode = 1`)
- **Folder:** `capacitor-android/` *(kept separate so the existing native Kotlin/Compose app in `android/` stays untouched)*

## Rules
1. **Web is the single source of truth.** Always edit files inside `web/`, never inside `capacitor-android/www/`.
2. **Every time you change `web/`, run:**
   ```bat
   sync-web-to-android.bat
   ```
   This builds `web/dist/` (with `VITE_API_URL=https://api.godstales.dpdns.org`), mirrors `web/dist/` → `capacitor-android/www/` using `robocopy /MIR` (copying new/changed files and **deleting** files removed from `web`), and runs `npx cap sync android`.
3. **File mapping:** The web app is React 18 + Vite (`web/src/*`), so `profile.html` / `app.js` do not exist separately — everything (`DomainView.jsx`, `weather.js`, `bible.js`, `quote.js`, `format.js`, `styles.css`, `story.html`, `images/maya-qr.png`) is built into `web/dist/` and mirrored 1:1.

## Build APK
### Option A — Android Studio (Recommended)
1. Run `sync-web-to-android.bat`
2. Inside `capacitor-android/`:
   ```bat
   npx cap sync android
   npx cap open android
   ```
3. In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

### Option B — Command Line (Gradle)
```powershell
.\sync-web-to-android.bat
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
Push-Location capacitor-android\android
.\gradlew.bat assembleDebug
Pop-Location
```
Output APK: `capacitor-android\android\app\build\outputs\apk\debug\app-debug.apk`

> **Note:** If the native Kotlin APK (`v3.0.0`, `versionCode = 2`) is already installed on your phone, uninstall it once before installing the `v1.0.0` (`versionCode = 1`) Capacitor APK.

## Android-Only Behaviors Enabled
- Hardware Back button navigates WebView history; on Home prompts **`"Exit GOD'S TALES?"`**.
- External `facebook.com` links open the **Facebook app** (`com.facebook.katana`) if installed, else the browser.
- Image `<input type="file" accept="image/*">` opens the **Android Photo Gallery** directly.
- `navigator.share(...)` opens the native **Android share sheet**.
- Keyboard uses `adjustResize` and scrolls focused inputs into view.
- Splash screen displays **GOD'S TALES logo (gold on white)** for **1 second**, then opens Home.
- Status bar uses **white background with dark text** (`StatusBar` `style: "LIGHT"` — in Capacitor, `LIGHT` = dark icons on light background).
- Offline brownout fallback: all HTML/CSS/JS/images (including `maya-qr.png` and fallback weather/quote/Bible verses) are bundled locally in the APK.

## 390px Side-by-Side Verification Checklist
Compare PC browser (`390px` DevTools width) vs Android phone on:
- **Home:** Header (logo, DP badge, Dinagat weather), Today's Whisper quote, story cards (`16px` gap), bottom nav.
- **Story (`/story.html`):** Cover, title, author, `17px / 1.7` body, `Read Story`, `Pay ₱150.00 with Maya`, Bible verse when category=GOD.
- **Profile (Domain):** `96px` circle avatar, DP formatting (`10,000,000 DP` / `10M DP` — never `1e+7`), `Change Photo` opens gallery.
- **Pay (Maya QR):** `images/maya-qr.png`, `@godstales`, `+63 *** *** 0039`, `Send Screenshot on Facebook` launches Facebook app/browser.
