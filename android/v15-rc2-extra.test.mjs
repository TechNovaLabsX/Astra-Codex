import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { runConsoleCommand } from './app/src/main/assets/editor/console.mjs';
import { EXTENSIONS_150, extensionIconPath } from './app/src/main/assets/editor/extensions-50.mjs';

const EDITOR = path.resolve('app/src/main/assets/editor');

test('console.mjs daily workspace commands work truthfully', async () => {
  const ctx = {
    active: 'a',
    docs: [
      { id: 'a', name: 'a.txt', path: 'src/a.txt', text: 'beta\nalpha\nalpha\ngamma', baseline: 'beta\nalpha\nalpha\ngamma' },
      { id: 'b', name: 'b.txt', path: 'src/b.txt', text: 'beta\nALPHA\nalpha\ndelta', baseline: '' },
    ],
  };
  assert.deepEqual((await runConsoleCommand('echo hello world', ctx)).lines, ['hello world']);
  assert.ok((await runConsoleCommand('tree', ctx)).lines.some(l => l.includes('src/a.txt')));
  assert.ok((await runConsoleCommand('du', ctx)).lines[0].includes('bytes across 2 file(s)'));
  assert.deepEqual((await runConsoleCommand('find b.txt', ctx)).lines, ['src/b.txt']);
  assert.ok((await runConsoleCommand('stat b.txt', ctx)).lines.some(l => l.includes('modified')));
  assert.equal((await runConsoleCommand('head -n 2 a.txt', ctx)).lines.length, 2);
  assert.equal((await runConsoleCommand('tail -n 2 a.txt', ctx)).lines.length, 2);
  assert.equal((await runConsoleCommand('sort a.txt', ctx)).lines[0], 'alpha');
  assert.equal((await runConsoleCommand('uniq a.txt', ctx)).lines.length, 3);
  assert.ok((await runConsoleCommand('diff a.txt b.txt', ctx)).lines.some(l => l.startsWith('- 2:')));
  const rt = (await runConsoleCommand('runtimes', ctx)).lines.join('\n');
  assert.ok(rt.includes('MicroPython v1.24.1') && rt.includes('NOT CPython') && rt.includes('UNAVAILABLE'));
});

test('catalog-roadmap.json has 273 remaining planned specs disjoint from implemented modules', () => {
  const road = JSON.parse(fs.readFileSync(path.join(EDITOR, 'catalog-roadmap.json'), 'utf8'));
  assert.equal(road.length, 273);
  const nums = new Set(road.map(x => x.num));
  assert.equal(nums.size, 273);
  assert.ok(road.every(x => x.availability === 'planned' && x.num >= 151 && x.num <= 500));
});

test('All 150 extension example SVGs exist and match MainActivity allowlist', () => {
  const re = /^examples\/[a-z0-9-]+\.svg$/;
  for (const ext of EXTENSIONS_150) {
    const exRel = extensionIconPath(ext).replace('icons/extension/', 'examples/');
    assert.ok(re.test(exRel), `Disallowed example route: ${exRel}`);
    const full = path.join(EDITOR, exRel);
    assert.ok(fs.existsSync(full), `Missing example SVG: ${exRel}`);
  }
});

test('Owner-approved developer-photo.png is present and valid PNG', () => {
  const buf = fs.readFileSync(path.join(EDITOR, 'developer-photo.png'));
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(buf.length > 50_000 && buf.length < 300_000);
});
