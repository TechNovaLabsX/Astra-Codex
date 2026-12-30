import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EXTENSIONS_100, validateExtension100Entry } from './app/src/main/assets/editor/extensions-100.mjs';
import {
  STUDENT_LABS, RUNTIME_INVENTORY, LEARNING_LIBRARY, PROJECT_TEMPLATES,
  BENCHMARK_SUITES, DEFAULT_QUICK_KEYS, sanitizeQuickKeys,
  createNotebook, addNotebookCell, moveNotebookCell, deleteNotebookCell,
  exportIpynb, importIpynb, buildAssignmentReport, explainError,
  parseTableForStudio, computeCsvStats, buildSvgBarChart, buildSvgLineChart,
  computeFoldRanges, sanitizeTemplatePath,
} from './app/src/main/assets/editor/astra-studio.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SVG_DIR = path.join(ROOT, 'app/src/main/assets/editor/design/icons/svg');

const sampleFiles = [
  { id: '1', path: 'main.py', name: 'main.py', text: 'def greet(n):\n    return n\nprint(greet(1))\n' },
  { id: '2', path: 'data.json', name: 'data.json', text: '{"b":2,"a":1}' },
  { id: '3', path: 'notes.csv', name: 'notes.csv', text: 'name,score\nAsha,95\nRaj,88\n' },
  { id: '4', path: 'README.md', name: 'README.md', text: '# Hello\n\nBody text\n' },
];

// Register 100 individual tests — one per extension module
for (const ext of EXTENSIONS_100) {
  test(`EXT #${String(ext.num).padStart(2, '0')} ${ext.id} — ${ext.name}`, async () => {
    assert.equal(validateExtension100Entry(ext), true);
    assert.equal(fs.existsSync(path.join(SVG_DIR, `${ext.icon}.svg`)), true, `Missing ${ext.icon}.svg`);
    const sampleText = ext.id.includes('json') ? '{"b":2,"a":1}'
      : ext.id.includes('csv') ? 'name,score\nAsha,95\nRaj,88\n'
      : ext.id.includes('base64') ? 'Astra Codex'
      : ext.id.includes('color') ? '#007ACC'
      : ext.id.includes('html') ? '<div><h1>Hi</h1></div>'
      : ext.id.includes('css') ? 'body{color:#fff}'
      : ext.id.includes('sql') ? 'SELECT * FROM students;'
      : ext.id.includes('md') || ext.id.includes('markdown') ? '# Title\n\nParagraph'
      : ext.id.includes('ts-') ? 'const x: number = 1;'
      : ext.id.includes('regex') ? 'foo123 bar456'
      : 'def hello():   \n  return "ok"\n';
    const res = await ext.run({
      text: sampleText,
      name: ext.id.includes('json') ? 'data.json' : 'main.py',
      path: ext.id.includes('json') ? 'data.json' : 'main.py',
      files: sampleFiles,
      activeFile: sampleFiles[0],
      exec: () => {},
    });
    assert.equal(res?.ok, true);
    assert.ok(res.value !== undefined && res.value !== null && String(res.value).length > 0);
  });
}

test('Astra Student Labs & Project Templates contain safe runnable files', () => {
  assert.ok(STUDENT_LABS.length >= 5);
  assert.ok(PROJECT_TEMPLATES.length >= 5);
  for (const lab of STUDENT_LABS) {
    assert.ok(lab.steps.length >= 3);
    for (const f of lab.files) {
      assert.ok(sanitizeTemplatePath(f.path));
      assert.ok(f.text.length > 10);
    }
  }
  for (const tpl of PROJECT_TEMPLATES) {
    for (const f of tpl.files) {
      assert.ok(sanitizeTemplatePath(f.path));
      assert.ok(f.text.length > 10);
    }
  }
  assert.ok(RUNTIME_INVENTORY.some(r => r.status === 'installed' && r.id === 'py'));
  assert.ok(RUNTIME_INVENTORY.some(r => r.status === 'unavailable' && r.id === 'cpython'));
  assert.ok(LEARNING_LIBRARY.length >= 8);
  assert.equal(BENCHMARK_SUITES.length, 4);
});

