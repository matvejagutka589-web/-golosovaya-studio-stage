import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const logic=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const ctx={window:{}};
runInNewContext(logic,ctx);
const core=ctx.window.__studioFreeBrowserCore;
function speechFixture(){
 const rate=16000,duration=3.6,raw=new Float32Array(rate*duration);
 for(let i=0;i<raw.length;i++){
  const t=i/rate;
  if((t>=0.15&&t<1.1)||(t>=2.55&&t<3.35)){
   raw[i]=Math.sin(2*Math.PI*170*t)*0.24;
  }
 }
 return {duration,sampleRate:rate,getChannelData(c){assert.equal(c,0);return raw;}};
}
test('volume ducking tracks real voice activity without server or ASR',()=>{
 const p=core.musicDuckingEnvelope(speechFixture());
 assert.ok(p.length>=28);
 const at=t=>p.find(x=>x.time>=t).gain;
 assert.ok(at(0.7)<0.33,'music must be lower under audible narration');
 assert.ok(at(2.2)>0.73,'music should rise during 1.4s speech silence');
 assert.ok(at(3.0)<0.35,'music must duck again under the next spoken phrase');
 assert.ok(p.every(x=>x.gain>=0.22&&x.gain<=1));
 assert.ok(p.every((x,i)=>i===0||x.time>=p[i-1].time));
});
test('ducker refuses corrupted buffers and invalid attenuation settings',()=>{
 assert.throws(()=>core.musicDuckingEnvelope(null),/озвучка/i);
 assert.throws(()=>core.musicDuckingEnvelope({duration:2,sampleRate:0,getChannelData(){return []}}),/озвучка/i);
 assert.throws(()=>core.musicDuckingEnvelope(speechFixture(),{duckGain:0}),/настройки/i);
});
test('cinematic camera progress is eased, clamped, monotonic',()=>{
 const values=[0,.1,.2,.5,.8,.9,1].map(core.smoothMotion);
 assert.equal(values[0],0);assert.equal(values[values.length-1],1);
 assert.equal(core.smoothMotion(-5),0);assert.equal(core.smoothMotion(3),1);
 assert.equal(core.smoothMotion(.5),.5);
 assert.ok(values.every((x,i)=>i===0||x>=values[i-1]));
 assert.ok(core.smoothMotion(.1)<.1);
});
test('browser montage actually uses ducking, safe-zone subtitles and quality encoding',async()=>{
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 assert.match(html,/id="duck"/);assert.match(html,/id="motion"/);
 assert.match(app,/core\.musicDuckingEnvelope\(voiceBuffer\)/);
 assert.match(app,/duckNode\.gain\.setValueAtTime/);
 assert.match(app,/core\.cameraMotion\(index,progress/);
 assert.match(app,/const y=h\*0\.72-blockH\/2/);
 assert.match(app,/bitrate=quality===1080\?9500000:quality===720\?5200000:3200000/);
 assert.match(app,/'-preset','superfast','-crf','23'/);
 assert.ok(app.indexOf('recorder.start(500)')<app.indexOf('const startAt=audio.currentTime+0.2'),
  'voice scheduling must start AFTER the recorder is recording');
 assert.doesNotMatch(app,/\bfetch\s*\(/);
});
