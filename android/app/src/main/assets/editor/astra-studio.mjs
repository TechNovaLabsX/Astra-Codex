/* Astra Codex Exclusive Features Core Engine (Pure ES module, 100% offline & unit-testable) */

import { extOf, sanitizeRelPath } from './ide-state.mjs';
import { parseDelimited } from './preview.mjs';

export const xmlEscape = (s = '') => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/* --- 1. ASTRA STUDENT LAB (GUIDED PRACTICE) --- */
export const STUDENT_LABS = [
  {
    id: 'lab-py-stats',
    track: 'Python & Stats',
    title: 'Student Marks Analyzer (MicroPython)',
    difficulty: 'Beginner',
    runtime: 'MicroPython v1.24.1 WASM',
    steps: [
      'Open the generated labs/marks_analyzer.py file.',
      'Run it and verify mean, median, mode, and stdev in Output.',
      'Add a new score (e.g. 96) and re-run to compare.',
      'Inspect the CSV buffer output and verify 7 rows.',
    ],
    files: [
      {
        path: 'labs/marks_analyzer.py',
        text: `# Astra Student Lab: Marks Analyzer (MicroPython v1.24.1)\nimport csv, io, json, statistics\n\nmarks = [78, 84, 91, 88, 91, 72]\nbuf = io.StringIO()\nw = csv.writer(buf)\nw.writerow(["student", "score"])\nfor i, m in enumerate(marks, 1):\n    w.writerow([f"S{i}", m])\n\nreport = {\n    "count": len(marks),\n    "mean": round(statistics.mean(marks), 2),\n    "median": statistics.median(marks),\n    "mode": statistics.mode(marks),\n    "stdev": round(statistics.stdev(marks), 2),\n    "csv_rows": len(list(csv.reader(io.StringIO(buf.getvalue())))),\n}\nprint(json.dumps(report))\n`,
      },
    ],
  },
  {
    id: 'lab-web-card',
    track: 'Web Dev',
    title: 'Interactive Counter Card (HTML/CSS/JS)',
    difficulty: 'Beginner',
    runtime: 'Isolated Live Preview',
    steps: [
      'Open labs/web/index.html and tap Preview.',
      'Enable the JS toggle in Live Preview to test the button.',
      'Edit labs/web/style.css to change the accent color.',
      'Switch Preview viewport to 390px phone width.',
    ],
    files: [
      {
        path: 'labs/web/index.html',
        text: `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Astra Counter</title><link rel="stylesheet" href="style.css"></head>\n<body>\n  <main class="card">\n    <h1>Study Session Timer</h1>\n    <p id="count">0</p>\n    <button id="inc" type="button">Add Pomodoro (+1)</button>\n  </main>\n  <script src="app.js"></script>\n</body>\n</html>\n`,
      },
      {
        path: 'labs/web/style.css',
        text: `body { margin: 0; font-family: system-ui, sans-serif; background: #181818; color: #eee; display: grid; place-items: center; min-height: 100vh; }\n.card { background: #232326; border: 1px solid #3c3c3c; border-radius: 10px; padding: 20px 26px; text-align: center; }\n#count { font-size: 36px; font-weight: 700; color: #4fc1ff; margin: 12px 0; }\nbutton { background: #007acc; color: #fff; border: 0; border-radius: 6px; padding: 8px 16px; font-weight: 600; cursor: pointer; }\n`,
      },
      {
        path: 'labs/web/app.js',
        text: `let n = 0;\ndocument.getElementById('inc').addEventListener('click', () => {\n  n += 1;\n  document.getElementById('count').textContent = String(n);\n});\n`,
      },
    ],
  },
  {
    id: 'lab-sql-college',
    track: 'Databases',
    title: 'College Library SQL Queries',
    difficulty: 'Intermediate',
    runtime: 'SQLite 3 (sql.js v1.13.0)',
    steps: [
      'Open labs/library.sql and press Run.',
      'Inspect returned SQLite tables and row counts.',
      'Try Export CSV from the SQL result panel.',
      'Write a WHERE filter for books issued > 2 times.',
    ],
    files: [
      {
        path: 'labs/library.sql',
        text: `-- Astra Student Lab: SQLite Queries\nDROP TABLE IF EXISTS books;\nCREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, topic TEXT, issued INTEGER);\nINSERT INTO books (title, topic, issued) VALUES\n  ('Python Basics', 'CS', 14),\n  ('SQL Mastery', 'DB', 9),\n  ('Discrete Math', 'Math', 6),\n  ('Intro to AI', 'AI', 18);\nSELECT topic, COUNT(*) AS titles, SUM(issued) AS total_issues\nFROM books GROUP BY topic ORDER BY total_issues DESC;\n`,
      },
    ],
  },
  {
    id: 'lab-stats-csv',
    track: 'Statistics',
    title: 'Sales CSV & Data Science Studio',
    difficulty: 'Beginner',
    runtime: 'Data Science Studio (Pure JS)',
    steps: [
      'Open labs/sales.csv in the workspace.',
      'Launch Astra Studio → Data Studio and pick labs/sales.csv.',
      'Choose the "revenue" column to compute mean/median/stdev.',
      'Render and export the SVG bar chart.',
    ],
    files: [
      {
        path: 'labs/sales.csv',
        text: `month,revenue,units\nJan,1200,40\nFeb,1550,51\nMar,1380,45\nApr,1820,60\nMay,2100,68\nJun,1940,62\n`,
      },
    ],
  },
  {
    id: 'lab-ai-linreg',
    track: 'AI Concepts',
    title: 'Pure-Python Linear Regression (No NumPy)',
    difficulty: 'Intermediate',
    runtime: 'MicroPython v1.24.1 WASM',
    steps: [
      'Open labs/linear_regression.py and run it.',
      'Verify slope, intercept, and R^2 computed from scratch.',
      'Predict score for 7 study hours and check the output.',
      'Note: sklearn/NumPy are NOT bundled; pure math works offline.',
    ],
    files: [
      {
        path: 'labs/linear_regression.py',
        text: `# Pure-Python Ordinary Least Squares (no NumPy/sklearn required)\nx = [1, 2, 3, 4, 5, 6]       # study hours\ny = [52, 58, 65, 72, 79, 86]  # exam score\n\nn = len(x)\nmx = sum(x) / n\nmy = sum(y) / n\nnum = sum((xi - mx) * (yi - my) for xi, yi in zip(x, y))\nden = sum((xi - mx) ** 2 for xi in x)\nslope = num / den\nintercept = my - slope * mx\n\nss_tot = sum((yi - my) ** 2 for yi in y)\nss_res = sum((yi - (slope * xi + intercept)) ** 2 for xi, yi in zip(x, y))\nr2 = 1 - ss_res / ss_tot\npred_7 = slope * 7 + intercept\nprint("slope:", round(slope, 3), "intercept:", round(intercept, 3))\nprint("R^2:", round(r2, 4), "pred(7 hrs):", round(pred_7, 2))\n`,
      },
    ],
  },
];

