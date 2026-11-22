// Small, testable rules for browser-only video assembly. No paid API, no
// user uploads, no server, no keys. Safe for static hosting.
(function(root){
'use strict';
const MAX_SECONDS=65,MAX_SCENES=30,MAX_VIDEO_SCENES=8;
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
  throw Error('Нужно от 1 до 30 сцен.');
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
// A deterministic, audio-duration-locked timeline. Explicit scene seconds
// are kept exactly; unassigned scenes share the remaining time. Never
// lengthen the narration, truncate a segment or create zero-length scenes.
function buildSceneTimeline(count,duration,{rhythm='hook',seconds=[]}={}){
 if(!Number.isInteger(count)||count<1||count>MAX_SCENES)
  throw Error('Выбери от 1 до 30 сцен.');
 if(!Number.isFinite(duration)||duration<4||duration>MAX_SECONDS)
  throw Error('Озвучка должна длиться от 4 до 65 секунд.');
 if(!['hook','dynamic','balanced','dramatic'].includes(rhythm))
  throw Error('Неизвестный ритм монтажа.');
 if(!Array.isArray(seconds)||seconds.length>count)
  throw Error('Некорректная длительность сцен.');
 const minSeconds=0.35;
 const preset=(i)=>{
  if(rhythm==='balanced')return 1;
  if(rhythm==='dynamic')return i%3===0?0.65:i%3===1?1.17:0.9;
  if(rhythm==='dramatic')return i===count-1?1.65:i%3===0?0.72:1.07;
  return i===0?0.33:i===1?0.47:i===2?0.65:1.28; // sharp opening
 };
 const values=Array.from({length:count},(_,i)=>{
  const raw=seconds[i];
  if(raw===null||raw===undefined||raw==='')return null;
  if(typeof raw==='string'&&!/^\d+(?:\.\d{1,2})?$/.test(raw.trim()))
   throw Error('В длительности сцены допускаются только секунды.');
  const parsed=Number(raw);
  if(!Number.isFinite(parsed)||parsed<minSeconds||parsed>duration)
   throw Error('Каждая заданная сцена должна длиться хотя бы 0,35 секунды.');
  return parsed;
 });
 const fixed=values.reduce((sum,n)=>sum+(n??0),0);
 const autos=values.map((v,i)=>v===null?i:-1).filter(i=>i>=0);
 const remaining=duration-fixed;
 if(autos.length){
  if(remaining<minSeconds*autos.length-0.00001)
   throw Error('Заданные секунды превышают длительность озвучки. Уменьши значения.');
  const distributed=Math.max(0,remaining-minSeconds*autos.length);
  const weights=autos.map(i=>preset(i));
  const total=weights.reduce((a,b)=>a+b,0);
  autos.forEach((i,p)=>{values[i]=minSeconds+distributed*weights[p]/total;});
 }else{
  if(Math.abs(remaining)>0.12)
   throw Error('Сумма секунд всех сцен должна совпадать с длительностью озвучки.');
  values[count-1]+=remaining;
  if(values[count-1]<minSeconds)
   throw Error('Последняя сцена получилась слишком короткой.');
 }
 const segments=[];
 let start=0;
 values.forEach((length,index)=>{
  const end=index===count-1?duration:start+length;
  segments.push({index,start,end,length:end-start});
  start=end;
 });
 return {duration,rhythm,segments};
}
function planSceneTimeline(timeline,at,transition=0.36){
 if(!timeline||!Array.isArray(timeline.segments)||!timeline.segments.length||
   !Number.isFinite(timeline.duration))
  throw Error('Сначала сформируй временную шкалу.');
 if(!Number.isFinite(at)||at<0||at>timeline.duration+0.5)
  throw Error('Некорректное время на шкале.');
 if(!Number.isFinite(transition)||transition<0||transition>1)
  throw Error('Недопустимая продолжительность перехода.');
 const segments=timeline.segments;
 const t=Math.max(0,Math.min(at,timeline.duration));
 const located=segments.findIndex(s=>t<s.end);
 const index=located<0?segments.length-1:located;
 const current=segments[index],next=segments[index+1];
 const progress=Math.max(0,Math.min(1,(t-current.start)/current.length));
 const fadeLen=next?Math.min(transition,current.length*0.3,next.length*0.3):0;
 const fade=next&&fadeLen>0?Math.max(0,Math.min(1,(t-current.end+fadeLen)/fadeLen)):0;
 return {index,next:next?index+1:index,progress,fade,
  positionSeconds:current.start,length:current.length};
}
// Camera moves remain image-space transforms, not fabricated 3D motion.
function cameraMotion(index,progress,style='cinematic',video=false){
 if(!Number.isInteger(index)||index<0||!Number.isFinite(progress))
  throw Error('Некорректные параметры движения камеры.');
 if(!['cinematic','gentle','energetic','documentary'].includes(style))
  throw Error('Неизвестный стиль движения камеры.');
 const p=smoothMotion(progress);
 const direction=index%2===0?1:-1;
 const vertical=index%3===0?1:-1;
 if(video)return {zoom:1.015,panX:0.5,panY:0.5};
 if(style==='gentle')return {
  zoom:1.018+0.045*p,panX:0.5+direction*0.14*(p-0.5),
  panY:0.5+vertical*0.10*(p-0.5)
 };
 if(style==='energetic'){
  const surge=p*p*(2-p);
  return {zoom:1.075+0.13*surge,panX:0.5+direction*0.34*(p-0.5),
   panY:0.5+vertical*0.19*(p-0.5)};
 }
 if(style==='documentary')return {
  zoom:1.075-0.035*p,panX:0.5+direction*0.24*(0.5-p),
  panY:0.5+vertical*0.12*(p-0.5)
 };
 return {zoom:1.055+0.085*p,panX:0.5+direction*0.56*(p-0.5),
  panY:0.5+vertical*0.37*(p-0.5)};
}
// User-positioned focal point (0..100 percent) keeps the subject inside
// the 9:16 crop. Pan drifts gently around that point without changing ratio.
function focalCrop(sourceWidth,sourceHeight,targetWidth,targetHeight,camera,focus={x:50,y:50}){
 if(![sourceWidth,sourceHeight,targetWidth,targetHeight].every(x=>Number.isFinite(x)&&x>0))
  throw Error('Некорректный размер кадра.');
 const zoom=Number(camera?.zoom),panX=Number(camera?.panX),panY=Number(camera?.panY);
 if(!Number.isFinite(zoom)||zoom<1||zoom>1.5||
  !Number.isFinite(panX)||!Number.isFinite(panY)||panX<0||panX>1||panY<0||panY>1)
  throw Error('Недопустимые параметры камеры.');
 const fx=Number(focus?.x),fy=Number(focus?.y);
 if(!Number.isFinite(fx)||!Number.isFinite(fy)||fx<0||fx>100||fy<0||fy>100)
  throw Error('Главный объект должен находиться внутри кадра.');
 const targetRatio=targetWidth/targetHeight;
 let width=sourceWidth,height=sourceHeight;
 if(sourceWidth/sourceHeight>targetRatio)width=sourceHeight*targetRatio;
 else height=sourceWidth/targetRatio;
 width/=zoom;height/=zoom;
 const spareX=Math.max(0,sourceWidth-width),spareY=Math.max(0,sourceHeight-height);
 const toUnit=(point,full,crop,spare)=>spare<=0?0.5:
  Math.max(0,Math.min(1,(point*full-crop/2)/spare));
 const wantedX=toUnit(fx/100,sourceWidth,width,spareX);
 const wantedY=toUnit(fy/100,sourceHeight,height,spareY);
 const limitedX=Math.max(0,Math.min(1,wantedX+(panX-0.5)*0.24));
 const limitedY=Math.max(0,Math.min(1,wantedY+(panY-0.5)*0.24));
 return {sx:spareX*limitedX,sy:spareY*limitedY,sw:width,sh:height};
}
function transitionAt(index,defaultStyle,overrides=[]){
 const styles=['cut','dissolve','push'];
 if(!styles.includes(defaultStyle))throw Error('Неверный тип перехода.');
 if(!Number.isInteger(index)||index<0||index>=MAX_SCENES)
  throw Error('Некорректный номер сцены.');
 const value=overrides[index];
 if(value===null||value===undefined||value==='auto')return defaultStyle;
 if(!styles.includes(value))throw Error('Недопустимый переход сцены.');
 return value;
}
function hookState(input,at,{duration=2.25}={}){
 const text=String(input||'').replace(/<[^>]*>/g,'').replace(/[\r\n\t]+/g,' ')
  .replace(/\s+/g,' ').trim().slice(0,92);
 if(!text||!Number.isFinite(at)||at<0.06||at>=duration)return null;
 const into=Math.min(1,(at-0.06)/0.28),out=Math.min(1,(duration-at)/0.35);
 const opacity=Math.max(0,Math.min(1,into,out));
 return {text,opacity,scale:0.975+0.025*smoothMotion(into)};
}
// Simple offline loudness inspection, NOT vocal enhancement or ASR.
// The upper gain bound prevents amplifying clipped input by mistake.
function analyzeVoiceSignal(buffer){
 if(!buffer||typeof buffer.getChannelData!=='function'||
  !Number.isFinite(buffer.sampleRate)||buffer.sampleRate<8000)
  throw Error('Нужен декодированный голос для анализа громкости.');
 const pcm=buffer.getChannelData(0);
 if(!pcm?.length)throw Error('В озвучке нет аудиосэмплов.');
 let squared=0,peak=0,clipped=0,count=0;
 const stride=Math.max(1,Math.floor(pcm.length/180000));
 for(let i=0;i<pcm.length;i+=stride){
  const a=Math.abs(pcm[i]||0);
  if(!Number.isFinite(a))continue;
  squared+=a*a;peak=Math.max(peak,a);if(a>=0.985)clipped++;count++;
 }
 const rms=Math.sqrt(squared/Math.max(1,count)),clipRatio=clipped/Math.max(1,count);
 const target=0.15;
 const candidate=target/Math.max(0.005,rms);
 const ceiling=0.93/Math.max(0.01,peak);
 const recommendedGain=Math.max(0.65,Math.min(1.5,candidate,ceiling));
 return {rms:Number(rms.toFixed(4)),peak:Number(peak.toFixed(4)),
  clipRatio:Number(clipRatio.toFixed(5)),
  silence:rms<0.008,clipping:clipRatio>0.0003,
  recommendedGain:Number(recommendedGain.toFixed(3))};
}
// Paint no more than once per requested video-frame slot. The audio clock
// determines frame times, while the actual browser may still miss frames;
// therefore this reports *draw requests*, never promises encoded fps.
function createFramePacer(fps){
 if(fps!==24&&fps!==30)throw Error('Поддерживаются только 24 или 30 FPS.');
 let lastSlot=-1,painted=0,skipped=0,lastSeconds=-1;
 return Object.freeze({
  shouldPaint(seconds){
   if(!Number.isFinite(seconds)||seconds<0)return false;
   const slot=Math.floor(seconds*fps+1e-6);
   if(slot<=lastSlot)return false;
   if(lastSlot>=0)skipped+=Math.max(0,slot-lastSlot-1);
   lastSlot=slot;lastSeconds=seconds;painted++;
   return true;
  },
  metrics(duration){
   if(!Number.isFinite(duration)||duration<=0)
    throw Error('Неверная длительность для анализа FPS.');
   const expected=Math.ceil(duration*fps);
   const effectiveFps=painted/duration;
   const unpainted=Math.max(0,expected-painted);
   return Object.freeze({
    requestedFps:fps,expectedFrames:expected,paintedFrames:painted,
    skippedSlots:Math.max(unpainted,skipped),lastSeconds,
    estimatedDrawFps:Number(effectiveFps.toFixed(2)),
    estimatedDrawRatio:Number(Math.min(1,painted/expected).toFixed(3)),
    underpowered:painted<expected*0.8
   });
  }
 });
}
// Heuristic browser-only editing assistant: suggestions are calculated from
// supplied script/voice duration, NOT generated by a remote or local LLM.
// It doesn't invent images, edit factual content or pretend to understand a film.
const DIRECTOR_STYLES=Object.freeze(['documentary','cinematic','dramatic','modern']);
function suggestDirectorPlan({sceneCount,duration,script='',style='documentary',videoCount=0}={}){
 if(!Number.isInteger(sceneCount)||sceneCount<1||sceneCount>MAX_SCENES)
  throw Error('Для авторежиссёра нужно от 1 до 30 сцен.');
 if(!Number.isFinite(duration)||duration<4||duration>MAX_SECONDS)
  throw Error('Сначала загрузи озвучку длительностью 4–65 секунд.');
 if(!DIRECTOR_STYLES.includes(style))throw Error('Неизвестный стиль видеомонтажа.');
 if(typeof script!=='string'||script.length>7500)throw Error('Неверная длина сценария.');
 const clean=script.replace(/\s+/g,' ').trim();
 const punctuation=(clean.match(/[.!?…]/g)||[]).length;
 const exclamations=(clean.match(/[!?]/g)||[]).length;
 const highEnergy=style==='modern'||(style==='dramatic'&&exclamations>0);
 const cutStyle=style==='modern'?'push':style==='cinematic'?'dissolve':'cut';
 const motion=style==='modern'?'energetic':
  style==='dramatic'?'cinematic':style==='cinematic'?'documentary':'gentle';
 const rhythm=style==='dramatic'?'dramatic':
  style==='modern'?'dynamic':'hook';
 const color=style==='documentary'?'archive':
  style==='cinematic'?'film':style==='dramatic'?'noir':'vivid';
 const introCut=sceneCount>=8?2.1:sceneCount>=4?3.2:null;
 let autoTimeline=buildSceneTimeline(sceneCount,duration,{rhythm});
 // Special: on sufficient footage, ensure the first cuts happen in the first
 // three seconds, without shortening a fixed scene or violating min duration.
 if(introCut!==null&&autoTimeline.segments[0].end>introCut){
  const fixed=Math.min(introCut,duration/(sceneCount*0.6));
  autoTimeline=buildSceneTimeline(sceneCount,duration,{
   rhythm,seconds:[fixed,...Array(sceneCount-1).fill(null)]
  });
 }
 const words=clean?clean.split(/\s+/).length:0;
 return {
  schema:'golosovaya-director-heuristic-v1',
  style,rhythm,transition:cutStyle,motion,color,
  captions:words>0?'kinetic':'classic',
  audioProfile:style==='modern'?'present':style==='dramatic'?'warm':'clear',
  suggestedWhoosh:highEnergy&&sceneCount>=3&&videoCount<=MAX_VIDEO_SCENES,
  durationSeconds:duration,scenes:sceneCount,
  cuts:autoTimeline.segments.slice(0,-1).map(x=>Number(x.end.toFixed(3))),
  seconds:autoTimeline.segments.map(x=>Number(x.length.toFixed(3))),
  scriptWords:words,
  punctuationMarks:punctuation,
  notes:'Алгоритмические монтажные подсказки, не AI-генерация и не анализ смысла сцен.'
 };
}
// Audio-aware *phrase* subtitles: rough energy-weighted reallocation of
// caption groups to active voice regions; words are never declared aligned.
// Prefer a genuine externally timed SRT for exact word timestamps.
function audioAwareCaptions(script,buffer){
 if(!buffer||!Number.isFinite(buffer.duration)||typeof buffer.getChannelData!=='function'||
  !Number.isFinite(buffer.sampleRate)||buffer.sampleRate<8000)
  throw Error('Для оценки таймингов нужна декодированная озвучка.');
 const captions=approximateCaptions(script,buffer.duration);
 if(!captions.length)return [];
 const pcm=buffer.getChannelData(0),step=Math.round(buffer.sampleRate*0.09);
 const energy=[];
 for(let start=0;start<pcm.length;start+=step){
  let sum=0,n=0;
  for(let p=start;p<Math.min(pcm.length,start+step);p+=4){
   sum+=pcm[p]*pcm[p];n++;
  }
  energy.push(Math.sqrt(sum/Math.max(1,n)));
 }
 if(!energy.some(v=>v>0.012))return captions;
 // Preserve the 0.12s start pad and align cue boundaries to nearby short
 // pauses only. Never move a boundary > 180ms or reverse cue order.
 const output=captions.map(c=>({...c}));
 for(let i=0;i<output.length-1;i++){
  const pivot=output[i].end,from=Math.max(0,Math.round((pivot-0.18)/0.09));
  const to=Math.min(energy.length-1,Math.round((pivot+0.18)/0.09));
  let best=null;
  for(let j=from;j<=to;j++){
   if(energy[j]>0.018)continue;
   const time=j*0.09,delta=Math.abs(time-pivot);
   if(!best||delta<best.delta)best={time,delta};
  }
  if(!best||best.time-output[i].start<0.2||
     output[i+1].end-best.time<0.2)continue;
  output[i].end=Number(best.time.toFixed(3));
  output[i+1].start=Number(best.time.toFixed(3));
 }
 return output;
}
// Offline perceptual preflight of a downsampled uploaded image. Metrics are
// warnings about technical risks, NOT objective artistic or semantic scores.
function analyzeFramePixels(pixels,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<8||height<8||
  width*height>65536||!pixels||pixels.length<width*height*4)
  throw Error('Не удалось проверить пиксели изображения.');
 const count=width*height,lum=new Float32Array(count);
 let sum=0,sumSq=0,dark=0,bright=0,colorR=0,colorG=0,colorB=0;
 for(let i=0;i<count;i++){
  const p=i*4,r=pixels[p],g=pixels[p+1],b=pixels[p+2];
  const y=0.2126*r+0.7152*g+0.0722*b;
  lum[i]=y;sum+=y;sumSq+=y*y;
  if(y<40)dark++;if(y>242)bright++;
  colorR+=r;colorG+=g;colorB+=b;
 }
 const mean=sum/count,contrast=Math.sqrt(Math.max(0,sumSq/count-mean*mean));
 let texture=0,n=0;
 for(let y=1;y<height-1;y++){
  for(let x=1;x<width-1;x++){
   const i=y*width+x;
   texture+=Math.abs(4*lum[i]-lum[i-1]-lum[i+1]-
    lum[i-width]-lum[i+width]);n++;
  }
 }
 const detail=texture/Math.max(1,n);
 // Difference hash uses a coarse 8x8 luminance mosaic. We additionally
 // compare mean colors before flagging duplicates to reduce false matches.
 const blocks=[];
 for(let cy=0;cy<8;cy++)for(let cx=0;cx<8;cx++){
  let total=0,seen=0;
  const x0=Math.floor(cx*width/8),x1=Math.max(x0+1,Math.floor((cx+1)*width/8));
  const y0=Math.floor(cy*height/8),y1=Math.max(y0+1,Math.floor((cy+1)*height/8));
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){total+=lum[y*width+x];seen++;}
  blocks.push(total/Math.max(1,seen));
 }
 const threshold=blocks.reduce((a,b)=>a+b,0)/blocks.length;
 let hash='';
 for(let i=0;i<64;i+=4){
  let nibble=0;
  for(let j=0;j<4;j++)nibble=(nibble<<1)|(blocks[i+j]>=threshold?1:0);
  hash+=nibble.toString(16);
 }
 const warnings=[];
 if(dark/count>=0.65)warnings.push('Слишком тёмная сцена: детали могут теряться на телефоне.');
 if(bright/count>=0.52)warnings.push('Много очень светлых участков: проверь потерю деталей.');
 if(contrast<19)warnings.push('Низкий локальный контраст: сцена может выглядеть плоской.');
 if(detail<12&&contrast>=19)warnings.push('Мало мелких деталей: проверь резкость и размытие.');
 return {
  brightness:Number(mean.toFixed(1)),contrast:Number(contrast.toFixed(1)),
  detail:Number(detail.toFixed(1)),darkFraction:Number((dark/count).toFixed(3)),
  brightFraction:Number((bright/count).toFixed(3)),
  meanColor:[colorR/count,colorG/count,colorB/count].map(x=>Number(x.toFixed(1))),
  hash,warnings
 };
}
function framesLookDuplicated(a,b){
 if(!a||!b||!(/^[0-9a-f]{16}$/).test(a.hash||'')||
  !(/^[0-9a-f]{16}$/).test(b.hash||''))
  return false;
 let distance=0;
 for(let i=0;i<16;i++){
  let diff=parseInt(a.hash[i],16)^parseInt(b.hash[i],16);
  while(diff){distance+=diff&1;diff>>=1;}
 }
 if(distance>3)return false;
 if(Math.abs(Number(a.brightness)-Number(b.brightness))>16)return false;
 if(Math.abs(Number(a.contrast)-Number(b.contrast))>18)return false;
 return a.meanColor.every((x,i)=>Math.abs(x-b.meanColor[i])<=24);
}
function videoQualityChecklist({sceneCount,duration,fps,width,drawFps=null,hasSubtitles=false,
 hasMusic=false,videoCount=0}={}){
 const notes=[],warnings=[];
 if(!Number.isFinite(sceneCount)||sceneCount<1||sceneCount>MAX_SCENES||
  !Number.isFinite(duration)||duration<4||duration>MAX_SECONDS)
  throw Error('Не хватает корректных параметров ролика.');
 if(![24,30].includes(fps)||![540,720,1080].includes(width))
  throw Error('Неизвестный режим качества.');
 if(sceneCount<Math.min(8,Math.floor(duration/3)))
  warnings.push('Мало сцен для динамичного ролика: начало может выглядеть статично.');
 if(!hasSubtitles)notes.push('Субтитры не добавлены. Для вертикального видео это может снизить удержание.');
 if(!hasMusic)notes.push('Фоновая музыка отсутствует, но это допустимо для спокойного рассказа.');
 if(videoCount===0)notes.push('Все сцены статичны: настоящий 3D-эффект и движение людей недоступны.');
 if(drawFps!==null){
  if(!Number.isFinite(drawFps)||drawFps<0)throw Error('Некорректная измеренная частота кадров.');
  if(drawFps<fps*0.83)warnings.push('Запись пропускала кадры. Проверь плавность и снизь разрешение.');
 }
 if(width===1080)notes.push('1080p требует мощного устройства. Проверь итоговый файл на телефоне.');
 return {passed:warnings.length===0,warnings,notes,level:'technical-only',
  aestheticVerified:false,wordAlignmentVerified:false};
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
 if(!arr.length||arr.length>MAX_SCENES)throw Error('Выбери от 1 до 30 сцен.');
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
 if(videoCount>MAX_VIDEO_SCENES)throw Error('Допускается не более 8 видеосцен.');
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
 MAX_SECONDS,MAX_SCENES,MAX_VIDEO_SCENES,MIMES,chooseMime,extension,sniffContainer,mp4CodecSummary,planImages,
 buildSceneTimeline,planSceneTimeline,cameraMotion,createFramePacer,
 focalCrop,transitionAt,hookState,analyzeVoiceSignal,
 suggestDirectorPlan,audioAwareCaptions,videoQualityChecklist,
 analyzeFramePixels,framesLookDuplicated,
 parseSrt,approximateCaptions,captionAt,captionState,safeFiles,isVideoAsset,wrapWords,musicDuckingEnvelope,smoothMotion
});
})(typeof window==='object'?window:globalThis);
