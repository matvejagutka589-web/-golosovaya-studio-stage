import {normalizeRussian} from './russian-text.js';
import {makeWav} from './wav.js';

import {stripSpeechTags} from './speech-effects.js';

export function readableText(text) {
  return stripSpeechTags(text).replace(/^\s*\[[AB]\]/i,' ').replace(/\s+/g,' ').replace(/\s+([,.!?…:;])/g,'$1').trim();
}

export function fragmentGap(take,part,next) {
  const sameParagraph = part.paragraph !== undefined && part.paragraph === next?.paragraph;
  return part.gapAfter ?? (sameParagraph ? 0 : (take.gap ?? 0));
}

export function timeline(take) {
  const rate = take.parts[0].rate;
  let cursor = 0;
  return take.parts.map((part,index) => {
    const start = cursor / rate;
    cursor += part.samples.length;
    const end = cursor / rate;
    if (index < take.parts.length-1) cursor += Math.round(rate * fragmentGap(take,part,take.parts[index+1]) / 1000);
    return {start,end,part};
  });
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const units = [Math.floor(ms/3_600_000),Math.floor(ms/60_000)%60,Math.floor(ms/1000)%60];
  return units.map(unit => String(unit).padStart(2,'0')).join(':') + ',' + String(ms%1000).padStart(3,'0');
}

export function captionCues(take){
 if(take.subtitleCues)return take.subtitleCues;
 return timeline(take).flatMap(({start,end,part})=>{
  const slices=part.cues?.length?part.cues.map(cue=>({...cue,start:start+cue.start,end:start+cue.end})):[{start,end,text:part.text}];
  return slices.flatMap(slice=>{const words=readableText(slice.text).split(' ').filter(Boolean),groups=[];for(let offset=0;offset<words.length;){let size=Math.min(6,words.length-offset);while(size>1&&words.slice(offset,offset+size).join(' ').length>58)size--;const from=slice.start+(slice.end-slice.start)*offset/words.length,text=words.slice(offset,offset+size).join(' ');offset+=size;const to=slice.start+(slice.end-slice.start)*offset/words.length;if(to>from)groups.push({from,to,text});}return groups;});
 });
}
export function makeSubtitles(take){const lines=captionCues(take).map((cue,index)=>(index+1)+'\r\n'+srtTime(cue.from)+' --> '+srtTime(cue.to)+'\r\n'+cue.text);return new Blob(['\ufeff',lines.join('\r\n\r\n'),'\r\n'],{type:'application/x-subrip;charset=utf-8'});}
export function makeAss(take,style='dynamic'){const styles={dynamic:{font:82,color:'&H0085FFCA',border:5},minimal:{font:64,color:'&H00FFFFFF',border:2},cinema:{font:68,color:'&H00E4D6F5',border:3}},s=styles[style]||styles.dynamic;const time=value=>{const cent=Math.round(value*100);return Math.floor(cent/360000)+':'+String(Math.floor(cent/6000)%60).padStart(2,'0')+':'+String(Math.floor(cent/100)%60).padStart(2,'0')+'.'+String(cent%100).padStart(2,'0');};return new Blob(['[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\nStyle: Default,Arial,'+s.font+','+s.color+',&H00101210,-1,1,'+s.border+',1,2,80,80,350\n[Events]\nFormat: Layer, Start, End, Style, Text\n'+captionCues(take).map(cue=>'Dialogue: 0,'+time(cue.from)+','+time(cue.to)+',Default,'+cue.text.replace(/[{}]/g,'').replace(/\r?\n/g,'\\N')).join('\n')],{type:'text/plain;charset=utf-8'});}

export function makeScript(take) {
  return new Blob(['\ufeff',take.parts.map(part => readableText(part.text)).join('\r\n')],{type:'text/plain;charset=utf-8'});
}

