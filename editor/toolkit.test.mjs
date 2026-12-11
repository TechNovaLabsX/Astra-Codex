import test from 'node:test';
import assert from 'node:assert/strict';
import {tools,useTool} from './app/src/main/assets/editor/toolkit.mjs';
const inputCases=[
 ['trim','hello  \nbye\t','hello\nbye'],
 ['blank','a\n \n\nb','a\nb'],['collapse','a\n\n\n\nb','a\n\nb'],['dedupe','a\nb\na','a\nb'],
 ['spaces','\tfoo\n\t\tbar','    foo\n        bar'],['sort','b\na','a\nb'],['reverse','one\ntwo','two\none'],
 ['number','a\nb','1. a\n2. b'],['quote','A\nB','> A\n> B'],
 ['pretty','{"z":1}', '{\n  "z": 1\n}'],['minify','{ "z": 1 }','{"z":1}'],
 ['jsonsort','{"z":1,"a":2}','{\n  "a": 2,\n  "z": 1\n}'],['jsoncheck','null','Valid JSON.'],
 ['jsonshape','{"x":[1]}','JSON object keys (1)\nx'],['csv','[{"a":1,"b":"comma, here"}]','a,b\n1,"comma, here"'],
 ['tsv','name\tcity\nAnu\tChennai','[\n  {\n    "name": "Anu",\n    "city": "Chennai"\n  }\n]'],
 ['urlenc','a b','a%20b'],['urldec','%E2%9C%93','✓'],['base64','✓','4pyT'],['unbase64','4pyT','✓'],
 ['escape','<&>"','&lt;&amp;&gt;&quot;'],['unescape','&lt;&#39;','<\''],
 ['stats','a b','3 UTF-16 code units\n3 Unicode code points\n3 UTF-8 bytes\n1 lines\n2 words'],
 ['doctor','x  ','Trailing whitespace: 1\nLines over 100 characters: none\nMixed indentation: none\nInvisible directional characters: none'],
 ['unicode','✓','U+2713  "✓"'],
 ['hash','abc','ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad']
];
assert.deepEqual(inputCases.map(x=>x[0]).sort(),tools.map(t=>t[0]).sort());
for(const [id,input,expected] of inputCases)test(id,async()=>assert.equal((await useTool(id,input)).value,expected));
test('format errors and malformed encodings reject without changing text',async()=>{
 await assert.rejects(useTool('jsoncheck','{'));
 await assert.rejects(useTool('urldec','%FF'));
 await assert.rejects(useTool('unbase64','///='));
 await assert.rejects(useTool('tsv','a\ta\n1\t2'));
 assert.equal((await useTool('csv','[{"a":"=1+1"}]')).value,"a\n'=1+1");
});
