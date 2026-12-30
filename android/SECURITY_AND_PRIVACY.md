# Security, Privacy & Third-Party Notices Summary (v1.1.0-ide)

## 1. Threat Model & Trust Boundaries
Student code, HTML previews, imported ZIP archives, external AI responses, and SAF documents are treated as **untrusted inputs**.

| Threat | Mitigation in Astra Codex v1.1.0-ide | Verification |
| --- | --- | --- |
| Malicious HTML/JS preview stealing local files or calling `NovaAndroid` bridge | Previews render inside `<iframe sandbox="">` (static default) or `<iframe sandbox="allow-scripts">` (no `allow-same-origin`, opaque origin). `NovaAndroid` is attached only to the top-level trusted `https://novacodex.invalid` frame. | Verified in `verify_ide_v2.py` (`sandbox_blocks_verified: 1`). |
| Arbitrary JS code execution escaping sandbox | `.js` / compiled `.ts` runs inside standalone `runtimes/js-sandbox.html` (`sandbox="allow-scripts"`, strict CSP, no `connect-src`, 5 s timeout, cancel terminates iframe). | Verified in `verify_ide_v2.py`. |
| Unexpected network egress / telemetry | **Offline core makes zero network requests.** `android.permission.INTERNET` was added in `v1.1.0-ide` **solely** for optional user-configured HTTPS AI provider requests via `AiHttpClient.java`. Zero analytics, ads, trackers, or background calls. `usesCleartextTraffic="false"`. | Chromium monitor: `external_requests: 0`; `AiHttpClientTest` enforces HTTPS-only. |
| AI API key leakage | Optional BYO keys are encrypted at rest via **Android Keystore (AES-256-GCM)** in `AiVault.java`. Plaintext keys are never returned to JS, never saved in `localStorage` (browser preview explicitly refuses storage), and scrubbed via `sanitizeError()` / `redactSecrets()`. Gemini keys use `x-goog-api-key` header (never `?key=` query params). | `AiHttpClientTest` (`5/5`), `extensions-100.test.mjs`, `verify_ide_v3.py`. |
| Unconsented code upload or silent Agent edits | Every AI host requires an explicit **Confirm AI Data Transmission** consent modal listing provider, HTTPS host, mode, attached context manifest, and byte size. Agent mode renders unified diff cards requiring per-edit **Approve & Apply / Reject** and explicit **Run** clicks for commands; traversal paths (`..`, `/`, `\`) are rejected. | `extensions-100.test.mjs` + `verify_ide_v3.py` (`agent_consent_and_diff_review_mock_harness`). |
| Malicious ZIP import (Zip Slip / binary / bomb) | `parseZipBytes` rejects `..`, leading `/` or `\`, Windows drive prefixes (`^[A-Za-z]:`), `\0`, skips binary files (`\0`) and files > 256 KiB, caps total extracted content at 4 MiB and 150 files. | `extensions-100.test.mjs` + `verify_ide_v3.py` (`safe_zip_import: PASS`). |
| Path traversal / asset injection via WebView | `MainActivity.shouldInterceptRequest` enforces exact `https://novacodex.invalid` origin, `GET` only, no query string, `encodedPath == path`, and static `files` allowlist (`29/29` verified + `/design/icons/svg/[a-z0-9-]+\.svg`). | Verified against APK ZIP (`missing: []`) + `PathValidatorTest`. |
| Bridge abuse / arbitrary file paths | `NovaAndroid` validates `isSafeReqId`, `sanitizeFileName`, `content://` scheme, 256 KiB text bound, 4 MiB ZIP export bound. `allowFileAccess(false)`. | `PathValidatorTest` (`5/5` JUnit). |
| Startup crash regression on API 30–36 | `setContentView(root)` runs at bytecode `79` before `applySystemBars()` at `83`; `OnBackInvokedCallback` isolated in `@TargetApi(TIRAMISU) Api33Back`. | `MainActivityStartupOrderTest` (`3/3`) + `javap` check. |
| Cloud backup / device transfer leakage | `android:allowBackup="false"` and `res/xml/data_extraction_rules.xml` exclude `root`, `file`, `database`, `sharedpref`, and `external`. | Verified in manifest & XML resource. |
| WebView remote debugging exposure | `WebView.setWebContentsDebuggingEnabled(false)` unconditionally. | Verified in `MainActivity.java`. |

## 2. Actual Android Permissions & Manifest Audit
- **Permissions declared:** `<uses-permission android:name="android.permission.INTERNET" />` (**strictly for optional user-authorized HTTPS AI provider requests**; added in `v1.1.0-ide` per owner request).
- **Exported components:** `.MainActivity` (`MAIN`/`LAUNCHER`, `exported="true"`). No ContentProviders, Services, or BroadcastReceivers.
- **Cleartext traffic:** Disabled (`android:usesCleartextTraffic="false"`). Redirects disabled in `AiHttpClient`.
- **Backup & extraction:** Disabled (`android:allowBackup="false"`, `android:dataExtractionRules="@xml/data_extraction_rules"`).
- **Native `.so` libraries:** None (`0` `.so` files; 16 KB page-size safe).

## 3. Data Flows
1. **Local drafts, settings & extension state:** Stored strictly inside Android WebView `localStorage` under app-private storage (`astra-codex-*`, `nova-codex-*`). Never transmitted off-device.
2. **User-opened files/folders:** Accessed solely through Android SAF (`ACTION_OPEN_DOCUMENT`, `ACTION_OPEN_DOCUMENT_TREE`, `ACTION_CREATE_DOCUMENT`) with persisted URI grants.
3. **Code execution:** Executed strictly on-device in isolated Web Workers (MicroPython WASM, sql.js WASM, TypeScript `5.8.3` worker) or opaque-origin sandboxed iframes (`js-sandbox.html` / `blob:` preview).
4. **Optional External AI (BYO Key):** Disabled by default (`OFF`). Only sends user-selected context over HTTPS to the user's configured endpoint after explicit consent modal approval. API keys are encrypted in Android Keystore (`astra_codex_ai_key_v1`) and can be deleted anytime via **Disconnect & Remove Key**.

## 4. Bundled Third-Party Components & Licenses (SBOM Summary)
| Component | Version | License | Asset / Location | SHA-256 |
| --- | --- | --- | --- | --- |
| MicroPython (WASM) | `1.24.1` | MIT | `assets/editor/runtimes/micropython.wasm` + `licenses/micropython-LICENSE` | `6639689dd93575ef0c6183e0c41b0b7b0ee4503b3b75d657e1ad9725425e48fb` |
| sql.js (SQLite 3 WASM) | `1.13.0` | MIT | `assets/editor/runtimes/sql-wasm.wasm` + `licenses/sqljs-LICENSE` | `0734155c83e493983d1f2ff5b09a4fab6e35a32e9449c7e4e545756439f62d73` |
| TypeScript (`typescript.js`) | `5.8.3` | Apache-2.0 | `assets/editor/runtimes/typescript.js` + `licenses/typescript-LICENSE` | `dd17428736a07e1db1a138d8a14295ddb2699ba780ee15038acdd2c6da5373a0` |
| `isomorphic-git` & bundled deps | Bundled | MIT / ISC / BSD (`git-engine/licenses/`) | `assets/editor/local-git.mjs` | See `git-engine/licenses/README.md` |
| JUnit (test-only) | `4.13.2` | EPL-1.0 | Gradle `testImplementation` | Not shipped in APK/AAB |
| `org.json:json` (test-only) | `20240303` | Public Domain / JSON | Gradle `testImplementation` | Not shipped in APK/AAB |
| Bundled SVG Icon Kit | `1.0.0` | Project asset | `assets/editor/design/icons/svg/*.svg` | 120 icons |
