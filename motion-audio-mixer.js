/* Golosovaya Motion V11 — browser-local adaptive voice mixer.
   The dynamics, narration analysis and music ducking are all Web Audio, with no API service.
   Designed for clean speech: no automatic loudness claim beyond measured gain and peak caps. */
(()=>{'use strict';
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,Number.isFinite(Number(x))?Number(x):lo));
function measure(buffer){
 const channels=buffer?.numberOfChannels||0,rate=buffer?.sampleRate||0,length=buffer?.length||0;
 if(!channels||!rate||!length)return {peak:0,rms:0,activeRms:0,activeFraction:0,autoGain:1,seconds:0};
 const hop=Math.max(1,Math.round(rate*.05)),limit=Math.min(2,channels),energies=[];
 const samples=Array.from({length:limit},(_,index)=>buffer.getChannelData(index));
 let peak=0,total=0,allCount=0;
 for(let from=0;from<length;from+=hop){
  let sum=0,count=0;const end=Math.min(length,from+hop),stride=Math.max(1,Math.floor((end-from)/128));
  for(let i=from;i<end;i+=stride){
   let mono=0;
   for(let c=0;c<limit;c++)mono+=samples[c][i]/limit;
   const sample=clamp(mono,-1,1);sum+=sample*sample;
   peak=Math.max(peak,Math.abs(sample));count++;
  }
  const local=sum/Math.max(1,count);
  energies.push(local);
  total+=sum;allCount+=count;
 }
 const rms=Math.sqrt(total/Math.max(1,allCount)),sorted=energies.slice().sort((a,b)=>a-b);
 // A continuous speaker can occupy the lower quartile. Cap the noise
 // estimate relative to an upper speech window so it cannot gate them out.
 const noise=sorted[Math.floor(sorted.length*.25)],upper=sorted[Math.floor(sorted.length*.90)];
 const threshold=Math.max(.00010,Math.min(noise*3,upper*.35));
 let activeEnergy=0,activeWindows=0;
 for(const v of energies)if(v>threshold){activeEnergy+=v;activeWindows++}
 const activeRms=Math.sqrt(activeEnergy/Math.max(1,activeWindows));
 // Moderate gain: target ~ -18dBFS speech-active RMS, never exceed 0.78 peak pre-compression.
 const autoGain=activeWindows?clamp(Math.min(.126/Math.max(.008,activeRms),.78/Math.max(.02,peak)),.55,3):1;
 return {peak:Number(peak.toFixed(5)),rms:Number(rms.toFixed(5)),
  activeRms:Number(activeRms.toFixed(5)),activeFraction:Number((activeWindows/energies.length).toFixed(3)),
  autoGain:Number(autoGain.toFixed(3)),seconds:Number((length/rate).toFixed(3))};
}
function curve(envelope,duration,kind='music'){
 const length=Math.max(1,Math.min(600,Math.ceil(clamp(duration,.1,60)*10)+1));
 const isVoice=Array.isArray(envelope)&&envelope.length>0;
 const out=[];
 const floor=kind==='fx'?.64:.24;
 const amount=kind==='fx'?.36:.76;
 let previous=1;
 for(let i=0;i<length;i++){
  const second=i/10;
  const position=second*20,first=Math.min(Math.max(0,Math.floor(position)),(envelope?.length||1)-1);
  const loudness=isVoice?clamp(envelope[first]||0,0,1):0;
  const active=clamp((loudness-.10)/.52,0,1);
  const target=isVoice?Math.max(floor,1-active*amount):1;
  // Fast attack, slower release: samples at 100ms intervals.
  const attack=.77,release=.22;
  previous=previous+(target-previous)*(target<previous?attack:release);
  out.push(Number(previous.toFixed(4)));
 }
 return out;
}
function automate(param,values,startAt){
 if(!param||!values?.length)return;
 const t=Math.max(0,Number(startAt)||0);
 param.cancelScheduledValues(t);
 param.setValueAtTime(values[0],t);
 for(let i=1;i<values.length;i++)param.linearRampToValueAtTime(values[i],t+i*.1);
}
function build(ctx,destination,duration,options={}){
 if(!ctx?.createGain||!ctx?.createDynamicsCompressor||!ctx?.createBiquadFilter||!destination)
  throw Error('Web Audio dynamics unavailable');
 const music=ctx.createGain(),fx=ctx.createGain(),voice=ctx.createGain();
 const master=ctx.createGain(),limiter=ctx.createDynamicsCompressor();
 limiter.threshold.value=-3;limiter.knee.value=1;limiter.ratio.value=18;
 limiter.attack.value=.002;limiter.release.value=.2;
 // Keep extra headroom to prevent summed bus overload and conservative final loudness.
 master.gain.value=.92;
 music.connect(master);fx.connect(master);voice.connect(master);
 master.connect(limiter);limiter.connect(destination);
 const voiceEnvelope=options.voiceEnvelope||null;
 automate(music.gain,curve(voiceEnvelope,duration,'music'),options.startAt||ctx.currentTime);
 automate(fx.gain,curve(voiceEnvelope,duration,'fx'),options.startAt||ctx.currentTime);
 const preset=options.preset||'auto';
 const stats=options.metrics||{};
 const gain=preset==='natural'?1:preset==='strong'?Math.min(2.7,Math.max(1.15,Number(stats.autoGain)||1.15)):
  clamp(Number(stats.autoGain)||1,.55,3);
 voice.gain.value=gain;
 const hp=ctx.createBiquadFilter(),speechComp=ctx.createDynamicsCompressor();
 hp.type='highpass';hp.frequency.value=75;hp.Q.value=.65;
 speechComp.threshold.value=-21;speechComp.knee.value=16;speechComp.ratio.value=2.6;
 speechComp.attack.value=.012;speechComp.release.value=.20;
 hp.connect(speechComp);speechComp.connect(voice);
 return {music,fx,voiceInput:hp,master,limiter,voiceGain:gain,
  attenuation:{music:curve(voiceEnvelope,duration,'music'),fx:curve(voiceEnvelope,duration,'fx')}};
}
// Original procedural underscore. The arrangement is generated locally from
// the storyboard; no recording, music service, or copyrighted melody is used.
function scorePlan(plan,duration,style='auto'){
 const length=clamp(duration,0,60),theme=String(plan?.theme||'general');
 if(style==='off'||length<=0)return [];
 const mood=style==='auto'?(['mystery','history'].includes(theme)?'tension':['people','emotion','travel'].includes(theme)?'warm':theme==='studio'?'pulse':'calm'):style;
 const modes={tension:{tempo:72,root:45,chords:[[0,3,7],[0,3,8],[-2,2,5],[0,3,7]],level:.027},warm:{tempo:90,root:48,chords:[[0,4,7],[5,9,12],[-3,0,4],[7,11,14]],level:.025},pulse:{tempo:106,root:43,chords:[[0,3,7],[3,7,10],[-2,2,5],[5,8,12]],level:.024},calm:{tempo:76,root:48,chords:[[0,4,7],[0,4,9],[5,9,12],[0,4,7]],level:.021}};
 const a=modes[mood]||modes.calm,beat=60/a.tempo,bar=beat*4,notes=[];
 const put=(at,dur,midi,gain,kind)=>{if(at>=length||dur<=0)return;const span=Math.min(dur,length-at);if(span>.035)notes.push({at,duration:span,midi,gain,kind});};
 for(let i=0;i*bar<length;i++){
  const start=i*bar,ch=a.chords[i%a.chords.length];
  put(start,bar*.98,a.root+ch[0]-12,a.level*.68,'bass');
  for(const [j,n] of ch.entries())put(start+j*.035,bar*.93,a.root+n,a.level*.31,'pad');
  for(let k=0;k<4;k++)if(mood==='pulse'||k===0||k===2)put(start+k*beat,beat*.66,a.root+12+ch[(i+k)%3],a.level*.29,'pluck');
 }
 return notes.sort((a,b)=>a.at-b.at);
}
function scheduleScore(ctx,destination,notes){
 for(const n of notes){const osc=ctx.createOscillator(),gain=ctx.createGain(),end=n.at+n.duration,attack=Math.min(n.kind==='pluck'?.022:.32,n.duration*.22),release=Math.min(n.kind==='pluck'?.18:.44,n.duration*.42);
  osc.type=n.kind==='pluck'?'triangle':'sine';osc.frequency.value=440*Math.pow(2,(n.midi-69)/12);
  gain.gain.setValueAtTime(0,n.at);gain.gain.linearRampToValueAtTime(n.gain,n.at+attack);gain.gain.setValueAtTime(n.gain,Math.max(n.at+attack,end-release));gain.gain.linearRampToValueAtTime(0,end);
  osc.connect(gain).connect(destination);osc.start(n.at);osc.stop(end);
 }
}
function encodeWav(buffer){
 const channels=buffer.numberOfChannels,rate=buffer.sampleRate,frames=buffer.length;
 if(![1,2].includes(channels)||!Number.isInteger(rate)||rate<8000||rate>48000||frames<1||frames>rate*61)throw Error('Invalid audio mix format');
 const bytes=new Uint8Array(44+frames*channels*2),v=new DataView(bytes.buffer),word=(pos,s)=>{for(let i=0;i<s.length;i++)bytes[pos+i]=s.charCodeAt(i)};
 word(0,'RIFF');v.setUint32(4,bytes.length-8,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,frames*channels*2,true);
 const src=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));let peak=0;
 for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const x=clamp(src[c][i],-1,1);peak=Math.max(peak,Math.abs(x));v.setInt16(44+(i*channels+c)*2,Math.round(x*(x<0?32768:32767)),true);}
 return {bytes,peak,frames,channels,rate};
}
async function renderMix({voice=null,plan,duration,music='auto',sfx='subtle',preset='auto',voiceEnvelope=null}={}){
 const seconds=Number(duration);if(!Number.isFinite(seconds)||seconds<6||seconds>60)throw Error('Недопустимая длительность микса');
 const notes=scorePlan(plan,seconds,music),cues=sfx==='off'?[]:window.MotionSoundscape.events(plan,seconds);
 if(!voice&&!notes.length&&!cues.length)return null;
 const C=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!C)throw Error('Браузер не поддерживает автономное сведение звука');
 const rate=24000,ctx=new C(2,Math.round(seconds*rate),rate);
 let decoded=null,metrics=null;
 if(voice){decoded=await ctx.decodeAudioData(await voice.arrayBuffer());if(Math.abs(decoded.duration-seconds)>.45)throw Error('Длительность голоса не совпадает с видео');metrics=measure(decoded);}
 const envelope=voice?(voiceEnvelope?.length?voiceEnvelope:Array.from({length:Math.ceil(seconds*20)},(_,i)=>{let sum=0,n=0;const ch=decoded.getChannelData(0);for(let j=i*1200;j<Math.min(ch.length,(i+1)*1200);j+=12){sum+=ch[j]*ch[j];n++;}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*5);})):null;
 const buses=build(ctx,ctx.destination,seconds,{startAt:0,voiceEnvelope:envelope,metrics,preset});
 if(decoded){const source=ctx.createBufferSource();source.buffer=decoded;source.connect(buses.voiceInput);source.start(0);}
 scheduleScore(ctx,buses.music,notes);window.MotionSoundscape.schedule(ctx,buses.fx,cues,0,{level:sfx,voiceOn:!!voice});
 const output=await ctx.startRendering(),wav=encodeWav(output);
 if(wav.peak<.00001&&voice&&metrics?.peak>.005)throw Error('Микс потерял голос');
 return {blob:new Blob([wav.bytes],{type:'audio/wav'}),peak:wav.peak,seconds:wav.frames/wav.rate,notes:notes.length,cues:cues.length,voice:!!voice};
}
window.MotionAudioMixer={version:12,measure,curve,automate,build,scorePlan,encodeWav,renderMix};
})();