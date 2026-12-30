import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EXTENSIONS_100, EXTENSION_CATEGORIES, validateExtension100Entry } from './app/src/main/assets/editor/extensions-100.mjs';
import {
  AI_PROVIDER_PRESETS, redactSecrets, hostFromEndpoint, buildSystemPrompt,
  buildContextBundle, parseAgentProposal, computeCompactDiff, splitMarkdownCodeBlocks
} from './app/src/main/assets/editor/ai-agent.mjs';
import {
  buildZipBytes, parseZipBytes, sortLines, trimTrailingSpaces, convertTextCase,
  convertColor, convertUnit, convertTimestamp, generateUuid, testRegex
} from './app/src/main/assets/editor/editor-tools.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SVG_DIR = path.join(ROOT, 'app/src/main/assets/editor/design/icons/svg');

test('EXTENSIONS_100 has exactly 100 unique numbered valid Astra-native modules', () => {
  assert.equal(EXTENSIONS_100.length, 100);
  const nums = new Set();
  const ids = new Set();
  const names = new Set();
  const validCategories = new Set(EXTENSION_CATEGORIES.filter(c => c !== 'All'));
  const validAvail = new Set(['ready', 'diagnostic-only', 'requires-package', 'requires-ai']);

  for (const ext of EXTENSIONS_100) {
    assert.equal(validateExtension100Entry(ext), true, `Invalid schema on ${ext?.id}`);
    assert.equal(nums.has(ext.num), false, `Duplicate num ${ext.num}`);
    assert.equal(ids.has(ext.id), false, `Duplicate id ${ext.id}`);
    assert.equal(names.has(ext.name), false, `Duplicate name ${ext.name}`);
    assert.equal(validCategories.has(ext.category), true, `Unknown category ${ext.category} on ${ext.id}`);
    assert.equal(validAvail.has(ext.availability), true, `Unknown availability ${ext.availability} on ${ext.id}`);
    nums.add(ext.num);
    ids.add(ext.id);
    names.add(ext.name);

    const iconFile = path.join(SVG_DIR, `${ext.icon}.svg`);
    assert.equal(fs.existsSync(iconFile), true, `Missing SVG icon "${ext.icon}.svg" for #${ext.num} (${ext.id})`);
  }
  for (let i = 1; i <= 100; i++) {
    assert.equal(nums.has(i), true, `Missing extension number ${i}`);
  }
});

test('Every single extension 01..100 executes run(ctx) cleanly with real output', async () => {
  const sampleFiles = [
    { id: '1', path: 'main.py', name: 'main.py', text: 'def greet(n):\n    return n\nprint(greet(1))\n' },
    { id: '2', path: 'data.json', name: 'data.json', text: '{"b":2,"a":1}' },
    { id: '3', path: 'notes.csv', name: 'notes.csv', text: 'name,score\nAsha,95\nRaj,88\n' },
    { id: '4', path: 'README.md', name: 'README.md', text: '# Hello\n\nBody text\n' },
  ];
  for (const ext of EXTENSIONS_100) {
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
    const ctx = {
      text: sampleText,
      name: ext.id.includes('json') ? 'data.json' : 'main.py',
      path: ext.id.includes('json') ? 'data.json' : 'main.py',
      files: sampleFiles,
      activeFile: sampleFiles[0],
      exec: () => {},
    };
    const res = await ext.run(ctx);
    assert.equal(res?.ok, true, `Extension #${ext.num} (${ext.id}) did not return ok:true`);
    assert.ok(res.value !== undefined && res.value !== null && String(res.value).length > 0,
      `Extension #${ext.num} (${ext.id}) returned empty value`);
  }
});

