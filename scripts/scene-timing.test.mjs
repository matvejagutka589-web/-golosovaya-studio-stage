import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {parseVoicePauses,detectNarrationPauses,planSceneTiming,sceneTimingMode,openingPaceMode} from '../scene-timing.mjs';

const sum=values=>values.reduce((a,b)=>a+b,0);
test('detector accepts only interior true silence intervals',()=>{
 const log=[
  'silence_start: 0','silence_end: 0.27 | silence_duration: 0.27',
  'silence_start: 1.72','silence_end: 2.31 | silence_duration: 0.59',
  'silence_start: 3.12','silence_end: 3.21 | silence_duration: 0.09',
  'silence_start: 4.7','silence_end: 5 | silence_duration: 0.3'
 ].join('\n');
 const found=parseVoicePauses(log,5);
 assert.equal(found.length,1);
 assert.ok(Math.abs(found[0].midpoint-2.015)<.0001);
 assert.ok(Math.abs(found[0].length-.59)<.00001);
 assert.deepEqual(parseVoicePauses('wrong data',5),[]);
 assert.equal(sceneTimingMode('invalid'),'voice');
 assert.equal(sceneTimingMode('uniform'),'uniform');
});
test('cuts snap to nearby real pause without changing total duration',()=>{
 const result=planSceneTiming({duration:16,count:4,weights:[1,1,1,1],transition:0,
   pauses:[{midpoint:4.38,length:.5},{midpoint:8.3,length:.4},{midpoint:11.65,length:.8}]});
 assert.equal(result.mode,'voice-pauses');
 assert.equal(result.alignedCuts,3);
 assert.deepEqual(result.cutTimes,[4.38,8.3,11.65]);
 assert.ok(Math.abs(sum(result.durations)-16)<.001);
 assert.ok(result.durations.every(s=>s>2));
});
test('crossfade midpoints are aligned to pauses but total movie remains exact',()=>{
 const cut=5.42,total=10,overlap=.24;
 const plan=planSceneTiming({duration:total,count:2,transition:overlap,weights:[1,1],
  pauses:[{midpoint:cut,length:.36}]});
 assert.equal(plan.alignedCuts,1);
 assert.ok(Math.abs(plan.durations[0]-(cut+overlap/2))<.002);
 assert.ok(Math.abs(plan.durations[1]-(total-cut+overlap/2))<.002);
 assert.ok(Math.abs(sum(plan.durations)-(total+overlap))<.00001);
 const xfadeStart=plan.durations[0]-overlap;
 assert.ok(Math.abs((xfadeStart+overlap/2)-cut)<.002);
});
test('dense narration or manual override preserve desired scene weights',()=>{
 const args={duration:30,count:5,weights:[.5,1,2,1,.5],transition:0};
 const fallback=planSceneTiming({...args,pauses:[]});
 const manual=planSceneTiming({...args,mode:'uniform',pauses:[{midpoint:2,length:1}]});
 assert.equal(fallback.mode,'weighted-fallback');
 assert.equal(manual.mode,'weighted');
 assert.deepEqual(fallback.durations,manual.durations);
 assert.ok(Math.abs(sum(fallback.durations)-30)<.0001);
});
test('cannot pack multiple scene boundaries onto one silence',()=>{
 const plan=planSceneTiming({duration:3,count:5,weights:[1,1,1,1,1],transition:.1,
  pauses:[{midpoint:1.5,length:.6}]});
 assert.ok(plan.cutTimes.every((b,i)=>i===0||b>plan.cutTimes[i-1]+.29));
 assert.ok(plan.durations.every(d=>d>.3));
 assert.ok(Math.abs(sum(plan.durations)-(3+.4))<.001);
});
test('untrusted weights and out-of-range inputs are rejected',()=>{
 assert.throws(()=>planSceneTiming({duration:1,count:11,weights:[]}),/Invalid/);
 assert.throws(()=>planSceneTiming({duration:30,count:3,weights:[1,NaN,1]}),/Invalid/);
 assert.throws(()=>planSceneTiming({duration:30,count:3,transition:9}),/Invalid/);
 assert.throws(()=>parseVoicePauses('silence_start: 0',300),/Bad/);
});
test('real FFmpeg detects a quiet gap inside synthetic spoken-signal WAV',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-pause-'));
 try{
  const file=path.join(dir,'voice.wav'),rate=16000,seconds=4;
  const samples=Buffer.alloc(rate*seconds*2),header=Buffer.alloc(44);
  header.write('RIFF',0);header.writeUInt32LE(36+samples.length,4);header.write('WAVE',8);
  header.write('fmt ',12);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);
  header.writeUInt16LE(1,22);header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*2,28);
  header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  header.write('data',36);header.writeUInt32LE(samples.length,40);
  for(let i=0;i<rate*seconds;i++){
   const t=i/rate;
   const amplitude=(t>1.65&&t<2.35)?0:Math.round(6400*Math.sin(2*Math.PI*320*t));
   samples.writeInt16LE(amplitude,i*2);
  }
  await writeFile(file,Buffer.concat([header,samples]));
  const pauses=await detectNarrationPauses(file,seconds);
  assert.ok(pauses.some(p=>p.midpoint>1.9&&p.midpoint<2.1&&p.length>.55),
   'FFmpeg missed the actual quiet interval: '+JSON.stringify(pauses));
 }finally{await rm(dir,{force:true,recursive:true});}
});

