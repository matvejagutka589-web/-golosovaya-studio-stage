import {readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {normalizeNarration,synthesizeOfflineVoice} from './free-stack.mjs';

const sampleRate=22050;
const voices=new Set(['ru','ru+f3','ru+m3']);

export function narrationRequest(data){
 const {seconds,segments}=data||{};
 if(!Number.isFinite(seconds)||seconds<6||seconds>60||Math.abs(seconds*30-Math.round(seconds*30))>.001||
    !Array.isArray(segments)||segments.length<3||segments.length>18)
  throw Error('Некорректная длительность или план озвучки');
 const normalized=segments.map(segment=>{
  const text=typeof segment?.text==='string'?segment.text.trim():'';
  if(!text||text.length>1400||!voices.has(segment.voice))throw Error('Некорректная реплика или голос');
  // Scene splits can leave a standalone number or a foreign brand name.
  return {text,voice:segment.voice};
 });
 normalizeNarration(normalized.map(segment=>segment.text).join(' '));
 return {seconds,segments:normalized};
}

function pcm(wav){
 if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,16)!=='WAVEfmt '||
    wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||wav.readUInt32LE(24)!==sampleRate||
    wav.readUInt16LE(34)!==16||wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44)
  throw Error('Движок вернул неподдерживаемый WAV');
 return wav.subarray(44);
}

export async function renderNarration({seconds,segments},directory){
 const file=path.join(directory,'segment.wav');
 async function render(rate){
  const output=[];
  for(const segment of segments){
   try{
    await synthesizeOfflineVoice({...segment,rate,output:file,minimum:1,allowForeign:true});
    output.push(pcm(await readFile(file)));
   }finally{await rm(file,{force:true});}
  }
  return output;
 }
 const frames=Math.round(seconds*30),samples=Math.round(frames*sampleRate/30);
 let audio=await render(148);
 const count=()=>audio.reduce((sum,part)=>sum+part.length/2,0);
 const rate=Math.max(115,Math.min(185,Math.round(148*count()/(samples*.96))));
 if(Math.abs(rate-148)>=5)audio=await render(rate);
 if(count()>samples||count()<samples*.60)
  throw Error('Текст не укладывается в выбранный хронометраж. Измени длительность или объём сценария.');
 const spare=samples-count();
 const wav=Buffer.alloc(44+samples*2);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
 wav.writeUInt32LE(sampleRate,24);wav.writeUInt32LE(sampleRate*2,28);
 wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
 const timeline=[];
 let spoken=0,offset=0;
 for(const part of audio){
  part.copy(wav,44+offset*2);
  spoken+=part.length/2;
  const end=offset+part.length/2;
  const cut=spoken+Math.round(spare*spoken/count());
  timeline.push({start:offset/sampleRate,end:end/sampleRate,cut:cut/sampleRate});
  offset=cut;
 }
 if(timeline.some(cue=>cue.cut-cue.start<.35))
  throw Error('В плане есть слишком короткая реплика. Объедини её с соседней фразой.');
 return {wav,timeline};
}
