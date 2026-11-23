// Offline quality control for final MP4. Checks the encoded result, not the
// project settings. No media, scripts or secrets are sent to external APIs.
import {stat,readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';

const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const finite=n=>Number.isFinite(Number(n));
function measuredCommand(command,args,timeout=42000){
 return new Promise((resolve,reject)=>{
  const process=spawn(command,args,{stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='',done=false,timedOut=false;
  const finish=(error,data)=>{
   if(done)return;done=true;clearTimeout(timer);
   error?reject(error):resolve(data);
  };
  const timer=setTimeout(()=>{timedOut=true;process.kill('SIGKILL');},timeout);
  process.stdout.on('data',part=>{stdout=(stdout+String(part)).slice(-45000)});
  process.stderr.on('data',part=>{stderr=(stderr+String(part)).slice(-85000)});
  process.on('error',e=>finish(e));
  process.on('close',code=>finish(code===0?null:Error(timedOut?'Media check timed out':command+' QC failed: '+stderr.slice(-300)),{stdout,stderr}));
 });
}
export function parseAudioMetrics(log,duration){
 const text=String(log||''),events=[];
 for(const match of text.matchAll(/silence_(start|end):\s*(-?\d+(?:\.\d+)?)/g)){
  const time=clamp(Number(match[2]),0,duration);
  events.push({type:match[1],time});
 }
 const audible=[];let at=0,silent=false;
 for(const event of events){
  if(event.type==='start'&&!silent){
   if(event.time-at>.03)audible.push({start:at,end:event.time});
   silent=true;
  }else if(event.type==='end'&&silent){
   at=event.time;silent=false;
  }
 }
 if(!silent&&duration-at>.03)audible.push({start:at,end:duration});
 const ratio=duration>0?audible.reduce((sum,x)=>sum+x.end-x.start,0)/duration:0;
 const mean=/mean_volume:\s*(-?(?:\d+(?:\.\d+)?|inf))\s*dB/i.exec(text);
 const peak=/max_volume:\s*(-?(?:\d+(?:\.\d+)?|inf))\s*dB/i.exec(text);
 const number=match=>match?(match[1].toLowerCase()==='-inf'?-Infinity:Number(match[1])):null;
 return {audibleRatio:Number(clamp(ratio,0,1).toFixed(3)),
  speechEnd:audible.at(-1)?.end??0,speechStart:audible[0]?.start??null,
  meanDb:number(mean),peakDb:number(peak),silenceCount:events.filter(x=>x.type==='start').length};
}
export function parseBlackEvents(log,duration){
 const matches=[];
 const pattern=/black_start:\s*(\d+(?:\.\d+)?)\s+black_end:\s*(\d+(?:\.\d+)?)\s+black_duration:\s*(\d+(?:\.\d+)?)/g;
 for(const m of String(log||'').matchAll(pattern)){
  const start=clamp(Number(m[1]),0,duration),end=clamp(Number(m[2]),start,duration);
  if(end-start>=.12)matches.push({start,end,duration:Number((end-start).toFixed(3))});
 }
 // When the stream ends while blackdetect is still inside a black interval,
 // FFmpeg may omit black_end. Detect it from the last logged black_start.
 const starts=[...String(log||'').matchAll(/black_start:\s*(\d+(?:\.\d+)?)/g)];
 const last=starts.at(-1);
 if(last){
  const start=clamp(Number(last[1]),0,duration);
  if(!matches.some(x=>Math.abs(x.start-start)<.04)&&duration-start>.18)
   matches.push({start,end:duration,duration:Number((duration-start).toFixed(3))});
 }
 return matches;
}
function parseSubtitleCues(data,duration){
 const blocks=String(data||'').replace(/\r/g,'').trim().split(/\n\s*\n/);
 if(!blocks.length||blocks.length>350)throw Error('SRT contains no valid subtitle blocks');
 let previous=0,covered=0,words=0;
 const time=(code)=>{
  const pieces=code.replace('.',',').split(/[:,]/).map(Number);
  return pieces.length===4&&pieces.every(Number.isFinite)
   ?pieces[0]*3600+pieces[1]*60+pieces[2]+pieces[3]/1000:NaN;
 };
 for(const block of blocks){
  const line=block.split('\n');const i=line.findIndex(x=>x.includes('-->'));
  if(i<0)throw Error('SRT block lacks timestamps');
  const times=line[i].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
  if(!times)throw Error('Malformed SRT timestamps');
  const start=time(times[1]),end=time(times[2]);
  if(!finite(start)||!finite(end)||end<=start||start<previous-.06||end>duration+.4)
   throw Error('Subtitle timing exceeds clip or overlaps');
  const content=line.slice(i+1).join(' ').trim();
  if(!content)throw Error('Empty caption');
  words+=content.split(/\s+/).filter(Boolean).length;
  covered+=end-start;previous=end;
 }
 return {cues:blocks.length,words,coverage:duration>0?clamp(covered/duration,0,1):0};
}
export function evaluateQuality({probe,expectedDuration,outputAudio,voiceAudio,blackEvents=[],captions}){
 const critical=[],warnings=[],checks=[];
 const make=(key,status,detail)=>checks.push({key,status,detail});
 const streams=Array.isArray(probe?.streams)?probe.streams:[];
 const video=streams.find(s=>s.codec_type==='video');
 const audio=streams.find(s=>s.codec_type==='audio');
 const duration=Number(probe?.format?.duration);
 const fps=video?.avg_frame_rate?.split('/').map(Number);
 const rate=fps?.length===2&&fps[1]?fps[0]/fps[1]:NaN;
 if(!video||!audio){critical.push('В MP4 отсутствует видео или звуковая дорожка');make('tracks','FAIL','Видео и звук обязательны');}
 else if(video.codec_name!=='h264'||audio.codec_name!=='aac'){
  critical.push('Неподдерживаемый видеокодек или аудиокодек');
  make('codec','FAIL','Нужны H.264 и AAC');
 }
 else if(video.width!==720||video.height!==1280||!Number.isFinite(rate)||rate<29.5||rate>30.5){
  critical.push('Неверный размер кадра или частота FPS');
  make('picture','FAIL','Требуется 720×1280, 30 FPS');
 }else make('picture','PASS','720×1280 · 30 FPS');
 if(!Number.isFinite(duration)||duration<.5){
  critical.push('Повреждённая или пустая длительность MP4');
  make('duration','FAIL','Не удалось измерить продолжительность');
 }else{
  const difference=Number.isFinite(expectedDuration)?Math.abs(duration-expectedDuration):0;
  if(difference>.42){critical.push('Длина MP4 отличается от исходной озвучки на '+difference.toFixed(2)+' с');make('duration','FAIL','Отклонение '+difference.toFixed(2)+' с');}
  else make('duration','PASS','Продолжительность '+duration.toFixed(2)+' с · отклонение '+difference.toFixed(2)+' с');
 }
 if(audio){
  if(!outputAudio||outputAudio.meanDb===null){
   critical.push('Не удалось декодировать и проверить аудиодорожку');
   make('sound','FAIL','Не получены данные о звуке');
  }else if(outputAudio.audibleRatio<.06||outputAudio.meanDb===-Infinity||outputAudio.meanDb< -57){
   critical.push('Звуковая дорожка почти полностью беззвучная');
   make('sound','FAIL','Голос не обнаружен');
  }else{
   if(outputAudio.meanDb< -35)warnings.push('Голос может быть слишком тихим ('+outputAudio.meanDb.toFixed(1)+' dB)');
   if(outputAudio.peakDb!==null&&outputAudio.peakDb>-.15&&outputAudio.meanDb> -15)
    warnings.push('Пики звука близки к 0 dB: возможно ограничение или искажение');
   make('sound',outputAudio.meanDb< -35?'WARN':'PASS','Средний уровень '+outputAudio.meanDb.toFixed(1)+' dB, пик '+(outputAudio.peakDb??0).toFixed(1)+' dB');
  }
 }
 if(voiceAudio&&outputAudio&&duration>0&&voiceAudio.speechEnd>0){
  const discrepancy=voiceAudio.speechEnd-outputAudio.speechEnd;
  if(discrepancy>.45){
   critical.push('В готовом видео не хватает последних '+discrepancy.toFixed(2)+' с слышимой речи');
   make('voiceTail','FAIL','Возможна обрезка последних слов');
  }else{
   if(discrepancy>.20)warnings.push('Конец голосовой дорожки короче оригинала на '+discrepancy.toFixed(2)+' с');
   if(expectedDuration-voiceAudio.speechEnd<.075)
    warnings.push('Речь заканчивается вплотную к концу файла; проверь последнее слово');
   make('voiceTail',discrepancy>.20?'WARN':'PASS','Сравнение конца голоса с оригиналом');
  }
 }
 const maxBlack=Math.max(0,...blackEvents.map(x=>x.duration));
 const blackTotal=blackEvents.reduce((sum,x)=>sum+x.duration,0);
 if(duration>0&&(maxBlack>1.5||blackTotal>duration*.60)){
  if(blackTotal>duration*.92){critical.push('Почти весь ролик полностью чёрный');make('blackFrames','FAIL','Обнаружен почти полностью пустой кадр');}
  else {warnings.push('Есть длительный чёрный участок ('+maxBlack.toFixed(1)+' с); проверь визуал');make('blackFrames','WARN','Чёрные участки обнаружены');}
 }else make('blackFrames','PASS',blackEvents.length?'Короткие затемнения допустимы':'Длинных чёрных участков нет');
 if(captions?.error){
  critical.push('Субтитры не прошли проверку: '+captions.error);
  make('captions','FAIL','Ошибка SRT');
 }else if(captions){
  if(captions.coverage<.18){warnings.push('Небольшое покрытие субтитрами — проверь таймкоды');make('captions','WARN','Покрытие '+Math.round(captions.coverage*100)+'%');}
  else make('captions','PASS',captions.cues+' карточек · '+captions.words+' слов');
 }else make('captions','SKIP','Субтитры выключены');
 const status=critical.length?'FAIL':warnings.length?'WARN':'PASS';
 return {status,checks,critical,warnings,
  metrics:{duration:Number.isFinite(duration)?Number(duration.toFixed(3)):null,
   fps:Number.isFinite(rate)?Number(rate.toFixed(3)):null,
   meanDb:outputAudio?.meanDb??null,
   peakDb:outputAudio?.peakDb??null,blackSeconds:Number(blackTotal.toFixed(2)),
   captions:captions&&!captions.error?captions.cues:0}};
}
export async function inspectRenderedVideo({file,voiceFile,expectedDuration,subtitleFile=null}){
 const size=await stat(file).then(x=>x.size);
 if(size<3000)throw Error('Пустой результат FFmpeg');
 const probeOutput=await measuredCommand('ffprobe',['-v','error','-show_entries',
  'format=duration,size:stream=codec_type,codec_name,width,height,avg_frame_rate',
  '-of','json',file],16000);
 const probe=JSON.parse(probeOutput.stdout);
 const duration=Number(probe?.format?.duration);
 const durationForFilter=Number.isFinite(duration)?Math.min(duration,70):Math.min(expectedDuration||65,70);
 const audioFilter=['-hide_banner','-nostats','-nostdin','-loglevel','info','-i',file,
  '-map','0:a:0','-af','silencedetect=noise=-39dB:d=0.25,volumedetect','-f','null','-'];
 const [audio,video]=await Promise.all([
  measuredCommand('ffmpeg',audioFilter,40000).catch(()=>({stderr:''})),
  measuredCommand('ffmpeg',['-hide_banner','-nostats','-nostdin','-loglevel','info','-i',file,
   '-map','0:v:0','-vf','blackdetect=d=0.18:pix_th=0.08:pic_th=0.97','-an','-f','null','-'],45000).catch(()=>({stderr:''}))
 ]);
 let original=null;
 if(voiceFile){
  const reference=await measuredCommand('ffmpeg',['-hide_banner','-nostats','-nostdin','-loglevel','info','-i',voiceFile,
   '-map','0:a:0','-af','silencedetect=noise=-39dB:d=0.25,volumedetect','-f','null','-'],40000).catch(()=>({stderr:''}));
  // The narration WAV is shorter than the final video when Studio holds
  // the last frame for a safe 280 ms tail. Measuring original speech against
  // video length made parseAudioMetrics invent speech in that extra silence.
  let sourceDuration=durationForFilter;
  try{
   const voiceProbe=await measuredCommand('ffprobe',['-v','error',
    '-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',
    voiceFile],12000);
   const actual=Number(voiceProbe.stdout.trim());
   if(Number.isFinite(actual)&&actual>.2&&actual<=70)sourceDuration=actual;
  }catch{/* Keep conservative bounded fallback if ffprobe is unavailable */}
  original=parseAudioMetrics(reference.stderr,sourceDuration);
 }
 let captions=null;
 if(subtitleFile){
  try{captions=parseSubtitleCues(await readFile(subtitleFile,'utf8'),durationForFilter);}
  catch(error){captions={error:String(error?.message||error).slice(0,120)};}
 }
 return evaluateQuality({probe,expectedDuration,
  outputAudio:parseAudioMetrics(audio.stderr,durationForFilter),
  voiceAudio:original,blackEvents:parseBlackEvents(video.stderr,durationForFilter),captions
 });
}
