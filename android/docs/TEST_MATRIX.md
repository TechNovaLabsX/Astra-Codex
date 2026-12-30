# Test Matrix — Astra Codex v1.4.0-ide (versionCode 7)

> **Honesty notice:** This Linux VM has **no `/dev/kvm`, no Android Emulator binary, and no attached ADB device**. Automated host tests (`node --test`, JUnit) and headless **Chromium E2E** tests (`verify_ide_v6.py`, plus `v5`/`v4`/`v3`) verify the v1.4 UI pack layout, Lucide/Devicon SVG loading, anchored Account/Manage popovers, center Settings tab, opt-in Extensions catalog (`AVAILABLE 100 / INSTALLED 0`), zero auto-install on row click, reload persistence, panel/zoom persistence, honest status bar branch label, and simulated persistent SAF auto-restore (`NovaAndroid` mock in Playwright only, not shipped in APK). They do **NOT** prove real Android OS `takePersistableUriPermission` retention after force-stop/reboot on physical OEM firmware, hardware Keystore crypto, live Gemini/OpenAI calls, or Moto soft-keyboard ergonomics. Prior `v1.0.1-offline` (`versionCode 3`) was confirmed launching on the owner's Moto phone.

## Automated Suites Executed (`v1.4.0-ide`)
- **Branding Audit (`rg` across app HTML/CSS/JS/Java/res):** `0 matches` (no `"VS Code"`, `"Visual Studio Code"`, `"Microsoft"`, or `"P02 R5"`)
- **Icon Allowlist Audit:** `77/77` new SVGs (`43` Lucide action + `34` Devicon language) matched `MainActivity.shouldInterceptRequest` regex (`0` rejected)
- **Node Unit + 100 Individual Extension Tests + Studio + AI + ZIP:** `159/159 PASS` (`duration_ms 1765.24`)
- **Gradle JVM JUnit (`:app:testDebugUnitTest`):** `13/13 PASS` (`PathValidatorTest 5/5`, `MainActivityStartupOrderTest 3/3`, `AiHttpClientTest 5/5`)
- **Android Lint (`:app:lintDebug`):** `0 errors, 13 warnings`
- **Chromium E2E (`verify_ide_v6.py`):** `ALL_PASS` (`915×412` Welcome, `topbarH: 24`, `statusbarH: 17`, bottom & AI panels closed by default, exact colors `#1E1E1E`/`#181818`/`#202020`/`#1C1C1C`/`#303030`/`#007ACC`, Manage `220px` popover `8/8` icons + `Escape` dismiss, Account `220px` popover `4/4` icons + outside-click dismiss, `AVAILABLE 100 / INSTALLED 0` fresh state, row click opens center detail tab without installing, `101/101` extension icons loaded, `DETAILS`/`CHANGELOG`/`DEPENDENCIES` tabs, Install/Reload/Disable/Enable/Uninstall lifecycle, Center Settings search + AI Providers, `8/8` colored Devicon file icons loaded, real MicroPython run + Terminal `ls`, `640×360`/`800×360`/`960×432`/`390×844` zero overflow, mock SAF auto-restore `PASS`, `0` external requests, `0` page/console errors)
- **APK Audit (`aapt2`, `apksigner`, `javap`):** `versionCode='7'`, `versionName='1.4.0-ide'`, `targetSdkVersion:'36'`, `screenOrientation=6` (`sensorLandscape`), `resizeableActivity=true`, `action_svgs=43`, `language_svgs=34`, `licenses=True`, `native_so=0`, `setContentView` (`79`) before `applySystemBars` (`83`), debug cert `adec58bf…0378` preserved.

### v1.1.0-ide Physical Phone Verification Checklist (Owner)
1. Install `AstraCodex-v1.1.0-debug.apk` **in place** over `v1.0.1` (same package ID + same debug cert — preserves workspace data).
2. Check cold launch (no crash), compact landscape & portrait layouts, icon/font readability, and Focus Mode toggle.
3. Open **Extensions** (`100`) -> filter/search -> uninstall/disable one -> force-close and reopen -> verify persistence -> run `UUID Generator` or `JSON Formatter`.
4. Test **File → Import ZIP...** with a `.zip` file containing Python/HTML files (confirm Android chooser works).
5. Open **Settings → AI Providers (BYO Key)** -> enter your own Gemini or OpenAI API key -> tap **Save Key** -> **Test** (confirm Keystore encryption & real HTTPS response) -> test **Ask** & **Agent** consent modal and Approve/Reject diff cards.
6. Confirm offline coding (MicroPython, TypeScript, SQLite, HTML Preview) works cleanly in Airplane Mode with AI disconnected.

## Baseline Acceptance Matrix (`[01]`–`[24]`, carried forward from v1.0.0)

