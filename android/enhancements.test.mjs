import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnose } from './app/src/main/assets/editor/diagnostics.mjs';
import { detectPreviewKind, parseMarkdownBlocks, parseInlineTokens, parseDelimited, summarizeJson } from './app/src/main/assets/editor/preview.mjs';
import { tokenizeCommand, runConsoleCommand } from './app/src/main/assets/editor/console.mjs';

test('diagnostics catches invalid JSON syntax with line and col', () => {
  const res = diagnose('config.json', '{\n  "ok": true,\n  "bad": \n}');
  assert.equal(res.counts.error, 1);
  assert.equal(res.items[0].code, 'json-syntax');
});

test('diagnostics validates clean JSON and JS without false positives', () => {
  assert.equal(diagnose('ok.json', '{"a": [1, 2, {"b": "c"}]}').counts.error, 0);
  const js = 'const msg = "})]"; // ignored comment\nfunction greet(name) { return `hi ${name}`; }\n';
  assert.equal(diagnose('app.js', js).counts.error, 0);
});

test('diagnostics detects unmatched delimiters, unclosed strings, and conflict markers', () => {
  const js = 'function f() {\n  const x = [1, 2);\n  const s = "oops\n<<<<<<< HEAD\n';
  const res = diagnose('bad.js', js);
  assert.ok(res.counts.error >= 3);
  assert.ok(res.items.some(i => i.code === 'unmatched-close'));
  assert.ok(res.items.some(i => i.code === 'unclosed-delim'));
  assert.ok(res.items.some(i => i.code === 'unclosed-string'));
  assert.ok(res.items.some(i => i.code === 'merge-conflict'));
});

test('diagnostics checks HTML nesting and skips void tags', () => {
  const ok = '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet"></head><body><img src="x"><br><p>Hi</p></body></html>';
  assert.equal(diagnose('index.html', ok).counts.error, 0);
  assert.equal(diagnose('index.html', ok).counts.warning, 0);
  const bad = '<div><p>hello</div></span>';
  const res = diagnose('bad.html', bad);
  assert.ok(res.counts.error >= 1);
  assert.ok(res.counts.warning >= 1);
});

test('diagnostics checks Python indentation, colon, and YAML tabs', () => {
  const py = 'def foo()\n\t pass\n';
  const pyRes = diagnose('main.py', py);
  assert.ok(pyRes.items.some(i => i.code === 'py-colon'));
  assert.ok(pyRes.items.some(i => i.code === 'py-indent'));
  const yamlRes = diagnose('ci.yml', '\tkey: val\n');
  assert.ok(yamlRes.items.some(i => i.code === 'yaml-tab'));
});

test('preview detects kinds and parses Markdown, CSV, and JSON cleanly', () => {
  assert.equal(detectPreviewKind('index.HTML'), 'html');
  assert.equal(detectPreviewKind('logo.svg'), 'svg');
  assert.equal(detectPreviewKind('README.md'), 'markdown');
  assert.equal(detectPreviewKind('data.json'), 'json');
  assert.equal(detectPreviewKind('table.csv'), 'csv');
  assert.equal(detectPreviewKind('main.py'), 'code');

  const blocks = parseMarkdownBlocks('# Title\n\nHello **world** and `code`\n\n- one\n- two\n\n```js\nlet x = 1;\n```\n');
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'p');
  assert.equal(blocks[2].type, 'ul');
  assert.equal(blocks[3].type, 'code');
  const inl = parseInlineTokens('See [Docs](https://example.com) and *hi*');
  assert.ok(inl.some(t => t.type === 'link' && t.label === 'Docs'));
  assert.ok(inl.some(t => t.type === 'em' && t.value === 'hi'));

  const csv = parseDelimited('name,note\n"Alice, A","says ""hi"""\nBob,ok\n', ',');
  assert.deepEqual(csv, [['name', 'note'], ['Alice, A', 'says "hi"'], ['Bob', 'ok']]);

  const j = summarizeJson('{"a":{"b":1}}');
  assert.equal(j.valid, true);
  assert.equal(j.kind, 'object (1 keys)');
  assert.equal(j.depth, 2);
});

test('console executes real workspace commands and refuses unbundled runtimes honestly', async () => {
  let created = null, selected = null, previewed = false;
  const ctx = {
    active: '1',
    docs: [
      { id: '1', name: 'main.js', text: 'const a = 1;\nconst b = 2;', baseline: 'const a = 1;\nconst b = 2;' },
      { id: '2', name: 'bad.json', text: '{bad}', baseline: null },
    ],
    createTab: n => { created = n; },
    selectTab: id => { selected = id; },
    openPreview: () => { previewed = true; },
    gitInspect: async () => ({ files: ['main.js'], log: [{ oid: 'abcdef123456', message: 'Initial' }] }),
  };

  assert.deepEqual(tokenizeCommand('grep "hello world"'), ['grep', 'hello world']);
  const ls = await runConsoleCommand('ls', ctx);
  assert.ok(ls.lines[0].includes('main.js'));
  assert.ok(ls.lines[1].includes('[modified]'));

  const grep = await runConsoleCommand('grep "const b"', ctx);
  assert.ok(grep.lines[0].includes('main.js:2:'));

  const diag = await runConsoleCommand('diag --all', ctx);
  assert.ok(diag.lines.some(l => l.includes('bad.json: 1 error')));

  await runConsoleCommand('new notes.md', ctx);
  assert.equal(created, 'notes.md');
  await runConsoleCommand('open bad.json', ctx);
  assert.equal(selected, '2');
  await runConsoleCommand('preview', ctx);
  assert.equal(previewed, true);

  const gs = await runConsoleCommand('git status', ctx);
  assert.ok(gs.lines.some(l => l.includes('main.js')));

  const py = await runConsoleCommand('python3 main.py', ctx);
  assert.ok(py.lines[0].includes('not installed'));
  assert.ok((await runConsoleCommand('clear', ctx)).clear);
});