/* --- 2. OFFLINE RUNTIME CENTER (TRUTHFUL INVENTORY) --- */
export const RUNTIME_INVENTORY = [
  { id: 'py', name: 'MicroPython', version: 'v1.24.1 WASM', mode: 'Interpreted (Web Worker)', license: 'MIT', status: 'installed', testExt: 'py', caveat: 'Includes pure-Python statistics & csv subsets + stdin queue. NOT full CPython / pip / NumPy / pandas / matplotlib / seaborn / SciPy / scikit-learn.' },
  { id: 'ts', name: 'TypeScript', version: '5.8.3', mode: 'Compile (tsc) → JS Sandbox', license: 'Apache-2.0', status: 'installed', testExt: 'ts', caveat: 'Full syntax/type diagnostics via official tsc bundle; runtime executes transpiled JS in isolated iframe.' },
  { id: 'sql', name: 'SQLite 3 (sql.js)', version: 'v1.13.0 WASM', mode: 'In-memory / Persistent DB', license: 'MIT', status: 'installed', testExt: 'sql', caveat: 'Supports SELECT/CREATE/INSERT/UPDATE/DELETE, transactions, CSV/JSON export.' },
  { id: 'js', name: 'JavaScript Sandbox', version: 'WebView ES2023', mode: 'Isolated iframe', license: 'Host Engine', status: 'installed', testExt: 'js', caveat: 'No DOM/bridge access to Android APIs or parent files; 5 s execution timeout.' },
  { id: 'web', name: 'HTML / CSS / SVG Preview', version: 'WebView Renderer', mode: 'Multi-file Live Preview', license: 'Host Engine', status: 'installed', testExt: 'html', caveat: 'Preview only (not a compiler). Static safe mode blocks JS until toggled on.' },
  { id: 'cpython', name: 'CPython / pip / Data Wheels', version: 'Not bundled', mode: 'Unavailable', license: '—', status: 'unavailable', testExt: '', caveat: 'Full CPython, NumPy, pandas, matplotlib, seaborn, SciPy & scikit-learn are NOT bundled in this APK.' },
  { id: 'native', name: 'C / C++ / Java / Kotlin / R / Rust / Go', version: 'Not bundled', mode: 'Editor + Diagnostics only', license: '—', status: 'unavailable', testExt: '', caveat: 'No native OS compiler toolchain or PTY Linux shell is shipped; run buttons report honestly.' },
];

