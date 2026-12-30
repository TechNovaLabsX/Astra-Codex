import {tools,useTool} from './toolkit.mjs';
const $=s=>document.querySelector(s);
const box=$('#toolkit'), search=$('#toolkit-search'), itemList=$('#toolkit-items'), filters=$('#toolkit-filters');
const title=$('#toolkit-result-title'),content=$('#toolkit-result-content'),apply=$('#toolkit-apply');
const categories=['All','Clean','Lines','Data','Encode','Inspect'];
const marks={Clean:'✧',Lines:'≡',Data:'{ }',Encode:'⇄',Inspect:'◉'};
let group='All',snapshot=null,pending=null,sequence=0;
function render(){
 filters.replaceChildren();
 for(const c of categories){
  const b=document.createElement('button');b.type='button';b.dataset.group=c;b.textContent=c;b.setAttribute('aria-pressed',String(group===c));
  b.onclick=()=>{group=c;render();};filters.append(b);
 }
 const query=search.value.trim().toLowerCase();
 itemList.replaceChildren();
 for(const [id,name,category,kind] of tools){
  if((group!=='All'&&group!==category)||!(name+' '+category).toLowerCase().includes(query))continue;
  const b=document.createElement('button'), icon=document.createElement('i'), label=document.createElement('span'), type=document.createElement('small');
  b.type='button';b.dataset.group=category;icon.textContent=marks[category];label.textContent=name;type.textContent=kind==='report'?'Report':'Transform';b.append(icon,label,type);
  b.onclick=()=>run(id);itemList.append(b);
 }
 if(!itemList.children.length){const p=document.createElement('p');p.textContent='No matching utilities.';itemList.append(p);}
}
function open(){
 if(box.open)return;
 snapshot=null;pending=null;group='All';++sequence;
 document.dispatchEvent(new CustomEvent('nova:toolkit-read',{detail:{receive:s=>{snapshot=s;}}}));
 $('#toolkit-scope').textContent=snapshot?(snapshot.selection?'Selected text in ':'Active file: ')+snapshot.name:'Open a file to use tools.';
 search.value='';apply.hidden=true;title.textContent='No changes until you apply a preview';content.textContent='Choose a tool to preview its result. Reports are read-only.';
 render();box.showModal();search.focus();
}
async function run(id){
 if(!snapshot)return;
 const stamp=++sequence;apply.hidden=true;pending=null;
 try{
  const r=await useTool(id,snapshot.text.slice(snapshot.start,snapshot.end));
  if(stamp!==sequence||!box.open)return;
  title.textContent=r.name;
  content.textContent=r.value.slice(0,6000)+(r.value.length>6000?'\n… preview shortened':'');
  if(r.kind==='edit'){pending=r.value;apply.hidden=false;}
 }catch(e){
  if(stamp!==sequence||!box.open)return;
  title.textContent='Could not preview';
  content.textContent=e?.message||'Try a different input.';
 }
}
apply.onclick=()=>{
 if(pending===null||!snapshot)return;
 document.dispatchEvent(new CustomEvent('nova:toolkit-apply',{detail:{snapshot,replacement:pending,finish:(ok,message)=>{
  title.textContent=message;apply.hidden=true;pending=null;if(ok)box.close();
 }}}));
};
for(const id of ['toolkit-toggle','toolkit-rail'])$('#'+id).onclick=open;
$('#toolkit-close').onclick=()=>box.close();
search.oninput=render;
