// One real, reproducible release-candidate build. No deploy, no migration, no payments.
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,readFile,lstat,readdir,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';

const pin='f7a49f5d9409481d3f5d76ead2e47d552216ceb9';
const root=await realpath(process.cwd());
const env={...process.env,CI:'true'};
const hash=b=>createHash('sha256').update(b).digest('hex');
const fail=message=>{throw Error(message);};
function run(command,args,cwd=root,extra={}){
 console.log('[BETA BUILD]',command,...args);
 const p=spawnSync(command,args,{cwd,env:{...env,...extra},stdio:'inherit'});
 if(p.error||p.status!==0)fail(command+' failed: '+(p.error?.message||p.status));
}
async function allFiles(dir){
 const out=[];
 for(const name of (await readdir(dir)).sort()){
  const p=join(dir,name),s=await lstat(p);
  if(s.isSymbolicLink())fail('Symlink: '+p);
  if(s.isDirectory())out.push(...await allFiles(p));
  else if(s.isFile())out.push(p);
  else fail('Unexpected entry '+p);
 }
 return out;
}
async function verifyIntegrated(){
 const dist=join(root,'dist/client'),beta=join(dist,'video-beta'),inventoryPath=join(beta,'inventory.json');
 const raw=await readFile(inventoryPath),inventory=JSON.parse(raw),availability=JSON.parse(await readFile(join(beta,'availability.json'),'utf8'));
 if(inventory.source!==pin||inventory.version!==46||availability.source!==pin||availability.version!==46||availability.profile!=='experimental'||availability.inventorySha256!==hash(raw))fail('Invalid V46 inventory/availability linkage');
 if(!Array.isArray(inventory.files)||!inventory.files.length)fail('Empty V46 inventory');
 const indexed=new Set();
 for(const entry of inventory.files){
  const p=resolve(beta,entry.path);
  if(!p.startsWith(beta+'/')||relative(beta,p)!==entry.path||indexed.has(entry.path))fail('Invalid inventory path: '+entry.path);
  indexed.add(entry.path);
  const s=await lstat(p);
  if(!s.isFile()||s.isSymbolicLink()||s.size!==entry.bytes||hash(await readFile(p))!==entry.sha256)fail('Asset verification failed: '+entry.path);
 }
 // Required runtime catalogs must be in the actual final hashed inventory.
 for(const [name,key] of [['cast','characters'],['motion-v12','clips'],['environments-v13','environments']]){
  const path='integrated-pilot/'+name+'/catalog.json';
  if(!indexed.has(path))fail('Missing required Ara runtime catalog: '+path);
  const catalog=JSON.parse(await readFile(join(beta,path),'utf8'));
  if(!Array.isArray(catalog[key])||!catalog[key].length)fail('Empty Ara runtime catalog: '+path);
 }
 for(const name of ['motion-assets.bundle.js','motion-lab-ui.js']){
  const code=await readFile(join(beta,'video-editor',name),'utf8');
  if(!code.includes('/video-beta/integrated-pilot/cast/catalog.json'))fail('Ara cast URL not rebased in '+name);
 }
 const actual=(await allFiles(beta)).map(p=>relative(beta,p)).filter(p=>!['inventory.json','availability.json'].includes(p));
 if(actual.length!==indexed.size||actual.some(p=>!indexed.has(p)))fail('Missing or unexpected beta assets');
 const shell=await readFile(join(dist,'studio-shell.asset'),'utf8'),baseEditor=await readFile(join(dist,'video-editor/motion-shell.asset'),'utf8'),betaEditor=await readFile(join(beta,'video-editor/motion-shell.asset'),'utf8');
 if(!shell.includes('data-beta-source="'+pin+'"')||!shell.includes('id="video-workspace"')||!shell.includes('id="video-beta-link"'))fail('Main studio shell missing integration');
 if(baseEditor.includes('ara-pilot-46-camera2')||!betaEditor.includes('ara-pilot-46-camera2'))fail('Stable/beta shell separation failed');
 for(const [html,url] of [[betaEditor,'https://local.invalid/video-beta/video-editor/'],[baseEditor,'https://local.invalid/video-editor/']]){
  for(const match of html.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)){
   const value=match[1];if(value.startsWith('#')||value.startsWith('data:'))continue;
   const u=new URL(value,url);if(u.origin!=='https://local.invalid')continue;
   const p=resolve(dist,'.'+decodeURIComponent(u.pathname));
   if(!p.startsWith(dist+'/'))fail('Invalid shell asset URL: '+value);
   const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())fail('Missing shell file: '+value);
   if(url.includes('/video-beta/')&&!p.startsWith(beta+'/'))fail('Beta shell uses stable asset: '+value);
  }
 }
 const total=(await allFiles(dist)).length;
 if(total>20000)fail('Free static file count exceeded: '+total);
 for(const path of await allFiles(dist)){if((await lstat(path)).size>25*1024*1024)fail('Free static file size exceeded: '+relative(dist,path));}
 const entry=shell.match(/<script\b[^>]*\bsrc="(\.\/studio-app\.[a-f0-9]{12}\.js)"/);
 if(!entry)fail('Main application entry missing');
 const appPath=join(dist,entry[1]),app=await readFile(appPath);
 if(hash(app).slice(0,12)!==entry[1].match(/\.([a-f0-9]{12})\.js$/)[1])fail('Main app content hash mismatch');
 if(!app.includes(Buffer.from('/video-beta/availability.json'))||!app.includes(Buffer.from('/video-beta/video-editor/')))fail('Main app missing V46 integration');
 const server=await readFile(join(root,'dist/server/index.js'),'utf8');
 if(!server.includes('/api/account/me')||!server.includes('/video-beta/video-editor/')||!server.includes('STUDIO_RENDER_PREVIEW')||!server.includes('/api/health'))fail('Unexpected server bundle');
 console.log('[BETA BUILD] VERIFIED',JSON.stringify({betaFiles:indexed.size,totalFiles:total,source:pin,inventorySha256:hash(raw),serverSha256:hash(server)}));
}
if(Number(process.versions.node.split('.')[0])<22)fail('Node.js 22 or newer required');
if(process.argv.includes('--built')){
 await verifyIntegrated();
 console.log('[BETA BUILD] PASS: finished static artifact and server bundle verification. No live browser or production approval.');
}else{
 // The embedded renderer is already pinned by its exact Git tree and 1012 blob hashes.
 // No second checkout, network fetch from Git, or worktree is needed.
 const work=await mkdtemp(join(tmpdir(),'golosovaya-v46-dry-'));
 try{
  run('npm',['ci','--no-audit','--no-fund']);
  run('npm',['run','build']);
  // npm run build includes --built verification; this also checks the final Wrangler package.
  run(join(root,'node_modules/.bin/wrangler'),['deploy','--dry-run','--outdir',join(work,'wrangler-dry-run')]);
  console.log('[BETA BUILD] PASS: tests, integrated assets and Wrangler dry-run. NOT DEPLOYED. Browser/Android checks still required.');
 }catch(error){console.error('[BETA BUILD] BLOCKED/FAIL:',error.message);process.exitCode=1;}
 finally{await rm(work,{recursive:true,force:true});}
}
