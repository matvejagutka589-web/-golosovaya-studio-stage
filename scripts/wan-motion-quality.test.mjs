import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inspectWanMotion,inspectWanSamples,compareWanReference} from '../wan-motion-quality.mjs';

const FRAME=96*170;
const ff=(file,source)=>{
 const args=['-hide_banner','-loglevel','error','-nostdin','-y','-f','lavfi','-i',source,
  '-an','-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p',file];
 const p=spawnSync('ffmpeg',args,{timeout:45000});
 assert.equal(p.status,0,String(p.stderr).slice(-600));
};
test('reject untouched stills wrapped as video and report that this is not artistic proof',()=>{
 const constant=Array.from({length:20},()=>Buffer.alloc(FRAME,130));
 const q=inspectWanSamples(constant);
 assert.equal(q.status,'REJECT');
 assert.match(q.warnings.join(' '),/неподвижное фото/);
 assert.equal(q.verifiedArtisticQuality,false);
 assert.equal(q.verifiedHistoricalAccuracy,false);
 assert.equal(q.actualGenerativeModelExecutionNotProvedByFrameDifferences,true);
});
test('detect obvious temporal flicker and sudden scene changes rather than calling them cinematic',()=>{
 const flashes=Array.from({length:20},(_,i)=>Buffer.alloc(FRAME,i%2?250:30));
 const q=inspectWanSamples(flashes);
 assert.equal(q.status,'REVIEW');
 assert.ok(q.flickerEvents>=3);
 assert.match(q.warnings.join(' '),/мерцание/);
 assert.match(q.warnings.join(' '),/непрерывности/);
});
test('subtle very small person motion is reviewable, not falsely called an excellent animation',()=>{
 const frames=Array.from({length:24},(_,i)=>{
  const b=Buffer.alloc(FRAME,127);
  for(let y=15;y<25;y++)for(let x=12+i%2;x<15+i%2;x++)b[y*96+x]=210;
  return b;
 });
 const q=inspectWanSamples(frames);
 assert.equal(q.status,'REVIEW');
 assert.match(q.warnings.join(' '),/Движение слабое/);
});
test('motion abruptly stopping during the last second triggers a specific warning',()=>{
 const frames=Array.from({length:28},(_,i)=>{
  const b=Buffer.alloc(FRAME,35);
  const movement=Math.min(i,20)%18;
  for(let y=25;y<125;y++)for(let x=movement+12;x<movement+42;x++)b[y*96+x]=210;
  return b;
 });
 const q=inspectWanSamples(frames);
 assert.equal(q.lastSecondNearlyStatic,true);
 assert.equal(q.status,'REVIEW');
 assert.match(q.warnings.join(' '),/Финальная секунда/);
});
test('input and privacy bounds stop malformed raw video output and nonexistent clips',async()=>{
 assert.throws(()=>inspectWanSamples(Array.from({length:2},()=>Buffer.alloc(FRAME))),/10–54/);
 assert.throws(()=>inspectWanSamples(Array.from({length:15},()=>Buffer.alloc(500))),/10–54/);
 await assert.rejects(inspectWanMotion('../not-absolute.mp4'),/private/);
});
test('REAL FFmpeg encoded H264 with motion passes and real static MP4 is rejected',async()=>{
 const d=await mkdtemp(join(tmpdir(),'wan-motion-real-'));
 try{
  const still=join(d,'static.mp4'),moving=join(d,'moving.mp4');
  ff(still,'color=c=gray:s=720x1280:r=24:d=3');
  ff(moving,'testsrc2=s=720x1280:r=24:d=3');
  const [bad,good]=await Promise.all([inspectWanMotion(still),inspectWanMotion(moving)]);
  assert.equal(bad.status,'REJECT',JSON.stringify(bad));
  assert.equal(good.status,'PASS',JSON.stringify(good));
  assert.ok(good.samples>=16&&good.samples<=20);
  assert.ok(good.p90Difference>1.5,'At least modest real decoded movement should register');
  assert.ok(good.activePixelFractionP90>0.03);
  assert.equal(good.requiresHumanVisualReview,true);
 }finally{await rm(d,{force:true,recursive:true});}
});


