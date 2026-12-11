const size=value=>new TextEncoder().encode(value).length;
export function readArchive(data){
 if(typeof data!=='string'||size(data)>1048576)throw Error('Archive exceeds 1 MiB.');
 const v=JSON.parse(data);
 if(v?.kind!=='nova-codex-session'||v.version!==1||!Array.isArray(v.files)||!v.files.length||v.files.length>12)throw Error('Not a supported Astra Codex session.');
 return v.files.map(f=>{
  if(!f||typeof f.name!=='string'||!f.name.trim()||f.name.length>140||/[\\/\x00-\x1f]/.test(f.name)||typeof f.text!=='string'||size(f.text)>262144||f.text.includes('\0'))throw Error('Archive has an invalid file.');
  return {name:f.name,text:f.text};
 });
}
export function archive(docs){
 const encoded=JSON.stringify({kind:'nova-codex-session',version:1,files:docs.map(({name,text})=>({name,text}))},null,2);
 readArchive(encoded);return encoded;
}
export function matchTabs(docs,query,caseSensitive){
 const q=query.trim(),out=[];
 if(!q||q.length>160)return out;
 const re=new RegExp(q.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'),caseSensitive?'u':'iu');
 for(const d of docs)for(const [line,content] of d.text.split('\n').entries()){
  const m=content.match(re);
  if(m){out.push({id:d.id,name:d.name,line,col:m.index,len:m[0].length,preview:content.slice(Math.max(0,m.index-24),m.index+85)});if(out.length===80)return out;}
 }
 return out;
}
export function locateBookmark(text,mark){
 const lines=text.split('\n');
 if(lines[mark.line]===mark.anchor)return mark.line;
 const matches=lines.flatMap((s,i)=>s===mark.anchor?[i]:[]);
 return matches.length===1?matches[0]:null;
}
export function previewDifference(before,after){
 const a=before.split('\n'),b=after.split('\n'),out=[];
 let from=0,endA=a.length,endB=b.length;
 if(before===after)return 'No changes since the checkpoint.';
 while(from<endA&&from<endB&&a[from]===b[from])from++;
 while(endA>from&&endB>from&&a[endA-1]===b[endB-1]){endA--;endB--;}
 out.push('Changed range starting at line '+(from+1)+'.');
 for(const s of a.slice(from,Math.min(endA,from+32)))out.push('− '+s.slice(0,180));
 for(const s of b.slice(from,Math.min(endB,from+32)))out.push('+ '+s.slice(0,180));
 if(endA-from>32||endB-from>32)out.push('… comparison shortened');
 return out.join('\n');
}
