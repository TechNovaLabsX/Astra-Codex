import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { getRichCompletions } from './app/src/main/assets/editor/ide-state.mjs';

const EDITOR = path.resolve('app/src/main/assets/editor');

test('getRichCompletions returns ranked objects with kind, detail, insertText, and offsets', () => {
  const py = getRichCompletions('my_class_var = 1\ncl', 19, 'py');
  assert.equal(py.prefix, 'cl');
  assert.equal(py.start, 17);
  assert.equal(py.end, 19);
  assert.equal(py.items[0].label, 'class');
  assert.equal(py.items[0].kind, 'keyword');

  const java = getRichCompletions('Sys', 3, 'java');
  assert.equal(java.items[0].label, 'System');
  assert.equal(java.items[0].kind, 'builtin');

  const cpp = getRichCompletions('std', 3, 'cpp');
  assert.ok(cpp.items.some(i => i.label === 'std::'));

  const unknown = getRichCompletions('myLocalVar\nmyL', 14, 'unknownext');
  assert.deepEqual(unknown.items.map(i => i.label), ['myLocalVar']);
  assert.equal(unknown.items[0].kind, 'symbol');
});

test('36 remaining curated developer roadmap entries and SVGs exist and match MainActivity allowlist', () => {
  const items = JSON.parse(fs.readFileSync(path.join(EDITOR, 'developer-roadmap.json'), 'utf8'));
  assert.equal(items.length, 36);
  const re = /^icons\/dev-roadmap\/[a-z0-9-]+\.svg$/;
  const ids = new Set();
  for (const it of items) {
    assert.ok(!ids.has(it.id), `Duplicate ID: ${it.id}`);
    ids.add(it.id);
    assert.equal(it.availability, 'planned');
    assert.ok(re.test(it.icon), `Disallowed icon path: ${it.icon}`);
    assert.ok(fs.existsSync(path.join(EDITOR, it.icon)), `Missing SVG: ${it.icon}`);
  }
});

test('RC3 native bridges and multi-file picker contracts are wired', () => {
  const java = fs.readFileSync('app/src/main/java/io/technovalabsx/astracodex/MainActivity.java', 'utf8');
  const html = fs.readFileSync(path.join(EDITOR, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(EDITOR, 'ide-app.mjs'), 'utf8');

  assert.match(java, /EXTRA_ALLOW_MULTIPLE/);
  assert.match(java, /getClipData\(\)/);
  assert.match(java, /copyToClipboard/);
  assert.match(java, /readClipboard/);
  assert.match(java, /sendAiRequestWithAttachments/);
  assert.match(java, /dev-roadmap/);
  assert.match(html, /id="ai-file-picker"[^>]*multiple/);
  assert.match(html, /id="lang-rec-banner"/);
  assert.match(js, /positionSuggestNearCaret/);
  assert.match(js, /adjustEditorFontSize/);
  assert.match(js, /astraCopyText/);
  assert.match(js, /sendAiRequestWithAttachments/);
  assert.match(js, /!pending\.hasNewAttachments/);
});
