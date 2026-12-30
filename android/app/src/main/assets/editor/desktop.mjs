const $=s=>document.querySelector(s);
const nav=$('body > nav'), desktop=$('#desktop-menu');
const mq=window.matchMedia('(min-width: 690px) and (orientation: landscape)');
const restoreMenu=()=>mq.matches?desktop.append(nav):$('header').after(nav);
mq.addEventListener('change',restoreMenu);restoreMenu();
let info={docs:[],active:null}, view='control', panel='output', split=false;
const editor=$('#editor'), draft=$('#colored-draft');
const tokens=/(#.*$|\/\/.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:import|from|def|class|return|if|else|for|in|with|let|const|function|async|await|export|new)\b|\b(?:True|False|None|true|false|null|\d+(?:\.\d+)?)\b)/g;
function paint(node,text,other=null,type=''){
 const rows=text.split('\n'),compare=other?.split('\n')??[];
 const fragment=document.createDocumentFragment();
 for(let i=0;i<rows.length;i++){
  const row=document.createElement('span'),ln=document.createElement('span'),content=document.createElement('span');
  row.className='code-line';ln.className='line-number';ln.textContent=String(i+1);content.className='line-content';
  if(other!==null&&rows[i]!==compare[i])row.classList.add(type);
  let last=0;
  for(const match of rows[i].matchAll(tokens)){
   content.append(rows[i].slice(last,match.index));
   const part=document.createElement('span'),v=match[0];
   part.className=v.startsWith('#')||v.startsWith('//')?'lex-comment':v.startsWith('"')||v.startsWith("'")?'lex-string':'lex-token';
   part.textContent=v;content.append(part);last=match.index+v.length;
  }
  content.append(rows[i].slice(last)||' ');
  row.append(ln,content);fragment.append(row);
 }
 node.replaceChildren(fragment);
}
function repaintDraft(current){
 const enabled=!!current&&split&&current.baseline!==null&&mq.matches&&current.text.length<=24000&&!editor.matches(':focus');
 draft.hidden=!enabled;
 if(enabled){paint(draft,current.text,current.baseline,'is-new');draft.scrollTop=editor.scrollTop;draft.scrollLeft=editor.scrollLeft;}
}
editor.addEventListener('focus',()=>{draft.hidden=true;});
editor.addEventListener('blur',()=>repaintDraft(info.docs.find(d=>d.id===info.active)));
mq.addEventListener('change',()=>repaintDraft(info.docs.find(d=>d.id===info.active)));

const panelText={problems:'No diagnostics are running.',debug:'Debugging is not connected in this preview.',terminal:'No shell is connected in this preview.',ports:'No forwarded ports.',output:'Workspace ready.'};
function showPane(next){
 view=next;
 document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.view===view)));
 $('#sidebar-title').textContent={control:'SOURCE CONTROL',files:'EXPLORER',search:'SEARCH',run:'RUN',extensions:'EXTENSIONS',tests:'TESTING',packages:'PACKAGES',assistant:'AI ASSISTANT'}[view];
 $('#files-view').hidden=view!=='files';
 $('#control-view').hidden=view!=='control';
 $('#other-view').hidden=['files','control'].includes(view);
 const runActions=$('#run-actions');if(runActions)runActions.hidden=view!=='run';
 $('#view-label').textContent={search:'FIND AND REPLACE',run:'RUN & PREVIEW',extensions:'EXTENSIONS',tests:'TESTING',packages:'PACKAGES',assistant:'AI ASSISTANT'}[view]||'';
 $('#view-content').textContent={search:'Find and replace is open in the editor.',run:'Live Preview works offline for HTML, SVG, Markdown, JSON, and CSV/TSV. Native OS compilers are not bundled.',extensions:'Extension installation is not available offline.',tests:'Static diagnostics run offline in the Problems panel.',packages:'No package manager is connected.',assistant:'The assistant is not connected and files are not sent.'}[view]||'';
 if(view==='search')document.dispatchEvent(new CustomEvent('nova:search',{detail:''}));
}
function update(){
 const current=info.docs.find(d=>d.id===info.active);
 $('#crumbs').textContent='workspace › '+(current?.name||'Untitled.txt');
 const changed=info.docs.filter(x=>x.baseline!==null&&x.baseline!==x.text);
 $('#change-count').textContent=changed.length;
 const list=$('#changes-list');list.replaceChildren();
 for(const d of changed){
  const b=document.createElement('button');b.type='button';b.className='change-file';b.textContent='◧  '+d.name+'   M';
  b.onclick=()=>{document.dispatchEvent(new CustomEvent('nova:select',{detail:d.id}));split=true;update();};
  list.append(b);
 }
 const comparison=$('#comparison');
 comparison.hidden=!split||!current||current.baseline===null;
 if(!comparison.hidden){if(current.baseline.length<=24000)paint(comparison,current.baseline,current.text,'is-old');else comparison.textContent=current.baseline;}else comparison.replaceChildren();
 repaintDraft(current);
 $('#compare-toggle').disabled=!current||current.baseline===null;
 $('#compare-toggle').textContent=split?'◨  Close comparison':'◧  Compare with opened file';
}
function output(key){
 panel=key;
 document.querySelectorAll('[data-panel]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panel===panel)));
 $('#output-message').textContent=panelText[panel];
 document.dispatchEvent(new CustomEvent('nova:panel-changed',{detail:panel}));
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>showPane(b.dataset.view));
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>output(b.dataset.panel));
$('#compare-toggle').onclick=()=>{split=!split;update();};
$('#global-search').onkeydown=e=>{if(e.key==='Enter'){showPane('search');document.dispatchEvent(new CustomEvent('nova:search',{detail:e.target.value}));}};
$('#theme-menu').onclick=()=>{document.documentElement.classList.toggle('calm');};
document.addEventListener('nova:state',e=>{info=e.detail;update();});
document.addEventListener('nova:status',e=>{panelText.output=e.detail;output(panel);});
showPane(view);output(panel);document.dispatchEvent(new Event('nova:request-state'));