/* --- 3. CODE & OUTPUT NOTEBOOK (.ipynb 4.5 compatible) --- */
export function createNotebook(title = 'Astra Study Notebook') {
  return {
    id: `nb-${Date.now()}`,
    title,
    cells: [
      { id: 'c-md-1', kind: 'markdown', source: `# ${title}\nRuns offline on MicroPython v1.24.1, TypeScript 5.8.3, SQLite 3 & JS Sandbox.`, output: '', error: '', elapsedMs: 0, exitCode: null },
      { id: 'c-py-1', kind: 'python', source: 'import statistics\nvals = [10, 20, 30, 40]\nprint("mean:", statistics.mean(vals))', output: '', error: '', elapsedMs: 0, exitCode: null },
      { id: 'c-sql-1', kind: 'sql', source: 'CREATE TABLE demo (k TEXT, v INT);\nINSERT INTO demo VALUES (\'a\', 42);\nSELECT * FROM demo;', output: '', error: '', elapsedMs: 0, exitCode: null },
    ],
  };
}

export function addNotebookCell(nb, kind = 'python', source = '') {
  const cell = {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: ['markdown', 'python', 'javascript', 'typescript', 'sql'].includes(kind) ? kind : 'python',
    source: String(source),
    output: '',
    error: '',
    elapsedMs: 0,
    exitCode: null,
  };
  return { ...nb, cells: [...nb.cells, cell] };
}

export function moveNotebookCell(nb, cellId, dir = -1) {
  const idx = nb.cells.findIndex(c => c.id === cellId);
  const nextIdx = idx + dir;
  if (idx < 0 || nextIdx < 0 || nextIdx >= nb.cells.length) return nb;
  const cells = [...nb.cells];
  const [item] = cells.splice(idx, 1);
  cells.splice(nextIdx, 0, item);
  return { ...nb, cells };
}

export function deleteNotebookCell(nb, cellId) {
  return { ...nb, cells: nb.cells.filter(c => c.id !== cellId) };
}

export function exportIpynb(nb) {
  const doc = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: { name: 'astra-micropython', display_name: 'Astra Codex (MicroPython v1.24.1 / Multi-lang)', language: 'python' },
      astra_title: nb.title || 'Astra Notebook',
    },
    cells: nb.cells.map(c => {
      const lines = String(c.source || '').split('\n').map((l, i, arr) => (i < arr.length - 1 ? l + '\n' : l));
      if (c.kind === 'markdown') {
        return { cell_type: 'markdown', id: c.id, metadata: {}, source: lines };
      }
      const outputs = [];
      if (c.output) outputs.push({ output_type: 'stream', name: 'stdout', text: [c.output] });
      if (c.error) outputs.push({ output_type: 'stream', name: 'stderr', text: [c.error] });
      return {
        cell_type: 'code',
        id: c.id,
        execution_count: c.exitCode === null ? null : 1,
        metadata: { astra_lang: c.kind },
        source: lines,
        outputs,
      };
    }),
  };
  return JSON.stringify(doc, null, 2);
}

export function importIpynb(rawJson) {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cells)) {
    throw new Error('Invalid .ipynb file: missing cells array.');
  }
  const title = String(parsed.metadata?.astra_title || 'Imported Notebook').slice(0, 80);
  const cells = parsed.cells.slice(0, 80).map((c, idx) => {
    const src = Array.isArray(c.source) ? c.source.join('') : String(c.source || '');
    const kind = c.cell_type === 'markdown' ? 'markdown' : (['python', 'javascript', 'typescript', 'sql'].includes(c.metadata?.astra_lang) ? c.metadata.astra_lang : 'python');
    let output = '';
    let error = '';
    if (Array.isArray(c.outputs)) {
      for (const o of c.outputs) {
        const txt = Array.isArray(o.text) ? o.text.join('') : String(o.text || o.data?.['text/plain'] || '');
        if (o.name === 'stderr' || o.output_type === 'error') error += txt;
        else output += txt;
      }
    }
    return { id: String(c.id || `imp-${idx + 1}`), kind, source: src, output, error, elapsedMs: 0, exitCode: null };
  });
  return { id: `nb-${Date.now()}`, title, cells };
}

