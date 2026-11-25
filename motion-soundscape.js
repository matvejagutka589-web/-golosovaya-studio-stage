/* Golosovaya Motion Soundscape V10 — original, local synthesis; no paid services.
   Short tonal/noise gestures annotate script events, never reproduce music.
   Schedule respects a shared AudioContext clock for audio/video synchronisation. */
(()=>{'use strict';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,Number(v)||0));
const round=v=>Math.round(v*1000)/1000;
const VALID=['paper','ring','footstep','handoff','swish','impact','click','knock','door','cup','applause'];
function events(plan,duration){
 const out=[],length=Math.max(0,Number(duration)||Number(plan?.duration)||0);
 if(!Array.isArray(plan?.scenes)||length<=0)return out;
 function push(type,at,sceneIndex){
  if(!VALID.includes(type))return;
  const time=round(clamp(at,0,Math.max(0,length-.14)));
  if(!out.some(x=>x.type===type&&Math.abs(x.at-time)<.12))out.push({type,at:time,scene:sceneIndex});
 }
 for(let i=0;i<plan.scenes.length;i++){
  const scene=plan.scenes[i],span=Math.max(0,scene.end-scene.start);
  const mode=scene.semantic?.mode||scene.mode,pose=scene.pose;
  if(pose==='knock')for(let j=0;j<3;j++)push('knock',scene.start+span*.35+j*.16,i);
  if(pose==='open-door')push('door',scene.start+span*.40,i);
  if(['cup','drink'].includes(pose))push('cup',scene.start+span*.82,i);
  if(scene.group==='audience'||pose==='clap')for(let j=0;j<4;j++)push('applause',scene.start+span*.25+j*.22,i);
  if(mode==='letter'||mode==='evidence'&&scene.shot==='discovery')push('paper',scene.start+span*.34,i);
  if(mode==='phone'||pose==='phone')push('ring',scene.start+span*.22,i);
  if(pose==='handoff'){push('paper',scene.start+span*.20,i);push('handoff',scene.start+span*.54,i)}
  if(mode==='chase'||['run','walk','march','sneak'].includes(pose)){
   for(let k=0;k<Math.min(5,Math.floor(span/.36));k++)push('footstep',scene.start+.32+k*.37,i);
  }
  if(mode==='device'||pose==='type')push('click',scene.start+span*.45,i);
  if(mode==='reveal')push('impact',scene.start+Math.min(.4,span*.20),i);
  if(i>0&&['slide','wipe'].includes(scene.transition))push('swish',scene.start+.06,i);
 }
 return out.sort((a,b)=>a.at-b.at||a.type.localeCompare(b.type));
}
function schedule(ctx,destination,cues,startAt,options={}){
 if(!ctx?.createOscillator||!ctx?.createGain||!destination)return {nodes:[],scheduled:0};
 const level=options.level==='off'?0:options.level==='cinematic'?1.35:.64;
 if(level<=0)return {nodes:[],scheduled:0};
 const offset=clamp(options.offset||0,0,1e4),voiceOn=Boolean(options.voiceOn);
 const nodes=[],output=ctx.createGain();
 output.gain.value=clamp(level*(voiceOn?.54:1),0,.9);
 output.connect(destination);
 const now=Math.max(Number(ctx.currentTime)||0,Number(startAt)||0);
 const makeTone=(at,frequency,endFrequency,duration,amplitude,type='sine')=>{
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(frequency,at);
  if(endFrequency!==frequency)osc.frequency.exponentialRampToValueAtTime(Math.max(25,endFrequency),at+duration*.86);
  gain.gain.setValueAtTime(.0001,at);
  gain.gain.exponentialRampToValueAtTime(Math.max(.00011,amplitude),at+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(gain).connect(output);osc.start(at);osc.stop(at+duration+.04);
  nodes.push(osc);
 };
 const makeNoise=(at,duration,amplitude,highpass=900)=>{
  if(!ctx.createBuffer||!ctx.createBufferSource||!ctx.createBiquadFilter)return;
  const rate=Math.round(ctx.sampleRate)||44100;
  const len=Math.max(80,Math.round(rate*duration));
  const buffer=ctx.createBuffer(1,len,rate),samples=buffer.getChannelData(0);
  let seed=(Math.floor(at*100000)^len^0x6248147)>>>0;
  for(let i=0;i<len;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   samples[i]=(seed/2147483648-1)*(.7+.3*Math.sin(Math.PI*i/len));
  }
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=buffer;filter.type='highpass';filter.frequency.value=highpass;
  gain.gain.setValueAtTime(.0001,at);
  gain.gain.exponentialRampToValueAtTime(Math.max(.00011,amplitude),at+.018);
  gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  source.connect(filter).connect(gain).connect(output);
  source.start(at);source.stop(at+duration+.015);
  nodes.push(source);
 };
 let scheduled=0;
 for(const cue of (Array.isArray(cues)?cues:[])){
  if(cue.at<offset-.005||!VALID.includes(cue.type))continue;
  // Prevent late playback when startAudio is slightly in the past.
  const at=Math.max(Number(ctx.currentTime)+.006,now+Math.max(0,cue.at-offset));
  switch(cue.type){
   case 'paper':makeNoise(at,.17,.028,1350);makeNoise(at+.14,.095,.015,1850);break;
   case 'ring':makeTone(at,690,750,.21,.042,'sine');makeTone(at+.25,860,930,.16,.031,'sine');break;
   case 'footstep':makeTone(at,130,72,.13,.055,'sine');makeNoise(at+.018,.064,.012,550);break;
   case 'handoff':makeTone(at,490,750,.125,.040,'triangle');break;
   case 'swish':makeNoise(at,.23,.032,600);break;
   case 'click':makeTone(at,360,185,.09,.019,'triangle');break;
   case 'impact':makeTone(at,138,66,.36,.11,'sine');makeNoise(at,.13,.025,320);break;
   case 'knock':makeTone(at,175,95,.09,.060,'triangle');makeNoise(at,.06,.025,500);break;
   case 'door':makeNoise(at,.28,.023,360);makeTone(at,260,130,.20,.014,'triangle');break;
   case 'cup':makeTone(at,1250,970,.11,.022,'sine');break;
   case 'applause':makeNoise(at,.11,.033,800);break;
  }
  scheduled++;
 }
 return {nodes,scheduled,output};
}
window.MotionSoundscape={version:10,events,schedule,TYPES:VALID};
})();