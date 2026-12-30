import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  clampPanels,
  clampBottomHeight,
  closeTabState,
  completeOpen,
  DEFAULT_NOTIFICATION_PREFS,
  makeEventBus,
} from './app/src/main/assets/editor/astra-events.mjs';
import { EXTENSIONS_50, EXTENSIONS_150, EXTENSION_CATEGORIES_150, extensionIconPath } from './app/src/main/assets/editor/extensions-50.mjs';

const EDITOR_DIR = path.resolve('app/src/main/assets/editor');
const SVG_ROUTE_RE = /^icons\/(action|languages|extension)\/[a-z0-9-]+\.svg$/;

test('clampPanels leaves at least 300px for center editor on desktop landscape', () => {
  const out = clampPanels({ width: 900, rail: 32, leftOpen: true, rightOpen: true, left: 260, right: 260 });
  assert.equal(out.leftOverlay, false);
  assert.equal(out.rightOverlay, false);
  assert.ok(out.left + out.right <= 900 - 32 - 300);
  assert.ok(out.editor >= 300);
});

test('clampPanels switches sidebars to overlay on narrow phone widths', () => {
  const out = clampPanels({ width: 640, rail: 32, leftOpen: true, rightOpen: true, left: 260, right: 280 });
  assert.equal(out.rightOverlay, true);
  assert.ok(out.editor >= 300);
});

test('clampBottomHeight bounds bottom console height between min and safe editor space', () => {
  assert.equal(clampBottomHeight(400, 10), 70);
  assert.ok(clampBottomHeight(400, 999) <= 400 - 110);
  assert.equal(clampBottomHeight(400, 160), 160);
});

test('closeTabState returns empty active when last tab is closed', () => {
  const s = closeTabState(['__welcome__'], '__welcome__', '__welcome__');
  assert.deepEqual(s.tabs, []);
  assert.equal(s.active, null);
});

test('completeOpen dismisses Welcome even when SAF folder is empty', () => {
  const s = completeOpen({ tabs: ['__welcome__'], active: '__welcome__' }, null, true, '__welcome__');
  assert.deepEqual(s.tabs, []);
  assert.equal(s.active, null);
});

test('makeEventBus deduplicates repeated IDs and redacts API keys and URL secrets', () => {
  const toasts = [];
  const sys = [];
  const bus = makeEventBus({
    onToast: (ev) => toasts.push(ev),
    onSystem: (ev) => sys.push(ev),
    systemAllowed: () => true,
    enabled: () => true,
  });

  const a = bus.emit({ id: 'run-1', type: 'run-done', category: 'runtime', severity: 'ok', publicMessage: 'Done sk-1234567890abcdef12345' });
  const b = bus.emit({ id: 'run-1', type: 'run-done', category: 'runtime', severity: 'ok', publicMessage: 'Duplicate' });
  assert.equal(a, true);
  assert.equal(b, false);
  assert.equal(toasts.length, 1);
  assert.equal(sys.length, 1);
  assert.ok(!toasts[0].message.includes('sk-1234567890'), 'Secret leaked in toast');
  assert.ok(toasts[0].message.includes('[redacted]'));
  assert.equal(DEFAULT_NOTIFICATION_PREFS.welcomeToast, true);
});

test('EXTENSIONS_150 contains 150 unique opt-in modules (0 defaultInstalled)', () => {
  assert.equal(EXTENSIONS_50.length, 50);
  assert.equal(EXTENSIONS_150.length, 150);
  assert.ok(EXTENSION_CATEGORIES_150.length >= 10);

  const ids = new Set();
  const nums = new Set();
  for (const ext of EXTENSIONS_150) {
    assert.ok(!ids.has(ext.id), `Duplicate ID: ${ext.id}`);
    assert.ok(!nums.has(ext.num), `Duplicate num: ${ext.num}`);
    assert.equal(ext.defaultInstalled, false, `Expected opt-in defaultInstalled=false for ${ext.id}`);
    assert.equal(ext.defaultEnabled, false, `Expected opt-in defaultEnabled=false for ${ext.id}`);
    ids.add(ext.id);
    nums.add(ext.num);
  }
});

test('Every extension 1..150 resolves to an existing unique SVG matching MainActivity allowlist', () => {
  const seenPaths = new Set();
  const missing = [];
  const invalid = [];

  for (const ext of EXTENSIONS_150) {
    const rel = extensionIconPath(ext);
    if (!SVG_ROUTE_RE.test(rel)) invalid.push(`${ext.id} -> ${rel}`);
    assert.ok(!seenPaths.has(rel), `Duplicate icon path: ${rel}`);
    seenPaths.add(rel);
    const full = path.join(EDITOR_DIR, rel);
    if (!fs.existsSync(full)) {
      missing.push(`${ext.id} -> ${rel}`);
      continue;
    }
    const svg = fs.readFileSync(full, 'utf8');
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `Invalid SVG content: ${rel}`);
  }
  assert.deepEqual(invalid, [], `Paths rejected by MainActivity allowlist: ${invalid.join(', ')}`);
  assert.deepEqual(missing, [], `Missing extension SVG files: ${missing.join(', ')}`);
});

test('All 50 new extensions (#101..#150) execute bounded local run(ctx) cleanly with zero eval', async () => {
  const src = fs.readFileSync(path.join(EDITOR_DIR, 'extensions-50.mjs'), 'utf8');
  assert.ok(!/\beval\s*\(|new\s+Function\s*\(/.test(src), 'extensions-50.mjs must not use eval or new Function');

  for (const ext of EXTENSIONS_50) {
    assert.equal(typeof ext.run, 'function', `${ext.id} missing run()`);
    const res = await ext.run({
      file: { name: 'sample.py', path: 'src/sample.py', text: 'def greet(x):\n    return x\n' },
      files: [{ name: 'sample.py', path: 'src/sample.py', text: 'def greet(x):\n    return x\n' }],
      text: 'def greet(x):\n    return x\n',
      input: '{"a":1}',
      exec: () => {},
    });
    assert.equal(res?.ok, true, `${ext.id} returned ok=${res?.ok}`);
    assert.ok(typeof res.value === 'string' && res.value.length > 0, `${ext.id} returned empty value`);
  }
});