test('AI agent helpers: presets, redaction, HTTPS host extraction, context bundle, diffs, and traversal rejection', () => {
  assert.equal(hostFromEndpoint(AI_PROVIDER_PRESETS.gemini.endpoint), 'generativelanguage.googleapis.com');
  assert.equal(hostFromEndpoint(AI_PROVIDER_PRESETS.openai.endpoint), 'api.openai.com');
  assert.equal(hostFromEndpoint('http://insecure.example.com/v1'), '');
  assert.equal(hostFromEndpoint('not-a-url'), '');

  const scrubbed = redactSecrets('key=sk-1234567890abcdefghijklmnop AIzaSyABCDEFGHIJKLMNOPQRSTUV Authorization: Bearer tok_1234567890abcdefgh');
  assert.equal(scrubbed.includes('sk-123456'), false);
  assert.equal(scrubbed.includes('AIzaSyABC'), false);
  assert.equal(scrubbed.includes('tok_123456'), false);

  assert.match(buildSystemPrompt('agent'), /astra-agent/);
  assert.match(buildSystemPrompt('ask'), /MicroPython v1\.24\.1/);

  const ctx = buildContextBundle({
    activeFile: { path: 'src/app.py', text: 'x = 1 # sk-1234567890abcdefghijklmnop' },
    diagnostics: [{ severity: 'error', code: 'E01', line: 1, col: 1, message: 'boom' }],
    lastOutput: 'Traceback line 1',
    files: [{ path: 'src/app.py' }, { path: 'README.md' }],
    includeFile: true,
    includeDiagnostics: true,
    includeOutput: true,
    includeTree: true,
  });
  assert.equal(ctx.hasProjectData, true);
  assert.equal(ctx.manifest.length, 4);
  assert.equal(ctx.text.includes('sk-123456'), false);

  const rawAgent = [
    'I will fix main.py and add a helper.',
    '```astra-agent',
    JSON.stringify({
      summary: 'Fix print and block traversal',
      edits: [
        { path: 'src/main.py', action: 'update', content: 'print("fixed")\n' },
        { path: '../evil.sh', action: 'create', content: 'rm -rf /' },
        { path: '/etc/passwd', action: 'update', content: 'nope' },
      ],
      commands: ['ls', 'line1\nline2'],
    }),
    '```',
  ].join('\n');
  const parsed = parseAgentProposal(rawAgent);
  assert.equal(parsed.parseError, null);
  assert.equal(parsed.proposal.edits.length, 1);
  assert.equal(parsed.proposal.edits[0].path, 'src/main.py');
  assert.equal(parsed.proposal.commands.length, 1);
  assert.equal(parsed.proposal.commands[0], 'ls');

  const diff = computeCompactDiff('a\nb\nc', 'a\nB\nc');
  assert.equal(diff.some(d => d.kind === 'del' && d.text.includes('b')), true);
  assert.equal(diff.some(d => d.kind === 'add' && d.text.includes('B')), true);

  const parts = splitMarkdownCodeBlocks('Intro\n```py\nprint(1)\n```\nOutro');
  assert.equal(parts.length, 3);
  assert.equal(parts[1].type, 'code');
  assert.equal(parts[1].lang, 'py');
  assert.equal(parts[1].value, 'print(1)');
});

test('Safe ZIP round-trip, traversal/drive rejection, and editor text/dev helpers', async () => {
  const inputFiles = [
    { path: 'src/hello.py', text: 'print("தமிழ் Hello")\n' },
    { path: 'web/index.html', text: '<h1>Astra</h1>' },
  ];
  const zip = buildZipBytes(inputFiles);
  const out = await parseZipBytes(zip);
  assert.equal(out.length, 2);
  assert.equal(out[0].path, 'src/hello.py');
  assert.equal(out[0].text, 'print("தமிழ் Hello")\n');
  assert.equal(out[1].path, 'web/index.html');

  // Craft a malicious central directory entry with Windows drive prefix and traversal
  const badDrive = buildZipBytes([{ path: 'C:evil.txt', text: 'bad' }]);
  await assert.rejects(() => parseZipBytes(badDrive), /Rejected unsafe ZIP entry path/);

  const badDotDot = buildZipBytes([{ path: '../secret.txt', text: 'bad' }]);
  await assert.rejects(() => parseZipBytes(badDotDot), /Rejected unsafe ZIP entry path/);

  assert.equal(sortLines('c\na\nb'), 'a\nb\nc');
  assert.equal(sortLines('a\nb\nc', true), 'c\nb\na');
  assert.equal(trimTrailingSpaces('hi   \nbye\t '), 'hi\nbye');
  assert.equal(convertTextCase('hello world', 'upper'), 'HELLO WORLD');
  assert.equal(convertTextCase('HELLO WORLD', 'lower'), 'hello world');
  assert.equal(convertTextCase('hello world', 'title'), 'Hello World');
  assert.equal(convertTextCase('helloWorld', 'snake'), 'hello_world');
  assert.equal(convertTextCase('hello_world', 'camel'), 'helloWorld');

  const color = convertColor('#007ACC');
  assert.equal(color.hex, '#007ACC');
  assert.equal(color.rgb, 'rgb(0, 122, 204)');
  assert.match(color.hsl, /^hsl\(/);

  assert.equal(convertUnit(16, 'px', 'rem'), 1);
  assert.equal(convertUnit(1, 'rem', 'px'), 16);
  assert.equal(convertUnit(0, 'c', 'f'), 32);

  const ts = convertTimestamp('2026-01-01T00:00:00Z');
  assert.equal(ts.iso, '2026-01-01T00:00:00.000Z');
  assert.match(generateUuid(), /^[0-9a-f-]{36}$/i);

  const rx = testRegex('\\d+', 'g', 'a12 b345');
  assert.equal(rx.length, 2);
  assert.equal(rx[0].match, '12');
  assert.equal(rx[1].match, '345');
});