test('rapid opening places three storyboard scenes in the first 3 seconds',()=>{
 const p=planSceneTiming({
  duration:32,count:8,weights:Array(8).fill(1),transition:.25,mode:'uniform',openingPace:'fast'
 });
 assert.equal(p.openingPace,'fast');
 assert.equal(p.hookCuts,2);
 assert.ok(Math.abs(p.cutTimes[0]-1.1)<.01,JSON.stringify(p.cutTimes));
 assert.ok(Math.abs(p.cutTimes[1]-2.7)<.01,JSON.stringify(p.cutTimes));
 assert.deepEqual(p.openingCutTimes,p.cutTimes.slice(0,2));
 assert.ok(p.cutTimes[2]>5.5,'Remaining 6 shots must not all be rushed');
 assert.ok(p.durations.every(t=>t>.35));
 assert.ok(Math.abs(sum(p.durations)-(32+7*.25))<.001,'Crossfade must preserve soundtrack length');
 // The first and second transition centres, not their starts, must equal
 // the chosen visual cuts while narration remains untouched.
 assert.ok(Math.abs((p.durations[0]-.125)-p.cutTimes[0])<.002);
 assert.ok(Math.abs((p.durations[0]+p.durations[1]-.25-.125)-p.cutTimes[1])<.002);
});
test('fast opener optionally locks onto nearby vocal pause, never late pauses',()=>{
 const p=planSceneTiming({duration:30,count:7,openingPace:'fast',
  pauses:[{midpoint:1.18,length:.4},{midpoint:2.84,length:.52},{midpoint:4.3,length:1.2}]});
 assert.equal(p.hookCuts,2);
 assert.equal(p.cutTimes[0],1.18);
 assert.equal(p.cutTimes[1],2.84);
 assert.ok(p.cutTimes[1]<3);
 assert.ok(p.alignedCuts>=2);
});
test('slow opening stays compatible with weighted timing; limited shots disable fast opener',()=>{
 const base={duration:30,count:6,weights:[1,1,2,1,1,1],transition:.2,mode:'uniform'};
 const old=planSceneTiming(base);
 const disabled=planSceneTiming({...base,openingPace:'normal'});
 assert.deepEqual(disabled,old);
 assert.equal(disabled.hookCuts,0);
 const few=planSceneTiming({duration:25,count:3,openingPace:'fast'});
 assert.equal(few.hookCuts,0);
 assert.equal(few.openingPace,'normal');
 const four=planSceneTiming({duration:20,count:4,openingPace:'fast'});
 assert.equal(four.hookCuts,1);
 assert.ok(four.cutTimes[0]<2);
 const short=planSceneTiming({duration:6,count:6,openingPace:'fast'});
 assert.equal(short.hookCuts,0);
 assert.equal(openingPaceMode('normal'),'normal');
 assert.equal(openingPaceMode('unexpected'),'fast');
});
test('fast opener cannot collapse later scenes or change soundtrack timing',()=>{
 for(const count of [4,5,6,8,10]){
  for(const duration of [12,30,55]){
   const p=planSceneTiming({duration,count,transition:.28,openingPace:'fast',
    weights:Array.from({length:count},(_,i)=>i%2?1.5:.7),
    pauses:[{midpoint:.9,length:.3},{midpoint:2.5,length:.3},{midpoint:6,length:.8}]});
   assert.ok(p.durations.every(t=>t>.1),JSON.stringify({count,duration,p}));
   assert.ok(p.cutTimes.every((x,i)=>i===0||x>p.cutTimes[i-1]),JSON.stringify(p));
   assert.ok(Math.abs(sum(p.durations)-(duration+(count-1)*.28))<.003);
   assert.ok(p.openingCutTimes.every(t=>t<3));
  }
 }
});
