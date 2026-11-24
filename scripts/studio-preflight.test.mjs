import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectProjectForRender} from '../studio-preflight.mjs';

const file=async()=>({isFile:()=>true,size:8192});
const missing=new Set();
const checkFile=async name=>missing.has(name)?Promise.reject(Error('ENOENT')):file();
const project=()=>({
 id:'project-safe-123',voiceSource:'uploaded',
 files:{voice:'/data/voice.mp3',subtitle:'/data/captions.srt'},
 clips:{'0-0':{path:'/data/1.jpg'},'0-1':{path:'/data/2.jpg'}},
 job:{status:'EMPTY',attempts:0},asrJob:{attempts:0}
});

test('preflight recognizes a complete no-API render with real uploaded voice',async()=>{
 const data=await inspectProjectForRender({project:project(),conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.equal(data.ready,true);
 assert.equal(data.paidAIRequired,false);
 assert.equal(data.externalAIRequestsRequired,0);
 assert.equal(data.renderAttemptsRemaining,3);
 assert.equal(data.missingSceneNumbers.length,0);
});
test('missing scenes and voice produce clear next action without modifying project',async()=>{
 const p=project();p.files.voice=null;delete p.clips['0-1'];
 const original=JSON.stringify(p);
 const data=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.equal(data.ready,false);
 assert.equal(data.nextAction,'voice');
 assert.deepEqual(data.missingSceneNumbers,[2]);
 assert.equal(JSON.stringify(p),original);
});
test('robotic demo voice cannot count as production-ready by default',async()=>{
 const p=project();p.voiceSource='espeak-ng';
 const blocked=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 const opted=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile,allowRobotVoice:true});
 assert.equal(blocked.ready,false);assert.equal(opted.ready,true);
});
test('license credits are explicitly surfaced for imported CC BY',async()=>{
 const p=project();
 p.clips['0-0']={...p.clips['0-0'],source:'commons',license:'CC BY 4.0',attributionRequired:true};
 const report=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.equal(report.ready,true);
 assert.equal(report.stages.find(x=>x.id==='rights').requiresAttribution,true);
});
test('Whisper limit, missing files and render queue correctly block MP4',async()=>{
 const p=project();delete p.files.subtitle;p.asrJob.attempts=2;
 const blocked=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.equal(blocked.nextAction,'subtitles');
 const p2=project();p2.job.status='PROCESSING';
 const busy=await inspectProjectForRender({project:p2,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.equal(busy.ready,false);assert.equal(busy.nextAction,'montage');
 missing.add('/data/2.jpg');
 const missingPhoto=await inspectProjectForRender({project:project(),conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.deepEqual(missingPhoto.missingSceneNumbers,[2]);
 missing.clear();
});
test('invalid project identifiers or extra scenes are safely rejected',async()=>{
 await assert.rejects(inspectProjectForRender({project:project(),conceptIndex:0,sceneCount:11,checkFile}),/Неверный/);
 await assert.rejects(inspectProjectForRender({project:project(),conceptIndex:4,sceneCount:2,checkFile}),/Неверный/);
});

test('preflight calls out diagram-heavy archive without pretending to verify history',async()=>{
 const p=project();
 p.clips['0-0']={...p.clips['0-0'],source:'commons',sourceTitle:'File:Vostok spacecraft drawing.jpg'};
 p.clips['0-1']={...p.clips['0-1'],source:'commons',sourceTitle:'File:Vostok cutaway scheme.png'};
 const r=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:2,asrInstalled:true,checkFile});
 assert.equal(r.ready,true);
 assert.equal(r.stages.find(x=>x.id==='editorial').requiresReview,true,'a diagram in the hook deserves an editorial warning even with two scenes');
});

test('V30 preflight distinguishes accepted AI motion, warning clips, stills and missing scenes',async()=>{
 const p=project();
 p.clips={
  '0-0':{path:'/data/1.mp4',format:'mp4',source:'wan-image-to-video',motionQuality:{status:'PASS'}},
  '0-1':{path:'/data/2.mp4',format:'mp4',source:'wan-image-to-video',motionQuality:{status:'WARN'}},
  '0-2':{path:'/data/3.jpg',format:'jpg',source:'original-illustration'},
  '0-3':{path:'/data/4.mp4',format:'mp4',source:'uploaded'}
 };
 const original=JSON.stringify(p);
 const report=await inspectProjectForRender({project:p,conceptIndex:0,sceneCount:5,checkFile});
 assert.deepEqual(report.motionReadiness,{accepted:[1,2],needsReview:[2],stillIllustrations:[3],ordinaryVideos:[4],missing:[5]});
 assert.equal(report.ready,false);assert.equal(report.nextAction,'scenes');
 assert.equal(report.stages.find(x=>x.id==='motion').requiresReview,true);
 assert.equal(JSON.stringify(p),original);
});
