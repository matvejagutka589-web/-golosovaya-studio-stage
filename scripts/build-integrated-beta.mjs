// Assemble only reviewed renderer assets into the unchanged production application.
import {spawnSync} from 'node:child_process';
import {lstat,readdir,readFile,writeFile,mkdir,cp,rm,rename,realpath} from 'node:fs/promises';
import {join,resolve,relative,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {withAssembledHumanSources} from './with-assembled-human-sources.mjs';
export const PREVIEW_SHA='f7a49f5d9409481d3f5d76ead2e47d552216ceb9';
export const roots=['video-editor','human-v2-assets','env-library','integrated-pilot'];
export const styles=['studio.css','workspace.css'];
export function rebaseStaticUrls(text){
 // Match root-relative static URLs, including the bare Ara base used in runtime options.
 return text.replace(/(^|["'\x60(=\s])\/(video-editor\/|human-v2-assets\/|env-library\/|integrated-pilot(?=\/|["'\x60])|studio\.css\b|workspace\.css\b)/gm,'$1/video-beta/$2');
}
export const araCatalogs=[["cast/catalog.json","characters"],["motion-v12/catalog.json","clips"],["environments-v13/catalog.json","environments"]];
function validateAraCatalog(path,key,catalog){
 if(!Array.isArray(catalog?.[key])||catalog[key].length===0)throw Error('Missing or empty Ara catalog: '+path);
}
export function validateArtifact(shell,ui,exporter,bundle){
 if(!shell.includes('ara-pilot-46-camera2')||!ui.includes('ARA CINE V46 · исправление камеры 2')||!exporter.includes('version:57,checkpointVersion')||!bundle.includes('outdoor-mesh-verified')||!bundle.includes('ara-pilot-v45-visual-comparison'))throw Error('Wrong or incomplete V46 camera2 artifact');
 if(!ui.includes('golosovaya-ara-pilot-')||!ui.includes('video-import')||!ui.includes('video-ready'))throw Error('Missing isolated draft or voice transfer');
}
export function fixtures(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++;};
 const x='fetch("/video-editor/ara-pilot/catalog.json");fetch("/api/tts");load("/human-v2-assets/a.glb");url(/env-library/a.jpg);href="/studio.css";const y="https://other.example/video-editor/a";';
 const y=rebaseStaticUrls(x);
 ok(y.includes('"/video-beta/video-editor/ara-pilot/catalog.json"'),'editor root');
 ok(y.includes('"/video-beta/human-v2-assets/a.glb"'),'models');
 ok(y.includes('(/video-beta/env-library/a.jpg)'),'environments');
 ok(y.includes('"/video-beta/studio.css"'),'css');
 ok(y.includes('"/api/tts"'),'API unchanged');
 ok(y.includes('"https://other.example/video-editor/a"'),'external URL unchanged');
 ok(rebaseStaticUrls(y)===y,'idempotent');
 const a=['ara-pilot-46-camera2','ARA CINE V46 · исправление камеры 2 golosovaya-ara-pilot- video-import video-ready','version:57,checkpointVersion','outdoor-mesh-verified ara-pilot-v45-visual-comparison'];
 validateArtifact(...a);n++;
 for(let i=0;i<a.length;i++){let rejected=false;try{validateArtifact(...a.map((v,j)=>j===i?'legacy':v));}catch{rejected=true;}ok(rejected,'wrong artifact rejected');}
 for(const [a,b] of [["fetch('/integrated-pilot/cast/catalog.json')","fetch('/video-beta/integrated-pilot/cast/catalog.json')"],["base=\"/integrated-pilot\"","base=\"/video-beta/integrated-pilot\""],["base='/integrated-pilot'","base='/video-beta/integrated-pilot'"],["fetch(`/integrated-pilot/motion-v12/catalog.json`)","fetch(`/video-beta/integrated-pilot/motion-v12/catalog.json`)"],["\"/integrated-pilot/environments-v13/catalog.json\"","\"/video-beta/integrated-pilot/environments-v13/catalog.json\""],["\"https://other.example/integrated-pilot/cast/catalog.json\"","\"https://other.example/integrated-pilot/cast/catalog.json\""],["\"/api/tts\"","\"/api/tts\""],["\"/video-beta/integrated-pilot/cast/catalog.json\"","\"/video-beta/integrated-pilot/cast/catalog.json\""],["\"/integrated-pilot-backup/catalog.json\"","\"/integrated-pilot-backup/catalog.json\""]]){ok(rebaseStaticUrls(a)===b,'Ara URL: '+a);ok(rebaseStaticUrls(b)===b,'Ara URL idempotence: '+b);}
 ok(roots.includes('integrated-pilot'),'Ara root packaged');
 for(const [p,k] of araCatalogs){validateAraCatalog(p,k,{[k]:[{}]});n++;let rejected=false;try{validateAraCatalog(p,k,{[k]:[]});}catch{rejected=true;}ok(rejected,'Empty Ara catalog rejected: '+p);}
 return n;
}
const exec=(cmd,args,cwd,env=process.env)=>{
 const r=spawnSync(cmd,args,{cwd,env,stdio:'inherit'});if(r.error||r.status!==0)throw Error(cmd+' failed: '+(r.error?.message||r.status));
};
const git=(args,cwd)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8'});if(r.status!==0)throw Error('git '+args.join(' ')+' failed');return r.stdout.trim();};
const sha=b=>createHash('sha256').update(b).digest('hex');
async function walk(dir){
 const rootStat=await lstat(dir);if(!rootStat.isDirectory()||rootStat.isSymbolicLink())throw Error('Invalid asset directory: '+dir);
 const out=[];for(const name of (await readdir(dir)).sort()){
  const p=join(dir,name),s=await lstat(p);if(s.isSymbolicLink())throw Error('Symlink rejected: '+p);
  if(s.isDirectory())out.push(...await walk(p));else if(s.isFile())out.push(p);else throw Error('Unexpected asset: '+p);
 }return out;
}
async function exists(p){try{await lstat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
// A Cloudflare checkout can have no usable .git metadata. Verify the original
// 1012 Git blob IDs and reconstruct the pinned tree directly from file bytes.
export async function verifyEmbeddedTree(preview,root){
 const expected='63895a72615fca7ecb2df1d65fb778da950ba9c2';
 const manifest=JSON.parse(await readFile(join(root,'scripts/v46-embedded-tree.json'),'utf8'));
 if(manifest.tree!==expected||manifest.files.length!==1012)throw Error('Incorrect embedded manifest');
 const trie=new Map(),seen=new Set();
 const gitHash=(kind,b)=>createHash('sha1').update(kind+' '+b.length+'\0').update(b).digest('hex');
 for(const e of manifest.files){
  const parts=e.path.split('/');
  if(parts.some(x=>!x||x==='.'||x==='..'||x.includes('\\')||x.includes('\0'))||seen.has(e.path)||!Number.isSafeInteger(e.bytes)||e.bytes<0||!/^[0-9a-f]{40}$/.test(e.sha))throw Error('Bad manifest entry '+e.path);
  seen.add(e.path);
  let dir=trie;
  for(const part of parts.slice(0,-1)){
   if(!dir.has(part))dir.set(part,new Map());
   dir=dir.get(part);if(!(dir instanceof Map))throw Error('Manifest path collision');
  }
  const name=parts.at(-1);
  if(dir.has(name))throw Error('Manifest path collision '+e.path);
  dir.set(name,e.sha);
 }
 function treeHash(dir){
  const rows=[...dir].map(([name,v])=>({name,tree:v instanceof Map,sha:v instanceof Map?treeHash(v):v}));
  rows.sort((a,b)=>Buffer.compare(Buffer.from(a.name+(a.tree?'/':'')),Buffer.from(b.name+(b.tree?'/':''))));
  return gitHash('tree',Buffer.concat(rows.flatMap(r=>[Buffer.from((r.tree?'40000':'100644')+' '+r.name+'\0'),Buffer.from(r.sha,'hex')])));
 }
 if(treeHash(trie)!==expected)throw Error('Manifest tree hash differs from reviewed V46');
 // Check every path, including parent directories, and reject unexpected sources.
 async function verify(dir,expectedDir){
  const stat=await lstat(dir);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Invalid directory '+dir);
  const entries=await readdir(dir,{withFileTypes:true});
  for(const ent of entries){
   if(expectedDir.has(ent.name))continue;
   if(['node_modules','dist','.wrangler','.golosovaya-dev'].includes(ent.name)&&dir===preview&&ent.isDirectory()&&!ent.isSymbolicLink())continue;
   throw Error('Unexpected embedded path '+join(dir,ent.name));
  }
  for(const [name,v] of expectedDir){
   const p=join(dir,name);
   if(v instanceof Map){await verify(p,v);continue;}
   const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid embedded file '+p);
   const bytes=await readFile(p);if(gitHash('blob',bytes)!==v)throw Error('Embedded V46 hash mismatch '+relative(preview,p));
  }
 }
 await verify(preview,trie);
 console.log('[V46] verified 1012 embedded source blobs and exact Git tree '+expected);
}

async function main(){
 const root=await realpath(process.cwd());
 const embedded=!process.env.ARA_PREVIEW_CHECKOUT;
 const preview=await realpath(resolve(process.env.ARA_PREVIEW_CHECKOUT||join(root,'renderer-v46')));
 if(embedded){
  if(preview!==join(root,'renderer-v46'))throw Error('Unexpected embedded renderer path');
  await verifyEmbeddedTree(preview,root);
  if(!((await readFile(join(preview,'package-lock.json'))).equals(await readFile(join(root,'package-lock.json')))))throw Error('Embedded dependency lock differs');
 }else{
  if(preview===root||preview.startsWith(root+'/')||root.startsWith(preview+'/'))throw Error('Separate checkout required');
  if(git(['rev-parse','HEAD'],preview)!==PREVIEW_SHA||git(['status','--porcelain'],preview))throw Error('Preview checkout must match pinned SHA and be clean');
 }
 const env={...process.env,WORKERS_CI_BRANCH:'fix/human-v2-android-pilot',CF_PAGES_BRANCH:'fix/human-v2-android-pilot'};
 await withAssembledHumanSources(preview,()=>exec('npm',['run','build'],preview,env));
 const source=join(preview,'dist/client'),ed=join(source,'video-editor');
 const read=name=>readFile(join(ed,name),'utf8');
 validateArtifact(...await Promise.all(['motion-shell.asset','motion-lab-ui.js','motion-offline-export.js','motion-assets.bundle.js'].map(read)));
 if(embedded)await verifyEmbeddedTree(preview,root);
 else if(git(['status','--porcelain'],preview))throw Error('Preview installer did not restore sources');
 // The production server, app, account and payment bundles are built exclusively from this checkout.
 exec('node',['scripts/build.mjs'],root);
 const target=join(root,'dist/client'),stage=join(root,'dist/.video-beta-stage'),dest=join(target,'video-beta');
 if(await exists(dest))throw Error('Existing beta path; refusing to overwrite');
 await mkdir(stage,{recursive:false});
 try{
  for(const d of roots){const p=join(source,d);if(!await exists(p)){if(d==='video-editor'||d==='integrated-pilot')throw Error('Required V46 assets missing: '+d);continue;}await walk(p);await cp(p,join(stage,d),{recursive:true,errorOnExist:true,force:false});}
  for(const f of styles){const p=join(source,f),s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid stylesheet');await cp(p,join(stage,f),{errorOnExist:true,force:false});}
  // Fail closed on the exact catalogs requested by the Ara runtime.
  for(const [path,key] of araCatalogs)validateAraCatalog(path,key,JSON.parse(await readFile(join(stage,'integrated-pilot',path),'utf8')));
  const files=await walk(stage),inventory=[];
  for(const p of files){
   let b=await readFile(p);
   if(['.js','.mjs','.css','.asset','.html','.json','.gltf'].includes(extname(p))){const before=b.toString('utf8'),after=rebaseStaticUrls(before);if(after!==before){await writeFile(p,after);b=Buffer.from(after);}}
   if(b.length>25*1024*1024)throw Error('Cloudflare static file exceeds 25 MiB: '+p);
   inventory.push({path:relative(stage,p),bytes:b.length,sha256:sha(b)});
  }
  const count=(await walk(target)).length+files.length+2;
  if(count>20000)throw Error('Cloudflare Free static asset count exceeded: '+count);
  const manifest=JSON.stringify({version:46,source:PREVIEW_SHA,files:inventory});
  await writeFile(join(stage,'inventory.json'),manifest);
  await writeFile(join(stage,'availability.json'),JSON.stringify({version:46,source:PREVIEW_SHA,profile:'experimental',inventorySha256:sha(manifest)}));
  // Atomic directory rename: no availability marker until every asset passes.
  const shellPath=join(target,'studio-shell.asset'),shell=await readFile(shellPath,'utf8'),anchor='id="video-beta-link"';
  if(shell.split(anchor).length!==2)throw Error('Missing beta entry anchor');
  await rename(stage,dest);
  await writeFile(shellPath,shell.replace(anchor,anchor+' data-beta-source="'+PREVIEW_SHA+'"'));
  console.log('PASS staged V46 renderer assets:',files.length,'total static files:',count);
 }finally{await rm(stage,{recursive:true,force:true});}
}
if(process.argv.includes('--self-test'))console.log('PASS '+fixtures()+' integration packaging assertions');
else await main();
