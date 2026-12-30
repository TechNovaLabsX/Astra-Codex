const $=q=>document.querySelector(q), editor=$('#editor'), file=$('#picker'), tabs=$('#tabs'), status=$('#status'), search=$('#search'), replace=$('#replacement');
const MAX=256*1024, key='nova-codex-drafts-v1';
let docs=[],active=null;
const current=()=>docs.find(x=>x.id===active);
const bytes=s=>new TextEncoder().encode(s).length;
const id=()=>globalThis.crypto?.randomUUID?.()??String(Date.now())+Math.random();
function make(name='Untitled.txt',text='',saved=false){return {id:id(),name,text,baseline:saved?text:null,past:[],future:[]};}
function announce(message){status.textContent=message;document.dispatchEvent(new CustomEvent('nova:status',{detail:message}));}
function persist(){try{localStorage.setItem(key,JSON.stringify({docs:docs.map(({id,name,text,baseline})=>({id,name,text,baseline})),active}));}catch{announce('Draft recovery storage is full; save a copy before leaving.');}}
try{let raw=JSON.parse(localStorage.getItem(key)||'{}'); if(Array.isArray(raw.docs)){docs=raw.docs.slice(0,12).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&typeof x.text==='string'&&bytes(x.text)<=MAX).map(x=>({...x,past:[],future:[]}));active=raw.active;}}catch{}
function chrome(){tabs.replaceChildren();const tree=$('#explorer-items');tree.replaceChildren();for(const d of docs){const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(d.id===active));b.textContent=d.name+(d.text!==d.baseline?' •':'');b.onclick=()=>select(d.id);tabs.append(b);const e=document.createElement('button');e.type='button';e.className='explorer-file';e.textContent=d.name+(d.text!==d.baseline?' •':'');e.setAttribute('aria-current',String(d.id===active));e.onclick=()=>select(d.id);tree.append(e);}$('#position').textContent=(editor.value.slice(0,editor.selectionStart).split('\n').length)+' · '+bytes(editor.value)+' bytes';document.dispatchEvent(new CustomEvent('nova:state',{detail:{active,docs:docs.map(({id,name,text,baseline})=>({id,name,text,baseline}))}}));}
function select(target){if(!docs.some(x=>x.id===target))return;active=target;editor.value=current().text;chrome();persist();}
function add(d){if(docs.length>=12){announce('Close a tab before opening another file.');return;}docs.push(d);select(d.id);}
function modify(value,sel=null){const d=current();if(bytes(value)>MAX){editor.value=d.text;announce('Files above 256 KiB are not supported in this preview.');return false;}if(value!==d.text){d.past.push(d.text);if(d.past.length>24)d.past.shift();d.future=[];d.text=value;}if(editor.value!==value)editor.value=value;if(sel)editor.setSelectionRange(...sel);chrome();persist();return true;}
function history(undo){const d=current(),source=undo?d.past:d.future,dest=undo?d.future:d.past;if(!source.length)return;dest.push(d.text);d.text=source.pop();editor.value=d.text;chrome();persist();}
function saveAs(){const d=current();const copy={id:d.id,name:d.name,text:d.text};if(globalThis.NovaAndroid){window.NovaAndroid.saveCopy(copy.id,copy.name,copy.text);return;}const name=prompt('Save a copy as:',d.name);if(!name?.trim())return;const safe=name.trim().replace(/[\\/:*?"<>|]/g,'_');const url=URL.createObjectURL(new Blob([copy.text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=safe;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);announce('Download requested: '+safe+'. Check your Downloads.');}
window.novaSaveResult=(savedId,previous,ok)=>{const d=docs.find(d=>d.id===savedId);if(ok&&d&&d.text===previous){d.baseline=previous;persist();chrome();}announce(ok?'Copy saved.':'No copy saved. Your draft is unchanged.');};
const menus=[...document.querySelectorAll('.menu')];
for(const m of menus)m.querySelector('summary').onclick=()=>menus.filter(x=>x!==m).forEach(x=>x.removeAttribute('open'));
const selectNext=()=>{const q=search.value;if(!q)return;let pos=editor.value.indexOf(q,editor.selectionEnd);if(pos<0)pos=editor.value.indexOf(q);if(pos<0){announce('No match.');return;}editor.focus();editor.setSelectionRange(pos,pos+q.length);announce('Match found.');};
const actions={new:()=>add(make()),open:()=>file.click(),save:saveAs,undo:()=>history(true),redo:()=>history(false),find:()=>{$('#find-bar').hidden=false;search.focus();},next:selectNext,replace:()=>{if(!search.value)return;const d=current();const matches=d.text.split(search.value).length-1;if(!matches){announce('No match.');return;}if(confirm('Replace '+matches+' match(es) in this file?'))modify(d.text.split(search.value).join(replace.value));},close:()=>{const d=current();if(d.text!==d.baseline&&d.text&&!confirm('Close this tab and discard its unsaved draft?'))return;docs=docs.filter(x=>x!==d);if(!docs.length)docs.push(make());select(docs[0].id);},copy:async()=>{const cut=editor.value.slice(editor.selectionStart,editor.selectionEnd);if(!cut)return;await navigator.clipboard.writeText(cut);announce('Copied.');},cut:async()=>{const a=editor.selectionStart,b=editor.selectionEnd,d=current(),value=editor.value;if(a===b)return;await navigator.clipboard.writeText(value.slice(a,b));if(current()===d&&d.text===value)modify(value.slice(0,a)+value.slice(b),[a,a]);},paste:async()=>{const a=editor.selectionStart,b=editor.selectionEnd,d=current(),value=d.text;const t=await navigator.clipboard.readText();if(current()===d&&d.text===value)modify(value.slice(0,a)+t+value.slice(b),[a+t.length,a+t.length]);}};
document.querySelectorAll('[data-action]').forEach(el=>el.onclick=()=>{menus.forEach(m=>m.removeAttribute('open'));Promise.resolve().then(actions[el.dataset.action]).catch(()=>announce('Use Android’s selection menu for clipboard access.'));});
file.onchange=async()=>{const f=file.files[0];file.value='';if(!f)return;if(f.size>MAX){announce('Choose a file below 256 KiB.');return;}try{const contents=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(contents.includes('\u0000'))throw Error();add(make(f.name,contents,true));}catch{announce('This file is not valid UTF-8 text.');}};
editor.addEventListener('input',()=>modify(editor.value));editor.addEventListener('select',chrome);
document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey)return;const a={s:'save',f:'find',z:e.shiftKey?'redo':'undo',y:'redo'}[e.key.toLowerCase()];if(a){e.preventDefault();Promise.resolve().then(actions[a]);}});
if(!docs.length)docs.push(make());select(docs.some(x=>x.id===active)?active:docs[0].id);

