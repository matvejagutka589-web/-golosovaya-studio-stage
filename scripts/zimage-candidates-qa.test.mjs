import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';

const kitCode=await readFile(new URL('../free-gpu-kit.js',import.meta.url),'utf8');
const pathRunner=new URL('../gpu-zimage-runner.py',import.meta.url);
const project={id:'studio-zimage-qa-2026',director:0,topic:'Secret historic station',
style:'cinematic',concepts:[{world:'Realistic steam train station in historical era',
scenes:[{shot:'An engineer walks through a steam-filled platform',
 prompt:'A railway engineer approaches the locomotive as white steam rises'}]}]};
const getManifest=()=>{
 const w={};runInNewContext(kitCode,{window:w,TextEncoder,Uint8Array,DataView});
 return JSON.parse(JSON.stringify(w.__studioGpuKit.manifest(project)));
};
const py=(cwd,args)=>spawnSync('python3',['gpu-zimage-runner.py',...args],{
 cwd,encoding:'utf8',timeout:30000});

test('Image worker validates storyboard and explicit local candidate limits without GPU allocation',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'zimage-dryrun-'));
 try{
  await copyFile(pathRunner,join(dir,'gpu-zimage-runner.py'));
  await writeFile(join(dir,'studio-gpu-manifest.json'),JSON.stringify(getManifest()));
  for(const count of ['1','2','3']){
   const r=py(dir,['--dry-run','--candidates',count]);
   assert.equal(r.status,0,r.stderr);
   assert.match(r.stdout,/no GPU, no spend/);
   assert.match(r.stdout,new RegExp('candidate cap '+count));
  }
  const bad=py(dir,['--dry-run','--candidates','30']);
  assert.notEqual(bad.status,0);
  const unsafe=getManifest();unsafe.ownerGpuChargesAuthorized=true;
  await writeFile(join(dir,'studio-gpu-manifest.json'),JSON.stringify(unsafe));
  const denied=py(dir,['--dry-run']);
  assert.notEqual(denied.status,0);assert.match(denied.stderr,/billable|authoriz/i);
  const corrupt=getManifest();corrupt.scenes[0].file='../escape.png';
  await writeFile(join(dir,'studio-gpu-manifest.json'),JSON.stringify(corrupt));
  const escape=py(dir,['--dry-run']);
  assert.notEqual(escape.status,0);assert.match(escape.stderr,/filename/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('actual PIL pixel analysis rejects blank and duplicate scenes without claiming artistic verification',async()=>{
 const code=[
  'import importlib.util',
  'from PIL import Image,ImageDraw',
  'spec=importlib.util.spec_from_file_location("studio_z_quality",r"__RUNNER__")',
  'runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)',
  'blank=Image.new("RGB",(720,1280),(125,125,125))',
  'q=runner.score_image(blank)',
  'assert q["critical"] and "flat_or_blank" in q["flags"],q',
  'scene=Image.new("RGB",(720,1280),(25,32,43))',
  'd=ImageDraw.Draw(scene)',
  'for i in range(40):',
  '  y=80+i*28',
  '  d.rectangle((60,y,660,y+9),fill=(min(240,100+i*3),160,170))',
  '  d.ellipse((120+i*8,100+i*15,300+i*4,300+i*15),fill=(180,130,90))',
  'first=runner.score_image(scene)',
  'assert first["critical"] is False,first',
  'again=runner.score_image(scene,[first["fingerprint"]])',
  'assert again["critical"] and "near_duplicate_scene" in again["flags"],again',
  'assert first["verifiedArtisticQuality"] is False',
  'assert first["verifiedHistoricalAccuracy"] is False',
  'print("MODEL-FREE PIXEL QA PASS:",first["score"],q["flags"],again["flags"])'
 ].join('\n').replace('__RUNNER__',fileURLToPath(pathRunner).replace(/\\/g,'\\\\'));
 const cmd=spawnSync('python3',['-c',code],{encoding:'utf8',timeout:30000});
 assert.equal(cmd.status,0,cmd.stderr);
 assert.match(cmd.stdout,/MODEL-FREE PIXEL QA PASS/);
});
test('first-frame directions require visually checking model results and never imply archive authenticity',()=>{
 assert.match(kitCode,/PHOTOREALISTIC HISTORICAL FILM STILL/);
 assert.match(kitCode,/not an authenticated historical photograph/);
 assert.match(kitCode,/--candidates 2 or 3/);
 assert.match(kitCode,/Technical scoring rejects blank and near-duplicate/);
});
