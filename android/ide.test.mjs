import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import {
  buildFileTree, sanitizeRelPath, createSampleWorkspace,
  handleAutoIndent, handleBracketPair, getCompletions,
  tokenizeLine, validateExtensionManifest, detectLanguage, lineColFromOffset
} from './app/src/main/assets/editor/ide-state.mjs';
import { bundleHtmlForPreview } from './app/src/main/assets/editor/runtime-runner.mjs';

test('buildFileTree creates sorted folders-first hierarchy and sanitizes paths', () => {
  assert.equal(sanitizeRelPath('../src\\app/./main.py'), 'src/app/main.py');
  const tree = buildFileTree(['web', 'src/utils'], [
    { path: 'README.md', name: 'README.md' },
    { path: 'src/main.py', name: 'main.py' },
    { path: 'web/index.html', name: 'index.html' },
  ]);
  assert.equal(tree[0].type, 'folder');
  assert.equal(tree[0].name, 'src');
  assert.equal(tree[1].name, 'web');
  assert.equal(tree[2].type, 'file');
  assert.equal(tree[2].name, 'README.md');
});

test('createSampleWorkspace provides runnable Python, SQL, and multi-file web app', () => {
  const ws = createSampleWorkspace();
  assert.equal(ws.rootName, 'AstraCodeX');
  assert.ok(ws.files.some(f => f.path === 'src/main.py'));
  assert.ok(ws.files.some(f => f.path === 'data/schema.sql'));
  assert.ok(ws.files.some(f => f.path === 'web/index.html'));
  assert.ok(ws.files.some(f => f.path === 'web/style.css'));
  assert.ok(ws.files.some(f => f.path === 'web/script.js'));
});

test('handleAutoIndent indents after Python colon and splits brace pairs', () => {
  const py = handleAutoIndent('def hello():', 12, 12, '    ');
  assert.equal(py.text, 'def hello():\n    ');
  const br = handleAutoIndent('if (ok) {}', 9, 9, '  ');
  assert.equal(br.text, 'if (ok) {\n  \n}');
});

test('handleBracketPair auto-closes, wraps selection, and skips matching closer', () => {
  const closed = handleBracketPair('fn', 2, 2, '(');
  assert.equal(closed.handled, true);
  assert.equal(closed.text, 'fn()');
  const wrapped = handleBracketPair('hello', 0, 5, '"');
  assert.equal(wrapped.text, '"hello"');
  const skip = handleBracketPair('fn()', 3, 3, ')');
  assert.equal(skip.handled, true);
  assert.equal(skip.start, 4);
  const apostrophe = handleBracketPair("don", 3, 3, "'");
  assert.equal(apostrophe.handled, false);
});

test('getCompletions, tokenizeLine, detectLanguage, lineColFromOffset, and extension validator', () => {
  const comp = getCompletions('def calculate_sum():\n    cal', 28, 'py');
  assert.ok(comp.items.includes('calculate_sum'));
  const toks = tokenizeLine('def greet(): # hi', 'py');
  assert.ok(toks.some(t => t.type === 'kw' && t.value === 'def'));
  assert.ok(toks.some(t => t.type === 'comment' && t.value === '# hi'));
  assert.equal(detectLanguage('schema.sql'), 'SQL');
  assert.deepEqual(lineColFromOffset('a\nbc\ndef', 6), { line: 3, col: 2 });
  assert.equal(validateExtensionManifest({ id: 'me.ext', name: 'Test', version: '1.0.0' }).ok, true);
  assert.equal(validateExtensionManifest({ id: 'x', name: '', version: 'bad' }).ok, false);
});

test('bundleHtmlForPreview inlines sibling CSS and optionally JS offline', () => {
  const files = [
    { path: 'web/style.css', name: 'style.css', text: 'body{color:red}' },
    { path: 'web/script.js', name: 'script.js', text: 'console.log(1);' },
  ];
  const html = '<link rel="stylesheet" href="style.css"><script src="script.js"></script>';
  const safe = bundleHtmlForPreview('web/index.html', html, files, false);
  assert.ok(safe.includes('<style>/* style.css */'));
  assert.ok(!safe.includes('console.log(1);'));
  const jsOn = bundleHtmlForPreview('web/index.html', html, files, true);
  assert.ok(jsOn.includes('console.log(1);'));
});

test('real offline MicroPython WASM executes Python code cleanly', async () => {
  const mpMod = await import('./app/src/main/assets/editor/runtimes/micropython.mjs');
  const out = [];
  const mp = await mpMod.loadMicroPython({ stdout: s => out.push(s), stderr: s => out.push(s) });
  mp.runPython('print(sum([1, 2, 3, 4, 5]))');
  assert.equal(out.join('').trim(), '15');
});

test('real offline SQLite 3 sql.js WASM executes SQL queries cleanly', async () => {
  const require = createRequire(import.meta.url);
  const initSqlJs = require('./app/src/main/assets/editor/runtimes/sql-wasm.js');
  const wasmBinary = fs.readFileSync('./app/src/main/assets/editor/runtimes/sql-wasm.wasm');
  const SQL = await initSqlJs({ wasmBinary });
  const db = new SQL.Database();
  db.run('CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT); INSERT INTO items (label) VALUES ("Astra"), ("Codex");');
  const res = db.exec('SELECT label FROM items ORDER BY id;');
  assert.deepEqual(res[0].values, [['Astra'], ['Codex']]);
  db.close();
});

