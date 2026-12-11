import test from 'node:test';
import assert from 'node:assert/strict';
import {archive,readArchive,matchTabs,locateBookmark,previewDifference} from './app/src/main/assets/editor/lab-core.mjs';
test('archive strips editor IDs and metadata and round-trips Tamil',()=>{
 const current=[{id:'private-id',secret:'ignore',name:'வணக்கம்.txt',text:'தமிழ்'}];
 const encoded=archive(current);
 assert(!encoded.includes('private-id')&&!encoded.includes('ignore'));
 assert.deepEqual(readArchive(encoded),[{name:'வணக்கம்.txt',text:'தமிழ்'}]);
});
test('archive refuses malformed or oversized payload before import',()=>{
 assert.throws(()=>readArchive('{"kind":"unrelated"}'));
 assert.throws(()=>archive([{name:'../hidden',text:'no'}]));
 assert.throws(()=>archive([{name:'too.txt',text:'a'.repeat(262145)}]));
});
test('search is literal, has case rules, and reports line offsets',()=>{
 const docs=[{id:'a',name:'a.py',text:'zero\nABC [x]\nabc'},{id:'b',name:'b.py',text:'ABC [X]'}];
 assert.equal(matchTabs(docs,'[x]',false).length,2);
 assert.deepEqual(matchTabs(docs,'[x]',true),[{id:'a',name:'a.py',line:1,col:4,len:3,preview:'ABC [x]'}]);
});
test('bookmarks relocate uniquely and refuse ambiguous stale positions',()=>{
 assert.equal(locateBookmark('x\n1\nanchor',{line:1,anchor:'anchor'}),2);
 assert.equal(locateBookmark('anchor\nx\nanchor',{line:1,anchor:'anchor'}),null);
});
test('comparison limits output to the changed range',()=>{
 assert.match(previewDifference('x\nold\nz','x\nnew\nz'),/^Changed range starting at line 2.\n− old\n\+ new$/);
 assert.equal(previewDifference('same','same'),'No changes since the checkpoint.');
});