test('Code & Output Notebook supports cell CRUD and valid nbformat 4.5 .ipynb round-trip', () => {
  let nb = createNotebook('Test NB');
  assert.equal(nb.cells.length, 3);
  nb = addNotebookCell(nb, 'javascript', 'console.log(1)');
  assert.equal(nb.cells.length, 4);
  const lastId = nb.cells[3].id;
  nb = moveNotebookCell(nb, lastId, -1);
  assert.equal(nb.cells[2].id, lastId);
  nb = deleteNotebookCell(nb, lastId);
  assert.equal(nb.cells.length, 3);
  nb.cells[1].output = 'mean: 25\n';
  nb.cells[1].exitCode = 0;

  const ipynb = exportIpynb(nb);
  const parsedJson = JSON.parse(ipynb);
  assert.equal(parsedJson.nbformat, 4);
  assert.equal(parsedJson.nbformat_minor, 5);

  const reimported = importIpynb(ipynb);
  assert.equal(reimported.title, 'Test NB');
  assert.equal(reimported.cells.length, 3);
  assert.equal(reimported.cells[1].output, 'mean: 25\n');
  assert.throws(() => importIpynb('{}'), /missing cells/);
});

test('Assignment report escapes HTML safely and Smart Error Guide diagnoses real errors', () => {
  const rep = { title: 'Lab <script>', filePath: 'a.py', notes: 'Line 1\nLine 2', lastOutput: '42', exitCode: 0, elapsedMs: 12, status: 'captured' };
  const md = buildAssignmentReport(rep, 'markdown');
  assert.match(md, /42/);
  const html = buildAssignmentReport(rep, 'html');
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;'), true);

  assert.equal(explainError('ZeroDivisionError: division by zero', 'a.py').title, 'Division by Zero');
  assert.equal(explainError('ModuleNotFoundError: No module named "numpy"', 'a.py').title, 'Module Not Available');
  assert.equal(explainError('error TS2304: Cannot find name x', 'a.ts').title, 'TypeScript TS2304 (Cannot Find Name)');
  assert.equal(explainError('no such table: students', 'a.sql').title, 'SQLite Missing Table');
  assert.equal(explainError('something completely unknown', 'a.txt').matched, false);
});

test('Data Science Studio computes exact statistics & renders XSS-safe SVG bar/line charts', () => {
  const tbl = parseTableForStudio('label,val\n<A>,10\nB,20\nC,30\nD,40\nE,20\n', 'csv');
  assert.deepEqual(tbl.numericCols, ['val']);
  const st = computeCsvStats(tbl, 'val');
  assert.equal(st.count, 5);
  assert.equal(st.min, 10);
  assert.equal(st.max, 40);
  assert.equal(st.sum, 120);
  assert.equal(st.mean, 24);
  assert.equal(st.median, 20);
  assert.equal(st.mode, 20);
  assert.ok(st.stdev > 10 && st.stdev < 12);

  const bar = buildSvgBarChart(['<A>', 'B'], [10, 20], 'T <1>');
  assert.match(bar, /^<svg /);
  assert.equal(bar.includes('<A>'), false);
  assert.equal(bar.includes('&lt;A&gt;'), true);
  const line = buildSvgLineChart(['Jan', 'Feb'], [10, 25], 'Trend');
  assert.match(line, /<path d="M/);
});

test('Code Folding detects Python indent blocks and JS brace blocks, and Quick Keys sanitize safely', () => {
  const py = 'def foo():\n    x = 1\n    if x:\n        print(x)\nprint("end")\n';
  const pyRanges = computeFoldRanges(py, 'main.py');
  assert.ok(pyRanges.some(r => r.startLine === 1 && r.endLine === 4));
  assert.ok(pyRanges.some(r => r.startLine === 3 && r.endLine === 4));

  const js = 'function run() {\n  const a = {\n    k: 1\n  };\n}\n';
  const jsRanges = computeFoldRanges(js, 'app.js');
  assert.ok(jsRanges.some(r => r.startLine === 1 && r.endLine === 5));
  assert.ok(jsRanges.some(r => r.startLine === 2 && r.endLine === 4));

  assert.ok(DEFAULT_QUICK_KEYS.length >= 10);
  const clean = sanitizeQuickKeys([{ label: 'def', insert: 'def f():' }, { label: 'Fmt', cmd: 'format-doc' }]);
  assert.equal(clean.length, 2);
  assert.equal(clean[1].cmd, 'format-doc');
});