const crcTable = Uint32Array.from({length:256},(_,index) => {
  let value = index;
  for (let bit=0;bit<8;bit++) value = (value>>>1) ^ ((value&1) ? 0xedb88320 : 0);
  return value;
});

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = (value>>>8) ^ crcTable[(value^byte)&255];
  return (value ^ 0xffffffff) >>> 0;
}

async function makeZip(entries) {
  const chunks = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  const encode = new TextEncoder();
  for (const [name,blob] of entries) {
    const label = encode.encode(name);
    const data = new Uint8Array(await blob.arrayBuffer());
    const checksum = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(12,33,true); // DOS date 1980-01-01.
    local.setUint32(14,checksum,true);
    local.setUint32(18,data.length,true);
    local.setUint32(22,data.length,true);
    local.setUint16(26,label.length,true);
    chunks.push(local,label,blob);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0,0x02014b50,true);
    entry.setUint16(4,20,true);
    entry.setUint16(6,20,true);
    entry.setUint16(14,33,true);
    entry.setUint32(16,checksum,true);
    entry.setUint32(20,data.length,true);
    entry.setUint32(24,data.length,true);
    entry.setUint16(28,label.length,true);
    entry.setUint32(42,offset,true);
    directory.push(entry,label);
    offset += local.byteLength + label.length + data.length;
    directorySize += entry.byteLength + label.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,entries.length,true);
  end.setUint16(10,entries.length,true);
  end.setUint32(12,directorySize,true);
  end.setUint32(16,offset,true);
  return new Blob([...chunks,...directory,end],{type:'application/zip'});
}

export function buildMontageZip(take,audio) {
  return makeZip([
    ['track.wav',makeWav(audio)],
    ['subtitles.srt',makeSubtitles(take)],
    ['script.txt',makeScript(take)],
    ['README.txt',new Blob(['track.wav — итоговая дорожка с обработкой.\r\nfragments/ — отдельные реплики до общего мастеринга.\r\nsubtitles.srt — текст и таймкоды для монтажа.'],{type:'text/plain;charset=utf-8'})],
    ...take.parts.map((part,index) => ['fragments/' + String(index+1).padStart(2,'0') + '.wav',makeWav(part)])
  ]);
}

export function pronunciationRules(source) {
  const rules = new Map();
  for (const line of source.split('\n')) {
    const separator = line.indexOf('=');
    if (separator < 0) continue;
    const original = line.slice(0,separator).trim();
    const replacement = line.slice(separator+1).trim();
    if (original && replacement && /[\p{L}\p{N}]/u.test(original)) rules.set(original.toLowerCase(),replacement);
  }
  return rules;
}

export function speakerText(text,rules) {
  if (!rules.size) return text;
  const words = Array.from(rules.keys()).sort((a,b) => b.length-a.length);
  const pattern = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  const regex = new RegExp('(?<![\\p{L}\\p{N}])(?:' + pattern + ')(?![\\p{L}\\p{N}])','giu');
  return text.replace(regex,word => rules.get(word.toLowerCase()) ?? word);
}

