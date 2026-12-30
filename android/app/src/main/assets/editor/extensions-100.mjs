import { detectLanguage, handleAutoIndent, handleBracketPair, tokenizeLine, getCompletions } from './ide-state.mjs';
import { diagnose } from './diagnostics.mjs';
import {
  toggleLineComment, duplicateCurrentLine, moveSelectedLines, formatDocument,
  extractSymbols, findDefinition, rowsToCsv, rowsToJson, buildZipBytes,
  sortLines, trimTrailingSpaces, convertTextCase, convertColor, convertUnit,
  convertTimestamp, generateUuid, testRegex
} from './editor-tools.mjs';
import { detectPreviewKind, parseMarkdownBlocks, summarizeJson, parseDelimited } from './preview.mjs';
import { useTool } from './toolkit.mjs';
import { previewDifference } from './lab-core.mjs';

const mk = (num, slug, name, category, icon, desc, {
  permissions = ['editor:read'],
  activationEvents = ['onCommand'],
  availability = 'ready',
  command = '',
  defaultEnabled = true,
  settingKey = '',
  run = null,
} = {}) => ({
  num,
  id: `astra.${String(num).padStart(2, '0')}.${slug}`,
  name,
  category,
  version: '1.0.0',
  publisher: 'Astra Codex',
  icon,
  desc,
  permissions,
  activationEvents,
  availability, // 'ready' | 'diagnostic-only' | 'requires-package' | 'requires-ai'
  command,
  settingKey,
  defaultInstalled: false,
  defaultEnabled: false,
  run: run || (async (ctx) => ({ ok: true, kind: 'command', value: ctx?.exec ? (ctx.exec(command), `Ran ${name}`) : name })),
});

const snippetAction = (label, code) => async () => ({ ok: true, kind: 'snippet', label, value: code });
const toolAction = (toolId) => async (ctx) => {
  const r = await useTool(toolId, ctx?.text || '');
  return { ok: true, kind: r.kind || 'info', value: r.value, name: r.name };
};

export const EXTENSION_CATEGORIES = [
  'All',
  'Language Support',
  'Editor Productivity',
  'Navigation & Workspace',
  'Diagnostics & Formatting',
  'Student Snippets',
  'Preview & Data',
  'Developer Tools',
  'Project & Git',
  'UI & Accessibility',
  'Workflow & AI',
];

