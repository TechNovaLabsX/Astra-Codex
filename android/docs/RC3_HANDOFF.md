# Astra Codex — RC3 Source Upgrade Handoff (for Owner Build)

Branch: **`feat/v1.5-rc3-upgrade`** (branched from `feat/v1.5-rc2-five-step @ edbd264`).  
Version kept at `versionCode 9` / `versionName '1.5.0-rc2'` (`io.technovalabsx.astracodex.preview`) until you choose the next candidate version/signing identity. **No APK was built or published for this source handoff**, honoring `Antigravity/MASTER-PROMPT.txt`.

## Implemented in RC3
1. **Rich Contextual Autocomplete & Zero JS Fallback (`ide-state.mjs`, `ide-app.mjs`, `style.css`):**
   - Merged expanded completion dictionaries & aliases for C, C++, C#, Rust, Go, PHP, Ruby, R, Dart, Swift, Bash/Sh, Lua, JSON, YAML, TOML, XML, Markdown (`17/17` reference tests pass). Unknown extensions never fall back to JavaScript keywords.
   - Added `getRichCompletions()` returning ranked `{ label, kind, detail, insertText, start, end }` objects (`keyword` / `builtin` / `symbol`).
   - Upgraded `#suggest-popup` to **cursor-anchored positioning** (computes caret line/col, scroll offsets, flips above caret near bottom, clamps inside viewport/IME bounds), kind badges (`KW` / `FN` / `ID`), detail labels, `ArrowUp`/`ArrowDown`, `Tab`/`Enter`, `Escape`, and **stale `fileId`/`caret` rejection**.
2. **Smart Language Extension Recommendation Banner (`#lang-rec-banner`):**
   - Opening/creating a file recommends the matching bundled opt-in extension (Python, JS, TS, HTML, CSS, SQL, JSON, MD, Java, C/C++, Kotlin, Rust, Go, Swift, Dart, R) with its borderless SVG icon, `Install`, `Details`, and persistent per-language `Dismiss`.
3. **Two-Finger Editor Pinch Zoom & Native Android `ClipboardManager` Bridge:**
   - Added pointer-captured two-finger pinch zoom inside `#code-input` adjusting **only** `--editor-font-size` (`10–28px`) without scaling the outer workbench, plus `View → Editor Zoom In / Out / Reset` (`Ctrl+=`, `Ctrl+-`, `Ctrl+0`).
   - Added explicit-gesture-only native `ClipboardManager` bridge (`copyToClipboard`, `readClipboard`, `window.astraClipboardResult`) — never reads clipboard on startup and reports real success/failure (never falsely says `"Copied"`).
4. **Curated 113 Developer Roadmap Icons & Modal (`developer-roadmap.json`, `icons/dev-roadmap/*.svg`):**
   - Bundled all **113** curated developer roadmap SVGs (allowlisted in `MainActivity.shouldInterceptRequest`) with two tabs in `#dlg-roadmap`: **`113 Curated Dev`** and **`All 350 Planned`**, explicitly badged **`PLANNED`** (NOT implemented).
5. **Multi-File Selection & Real Byte-Reading Multimodal AI Attachments:**
   - `MainActivity.java`: added `Intent.EXTRA_ALLOW_MULTIPLE` + `ClipData` multi-URI readback (up to 8 URIs) and `sendAiRequestWithAttachments()` bridge.
   - `AiHttpClient.java`: added multimodal `imageAttachments` overload supporting **Gemini (`inline_data`)**, **OpenAI Chat (`image_url` data URI)**, and **OpenAI Responses (`input_image`)** with strict MIME allowlist (`image/png`, `image/jpeg`, `image/webp`) — tested via `AiHttpClientMultimodalTest.java`.
   - `index.html` / `ide-app.mjs`: `multiple` file picker, real `FileReader` PNG/JPEG/WebP **thumbnail chips**, real bounded UTF-8 text reading (`64 KB`/file), safe ZIP entry listings via `parseZipBytes()`, honest binary format warnings (PDF/DOCX), and **forced per-request consent when attachments are present even for trusted hosts**.

## Honest Status & Counts
| Item | Status |
| --- | --- |
| Existing bundled opt-in extensions (`#001–#150`) | **150 implemented** (borderless icons + 150 example SVGs) |
| Curated developer roadmap specs (`113`) | **Planned specs + icons only** (NOT implemented modules) |
| Full roadmap (`#151–#500`) | **350 planned specs** (NOT implemented) |
| Node tests (`node --test ./*.test.mjs`) | **200/200 PASS** (`180` baseline + `17` autocomplete + `3` `rc3-upgrade`) |
| Android JUnit (`:app:testDebugUnitTest`) | **16/16 PASS** (includes 3 new `AiHttpClientMultimodalTest` tests) |
| Android Lint (`:app:lintDebug`) | **0 errors**, `18` warnings |
| Chromium E2E (`verify_ide_v9.py`) | **ALL_PASS** (`0` native dialogs, `0` external reqs, `0` console/page errors, `80/80` roadmap icons decoded, `640×360`–`390×844` zero overflow) |
| Live multimodal AI provider call | **UNVERIFIED** (requires owner's API key; tested via JUnit payload assertions + Chromium staging) |
| Physical Moto QA of RC3 changes | **PENDING** (no device/emulator in VM; RC2 Moto screenshots confirmed safe areas & MicroPython 107 ms star pattern!) |

## Build Instructions (Owner Environment)
```bash
# 1. Extract AstraCodex-v1.5-rc3-source.zip and cd into AstraCodexAndroid/
node --test ./*.test.mjs
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon
# Output APK: app/build/outputs/apk/debug/app-debug.apk
```
To upgrade cleanly over your existing installed debug APK, build with the **same debug keystore** (`SHA-256: adec58bf8bfcc09a8afd7b329d20eff5fbfb89602fb1030636879e858f750378`). Never uninstall an existing app unless you have backed up local drafts.

## Physical Device QA Checklist for RC3
1. Open `main.py` → confirm **Recommended for Python: Python Language Tools** banner appears above the editor (`Install` / `Details` / `×`).
2. Type `cl` → confirm cursor-anchored **`KW class`** popup sits near the caret (not bottom-left) and `Tab` inserts `class`.
3. Test two-finger pinch zoom inside the editor (only code font resizes `10–28px`, workbench stays fixed) and `View → Editor Zoom In / Out / Reset`.
4. Copy output/code and paste into another Android app to confirm real `ClipboardManager` write.
5. Open Extensions → **Roadmap** → verify **`113 Curated Dev`** icons render cleanly and stay labeled **`PLANNED`**.
6. Open `ASTRA AI` → attach **multiple files** (e.g., PNG + `.py`) → verify thumbnail chip, text chip, and removal; verify consent modal lists exact files + bytes before any upload.