/* --- 4. ASSIGNMENT WORKSPACE & REPORT EXPORTER --- */
export function buildAssignmentReport(assignment, format = 'markdown') {
  const a = assignment || {};
  const title = String(a.title || 'Untitled Assignment');
  const filePath = String(a.filePath || '—');
  const notes = String(a.notes || '');
  const stdout = String(a.lastOutput || '(not executed yet)');
  const exitCode = a.exitCode ?? '—';
  const elapsed = a.elapsedMs ?? '—';
  const status = String(a.status || 'in-progress');
  const ts = a.runAt || new Date().toISOString();

  if (format === 'html') {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${xmlEscape(title)}</title>`
      + `<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#111}pre{background:#f4f5f7;padding:12px;border-radius:6px;overflow:auto;border:1px solid #d0d7de}.meta{color:#555;font-size:13px}</style></head><body>`
      + `<h1>${xmlEscape(title)}</h1>`
      + `<p class="meta">File: <code>${xmlEscape(filePath)}</code> · Status: <strong>${xmlEscape(status)}</strong> · Exit: ${xmlEscape(exitCode)} · Time: ${xmlEscape(elapsed)} ms · Captured: ${xmlEscape(ts)}</p>`
      + `<h2>Actual Captured Output</h2><pre>${xmlEscape(stdout)}</pre>`
      + (notes ? `<h2>Notes</h2><p>${xmlEscape(notes).replace(/\n/g, '<br>')}</p>` : '')
      + `<p class="meta">Generated by Astra Codex offline workspace from real captured run output.</p></body></html>\n`;
  }
  return [
    `# ${title}`,
    '',
    `- **File:** \`${filePath}\``,
    `- **Status:** ${status}`,
    `- **Exit Code:** ${exitCode}`,
    `- **Elapsed:** ${elapsed} ms`,
    `- **Captured:** ${ts}`,
    '',
    '## Actual Captured Output',
    '```text',
    stdout,
    '```',
    ...(notes ? ['', '## Notes', notes] : []),
    '',
    '_Generated by Astra Codex from real captured execution output._',
    '',
  ].join('\n');
}

/* --- 5. SMART ERROR GUIDE (OFFLINE RULE ENGINE) --- */
const ERROR_RULES = [
  { re: /SyntaxError:\s*invalid syntax/i, title: 'Python Syntax Error', cause: 'Parser hit an unexpected token (missing colon, unmatched parenthesis, typo, or wrong keyword).', fix: 'Check the highlighted line and the line right above it for missing `:`, `)`, `]`, or quotes.' },
  { re: /IndentationError/i, title: 'Python Indentation Error', cause: 'Leading spaces/tabs do not align with the enclosing block.', fix: 'Use consistent 4-space indentation after `def`, `if`, `for`, `while`, `class`, and `try`.' },
  { re: /NameError:\s*(?:name\s+)?'?([A-Za-z_]\w*)'?/i, title: 'Undefined Name', cause: 'A variable or function is referenced before being assigned or imported.', fix: 'Check spelling/case or define the variable before use (or add the missing `import`).' },
  { re: /ImportError|ModuleNotFoundError|no module named\s+'?([^'\s]+)'?/i, title: 'Module Not Available', cause: 'The requested library is missing or not bundled in MicroPython v1.24.1.', fix: 'Use MicroPython builtins or the bundled `statistics` and `csv` subsets. NumPy/pandas/matplotlib/sklearn are not bundled.' },
  { re: /ZeroDivisionError/i, title: 'Division by Zero', cause: 'Denominator evaluated to 0 in `/` or `%` or `//`.', fix: 'Guard with `if denom != 0:` before dividing.' },
  { re: /TypeError/i, title: 'Type Mismatch', cause: 'An operation or function received a value of an incompatible type (e.g. adding str + int).', fix: 'Convert types explicitly (`str(x)`, `int(x)`, `float(x)`) or check argument count.' },
  { re: /KeyError/i, title: 'Missing Dictionary Key', cause: 'Accessed `d[key]` when `key` is not in the dict.', fix: 'Use `d.get(key, default)` or verify with `if key in d:`.' },
  { re: /IndexError/i, title: 'List Index Out of Range', cause: 'Index exceeded `len(seq) - 1` or sequence is empty.', fix: 'Check `len(seq)` before indexing.' },
  { re: /TS2304/i, title: 'TypeScript TS2304 (Cannot Find Name)', cause: 'Identifier is undeclared in this scope.', fix: 'Declare it with `const`/`let`/`function` or fix its spelling.' },
  { re: /TS2322|TS2345/i, title: 'TypeScript Type Assignment Error', cause: 'Assigned/passed value does not match the annotated TypeScript type.', fix: 'Align the value or widen the parameter/return type annotation.' },
  { re: /TS6046/i, title: 'TypeScript Compiler Option Error', cause: 'Unsupported compiler option value for this file mode.', fix: 'Check file extension (`.ts` vs `.tsx`) and keep JSX syntax inside `.tsx`.' },
  { re: /TS1005/i, title: 'TypeScript Syntax Token Expected', cause: 'Missing punctuation such as `;`, `)`, `}`, or `:`.', fix: 'Inspect the line and column reported by `tsc` for missing delimiter.' },
  { re: /no such table:\s*([\w.]+)/i, title: 'SQLite Missing Table', cause: 'Query referenced a table that has not been created in the current database.', fix: 'Run `CREATE TABLE ...` first or toggle **Keep SQLite DB** so previous runs persist.' },
  { re: /UNIQUE constraint failed/i, title: 'SQLite Unique Constraint Violation', cause: 'Inserted/updated value already exists in a PRIMARY KEY or UNIQUE column.', fix: 'Use a new key value or `INSERT OR REPLACE INTO ...`.' },
  { re: /syntax error/i, title: 'Syntax Error', cause: 'Invalid grammar or unexpected punctuation.', fix: 'Review brackets, quotes, commas, and statement terminators near the reported line.' },
  { re: /ReferenceError/i, title: 'JavaScript Reference Error', cause: 'Variable is not defined in the current JS scope.', fix: 'Declare with `const` or `let` before referencing.' },
  { re: /JSON|Expected property name|Unexpected token/i, title: 'Invalid JSON Format', cause: 'JSON requires double-quoted keys, no trailing commas, and no comments.', fix: 'Run Extension #37 (**JSON Formatter**) or check trailing commas/single quotes.' },
  { re: /Unclosed|mismatch/i, title: 'Unclosed Delimiter / Tag', cause: 'An opening bracket, quote, or HTML tag has no matching close token.', fix: 'Match pairs from inner to outer blocks or inspect the gutter marker.' },
];