document.addEventListener('nova:select',e=>select(e.detail));
document.addEventListener('nova:request-state',chrome);
document.addEventListener('nova:search',e=>{actions.find();search.value=e.detail;selectNext();});
document.addEventListener('nova:rename',e=>{const d=docs.find(x=>x.id===e.detail?.id);const next=typeof e.detail?.name==='string'?e.detail.name.trim():'';if(!d||!next)return;d.name=next;chrome();persist();announce('Renamed tab to '+next+'.');});
document.addEventListener('nova:new-file',e=>{const name=typeof e.detail?.name==='string'&&e.detail.name.trim()?e.detail.name.trim():'Untitled.txt';add(make(name,''));});

document.addEventListener('nova:toolkit-read',({detail})=>{
 const d=current();if(!d)return;
 const start=editor.selectionStart,end=editor.selectionEnd;
 detail.receive({id:d.id,text:d.text,name:d.name,start:start===end?0:start,end:start===end?d.text.length:end,selection:start!==end});
});
document.addEventListener('nova:toolkit-apply',({detail})=>{
 const {snapshot,replacement}=detail,d=current();
 if(!d||d.id!==snapshot?.id||d.text!==snapshot.text){detail.finish(false,'The tab or text changed. Preview again.');return;}
 const {start,end}=snapshot,next=d.text.slice(0,start)+replacement+d.text.slice(end);
 if(!modify(next,[start,start+replacement.length])){detail.finish(false,'The result exceeds this editor’s size limit.');return;}
 announce('Offline utility applied. Edit → Undo is available.');
 detail.finish(true,'Applied. Use Edit → Undo to revert.');
});

document.addEventListener('nova:lab-read',({detail})=>{
 const d=current();
 detail.receive({active:d?{id:d.id,name:d.name,text:d.text,start:editor.selectionStart,end:editor.selectionEnd}:null,
  docs:docs.map(({id,name,text})=>({id,name,text}))});
});
document.addEventListener('nova:lab-change',({detail})=>{
 const d=current(),s=detail.from;
 if(!d||d.id!==s.id||d.text!==s.text){detail.result(false,'The draft changed. Reopen Workspace Lab and retry.');return;}
 const content=detail.replaceAll?detail.text:d.text.slice(0,s.start)+detail.text+d.text.slice(s.end);
 if(!modify(content)){detail.result(false,'The resulting draft is too large.');return;}
 announce('Workspace Lab edit applied. Edit → Undo is available.');
 detail.result(true,'Applied. Use Edit → Undo to revert.');
});
document.addEventListener('nova:lab-jump',({detail})=>{
 const d=docs.find(x=>x.id===detail.id);if(!d)return;
 const lines=d.text.split('\n');
 if(detail.line<0||detail.line>=lines.length)return;
 if(active!==d.id)select(d.id);
 const offset=lines.slice(0,detail.line).reduce((n,l)=>n+l.length+1,0)+Math.min(detail.col??0,lines[detail.line].length);
 editor.focus();editor.setSelectionRange(offset,offset+(detail.len??0));
 const height=parseFloat(getComputedStyle(editor).lineHeight)||22;
 editor.scrollTop=Math.max(0,(detail.line-2)*height);
});
document.addEventListener('nova:lab-import',({detail})=>{
 if(docs.length+detail.files.length>12){detail.result(false,'Close some tabs before importing. No files were added.');return;}
 let freshest=null;
 for(const {name,text} of detail.files){const d=make(name,text);docs.push(d);freshest=d.id;}
 if(freshest)select(freshest);
 detail.result(true,'Session opened in new tabs. Existing drafts were not changed.');
});
