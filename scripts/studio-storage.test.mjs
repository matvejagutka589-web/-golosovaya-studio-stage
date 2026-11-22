import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {loadProjectState,saveProjectState} from '../studio-storage.mjs';

test('saved MP4, voice, captions, images, render quality and attempts survive restart',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'studio-store-test-'));
 const id='studio-test-1234567890';
 try{
  const voice=path.join(root,id+'-voice.wav');
  const mp4=path.join(root,id+'-1.mp4');
  const photo=path.join(root,id+'-image.png');
  await Promise.all([writeFile(voice,'audio'),writeFile(mp4,'video'),writeFile(photo,'image')]);
  const key='gstudio/v03/'+id+'/scene-0-0-0123456789abcdef';
  const project={
   id,files:{voice},clips:{'0-0':{path:photo,format:'png'}},
   formats:{'0-0':'png'},
   images:new Map([[key,{path:photo,mime:'image/png',kind:'scene',concept:0,index:0}]]),
   job:{status:'COMPLETED',attempts:2,quality:{status:'PASS',checks:[{key:'duration',status:'PASS'}]}},
   asrJob:{status:'COMPLETED',attempts:1,rawTranscript:'Распознавание готово'},
   subtitleOrigin:'whisper',output:mp4,imageAttempts:{'scene-0-0':2},imageTotal:2,
   motionJobs:{},motionTotal:0
  };
  await saveProjectState(project,root);
  const restored=loadProjectState(id,root);
  assert.equal(restored.output,mp4);
  assert.equal(restored.job.status,'COMPLETED');
  assert.equal(restored.job.quality.checks[0].status,'PASS');
  assert.equal(restored.files.voice,voice);
  assert.equal(restored.clips['0-0'].path,photo);
  assert.equal(restored.images.get(key).mime,'image/png');
  assert.equal(restored.imageTotal,2);
  assert.equal(restored.asrJob.rawTranscript,'Распознавание готово');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('interrupted renders and missing outputs are not reported as completed',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'studio-store-test-'));
 const id='studio-test-failed-123';
 try{
  const base={id,files:{},clips:{},formats:{},images:new Map(),
   asrJob:{status:'PROCESSING',attempts:1},
   job:{status:'CHECKING',attempts:1},imageAttempts:{},imageTotal:0,
   motionJobs:{'0-0':{status:'IN_PROGRESS',attempts:1}},motionTotal:1};
  await saveProjectState(base,root);
  const interrupted=loadProjectState(id,root);
  assert.equal(interrupted.job.status,'FAILED');
  await saveProjectState({...base,job:{status:'SPEAKING',attempts:1}},root);
  assert.equal(loadProjectState(id,root).job.status,'FAILED');
  assert.equal(interrupted.asrJob.status,'FAILED');
  assert.equal(interrupted.motionJobs['0-0'].status,'FAILED');
  await saveProjectState({...base,job:{status:'COMPLETED',attempts:1},output:path.join(root,'not-there.mp4')},root);
  assert.equal(loadProjectState(id,root).job.status,'FAILED');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('corrupted snapshot and unsafe paths fail closed',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'studio-store-test-'));
 const id='studio-test-bad-123456';
 try{
  assert.equal(loadProjectState('../escape',root),null);
  await writeFile(path.join(root,id+'-state.json'),'{broken');
  assert.equal(loadProjectState(id,root),null);
  const outside=path.join(os.tmpdir(),'not-owned-by-studio.wav');
  await writeFile(outside,'audio');
  try{
   await saveProjectState({id,files:{voice:outside},clips:{},images:new Map(),job:{status:'EMPTY'},asrJob:{status:'EMPTY'}},root);
   assert.equal(loadProjectState(id,root).files.voice,undefined);
  }finally{await rm(outside,{force:true});}
 }finally{await rm(root,{recursive:true,force:true});}
});
