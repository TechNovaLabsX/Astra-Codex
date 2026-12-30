import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { extensionIconPath } from './app/src/main/assets/editor/extensions-50.mjs';
import { EXTENSIONS_DEV, EXTENSIONS_ALL_RC4 } from './app/src/main/assets/editor/extensions-dev.mjs';

const EDITOR = path.resolve('app/src/main/assets/editor');
const ALLOW_RE = /^icons\/(extension|dev-roadmap)\/[a-z0-9-]+\.svg$/;

test('EXTENSIONS_ALL_RC4 has 227 unique opt-in modules with zero eval and valid SVGs', () => {
  assert.equal(EXTENSIONS_DEV.length, 77);
  assert.equal(EXTENSIONS_ALL_RC4.length, 227);
  const src = fs.readFileSync(path.join(EDITOR, 'extensions-dev.mjs'), 'utf8');
  assert.ok(!/\beval\s*\(|new\s+Function\s*\(/.test(src), 'No eval or new Function allowed');

  const ids = new Set();
  for (const ext of EXTENSIONS_ALL_RC4) {
    assert.ok(!ids.has(ext.id), `Duplicate ID: ${ext.id}`);
    ids.add(ext.id);
    assert.equal(ext.defaultInstalled, false, `Expected opt-in for ${ext.id}`);
    const rel = extensionIconPath(ext);
    assert.ok(ALLOW_RE.test(rel), `Invalid icon route: ${rel}`);
    assert.ok(fs.existsSync(path.join(EDITOR, rel)), `Missing SVG: ${rel}`);
  }
});

const FIXTURES = {
  197: '{"name":"astra-demo","version":"1.0.0","dependencies":{"lit":"3.0"}}',
  199: '{"lockfileVersion":3,"packages":{"":{},"node_modules/a":{}}}',
  225: '{"name":"Astra","start_url":"/","display":"standalone","icons":[]}',
  439: '{"openapi":"3.1.0","info":{"title":"Demo","version":"1.0"},"paths":{"/health":{}}}',
  455: '{"ok":true,"count":3}',
  461: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig',
};

// Individual acceptance execution test for ALL 77 new curated developer modules
for (const ext of EXTENSIONS_DEV) {
  test(`DEV EXT #${ext.num} (${ext.id}) runs cleanly`, async () => {
    const res = await ext.run({
      file: { name: 'sample.h', path: 'src/sample.h' },
      files: [{ name: 'utils.mjs', path: 'utils.mjs' }, { name: 'logo.png', path: 'logo.png' }],
      text: FIXTURES[ext.num] || 'def add(a, b):\n    return a + b\nimport sys\nimport math\nprint(math.sqrt(9))\n',
    });
    assert.equal(res?.ok, true, `${ext.id} failed: ${JSON.stringify(res)}`);
    assert.ok(typeof res.value === 'string' && res.value.trim().length > 0, `${ext.id} returned empty value`);
  });
}
