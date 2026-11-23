import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,copyFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {checkOpeningVisuals,checkMontageVisuals,frameLuminanceDeviation,rgbFrameDifference} from '../hook-quality.mjs';

const run=args=>{
 const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],
  {timeout:18000,maxBuffer:600000});
 assert.equal(result.status,0,result.stderr?.toString());
};
test('raw difference correctly detects identical and clearly different RGB images',()=>{
 const a=Buffer.alloc(24*24*3,120),b=Buffer.alloc(24*24*3,120),c=Buffer.alloc(24*24*3,190);
 assert.equal(rgbFrameDifference(a,b),0);
 assert.equal(rgbFrameDifference(a,c),70);
 assert.throws(()=>rgbFrameDifference(a,Buffer.alloc(1)));
});
test('real FFmpeg image inspection warns about duplicated opening shots',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-hook-'));
 try{
  const first=path.join(dir,'first.jpg'),second=path.join(dir,'second.jpg'),third=path.join(dir,'third.jpg');
  run(['-f','lavfi','-i','color=c=0x204060:s=720x1280','-frames:v','1','-update','1',first]);
  run(['-f','lavfi','-i','color=c=0x204060:s=720x1280','-frames:v','1','-update','1',second]);
  run(['-f','lavfi','-i','color=c=0xe09030:s=720x1280','-frames:v','1','-update','1',third]);
  const repeat=await checkOpeningVisuals([{path:first},{path:second},{path:third}]);
  assert.equal(repeat.status,'WARN',JSON.stringify(repeat));
  assert.deepEqual(repeat.nearIdentical,[1]);
  assert.ok(repeat.distances[0]<1);
  assert.ok(repeat.distances[1]>40);
  const pass=await checkOpeningVisuals([{path:first},{path:third},{path:second}]);
  assert.equal(pass.status,'PASS',JSON.stringify(pass));
  assert.equal(pass.nearIdentical.length,0);
  assert.equal((await checkOpeningVisuals([{path:first}])).status,'SKIP');
  const unreadable=await checkOpeningVisuals([{path:first},{path:'/does/not/exist.jpg'},{path:third}]);
  assert.equal(unreadable.status,'SKIP');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('real frame thumbnail audit finds reused images under different file names and flat filler',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-visual-reuse-'));
 const first=path.join(dir,'scene-a.png'),second=path.join(dir,'solid.png'),
  third=path.join(dir,'scene-same-photo-different-name.png');
 try{
  run(['-f','lavfi','-i','testsrc2=size=720x1280:rate=1','-frames:v','1','-update','1',first]);
  run(['-f','lavfi','-i','color=c=0x151a24:s=720x1280:r=1','-frames:v','1','-update','1',second]);
  await copyFile(first,third);
  const result=await checkMontageVisuals([{path:first},{path:second},{path:third}]);
  assert.equal(result.status,'WARN',JSON.stringify(result));
  assert.equal(result.auditedScenes,3);
  assert.ok(result.duplicatePairs.some(p=>p.first===1&&p.second===3));
  assert.deepEqual(result.flatSceneNumbers,[2]);
  assert.equal(frameLuminanceDeviation(Buffer.alloc(24*24*3,140)),0);
  assert.throws(()=>frameLuminanceDeviation(Buffer.alloc(10)),/thumbnail/);
  assert.equal((await checkMontageVisuals([{path:'/missing/not-found.jpg'}])).status,'SKIP');
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('visual auditor rejects impossible threshold and out of range number of scenes',async()=>{
 await assert.rejects(checkMontageVisuals([],{}),/Expected/);
 await assert.rejects(checkMontageVisuals([{path:'/none.jpg'}],{duplicateThreshold:90}),/threshold/);
 await assert.rejects(checkMontageVisuals(Array.from({length:11},()=>({path:'/none.jpg'}))),/Expected/);
});