export function explainError(message = '', fileName = '') {
  const msg = String(message || '').trim();
  const lang = extOf(fileName);
  for (const rule of ERROR_RULES) {
    if (rule.re.test(msg)) {
      return {
        matched: true,
        source: 'Offline Rule Guide',
        title: rule.title,
        lang,
        cause: rule.cause,
        fix: rule.fix,
        original: msg,
      };
    }
  }
  return {
    matched: false,
    source: 'Offline Rule Guide',
    title: 'General Error',
    lang,
    cause: 'No exact offline rule matched this message.',
    fix: 'Check the line/column shown in Problems or Output, simplify the failing expression, or use Ask AI (requires your own API key).',
    original: msg,
  };
}

/* --- 7. CUSTOMIZABLE MOBILE QUICK KEYS --- */
export const DEFAULT_QUICK_KEYS = [
  { id: 'tab', label: 'Tab', insert: '  ', enabled: true },
  { id: 'braces', label: '{ }', insert: '{}', enabled: true },
  { id: 'parens', label: '( )', insert: '()', enabled: true },
  { id: 'brackets', label: '[ ]', insert: '[]', enabled: true },
  { id: 'colon', label: ':', insert: ':', enabled: true },
  { id: 'comment', label: '//', insert: '// ', enabled: true },
  { id: 'arrow', label: '=>', insert: ' => ', enabled: true },
  { id: 'neq', label: '!=', insert: ' != ', enabled: false },
  { id: 'dquote', label: '" "', insert: '""', enabled: false },
  { id: 'squote', label: "' '", insert: "''", enabled: false },
  { id: 'suggest', label: 'Suggest', cmd: 'suggest', enabled: true },
  { id: 'fmt', label: 'Fmt', cmd: 'format-doc', enabled: true },
  { id: 'undo', label: 'Undo', cmd: 'undo', enabled: true },
];

export function sanitizeQuickKeys(list) {
  if (!Array.isArray(list) || !list.length) return DEFAULT_QUICK_KEYS.map(k => ({ ...k }));
  return list.slice(0, 24).map((k, i) => ({
    id: String(k?.id || `k-${i}`).slice(0, 24),
    label: String(k?.label || '?').slice(0, 12),
    ...(k?.cmd ? { cmd: String(k.cmd).slice(0, 32) } : { insert: String(k?.insert ?? '').slice(0, 24) }),
    enabled: k?.enabled !== false,
  }));
}

