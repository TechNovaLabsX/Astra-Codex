# Google Play Release Checklist — Astra Codex v1.0.0-offline

> **Policy verification date:** 2026-12-28 (checked against official Android & Google Play policy sources during this session).  
> **Release status:** **NOT YET READY TO PUBLISH** — physical Android device testing, owner `applicationId` decision, upload keystore creation/signing, and store metadata/privacy policy hosting remain owner-gated.

## 1. Verified Technical / Policy Requirements
- [x] **Target API Level 36 (Android 16):** Mandatory for new apps & updates since August 31, 2026. Verified `compileSdk 36`, `targetSdk 36`, `platformBuildVersionCode='36'`.
- [x] **16 KB Page-Size Compatibility (API 35+):** Mandatory for apps with native `.so` libraries (hard enforcement for updates Feb 1, 2027). Astra Codex ships **zero** `.so` native libraries.
- [x] **Edge-to-Edge Compliance (API 35/36):** `MainActivity.java` wraps the WebView in a `#181818` `FrameLayout` applying `systemBars() | displayCutout() | ime()` `WindowInsets` padding. *(Verify visually on Android 15/16 device.)*
- [x] **Dynamic Code Execution Policy:** All interpreters/compilers (MicroPython v1.24.1 WASM, sql.js v1.13.0 WASM, TypeScript 5.8.3) are bundled statically inside the APK/AAB and run in sandboxed workers/iframes. No remote `.dex`/`.jar`/`.so` downloads exist.
- [x] **Android App Bundle (AAB):** Built and validated with `bundletool 1.18.1`.
- [x] **Minimal Permissions / No Sensitive Access:** Zero `INTERNET`, zero `MANAGE_EXTERNAL_STORAGE`, zero Accessibility, zero Ads/Tracking SDKs.
- [x] **Modern Backup / Data Extraction Rules:** `android:allowBackup="false"` + `res/xml/data_extraction_rules.xml`.
- [x] **Third-Party Licenses Included:** MIT (`micropython-LICENSE`, `sqljs-LICENSE`), Apache-2.0 (`typescript-LICENSE`), and `git-engine/licenses/`.

## 2. Owner Decisions & Actions Required Before Publishing
- [ ] **Application ID Decision (`.preview` suffix):**
  - Current `applicationId` is `io.technovalabsx.astracodex.preview`.
  - *Option A:* Keep `.preview` permanently for Play Store (preserves package identity if any preview users match your signing key, though suffix looks non-production).
  - *Option B (Recommended for public Play launch):* Switch to a permanent production ID (e.g., `io.technovalabsx.astracodex`) **before** the first Play upload — package ID cannot be changed after publishing, and it installs as a separate app from `.preview` (does not auto-migrate local drafts).
- [ ] **Release / Upload Keystore & Play App Signing:**
  - Create your private upload keystore securely on your own computer (`keytool -genkeypair -v -keystore upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`). **Never commit it to Git or paste passwords into chat.**
  - Build signed APK & AAB using `ASTRA_KEYSTORE_PATH`, `ASTRA_KEYSTORE_PASSWORD`, `ASTRA_KEY_ALIAS`, `ASTRA_KEY_PASSWORD` env vars (already wired in `app/build.gradle`), then enroll in **Play App Signing**.
- [ ] **Physical Android Phone Verification (see `docs/TEST_MATRIX.md`):**
  - Install `AstraCodex-debug.apk` (or your signed release APK) on a real Android phone (Android 10–16, test Moto launcher icon mask, SAF folder picker, revoked permission, Tamil input, soft keyboard resizing, rotation, airplane-mode execution of Python/TS/SQL/HTML/JS, ZIP export).
- [ ] **Host Public Privacy Policy URL:**
  - Draft summary (accurate to current zero-network build): *"Astra Codex runs completely offline, declares no INTERNET permission, collects no personal data, uses no analytics or ads, and accesses only files/folders explicitly selected by the user via Android Storage Access Framework."*
- [ ] **Google Play Data Safety Form Answers (for zero-network build):**
  - Data collected: **No**
  - Data shared with third parties: **No**
  - Encrypted in transit: N/A (no data leaves device)
  - Data deletion mechanism: Users can delete local files via Explorer or clear app storage / uninstall.
- [ ] **Store Listing Assets (Owner Review):**
  - Hi-res icon: `ic_launcher-playstore.png` (512×512 PNG — already generated).
  - Feature graphic (1024×500 PNG): Needs owner design/approval.
  - Phone/tablet screenshots: Capture directly from the **real Android phone** (do NOT submit Chromium screenshots as Android device screenshots).
  - Content Rating (IARC): Developer tool, offline, no user-to-user chat/network — complete questionnaire in Play Console.
  - Closed Testing Requirement (personal developer accounts): Complete Play Console's mandatory internal/closed tester track requirements if applicable to your account.
  - **Honest Store Description:** Do NOT advertise CPython/`pip`/NumPy/pandas/scikit-learn, C/C++/Java/Kotlin/Rust/Go compilers, Linux PTY shell, live AI, or GitHub sync.
