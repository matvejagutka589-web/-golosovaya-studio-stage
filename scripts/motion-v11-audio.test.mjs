// Free audio post-production checks; Node only, no browser or paid AI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const sandbox={window:{},console};
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../motion-audio-mixer.js',import.meta.url),'utf8'),sandbox,{filename:'motion-audio-mixer.js'});
const m=sandbox.window.MotionAudioMixer;
assert.equal(typeof m.renderMix,'function');
const rate=16000,length=rate*7;
const loud=new Float32Array(length),quiet=new Float32Array(length),silent=new Float32Array(length);
for(let i=0;i<length;i++){
 const t=i/rate,active=(t>=.5&&t<=2.6)||(t>=3.2&&t<=6.4);
 loud[i]=active?.32*Math.sin(t*Math.PI*2*220):0;
 quiet[i]=active?.024*Math.sin(t*Math.PI*2*220):0;
}
const buffer=data=>({numberOfChannels:1,sampleRate:rate,length:data.length,getChannelData:()=>data});
const high=m.measure(buffer(loud)),low=m.measure(buffer(quiet)),zero=m.measure(buffer(silent));
assert.ok(high.activeRms>low.activeRms*7&&low.activeRms>0,'Quiet and loud speech should measure differently');
assert.ok(high.activeFraction>.7&&low.activeFraction>.7,'Continuous speech must survive the noise gate');
assert.ok(low.autoGain>high.autoGain,'Quiet narration must receive more gain than loud narration');
assert.ok(high.autoGain>=.55&&high.autoGain<=3&&low.autoGain>=.55&&low.autoGain<=3);
assert.equal(zero.autoGain,1,'Silent input must never receive infinite gain');
assert.equal(m.measure(null).peak,0);
const speech=new Array(161).fill(0);
for(let i=25;i<=75;i++)speech[i]=.8;
const music=m.curve(speech,8,'music'),fx=m.curve(speech,8,'fx');
assert.ok(music[30]<.43&&music[30]>.21,'Music should duck strongly during spoken lines');
assert.ok(fx[30]<.78&&fx[30]>.63,'FX must be quieter behind narration, but audible');
assert.ok(music[70]>.90,'Music should recover after speech');
assert.equal(m.curve(null,8,'music')[40],1);
assert.ok(music.every(x=>x>=.24&&x<=1));assert.ok(fx.every(x=>x>=.64&&x<=1));
const curves={cancel:0,values:[]};
const param={cancelScheduledValues(t){curves.cancel++},setValueAtTime(v,t){curves.values.push([v,t])},linearRampToValueAtTime(v,t){curves.values.push([v,t])}};
m.automate(param,music,2);
assert.equal(curves.cancel,1);assert.equal(curves.values.length,music.length);
assert.equal(curves.values[0][1],2);
assert.ok(Math.abs(curves.values.at(-1)[1]-(2+(music.length-1)*.1))<.01);
function node(type){
 const connected=[];
 return {type,connect(x){connected.push(x);return x},connections:connected,
 gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}},
 threshold:{value:0},knee:{value:0},ratio:{value:0},attack:{value:0},release:{value:0},
 frequency:{value:0},Q:{value:0}};
}
const nodes=[];
const ctx={currentTime:.25,
 createGain(){const n=node('gain');nodes.push(n);return n},
 createDynamicsCompressor(){const n=node('compressor');nodes.push(n);return n},
 createBiquadFilter(){const n=node('filter');nodes.push(n);return n}};
const dest=node('destination');
const bus=m.build(ctx,dest,8,{voiceEnvelope:speech,metrics:low,preset:'auto',startAt:.5});
assert.equal(bus.voiceGain,low.autoGain);
assert.ok(bus.music.connections.includes(bus.master));
assert.ok(bus.fx.connections.includes(bus.master));
assert.ok(bus.limiter.connections.includes(dest));
assert.ok(bus.attenuation.music[30]<.43);
assert.equal(m.build(ctx,dest,8,{metrics:low,preset:'natural'}).voiceGain,1);
assert.ok(m.build(ctx,dest,8,{metrics:low,preset:'strong'}).voiceGain>=1.15);
console.log('PASS Motion V11: speech loudness, conservative gains, silence, adaptive ducking, limiter routing');
