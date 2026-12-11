const $=s=>document.querySelector(s), box=$('#design-dialog'), grid=$('#design-grid'), search=$('#design-query'), status=$('#design-status');
const makeIcon=id=>{const i=document.createElement('img');i.src='design/icons/svg/'+id+'.svg';i.alt='';i.width=18;i.height=18;return i;};
const controls={
 '[data-view=files]':'explorer','[data-view=search]':'search','[data-view=control]':'source-control',
 '[data-view=run]':'run','[data-view=extensions]':'extensions','[data-view=tests]':'test','[data-view=packages]':'task','[data-view=assistant]':'ai-assistant',
 '#toolkit-rail':'build','.tools [data-action=open]':'open-folder','.tools [data-action=save]':'save',
 '#tool-split':'split-view','.tools [data-action=find]':'search','#tool-wrap':'format','#tool-font':'theme','#theme-menu':'settings','#offline-info':'notifications'
};
let icons=[],promise;
function load(){
 if(!promise)promise=fetch('design/icons/manifest.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
  icons=data.filter(i=>typeof i.id==='string'&&/^[a-z0-9-]+$/.test(i.id)&&i.svg==='icons/svg/'+i.id+'.svg'&&typeof i.label==='string');
  const ids=new Set(icons.map(i=>i.id));
  for(const [selector,id] of Object.entries(controls)){
   const b=$(selector);if(!b||!ids.has(id))continue;
   b.replaceChildren(makeIcon(id));
  }
  return icons;
 });
 return promise;
}
function render(){
 const q=search.value.trim().toLowerCase(),found=icons.filter(x=>[x.label,x.id,x.category].join(' ').toLowerCase().includes(q));
 const frag=document.createDocumentFragment();
 for(const i of found){const item=document.createElement('div'),label=document.createElement('span');label.textContent=i.label;item.append(makeIcon(i.id),label);frag.append(item);}
 grid.replaceChildren(frag);status.textContent=found.length+' / '+icons.length+' design assets · not a feature count';
}
$('#design-toggle').onclick=async()=>{box.showModal();try{await load();render();search.focus();}catch{status.textContent='The offline design catalog could not load.';}};
$('#design-close').onclick=()=>box.close();
search.oninput=render;
load().catch(()=>{});