| ID | Requirement | Platform / Env | Expected | Actual / Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| 01 | Clean install, launcher icon, app name `Astra Codex`, cold launch | Physical Android phone | Installs, blue-star orbit icon without white border, no crash | `aapt2`: `Astra Codex`, adaptive icon verified on sheet; phone install not run | **BLOCKED (No device/emulator)** |
| 02 | Welcome, Start, Recent, navigation, real settings | Chromium E2E / Phone | Welcome renders, Start opens sample, settings persist | `v2_welcome_915x412.png`, `welcome_915x412: PASS` (Android WebView pending) | **PASS (Chromium) / BLOCKED (Device)** |
| 03 | New workspace; file CRUD (create/open/save/Save As/rename/delete) | Chromium + Phone SAF | Workspace tree updates & persists | Sample + file creation tested in `verify_ide_v2.py`; SAF DocumentProvider pending | **PARTIAL / BLOCKED (SAF Device)** |
| 04 | SAF folder picker, persist grant, reopen, revoked permission | Android SAF | Persisted URI grant reopens; revoked grant explains error | `persistUriGrant` + `SecurityException` handler compiled (`0` lint errors); requires phone | **BLOCKED (No device/emulator)** |
| 05 | Unsaved edits, restore after restart, undo/redo, clipboard | Chromium E2E / Phone | Draft survives reload; undo/redo works | Verified `localStorage` persistence & undo stack on edit/comment toggle | **PASS (Chromium) / BLOCKED (Device)** |
| 06 | Multi-tabs, split editor, line nums, syntax, indent, suggestions, find/replace | Chromium E2E + Node | Split selector switches files; `Ctrl+/` toggles comments; diagnostics highlight gutter | `editor_comment_split: PASS`, `typescript_diag_gutter: PASS`, `ide.test.mjs` | **PASS (Chromium/Node)** |
| 07 | UTF-8/Tamil, spaces, Unicode filenames, empty/large files | Node + JUnit | Tamil round-trips in ZIP/session archive; >256 KiB rejected | `lab-core.test.mjs`, `ide.test.mjs` (ZIP Tamil), `PathValidatorTest` (`5/5`) | **PASS (Host) / BLOCKED (Device IME)** |
| 08 | Portrait, landscape, rotation, cutout, font scaling, soft/external keyboard | Chromium + Phone | Zero horizontal overflow; insets avoid notch/IME | `v2_portrait_390x844.png` (`PASS`), `WindowInsets` added in `MainActivity.java`; physical rotation/IME pending | **PARTIAL / BLOCKED (Device)** |
| 09 | Every claimed runtime: success, error, stdin, cancel, timeout, offline | Node + Chromium | MicroPython, TypeScript 5.8.3, SQLite 3, JS sandbox run & report errors | `python_stats_csv`, `python_stdin_jump`, `typescript_compile_run`, `typescript_diag_gutter`, `sqlite_table_export_btns`, `js_sandbox`: **ALL PASS** | **PASS (Host/Chromium) / BLOCKED (Device)** |
| 10 | SQLite create/insert/select/update, persistent DB, CSV/JSON export | Node + Chromium | 5 rows rendered, CSV/JSON buttons visible, Keep DB / Reset DB wired | `v2_sql_run.png`, `sqlite_table_export_btns: PASS`, `ide.test.mjs` | **PASS (Host/Chromium)** |
| 11 | HTML/CSS/JS multi-file preview with blocked privileged bridge | Chromium E2E | Sibling CSS bundled; JS blocked when off; responsive 390px frame | `v2_preview.png`, `sandbox_blocks_verified: 1`, `preview_responsive: PASS` | **PASS (Chromium)** |
| 12 | Python package imports & honest unavailable states | Node + Chromium | `statistics` & `csv` subsets work; NumPy/pandas/sklearn honestly absent | `v2_python_run.png`, `ide.test.mjs`, `COMPLETE_FEATURE_MATRIX.md` | **PASS (Honest Scope)** |
| 13 | Terminal / Workspace Console | Node + Chromium | Local commands run; no fake OS shell | `enhancements.test.mjs` (`console.mjs`), console honestly labeled | **PASS (Project Console; No OS PTY)** |
| 14 | Package manager list/install/uninstall | N/A | No fake downloads | Not bundled; Extension toggles verified (`extensions_gating: PASS`) | **PENDING (Scoped Out)** |
| 15 | Local Git & Extension workflows | Chromium E2E | Stage/commit/full history render; Extension toggle blocks TS run | `local_git_history: PASS`, `extensions_gating: PASS` | **PASS (Chromium)** |
| 16 | Offline AI panel truthful connection state | Chromium E2E | Shows `Not connected`; zero upload | `ai_honest_offline: PASS` | **PASS (Chromium)** |
| 17 | Zero network requests in offline core; airplane mode | `aapt2` + Chromium | 0 `uses-permission`; `external_requests: []` | `aapt2`: zero permissions; Chromium: `[]`; airplane-mode device check pending | **PASS (Build/Chromium) / BLOCKED (Device)** |
| 18 | Security: preview sandbox, traversal ZIP, URI scheme, timeout | JUnit + Node + Chromium | Opaque iframe blocks script; `..` rejected; non-`content://` rejected | `PathValidatorTest`, `lab-core.test.mjs`, `sandbox_blocks_verified: 1` | **PASS (Host/Chromium)** |
| 19 | Back/foreground, low memory, low disk, process death recovery | Android device | App preserves drafts & handles back gesture cleanly | `OnBackInvokedCallback` + `localStorage` auto-save implemented; requires phone | **BLOCKED (No device/emulator)** |
| 20 | Release manifest, target API 36, lint, ABI, signature, AAB, size | Gradle + Android SDK | API 36, 0 lint errors, 0 `.so`, valid AAB, debug signed / release unsigned | Verified in `RELEASE_MANIFEST.txt` | **PASS (Debug/Unsigned AAB; Owner Key Needed)** |
| 21 | Offline mode with no Google/GitHub account & no internet | Build + Chromium | Full IDE works with zero sign-in | Verified no accounts required | **PASS (Host/Chromium) / BLOCKED (Device)** |
| 22 | User-facing help, notices/licenses, privacy settings, error states | Files + Build | MIT/Apache-2.0 licenses bundled; Docs/About modals accurate | `runtimes/licenses/*`, `git-engine/licenses/*`, `SECURITY_AND_PRIVACY.md` | **PASS** |
| 23 | Physical phone / emulator tests for every advertised native feature | Android phone | Verified on real device | No `/dev/kvm`, emulator, or phone attached in VM | **BLOCKED (No device/emulator)** |
| 24 | Clean build from documented toolchain & reproducible manifests | Linux VM | Clean Gradle build + hashes + clean source ZIP | `task-431` exit 0, `SHA256SUMS.txt` | **PASS** |

