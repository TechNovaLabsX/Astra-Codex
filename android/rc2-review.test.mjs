import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateEntryName,detectLanguage,buildFileTree} from './app/src/main/assets/editor/ide-state.mjs';
const base='app/src/main/assets/editor/';
const app=fs.readFileSync(base+'ide-app.mjs','utf8');
const html=fs.readFileSync(base+'index.html','utf8');
const native=fs.readFileSync('app/src/main/java/io/technovalabsx/astracodex/MainActivity.java','utf8');
test('fresh names are blank, extension determines language',()=>{
  assert.equal(validateEntryName(''), 'Enter a valid name.');
  assert.equal(detectLanguage('notes'),'Plain text');assert.equal(detectLanguage('Main.java'),'Java');assert.equal(detectLanguage('main.py'),'Python');
  assert.match(app,/astraPrompt\(mode === 'new-folder' \? 'Folder name' : 'File name', f\?\.name \|\| ''/);
});
test('strict name validation rejects conflict, traversal and invalid characters',()=>{
 for(const a of ['..','.','a/b','a\\b','a:b','a?b']) assert.ok(validateEntryName(a));
 assert.ok(validateEntryName('DATA','src',[],['src/data']));
 assert.ok(validateEntryName('Main.py','src',[{id:'a',path:'src/main.py'}],[]));
 assert.equal(validateEntryName('main.py','src',[{id:'a',path:'src/main.py'}],[],'a'),'');
});
test('new folder button discards DOM event and empty folder is displayed',()=>{
 assert.match(app,/exp-new-folder'\)\.onclick = \(\) => promptNewFolder\(\)/);
 assert.equal(buildFileTree(['Empty'],[])[0].name,'Empty');
});
test('normal local Save does not open Save As',()=>{
 const body=app.slice(app.indexOf('function saveActive()'),app.indexOf('function saveAsActive()'));
 assert.doesNotMatch(body,/saveAsActive\(/);assert.match(body,/persistWorkspace\(\)/);assert.match(body,/saveToUri/);
});
test('first-launch native notification permission guarded by preference',()=>{
 assert.match(native,/requestFirstLaunchNotificationPermission/);assert.match(native,/notification_prompted/);
 assert.match(app,/requestFirstLaunchNotificationPermission\?\.\(\)/);
});
test('system bars not hidden on modern Android, Google and approved photo present',()=>{
 assert.match(native,/setDecorFitsSystemWindows\(false\)/);assert.match(native,/ctrl.show\(/);
 assert.match(html,/Sign in with Google/);assert.ok(fs.existsSync(base+'developer-photo.png'));
});
test('extension icons do not have original tile frame',()=>{
 const paths=fs.readdirSync(base+'icons/extension').filter(x=>x.endsWith('.svg'));assert.equal(paths.length,150);
 for(const x of paths)assert.doesNotMatch(fs.readFileSync(base+'icons/extension/'+x,'utf8'),/<rect x="2" y="2" width="60" height="60"/);
});
test('file copy/cut/paste menu and minimap are wired',()=>{
 assert.match(app,/bindFileMenu\(row,n\)/);assert.match(app,/async function pasteFile/);assert.match(app,/kind:'paste-file'/);assert.match(app,/minimap: true/);
});
