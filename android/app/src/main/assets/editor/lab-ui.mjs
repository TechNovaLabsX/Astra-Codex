import {archive,readArchive,matchTabs,locateBookmark,previewDifference} from './lab-core.mjs';
const $=s=>document.querySelector(s), box=$('#lab'), body=$('#lab-body'), status=$('#lab-status');
const key='nova-codex-workspace-lab-v1';
const groups=[['snippets','✧ Snippets'],['bookmarks','⚑ Bookmarks'],['checkpoints','◫ Checkpoints'],['search','⌕ Search tabs'],['compare','⇆ Compare tabs'],['notes','▤ Scratchpad'],['session','⬡ Session']];
let active=null,docs=[],page='snippets';
let saved={snippets:[],bookmarks:[],checkpoints:[],notes:''};
try{const d=JSON.parse(localStorage.getItem(key)||'null');if(d){for(const k of ['snippets','bookmarks','checkpoints'])if(Array.isArray(d[k]))saved[k]=d[k].slice(0,30);if(typeof d.notes==='string')saved.notes=d.notes.slice(0,10000);}}catch{}
const say=s=>{status.textContent=s;};
function save(next){
 try{const data=JSON.stringify(next);if(data.length>950000)throw Error();localStorage.setItem(key,data);saved=next;return true;}
 catch{say('Could not save. Workspace Lab storage is full or blocked.');return false;}
}
function sync(){document.dispatchEvent(new CustomEvent('nova:lab-read',{detail:{receive:d=>{active=d.active;docs=d.docs;}}}));}
const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const button=(text,action)=>{const b=make('button',text);b.type='button';b.onclick=action;return b;};
function field(tag,name,value='',max=100){
 const e=document.createElement(tag);e.setAttribute('aria-label',name);e.placeholder=name;e.value=value;e.maxLength=max;return e;
}
function row(title,description,...actions){const card=make('article','');card.className='lab-row';const heading=make('div','');heading.append(make('strong',title),make('small',description));card.append(heading,...actions);body.append(card);}
function remove(k,i){if(save({...saved,[k]:saved[k].filter((_,j)=>i!==j)}))render();}
function add(k,item){if(saved[k].length>=30){say('This list already has 30 items.');return;}if(save({...saved,[k]:[...saved[k],item]}))render();}
function change(text,replaceAll=false){
 if(!active)return;
 document.dispatchEvent(new CustomEvent('nova:lab-change',{detail:{from:active,text,replaceAll,result:(ok,message)=>{say(message);if(ok)box.close();}}}));
}
function jump(id,line,col=0,len=0){
 box.close(); document.dispatchEvent(new CustomEvent('nova:lab-jump',{detail:{id,line,col,len}}));
}
function download(name,text,type='application/json'){
 if(globalThis.NovaAndroid){globalThis.NovaAndroid.saveCopy('lab-export',name,text);say('Choose where to save the exported copy.');return;}
 const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 say('Download requested. Keep exports private if they contain code or notes.');
}
function render(){
 $('#lab-file').textContent=active?'Active file: '+active.name:'No file open';
 const nav=$('#lab-tabs');nav.replaceChildren();
 for(const [id,label] of groups){const b=button(label,()=>{page=id;say('');render();});b.dataset.group=id;b.setAttribute('aria-pressed',String(page===id));nav.append(b);}
 body.replaceChildren();
 if(page==='snippets'){
  const label=field('input','Snippet name');
  const selected=active?.text.slice(active.start,active.end)??'';
  const code=field('textarea','Snippet text',selected,12000);
  body.append(make('p','Store reusable text locally. Insert replaces only the current selection.'),label,code,button('Save snippet',()=>{
   if(!label.value.trim()||!code.value.trim()){say('Enter a name and snippet text.');return;}
   add('snippets',{name:label.value.trim(),text:code.value});
  }));
  saved.snippets.forEach((x,i)=>row(x.name,x.text.slice(0,90),button('Insert',()=>change(x.text)),button('Remove',()=>remove('snippets',i))));
 }else if(page==='bookmarks'){
  const label=field('input','Bookmark name');
  body.append(make('p','Save the current line. If that line moves, Nova looks for a unique match.'),label,button('Bookmark current line',()=>{
   if(!active)return;
   const line=active.text.slice(0,active.start).split('\n').length-1,anchor=active.text.split('\n')[line];
   if(!anchor.trim()||anchor.length>512){say('Choose a non-empty line under 512 characters.');return;}
   add('bookmarks',{id:active.id,file:active.name,name:label.value.trim()||'Line '+(line+1),line,anchor});
  }));
  saved.bookmarks.forEach((m,i)=>row(m.name,m.file+' · line '+(m.line+1),button('Jump',()=>{
   const d=docs.find(x=>x.id===m.id);const line=d?locateBookmark(d.text,m):null;
   if(line===null){say('This tab is closed or the bookmarked line is no longer unique.');return;}
   jump(d.id,line);
  }),button('Remove',()=>remove('bookmarks',i))));
 }else if(page==='checkpoints'){
  const label=field('input','Checkpoint name'), compare=make('pre','Select a checkpoint to see changes.');
  body.append(make('p','Save a named snapshot without changing the original file.'),label,button('Capture checkpoint',()=>{
   if(!active||!label.value.trim()){say('Enter a checkpoint name.');return;}
   add('checkpoints',{id:active.id,file:active.name,name:label.value.trim(),text:active.text});
  }));
  saved.checkpoints.forEach((m,i)=>row(m.name,m.file+' · '+m.text.split('\n').length+' lines',
   button('Compare',()=>{if(!active||active.id!==m.id){say('Open the matching tab to compare this checkpoint.');return;}compare.textContent=previewDifference(m.text,active.text);}),
   button('Restore',async()=>{if(!active||active.id!==m.id){say('Open the matching tab to restore this checkpoint.');return;}const ok=window.astraConfirm?await window.astraConfirm('Replace this draft with the selected checkpoint? Undo will be available.','Restore Checkpoint','Restore'):true;if(ok)change(m.text,true);}),
   button('Download snapshot',()=>download(m.file,m.text,'text/plain;charset=utf-8')),button('Remove',()=>remove('checkpoints',i))));
  body.append(compare);
 }else if(page==='search'){
  const q=field('input','Search open tabs','',160), check=document.createElement('input'), label=make('label','Case sensitive'), dest=make('section','');
  check.type='checkbox';label.prepend(check);
  function refresh(){
   dest.replaceChildren();
   const found=matchTabs(docs,q.value,check.checked);
   dest.append(make('p',q.value.trim()?found.length+' matching lines (up to 80)':'Enter text to search every open tab.'));
   for(const r of found)dest.append(button(r.name+':'+(r.line+1)+' — '+r.preview,()=>jump(r.id,r.line,r.col,r.len)));
  }
  q.oninput=refresh;check.onchange=refresh;body.append(q,label,dest);refresh();
 }else if(page==='compare'){
  const choice=document.createElement('select'), out=make('pre','Open two tabs to compare them.');
  choice.setAttribute('aria-label','Compare against open tab');
  for(const d of docs.filter(d=>d.id!==active?.id)){const o=make('option',d.name);o.value=d.id;choice.append(o);}
  const compare=()=>{const base=docs.find(d=>d.id===choice.value);if(base&&active)out.textContent=previewDifference(base.text,active.text);};
  choice.onchange=compare;body.append(make('p','Compare the other tab against the current draft without changing either.'),choice,out);compare();
 }else if(page==='notes'){
  const note=field('textarea','Scratchpad notes',saved.notes,10000);
  body.append(make('p','Private notes stored in this workspace, separate from your open files.'),note,button('Save notes',()=>{if(save({...saved,notes:note.value}))say('Scratchpad saved locally.');}));
 }else{
  const pick=document.createElement('input');pick.type='file';pick.accept='.json,application/json';pick.hidden=true;let ready=null;
  const importButton=button('Open in new tabs',()=>{if(!ready)return;document.dispatchEvent(new CustomEvent('nova:lab-import',{detail:{files:ready,result:(ok,message)=>{say(message);if(ok){ready=null;importButton.disabled=true;sync();}}}}));});importButton.disabled=true;
  pick.onchange=async()=>{const f=pick.files[0];pick.value='';ready=null;importButton.disabled=true;if(!f)return;
   try{if(f.size>1048576)throw Error('Archive exceeds 1 MiB.');ready=readArchive(await f.text());importButton.disabled=false;say('Preview: '+ready.map(d=>d.name).join(', ')+'. Your existing tabs will not be replaced.');}catch(e){say(e.message);}
  };
  body.append(make('p','A session archive contains text from every open tab. It does not include Git, app credentials, or settings.'),
   button('Export open tabs',()=>{try{download('nova-codex-session.json',archive(docs));}catch(e){say(e.message);}}),
   button('Inspect session archive',()=>pick.click()),importButton,pick);
 }
}
$('#lab-toggle').onclick=()=>{sync();say('');render();box.showModal();};
$('#lab-close').onclick=()=>box.close();
