// Test the real reconstructed models without changing the reviewed Git sources.
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,lstat,copyFile,rm,mkdir,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
export async function withAssembledHumanSources(checkout,run){
 const root=await realpath(checkout),previous=process.cwd();
 const work=await mkdtemp(join(tmpdir(),'golosovaya-human-qa-'));
 const changed=[];
 try{
  const manifest=JSON.parse(await readFile(join(root,'large-assets/manifest.json'),'utf8'));
  const models=manifest.assets.filter(a=>a.target.startsWith('human-v2-assets/'));
  if(!models.length)throw Error('Missing Human V2 reconstruction records');
  const seen=new Set(),sourceDir=join(root,'web/human-v2-assets');
  if(await realpath(sourceDir)!==sourceDir)throw Error('Unexpected Human V2 source directory');
  for(const a of models){
   if(!/^human-v2-assets\/[a-z0-9-]+\.glb$/.test(a.target)||a.type!=='glb'||seen.has(a.target))throw Error('Invalid Human V2 reconstruction target '+a.target);
   seen.add(a.target);
  }
  // Assemble and validate every segment, format and SHA-256 before touching sources.
  const {assembleLargeAssets}=await import(pathToFileURL(join(root,'scripts/assemble-large-assets.mjs')).href);
  try{process.chdir(root);await assembleLargeAssets({outputRoot:join(work,'verified')});}finally{process.chdir(previous);}
  await mkdir(join(work,'original'));
  for(const a of models){
   const source=join(root,'web',a.target),backup=join(work,'original',a.target.split('/').at(-1));
   const s=await lstat(source);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid original model '+a.target);
   await copyFile(source,backup);
   changed.push({source,backup});
   await copyFile(join(work,'verified',a.target),source);
  }
  console.log('[HUMAN QA] Verified and temporarily hydrated '+models.length+' source models');
  return await run();
 }finally{
  let restoreError;
  for(const {source,backup} of changed.reverse())try{await copyFile(backup,source);}catch(e){restoreError??=e;}
  if(restoreError)throw Error('Source restoration failed; backups retained at '+work,{cause:restoreError});
  await rm(work,{recursive:true,force:true});
 }
}
async function selfTest(){
 const root=await mkdtemp(join(tmpdir(),'golosovaya-hydrate-test-'));
 try{
  await mkdir(join(root,'web/human-v2-assets'),{recursive:true});await mkdir(join(root,'large-assets'));await mkdir(join(root,'scripts'));
  await copyFile(new URL('./assemble-large-assets.mjs',import.meta.url),join(root,'scripts/assemble-large-assets.mjs'));
  const raw=Buffer.alloc(20);raw.write('glTF');raw.writeUInt32LE(2,4);raw.writeUInt32LE(raw.length,8);
  const source=join(root,'web/human-v2-assets/a.glb'),original=Buffer.from('truncated');
  await writeFile(source,original);await writeFile(join(root,'large-assets/a.part'),raw);
  const manifest={assets:[{id:'a',type:'glb',target:'human-v2-assets/a.glb',size:raw.length,sha256:createHash('sha256').update(raw).digest('hex'),parts:[{path:'large-assets/a.part',size:raw.length}]}]};
  const p=join(root,'large-assets/manifest.json');await writeFile(p,JSON.stringify(manifest));
  const check=async expected=>{if(!(await readFile(source)).equals(expected))throw Error('Unexpected fixture bytes');};
  await withAssembledHumanSources(root,()=>check(raw));await check(original);
  let failed=false;try{await withAssembledHumanSources(root,async()=>{await check(raw);throw Error('fixture failure');});}catch(e){if(e.message!=='fixture failure')throw e;failed=true;}
  if(!failed)throw Error('Child failure swallowed');await check(original);
  await writeFile(join(root,'large-assets/a.part'),Buffer.alloc(raw.length));failed=false;
  try{await withAssembledHumanSources(root,()=>{throw Error('Invalid fixture reached child');});}catch(e){if(!e.message.includes('SHA-256'))throw e;failed=true;}
  if(!failed)throw Error('Invalid segment accepted');await check(original);
  console.log('PASS hydration/restoration on success, child failure, and invalid SHA-256');
 }finally{await rm(root,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv[2]==='--self-test')await selfTest();
 else{
  const [command,...args]=process.argv.slice(2);if(!command)throw Error('Expected command');
  await withAssembledHumanSources(process.cwd(),()=>{
   const result=spawnSync(command,args,{stdio:'inherit'});if(result.error||result.status!==0)throw Error(command+' failed: '+(result.error?.message||result.status));
  });
 }
}
