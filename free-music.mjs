// Original procedural instrumental beds generated on this CPU. No provider,
// no model download, no music samples or copyrighted composition playback.
// This is explicitly not a neural music generator or orchestral recording.
import {writeFile,rm,stat} from 'node:fs/promises';
import path from 'node:path';

export const MUSIC_MOODS=Object.freeze(['tension','epic','ambient','lofi']);
export const MUSIC_SAMPLE_RATE=24000;
const PROGRESSIONS=Object.freeze({
 tension:{bpm:94,roots:[38,34,41,36],intervals:[0,3,7],pad:0.21,pulse:0.29,pluck:0.11,air:0.024},
 epic:{bpm:110,roots:[43,39,46,41],intervals:[0,3,7],pad:0.24,pulse:0.36,pluck:0.14,air:0.021},
 ambient:{bpm:70,roots:[36,41,33,43],intervals:[0,4,7],pad:0.32,pulse:0.08,pluck:0.055,air:0.035},
 lofi:{bpm:82,roots:[45,38,41,40],intervals:[0,3,7,10],pad:0.24,pulse:0.15,pluck:0.14,air:0.048}
});
const hz=midi=>440*Math.pow(2,(midi-69)/12);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const note=(freq,t)=>Math.sin(2*Math.PI*freq*t);
export function validateMusicSettings({mood='tension',duration=40,seed=17}={}){
 if(!MUSIC_MOODS.includes(mood))throw Error('Неизвестное настроение музыки');
 if(!Number.isInteger(duration)||duration<12||duration>65)
  throw Error('Длительность музыки должна быть от 12 до 65 секунд');
 if(!Number.isInteger(seed)||seed<0||seed>65535)
  throw Error('Некорректный номер варианта музыки');
 return {mood,duration,seed};
}
function pad(root,intervals,t,seed){
 let total=0;
 for(let i=0;i<intervals.length;i++){
  const f=hz(root+12+intervals[i]),phase=0.14*i+seed*.00023;
  const v=note(f,t+phase)+.17*note(f*2,t+.07*i)+.11*note(f*.995,t+.03*i);
  total+=v;
 }
 return total/intervals.length;
}
function wavHeader(bytes,rate,channels=2){
 const result=Buffer.alloc(44);
 result.write('RIFF',0,'ascii');result.writeUInt32LE(36+bytes,4);
 result.write('WAVEfmt ',8,'ascii');result.writeUInt32LE(16,16);
 result.writeUInt16LE(1,20);result.writeUInt16LE(channels,22);
 result.writeUInt32LE(rate,24);result.writeUInt32LE(rate*channels*2,28);
 result.writeUInt16LE(channels*2,32);result.writeUInt16LE(16,34);
 result.write('data',36,'ascii');result.writeUInt32LE(bytes,40);
 return result;
}
export async function renderProceduralMusic({outputPath,mood='tension',duration=40,seed=17}={}){
 const opts=validateMusicSettings({mood,duration,seed});
 if(typeof outputPath!=='string'||!path.isAbsolute(outputPath)||path.extname(outputPath)!=='.wav'
  ||outputPath.length>700)throw Error('Недопустимый путь для WAV');
 const spec=PROGRESSIONS[opts.mood],rate=MUSIC_SAMPLE_RATE,frames=rate*opts.duration;
 const bytes=frames*4,buffer=Buffer.allocUnsafe(44+bytes);
 wavHeader(bytes,rate).copy(buffer,0);
 const beat=60/spec.bpm,chordSeconds=beat*8,stepSeconds=beat/2;
 let random=(seed+1)>>>0,lowNoise=0;
 const rand=()=>{random=(Math.imul(1664525,random)+1013904223)>>>0;return random/4294967296*2-1;};
 for(let n=0;n<frames;n++){
  const t=n/rate;
  const chordNo=Math.floor(t/chordSeconds);
  const local=t-chordNo*chordSeconds;
  const chord=spec.roots[chordNo%4],previous=spec.roots[(chordNo+3)%4];
  const blend=clamp(local/.55,0,1);
  const body=pad(previous,spec.intervals,t,seed)*(1-blend)+pad(chord,spec.intervals,t,seed)*blend;
  const padL=body*(.86+.11*Math.sin(2*Math.PI*.13*t));
  const padR=body*(.84+.14*Math.sin(2*Math.PI*.11*t+.8));
  const bass=note(hz(chord-12),t)*(.72+.13*Math.sin(2*Math.PI*.21*t));
  const beatElapsed=t%beat;
  const kick=spec.pulse*Math.exp(-beatElapsed*13)*
   Math.sin(2*Math.PI*(52*beatElapsed+2.2*(1-Math.exp(-17*beatElapsed))));
  const arpIndex=Math.floor(t/stepSeconds),stepAge=t-arpIndex*stepSeconds;
  const order=[0,2,1,2,0,1,2,1];
  const octave=arpIndex%8===5?24:12;
  const pitch=hz(chord+octave+spec.intervals[order[arpIndex%8]]);
  const pluckAmp=Math.exp(-stepAge*(opts.mood==='ambient'?8:11));
  const pluck=spec.pluck*pluckAmp*(note(pitch,t)+.25*note(pitch*2,t));
  const noise=rand();
  lowNoise=.985*lowNoise+.015*noise;
  const hiss=noise-lowNoise;
  const hat=spec.air*hiss*Math.exp(-beatElapsed*18);
  const longAir=spec.air*.3*lowNoise;
  const fadeIn=clamp(t/1.35,0,1),fadeOut=clamp((opts.duration-t)/2.3,0,1);
  const fade=Math.min(fadeIn,fadeOut);
  const drum=opts.mood==='ambient'?.13:.23;
  const common=.24*bass+kick*drum+pluck+hat+longAir;
  const left=Math.tanh((spec.pad*padL+common)*1.38)*fade;
  const right=Math.tanh((spec.pad*padR+common*.91)*1.38)*fade;
  const offset=44+n*4;
  buffer.writeInt16LE(Math.round(clamp(left,-.96,.96)*32767),offset);
  buffer.writeInt16LE(Math.round(clamp(right,-.96,.96)*32767),offset+2);
  // Keep HTTP and authentication responsive during audio synthesis.
  if((n&8191)===8191)await new Promise(resolve=>setImmediate(resolve));
 }
 let created=false;
 try{
  await writeFile(outputPath,buffer,{flag:'wx',mode:0o600});
  created=true;
  const result=await stat(outputPath);
  return {engine:'procedural-cpu',composition:'original-algorithmic-instrumental',
   mood:opts.mood,duration:opts.duration,seconds:opts.duration,bytes:result.size,
   sampleRate:rate,channels:2,externalAIRequests:0,requiresApiKey:false};
 }catch(error){if(created)await rm(outputPath,{force:true}).catch(()=>{});throw error;}
}
