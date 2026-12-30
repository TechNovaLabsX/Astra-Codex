import test from 'node:test';
import assert from 'node:assert/strict';
import {getCompletions} from './app/src/main/assets/editor/ide-state.mjs';
for (const [ext,prefix,expected] of [
 ['py','cl','class'],['py','pr','print'],['java','Sys','System'],['cpp','std','std::'],
 ['go','fu','func'],['rb','de','def'],['cs','Con','Console'],['sh','ec','echo'],
 ['rs','str','struct'],['dart','pr','print'],['swift','fu','func'],['lua','lo','local'],
 ['PHP','ec','echo'],['cxx','std','std::'],['bash','ec','echo'],
]) test(`autocomplete ${ext}: ${prefix} → ${expected}`,()=>assert.ok(getCompletions(prefix,prefix.length,ext).items.includes(expected)));
test('unregistered language does not receive JavaScript keywords',()=>assert.deepEqual(getCompletions('con',3,'unknown').items,[]));
test('unknown language still suggests local identifier',()=>assert.ok(getCompletions('customValue\ncus',15,'txt').items.includes('customValue')));