test('editor-tools handles comments, line ops, format, symbols, definitions, jumps, CSV/JSON & ZIP', async () => {
  const tools = await import('./app/src/main/assets/editor/editor-tools.mjs');
  // Toggle line comment (Python & JS)
  const c1 = tools.toggleLineComment('  x = 1\n  y = 2', 0, 14, 'main.py');
  assert.equal(c1.text, '  # x = 1\n  # y = 2');
  const c2 = tools.toggleLineComment(c1.text, 0, c1.text.length, 'main.py');
  assert.equal(c2.text, '  x = 1\n  y = 2');

  // Duplicate / Move / Delete line
  const dup = tools.duplicateCurrentLine('a\nb\nc', 2, 2);
  assert.equal(dup.text, 'a\nb\nb\nc');
  const moved = tools.moveSelectedLines('a\nb\nc', 2, 2, -1);
  assert.equal(moved.text, 'b\na\nc');
  const del = tools.deleteCurrentLine('a\nb\nc', 2, 2);
  assert.equal(del.text, 'a\nc');

  // Format JSON / HTML / SQL
  assert.equal(tools.formatDocument('a.json', '{"x":1}', 2), '{\n  "x": 1\n}\n');
  assert.ok(tools.formatDocument('a.html', '<div><p>hi</p></div>', 2).includes('\n  <p>\n'));
  assert.ok(tools.formatDocument('a.sql', 'select id from users where id=1', 2).startsWith('SELECT id FROM users WHERE'));

  // Symbols & Go to Definition
  const ws = [
    { id: '1', path: 'src/a.ts', text: 'export function computeScore(n: number) { return n * 2; }' },
    { id: '2', path: 'src/b.py', text: 'def calc_total(x):\n    return x\n' },
  ];
  assert.equal(tools.wordAtCursor('call computeScore(5)', 10), 'computeScore');
  assert.equal(tools.findDefinition(ws, 'computeScore')[0].path, 'src/a.ts');
  assert.equal(tools.extractSymbols(ws[1].text)[0].name, 'calc_total');

  // Runtime error jump parsing
  const jumps = tools.parseRuntimeErrorLocations('Traceback:\n  File "<stdin>", line 7, in <module>\nNameError', 'src/main.py');
  assert.deepEqual(jumps, [{ file: 'src/main.py', line: 7, col: 1, label: 'src/main.py:7' }]);

  // SQL CSV/JSON export helpers
  assert.equal(tools.rowsToCsv(['id', 'name'], [[1, 'Astra, "Codex"']]), 'id,name\n1,"Astra, ""Codex"""');
  assert.deepEqual(JSON.parse(tools.rowsToJson(['id', 'name'], [[1, 'A']])), [{ id: 1, name: 'A' }]);

  // Dependency-free ZIP builder (valid PK\x03\x04 local header + PK\x05\x06 EOCD)
  const zip = tools.buildZipBytes([{ path: 'src/hi.txt', text: 'தமிழ் + Hello!' }]);
  assert.equal(zip[0], 0x50); assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03); assert.equal(zip[3], 0x04);
  const eocdOff = zip.length - 22;
  assert.equal(zip[eocdOff], 0x50); assert.equal(zip[eocdOff + 1], 0x4b);
  assert.equal(zip[eocdOff + 2], 0x05); assert.equal(zip[eocdOff + 3], 0x06);
});

test('real offline TypeScript 5.8.3 transpiles valid TS and reports diagnostics on syntax error', async () => {
  const require = createRequire(import.meta.url);
  const ts = require('./app/src/main/assets/editor/runtimes/typescript.js');
  assert.equal(ts.version, '5.8.3');
  const ok = ts.transpileModule('const greet = (n: string): string => `hi ${n}`;', {
    fileName: 'hello.ts',
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, strict: true },
  });
  assert.equal(ok.diagnostics.length, 0);
  assert.ok(ok.outputText.includes('hi ${n}'));
  const bad = ts.transpileModule('const x: number = ;', {
    fileName: 'bad.ts',
    reportDiagnostics: true,
  });
  assert.ok(bad.diagnostics.length > 0);
});

test('MicroPython v1.24.1 runs bundled statistics, csv subsets, and stdin queue cleanly', async () => {
  const pyWorkerSrc = fs.readFileSync('./app/src/main/assets/editor/runtimes/py-worker.mjs', 'utf8');
  const statMatch = pyWorkerSrc.match(/const PURE_PY_STATISTICS = `([\s\S]*?)`;/);
  const csvMatch = pyWorkerSrc.match(/const PURE_PY_CSV = `([\s\S]*?)`;/);
  assert.ok(statMatch && csvMatch);
  const mpMod = await import('./app/src/main/assets/editor/runtimes/micropython.mjs');
  const out = [];
  const mp = await mpMod.loadMicroPython({ stdout: s => out.push(s), stderr: s => out.push(s) });
  try { mp.FS.mkdir('/astra_lib'); } catch {}
  mp.FS.writeFile('/astra_lib/statistics.py', statMatch[1]);
  mp.FS.writeFile('/astra_lib/csv.py', csvMatch[1].replace(/\\\\/g, '\\'));
  mp.runPython(`import sys, builtins, io
if '/astra_lib' not in sys.path:
    sys.path.append('/astra_lib')
import statistics, csv
_astra_stdin = ["AstraUser"]
def _in(p=""):
    if p: print(p, end="")
    return _astra_stdin.pop(0)
builtins.input = _in
scores = [78, 84, 91, 88, 91, 72]
buf = io.StringIO()
csv.writer(buf).writerow(["a", "b,c"])
parsed = list(csv.reader(io.StringIO(buf.getvalue())))
print(input("name:"), round(statistics.mean(scores), 2), statistics.median(scores), statistics.mode(scores), parsed[0][1])
`);
  assert.equal(out.join('').trim(), 'name:AstraUser 84.0 86.0 91 b,c');
});

