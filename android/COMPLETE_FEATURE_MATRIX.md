# Astra Codex v1.0.0-offline — Complete Feature Matrix

Status legend:
- **Verified (Host/Chromium)**: Verified automatically via Node/WASM/JUnit tests and/or headless Chromium E2E on Linux VM. *(Does NOT substitute for physical Android device testing.)*
- **Blocked (Device Needed)**: Code implemented and compiled for API 36, but cannot be executed in this VM because `/dev/kvm`, `emulator`, and attached ADB devices are absent.
- **Partially Implemented**: Subset shipped honestly; limitations documented.
- **Pending / Not Bundled**: Intentionally excluded (not faked).

## Core Android Shell & Branding
| Feature | Status | Evidence / Notes |
| --- | --- | --- |
| App name `Astra Codex` (no `Preview` suffix) | Verified (Build) | `aapt2 dump badging` -> `application-label:'Astra Codex'` |
| Blue-star cyan-orbit adaptive launcher icon (`#DAEFFC` full bleed) | Verified (Build & Asset Sheet) | `mipmap-*/ic_launcher*`, `mipmap-anydpi-v26/*`, `launcher_icon_verification.png`; Moto launcher check **Blocked (Device Needed)** |
| `applicationId` `io.technovalabsx.astracodex.preview` | Verified (Build) | Preserved unchanged; owner decision required before Play publication |
| `compileSdk 36` / `targetSdk 36` / `minSdk 26` | Verified (Build) | Gradle + `aapt2 dump badging` confirm API 36 |
| Zero `INTERNET` permission | Verified (Build) | `aapt2 dump badging` lists zero `uses-permission` entries |
| API 35/36 Edge-to-Edge `WindowInsets` | Verified (Compile) / Blocked (Device) | `FrameLayout` listener in `MainActivity.java`; visual cutout/IME check requires Android device |
| 16 KB page-size compatibility | Verified (Build) | Zero native `.so` libraries in APK/AAB |
| Cold launch, rotation, TalkBack, soft keyboard | Blocked (Device Needed) | No emulator/device in VM |
| SAF Open/Create/Folder/Persist/Rename/Delete | Verified (Compile + JUnit) / Blocked (Device) | `PathValidatorTest` (`5/5`) + `persistUriGrant` + revoked-grant message; real DocumentProvider requires phone |
| Release signing & Play App Signing | Blocked (Owner Key Needed) | Only VM debug key exists; release APK & AAB are unsigned |

## Language Runtimes & Authoring Workflows
| Language / Workflow | Mode | Version / Engine | Status | Honest Limitations |
| --- | --- | --- | --- | --- |
| Python (`.py`) | Interpreted (offline WASM) | MicroPython v1.24.1 | Verified (Host/Chromium) | Includes pure-Python `statistics` & `csv` subsets + `stdin` line queue. **NOT full CPython 3.12.** |
| TypeScript (`.ts`, `.tsx`) | Compiled + executed | Official TypeScript `5.8.3` (`tsc`, Apache-2.0) + JS Sandbox | Verified (Host/Chromium) | Transpiles & reports diagnostics (`TSxxxx`) per file; no multi-file npm `node_modules` resolution |
| JavaScript (`.js`, `.mjs`) | Executed (sandboxed) | Isolated `<iframe sandbox="allow-scripts">` | Verified (Host/Chromium) | Console capture & 5 s timeout; no DOM/Android bridge |
| SQL (`.sql`) | Database engine | SQLite 3 (`sql.js v1.13.0` WASM) | Verified (Host/Chromium) | Persistent DB toggle, Reset DB, tables, CSV/JSON export; in-memory (no disk `.db` import yet) |
| HTML (`.html`, `.htm`) | Preview (not compiler) | Local multi-file bundler + sandboxed iframe | Verified (Host/Chromium) | Inlines sibling CSS & optional JS; responsive viewports + auto-refresh |
| CSS (`.css`) | Preview (not compiler) | Bundled into sibling HTML preview | Verified (Host/Chromium) | Not an executable runtime |
| SVG / Markdown / JSON / CSV / TSV | Preview / Data table | Safe DOM parser (`preview.mjs`) | Verified (Host/Chromium) | No inline HTML injection |
| C / C++ | Editor + static diagnostics | None | Pending / Not Bundled | No native compiler toolchain bundled |
| Java / Kotlin | Editor + static diagnostics | None | Pending / Not Bundled | No on-device JDK / kotlinc bundled |
| R / Rust / Go | Editor + static diagnostics | None | Pending / Not Bundled | No runtime/compiler bundled |

