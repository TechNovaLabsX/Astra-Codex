# Astra Codex Extension Registry — 150 Verified Opt-In Modules (v1.5.0-rc1)

Version: **v1.4.0-ide** (`versionCode 7`)

All 100 modules are Astra-native offline catalog entries (not official external marketplace extensions). **Fresh installs start at `AVAILABLE 100` / `INSTALLED 0`** via `LS_EXT100_V2` (built-in MicroPython, TypeScript 5.8.3, SQLite 3, JS Sandbox, Live Preview, and Local Git stay ready out of the box unless explicitly installed and then disabled). Selecting any row opens a **real center editor tab (`__ext__:<id>`)** without installing, displaying colored Devicon language icons (where mapped) or bundled `design/icons/svg/*.svg`, `DETAILS`/`CHANGELOG`/`DEPENDENCIES` tabs, Install/Uninstall/Disable/Enable/Run/Settings controls, declared permissions, and honest availability status (`ready`, `diagnostic-only`, `requires-package`, `requires-ai`). Every module's `run(ctx)` handler is individually tested in `astra-studio.test.mjs` (`EXT #01`–`EXT #100`, `159/159` total Node tests passing).

| # | ID | Name | Category | Icon | Availability | Permissions | Individual Test |
|---:|---|---|---|---|---|---|---|
| 01 | `astra.01.py-lang` | Python Language Tools | Language Support | `python.svg` | `ready` | editor:read | PASS (`EXT #01`) |
| 02 | `astra.02.js-lang` | JavaScript Language Tools | Language Support | `javascript.svg` | `ready` | editor:read | PASS (`EXT #02`) |
| 03 | `astra.03.ts-lang` | TypeScript Language Tools | Language Support | `typescript.svg` | `ready` | editor:read | PASS (`EXT #03`) |
| 04 | `astra.04.html-lang` | HTML Language Tools | Language Support | `html.svg` | `ready` | editor:read | PASS (`EXT #04`) |
| 05 | `astra.05.css-lang` | CSS Language Tools | Language Support | `css.svg` | `ready` | editor:read | PASS (`EXT #05`) |
| 06 | `astra.06.sql-lang` | SQL Language Tools | Language Support | `sql.svg` | `ready` | editor:read | PASS (`EXT #06`) |
| 07 | `astra.07.json-lang` | JSON Language Tools | Language Support | `json.svg` | `ready` | editor:read | PASS (`EXT #07`) |
| 08 | `astra.08.md-lang` | Markdown Language Tools | Language Support | `markdown.svg` | `ready` | editor:read | PASS (`EXT #08`) |
| 09 | `astra.09.java-lang` | Java Language Tools | Language Support | `java.svg` | `diagnostic-only` | editor:read | PASS (`EXT #09`) |
| 10 | `astra.10.cpp-lang` | C/C++ Language Tools | Language Support | `cpp.svg` | `diagnostic-only` | editor:read | PASS (`EXT #10`) |
| 11 | `astra.11.auto-brackets` | Auto Close Brackets | Editor Productivity | `code.svg` | `ready` | editor:read | PASS (`EXT #11`) |
| 12 | `astra.12.auto-quotes` | Auto Close Quotes | Editor Productivity | `code.svg` | `ready` | editor:read | PASS (`EXT #12`) |
| 13 | `astra.13.pair-color` | Bracket Pair Colorizer | Editor Productivity | `sparkles.svg` | `ready` | editor:read | PASS (`EXT #13`) |
| 14 | `astra.14.auto-indent` | Auto Indent | Editor Productivity | `format.svg` | `ready` | editor:read | PASS (`EXT #14`) |
| 15 | `astra.15.trim-ws` | Trailing Whitespace Cleaner | Editor Productivity | `clear.svg` | `ready` | editor:write | PASS (`EXT #15`) |
| 16 | `astra.16.sort-lines` | Sort Lines | Editor Productivity | `sort.svg` | `ready` | editor:write | PASS (`EXT #16`) |
| 17 | `astra.17.dup-line` | Duplicate Line | Editor Productivity | `copy.svg` | `ready` | editor:write | PASS (`EXT #17`) |
| 18 | `astra.18.move-line` | Move Line | Editor Productivity | `sort.svg` | `ready` | editor:write | PASS (`EXT #18`) |
| 19 | `astra.19.toggle-comment` | Toggle Comment | Editor Productivity | `code-review.svg` | `ready` | editor:write | PASS (`EXT #19`) |
| 20 | `astra.20.case-convert` | Text Case Converter | Editor Productivity | `refactor.svg` | `ready` | editor:write | PASS (`EXT #20`) |
| 21 | `astra.21.goto-line` | Go to Line | Navigation & Workspace | `forward.svg` | `ready` | editor:read | PASS (`EXT #21`) |
| 22 | `astra.22.goto-def` | Go to Definition | Navigation & Workspace | `link.svg` | `ready` | editor:read | PASS (`EXT #22`) |
| 23 | `astra.23.symbol-outline` | Symbol Outline | Navigation & Workspace | `explorer.svg` | `ready` | editor:read | PASS (`EXT #23`) |
| 24 | `astra.24.quick-open` | File Quick Open | Navigation & Workspace | `command-palette.svg` | `ready` | editor:read | PASS (`EXT #24`) |
| 25 | `astra.25.ws-search` | Workspace Search | Navigation & Workspace | `search.svg` | `ready` | editor:read | PASS (`EXT #25`) |
| 26 | `astra.26.bookmarks` | Bookmarks | Navigation & Workspace | `bookmark.svg` | `ready` | editor:read | PASS (`EXT #26`) |
| 27 | `astra.27.recents` | Recent Projects | Navigation & Workspace | `history.svg` | `ready` | editor:read | PASS (`EXT #27`) |
| 28 | `astra.28.breadcrumbs` | Breadcrumbs | Navigation & Workspace | `folder.svg` | `ready` | editor:read | PASS (`EXT #28`) |
| 29 | `astra.29.checkpoints` | Workspace Checkpoints | Navigation & Workspace | `restore.svg` | `ready` | editor:read | PASS (`EXT #29`) |
| 30 | `astra.30.file-compare` | File Compare | Navigation & Workspace | `diff.svg` | `ready` | editor:read | PASS (`EXT #30`) |
| 31 | `astra.31.py-syntax` | Python Syntax Checker | Diagnostics & Formatting | `python.svg` | `ready` | editor:read | PASS (`EXT #31`) |
| 32 | `astra.32.js-syntax` | JavaScript Syntax Checker | Diagnostics & Formatting | `javascript.svg` | `ready` | editor:read | PASS (`EXT #32`) |
| 33 | `astra.33.ts-diag` | TypeScript Diagnostics | Diagnostics & Formatting | `typescript.svg` | `ready` | editor:read | PASS (`EXT #33`) |
| 34 | `astra.34.html-valid` | HTML Tag Validator | Diagnostics & Formatting | `html.svg` | `ready` | editor:read | PASS (`EXT #34`) |
| 35 | `astra.35.css-check` | CSS Syntax Checker | Diagnostics & Formatting | `css.svg` | `ready` | editor:read | PASS (`EXT #35`) |
| 36 | `astra.36.json-valid` | JSON Validator | Diagnostics & Formatting | `json.svg` | `ready` | editor:read | PASS (`EXT #36`) |
| 37 | `astra.37.json-fmt` | JSON Formatter | Diagnostics & Formatting | `format.svg` | `ready` | editor:write | PASS (`EXT #37`) |
| 38 | `astra.38.md-lint` | Markdown Lint | Diagnostics & Formatting | `markdown.svg` | `ready` | editor:read | PASS (`EXT #38`) |
| 39 | `astra.39.sql-diag` | SQL Syntax Diagnostics | Diagnostics & Formatting | `sql.svg` | `ready` | editor:read | PASS (`EXT #39`) |
| 40 | `astra.40.indent-inspect` | Indentation Inspector | Diagnostics & Formatting | `warning.svg` | `ready` | editor:read | PASS (`EXT #40`) |
| 41 | `astra.41.snip-py-basics` | Python Basics Snippets | Student Snippets | `python.svg` | `ready` | editor:write | PASS (`EXT #41`) |
| 42 | `astra.42.snip-py-coll` | Python List & Dict Snippets | Student Snippets | `python.svg` | `ready` | editor:write | PASS (`EXT #42`) |
| 43 | `astra.43.snip-py-fn` | Python Functions Snippets | Student Snippets | `python.svg` | `ready` | editor:write | PASS (`EXT #43`) |
| 44 | `astra.44.snip-py-csv` | Python CSV Snippets | Student Snippets | `database.svg` | `ready` | editor:write | PASS (`EXT #44`) |
| 45 | `astra.45.snip-stats` | Statistics Snippets | Student Snippets | `test.svg` | `ready` | editor:write | PASS (`EXT #45`) |
| 46 | `astra.46.snip-numpy-pandas` | NumPy/Pandas Snippets | Student Snippets | `warning.svg` | `requires-package` | editor:write | PASS (`EXT #46`) |
| 47 | `astra.47.snip-js` | JavaScript Snippets | Student Snippets | `javascript.svg` | `ready` | editor:write | PASS (`EXT #47`) |
| 48 | `astra.48.snip-html` | HTML Starter Snippets | Student Snippets | `html.svg` | `ready` | editor:write | PASS (`EXT #48`) |
| 49 | `astra.49.snip-css` | CSS Layout Snippets | Student Snippets | `css.svg` | `ready` | editor:write | PASS (`EXT #49`) |
| 50 | `astra.50.snip-sql` | SQL Query Snippets | Student Snippets | `sql.svg` | `ready` | editor:write | PASS (`EXT #50`) |
| 51 | `astra.51.live-html` | Live HTML Preview | Preview & Data | `preview.svg` | `ready` | editor:read | PASS (`EXT #51`) |
| 52 | `astra.52.resp-preview` | Responsive Device Preview | Preview & Data | `split-view.svg` | `ready` | editor:read | PASS (`EXT #52`) |
| 53 | `astra.53.css-preview` | CSS Preview | Preview & Data | `css.svg` | `ready` | editor:read | PASS (`EXT #53`) |
| 54 | `astra.54.md-preview` | Markdown Preview | Preview & Data | `markdown.svg` | `ready` | editor:read | PASS (`EXT #54`) |
| 55 | `astra.55.json-viewer` | JSON Tree Viewer | Preview & Data | `json.svg` | `ready` | editor:read | PASS (`EXT #55`) |
| 56 | `astra.56.csv-viewer` | CSV Table Viewer | Preview & Data | `database.svg` | `ready` | editor:read | PASS (`EXT #56`) |
| 57 | `astra.57.sql-explorer` | SQLite Table Explorer | Preview & Data | `sql.svg` | `ready` | editor:read | PASS (`EXT #57`) |
| 58 | `astra.58.csv-export` | CSV Export | Preview & Data | `download.svg` | `ready` | storage:saf | PASS (`EXT #58`) |
| 59 | `astra.59.json-export` | JSON Export | Preview & Data | `download.svg` | `ready` | storage:saf | PASS (`EXT #59`) |
| 60 | `astra.60.image-viewer` | Plot/Image Output Viewer | Preview & Data | `image.svg` | `diagnostic-only` | editor:read | PASS (`EXT #60`) |
| 61 | `astra.61.base64-tool` | Base64 Encoder/Decoder | Developer Tools | `lock.svg` | `ready` | editor:read | PASS (`EXT #61`) |
| 62 | `astra.62.url-tool` | URL Encoder/Decoder | Developer Tools | `link.svg` | `ready` | editor:read | PASS (`EXT #62`) |
| 63 | `astra.63.json-escape` | JSON String Escape | Developer Tools | `code.svg` | `ready` | editor:read | PASS (`EXT #63`) |
| 64 | `astra.64.hash-calc` | Hash Calculator | Developer Tools | `security.svg` | `ready` | editor:read | PASS (`EXT #64`) |
| 65 | `astra.65.uuid-gen` | UUID Generator | Developer Tools | `key.svg` | `ready` | editor:read | PASS (`EXT #65`) |
| 66 | `astra.66.ts-convert` | Timestamp Converter | Developer Tools | `history.svg` | `ready` | editor:read | PASS (`EXT #66`) |
| 67 | `astra.67.unit-convert` | Unit Converter | Developer Tools | `build.svg` | `ready` | editor:read | PASS (`EXT #67`) |
| 68 | `astra.68.regex-tester` | Regex Tester | Developer Tools | `search.svg` | `ready` | editor:read | PASS (`EXT #68`) |
| 69 | `astra.69.color-picker` | Color Picker | Developer Tools | `theme.svg` | `ready` | editor:read | PASS (`EXT #69`) |
| 70 | `astra.70.color-convert` | Color Format Converter | Developer Tools | `theme.svg` | `ready` | editor:read | PASS (`EXT #70`) |
| 71 | `astra.71.zip-export` | Workspace ZIP Export | Project & Git | `archive.svg` | `ready` | storage:saf | PASS (`EXT #71`) |
| 72 | `astra.72.zip-import` | Safe ZIP Import | Project & Git | `upload.svg` | `ready` | storage:saf | PASS (`EXT #72`) |
| 73 | `astra.73.project-tree` | Project Tree View | Project & Git | `explorer.svg` | `ready` | editor:read | PASS (`EXT #73`) |
| 74 | `astra.74.git-status` | Local Git Status | Project & Git | `source-control.svg` | `ready` | editor:read | PASS (`EXT #74`) |
| 75 | `astra.75.git-diff` | Local Git Diff | Project & Git | `diff.svg` | `ready` | editor:read | PASS (`EXT #75`) |
| 76 | `astra.76.git-commit` | Local Git Commit | Project & Git | `commit.svg` | `ready` | editor:read | PASS (`EXT #76`) |
| 77 | `astra.77.git-history` | Git History | Project & Git | `history.svg` | `ready` | editor:read | PASS (`EXT #77`) |
| 78 | `astra.78.gitignore-tpl` | Git Ignore Editor | Project & Git | `gitignore.svg` | `ready` | workspace:write | PASS (`EXT #78`) |
| 79 | `astra.79.readme-tpl` | README Template | Project & Git | `file.svg` | `ready` | workspace:write | PASS (`EXT #79`) |
| 80 | `astra.80.license-tpl` | License Template | Project & Git | `info.svg` | `ready` | workspace:write | PASS (`EXT #80`) |
| 81 | `astra.81.compact-ui` | Compact UI Preset | UI & Accessibility | `minimize.svg` | `ready` | editor:read | PASS (`EXT #81`) |
| 82 | `astra.82.dark-theme` | Default Astra Dark Theme | UI & Accessibility | `theme.svg` | `ready` | editor:read | PASS (`EXT #82`) |
| 83 | `astra.83.high-contrast` | High Contrast Theme | UI & Accessibility | `theme.svg` | `ready` | editor:read | PASS (`EXT #83`) |
| 84 | `astra.84.file-icons` | File Type Icon Pack | UI & Accessibility | `file.svg` | `ready` | editor:read | PASS (`EXT #84`) |
| 85 | `astra.85.lang-icons` | Language Icon Pack | UI & Accessibility | `extensions.svg` | `ready` | editor:read | PASS (`EXT #85`) |
| 86 | `astra.86.font-ctrl` | Font Size Controller | UI & Accessibility | `settings.svg` | `ready` | editor:read | PASS (`EXT #86`) |
| 87 | `astra.87.wrap-ctrl` | Line Wrap Controller | UI & Accessibility | `panel.svg` | `ready` | editor:read | PASS (`EXT #87`) |
| 88 | `astra.88.tab-ctrl` | Tab Size Controller | UI & Accessibility | `format.svg` | `ready` | editor:read | PASS (`EXT #88`) |
| 89 | `astra.89.focus-mode` | Focus Mode | UI & Accessibility | `maximize.svg` | `ready` | editor:read | PASS (`EXT #89`) |
| 90 | `astra.90.kb-ref` | Keyboard Shortcuts Reference | UI & Accessibility | `keyboard.svg` | `ready` | editor:read | PASS (`EXT #90`) |
| 91 | `astra.91.code-runner` | Code Runner | Workflow & AI | `run.svg` | `ready` | editor:read | PASS (`EXT #91`) |
| 92 | `astra.92.exec-history` | Execution Session History | Workflow & AI | `logs.svg` | `ready` | editor:read | PASS (`EXT #92`) |
| 93 | `astra.93.out-search` | Output Search | Workflow & AI | `filter.svg` | `ready` | editor:read | PASS (`EXT #93`) |
| 94 | `astra.94.out-export` | Output Export | Workflow & AI | `download.svg` | `ready` | storage:saf | PASS (`EXT #94`) |
| 95 | `astra.95.stdin-panel` | Stdin Input Panel | Workflow & AI | `terminal.svg` | `ready` | editor:read | PASS (`EXT #95`) |
| 96 | `astra.96.scratchpad` | Scratchpad | Workflow & AI | `new-file.svg` | `ready` | editor:read | PASS (`EXT #96`) |
| 97 | `astra.97.learn-ref` | Learning Reference | Workflow & AI | `help.svg` | `ready` | editor:read | PASS (`EXT #97`) |
| 98 | `astra.98.ai-ask` | AI Ask Connector | Workflow & AI | `ai-assistant.svg` | `requires-ai` | network:user-ai, editor:read | PASS (`EXT #98`) |
| 99 | `astra.99.ai-diff` | AI Diff Review | Workflow & AI | `code-review.svg` | `requires-ai` | editor:read, editor:write | PASS (`EXT #99`) |
| 100 | `astra.100.ai-agent` | AI Agent Connector | Workflow & AI | `ai-agent.svg` | `requires-ai` | network:user-ai, editor:write | PASS (`EXT #100`) |
| 101 | `astra.101.kotlin` | Kotlin Language Navigator | Language | `101-kotlin.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 102 | `astra.102.rust` | Rust Module Explorer | Language | `102-rust.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 103 | `astra.103.go` | Go Package Navigator | Language | `103-go.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 104 | `astra.104.swift` | Swift Syntax Assistant | Language | `104-swift.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 105 | `astra.105.dart` | Dart Widget Explorer | Language | `105-dart.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 106 | `astra.106.r` | R Data Script Assistant | Language | `106-r.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 107 | `astra.107.php` | PHP Template Inspector | Language | `107-php.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 108 | `astra.108.ruby` | Ruby Method Index | Language | `108-ruby.svg` | `diagnostic-only` | editor:read | PASS (`v15-production.test.mjs`) |
| 109 | `astra.109.yaml` | YAML Configuration Validator | Data | `109-yaml.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 110 | `astra.110.xml` | XML Structure Inspector | Data | `110-xml.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 111 | `astra.111.toml` | TOML Config Reader | Data | `111-toml.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 112 | `astra.112.ini` | INI Settings Viewer | Data | `112-ini.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 113 | `astra.113.csv` | CSV Column Profiler | Data | `113-csv.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 114 | `astra.114.tsv` | TSV Grid Inspector | Data | `114-tsv.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 115 | `astra.115.json-schema` | JSON Schema Lite | Data | `115-json-schema.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 116 | `astra.116.distribution` | Data Distribution Summary | Student | `116-distribution.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 117 | `astra.117.probability` | Probability Practice Builder | Student | `117-probability.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 118 | `astra.118.confusion` | Confusion Matrix Calculator | Student | `118-confusion.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 119 | `astra.119.regression` | Regression Sandbox | Student | `119-regression.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 120 | `astra.120.algorithm` | Algorithm Trace Tutor | Student | `120-algorithm.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 121 | `astra.121.pattern` | Python Pattern Lab | Student | `121-pattern.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 122 | `astra.122.sql-practice` | SQL Query Practice Deck | Student | `122-sql-practice.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 123 | `astra.123.accessibility` | HTML Accessibility Checker | Quality | `123-accessibility.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 124 | `astra.124.contrast` | CSS Contrast Meter | Quality | `124-contrast.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 125 | `astra.125.duplicate-lines` | Duplicate Line Detector | Quality | `125-duplicate-lines.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 126 | `astra.126.dead-links` | Dead Link Scanner | Quality | `126-dead-links.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 127 | `astra.127.whitespace-diff` | Whitespace Diff Inspector | Quality | `127-whitespace-diff.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 128 | `astra.128.todo-board` | TODO Board | Workspace | `128-todo-board.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 129 | `astra.129.size-analyzer` | Workspace Size Analyzer | Workspace | `129-size-analyzer.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 130 | `astra.130.batch-name` | File Name Batch Planner | Workspace | `130-batch-name.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 131 | `astra.131.recovery-browser` | Recovery Snapshot Browser | Workspace | `131-recovery-browser.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 132 | `astra.132.dependency-notes` | Project Dependency Notes | Workspace | `132-dependency-notes.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 133 | `astra.133.reference-graph` | Local Reference Graph | Workspace | `133-reference-graph.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 134 | `astra.134.task-checklist` | Task Checklist | Workspace | `134-task-checklist.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 135 | `astra.135.study-timer` | Study Timer | Student | `135-study-timer.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 136 | `astra.136.cell-export` | Notebook Cell Exporter | Student | `136-cell-export.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 137 | `astra.137.table-builder` | Markdown Table Builder | Student | `137-table-builder.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 138 | `astra.138.flashcards` | Flashcard Maker | Student | `138-flashcards.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 139 | `astra.139.error-cards` | Error Explanation Cards | Student | `139-error-cards.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 140 | `astra.140.reading-mode` | Code Reading Mode | Accessibility | `140-reading-mode.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 141 | `astra.141.label-audit` | Screen Reader Labels Audit | Accessibility | `141-label-audit.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 142 | `astra.142.shortcut-trainer` | Keyboard Shortcut Trainer | Student | `142-shortcut-trainer.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 143 | `astra.143.commit-coach` | Git Commit Message Coach | Git | `143-commit-coach.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 144 | `astra.144.conflict-view` | Git Conflict Marker Viewer | Git | `144-conflict-view.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 145 | `astra.145.license-inventory` | License Inventory | Quality | `145-license-inventory.svg` | `ready` | workspace:read | PASS (`v15-production.test.mjs`) |
| 146 | `astra.146.checksum-manifest` | Checksum Manifest Builder | Quality | `146-checksum-manifest.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 147 | `astra.147.run-profile` | Run Configuration Profiles | Runtime | `147-run-profile.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 148 | `astra.148.runtime-inspector` | Runtime Capability Inspector | Runtime | `148-runtime-inspector.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 149 | `astra.149.notification-history` | Notification History | Workflow | `149-notification-history.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
| 150 | `astra.150.lesson-manager` | Offline Lesson Pack Manager | Student | `150-lesson-manager.svg` | `ready` | editor:read | PASS (`v15-production.test.mjs`) |
