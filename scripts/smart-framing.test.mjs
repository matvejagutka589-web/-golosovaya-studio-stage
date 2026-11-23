import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {framingDecision,probeStillDimensions,buildStillSceneFilter,buildVideoSceneFilter} from '../smart-framing.mjs';

const ffmpeg=(args,timeout=30000)=>{
 const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],
  {timeout,maxBuffer:6*1024*1024});
 assert.equal(r.status,0,String(r.stderr||'').slice(-600));
 return r.stdout;
};

test('real vertical photographs remain full-frame; square and landscape photos keep context',()=>{
 assert.equal(framingDecision(720,1280).mode,'classic');
 assert.equal(framingDecision(1080,1440).mode,'classic');
 assert.equal(framingDecision(1000,1200).mode,'preserve-wide');
 assert.equal(framingDecision(800,800).mode,'preserve-wide');
 assert.equal(framingDecision(1920,1080).mode,'preserve-wide');
 assert.equal(framingDecision(0,0).mode,'classic');
 assert.equal(framingDecision(NaN,1080).mode,'classic');
});

test('original landscape image remains visible from left to right in exported portrait video',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'studio-smart-framing-'));
 const wide=path.join(dir,'wide.png'),vertical=path.join(dir,'vertical.png');
 const out=path.join(dir,'smart.mp4');
 try{
  ffmpeg(['-f','lavfi','-i','color=c=green:s=1280x720:r=1',
   '-vf','drawbox=x=0:y=0:w=330:h=720:color=red:t=fill,'+
     'drawbox=x=950:y=0:w=330:h=720:color=blue:t=fill',
   '-frames:v','1','-update','1',wide]);
  ffmpeg(['-f','lavfi','-i','color=c=red:s=720x1280:r=1','-frames:v','1','-update','1',vertical]);
  assert.equal((await probeStillDimensions(wide)).mode,'preserve-wide');
  assert.equal((await probeStillDimensions(vertical)).mode,'classic');
  const filter=buildStillSceneFilter({index:0,seconds:1.2,camera:'none',framing:'preserve-wide'})+
   '[v0]null[out]';
  ffmpeg(['-loop','1','-framerate','30','-t','1.35','-i',wide,
   '-filter_complex',filter,'-map','[out]','-frames:v','36',
   '-c:v','libx264','-preset','ultrafast','-crf','24','-pix_fmt','yuv420p',out],45000);
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=width,height,avg_frame_rate',
   '-of','json',out],{encoding:'utf8'});
  assert.equal(probe.status,0,probe.stderr);
  const result=JSON.parse(probe.stdout).streams[0];
  assert.equal(result.width,720);
  assert.equal(result.height,1280);
  assert.equal(result.avg_frame_rate,'30/1');
  const frame=ffmpeg(['-i',out,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);
  assert.equal(frame.length,720*1280*3);
  const rgb=(x,y)=>[...frame.subarray((y*720+x)*3,(y*720+x)*3+3)];
  const left=rgb(40,640),right=rgb(680,640),center=rgb(360,640);
  assert.ok(left[0]>left[2]+45,'left red subject disappeared: '+left);
  assert.ok(right[2]>right[0]+40,'right blue subject disappeared: '+right);
  assert.ok(center[1]>center[0]+30,'center original image missing: '+center);
  assert.notEqual((await readFile(wide)).length,0);
 }finally{await rm(dir,{force:true,recursive:true});}
});

test('all motion directions preserve output bindings and parameter safeguards',()=>{
 for(const framing of ['classic','preserve-wide']){
  for(const camera of ['none','cinematic','push','pan']){
   const filter=buildStillSceneFilter({index:2,seconds:2.55,camera,framing});
   assert.match(filter,/\[v2\];$/);
   assert.match(filter,/trim=duration=2\.55000/);
   assert.doesNotMatch(filter,/\n/);
   if(framing==='preserve-wide')assert.match(filter,/overlay=x=\(W-w\)\/2/);
  }
 }
 assert.throws(()=>buildStillSceneFilter({index:20,seconds:2}),/index/);
 assert.throws(()=>buildStillSceneFilter({index:0,seconds:0}),/length/);
 assert.throws(()=>buildStillSceneFilter({index:0,seconds:1,framing:'invented'}),/framing/);
 assert.throws(()=>buildStillSceneFilter({index:0,seconds:1,camera:'unknown'}),/camera/);
});

test('actual widescreen footage is preserved during full portrait MP4 encoding',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'studio-video-reframe-'));
 const source=path.join(dir,'wide.mp4'),output=path.join(dir,'portrait.mp4');
 try{
  ffmpeg(['-f','lavfi','-i','color=c=green:s=1280x720:r=30:d=0.5',
   '-vf','drawbox=x=0:y=0:w=350:h=720:color=red:t=fill,'+
     'drawbox=x=930:y=0:w=350:h=720:color=blue:t=fill',
   '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',source]);
  assert.equal((await probeStillDimensions(source)).mode,'preserve-wide');
  const graph=buildVideoSceneFilter({index:0,seconds:1.0,framing:'preserve-wide'})+'[v0]null[out]';
  ffmpeg(['-i',source,'-filter_complex',graph,'-map','[out]',
   '-frames:v','30','-c:v','libx264','-preset','ultrafast','-crf','25',
   '-pix_fmt','yuv420p',output],45000);
  const frame=ffmpeg(['-i',output,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);
  assert.equal(frame.length,720*1280*3);
  const rgb=(x,y)=>[...frame.subarray((y*720+x)*3,(y*720+x)*3+3)];
  const left=rgb(40,640),right=rgb(680,640);
  assert.ok(left[0]>left[2]+45,'Widescreen video cropped out its left subject: '+left);
  assert.ok(right[2]>right[0]+40,'Widescreen video cropped out its right subject: '+right);
  const j=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of',
    'default=noprint_wrappers=1:nokey=1',output],{encoding:'utf8'});
  assert.equal(j.status,0);
  assert.ok(Number(j.stdout.trim())>=.92,'Short clip should hold last frame instead of turning black');
 }finally{await rm(dir,{force:true,recursive:true});}
});
test('video framing is validated, and portrait footage remains ordinary full-frame video',()=>{
 assert.match(buildVideoSceneFilter({index:2,seconds:2.5,framing:'classic'}),/crop=720:1280/);
 assert.match(buildVideoSceneFilter({index:2,seconds:2.5,framing:'preserve-wide'}),/overlay=/);
 assert.match(buildVideoSceneFilter({index:2,seconds:2.5,framing:'preserve-wide'}),/tpad=stop_mode=clone/);
 assert.throws(()=>buildVideoSceneFilter({index:20,seconds:1}),/index/);
 assert.throws(()=>buildVideoSceneFilter({index:0,seconds:0}),/length/);
 assert.throws(()=>buildVideoSceneFilter({index:0,seconds:1,framing:'invented'}),/framing/);
});
