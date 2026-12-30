import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EXTENSIONS_DEV,EXTENSIONS_ALL_RC4} from './app/src/main/assets/editor/extensions-dev.mjs';
import {extensionIconPath} from './app/src/main/assets/editor/extensions-50.mjs';
const base='app/src/main/assets/editor/';
const js=fs.readFileSync(base+'ide-app.mjs','utf8');
const html=fs.readFileSync(base+'index.html','utf8');
test('77 developer modules have their own usage example instead of the icon fallback',()=>{
 assert.equal(EXTENSIONS_DEV.length,77);
 for(const ext of EXTENSIONS_DEV){const relative=extensionIconPath(ext).replace(/^icons\/(?:extension|dev-roadmap)\//,'examples/');
 assert.ok(fs.existsSync(base+relative),relative);assert.match(fs.readFileSync(base+relative,'utf8'),/ACTUAL SOURCE FIXTURE OUTPUT/);}
 assert.ok(js.includes("extensionIconPath(ext).replace(/^icons\\/(?:extension|dev-roadmap)\\//, 'examples/')"));
});
test('recommendation state handles string ID and ext objects',()=>{
 assert.ok(js.includes('state.ext100Prefs[typeof ext === "string" ? ext : ext?.id]'));
 const ids=new Set(EXTENSIONS_ALL_RC4.map(x=>x.id));
 for(const m of js.match(/const LANG_REC_MAP = \{[\s\S]*?\};/)[0].matchAll(/'([^']+)'/g))assert.ok(ids.has(m[1]),m[1]);
});
test('visible image and any-file input actions use actual picker',()=>{
 assert.match(html,/class="ai-direct-pick" data-ai-pick="image\/\*"/);
 assert.match(html,/class="ai-direct-pick" data-ai-pick="\*\/\*"/);
 assert.match(html,/id="ai-file-picker" multiple/);
});
test('cancelled or unavailable AI send retains draft and does not silently omit image',()=>{
 assert.match(js,/Image transport is unavailable/);
 assert.match(js,/Your message and attachments are retained/);
 assert.match(js,/Remove unsupported attachments/);
});
test('IME composition avoids accepting autocomplete Enter',()=>{
 assert.match(js,/if \(e\.isComposing \|\| e\.keyCode === 229\) return/);
 assert.match(js,/compositionend/);
});
