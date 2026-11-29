// One real, reproducible release-candidate build. No deploy, no migration, no payments.
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,readFile,lstat,readdir,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative,dirname} from 'node:path';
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
function git(args,cwd=root){
 const p=spawnSync('git',args,{cwd,encoding:'utf8'});
 if(p.error||p.status!==0)fail('git '+args.join(' ')+' failed');
 return p.stdout.trim();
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
 const server=await readFile(join(root,'dist/server/index.js'),'utf8');
 if(!server.includes('/api/account/me')||!server.includes('/video-beta/video-editor/')||!server.includes('Render QA preview: static assets only'))fail('Unexpected server bundle');
 console.log('[BETA BUILD] VERIFIED',JSON.stringify({betaFiles:indexed.size,totalFiles:total,source:pin,inventorySha256:hash(raw),serverSha256:hash(server)}));
}
if(Number(process.versions.node.split('.')[0])<22)fail('Node.js 22 or newer required');
if(await realpath(git(['rev-parse','--show-toplevel']))!==root)fail('Run from repository root');
if(git(['status','--porcelain']))fail('Integration checkout must be clean');
if(!['release/v46-public-beta-integration','fix/human-v2-android-pilot'].includes(git(['branch','--show-current'])))fail('Use reviewed integration or preview branch');
if(!((await readFile(join(root,'scripts/build-integrated-beta.mjs'),'utf8')).includes(pin)))fail('Integration pin changed');
if(spawnSync('git',['cat-file','-e',pin+'^{commit}'],{cwd:root,stdio:'ignore'}).status!==0)run('git',['fetch','--no-tags','origin','refs/heads/fix/human-v2-android-pilot']);
git(['cat-file','-e',pin+'^{commit}']);
const work=await mkdtemp(join(tmpdir(),'golosovaya-v46-')),preview=join(work,'preview');
let added=false;
try{
 run('git',['worktree','add','--detach',preview,pin]);added=true;
 const archives=['golosovaya-studio-ara-pilot.zip','ara-v8-appearance.zip','ara-v9-materials.zip',...Array.from({length:6},(_,i)=>'ara-v11-cast-'+String(i+1).padStart(2,'0')+'.zip'),'ara-v12-motion.zip',...Array.from({length:3},(_,i)=>'ara-v13-environments-'+String(i+1).padStart(2,'0')+'.zip')];
 for(const name of archives){const s=await lstat(join(preview,name));if(!s.isFile()||s.isSymbolicLink()||s.size<22)fail('Missing pinned archive '+name);}
 run('python3',['scripts/install-ara-build.py','golosovaya-studio-ara-pilot.zip','--archive-check'],preview);
 run('npm',['ci','--no-audit','--no-fund']);
 run('npm',['ci','--no-audit','--no-fund'],preview);
 run('npm',['run','test:beta-integration']);
 run('npm',['test']);
 run('npm',['run','build:integrated'],root,{ARA_PREVIEW_CHECKOUT:preview});
 await verifyIntegrated();
 // Invoke the installed Wrangler directly; do NOT call cloudflare:check, which rebuilds.
 run(join(root,'node_modules/.bin/wrangler'),['deploy','--dry-run','--outdir',join(work,'wrangler-dry-run')]);
 if(git(['status','--porcelain']))fail('Build modified tracked source files');
 console.log('[BETA BUILD] PASS: real tests, integrated assets, Wrangler dry-run. NOT DEPLOYED. Browser/Android checks still required.');
}catch(error){
 console.error('[BETA BUILD] BLOCKED/FAIL:',error.message);
 process.exitCode=1;
}finally{
 if(added){
  const p=spawnSync('git',['worktree','remove','--force',preview],{cwd:root,stdio:'inherit'});
  if(p.status!==0){console.error('Temporary worktree retained:',preview);process.exitCode=1;}
  else await rm(work,{recursive:true,force:true});
 }else await rm(work,{recursive:true,force:true});
}
