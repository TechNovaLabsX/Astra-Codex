# Astra Codex (Android Offline IDE)

**Owner:** E Hemanathan (`TechNovaLabsX`)  
**Application ID:** `io.technovalabsx.astracodex.preview` *(preserved from baseline; see `RELEASE_CHECKLIST.md` before changing for Google Play)*  
**App Label:** `Astra Codex`  
**Version:** `1.0.0-offline` (`versionCode 2`)  
**Android SDK:** `minSdk 26` (Android 8.0) · `compileSdk 36` / `targetSdk 36` (Android 16)  
**Native Libraries / ABIs:** **Zero `.so` native libraries** (architecture-independent, inherently compatible with 16 KB page-size requirements on API 35+)  
**Permissions:** **Zero `INTERNET` permission.** Strictly offline; uses Android Storage Access Framework (SAF) for explicit user-selected files and folders.

---

## Bundled Offline Capabilities

- **Python (`.py`)**: Real **MicroPython v1.24.1 (WASM)** inside an isolated Web Worker with `stdin` line queue (`builtins.input`), bundled pure-Python `statistics` and `csv` subsets, stdout/stderr streaming, clickable traceback error jumps, and Stop/timeout cancellation.
  - *Honest limit:* Not full CPython 3.12. `pip`, NumPy, pandas, matplotlib, seaborn, SciPy, scikit-learn, and `.ipynb` notebook kernels are **not** bundled.
- **TypeScript (`.ts`, `.tsx`)**: Official Apache-2.0 **TypeScript 5.8.3 (`tsc`)** compiler in an isolated Web Worker with strict diagnostics (`TSxxxx` line/col chips + gutter markers) and sandboxed JS execution of compiled output.
- **SQL (`.sql`)**: Real **SQLite 3 (`sql.js v1.13.0` WASM)** with multi-statement execution, optional persistent DB across runs, Reset DB, table viewer, and **Export CSV / Export JSON**.
- **JavaScript (`.js`, `.mjs`)**: Isolated `<iframe sandbox="allow-scripts">` execution (no `allow-same-origin`, no Android bridge, own CSP) with console capture, error line jumps, and 5 s timeout.
- **HTML / CSS / SVG Preview**: Multi-file local Live Preview bundling sibling CSS (and optional JS when toggled on inside a sandboxed iframe), responsive viewport presets (`Desktop`, `Tablet 768px`, `Phone 390px`), and live auto-refresh.
- **Markdown / JSON / CSV / TSV Preview**: Safe DOM rendering (no `innerHTML` injection), JSON validation/pretty view, and delimited data tables.
- **Editor & IDE Tools**: Desktop-style charcoal workspace (`#181818` / `#1F1F1F` / `#007ACC`), Explorer tree + SAF CRUD, Tabs + Split File Compare/Diff, Format Document (`Alt+Shift+F`), Toggle Line Comment (`Ctrl+/`), Duplicate/Move/Delete Line, Go to Definition (`F12`), Outline symbols, gutter error/warning markers, Find/Replace + Workspace Search, mobile coding quick-keybar, 26 Offline Toolkit utilities, 7-tab Workspace Lab (`Snippets`, `Bookmarks`, `Checkpoints`, `Search`, `Compare`, `Scratchpad`, `Session` + dependency-free **Workspace ZIP export**), 120 bundled SVG icons, Extension toggle gating, local Git (`isomorphic-git` stage/commit/full history), and honest disconnected AI Chat panel (`Not connected`).

## What Is NOT Bundled (Honest Scope)

- Native OS compilers/interpreters for **C, C++, Java, Kotlin, R, Rust, Go** (editor & static diagnostics only).
- Full **CPython / `pip` / NumPy / pandas / matplotlib / seaborn / SciPy / scikit-learn** or Jupyter notebooks.
- Real OS **PTY / Linux shell** (the `TERMINAL` tab is an offline Workspace Console).
- Remote **GitHub clone/push/OAuth** or live **generative AI API** (zero `INTERNET` permission).

---

## Build & Test Commands

### Prerequisites (pinned / verified)
- OpenJDK `21` (Java 17 source/target compatibility)
- Gradle `8.11.1` (via bundled `./gradlew`)
- Android Gradle Plugin `8.9.2`
- Android SDK `platforms;android-36`, `build-tools;35.0.0`
- Node.js `22+` (for JS unit & WASM/TS runtime regression tests)

### Run Tests
```bash
# Node unit, WASM (MicroPython + SQLite), and TypeScript 5.8.3 tests (50 tests)
node --test toolkit.test.mjs lab-core.test.mjs enhancements.test.mjs ide.test.mjs

# Android JVM unit tests (PathValidatorTest — 5 tests)
./gradlew :app:testDebugUnitTest --no-daemon

# Android Lint
./gradlew :app:lintDebug --no-daemon
```

### Build Artifacts
```bash
# Debug APK (signed with local Android debug key)
./gradlew :app:assembleDebug --no-daemon

# Unsigned Release APK & Google Play AAB
./gradlew :app:assembleRelease :app:bundleRelease --no-daemon
```

### Production Release Signing (Owner-Supplied Keystore Only)
Never commit keystores or passwords into source control. Supply them via environment variables when building a signed production release:
```bash
export ASTRA_KEYSTORE_PATH="/secure/path/to/upload.jks"
export ASTRA_KEYSTORE_PASSWORD="..."
export ASTRA_KEY_ALIAS="..."
export ASTRA_KEY_PASSWORD="..."
./gradlew :app:assembleRelease :app:bundleRelease --no-daemon
```

## Installation & Upgrade Compatibility

- The prebuilt `AstraCodex-debug.apk` is signed with the VM's Android Debug key (`SHA-256: adec58bf8bfcc09a8afd7b329d20eff5fbfb89602fb1030636879e858f750378`).
- It **cannot** install as an in-place update over an existing app with package `io.technovalabsx.astracodex.preview` signed by a different certificate. You must uninstall the old differently-signed build first (back up any important files outside the app before uninstalling) or sign with the original key.
- Local-only drafts stored in WebView `localStorage` stay on device and are excluded from cloud backup/device transfer (`allowBackup="false"` + `res/xml/data_extraction_rules.xml`).

## Troubleshooting

- **Revoked SAF folder permission**: After reboot or provider change, if a persisted folder cannot be read, Astra Codex reports `"Folder permission was revoked or unavailable. Use Open Folder to grant access again."` Re-open via `Open Folder...`.
- **Large files (> 256 KiB)**: Bounded to 256 KiB UTF-8 text per file to prevent WebView memory freezes on mobile devices. Binary files with null bytes are rejected cleanly.
- **On-device verification status**: See `docs/TEST_MATRIX.md` — this VM lacks `/dev/kvm` and an attached Android phone/emulator, so on-device installation, SAF picker, soft keyboard, rotation, and airplane-mode execution must be validated on a physical Android phone before Play Store submission.
