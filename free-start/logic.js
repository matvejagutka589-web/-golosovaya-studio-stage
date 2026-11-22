// Small, testable rules for browser-only video assembly. No paid API, no
// user uploads, no server, no keys. Safe for static hosting.
(function(root){
'use strict';
const MAX_SECONDS=65,MAX_SCENES=10;
const MIMES=Object.freeze([
 'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
 'video/mp4',
 'video/webm;codecs=vp9,opus',
 'video/webm;codecs=vp8,opus',
 'video/webm'
]);
function chooseMime(isSupported){
 if(typeof isSupported!=='function')return null;
 return MIMES.find(type=>{try{return Boolean(isSupported(type));}catch{return false;}})||null;
}
function extension(mime){return /^video\/mp4/i.test(String(mime||''))?'mp4':'webm';}
function sniffContainer(bytes){
 if(!bytes||typeof bytes.length!=='number'||bytes.length<12)return null;
 if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)
  return 'video/webm';
 if(bytes[4]===0x66&&bytes[5]===0x74&&bytes[6]===0x79&&bytes[7]===0x70)
  return 'video/mp4';
 return null;
}
// Guard against valid MP4 containers with nonstandard VP9/Opus tracks.
function mp4CodecSummary(first,last){
 const data=[first,last].filter(x=>x&&typeof x.length==='number'),found=new Set();
 const tag=(bytes,p)=>String.fromCharCode(bytes[p],bytes[p+1],bytes[p+2],bytes[p+3]);
 const u32=(b,p)=>((b[p]*0x1000000)+(b[p+1]<<16)+(b[p+2]<<8)+b[p+3])>>>0;
 for(const bytes of data){
  for(let p=4;p+20<=bytes.length;p++){
   if(tag(bytes,p)!=='stsd')continue;
   const size=u32(bytes,p-4),count=u32(bytes,p+8),entry=u32(bytes,p+12);
   const codec=tag(bytes,p+16);
   if(size<24||size>1048576||count<1||count>32||entry<8||entry>size-16)continue;
   if(['avc1','avc3','vp09','hvc1','hev1','mp4a','Opus','mp4v','av01'].includes(codec))
    found.add(codec);
  }
 }
 const video=found.has('avc1')||found.has('avc3')?'h264':
  found.has('vp09')?'vp9':found.has('hvc1')||found.has('hev1')?'hevc':
  found.has('av01')?'av1':found.has('mp4v')?'mpeg4':'unknown';
 const audio=found.has('mp4a')?'aac':found.has('Opus')?'opus':'unknown';
 return {video,audio,standard:video==='h264'&&audio==='aac'};
}
function planImages(count,duration,at,transition=0.36){
 if(!Number.isInteger(count)||count<1||count>MAX_SCENES)
  throw Error('Нужно от 1 до 10 изображений.');
 if(!Number.isFinite(duration)||duration<4||duration>MAX_SECONDS)
  throw Error('Длительность должна быть от 4 до 65 секунд.');
 if(!Number.isFinite(at)||at<0||at>duration+0.5)
  throw Error('Некорректное время кадра.');
 const length=duration/count,idx=Math.min(count-1,Math.floor(Math.min(at,duration-1e-5)/length));
 const local=Math.max(0,Math.min(1,(at-idx*length)/length));
 const fadeLen=Math.min(transition,length*0.3);
 const fade=idx<count-1&&fadeLen>0?
  Math.min(1,Math.max(0,(at-(idx+1)*length+fadeLen)/fadeLen)):0;
 return {index:idx,next:Math.min(idx+1,count-1),progress:local,fade,
  positionSeconds:idx*length,length};
}
function srtTime(part){
 const matched=/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/.exec(String(part).trim());
 if(!matched)return null;
 const [,h,m,s,ms]=matched.map(String);
 const hours=Number(h),mins=Number(m),sec=Number(s);
 if(mins>=60||sec>=60||hours>9)return null;
 return hours*3600+mins*60+sec+Number(ms.padEnd(3,'0'))/1000;
}
function parseSrt(content,{max=100}={}){
 if(typeof content!=='string'||content.length>25000)throw Error('Файл SRT слишком большой.');
 const chunks=content.replace(/\r/g,'').replace(/^\uFEFF/,'').trim().split(/\n\s*\n+/);
 const result=[];
 for(const chunk of chunks){
  const lines=chunk.trim().split('\n').map(x=>x.trim()).filter(Boolean);
  let pos=lines.findIndex(line=>line.includes('-->'));
  if(pos<0)continue;
  const stamps=lines[pos].split('-->').map(x=>x.trim().split(/\s+/)[0]);
  const start=srtTime(stamps[0]),end=srtTime(stamps[1]);
  if(start===null||end===null||end<=start||end-start>20||start>MAX_SECONDS)continue;
  const txt=lines.slice(pos+1).join(' ').replace(/<[^>]*>/g,'')
   .replace(/[{}]/g,'').replace(/\s+/g,' ').trim().slice(0,160);
  if(!txt)continue;
  result.push({start,end,text:txt});
  if(result.length>max)throw Error('Слишком много строк субтитров.');
 }
 return result.sort((a,b)=>a.start-b.start||a.end-b.end);
}
// Transparent offline caption approximation from the client's known script.
// It does NOT listen to speech or claim word-accurate ASR alignment.
function approximateCaptions(script,duration,{maxWords=5}={}){
 if(typeof script!=='string'||script.length>7500)
  throw Error('Текст сценария не должен превышать 7500 символов.');
 if(!Number.isFinite(duration)||duration<4||duration>MAX_SECONDS)
  throw Error('Сначала нужна корректная длительность озвучки.');
 const clean=script.replace(/<[^>]*>/g,' ').replace(/[{}]/g,'')
  .replace(/\r\n?/g,'\n').replace(/\s+/g,' ').trim();
 if(!clean)return [];
 const tokens=clean.split(' ').filter(Boolean);
 if(tokens.length>900)throw Error('В тексте слишком много слов для короткого видео.');
 const groups=[],wordsLimit=Math.max(2,Math.min(8,Math.floor(maxWords)));
 let group=[];
 for(const word of tokens){
  group.push(word);
  if(group.length>=wordsLimit||(group.length>=3&&/[.!?…:;]$/.test(word))){
   groups.push(group.join(' '));group=[];
  }
 }
 if(group.length)groups.push(group.join(' '));
 if(groups.length>95)throw Error('Слишком много сегментов субтитров.');
 const weights=groups.map(g=>{
  const count=g.split(' ').length;
  return Math.max(2.5,count)+(/[.!?…]$/.test(g)?0.75:0);
 });
 const sum=weights.reduce((a,b)=>a+b,0);
 const cues=[],startPad=Math.min(0.12,duration*0.025);
 const usable=duration-startPad-Math.min(0.18,duration*0.025);
 let current=startPad;
 for(let i=0;i<groups.length;i++){
  const end=i===groups.length-1?startPad+usable:
   current+usable*weights[i]/sum;
  cues.push({
   start:Number(current.toFixed(3)),
   end:Number(end.toFixed(3)),
   text:groups[i].slice(0,160)
  });
  current=end;
 }
 return cues;
}
function captionAt(cues,at){
 if(!Array.isArray(cues))return '';
 const item=cues.find(c=>c.start<=at&&at<c.end);
 return item?.text||'';
}
function captionState(cues,at){
 if(!Array.isArray(cues))return null;
 const c=cues.find(x=>x.start<=at&&at<x.end);
 if(!c)return null;
 const words=String(c.text||'').trim().split(/\s+/).filter(Boolean);
 const progress=Math.max(0,Math.min(0.9999,(at-c.start)/Math.max(0.01,c.end-c.start)));
 return {text:c.text,start:c.start,end:c.end,
  wordIndex:Math.min(words.length-1,Math.floor(progress*words.length))};
}
function isVideoAsset(file){
 return /^video\/(?:mp4|webm)$/i.test(String(file?.type||''));
}
function safeFiles(files,{audio,seconds}={}){
 const arr=Array.from(files||[]);
 if(!arr.length||arr.length>MAX_SCENES)throw Error('Выбери от 1 до 10 изображений.');
 let videoCount=0,total=0;
 for(const f of arr){
  const movie=isVideoAsset(f);
  if(movie)videoCount++;
  if(movie){
   if(f.size<1000||f.size>25*1024*1024)
    throw Error('Каждый MP4/WebM-клип должен быть от 1 КБ до 25 МБ.');
  }else if(!/^image\/(?:jpeg|png|webp)$/i.test(f.type||'')||
   f.size<200||f.size>8*1024*1024){
   throw Error('Изображения: JPG/PNG/WebP не больше 8 МБ; видео: MP4/WebM до 25 МБ.');
  }
  total+=f.size;
 }
 if(videoCount>6)throw Error('Для стабильной работы допускается не более 6 видеосцен.');
 if(total>120*1024*1024)throw Error('Суммарный размер сцен не должен превышать 120 МБ.');
 if(!audio||audio.size<1000||audio.size>35*1024*1024||
  !/^(audio\/|video\/mp4$)/.test(audio.type||''))
  throw Error('Для сборки нужна озвучка WAV/MP3/M4A до 35 МБ.');
 if(seconds!==undefined&&(!Number.isFinite(seconds)||seconds<4||seconds>MAX_SECONDS))
  throw Error('Озвучка должна быть от 4 до 65 секунд.');
 return {sceneCount:arr.length};
}
// Audio-energy based ducking. We do NOT infer spoken words or claim speech ASR.
// The output is a deterministic 0..1 gain envelope sampled from the actual
// decoded voice buffer. Music is softly reduced during audible narration.
function musicDuckingEnvelope(buffer,{stepSeconds=0.12,threshold=0.018,duckGain=0.23}={}){
 if(!buffer||!Number.isFinite(buffer.duration)||buffer.duration<=0||
    !Number.isFinite(buffer.sampleRate)||buffer.sampleRate<8000||
    typeof buffer.getChannelData!=='function')
  throw Error('Для приглушения музыки нужна декодированная озвучка.');
 if(stepSeconds<0.05||stepSeconds>0.3||duckGain<=0||duckGain>1)
  throw Error('Недопустимые настройки приглушения музыки.');
 const pcm=buffer.getChannelData(0),rate=buffer.sampleRate;
 if(!pcm?.length)throw Error('Нет сэмплов озвучки.');
 const chunk=Math.max(1,Math.round(rate*stepSeconds)),limit=pcm.length;
 const energies=[];
 for(let start=0;start<limit;start+=chunk){
  let sum=0,n=0;
  for(let p=start;p<Math.min(limit,start+chunk);p+=3){
   const sample=pcm[p];sum+=sample*sample;n++;
  }
  energies.push(Math.sqrt(sum/Math.max(1,n)));
 }
 const result=[],holdSteps=Math.max(1,Math.round(0.32/stepSeconds));
 let hold=0,gain=1;
 for(let i=0;i<energies.length;i++){
  if(energies[i]>=threshold)hold=holdSteps;
  else if(hold>0)hold--;
  const target=hold>0?duckGain:1;
  // 120ms attack and a softer ~0.6s release avoid audible pumping.
  const smooth=target<gain?0.72:0.16;
  gain+=smooth*(target-gain);
  result.push({time:Number((i*stepSeconds).toFixed(3)),
    gain:Number(Math.max(duckGain,Math.min(1,gain)).toFixed(4))});
 }
 return result;
}
function smoothMotion(progress){
 const p=Math.max(0,Math.min(1,Number(progress)||0));
 return p*p*(3-2*p);
}
function wrapWords(text,measure,maxWidth,maxLines=3){
 const words=String(text||'').split(/\s+/).filter(Boolean),lines=[];
 let current='';
 for(const w of words){
  const next=current?current+' '+w:w;
  if(current&&measure(next)>maxWidth){
   lines.push(current);current=w;
   if(lines.length>=maxLines)break;
  }else current=next;
 }
 if(current&&lines.length<maxLines)lines.push(current);
 return lines;
}
root.__studioFreeBrowserCore=Object.freeze({
 MAX_SECONDS,MAX_SCENES,MIMES,chooseMime,extension,sniffContainer,mp4CodecSummary,planImages,
 parseSrt,approximateCaptions,captionAt,captionState,safeFiles,isVideoAsset,wrapWords,musicDuckingEnvelope,smoothMotion
});
})(typeof window==='object'?window:globalThis);