/* --- 8. PROJECT TEMPLATES --- */
export const PROJECT_TEMPLATES = [
  {
    id: 'tpl-py-stats',
    name: 'Python Data Stats Starter',
    tag: 'MicroPython',
    desc: 'CSV + statistics summary script with sample data file.',
    files: [
      { path: 'main.py', text: 'import statistics, json\ndata = [12, 18, 22, 27, 30, 18]\nprint(json.dumps({"mean": round(statistics.mean(data), 2), "median": statistics.median(data), "mode": statistics.mode(data)}))\n' },
      { path: 'data.csv', text: 'label,value\nA,12\nB,18\nC,22\nD,27\nE,30\nF,18\n' },
      { path: 'README.md', text: '# Python Data Stats\nRun `main.py` offline via MicroPython v1.24.1, or inspect `data.csv` in **Data Studio**.\n' },
    ],
  },
  {
    id: 'tpl-web-portfolio',
    name: 'Responsive Web Portfolio',
    tag: 'HTML/CSS/JS',
    desc: 'Multi-file dark mobile-first portfolio site ready for Live Preview.',
    files: [
      { path: 'index.html', text: '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portfolio</title><link rel="stylesheet" href="style.css"></head><body><header><h1>E. Developer</h1><p>CS Student · Builder</p></header><section class="grid"><article><h2>Project 1</h2><p>Offline Python tools</p></article><article><h2>Project 2</h2><p>SQLite student app</p></article></section><script src="script.js"></script></body></html>\n' },
      { path: 'style.css', text: 'body{margin:0;padding:18px;background:#181818;color:#eee;font-family:system-ui,sans-serif}.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}article{background:#242428;border:1px solid #3c3c3c;border-radius:8px;padding:14px}\n' },
      { path: 'script.js', text: 'console.log("Portfolio loaded");\n' },
    ],
  },
  {
    id: 'tpl-sql-db',
    name: 'SQLite Student Records DB',
    tag: 'SQLite 3',
    desc: 'Relational schema with JOIN and aggregate GPA queries.',
    files: [
      { path: 'schema.sql', text: 'DROP TABLE IF EXISTS grades;\nDROP TABLE IF EXISTS students;\nCREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT);\nCREATE TABLE grades (student_id INTEGER, course TEXT, score REAL);\nINSERT INTO students VALUES (1,\'Asha\'),(2,\'Karthik\'),(3,\'Meera\');\nINSERT INTO grades VALUES (1,\'Python\',92),(1,\'SQL\',88),(2,\'Python\',79),(3,\'Python\',95),(3,\'SQL\',91);\nSELECT s.name, ROUND(AVG(g.score),2) AS avg_score FROM students s JOIN grades g ON s.id=g.student_id GROUP BY s.id ORDER BY avg_score DESC;\n' },
    ],
  },
  {
    id: 'tpl-ts-cli',
    name: 'TypeScript Typed Toolkit',
    tag: 'tsc 5.8.3',
    desc: 'Interfaces, generics, and type-checked execution via JS Sandbox.',
    files: [
      { path: 'app.ts', text: 'interface Task { id: number; title: string; done: boolean }\nconst tasks: Task[] = [{ id: 1, title: "Build IDE", done: true }, { id: 2, title: "Ship v1.2", done: false }];\nconsole.log("Pending:", tasks.filter(t => !t.done).map(t => t.title));\n' },
    ],
  },
  {
    id: 'tpl-quiz',
    name: 'Interactive Mini Quiz App',
    tag: 'HTML/JS',
    desc: 'Offline CS quiz widget for studying Python & SQL.',
    files: [
      { path: 'index.html', text: '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CS Quiz</title><link rel="stylesheet" href="quiz.css"></head><body><main><h1 id="q">Loading...</h1><div id="opts"></div><p id="res"></p></main><script src="quiz.js"></script></body></html>\n' },
      { path: 'quiz.css', text: 'body{background:#181818;color:#fff;font-family:system-ui,sans-serif;padding:20px}button{display:block;margin:8px 0;padding:8px 14px;background:#007acc;color:#fff;border:0;border-radius:6px;cursor:pointer}\n' },
      { path: 'quiz.js', text: 'const q={t:"Which SQL clause groups rows?",a:["ORDER BY","GROUP BY","WHERE"],ok:1};document.getElementById("q").textContent=q.t;q.a.forEach((opt,i)=>{const b=document.createElement("button");b.textContent=opt;b.onclick=()=>{document.getElementById("res").textContent=i===q.ok?"Correct!":"Try again";};document.getElementById("opts").append(b);});\n' },
    ],
  },
];

/* --- 9. OFFLINE LEARNING LIBRARY --- */
export const LEARNING_LIBRARY = [
  { id: 'ref-py-basics', cat: 'Python', title: 'Functions, Lists & Dicts', summary: 'Core MicroPython syntax + comprehensions.', code: 'def top_scores(items, cutoff=80):\n    return [x for x in items if x >= cutoff]\nprint(top_scores([72, 85, 91, 60]))\n' },
  { id: 'ref-py-stats', cat: 'Python', title: 'Bundled statistics & csv Subsets', summary: 'Available offline inside /astra_lib (not full SciPy/pandas).', code: 'import statistics, csv, io\nprint(statistics.mean([4, 8, 12]), statistics.stdev([4, 8, 12]))\n' },
  { id: 'ref-ts-types', cat: 'TypeScript', title: 'Interfaces & Narrowing', summary: 'Compiled offline with official tsc 5.8.3.', code: 'type Result<T> = { ok: true; value: T } | { ok: false; err: string };\nconst r: Result<number> = { ok: true, value: 42 };\nconsole.log(r.ok ? r.value : r.err);\n' },
  { id: 'ref-sql-agg', cat: 'SQL', title: 'GROUP BY, JOIN & HAVING', summary: 'Executed on real SQLite 3 (sql.js WASM).', code: 'SELECT dept, COUNT(*) AS n, AVG(score) AS avg_s\nFROM records\nGROUP BY dept\nHAVING n >= 2;\n' },
  { id: 'ref-js-async', cat: 'JavaScript', title: 'Arrays, Map & JSON', summary: 'Safe ES2023 transforms in isolated sandbox.', code: 'const nums = [3, 1, 4, 1, 5];\nconsole.log("unique:", [...new Set(nums)].sort((a, b) => a - b));\n' },
  { id: 'ref-html-sem', cat: 'HTML', title: 'Accessible Semantic Page', summary: 'Header, main, section, label & viewport meta.', code: '<main aria-label="Dashboard">\n  <section><h1>Title</h1><p>Content</p></section>\n</main>\n' },
  { id: 'ref-css-grid', cat: 'CSS', title: 'Responsive Auto-Fit Grid', summary: 'Fluid cards without media queries.', code: '.grid {\n  display: grid;\n  gap: 12px;\n  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));\n}\n' },
  { id: 'ref-git-local', cat: 'Git', title: 'Local Git Commands', summary: 'Use Source Control panel or console `git status`.', code: '# Console commands:\n# ls | cat <file> | find <query> | git status | zip\n' },
];