function mp3ForVideo(audio,signal){return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./export-mp3.js',import.meta.url));const timer=setTimeout(()=>finish(new Error('Кодирование звука заняло слишком долго.')),60000);const abort=()=>finish(signal.reason||new DOMException('Отменено','AbortError'));function finish(error,blob){clearTimeout(timer);signal?.removeEventListener('abort',abort);worker.terminate();error?reject(error):resolve(blob);}worker.onmessage=({data})=>data?.size?finish(null,data):finish(new Error('Не удалось подготовить звук видео.'));worker.onerror=()=>finish(new Error('Аудиокодек не запустился.'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)return abort();const samples=audio.samples.slice();worker.postMessage({samples,rate:audio.rate},[samples.buffer]);});}
export async function renderVerticalMp4(take,audio,{background='black',style='dynamic',signal,onProgress=()=>{}}={}){
 const mb=await import('./engine/mediabunny.min.mjs');signal?.throwIfAborted();
 const width=720,height=1280,fps=24,duration=audio.samples.length/audio.rate;
 if(!duration||duration>300)throw new Error('MP4 на устройстве поддерживает дорожки до 5 минут. Более длинную историю экспортируй по частям.');
 if(!await mb.canEncodeVideo('avc',{width,height,bitrate:1_500_000,frameRate:fps}))throw new Error('Этот браузер не поддерживает кодирование H.264. Открой студию в актуальном Chrome или Safari; SRT и ZIP доступны здесь.');
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{alpha:false});const target=new mb.BufferTarget();const output=new mb.Output({format:new mb.Mp4OutputFormat({fastStart:'in-memory'}),target});
 const video=new mb.CanvasSource(canvas,{codec:'avc',bitrate:1_500_000,keyFrameInterval:2});output.addVideoTrack(video,{frameRate:fps});
 let audioSource,input,track;const nativeAac=await mb.canEncodeAudio('aac',{numberOfChannels:1,sampleRate:audio.rate,bitrate:128000});
 if(nativeAac)audioSource=new mb.AudioBufferSource({codec:'aac',bitrate:128000});
 else{onProgress(0);const mp3=await mp3ForVideo(audio,signal);input=new mb.Input({source:new mb.BlobSource(mp3),formats:[mb.MP3]});track=await input.getPrimaryAudioTrack();audioSource=new mb.EncodedAudioPacketSource('mp3');}
 output.addAudioTrack(audioSource);const abort=()=>{output.cancel().catch(()=>{});};signal?.addEventListener('abort',abort,{once:true});
 try{await output.start();
  if(nativeAac){const buffer=new AudioBuffer({numberOfChannels:1,length:audio.samples.length,sampleRate:audio.rate});buffer.copyToChannel(Float32Array.from(audio.samples,x=>x/32768),0);await audioSource.add(buffer);}
  else{const config=await track.getDecoderConfig(),sink=new mb.EncodedPacketSink(track);for await(const packet of sink.packets()){signal?.throwIfAborted();await audioSource.add(packet,{decoderConfig:config});}}
  audioSource.close();const cues=captionCues(take);let cursor=0;const fontSize=style==='minimal'?44:style==='cinema'?46:54;
  const frames=Math.ceil(duration*fps);for(let frame=0;frame<frames;frame++){signal?.throwIfAborted();const time=frame/fps;while(cursor<cues.length&&cues[cursor].to<=time)cursor++;const cue=cues[cursor];ctx.fillStyle=background==='green'?'#00FF00':'#000000';ctx.fillRect(0,0,width,height);
   if(cue&&cue.from<=time&&cue.to>time){ctx.font='800 '+fontSize+'px Inter, Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=7;ctx.strokeStyle='#0b0d0c';ctx.fillStyle=style==='dynamic'?'#caff85':style==='cinema'?'#f1e7ff':'#ffffff';const lines=[];let line='';for(const word of cue.text.split(/\s+/)){const next=line?line+' '+word:word;if(ctx.measureText(next).width>width-100&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);for(const [i,lineText] of lines.entries()){const y=height*.74+(i-(lines.length-1)/2)*fontSize*1.2;ctx.strokeText(lineText,width/2,y,width-80);ctx.fillText(lineText,width/2,y,width-80);}}
   await video.add(time,Math.min(1/fps,duration-time));if(frame%12===0){onProgress(Math.floor(frame/frames*100));await new Promise(resolve=>setTimeout(resolve,0));}}
  video.close();await output.finalize();onProgress(100);return new Blob([target.buffer],{type:'video/mp4'});
 }catch(error){await output.cancel().catch(()=>{});throw error;}finally{signal?.removeEventListener('abort',abort);input?.dispose();canvas.width=canvas.height=1;}
}

export function normalizedSpeech(text,rules){const normalized=new Map();for(const [word,reading] of rules){normalized.set(word.toLowerCase(),normalizeRussian(reading));normalized.set(normalizeRussian(word).toLowerCase(),normalizeRussian(reading));}return speakerText(normalizeRussian(text),normalized);}
