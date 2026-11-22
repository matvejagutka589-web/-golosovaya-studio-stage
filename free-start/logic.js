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
function captionAt(cues,at){
 if(!Array.isArray(cues))return '';
 const item=cues.find(c=>c.start<=at&&at<c.end);
 return item?.text||'';
}
function safeFiles(files,{audio,seconds}={}){
 const arr=Array.from(files||[]);
 if(!arr.length||arr.length>MAX_SCENES)throw Error('Выбери от 1 до 10 изображений.');
 for(const f of arr){
  if(!/^image\/(?:jpeg|png|webp)$/i.test(f.type||'')||f.size<200||f.size>8*1024*1024)
   throw Error('Каждый кадр должен быть JPG, PNG или WebP не больше 8 МБ.');
 }
 if(!audio||audio.size<1000||audio.size>35*1024*1024||
  !/^(audio\/|video\/mp4$)/.test(audio.type||''))
  throw Error('Для сборки нужна озвучка WAV/MP3/M4A до 35 МБ.');
 if(seconds!==undefined&&(!Number.isFinite(seconds)||seconds<4||seconds>MAX_SECONDS))
  throw Error('Озвучка должна быть от 4 до 65 секунд.');
 return {sceneCount:arr.length};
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
 MAX_SECONDS,MAX_SCENES,MIMES,chooseMime,extension,planImages,
 parseSrt,captionAt,safeFiles,wrapWords
});
})(typeof window==='object'?window:globalThis);