## Python AI / Data Science Libraries
| Library / Feature | Status | Notes |
| --- | --- | --- |
| `math`, `json`, `re`, `collections`, `random`, `hashlib`, `binascii`, `struct`, `io`, `time`, `os` | Verified (MicroPython) | Bundled in MicroPython v1.24.1 |
| `statistics` (`mean`, `median`, `mode`, `variance`, `pvariance`, `stdev`, `pstdev`) | Verified (Host/Chromium) | Bundled pure-Python subset in `/astra_lib/statistics.py` |
| `csv` (`reader`, `DictReader`, `writer`, `DictWriter`) | Verified (Host/Chromium) | Bundled pure-Python subset in `/astra_lib/csv.py` |
| `pip`, `NumPy`, `pandas`, `matplotlib`, `seaborn`, `SciPy`, `scikit-learn`, Jupyter `.ipynb` | Pending / Not Bundled | Chaquopy 16.0.0 POM returned HTTP 404 during probe; cannot be faked |

## IDE Features & Developer Tools
| Feature | Status | Evidence / Notes |
| --- | --- | --- |
| Welcome, Start, Recent, Charcoal desktop UI | Verified (Chromium) | `v2_welcome_915x412.png`, `v2_portrait_390x844.png` |
| Tabs, dirty markers, auto-save, undo/redo | Verified (Chromium) | Preserved in `localStorage` |
| Split View (Diff vs Baseline + Workspace File picker) | Verified (Chromium) | Verified switching `#split-mode` to `README.md` |
| Syntax highlight, line numbers, diagnostic gutter | Verified (Chromium) | `.has-err` / `.has-warn` synced with diagnostics + TS errors |
| Format Document, Toggle Comment (`Ctrl+/`), Duplicate/Move/Delete Line, Go to Definition (`F12`) | Verified (Host/Chromium) | Tested in `ide.test.mjs` and `verify_ide_v2.py` |
| Outline symbols panel | Verified (Chromium) | Visible in `v2_typescript_run.png` & `v2_sql_run.png` |
| Find/Replace & Workspace Search | Verified (Host/Chromium) | Regex + case-sensitive options |
| Mobile quick-keybar (portrait) | Verified (Chromium) | Visible in `v2_portrait_390x844.png`; IME check Blocked (Device) |
| Offline Toolkit (26 utilities) | Verified (Host) | `27/27` tests in `toolkit.test.mjs` |
| Workspace Lab (7 tabs + ZIP export) | Verified (Host/Chromium) | `v2_lab.png`, `lab-core.test.mjs`, ZIP PK headers verified in `ide.test.mjs` |
| Extensions catalog + live enable/disable gating | Verified (Chromium) | Verified disabling `TypeScript Compiler` blocks `hello.ts` run |
| Local Git (`isomorphic-git` stage/commit/history) | Verified (Chromium) | Full commit history cards rendered |
| Terminal / Workspace Console | Partially Implemented | Local console commands (`help`, `ls`, `mkdir`, `touch`, `rm`, `run`, `python`, `tsc`, `sql`, `zip`, `git status`); **NOT** an OS Linux PTY shell |
| Package Manager | Pending / Not Bundled | Offline bundled runtime catalog only; no fake downloads |
| AI Chat Panel (Ask / Agent) | Honest Offline Stub | Displays `Not connected`; zero network traffic |
| GitHub Remote Sync / OAuth | Pending / Not Bundled | Requires approved `INTERNET` permission & OAuth flow |
