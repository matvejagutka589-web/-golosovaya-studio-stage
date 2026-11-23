/* Golosovaya Motion V11 — browser-local adaptive voice mixer.
   The dynamics, narration analysis and music ducking are all Web Audio, with no API service.
   Designed for clean speech: no automatic loudness claim beyond measured gain and peak caps. */
(()=>{'use strict';
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,Number.isFinite(Number(x))?Number(x):lo));
function measure(buffer){
 const channels=buffer?.numberOfChannels||0,rate=buffer?.sampleRate||0,length=buffer?.length||0;
 if(!channels||!rate||!length)return {peak:0,rms:0,activeRms:0,activeFraction:0,autoGain:1,seconds:0};
 const hop=Math.max(1,Math.round(rate*.05)),limit=channels>2?2:channels,energies=[];
 let peak=0,total=0,allCount=0;
 for(let from=0;from<length;from+=hop){
  let sum=0,count=0;const end=Math.min(length,from+hop),stride=Math.max(1,Math.floor((end-from)/128));
  for(let i=from;i<end;i+=stride){
   let mono=0;
   for(let c=0;c<limit;c++)mono+=buffer.getChannelData(c)[i]/limit;
   const sample=clamp(mono,-1,1);sum+=sample*sample;
   peak=Math.max(peak,Math.abs(sample));count++;
  }
  const local=sum/Math.max(1,count);
  energies.push(local);
  total+=sum;allCount+=count;
 }
 const rms=Math.sqrt(total/Math.max(1,allCount)),sorted=energies.slice().sort((a,b)=>a-b);
 const percentile=.25,threshold=Math.max(.00025,sorted[Math.floor(sorted.length*percentile)]*3);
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
window.MotionAudioMixer={version:11,measure,curve,automate,build};
})();