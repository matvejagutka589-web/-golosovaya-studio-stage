// Narration-aware scene timing. A scene cut can snap near a genuine spoken
// pause, without changing playback speed, words, or video length.
// Entirely local ffmpeg analysis; no uploads, LLMs, or paid API calls.
import {spawn} from 'node:child_process';

const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
export function sceneTimingMode(value){return value==='uniform'?'uniform':'voice';}
export function openingPaceMode(value){return value==='normal'?'normal':'fast';}

export function parseVoicePauses(log,duration,{minGap=.13}={}){
 if(!Number.isFinite(duration)||duration<.5||duration>66)throw Error('Bad narration duration');
 const events=String(log||'').matchAll(/silence_(start|end):\s*(-?\d+(?:\.\d+)?)/g);
 const result=[];let active=null;
 for(const match of events){
  const time=clamp(Number(match[2]),0,duration);
  if(match[1]==='start'){active=time;}
  else if(active!==null&&time>active){
   const gap=time-active;
   if(gap>=minGap&&active>.2&&time<duration-.2)
    result.push({start:active,end:time,midpoint:(active+time)/2,length:gap});
   active=null;
  }
 }
 return result.slice(0,150).sort((a,b)=>a.midpoint-b.midpoint);
}
export async function detectNarrationPauses(file,duration){
 if(typeof file!=='string'||!file||!Number.isFinite(duration)||duration<.5||duration>66)return [];
 return new Promise(resolve=>{
  const args=['-hide_banner','-nostats','-nostdin','-loglevel','info','-i',file,'-vn',
   '-af','silencedetect=noise=-38dB:d=0.13','-f','null','-'];
  let child,log='',ended=false;
  const finish=pauses=>{if(ended)return;ended=true;clearTimeout(timer);resolve(pauses||[])};
  let timer;
  try{child=spawn('ffmpeg',args,{stdio:['ignore','ignore','pipe']});}
  catch{return resolve([]);}
  timer=setTimeout(()=>{child.kill('SIGKILL');finish([]);},19000);
  child.stderr.on('data',x=>{log=(log+x.toString()).slice(-50000)});
  child.once('error',()=>finish([]));
  child.once('close',code=>{
   if(code!==0)return finish([]);
   try{finish(parseVoicePauses(log,duration));}catch{finish([]);}
  });
 });
}
export function planSceneTiming({duration,count,weights,transition=0,pauses=[],mode='voice',openingPace='normal'}){
 const seconds=Number(duration),fade=Number(transition);
 if(!Number.isFinite(seconds)||seconds<.5||seconds>66||!Number.isInteger(count)||count<1||count>10)
  throw Error('Invalid scene timing input');
 if(!Number.isFinite(fade)||fade<0||fade>.4)throw Error('Invalid transition overlap');
 const raw=Array.isArray(weights)&&weights.length===count?weights.map(Number):Array(count).fill(1);
 if(raw.some(w=>!Number.isFinite(w)||w<.5||w>4))throw Error('Invalid scene weights');
 const total=raw.reduce((a,b)=>a+b,0);
 // Front-load genuine storyboard frames instead of inventing movement in a
 // still image. Audio, subtitles, and final duration remain untouched.
 // With fewer than four scenes there is not enough material for rapid cuts.
 const quickEnabled=openingPaceMode(openingPace)==='fast'
   && count>=4&&seconds>=Math.max(8,count*.9);
 const quickCuts=quickEnabled?(count>=5?2:1):0;
 const quickTargets=quickCuts===2
  ?[Math.min(1.1,seconds*.12),Math.min(2.7,seconds*.29)]
  :quickCuts===1?[Math.min(1.25,seconds*.15)]:[];
 const minSegment=Math.min(.5,seconds/(count*2));
 const maxShift=clamp(seconds/count*.46,.38,1.8);
 const boundaries=[];let aligned=0;
 let cumulative=0,last=0;
 for(let i=1;i<count;i++){
  cumulative+=raw[i-1];
  let target=seconds*cumulative/total;
  if(i<=quickCuts)target=quickTargets[i-1];
  else if(quickCuts){
   const openingEnd=boundaries[quickCuts-1];
   const remainder=raw.slice(quickCuts).reduce((a,b)=>a+b,0);
   const passed=raw.slice(quickCuts,i).reduce((a,b)=>a+b,0);
   target=openingEnd+(seconds-openingEnd)*passed/remainder;
  }
  const min=last+minSegment,max=seconds-(count-i)*minSegment;
  let chosen=clamp(target,min,max);
  if(sceneTimingMode(mode)==='voice'&&Array.isArray(pauses)){
   let winner=null,best=Infinity;
   for(const p of pauses.slice(0,250)){
    const mid=Number(p.midpoint),length=Number(p.length);
    if(!Number.isFinite(mid)||!Number.isFinite(length)||mid<min||mid>max)continue;
    const distance=Math.abs(mid-target);
    // Never let a spoken pause move a 2.7 s hook cut outside the first 3 s.
    if(distance>(i<=quickCuts?.22:maxShift))continue;
    const score=distance/maxShift-Math.min(.33,length*.27);
    if(score<best){best=score;winner=mid;}
   }
   if(winner!==null&&Math.abs(winner-last)>=minSegment){chosen=winner;aligned++;}
  }
  boundaries.push(Number(chosen.toFixed(5)));
  last=chosen;
 }
 const times=[];
 for(let i=0;i<count;i++){
  const from=i===0?0:boundaries[i-1],until=i===count-1?seconds:boundaries[i];
  // In xfade, each cut midpoint is half-way through the overlap.
  const left=i===0?fade/2:fade/2;
  const right=i===count-1?fade/2:fade/2;
  const value=until-from+left+right-(i===0?fade/2:0)-(i===count-1?fade/2:0);
  times.push(Number(value.toFixed(5)));
 }
 // Numerically force total duration plus xfade overlap, preventing frame drift.
 const desired=seconds+fade*(count-1);
 times[count-1]=Number((times[count-1]+desired-times.reduce((a,b)=>a+b,0)).toFixed(5));
 if(times.some(x=>x<=0)||times.reduce((a,b)=>a+b,0)<seconds-.005)throw Error('Invalid scene schedule');
 return {
  durations:times,cutTimes:boundaries,
  mode:sceneTimingMode(mode)==='voice'?(aligned?'voice-pauses':'weighted-fallback'):'weighted',
  alignedCuts:aligned,totalCuts:count-1,
  hookCuts:quickCuts,openingCutTimes:boundaries.slice(0,quickCuts),
  openingPace:quickCuts?'fast':'normal',
  transitionSeconds:fade
 };
}