test('synthetic Ken Burns-style photograph translation is detected and cannot pass as real subject animation',()=>{
 const pattern=(x,y)=>(x*79+y*41+((x*y)%127)*13)%256;
 const frames=Array.from({length:24},(_,i)=>{
  const b=Buffer.alloc(FRAME);
  for(let y=0;y<170;y++)for(let x=0;x<96;x++)b[y*96+x]=pattern(x+i*2,y);
  return b;
 });
 const q=inspectWanSamples(frames);
 assert.equal(q.status,'REJECT',JSON.stringify(q));
 assert.ok(q.cameraOnlyLikelihood>.88);
 assert.match(q.warnings.join(' '),/сдвиг фотографии/);
});
test('independent object movement over stationary textured background is NOT mistaken for whole-frame pan',()=>{
 const pattern=(x,y)=>(x*17+y*13+((x*y)%29)*3)%120;
 const frames=Array.from({length:24},(_,i)=>{
  const b=Buffer.alloc(FRAME);
  for(let y=0;y<170;y++)for(let x=0;x<96;x++)
   b[y*96+x]=pattern(x,y);
  const x0=15+i%18;
  for(let y=35;y<100;y++)for(let x=x0;x<x0+28;x++)b[y*96+x]=215;
  return b;
 });
 const q=inspectWanSamples(frames);
 assert.ok(q.status!=='REJECT',JSON.stringify(q));
 assert.ok(q.cameraOnlyLikelihood<.3,JSON.stringify(q));
});


test('perceptual first-frame identity check flags an unrelated AI subject, not simple brightness shift',()=>{
 const reference=Buffer.alloc(FRAME),same=Buffer.alloc(FRAME),different=Buffer.alloc(FRAME);
 for(let y=0;y<170;y++)for(let x=0;x<96;x++){
  const i=y*96+x,v=(x*5+y*3+((x*y)%19)*5)%256;
  reference[i]=v;
  same[i]=Math.min(255,Math.floor(v*.88+12));
  different[i]=(255-v);
 }
 const match=compareWanReference(reference,same);
 const mismatch=compareWanReference(reference,different);
 assert.ok(match.correlation>.95,JSON.stringify(match));
 assert.equal(match.warning,null);
 assert.ok(mismatch.correlation<0,JSON.stringify(mismatch));
 assert.match(mismatch.warning,/существенно отличается/);
 assert.throws(()=>compareWanReference(Buffer.alloc(30),same),/normalized/);
});
test('decoded moving film is compared with its real original first frame and keeps media intact',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'wan-matching-ref-'));
 try{
  const file=join(dir,'first.jpg'),movie=join(dir,'movie.mp4');
  const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y',
   '-f','lavfi','-i','testsrc2=s=720x1280:r=24:duration=3',
   '-frames:v','1','-update','1','-q:v','3',file],{timeout:25000});
  assert.equal(r.status,0,String(r.stderr));
  ff(movie,'testsrc2=s=720x1280:r=24:d=3');
  const quality=await inspectWanMotion(movie,{referenceImage:file});
  assert.ok(quality.sourceIdentity);
  assert.ok(quality.sourceIdentity.correlation>.65,JSON.stringify(quality.sourceIdentity));
  assert.equal(quality.sourceIdentity.warning,null);
  assert.equal(quality.status,'PASS');
 }finally{await rm(dir,{force:true,recursive:true});}
});

test('V34 exposure pulsing alone is not accepted as independent movement',()=>{
 const frames=Array.from({length:24},(_,i)=>{
  const b=Buffer.alloc(FRAME);
  for(let y=0;y<170;y++)for(let x=0;x<96;x++){
   const v=30+(x*13+y*7+(x*y)%31)%150;
   b[y*96+x]=Math.round(v*(i%2?1.12:.92)+(i%2?8:0));
  }
  return b;
 });
 const q=inspectWanSamples(frames);
 assert.equal(q.status,'REVIEW',JSON.stringify(q));
 assert.ok(q.exposureOnlyFraction>.9);
 assert.match(q.warnings.join(' '),/общей яркостью/);
});