const outline=$('#outline-items'), minimap=$('#minimap'), box=$('#palette');
const toolSplit=$('#tool-split');
let wordWrap=true,font=0;
const modes=['standard','large','compact'];
const currentDoc=()=>info.docs.find(d=>d.id===info.active);
function jump(line){
 const doc=currentDoc();if(!doc)return;
 editor.focus();
 const offset=doc.text.split('\n').slice(0,line).reduce((n,row)=>n+row.length+1,0);
 editor.setSelectionRange(offset,offset);
 const height=parseFloat(getComputedStyle(editor).lineHeight)||22;
 editor.scrollTop=Math.max(0,line*height-height*2);
}
function detail(){
 const doc=currentDoc();
 if(!doc)return;
 const rows=doc.text.split('\n'), ext=doc.name.split('.').pop()?.toLowerCase();
 $('#status-language').textContent=({py:'Python',js:'JavaScript',ts:'TypeScript',java:'Java',json:'JSON',md:'Markdown',html:'HTML',css:'CSS'})[ext]||'Plain text';
 const names=[];
 const pattern=/^\s*(?:export\s+)?(?:(?:async\s+)?(?:def|function)|class)\s+([A-Za-z_$][\w$]*)/;
 for(let i=0;i<Math.min(rows.length,1000)&&names.length<32;i++){
  const name=rows[i].match(pattern)?.[1];if(name)names.push({name,i});
 }
 $('#outline-count').textContent=names.length;
 outline.replaceChildren();
 for(const {name,i} of names){
  const b=document.createElement('button');const label=document.createElement('span'),line=document.createElement('small');
  label.textContent=name;line.textContent='Ln '+(i+1);b.type='button';b.append(label,line);b.onclick=()=>jump(i);outline.append(b);
 }
 if(!names.length){const hint=document.createElement('p');hint.textContent='Named functions and classes appear here.';outline.append(hint);}
 minimap.replaceChildren();
 rows.slice(0,70).forEach((row,i)=>{
  const bar=document.createElement('span');
  bar.dataset.width=String(Math.min(6,Math.max(1,Math.ceil(row.trim().length/11))));
  if(row.startsWith('  '))bar.classList.add('min-indent');
  if(i%3===0)bar.classList.add('min-alt');
  minimap.append(bar);
 });
 toolSplit.disabled=doc.baseline===null;
 toolSplit.setAttribute('aria-pressed',String(split));
}
document.addEventListener('nova:state',detail);
function changeWrap(){
 wordWrap=!wordWrap;
 editor.wrap=wordWrap?'soft':'off';
 editor.classList.toggle('nowrap',!wordWrap);
 $('#tool-wrap').setAttribute('aria-pressed',String(wordWrap));
 $('#status-wrap').textContent=wordWrap?'Wrap on':'Wrap off';
}
function changeFont(){
 font=(font+1)%modes.length;
 document.documentElement.dataset.editorText=modes[font];
 $('#tool-font').title='Text size: '+modes[font];
}
toolSplit.onclick=()=>{$('#compare-toggle').click();toolSplit.setAttribute('aria-pressed',String(split));};
$('#tool-wrap').onclick=changeWrap;
$('#tool-wrap').setAttribute('aria-pressed','true');
$('#tool-font').onclick=changeFont;
const commands=[
 ['New tab','File',()=>document.querySelector('button[data-action="new"]').click()],
 ['Open file','File',()=>document.querySelector('button[data-action="open"]').click()],
 ['Rename active tab','File',()=>document.dispatchEvent(new Event('nova:rename-active'))],
 ['Save as','File',()=>document.querySelector('button[data-action="save"]').click()],
 ['Find and replace','Search',()=>showPane('search')],
 ['Live Preview / Analyze','Run',()=>document.dispatchEvent(new Event('nova:open-preview'))],
 ['Run diagnostics','Problems',()=>output('problems')],
 ['Workspace Console','Terminal',()=>output('terminal')],
 ['Compare opened file','View',()=>toolSplit.click()],
 ['Toggle word wrap','View',changeWrap],
 ['Change text size','View',changeFont],
 ['Explorer','View',()=>showPane('files')],
 ['Source control','View',()=>showPane('control')],
 ['Show output','View',()=>output('output')],
 ['About Astra Codex','Help',()=>document.dispatchEvent(new Event('nova:open-about'))]
];
function refreshPalette(){
 const list=$('#palette-items');list.replaceChildren();
 const q=$('#palette-search').value.trim().toLowerCase();
 for(const [label,section,fn] of commands)if((label+' '+section).toLowerCase().includes(q)){
  const row=document.createElement('button'),name=document.createElement('span'),group=document.createElement('small');
  row.type='button';name.textContent=label;group.textContent=section;row.append(name,group);row.onclick=()=>{box.close();fn();};list.append(row);
 }
}
function openPalette(){
 if(box.open)return;
 box.showModal();$('#palette-search').value='';refreshPalette();$('#palette-search').focus();
}
$('#palette-toggle').onclick=openPalette;
$('#palette-close').onclick=()=>box.close();
$('#palette-search').oninput=refreshPalette;
$('#palette-search').onkeydown=e=>{if(e.key==='Enter')$('#palette-items button')?.click();};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette();}});
detail();
let gitBusy=false,gitState={files:[],log:[]};
const gitStatus=$('#git-status');
const gitEngine=()=>import('./local-git.mjs');
function gitDraw(){
 const recent=gitState.log[0],details=$('#git-details');
 if(recent){
  const title=document.createElement('strong'),sha=document.createElement('code');
  title.textContent=recent.message;sha.textContent=recent.oid.slice(0,9)+' · local commit';
  details.replaceChildren(title,sha);
 }else details.textContent='No local commits yet.';
 const staged=gitState.files.length;
 $('#git-commit').disabled=gitBusy||!staged;
 $('#git-stage').disabled=gitBusy||!currentDoc()?.text;
 $('#git-refresh').disabled=gitBusy;
 $('#git-status').textContent=staged?staged+' staged locally · no remote':'Local repository only. No GitHub connection.';
}
async function runGit(task){
 if(gitBusy)return;
 gitBusy=true;gitDraw();let message='';
 try{const api=await gitEngine();gitState=await task(api);}
 catch(e){message=e instanceof Error?e.message:'Local Git is unavailable.';}
 finally{gitBusy=false;gitDraw();if(message)gitStatus.textContent=message;}
}
$('#git-refresh').onclick=()=>runGit(api=>api.inspect());
$('#git-stage').onclick=()=>{
 const d=currentDoc(),name=d?.name,text=d?.text;
 if(!text)return;
 if(info.docs.filter(x=>x.name===name).length!==1){gitStatus.textContent='Open one tab with this file name before staging.';return;}
 return runGit(api=>api.stage(name,text));
};
$('#git-commit').onclick=()=>runGit(async api=>{
 const input=$('#git-message'),result=await api.commit(input.value);
 input.value='';return result;
});
document.addEventListener('nova:state',gitDraw);
gitDraw();
if(mq.matches)void runGit(api=>api.inspect());
$('#offline-info').onclick=()=>{output('output');$('#output-message').textContent='Offline workspace · GitHub, OS PTY shell and AI connections are not enabled.';};
const wb={
 select:()=>{editor.focus();editor.select();},
 explorer:()=>showPane('files'),source:()=>showPane('control'),split:()=>toolSplit.click(),palette:openPalette,
 rename:()=>document.dispatchEvent(new Event('nova:rename-active')),
 preview:()=>document.dispatchEvent(new Event('nova:open-preview')),
 diagnostics:()=>{output('problems');if(!mq.matches)document.dispatchEvent(new Event('nova:open-preview'));},
 about:()=>document.dispatchEvent(new Event('nova:open-about')),
 line:()=>{const value=prompt('Go to line number');if(/^\d+$/.test(value??'')){const last=(currentDoc()?.text??'').split('\n').length-1;jump(Math.max(0,Math.min(last,Number(value)-1)));}},
 terminal:()=>output('terminal'),
 help:()=>{output('output');$('#output-message').textContent='Offline editor, live diagnostics, sandboxed preview, Workspace Console, local Git, Toolkit & Lab are available. OS compilers, GitHub push and AI are not connected.';}
};
for(const b of document.querySelectorAll('[data-workbench]')) b.onclick=()=>{
 b.closest('details')?.removeAttribute('open');wb[b.dataset.workbench]?.();
};
