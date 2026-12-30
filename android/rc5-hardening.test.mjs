import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getRichCompletions } from './app/src/main/assets/editor/ide-state.mjs';
import { EXTENSIONS_ALL_RC4 } from './app/src/main/assets/editor/extensions-dev.mjs';
import { extensionIconPath } from './app/src/main/assets/editor/extensions-50.mjs';

const base = 'app/src/main/assets/editor/';
const ideApp = fs.readFileSync(base + 'ide-app.mjs', 'utf8');
const mainJava = fs.readFileSync('app/src/main/java/io/technovalabsx/astracodex/MainActivity.java', 'utf8');

test('RC5 completions include classmethod, staticmethod, property for Python and console for JS', () => {
  const pyCl = getRichCompletions('cl', 2, 'py').items.map(i => i.label);
  assert.ok(pyCl.includes('class'));
  assert.ok(pyCl.includes('classmethod'));
  const pySt = getRichCompletions('st', 2, 'py').items.map(i => i.label);
  assert.ok(pySt.includes('staticmethod'));
  const pyProp = getRichCompletions('pr', 2, 'py').items.map(i => i.label);
  assert.ok(pyProp.includes('print'));
  assert.ok(pyProp.includes('property'));
  const jsCon = getRichCompletions('con', 3, 'js').items.map(i => i.label);
  assert.ok(jsCon.includes('console'));
  assert.ok(jsCon.includes('console.log'));
});

test('RC5 suggest popup uses real DOM caret mirror div instead of fixed char-width heuristic', () => {
  assert.match(ideApp, /function measureTextareaCaret\(ta, pos\)/);
  assert.match(ideApp, /measureTextareaCaret\(ta, ta\.selectionStart \|\| 0\)/);
  assert.doesNotMatch(ideApp, /charW = fSize \* 0\.62/);
});

test('RC5 MainActivity onShowFileChooser normalizes comma-separated MIMEs and keeps EXTRA_ALLOW_MULTIPLE', () => {
  assert.match(mainJava, /EXTRA_ALLOW_MULTIPLE, true/);
  assert.match(mainJava, /entry\.split\(","\)/);
  assert.match(mainJava, /EXTRA_MIME_TYPES/);
});

test('RC5 all 227 opt-in modules resolve to real bundled example SVGs', () => {
  assert.equal(EXTENSIONS_ALL_RC4.length, 227);
  for (const ext of EXTENSIONS_ALL_RC4) {
    const iconRel = extensionIconPath(ext);
    assert.ok(fs.existsSync(base + iconRel), `missing icon ${iconRel}`);
    const exRel = iconRel.replace(/^icons\/(?:extension|dev-roadmap)\//, 'examples/');
    assert.ok(fs.existsSync(base + exRel), `missing example ${exRel}`);
  }
});

test('RC5 AI composer supports Ctrl+Enter submit and closes attachment popover on pick', () => {
  assert.match(ideApp, /#ai-form'\)\?\.requestSubmit\(\)/);
  assert.match(ideApp, /ai-ctx-popover/);
  assert.match(ideApp, /pop\.hidden = true; \$\('#ai-attach-btn'\)\?\.setAttribute\('aria-expanded', 'false'\);/);
});
