import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {planVideoPacing,reviewVideoPacing,planWanMontage} from '../clip-pacing.mjs';
import {buildVideoSceneFilter} from '../smart-framing.mjs';

const ff=(args,timeout=50000)=>{
 const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y',...args],
  {encoding:'utf8',timeout,maxBuffer:600000});
 assert.equal(result.status,0,result.stderr?.slice(-750));
 return result.stdout;
};
test('bounded slow-motion reduces frozen tails but never changes voice speed',()=>{
 const short=planVideoPacing(5,3);
 assert.equal(short.known,true);
 assert.equal(short.slowdown,1.28);
 assert.ok(short.estimatedFreezeSeconds>1.1&&short.estimatedFreezeSeconds<1.3);
 const almost=planVideoPacing(2,1.8);
 assert.ok(almost.slowdown>1.1&&almost.slowdown<1.2);
 assert.equal(almost.estimatedFreezeSeconds,0);
 const long=planVideoPacing(2,5);
 assert.equal(long.slowdown,1);
 assert.equal(long.estimatedFreezeSeconds,0);
 assert.equal(planVideoPacing(4,null).known,false);
 assert.throws(()=>planVideoPacing(0,3),/scene/);
 assert.throws(()=>planVideoPacing(3,2,{maxSlowdown:6}),/slow/);
});
test('timeline advisory identifies long stills and frozen MP4 tails without touching uploads',()=>{
 const report=reviewVideoPacing(
  [{format:'mp4'},{format:'mp4'},{format:'png'},{format:'jpg'}],
  [5,2,5.5,3], [3,1.8,null,null]);
 assert.deepEqual(report.longHolds.map(x=>x.scene),[1]);
 assert.deepEqual(report.longStills.map(x=>x.scene),[3]);
 assert.equal(report.voiceSpeedUnchanged,true);
 assert.equal(report.warnings.length,2);
 assert.equal(report.scenes[1].slowdown>1,true);
 assert.throws(()=>reviewVideoPacing([],[],[1]),/inputs/);
});
test('real 0.8s source MP4 becomes 1.0s moving 30fps scene, not 0.2s frozen hold',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'studio-clip-pacing-'));
 const src=path.join(dir,'source.mp4'),out=path.join(dir,'output.mp4');
 try{
  ff(['-f','lavfi','-i','testsrc2=size=960x540:rate=30:duration=0.8',
   '-an','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',src]);
  const speed=planVideoPacing(1,0.8).slowdown;
  assert.equal(speed,1.28);
  const graph=buildVideoSceneFilter({index:0,seconds:1,framing:'preserve-wide',slowdown:speed})+
   '[v0]null[out]';
  ff(['-i',src,'-filter_complex',graph,'-map','[out]',
   '-frames:v','30','-an','-c:v','libx264','-preset','ultrafast',
   '-pix_fmt','yuv420p',out]);
  const result=spawnSync('ffprobe',['-v','error','-count_frames',
   '-select_streams','v:0','-show_entries','stream=nb_read_frames,width,height,avg_frame_rate',
   '-of','json',out],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const stream=JSON.parse(result.stdout).streams[0];
  assert.equal(stream.width,720);assert.equal(stream.height,1280);
  assert.equal(stream.nb_read_frames,'30');
  assert.equal(stream.avg_frame_rate,'30/1');
  const hashes=ff(['-i',out,'-an','-f','framemd5','-']);
  const values=hashes.split('\n').filter(x=>/^\d+,/.test(x)).map(x=>x.split(',').at(-1));
  assert.equal(values.length,30);
  assert.ok(new Set(values).size>15,'Movie became a frozen photograph after slowmotion');
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('invalid slowdowns are rejected before FFmpeg receives a filter graph',()=>{
 assert.throws(()=>buildVideoSceneFilter({index:0,seconds:2,slowdown:0.5}),/slowdown/);
 assert.throws(()=>buildVideoSceneFilter({index:0,seconds:2,slowdown:2}),/slowdown/);
 assert.match(buildVideoSceneFilter({index:0,seconds:2,slowdown:1.25}),/setpts=1\.25000\*/);
});

test('V29 allocates shorter Wan shots within available motion and honors manual weights',()=>{
 const clips=[{format:'mp4',source:'wan-image-to-video'},{format:'jpg'},{format:'mp4',source:'wan-image-to-video'}];
 const result=planWanMontage(clips,12,[2.5,null,4],undefined,.2);
 assert.ok(result.adjusted&&result.weights[0]<1&&result.weights[1]>1);
 assert.ok(Math.abs(result.targets.reduce((a,b)=>a+b,0)-12)<.01);
 assert.deepEqual(planWanMontage(clips,12,[2.5,null,4],[2,1,1],.2).weights,[2,1,1]);
 assert.equal(planWanMontage([{format:'jpg'}],4,[null],[1]).adjusted,false);
 const grade=buildVideoSceneFilter({index:0,seconds:2,grade:'wan-soft'});
 assert.match(grade,/eq=contrast=1\.025:saturation=0\.97/);
 assert.doesNotMatch(buildVideoSceneFilter({index:0,seconds:2}),/eq=contrast=1\.025/);
 assert.throws(()=>buildVideoSceneFilter({index:0,seconds:2,grade:'bad'}),/grade/);
 // Execute the actual filter on moving video, not just inspect strings.
 ff(['-f','lavfi','-i','testsrc2=size=360x640:rate=24:duration=2',
  '-filter_complex',grade+'[v0]null[out]','-map','[out]','-frames:v','60','-an','-f','null','-']);
});
