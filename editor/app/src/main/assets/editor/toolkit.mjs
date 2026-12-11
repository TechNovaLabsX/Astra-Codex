const rows=s=>s.split('\n');
const join=xs=>xs.join('\n');
const tabs=s=>s.replace(/^\t+/gm,t=>'    '.repeat(t.length));
function objectSort(value){if(Array.isArray(value))return value.map(objectSort);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,objectSort(value[k])]));return value;}
function textStats(s){return [s.length+' UTF-16 code units',[...s].length+' Unicode code points',new TextEncoder().encode(s).length+' UTF-8 bytes',rows(s).length+' lines',(s.match(/\S+/g)?.length??0)+' words'].join('\n');}
function audit(s){
 const lines=rows(s),trailing=[],long=[],indent=[],controls=[];
 for(const [i,l] of lines.entries()){
  if(/[ \t]+$/.test(l))trailing.push(i+1);
  if([...l].length>100)long.push(i+1);
  const white=l.match(/^[ \t]+/)?.[0];if(white&&white.includes(' ')&&white.includes('\t'))indent.push(i+1);
  if(/[\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(l))controls.push(i+1);
 }
 return [['Trailing whitespace',trailing],['Lines over 100 characters',long],['Mixed indentation',indent],['Invisible directional characters',controls]]
  .map(([label,x])=>label+': '+(x.length?x.slice(0,12).join(', ')+(x.length>12?'…':''):'none')).join('\n');
}
function jsonShape(value){
 if(Array.isArray(value))return 'JSON array · '+value.length+' entries';
 if(value===null)return 'JSON null';
 if(typeof value==='object')return 'JSON object keys ('+Object.keys(value).length+')\n'+Object.keys(value).slice(0,50).join('\n');
 return 'JSON '+typeof value;
}
const html={ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const rev=Object.fromEntries(Object.entries(html).map(([k,v])=>[v,k]));
const csvEscape=v=>{let t=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);if(typeof v==='string'&&/^\s*[=+\-@]/.test(t))t="'"+t;return /[",\n\r]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;};
function toCSV(s){
 const data=JSON.parse(s);
 if(!Array.isArray(data)||!data.length||data.some(x=>!x||Array.isArray(x)||typeof x!=='object'))throw Error('Use a JSON array of objects.');
 const keys=[...new Set(data.flatMap(Object.keys))];
 if(!keys.length)throw Error('The objects have no columns.');
 return [keys.map(csvEscape).join(','),...data.map(row=>keys.map(k=>csvEscape(Object.hasOwn(row,k)?row[k]:null)).join(','))].join('\n');
}
function parseTSV(s){
 const lines=rows(s.replace(/\n$/,'')).map(x=>x.split('\t'));
 const [keys,...body]=lines;
 if(!keys.length||keys.some(k=>!k.trim())||new Set(keys).size!==keys.length||body.some(r=>r.length!==keys.length))throw Error('Use unique tab-separated headings and equal-width rows.');
 return JSON.stringify(body.map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]]))),null,2);
}
function decode64(s){
 const compact=s.replace(/\s/g,'');
 if(!/^[A-Za-z0-9+/]*={0,2}$/.test(compact))throw Error('Not valid Base64.');
 return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(compact),c=>c.charCodeAt(0)));
}
function encode64(s){return btoa(Array.from(new TextEncoder().encode(s),b=>String.fromCharCode(b)).join(''));}
function point(s){
 return [...s].slice(0,64).map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')+'  '+JSON.stringify(c)).join('\n');
}
async function fingerprint(s){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
export const tools=[
 ['trim','Trim trailing spaces','Clean','edit',s=>s.replace(/[ \t]+$/gm,'')],
 ['blank','Remove empty lines','Clean','edit',s=>join(rows(s).filter(x=>x.trim()))],
 ['collapse','Collapse blank runs','Clean','edit',s=>s.replace(/(?:\n[ \t]*){3,}/g,'\n\n')],
 ['dedupe','Deduplicate lines','Clean','edit',s=>join([...new Set(rows(s))])],
 ['spaces','Tabs to four spaces','Clean','edit',tabs],
 ['sort','Sort lines','Lines','edit',s=>join(rows(s).sort())],
 ['reverse','Reverse line order','Lines','edit',s=>join(rows(s).reverse())],
 ['number','Number lines as text','Lines','edit',s=>join(rows(s).map((l,i)=>(i+1)+'. '+l))],
 ['quote','Quote each line','Lines','edit',s=>join(rows(s).map(l=>'> '+l))],
 ['pretty','Pretty-print JSON','Data','edit',s=>JSON.stringify(JSON.parse(s),null,2)],
 ['minify','Minify JSON','Data','edit',s=>JSON.stringify(JSON.parse(s))],
 ['jsonsort','Sort JSON keys','Data','edit',s=>JSON.stringify(objectSort(JSON.parse(s)),null,2)],
 ['jsoncheck','Validate JSON','Data','report',s=>{JSON.parse(s);return 'Valid JSON.';}],
 ['jsonshape','Inspect JSON shape','Data','report',s=>jsonShape(JSON.parse(s))],
 ['csv','JSON array to CSV','Data','edit',toCSV],
 ['tsv','TSV table to JSON','Data','edit',parseTSV],
 ['urlenc','Percent-encode text','Encode','edit',encodeURIComponent],
 ['urldec','Decode percent escapes','Encode','edit',decodeURIComponent],
 ['base64','Encode UTF-8 as Base64','Encode','edit',encode64],
 ['unbase64','Decode Base64 to UTF-8','Encode','edit',decode64],
 ['escape','Escape HTML characters','Encode','edit',s=>s.replace(/[&<>"']/g,c=>html[c])],
 ['unescape','Decode basic HTML entities','Encode','edit',s=>s.replace(/&(?:amp|lt|gt|quot|#39);/g,x=>rev[x])],
 ['stats','Text statistics','Inspect','report',textStats],
 ['doctor','Draft Doctor','Inspect','report',audit],
 ['unicode','Show Unicode code points','Inspect','report',point],
 ['hash','SHA-256 fingerprint','Inspect','report',fingerprint]
];
export async function useTool(id,input){
 const t=tools.find(row=>row[0]===id);if(!t)throw Error('Unknown tool.');
 if(typeof input!=='string'||new TextEncoder().encode(input).length>262144)throw Error('Input must be UTF-8 text under 256 KiB.');
 return {name:t[1],kind:t[3],value:await t[4](input)};
}

