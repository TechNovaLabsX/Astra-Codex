import git from 'isomorphic-git';
import LightningFS from '@isomorphic-git/lightning-fs';
const fs=new LightningFS('nova-codex-local-git-v1');
const dir='/workspace', opts={fs,dir};
const filePattern=/^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,95}$/u;
const caption=v=>v.trim().slice(0,160);
let serial=Promise.resolve();
function queue(fn){const next=serial.then(fn);serial=next.catch(()=>{});return next;}
async function exists(){
 try{await fs.promises.stat(dir+'/.git/HEAD');return true;}
 catch(e){if(e.code==='ENOENT')return false;throw e;}
}
async function status(){
 if(!await exists())return {files:[],log:[]};
 const matrix=await git.statusMatrix(opts);let log=[];
 try{log=await git.log({...opts,depth:8});}
 catch(e){if(e.code!=='NotFoundError')throw e;}
 return {files:matrix.filter(([,head,,stage])=>head!==stage).map(([file])=>file),
  log:log.map(x=>({oid:x.oid,message:x.commit.message.trim()}))};
}
export const inspect=()=>queue(status);
export const stage=(name,text)=>queue(async()=>{
 if(typeof name!=='string'||!filePattern.test(name)||name.endsWith('.')||typeof text!=='string'||new TextEncoder().encode(text).length>262144)
  throw Error('Use a valid file name and a UTF-8 file under 256 KiB.');
 if(!await exists()){
  try{await fs.promises.mkdir(dir);}catch(e){if(e.code!=='EEXIST')throw e;}
  await git.init({...opts,defaultBranch:'main'});
 }
 const known=await git.statusMatrix(opts);
 if(known.length>=24&&!known.some(row=>row[0]===name))throw Error('Local Git preview supports up to 24 files.');
 await fs.promises.writeFile(dir+'/'+name,text,{encoding:'utf8'});
 await git.add({...opts,filepath:name});
 await fs.promises.flush();
 return status();
});
export const commit=message=>queue(async()=>{
 if(typeof message!=='string'||!caption(message))throw Error('Write a commit message first.');
 if(!(await status()).files.length)throw Error('Stage a file change before committing.');
 await git.commit({...opts,message:caption(message),author:{name:'Nova Codex Local',email:'preview@novacodex.invalid'}});
 await fs.promises.flush();
 return status();
});
