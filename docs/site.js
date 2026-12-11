const list=document.querySelector('#icon-grid'),status=document.querySelector('#icon-status');
const query=document.querySelector('#icon-search'),category=document.querySelector('#icon-category');
let icons=[];
function render(){
 const q=query.value.trim().toLowerCase(),c=category.value;
 const filtered=icons.filter(i=>(!c||i.category===c)&&(!q||[i.label,i.id,i.description,i.category].join(' ').toLowerCase().includes(q)));
 const fragment=document.createDocumentFragment();
 for(const i of filtered){
  const li=document.createElement('li'),img=document.createElement('img'),label=document.createElement('span');
  img.src='assets/'+i.svg;img.alt='';img.loading='lazy';img.width=20;img.height=20;
  li.title=i.description;label.textContent=i.label;li.append(img,label);fragment.append(li);
 }
 list.replaceChildren(fragment);status.textContent=filtered.length+' / '+icons.length+' icons';
}
query.addEventListener('input',render);category.addEventListener('change',render);
fetch('assets/icons/manifest.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
 icons=data.filter(i=>typeof i.id==='string'&&/^[a-z0-9-]+$/.test(i.id)&&i.svg==='icons/svg/'+i.id+'.svg'&&typeof i.label==='string'&&typeof i.description==='string');
 for(const c of [...new Set(icons.map(i=>i.category))]){const opt=document.createElement('option');opt.value=c;opt.textContent=c;category.append(opt);}
 render();
}).catch(()=>{status.textContent='The icon catalog could not load. The source assets are still available on GitHub.';});
