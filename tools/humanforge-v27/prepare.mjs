// Isolated HumanForge V27 candidate generation; does NOT modify the Ara runtime.
// Usage: node tools/humanforge-v27/prepare.mjs <pinned upstream checkout> <output dir> <Chrome executable>
// Install upstream dependencies first; install this repository's playwright-core.
// Upstream MIT / asset CC0, retain license notices. No external requests from the page.
import {readFile,writeFile,mkdir,unlink,copyFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const PIN="2226df1f50a04c5a8e1c02ea33780d28337dfbb1";
const PRESETS=[{"id":"forge-man","config":{"gender":1,"age":0.45,"muscle":0.55,"weight":0.48,"skin":"middleage_caucasian_male","hair":"short02","eyes":"brown","clothes":["male_casualsuit01","shoes01"]}},{"id":"forge-woman","config":{"gender":0,"age":0.35,"muscle":0.35,"weight":0.45,"skin":"young_caucasian_female","hair":"toigo_blunt_bob","eyes":"green","clothes":["toigo_female_suit_2","shoes02"]}}];
function gate(bones,expressions){
 const norm=n=>String(n).replace(/^mixamorig[:_]?/i,'');
 const b=new Set(bones.map(norm)),x=new Set(expressions);
 const required=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftEye','RightEye',...['Left','Right'].flatMap(s=>['Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase',...['Index','Middle','Ring','Pinky','Thumb'].flatMap(d=>[1,2,3].map(i=>'Hand'+d+i))].map(n=>s+n))];
 const vis=['PP','FF','DD','kk','CH','SS','nn','RR','aa','E','I','O','U'].map(x=>'viseme_'+x);
 const face=['eyeBlinkLeft','eyeBlinkRight','eyeWideLeft','eyeWideRight','browInnerUp','browOuterUpLeft','browOuterUpRight','jawOpen','mouthSmile','mouthFrown','mouthPress','mouthPucker','mouthStretch'];
 const missingBones=required.filter(n=>!b.has(n)),missingVisemes=vis.filter(n=>!x.has(n)),missingFace=face.filter(n=>!x.has(n));
 return {bones:b.size,expressions:x.size,missingBones,missingVisemes,missingFace,nameNormalizationRequired:bones.some(n=>norm(n)!==n),directRigGate:missingBones.length||missingVisemes.length||missingFace.length?'BLOCKED':'PASS',visualAcceptance:'NOT TESTED'};
}
function inspectGlb(data){
 const bytes=Buffer.from(data);
 if(bytes.length<20||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length||bytes.readUInt32LE(16)!==0x4e4f534a)throw Error('Invalid GLB header');
 const size=bytes.readUInt32LE(12);if(size<2||size+20>bytes.length)throw Error('Invalid GLB JSON length');
 const doc=JSON.parse(bytes.subarray(20,20+size).toString('utf8').trim());
 const bones=[...new Set((doc.skins||[]).flatMap(s=>s.joints||[]))].map(i=>doc.nodes?.[i]?.name||'');
 const morphs=[...new Set((doc.meshes||[]).flatMap(m=>m.extras?.targetNames||[]))];
 const triangles=(doc.meshes||[]).reduce((sum,m)=>sum+(m.primitives||[]).reduce((n,p)=>n+((p.mode??4)===4?Math.floor((doc.accessors?.[p.indices??p.attributes?.POSITION]?.count||0)/3):0),0),0);
 if(!bones.length||!triangles)throw Error('Missing skinned triangle mesh');
 return {bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),triangles,...gate(bones,morphs),animations:doc.animations?.length||0,fullAraCompatibility:'NOT TESTED'};
}
if(process.argv[2]==='--selftest'){
 const a=gate(['mixamorig:Hips','mixamorig:Head'],['jawOpen']);assert.equal(a.directRigGate,'BLOCKED');assert.ok(a.nameNormalizationRequired);assert.equal(a.missingVisemes.length,13);assert.throws(()=>inspectGlb(Buffer.alloc(20)),/Invalid GLB/);console.log('PASS V27 gate logical selftest');process.exit(0);
}
const [checkoutArg,outArg,chromeArg]=process.argv.slice(2);
if(!checkoutArg||!outArg||!chromeArg)throw Error('Usage: prepare.mjs <pinned checkout> <output dir> <Chrome executable>');
const checkout=resolve(checkoutArg),out=resolve(outArg),chrome=resolve(chromeArg);
const actual=execFileSync('git',['-C',checkout,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(actual!==PIN)throw Error('HumanForge commit mismatch: '+actual);
if(execFileSync('git',['-C',checkout,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim())throw Error('HumanForge tracked checkout must be clean');
const manifest=JSON.parse(await readFile(join(checkout,'assets/human/manifest.json'),'utf8'));
assert.equal(manifest.format,'humanforge-human');assert.equal(manifest.bones.length,52);
for(const p of PRESETS){assert.ok(manifest.skins.some(x=>x.id===p.config.skin));assert.ok(manifest.eyes.includes(p.config.eyes));for(const id of [p.config.hair,...p.config.clothes])assert.ok(manifest.proxies.some(x=>x.id===id));}
const before=gate(manifest.bones.map(b=>b.name),Object.values(manifest.expressions));
await mkdir(out,{recursive:true});
await copyFile(join(checkout,'LICENSE'),join(out,'HUMANFORGE-LICENSE.txt'));
await copyFile(join(checkout,'LICENSE.ASSETS.md'),join(out,'HUMANFORGE-ASSET-LICENSE.md'));
await writeFile(join(out,'source-audit.json'),JSON.stringify({upstream:PIN,...before},null,2));
const port=18727,pageName='ara-v27-candidate-'+process.pid+'.html',pagePath=join(checkout,'demo',pageName);
if(existsSync(pagePath))throw Error('Refusing to overwrite export page');
const html='<!doctype html><meta charset="utf-8"><script type="module">import {HumanAvatar,loadHumanPackage} from "../src/human/runtime.ts";import {exportHumanGLB} from "../src/human/export.ts";const pkg=await loadHumanPackage("/human");window.exportCandidate=async config=>{const avatar=new HumanAvatar(pkg);avatar.textureSize="1k";await avatar.setConfig(config);const bytes=await exportHumanGLB(avatar);return Array.from(bytes);};</script>';
let server,browser,created=false;
try{
 await writeFile(pagePath,html,{flag:'wx'});created=true;
 const vite=join(checkout,'node_modules/vite/bin/vite.js');if(!existsSync(vite))throw Error('Install pinned HumanForge dependencies first');
 server=spawn(process.execPath,[vite,'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:checkout,stdio:'inherit'});
 const url='http://127.0.0.1:'+port+'/'+pageName;
 let ready=false;for(let i=0;i<80;i++){if(server.exitCode!==null)throw Error('Vite stopped');try{if((await fetch(url)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 if(!ready)throw Error('Vite startup failed');
 const {chromium}=await import('playwright-core');browser=await chromium.launch({executablePath:chrome,headless:true});
 const page=await browser.newPage();page.on('pageerror',e=>console.error(e));
 await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin==='http://127.0.0.1:'+port||u.protocol==='data:'||u.protocol==='blob:'?route.continue():route.abort();});
 await page.goto(url);await page.waitForFunction(()=>typeof window.exportCandidate==='function',{},{timeout:120000});
 const candidates=[];
 for(const p of PRESETS){
  const bytes=Buffer.from(await page.evaluate(c=>window.exportCandidate(c),p.config));
  const info=inspectGlb(bytes);await writeFile(join(out,p.id+'.glb'),bytes,{flag:'wx'});
  candidates.push({id:p.id,...info});
  await writeFile(join(out,'candidate-report.json'),JSON.stringify({upstream:PIN,sourceGate:before,candidates,production:'UNCHANGED'},null,2));
 }
 console.log(JSON.stringify({candidates},null,2));
}finally{await browser?.close();server?.kill();if(created)await unlink(pagePath).catch(()=>{});}