## Owner Physical Phone Test Checklist (Before Play Submission)
1. Enable Airplane Mode, install `AstraCodex-debug.apk` (note: uninstall any differently-signed `.preview` APK first).
2. Confirm launcher icon on home screen / app drawer: blue star + cyan orbital ring on pale blue `#DAEFFC`, **no white border**, label **`Astra Codex`**.
3. Open app: verify status bar, notch/cutout, and navigation bar do not clip top menus or bottom status bar.
4. Open Sample Workspace -> Run `src/main.py`, `src/hello.ts`, `data/schema.sql` (test **Export CSV** via Android file save sheet), `web/index.html` (test **Phone 390px** & **JS** toggle), and `web/script.js`.
5. Test `Open Folder...` (SAF), create/edit/rename/delete a file with spaces and Tamil characters, close and reopen the app, verify persistence.
6. Rotate portrait ↔ landscape, open the soft keyboard, verify editor and quick-keybar remain visible and scrollable.
7. Test `Export Workspace ZIP...`, open the saved `.zip` in your file manager to confirm valid files & UTF-8 Tamil names.
8. Test Back gesture closes open modal/drawer before backgrounding the app.

## v1.5.0-rc1 Verification Addendum (2026-12-29)
- `[v15-01]` Run & Debug compact `<details>` rows, zero horizontal scroll (`157/157 px`), no button overlap — **PASS (Chromium v7)**
- `[v15-02]` Smooth `setPointerCapture` + `rAF` splitter drag (`#resizer-left`: `158→221 px`, editor `664 px` ≥ `300 px`) — **PASS (Chromium v7)**
- `[v15-03]` Zero WebView `prompt()`/`confirm()` popups; inline Explorer create/rename + branded dialogs — **PASS (Static + Chromium v7, 0 native dialogs)**
- `[v15-04]` Welcome close `×` → `"No editor open"` persisted across reload (`welcomeDismissed`) — **PASS (Chromium v7)**
- `[v15-05]` `ASTRA AI` clean composer, collapsed `Attach context` popover with `0/4` checked by default — **PASS (Chromium v7)**
- `[v15-06]` `150` opt-in extensions (`AVAILABLE 150 / INSTALLED 0`), `150/150` unique colored SVG tiles decoded, canonical center detail tab — **PASS (Node + Chromium v7)**
- `[v15-07]` `POST_NOTIFICATIONS` opt-in only, 5 Android channels, deduplicated secret-redacting event bus, once-per-session welcome toast, Settings → Notifications & history modal — **PASS (Node + Gradle + Chromium v7) / BLOCKED (Device OS prompt)**
- `[v15-08]` Settings → About Me (`EH` initials, `E Hemanathan`, editable local bio persisted) — **PASS (Chromium v7)**
- `[v15-09]` Responsive zero-overflow sweep (`640×360`, `800×360`, `960×432`, `390×844`) — **PASS (Chromium v7)**
- `[v15-10]` APK audit: `versionCode=8`, `versionName=1.5.0-rc1`, cert `adec58bf…0378`, `150` ext SVGs, `0` `.so` libs, `setContentView < applySystemBars < ensureNotificationChannels` — **PASS (aapt2/apksigner/javap)**
- `[v15-11]` Physical phone install, touch splitter drag, keyboard, notification OS permission sheet — **BLOCKED (No device/emulator in VM)**