/* --- 10. RUNTIME BENCHMARK SUITE --- */
export const BENCHMARK_SUITES = [
  { id: 'bench-py', name: 'MicroPython Sum + Primes', lang: 'python', code: 'def is_prime(n):\n    if n < 2: return False\n    i = 2\n    while i * i <= n:\n        if n % i == 0: return False\n        i += 1\n    return True\nprint(sum(x for x in range(2, 400) if is_prime(x)))\n' },
  { id: 'bench-ts', name: 'TypeScript 5.8 Compile + Run', lang: 'typescript', code: 'const fib = (n: number): number => n <= 1 ? n : fib(n - 1) + fib(n - 2);\nconsole.log(fib(16));\n' },
  { id: 'bench-sql', name: 'SQLite 200 Rows Aggregate', lang: 'sql', code: 'DROP TABLE IF EXISTS b;\nCREATE TABLE b (id INTEGER PRIMARY KEY, v INT);\nWITH RECURSIVE cnt(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM cnt WHERE x<200)\nINSERT INTO b(v) SELECT x*x FROM cnt;\nSELECT COUNT(*) AS rows, SUM(v) AS total FROM b;\n' },
  { id: 'bench-js', name: 'JS Sandbox Array Sort (1000)', lang: 'javascript', code: 'const arr = Array.from({length:1000}, (_,i)=>(i*37)%1000);\narr.sort((a,b)=>a-b);\nconsole.log(arr[0], arr[999]);\n' },
];

/* --- 11. DATA SCIENCE STUDIO (REAL STATS + SVG CHARTS) --- */
export function parseTableForStudio(text = '', ext = 'csv') {
  const delim = ext === 'tsv' ? '\t' : ',';
  const rows = parseDelimited(text, delim);
  if (!rows.length) return { headers: [], rows: [], numericCols: [] };
  const headers = rows[0].map((h, i) => String(h || `col_${i + 1}`).trim());
  const body = rows.slice(1).filter(r => r.some(c => String(c || '').trim() !== ''));
  const numericCols = headers.filter((_, colIdx) => {
    const vals = body.map(r => r[colIdx]).filter(v => v !== undefined && String(v).trim() !== '');
    if (!vals.length) return false;
    const nums = vals.filter(v => Number.isFinite(Number(v)));
    return nums.length >= Math.max(1, Math.ceil(vals.length * 0.6));
  });
  return { headers, rows: body, numericCols };
}

export function computeCsvStats(table, colName) {
  const idx = table.headers.indexOf(colName);
  if (idx < 0) throw new Error(`Column "${colName}" not found.`);
  const vals = table.rows.map(r => Number(r[idx])).filter(n => Number.isFinite(n));
  if (!vals.length) throw new Error(`No numeric values in "${colName}".`);
  const sorted = [...vals].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const freq = new Map();
  let mode = sorted[0], best = 0;
  for (const v of sorted) { const c = (freq.get(v) || 0) + 1; freq.set(v, c); if (c > best) { best = c; mode = v; } }
  const variance = n > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const q1 = sorted[Math.floor((n - 1) * 0.25)];
  const q3 = sorted[Math.floor((n - 1) * 0.75)];
  return {
    column: colName,
    count: n,
    min: sorted[0],
    max: sorted[n - 1],
    sum: Number(sum.toFixed(4)),
    mean: Number(mean.toFixed(4)),
    median: Number(median.toFixed(4)),
    mode,
    variance: Number(variance.toFixed(4)),
    stdev: Number(Math.sqrt(variance).toFixed(4)),
    q1,
    q3,
    values: vals,
  };
}