export const EXTENSIONS_100 = [
  // --- 01-10: Language Support ---
  mk(1, 'py-lang', 'Python Language Tools', 'Language Support', 'python', 'Python syntax highlighting, auto-indent, completions & MicroPython v1.24.1 runner link.', {
    activationEvents: ['onLanguage:py'], command: 'run-file',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify({ lang: detectLanguage('a.py'), tokens: tokenizeLine('def f(x): # py', 'py').length, completions: getCompletions('def calc():\n cal', 16, 'py').items.slice(0, 5) }) }),
  }),
  mk(2, 'js-lang', 'JavaScript Language Tools', 'Language Support', 'javascript', 'JS/MJS syntax tokens, completions & isolated iframe sandbox execution.', {
    activationEvents: ['onLanguage:js'], command: 'run-file',
    run: async () => ({ ok: true, kind: 'info', value: JSON.stringify({ lang: detectLanguage('a.js'), tokens: tokenizeLine('const x = 1;', 'js').length }) }),
  }),
  mk(3, 'ts-lang', 'TypeScript Language Tools', 'Language Support', 'typescript', 'Official Apache-2.0 TypeScript 5.8.3 compiler, diagnostics & sandbox runner.', {
    activationEvents: ['onLanguage:ts'], command: 'run-file',
    run: async () => ({ ok: true, kind: 'info', value: JSON.stringify({ lang: detectLanguage('a.ts'), compiler: 'tsc 5.8.3', tokens: tokenizeLine('interface A { id: number }', 'ts').length }) }),
  }),
  mk(4, 'html-lang', 'HTML Language Tools', 'Language Support', 'html', 'HTML tag tokens, completions & local multi-file preview bundling.', {
    activationEvents: ['onLanguage:html'], command: 'preview',
    run: async () => ({ ok: true, kind: 'info', value: JSON.stringify({ lang: detectLanguage('a.html'), kind: detectPreviewKind('a.html') }) }),
  }),
  mk(5, 'css-lang', 'CSS Language Tools', 'Language Support', 'css', 'CSS property/color tokens, completions & formatter.', {
    activationEvents: ['onLanguage:css'], command: 'format-doc',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: formatDocument('style.css', ctx?.text || 'body{color:#fff}', 2) }),
  }),
  mk(6, 'sql-lang', 'SQL Language Tools', 'Language Support', 'sql', 'SQL keyword highlighting, formatter & SQLite 3 (sql.js) query runner.', {
    activationEvents: ['onLanguage:sql'], command: 'run-file',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: formatDocument('q.sql', ctx?.text || 'select * from t', 2) }),
  }),
  mk(7, 'json-lang', 'JSON Language Tools', 'Language Support', 'json', 'JSON highlighting, validation & pretty/minify formatter.', {
    activationEvents: ['onLanguage:json'], command: 'format-doc',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: formatDocument('a.json', ctx?.text || '{"ok":true}', 2) }),
  }),
  mk(8, 'md-lang', 'Markdown Language Tools', 'Language Support', 'markdown', 'Markdown heading/code tokens & safe DOM preview.', {
    activationEvents: ['onLanguage:md'], command: 'preview',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${parseMarkdownBlocks(ctx?.text || '# Hi').length} block(s)` }),
  }),
  mk(9, 'java-lang', 'Java Language Tools', 'Language Support', 'java', 'Java editor highlighting, symbols & static delimiter checks (no on-device JDK).', {
    activationEvents: ['onLanguage:java'], availability: 'diagnostic-only',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${detectLanguage('App.java')} · ${extractSymbols(ctx?.text || 'class App {}').length} symbol(s) · editor/diagnostics only` }),
  }),
  mk(10, 'cpp-lang', 'C/C++ Language Tools', 'Language Support', 'cpp', 'C/C++ editor highlighting & static diagnostics (no on-device native compiler).', {
    activationEvents: ['onLanguage:cpp'], availability: 'diagnostic-only',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${detectLanguage('main.cpp')} · ${diagnose('main.cpp', ctx?.text || 'int main(){}').counts.error} error(s) · editor/diagnostics only` }),
  }),

  // --- 11-20: Editor Productivity ---
  mk(11, 'auto-brackets', 'Auto Close Brackets', 'Editor Productivity', 'code', 'Automatically closes (), [] and {} and skips matching closing delimiters.', {
    settingKey: 'brackets',
    run: async () => ({ ok: true, kind: 'info', value: handleBracketPair('fn', 2, 2, '(').text }),
  }),
  mk(12, 'auto-quotes', 'Auto Close Quotes', 'Editor Productivity', 'code', 'Auto-pairs quotes and wraps selected text while avoiding apostrophes.', {
    settingKey: 'brackets',
    run: async () => ({ ok: true, kind: 'info', value: handleBracketPair('hi', 0, 2, '"').text }),
  }),
  mk(13, 'pair-color', 'Bracket Pair Colorizer', 'Editor Productivity', 'sparkles', 'Highlights nested (), [], and {} depth hints in the gutter/status diagnostics.', {
    run: async (ctx) => {
      const s = ctx?.text || '(([]))';
      let depth = 0, max = 0;
      for (const ch of s) { if ('([{'.includes(ch)) { depth++; max = Math.max(max, depth); } else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1); }
      return { ok: true, kind: 'info', value: `Max nesting depth: ${max}, unclosed: ${depth}` };
    },
  }),
  mk(14, 'auto-indent', 'Auto Indent', 'Editor Productivity', 'format', 'Smart newline indentation after Python colons and opening braces.', {
    run: async () => ({ ok: true, kind: 'info', value: handleAutoIndent('def f():', 8, 8, '    ').text }),
  }),
  mk(15, 'trim-ws', 'Trailing Whitespace Cleaner', 'Editor Productivity', 'clear', 'Strips trailing spaces and tabs across every line.', {
    permissions: ['editor:write'],
    run: async (ctx) => ({ ok: true, kind: 'edit', value: trimTrailingSpaces(ctx?.text || 'a   \nb\t') }),
  }),
  mk(16, 'sort-lines', 'Sort Lines', 'Editor Productivity', 'sort', 'Sorts lines alphabetically (undoable).', {
    permissions: ['editor:write'], command: 'sort-lines',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: sortLines(ctx?.text || 'b\na') }),
  }),
  mk(17, 'dup-line', 'Duplicate Line', 'Editor Productivity', 'copy', 'Duplicates current line or selection (Alt+Shift+D).', {
    permissions: ['editor:write'], command: 'dup-line',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: duplicateCurrentLine(ctx?.text || 'line', 0, 0).text }),
  }),
  mk(18, 'move-line', 'Move Line', 'Editor Productivity', 'sort', 'Moves selected line(s) up or down (Alt+ArrowUp / Alt+ArrowDown).', {
    permissions: ['editor:write'], command: 'move-line-up',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: moveSelectedLines(ctx?.text || 'a\nb', 2, 2, -1).text }),
  }),
  mk(19, 'toggle-comment', 'Toggle Comment', 'Editor Productivity', 'code-review', 'Toggles language-aware line comments (Ctrl+/).', {
    permissions: ['editor:write'], command: 'toggle-comment',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: toggleLineComment(ctx?.text || 'x = 1', 0, 0, ctx?.name || 'a.py').text }),
  }),
  mk(20, 'case-convert', 'Text Case Converter', 'Editor Productivity', 'refactor', 'Converts text between UPPER, lower, Title, snake_case and camelCase.', {
    permissions: ['editor:write'], command: 'case-upper',
    run: async (ctx) => ({ ok: true, kind: 'edit', value: convertTextCase(ctx?.text || 'hello world', ctx?.mode || 'title') }),
  }),

  // --- 21-30: Navigation & Workspace ---
  mk(21, 'goto-line', 'Go to Line', 'Navigation & Workspace', 'forward', 'Jumps cursor directly to a line number (Ctrl+G).', {
    command: 'goto-line',
    run: async (ctx) => ({ ok: true, kind: 'command', value: ctx?.exec ? (ctx.exec('goto-line'), 'Go to Line ready') : 'line:1' }),
  }),
  mk(22, 'goto-def', 'Go to Definition', 'Navigation & Workspace', 'link', 'Locates function, class, interface, and SQL table definitions across files (F12).', {
    command: 'goto-def',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(findDefinition(ctx?.files || [{ id: '1', path: 'a.py', text: 'def foo(): pass' }], ctx?.symbol || 'foo')) }),
  }),
  mk(23, 'symbol-outline', 'Symbol Outline', 'Navigation & Workspace', 'explorer', 'Extracts functions, classes, interfaces, and CREATE TABLE entries.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(extractSymbols(ctx?.text || 'def alpha(): pass\nclass Beta: pass')) }),
  }),
  mk(24, 'quick-open', 'File Quick Open', 'Navigation & Workspace', 'command-palette', 'Fuzzy-searches open workspace files and IDE commands (Ctrl+K).', {
    command: 'palette',
    run: async (ctx) => ({ ok: true, kind: 'command', value: ctx?.exec ? (ctx.exec('palette'), 'Palette opened') : 'palette-ready' }),
  }),
  mk(25, 'ws-search', 'Workspace Search', 'Navigation & Workspace', 'search', 'Cross-file literal or regex search & replace in sidebar.', {
    command: 'view-search',
    run: async (ctx) => ({ ok: true, kind: 'command', value: ctx?.exec ? (ctx.exec('view-search'), 'Search opened') : 'search-ready' }),
  }),
  mk(26, 'bookmarks', 'Bookmarks', 'Navigation & Workspace', 'bookmark', 'Line-anchored bookmarks that survive line insertions inside Workspace Lab.', {
    command: 'open-lab',
    run: async (ctx) => ({ ok: true, kind: 'command', value: ctx?.exec ? (ctx.exec('open-lab'), 'Lab bookmarks opened') : 'bookmarks-ready' }),
  }),
  mk(27, 'recents', 'Recent Projects', 'Navigation & Workspace', 'history', 'Persists recently opened SAF folders and sample workspaces.', {
    command: 'open-welcome',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${(ctx?.recents || []).length} recent project(s)` }),
  }),
  mk(28, 'breadcrumbs', 'Breadcrumbs', 'Navigation & Workspace', 'folder', 'Shows active workspace path & quick editor actions above the code view.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: ctx?.path || 'AstraCodeX › file' }),
  }),
  mk(29, 'checkpoints', 'Workspace Checkpoints', 'Navigation & Workspace', 'restore', 'Named file snapshots with diff preview and safe restore.', {
    command: 'open-lab',
    run: async (ctx) => ({ ok: true, kind: 'command', value: ctx?.exec ? (ctx.exec('open-lab'), 'Checkpoints opened') : 'checkpoints-ready' }),
  }),
  mk(30, 'file-compare', 'File Compare', 'Navigation & Workspace', 'diff', 'Side-by-side Split View diff against baseline or another workspace file.', {
    command: 'toggle-split',
    run: async (ctx) => ({ ok: true, kind: 'info', value: previewDifference(ctx?.before || 'a\nb', ctx?.after || 'a\nc') }),
  }),

  // --- 31-40: Diagnostics & Formatting ---
  mk(31, 'py-syntax', 'Python Syntax Checker', 'Diagnostics & Formatting', 'python', 'Checks Python indentation, missing colons, unmatched delimiters & conflict markers.', {
    activationEvents: ['onLanguage:py'],
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(diagnose('check.py', ctx?.text || 'def f()\n pass').items) }),
  }),
  mk(32, 'js-syntax', 'JavaScript Syntax Checker', 'Diagnostics & Formatting', 'javascript', 'Checks JS delimiter balance, unclosed strings, and conflict markers.', {
    activationEvents: ['onLanguage:js'],
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(diagnose('check.js', ctx?.text || 'const a = (1 + 2;').items) }),
  }),
  mk(33, 'ts-diag', 'TypeScript Diagnostics', 'Diagnostics & Formatting', 'typescript', 'Real TSxxxx compiler diagnostics from bundled TypeScript 5.8.3.', {
    activationEvents: ['onLanguage:ts'], command: 'run-file',
    run: async () => ({ ok: true, kind: 'info', value: 'TypeScript 5.8.3 reportDiagnostics enabled' }),
  }),
  mk(34, 'html-valid', 'HTML Tag Validator', 'Diagnostics & Formatting', 'html', 'Validates HTML tag nesting while ignoring void elements.', {
    activationEvents: ['onLanguage:html'],
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(diagnose('a.html', ctx?.text || '<div><span></div>').items) }),
  }),
  mk(35, 'css-check', 'CSS Syntax Checker', 'Diagnostics & Formatting', 'css', 'Checks CSS brace balance and formats declarations cleanly.', {
    activationEvents: ['onLanguage:css'],
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(diagnose('a.css', ctx?.text || 'body { color: red;').items) }),
  }),
  mk(36, 'json-valid', 'JSON Validator', 'Diagnostics & Formatting', 'json', 'Strict JSON syntax checker reporting exact line and column.', {
    activationEvents: ['onLanguage:json'],
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(summarizeJson(ctx?.text || '{"a":1}')) }),
  }),
  mk(37, 'json-fmt', 'JSON Formatter', 'Diagnostics & Formatting', 'format', 'Pretty-prints valid JSON using current tab size.', {
    permissions: ['editor:write'],
    run: async (ctx) => ({ ok: true, kind: 'edit', value: formatDocument('a.json', ctx?.text || '{"a":1,"b":[2,3]}', 2) }),
  }),
  mk(38, 'md-lint', 'Markdown Lint', 'Diagnostics & Formatting', 'markdown', 'Checks heading structure, trailing spaces & fenced code balance.', {
    activationEvents: ['onLanguage:md'],
    run: async (ctx) => {
      const t = ctx?.text || '# Title\n```\ncode\n```';
      const fences = (t.match(/^```/gm) || []).length;
      return { ok: true, kind: 'info', value: fences % 2 === 0 ? 'Markdown fences balanced' : 'Warning: unclosed code fence' };
    },
  }),
  mk(39, 'sql-diag', 'SQL Syntax Diagnostics', 'Diagnostics & Formatting', 'sql', 'Checks SQL quote/paren balance and uppercase keyword formatting.', {
    activationEvents: ['onLanguage:sql'],
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(diagnose('a.sql', ctx?.text || 'SELECT (1;').items) }),
  }),
  mk(40, 'indent-inspect', 'Indentation Inspector', 'Diagnostics & Formatting', 'warning', 'Reports mixed tabs vs spaces and inconsistent indentation.', {
    run: async (ctx) => {
      const lines = (ctx?.text || '    a\n\tb').split('\n');
      const tabs = lines.filter(l => /^\t/.test(l)).length;
      const spaces = lines.filter(l => /^ /.test(l)).length;
      return { ok: true, kind: 'info', value: `tab-indented: ${tabs}, space-indented: ${spaces}${tabs && spaces ? ' (MIXED)' : ''}` };
    },
  }),

  // --- 41-50: Student Snippets ---
  mk(41, 'snip-py-basics', 'Python Basics Snippets', 'Student Snippets', 'python', 'Inserts loops, conditionals, f-strings & input() starter code.', {
    permissions: ['editor:write'],
    run: snippetAction('Python Basics', 'name = input("Name: ")\nfor i in range(1, 4):\n    print(f"{i}. Hello, {name}!")\n'),
  }),
  mk(42, 'snip-py-coll', 'Python List & Dict Snippets', 'Student Snippets', 'python', 'Inserts list comprehensions, dict aggregation & sorting patterns.', {
    permissions: ['editor:write'],
    run: snippetAction('Python Collections', 'items = [12, 5, 19, 8]\nsquared = [x * x for x in items]\ncounts = {"min": min(items), "max": max(items), "sum": sum(items)}\nprint(squared, counts)\n'),
  }),
  mk(43, 'snip-py-fn', 'Python Functions Snippets', 'Student Snippets', 'python', 'Inserts typed-style Python function with docstring & guard.', {
    permissions: ['editor:write'],
    run: snippetAction('Python Function', 'def factorial(n):\n    """Return n! for non-negative integer n."""\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\nprint(factorial(5))\n'),
  }),
  mk(44, 'snip-py-csv', 'Python CSV Snippets', 'Student Snippets', 'database', 'Inserts working MicroPython-compatible csv.writer & csv.reader snippet.', {
    permissions: ['editor:write'],
    run: snippetAction('Python CSV', 'import csv, io\nbuf = io.StringIO()\nw = csv.writer(buf)\nw.writerow(["name", "score"])\nw.writerow(["Asha", 92])\nfor row in csv.reader(io.StringIO(buf.getvalue())):\n    print(row)\n'),
  }),
  mk(45, 'snip-stats', 'Statistics Snippets', 'Student Snippets', 'test', 'Inserts MicroPython statistics subset snippet (mean, median, mode, stdev).', {
    permissions: ['editor:write'],
    run: snippetAction('Statistics', 'import statistics\ndata = [78, 84, 91, 88, 91]\nprint("mean:", statistics.mean(data), "median:", statistics.median(data), "mode:", statistics.mode(data))\n'),
  }),
  mk(46, 'snip-numpy-pandas', 'NumPy/Pandas Snippets', 'Student Snippets', 'warning', 'Reference CPython snippets only (NumPy & pandas are NOT bundled in MicroPython WASM).', {
    permissions: ['editor:write'], availability: 'requires-package',
    run: snippetAction('NumPy/Pandas (Reference Only — Not Bundled)', '# NOTE: Requires full CPython with numpy & pandas (not bundled offline in Astra Codex).\nimport numpy as np\nimport pandas as pd\narr = np.array([10, 20, 30])\ndf = pd.DataFrame({"x": arr, "sq": arr ** 2})\nprint(df.describe())\n'),
  }),
  mk(47, 'snip-js', 'JavaScript Snippets', 'Student Snippets', 'javascript', 'Inserts modern JS arrow function, map/filter/reduce & async patterns.', {
    permissions: ['editor:write'],
    run: snippetAction('JS Array Pipeline', 'const nums = [1, 2, 3, 4, 5];\nconst evenSum = nums.filter(n => n % 2 === 0).reduce((a, b) => a + b, 0);\nconsole.log({ evenSum });\n'),
  }),
  mk(48, 'snip-html', 'HTML Starter Snippets', 'Student Snippets', 'html', 'Inserts semantic responsive HTML5 page skeleton.', {
    permissions: ['editor:write'],
    run: snippetAction('HTML5 Boilerplate', '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width,initial-scale=1">\n  <title>Page</title>\n</head>\n<body>\n  <main><h1>Hello</h1></main>\n</body>\n</html>\n'),
  }),
  mk(49, 'snip-css', 'CSS Layout Snippets', 'Student Snippets', 'css', 'Inserts Flexbox/Grid responsive layout tokens.', {
    permissions: ['editor:write'],
    run: snippetAction('CSS Grid Card Layout', '.grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));\n  gap: 12px;\n}\n'),
  }),
  mk(50, 'snip-sql', 'SQL Query Snippets', 'Student Snippets', 'sql', 'Inserts SQLite CREATE TABLE, INSERT, JOIN & GROUP BY starter queries.', {
    permissions: ['editor:write'],
    run: snippetAction('SQL Aggregate Query', 'CREATE TABLE marks (id INTEGER PRIMARY KEY, subject TEXT, score INTEGER);\nINSERT INTO marks (subject, score) VALUES (\'AI\', 90), (\'DBMS\', 85);\nSELECT subject, AVG(score) AS avg_score FROM marks GROUP BY subject;\n'),
  }),

  // --- 51-60: Preview & Data ---
  mk(51, 'live-html', 'Live HTML Preview', 'Preview & Data', 'preview', 'Sandboxed multi-file HTML preview with sibling CSS & optional JS bundling.', {
    command: 'preview',
    run: async () => ({ ok: true, kind: 'info', value: `kind=${detectPreviewKind('index.html')}` }),
  }),
  mk(52, 'resp-preview', 'Responsive Device Preview', 'Preview & Data', 'split-view', 'Switches preview between Desktop, Tablet (768px) and Phone (390px) viewports.', {
    command: 'preview',
    run: async () => ({ ok: true, kind: 'info', value: 'Viewports: full, 768px, 390px' }),
  }),
  mk(53, 'css-preview', 'CSS Preview', 'Preview & Data', 'css', 'Opens sibling HTML page with edited CSS bundled automatically.', {
    command: 'preview',
    run: async () => ({ ok: true, kind: 'info', value: 'Bundles sibling CSS into HTML preview' }),
  }),
  mk(54, 'md-preview', 'Markdown Preview', 'Preview & Data', 'markdown', 'Safe DOM Markdown renderer with headings, code blocks, lists & quotes.', {
    command: 'preview',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${parseMarkdownBlocks(ctx?.text || '# Heading\nText').length} block(s) parsed` }),
  }),
  mk(55, 'json-viewer', 'JSON Tree Viewer', 'Preview & Data', 'json', 'Formats and inspects JSON kind, depth & validity safely.', {
    command: 'preview',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(summarizeJson(ctx?.text || '{"a":{"b":1}}')) }),
  }),
  mk(56, 'csv-viewer', 'CSV Table Viewer', 'Preview & Data', 'database', 'Renders CSV/TSV files into scrollable HTML tables.', {
    command: 'preview',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${parseDelimited(ctx?.text || 'a,b\n1,2', ',').length} row(s)` }),
  }),
  mk(57, 'sql-explorer', 'SQLite Table Explorer', 'Preview & Data', 'sql', 'Inspects sql.js v1.13.0 tables, affected rows, and persistent DB toggle.', {
    command: 'run-file',
    run: async () => ({ ok: true, kind: 'info', value: 'SQLite 3 sql.js v1.13.0 ready' }),
  }),
  mk(58, 'csv-export', 'CSV Export', 'Preview & Data', 'download', 'Exports SQLite query result rows to RFC-4180 escaped CSV.', {
    permissions: ['storage:saf'],
    run: async () => ({ ok: true, kind: 'info', value: rowsToCsv(['id', 'name'], [[1, 'Astra, "Codex"']]) }),
  }),
  mk(59, 'json-export', 'JSON Export', 'Preview & Data', 'download', 'Exports SQLite query result rows to structured JSON.', {
    permissions: ['storage:saf'],
    run: async () => ({ ok: true, kind: 'info', value: rowsToJson(['id', 'name'], [[1, 'Astra']]) }),
  }),
  mk(60, 'image-viewer', 'Plot/Image Output Viewer', 'Preview & Data', 'image', 'Safely previews SVG markup in workspace (note: matplotlib not bundled in MicroPython).', {
    availability: 'diagnostic-only', command: 'preview',
    run: async () => ({ ok: true, kind: 'info', value: `SVG preview: ${detectPreviewKind('chart.svg')}` }),
  }),

  // --- 61-70: Developer Tools ---
  mk(61, 'base64-tool', 'Base64 Encoder/Decoder', 'Developer Tools', 'lock', 'Encodes UTF-8 text to Base64 via Offline Toolkit.', {
    run: toolAction('base64'),
  }),
  mk(62, 'url-tool', 'URL Encoder/Decoder', 'Developer Tools', 'link', 'Encodes URL components safely via Offline Toolkit.', {
    run: toolAction('urlenc'),
  }),
  mk(63, 'json-escape', 'JSON String Escape', 'Developer Tools', 'code', 'Escapes raw text into a safe JSON string literal.', {
    run: toolAction('escape'),
  }),
  mk(64, 'hash-calc', 'Hash Calculator', 'Developer Tools', 'security', 'Computes SHA-256 digest of active file text offline.', {
    run: toolAction('hash'),
  }),
  mk(65, 'uuid-gen', 'UUID Generator', 'Developer Tools', 'key', 'Generates RFC-4122 v4 UUIDs offline.', {
    run: async () => ({ ok: true, kind: 'info', value: generateUuid() }),
  }),
  mk(66, 'ts-convert', 'Timestamp Converter', 'Developer Tools', 'history', 'Converts Unix epoch seconds/ms ↔ ISO-8601 UTC timestamp.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(convertTimestamp(ctx?.input || '1700000000')) }),
  }),
  mk(67, 'unit-convert', 'Unit Converter', 'Developer Tools', 'build', 'Converts px/rem, bytes/KB/MB, °C/°F and deg/rad.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: String(convertUnit(ctx?.value ?? 32, ctx?.from || 'px', ctx?.to || 'rem')) }),
  }),
  mk(68, 'regex-tester', 'Regex Tester', 'Developer Tools', 'search', 'Runs JS regular expressions with match index & capture groups.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(testRegex(ctx?.pattern || '\\d+', ctx?.flags || 'g', ctx?.text || 'v1.2 and 34')) }),
  }),
  mk(69, 'color-picker', 'Color Picker', 'Developer Tools', 'theme', 'Validates & previews hex colors inside the dev-tools dialog.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(convertColor(ctx?.color || '#007ACC')) }),
  }),
  mk(70, 'color-convert', 'Color Format Converter', 'Developer Tools', 'theme', 'Converts HEX ↔ RGB ↔ HSL accurately offline.', {
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(convertColor(ctx?.color || '#17BEFD')) }),
  }),

  // --- 71-80: Project & Source Control ---
  mk(71, 'zip-export', 'Workspace ZIP Export', 'Project & Git', 'archive', 'Bundles workspace files into a standards-compliant UTF-8 ZIP (CRC32, 4 MiB max).', {
    permissions: ['storage:saf'], command: 'export-zip',
    run: async (ctx) => ({ ok: true, kind: 'info', value: `${buildZipBytes(ctx?.files || [{ path: 'a.txt', text: 'ok' }]).length} bytes` }),
  }),
  mk(72, 'zip-import', 'Safe ZIP Import', 'Project & Git', 'upload', 'Extracts STORE/DEFLATE ZIP archives while blocking path traversal, binaries & oversize files.', {
    permissions: ['storage:saf'], command: 'import-zip',
    run: async () => ({ ok: true, kind: 'info', value: 'Safe ZIP import guards: no .., no leading /, max 150 files, 256 KiB/file, 4 MiB total' }),
  }),
  mk(73, 'project-tree', 'Project Tree View', 'Project & Git', 'explorer', 'Folders-first Explorer tree with SAF create, rename & delete.', {
    command: 'view-explorer',
    run: async () => ({ ok: true, kind: 'info', value: 'Tree view active' }),
  }),
  mk(74, 'git-status', 'Local Git Status', 'Project & Git', 'source-control', 'Inspects staged files and dirty workspace drafts locally.', {
    command: 'view-scm',
    run: async () => ({ ok: true, kind: 'info', value: 'Local Git status ready (no remote)' }),
  }),
  mk(75, 'git-diff', 'Local Git Diff', 'Project & Git', 'diff', 'Displays line-by-line baseline vs draft changes.', {
    command: 'git-diff',
    run: async (ctx) => ({ ok: true, kind: 'info', value: previewDifference(ctx?.before || 'x=1', ctx?.after || 'x=2') }),
  }),
  mk(76, 'git-commit', 'Local Git Commit', 'Project & Git', 'commit', 'Commits staged files into local isomorphic-git repo.', {
    command: 'view-scm',
    run: async () => ({ ok: true, kind: 'info', value: 'Local commit engine ready' }),
  }),
  mk(77, 'git-history', 'Git History', 'Project & Git', 'history', 'Displays local commit log entries (message, OID, timestamp).', {
    command: 'view-scm',
    run: async () => ({ ok: true, kind: 'info', value: 'History viewer ready' }),
  }),
  mk(78, 'gitignore-tpl', 'Git Ignore Editor', 'Project & Git', 'gitignore', 'Creates a clean .gitignore template for Python, Node & Android.', {
    permissions: ['workspace:write'],
    run: snippetAction('.gitignore', 'node_modules/\n__pycache__/\n*.pyc\n.gradle/\nbuild/\nlocal.properties\n*.keystore\n*.jks\n.DS_Store\n'),
  }),
  mk(79, 'readme-tpl', 'README Template', 'Project & Git', 'file', 'Inserts a structured project README.md template.', {
    permissions: ['workspace:write'],
    run: snippetAction('README.md', '# Project Name\n\n## Overview\nDescribe what this project does.\n\n## How to Run\n- Python: `src/main.py`\n- Tests: describe verification steps.\n'),
  }),
  mk(80, 'license-tpl', 'License Template', 'Project & Git', 'info', 'Inserts standard MIT License template text.', {
    permissions: ['workspace:write'],
    run: snippetAction('LICENSE', 'MIT License\n\nCopyright (c) 2026 Author\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software...\n'),
  }),

  // --- 81-90: UI & Accessibility ---
  mk(81, 'compact-ui', 'Compact UI Preset', 'UI & Accessibility', 'minimize', 'Switches IDE chrome to ultra-compact Astra Codex desktop spacing.', {
    command: 'density-compact',
    run: async () => ({ ok: true, kind: 'setting', setting: 'density', value: 'compact' }),
  }),
  mk(82, 'dark-theme', 'Default Astra Dark Theme', 'UI & Accessibility', 'theme', 'Applies original #181818 / #1F1F1F / #007ACC Astra dark palette.', {
    run: async () => ({ ok: true, kind: 'setting', setting: 'contrast', value: false }),
  }),
  mk(83, 'high-contrast', 'High Contrast Theme', 'UI & Accessibility', 'theme', 'Boosts divider borders and text contrast for readability.', {
    settingKey: 'contrast',
    run: async () => ({ ok: true, kind: 'setting', setting: 'contrast', value: true }),
  }),
  mk(84, 'file-icons', 'File Type Icon Pack', 'UI & Accessibility', 'file', 'Compact extension badges (PY, TS, JS, DB, <>, #) across Explorer & tabs.', {
    run: async () => ({ ok: true, kind: 'info', value: 'File badges active' }),
  }),
  mk(85, 'lang-icons', 'Language Icon Pack', 'UI & Accessibility', 'extensions', '120 bundled original SVG icons accessible in Icon Catalog.', {
    command: 'open-icons',
    run: async () => ({ ok: true, kind: 'info', value: '120 bundled SVG icons' }),
  }),
  mk(86, 'font-ctrl', 'Font Size Controller', 'UI & Accessibility', 'settings', 'Adjusts editor monospace font size (11px–18px).', {
    settingKey: 'fontSize',
    run: async () => ({ ok: true, kind: 'info', value: 'Font sizes: 11–18 px' }),
  }),
  mk(87, 'wrap-ctrl', 'Line Wrap Controller', 'UI & Accessibility', 'panel', 'Toggles soft line wrapping in editor and Output.', {
    command: 'toggle-wrap',
    run: async () => ({ ok: true, kind: 'info', value: 'Line wrap toggle ready' }),
  }),
  mk(88, 'tab-ctrl', 'Tab Size Controller', 'UI & Accessibility', 'format', 'Switches indentation unit between 2 and 4 spaces.', {
    settingKey: 'tabSize',
    run: async () => ({ ok: true, kind: 'info', value: 'Tab sizes: 2 or 4 spaces' }),
  }),
  mk(89, 'focus-mode', 'Focus Mode', 'UI & Accessibility', 'maximize', 'Collapses sidebars, bottom panel, and AI panel for distraction-free coding.', {
    command: 'toggle-focus',
    run: async () => ({ ok: true, kind: 'info', value: 'Focus mode toggle ready' }),
  }),
  mk(90, 'kb-ref', 'Keyboard Shortcuts Reference', 'UI & Accessibility', 'keyboard', 'Displays all working desktop & external keyboard shortcuts.', {
    command: 'open-shortcuts',
    run: async () => ({ ok: true, kind: 'info', value: 'Ctrl+K, Ctrl+S, Ctrl+/, Alt+Shift+F, F12, Ctrl+Enter' }),
  }),

  // --- 91-100: Coding Workflow & AI ---
  mk(91, 'code-runner', 'Code Runner', 'Workflow & AI', 'run', 'Runs Python (.py), TypeScript (.ts/.tsx), SQL (.sql), JS (.js), or opens Preview.', {
    command: 'run-file',
    run: async () => ({ ok: true, kind: 'info', value: 'Offline runners: MicroPython, tsc 5.8.3, SQLite 3, JS Sandbox' }),
  }),
  mk(92, 'exec-history', 'Execution Session History', 'Workflow & AI', 'logs', 'Tracks recent runtimes, exit codes & elapsed times inside Output.', {
    command: 'panel-output',
    run: async () => ({ ok: true, kind: 'info', value: 'Execution history log active' }),
  }),
  mk(93, 'out-search', 'Output Search', 'Workflow & AI', 'filter', 'Filters Output lines live using the compact output search box.', {
    command: 'panel-output',
    run: async () => ({ ok: true, kind: 'info', value: 'Output filter box ready' }),
  }),
  mk(94, 'out-export', 'Output Export', 'Workflow & AI', 'download', 'Copies or saves execution logs via Android SAF.', {
    permissions: ['storage:saf'], command: 'output-export',
    run: async () => ({ ok: true, kind: 'info', value: 'Output export ready' }),
  }),
  mk(95, 'stdin-panel', 'Stdin Input Panel', 'Workflow & AI', 'terminal', 'Supplies multi-line stdin values to MicroPython input() calls.', {
    command: 'view-run',
    run: async () => ({ ok: true, kind: 'info', value: 'Python stdin queue ready' }),
  }),
  mk(96, 'scratchpad', 'Scratchpad', 'Workflow & AI', 'new-file', 'Persistent offline notes scratchpad inside Workspace Lab.', {
    command: 'open-lab',
    run: async () => ({ ok: true, kind: 'info', value: 'Scratchpad persisted locally' }),
  }),
  mk(97, 'learn-ref', 'Learning Reference', 'Workflow & AI', 'help', 'Offline quick-start guides for Python, TypeScript, SQL & Web Preview.', {
    command: 'open-docs',
    run: async () => ({ ok: true, kind: 'info', value: 'Offline learning reference ready' }),
  }),
  mk(98, 'ai-ask', 'AI Ask Connector', 'Workflow & AI', 'ai-assistant', 'Explains code & errors via user-authorized HTTPS API (Keystore-encrypted key).', {
    permissions: ['network:user-ai', 'editor:read'], availability: 'requires-ai', command: 'ai-ask',
    run: async () => ({ ok: true, kind: 'info', value: 'Requires user API key in Settings → AI Providers' }),
  }),
  mk(99, 'ai-diff', 'AI Diff Review', 'Workflow & AI', 'code-review', 'Inspects proposed Agent file edits as unified diffs with Approve / Reject.', {
    permissions: ['editor:read', 'editor:write'], availability: 'requires-ai', command: 'ai-agent',
    run: async () => ({ ok: true, kind: 'info', value: 'Approve/Reject diff review active for Agent edits' }),
  }),
  mk(100, 'ai-agent', 'AI Agent Connector', 'Workflow & AI', 'ai-agent', 'Requests structured edit/command plans from connected provider; requires consent & approval.', {
    permissions: ['network:user-ai', 'editor:write'], availability: 'requires-ai', command: 'ai-agent',
    run: async () => ({ ok: true, kind: 'info', value: 'Requires user API key in Settings → AI Providers' }),
  }),
];

export function validateExtension100Entry(ext) {
  return Boolean(
    ext && typeof ext.num === 'number' && typeof ext.id === 'string' && ext.id.length > 5 &&
    typeof ext.name === 'string' && typeof ext.category === 'string' &&
    typeof ext.icon === 'string' && typeof ext.desc === 'string' &&
    Array.isArray(ext.permissions) && typeof ext.run === 'function'
  );
}