export function buildSvgBarChart(labels = [], values = [], title = 'Chart') {
  const W = 440, H = 190, padL = 42, padR = 14, padT = 28, padB = 34;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const safeVals = values.map(v => (Number.isFinite(Number(v)) ? Number(v) : 0)).slice(0, 24);
  if (!safeVals.length) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#181818"/><text x="20" y="95" fill="#999" font-size="12">No numeric data</text></svg>`;
  const maxVal = Math.max(...safeVals.map(v => Math.max(0, v)), 1);
  const gap = 4;
  const barW = Math.max(4, (innerW - gap * (safeVals.length - 1)) / safeVals.length);
  const bars = safeVals.map((v, i) => {
    const h = Math.max(1, (Math.max(0, v) / maxVal) * innerH);
    const x = padL + i * (barW + gap);
    const y = padT + innerH - h;
    const lbl = xmlEscape(String(labels[i] ?? i + 1).slice(0, 6));
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#0e639c"><title>${lbl}: ${v}</title></rect>`
      + `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 14}" fill="#aaa" font-size="9" text-anchor="middle">${lbl}</text>`;
  }).join('');
  return `<svg class="studio-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + `<rect width="${W}" height="${H}" fill="#181818" rx="4"/>`
    + `<text x="${padL}" y="17" fill="#e6e6e6" font-size="11" font-family="system-ui,sans-serif" font-weight="600">${xmlEscape(title)}</text>`
    + `<line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="#444"/>`
    + `<text x="${padL - 5}" y="${padT + 8}" fill="#999" font-size="9" text-anchor="end">${maxVal}</text>`
    + `<text x="${padL - 5}" y="${padT + innerH}" fill="#999" font-size="9" text-anchor="end">0</text>`
    + bars + `</svg>`;
}

export function buildSvgLineChart(labels = [], values = [], title = 'Line Chart') {
  const W = 440, H = 190, padL = 42, padR = 14, padT = 28, padB = 34;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const safeVals = values.map(v => (Number.isFinite(Number(v)) ? Number(v) : 0)).slice(0, 40);
  if (!safeVals.length) return buildSvgBarChart([], [], title);
  const minVal = Math.min(...safeVals);
  const maxVal = Math.max(...safeVals);
  const span = maxVal - minVal || 1;
  const pts = safeVals.map((v, i) => {
    const x = padL + (safeVals.length === 1 ? innerW / 2 : (i / (safeVals.length - 1)) * innerW);
    const y = padT + innerH - ((v - minVal) / span) * innerH;
    return [x, y, v, labels[i] ?? i + 1];
  });
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const dots = pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.8" fill="#4fc1ff"><title>${xmlEscape(p[3])}: ${p[2]}</title></circle>`).join('');
  return `<svg class="studio-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + `<rect width="${W}" height="${H}" fill="#181818" rx="4"/>`
    + `<text x="${padL}" y="17" fill="#e6e6e6" font-size="11" font-family="system-ui,sans-serif" font-weight="600">${xmlEscape(title)}</text>`
    + `<line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="#444"/>`
    + `<text x="${padL - 5}" y="${padT + 8}" fill="#999" font-size="9" text-anchor="end">${maxVal}</text>`
    + `<text x="${padL - 5}" y="${padT + innerH}" fill="#999" font-size="9" text-anchor="end">${minVal}</text>`
    + `<path d="${d}" fill="none" stroke="#4fc1ff" stroke-width="2"/>`
    + dots + `</svg>`;
}

/* --- REAL CODE FOLDING RANGE DETECTOR --- */
export function computeFoldRanges(text = '', fileName = '') {
  const lines = String(text || '').split('\n');
  const lang = extOf(fileName);
  const ranges = [];

  if (['py', 'yaml', 'yml'].includes(lang)) {
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.endsWith(':') || /^(def |class |if |elif |else:|for |while |try:|except|finally:|with )/.test(trimmed)) {
        const baseIndent = lines[i].match(/^\s*/)[0].length;
        let end = i;
        for (let j = i + 1; j < lines.length; j++) {
          const t2 = lines[j].trim();
          if (!t2 || t2.startsWith('#')) continue;
          const ind = lines[j].match(/^\s*/)[0].length;
          if (ind > baseIndent) end = j;
          else break;
        }
        if (end > i) ranges.push({ startLine: i + 1, endLine: end + 1, label: trimmed.slice(0, 48) });
      }
    }
    return ranges;
  }

  // Brace-based folding for JS/TS/CSS/JSON/Java/C/C++
  const stack = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let c = 0; c < line.length; c++) {
      if (line[c] === '{') stack.push({ line: i + 1, label: line.trim().slice(0, 48) });
      else if (line[c] === '}' && stack.length) {
        const open = stack.pop();
        if (i + 1 > open.line) ranges.push({ startLine: open.line, endLine: i + 1, label: open.label });
      }
    }
  }
  return ranges.sort((a, b) => a.startLine - b.startLine);
}

export function sanitizeTemplatePath(p) {
  return sanitizeRelPath(p);
}
