// Free Studio: browser-only portrait video montage. Input files stay on the
// current device. No credential, upload endpoint, AI provider or GPU service.
(function(){
'use strict';
const core=window.__studioFreeBrowserCore;
const $=id=>document.getElementById(id);
if(!core){$('status').textContent='Не загружен локальный модуль монтажа.';return;}
const canvas=$('canvas'),ctx=canvas.getContext('2d',{alpha:false});
let recording=false,cancelled=false,recorder=null,audio=null,voiceSource=null,
 musicSource=null,raf=0,images=[],wakeLock=null,outputURL=null,outputBlob=null,
 outputMime='',outputReady=false,frameStats=null,stopTimer=null,stream=null,selectedFiles=[],previewUrls=[],wasHidden=false,
 sceneSeconds=new WeakMap(),depthFiles=new WeakMap(),shotOptions=new WeakMap(),sceneTransitions=[],activeTimeline=null,fxNodes=[],activeLook='archive',preview=null,previewLoading=false,previewRaf=0,previewGeneration=0,voiceAnalysis=null,sceneAudit=new WeakMap(),auditBusy=false;
const note=text=>{$('status').textContent=String(text||'').slice(0,650);};
const capNumber=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||min));
const setBusy=busy=>{
 recording=busy;$('render').disabled=busy;$('stop').disabled=!busy;
 $('check').disabled=busy;$('convert').disabled=busy;
 for(const id of ['images','voice','music','srt','script-text','quality','fps',
   'rhythm','motion','transition','caption-style','duck','music-volume',
   'grade','audio-profile','sfx','audio-aware','auto-direct','auto-render','director-style',
   'hook-text','preview-build','audit-scenes','auto-mp4']){
  $(id).disabled=busy;
 }
};
function releaseImages(){
 for(const item of images){
  if(item.kind==='video'){
   try{item.video.pause();item.video.removeAttribute('src');item.video.load();}catch{}
   URL.revokeObjectURL(item.url);
  }else {item.bitmap?.close?.();item.foreground?.close?.();}
 }
 images=[];
}
function clearOutput(){
 if(outputURL){URL.revokeObjectURL(outputURL);outputURL=null;}
 outputBlob=null;outputMime='';outputReady=false;frameStats=null;
 $('frame-health').textContent='Оценка плавности начнётся после записи. Итоговый кодек проверяется отдельно.';
 $('output-section').hidden=true;
 $('output-preview').removeAttribute('src');$('output-preview').load();
 $('progress').value=0;
 $('quality-report').textContent='Контроль качества появится после рендера.';
}
function detect(){
 const report=[];
 const ok=(name,supported)=>report.push({name,yes:Boolean(supported)});
 ok('Canvas / кадры',!!ctx&&typeof canvas.captureStream==='function');
 ok('Web Audio / звук',Boolean(window.AudioContext||window.webkitAudioContext));
 ok('MediaRecorder / сохранение видео',typeof window.MediaRecorder==='function');
 const mime=window.MediaRecorder?core.chooseMime(type=>MediaRecorder.isTypeSupported(type)):null;
 ok('Видео с поддерживаемым кодеком',Boolean(mime)||typeof window.MediaRecorder==='function');
 ok('Скачивание файла',typeof Blob==='function'&&typeof URL.createObjectURL==='function');
 const ul=$('device-list');ul.replaceChildren();
 for(const item of report){
  const li=document.createElement('li');li.textContent=(item.yes?'✓ ':'✕ ')+item.name;ul.append(li);
 }
 const mp4=mime&&core.extension(mime)==='mp4';
 const extra=document.createElement('li');
 extra.textContent=mp4?'Предполагаемый контейнер MP4; кодеки проверяются после записи':
  mime?'Основной вывод: WebM; MP4-конвертация доступна отдельно и экспериментальна.':
  'Кодек определится во время записи. При ошибке попробуй другой браузер.';
 ul.append(extra);
 return {supported:report.every(x=>x.yes),mime};
}
function drawMedia(item,index,progress,opacity=1){
 const w=canvas.width,h=canvas.height;
 const bitmap=item.kind==='video'?item.video:item.bitmap;
 if(item.kind==='video'&&(item.failed||bitmap.readyState<2)){
  item.missed=(item.missed||0)+1;
  if(item.failed||item.missed>30)
   throw Error('Видеосцена '+(index+1)+' не декодировалась. Попробуй MP4 H.264.');
  const previous=images[index-1];
  if(previous?.kind==='image')return drawMedia(previous,index-1,1,opacity);
  return;
 }
 if(item.kind==='video')item.missed=0;
 const sourceW=item.width,sourceH=item.height,ratio=w/h;
 let cropW=sourceW,cropH=sourceH;
 if(sourceW/sourceH>ratio)cropW=sourceH*ratio;
 else cropH=sourceW/ratio;
 const camera=core.cameraMotion(index,progress,$('motion').value,item.kind==='video');
 const crop=core.focalCrop(sourceW,sourceH,w,h,camera,item.focus||{x:50,y:50});
 const x=crop.sx,y=crop.sy;
 cropW=crop.sw;cropH=crop.sh;
 ctx.save();ctx.globalAlpha=opacity;
 // Skip per-frame CSS filtering: it is costly at 720×1280 and lowers mobile FPS.
 ctx.drawImage(bitmap,Math.max(0,x),Math.max(0,y),
  Math.min(cropW,sourceW),Math.min(cropH,sourceH),0,0,w,h);
 if(item.kind==='image'&&item.foreground){
  // True two-layer composite from a user-provided transparent foreground.
  // No claim that the editor automatically generated a depth mask.
  const foreground=item.foreground;
  const float=(core.smoothMotion(progress)-0.5)*0.026;
  const sw=cropW/sourceW*foreground.width,sh=cropH/sourceH*foreground.height;
  const sx=Math.max(0,Math.min(foreground.width-sw,
   x/sourceW*foreground.width+foreground.width*float));
  const sy=Math.max(0,Math.min(foreground.height-sh,
   y/sourceH*foreground.height-foreground.height*float*0.35));
  ctx.drawImage(foreground,sx,sy,Math.min(sw,foreground.width),
   Math.min(sh,foreground.height),0,0,w,h);
 }
 ctx.restore();
}
// Low-overhead color and film looks are composited on the Canvas and
// never mutate the user's source files. Grain is generated once.
let grainTile=null;
function drawColorLook(){
 const grade=activeLook;
 if(grade==='natural')return;
 const tint={
  archive:['#9e8351',0.16],film:['#d8a971',0.095],
  noir:['#526c88',0.16],vivid:['#ffb95d',0.075]
 }[grade];
 if(!tint)return;
 const w=canvas.width,h=canvas.height;
 ctx.save();
 ctx.globalCompositeOperation='soft-light';
 ctx.globalAlpha=tint[1];ctx.fillStyle=tint[0];ctx.fillRect(0,0,w,h);
 ctx.globalCompositeOperation='source-over';
 if((grade==='archive'||grade==='film')&&w<=720){
  if(!grainTile){
   grainTile=document.createElement('canvas');
   grainTile.width=grainTile.height=64;
   const g=grainTile.getContext('2d');
   const pic=g.createImageData(64,64);
   for(let i=0;i<pic.data.length;i+=4){
    const value=((i*1103515245+12345)>>>12)&255;
    pic.data[i]=pic.data[i+1]=pic.data[i+2]=value;
    pic.data[i+3]=42;
   }
   g.putImageData(pic,0,0);
  }
  ctx.globalAlpha=grade==='archive'?0.14:0.07;
  ctx.fillStyle=ctx.createPattern(grainTile,'repeat');
  ctx.fillRect(0,0,w,h);
 }
 ctx.restore();
}
// Prepare typography once per text/resolution, then move a small bitmap
// at video frame rate. Avoid expensive fillText and wrapWords 30x/sec in 1080p.
let hookLayerCache=null;
function drawHookTitle(at){
 const entry=core.hookState($('hook-text').value,at);
 if(!entry)return;
 const w=canvas.width,h=canvas.height,font=Math.round(w*0.052);
 const key=w+'x'+h+'|'+entry.text;
 if(!hookLayerCache||hookLayerCache.key!==key){
  const measureCanvas=document.createElement('canvas');
  const m=measureCanvas.getContext('2d',{alpha:true});
  m.font='900 '+font+'px system-ui, sans-serif';
  const maxWidth=w*0.83;
  const lines=core.wrapWords(entry.text,text=>m.measureText(text).width,maxWidth,3);
  if(!lines.length)return;
  const lh=font*1.22,boxHeight=Math.ceil(lines.length*lh+font*1.25);
  const layer=document.createElement('canvas');
  layer.width=Math.ceil(w*0.91);layer.height=boxHeight;
  const g=layer.getContext('2d',{alpha:true});
  g.fillStyle='rgba(2,13,8,0.78)';
  if(typeof g.roundRect==='function'){
   g.beginPath();g.roundRect(0,0,layer.width,boxHeight,font*.3);g.fill();
  }else g.fillRect(0,0,layer.width,boxHeight);
  g.fillStyle='#e2ff9b';g.fillRect(0,0,Math.min(7,w*.009),boxHeight);
  g.textBaseline='middle';g.textAlign='center';
  g.font='900 '+font+'px system-ui, sans-serif';
  g.fillStyle='#f9ffef';
  lines.forEach((line,i)=>g.fillText(line,layer.width/2,
   boxHeight/2+(i-(lines.length-1)/2)*lh,maxWidth));
  hookLayerCache={key,layer};
 }
 const layer=hookLayerCache.layer;
 ctx.save();
 ctx.globalAlpha=entry.opacity;
 ctx.translate(w/2,h*.34);ctx.scale(entry.scale,entry.scale);
 ctx.drawImage(layer,-layer.width/2,-layer.height/2);
 ctx.restore();
}
let gradientCache=null;
function gradient(){
 const h=canvas.height,w=canvas.width;
 if(!gradientCache||gradientCache.w!==w||gradientCache.h!==h){
  const bottom=ctx.createLinearGradient(0,h*0.55,0,h);
  bottom.addColorStop(0,'rgba(0,0,0,0)');
  bottom.addColorStop(1,'rgba(0,0,0,0.43)');
  const top=ctx.createLinearGradient(0,0,0,h*0.25);
  top.addColorStop(0,'rgba(0,0,0,0.2)');
  top.addColorStop(1,'rgba(0,0,0,0)');
  gradientCache={w,h,bottom,top};
 }
 ctx.fillStyle=gradientCache.bottom;ctx.fillRect(0,h*0.55,w,h*0.45);
 ctx.fillStyle=gradientCache.top;ctx.fillRect(0,0,w,h*0.25);
}
// Keep a small LRU-like cache of translucent subtitle panels. Text shaping,
// word wrapping and shadow painting are far heavier than one transparent blit.
const captionLayers=new Map();
function captions(cue){
 if(!cue?.text)return;
 const w=canvas.width,h=canvas.height;
 const clean=String(cue.text).replace(/\s+/g,' ').trim();
 const kinetic=$('caption-style').value==='kinetic';
 const key=w+'|'+h+'|'+(kinetic?'k':'c')+'|'+cue.wordIndex+'|'+clean;
 let layer=captionLayers.get(key);
 const top=Math.floor(h*0.52);
 if(!layer){
  layer=document.createElement('canvas');
  layer.width=w;layer.height=Math.ceil(h*0.40);
  const target=layer.getContext('2d',{alpha:true});
  if(!target)throw Error('Не удалось подготовить слой субтитров.');
  target.textAlign='center';target.textBaseline='middle';
  let font=Math.round(w*0.052),lines=[];
  for(;font>=Math.round(w*0.034);font-=2){
   target.font='750 '+font+'px system-ui, sans-serif';
   lines=core.wrapWords(clean,t=>target.measureText(t).width,w*0.81,4);
   if(lines.join(' ')===clean)break;
  }
  if(lines.join(' ')!==clean){
   lines=lines.slice(0,4);
   if(lines.length)lines[lines.length-1]=lines[lines.length-1].slice(0,-1)+'…';
  }
  if(lines.length){
   const space=font*1.27,blockH=lines.length*space+font*0.68;
   const y=h*0.72-blockH/2-top;
   target.fillStyle='rgba(0,0,0,0.66)';
   if(typeof target.roundRect==='function'){
    target.beginPath();target.roundRect(w*0.056,y,w*0.888,blockH,Math.round(font*0.36));target.fill();
   }else target.fillRect(w*0.056,y,w*0.888,blockH);
   target.shadowColor='rgba(0,0,0,0.62)';target.shadowBlur=font*0.2;
   let lineY=y+font*0.65,wordIndex=0;
   const spaceWidth=target.measureText(' ').width;
   for(const line of lines){
    if(!kinetic){
     target.fillStyle='#ffffff';target.textAlign='center';
     target.fillText(line,w/2,lineY,w*0.82);
    }else{
     const parts=line.split(/\s+/),lineWidth=target.measureText(line).width;
     let x=w/2-lineWidth/2;
     target.textAlign='left';
     for(const word of parts){
      target.fillStyle=wordIndex===cue.wordIndex?'#d5ff91':'#ffffff';
      target.fillText(word,x,lineY);
      x+=target.measureText(word).width+spaceWidth;
      wordIndex++;
     }
    }
    lineY+=space;
   }
  }
  captionLayers.set(key,layer);
  if(captionLayers.size>8)captionLayers.delete(captionLayers.keys().next().value);
 }
 ctx.drawImage(layer,0,top);
}
// Each video clip stays muted: voice and music are mixed through WebAudio.
// Only the current and dissolving next clip play, limiting CPU and RAM usage.
function syncVideoPlayback(plan,allowPreRoll=true){
 const needed=new Set([plan.index]);
 if(allowPreRoll&&plan.fade>0&&plan.next!==plan.index)needed.add(plan.next);
 for(const [i,item] of images.entries()){
  if(item.kind!=='video')continue;
  if(needed.has(i)&&!item.active){
   item.active=true;
   // The clip starts at zero after loadeddata; assigning currentTime here
   // can temporarily discard the decoded first frame in Chromium/Android.
   item.video.play().catch(()=>{item.failed=true;});
  }else if(!needed.has(i)&&item.active){
   item.video.pause();item.active=false;
  }
 }
}
function renderFrame(at,timeline,cues,{activate=true}={}){
 ctx.fillStyle='#0a120f';ctx.fillRect(0,0,canvas.width,canvas.height);
 if(!images.length)return;
 const plan=core.planSceneTimeline(timeline,Math.min(at,timeline.duration));
 const transition=core.transitionAt(plan.index,$('transition').value,sceneTransitions);
 if(activate)syncVideoPlayback(plan,transition!=='cut');
 if(plan.fade>0&&plan.next!==plan.index&&transition==='push'){
  const shift=core.smoothMotion(plan.fade)*canvas.width;
  ctx.save();ctx.translate(-shift,0);
  drawMedia(images[plan.index],plan.index,plan.progress);
  ctx.restore();
  ctx.save();ctx.translate(canvas.width-shift,0);
  drawMedia(images[plan.next],plan.next,0);
  ctx.restore();
 }else{
  drawMedia(images[plan.index],plan.index,plan.progress);
  if(transition==='dissolve'&&plan.fade>0&&plan.next!==plan.index)
   drawMedia(images[plan.next],plan.next,0,core.smoothMotion(plan.fade));
 }
 drawColorLook();gradient();drawHookTitle(at);captions(core.captionState(cues,at));
}
// Explicit scene order matters on phones where media picker order can change.
function clearScenePreviews(){
 for(const url of previewUrls)URL.revokeObjectURL(url);
 previewUrls=[];
}
// User-approved image preflight runs strictly on the current device.
// No image analysis server, upload or paid API is used.
function auditSnapshot(){
 const entries=selectedFiles.map((file,i)=>({
  file,index:i+1,result:sceneAudit.get(file)||null
 }));
 const duplicates=[];
 for(let i=0;i<entries.length;i++){
  const item=entries[i];
  if(!item.result||item.result.type!=='image')continue;
  for(let j=0;j<i;j++){
   const prev=entries[j];
   if(prev.result?.type==='image'&&core.framesLookDuplicated(item.result,prev.result)){
    duplicates.push({first:prev.index,second:item.index,file:item.file});
    break;
   }
  }
 }
 return {entries,duplicates};
}
function showAuditResults(){
 const {entries,duplicates}=auditSnapshot();
 const filled=entries.filter(e=>Boolean(e.result));
 const warned=filled.filter(e=>e.result?.warnings?.length>0);
 const selectedNames=new Map(duplicates.map(x=>[x.file,x.first]));
 const target=$('audit-results');target.replaceChildren();
 $('audit-clear').hidden=filled.length===0;
 if(!filled.length){
  $('audit-report').textContent='Проверка ещё не запускалась.';
  return;
 }
 $('audit-report').textContent='Проверено '+filled.length+' из '+entries.length+
  ' сцен · замечания у '+warned.length+
  (duplicates.length?' · похожих кадров '+duplicates.length:'')+
  '. Это технические подсказки, не оценка художественного уровня.';
 for(const e of entries){
  if(!e.result)continue;
  const issues=[...(e.result.warnings||[])];
  if(selectedNames.has(e.file))
   issues.push('Визуально напоминает сцену №'+selectedNames.get(e.file)+
    ': проверь, нужна ли повторная склейка.');
  if(!issues.length)continue;
  const item=document.createElement('div');
  item.className='audit-entry warn';
  const label=document.createElement('strong');
  label.textContent='Сцена '+e.index+': '+e.file.name.slice(0,60);
  item.append(label);
  for(const issue of issues){
   const p=document.createElement('p');p.textContent=issue;item.append(p);
  }
  target.append(item);
 }
 if(!target.children.length){
  const item=document.createElement('div');item.className='audit-entry ok';
  item.textContent='Явных технических предупреждений не обнаружено. '+
   'Проверь кадрирование, факты и права на материалы самостоятельно.';
  target.append(item);
 }
}
async function inspectImageLocally(file,context){
 const thumb=await createImageBitmap(file,{resizeWidth:96,resizeHeight:96,resizeQuality:'medium'});
 try{
  context.clearRect(0,0,96,96);
  context.drawImage(thumb,0,0,96,96);
  const pixels=context.getImageData(0,0,96,96);
  return {type:'image',...core.analyzeFramePixels(pixels.data,96,96)};
 }finally{thumb.close();}
}
async function auditScenes(){
 if(recording||auditBusy||previewLoading)return;
 const files=selectedFiles.slice();
 if(!files.length){$('audit-report').textContent='Сначала выбери сцены.';return;}
 auditBusy=true;$('audit-scenes').disabled=true;
 const panel=$('audit-results');panel.replaceChildren();
 const canvasSample=document.createElement('canvas');
 canvasSample.width=canvasSample.height=96;
 const context=canvasSample.getContext('2d',{willReadFrequently:true});
 try{
  for(let i=0;i<files.length;i++){
   if(recording||files.length!==selectedFiles.length||
    files.some((file,j)=>file!==selectedFiles[j]))
    throw Error('Порядок исходников изменился во время проверки.');
   const file=files[i];
   $('audit-report').textContent='Проверяем исходники локально: '+(i+1)+' / '+files.length;
   try{
    const result=core.isVideoAsset(file)?
     {type:'video',warnings:[]}:
     await inspectImageLocally(file,context);
    sceneAudit.set(file,result);
   }catch(error){
    sceneAudit.set(file,{type:'unavailable',warnings:[
     'Этот файл не удалось проанализировать: '+String(error.message||error).slice(0,80)+
     '. Проверь вручную в предпросмотре.'
    ]});
   }
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  showAuditResults();
  showSceneOrder();
 }catch(error){
  $('audit-report').textContent='Проверка остановлена: '+String(error.message||error);
 }finally{
  auditBusy=false;$('audit-scenes').disabled=recording;
 }
}
function showSceneOrder(){
 const target=$('image-order');target.replaceChildren();
 clearScenePreviews();
 selectedFiles.forEach((file,i)=>{
  const row=document.createElement('div');row.className='scene-item';
  const movie=core.isVideoAsset(file);
  const img=document.createElement(movie?'video':'img');
  const url=URL.createObjectURL(file);previewUrls.push(url);
  if(movie){img.muted=true;img.playsInline=true;img.preload='metadata';}
  img.src=url;img.setAttribute('aria-label','Сцена '+(i+1));
  const title=document.createElement('span');
  title.textContent=(i+1)+'. '+(movie?'▶ ВИДЕО · ':'ФОТО · ')+file.name.slice(0,80);
  const durationLabel=document.createElement('label');
  durationLabel.className='scene-time';durationLabel.textContent='Сек.';
  const durationInput=document.createElement('input');
  durationInput.type='number';durationInput.min='0.35';durationInput.max='65';
  durationInput.step='0.05';durationInput.placeholder='авто';durationInput.inputMode='decimal';
  durationInput.disabled=recording;
  durationInput.setAttribute('aria-label','Длительность сцены '+(i+1)+' в секундах');
  durationInput.value=sceneSeconds.get(file)||'';
  durationInput.addEventListener('input',()=>{
   const v=durationInput.value.trim();
   if(v)sceneSeconds.set(file,v);else sceneSeconds.delete(file);
   if(preview)stopPreview({notify:true});
   $('timeline-summary').textContent='Секунды изменены. Studio проверит их сумму по озвучке при запуске.';
  });
  durationLabel.append(durationInput);
  const options=shotOptions.get(file)||{x:50,y:50,transition:'auto'};
  if(!shotOptions.has(file))shotOptions.set(file,options);
  const details=document.createElement('details');details.className='shot-controls';
  const summary=document.createElement('summary');summary.textContent='🎯 Композиция / переход';
  details.append(summary);
  for(const [coord,title] of [['x','Объект по X'],['y','Объект по Y']]){
   const label=document.createElement('label');label.textContent=title;
   const slider=document.createElement('input');slider.type='range';slider.min='0';
   slider.max='100';slider.step='5';slider.value=String(options[coord]);
   slider.disabled=recording;
   slider.setAttribute('aria-label',title+' для сцены '+(i+1));
   slider.addEventListener('input',()=>{
    options[coord]=Number(slider.value);
    if(preview)updatePreviewFrame();
   });
   label.append(slider);details.append(label);
  }
  const transitionLabel=document.createElement('label');
  transitionLabel.textContent='После сцены';
  const transitionSelect=document.createElement('select');
  for(const [value,name] of [['auto','По умолчанию'],['cut','Резкая склейка'],
   ['dissolve','Растворение'],['push','Динамический сдвиг']]){
   const option=document.createElement('option');option.value=value;option.textContent=name;
   transitionSelect.append(option);
  }
  transitionSelect.value=options.transition;transitionSelect.disabled=recording;
  transitionSelect.setAttribute('aria-label','Переход после сцены '+(i+1));
  transitionSelect.addEventListener('change',()=>{options.transition=transitionSelect.value;
   if(preview)updatePreviewFrame();
  });
  transitionLabel.append(transitionSelect);details.append(transitionLabel);
  const depthLabel=document.createElement('label');
  depthLabel.className='depth-layer';
  depthLabel.textContent='2.5D PNG-слой';
  const depthInput=document.createElement('input');
  depthInput.type='file';depthInput.accept='image/png,.png';
  depthInput.disabled=recording||movie;
  depthInput.setAttribute('aria-label','Прозрачный передний план сцены '+(i+1));
  depthInput.title='Передний PNG с прозрачностью. Для правильного параллакса фон должен быть очищен от объекта.';
  depthInput.addEventListener('change',()=>{
   const mask=depthInput.files?.[0];
   if(!mask){depthFiles.delete(file);return;}
   if(mask.type!=='image/png'||mask.size>6*1024*1024){
    depthInput.value='';depthFiles.delete(file);
    note('Передний план должен быть прозрачным PNG до 6 МБ.');return;
   }
   depthFiles.set(file,mask);
   if(preview)stopPreview({notify:true});
   $('director-summary').textContent='Подключён PNG-передний план для сцены '+(i+1)+'. Проверяй визуальное совмещение.';
  });
  depthLabel.append(depthInput);
  if(!movie&&depthFiles.has(file)){
   const saved=document.createElement('small');
   saved.textContent='✓ Передний план сохранён';depthLabel.append(saved);
  }
  const up=document.createElement('button'),down=document.createElement('button');
  up.type=down.type='button';up.className=down.className='secondary';
  up.textContent='↑';down.textContent='↓';
  up.disabled=recording||i===0;
  down.disabled=recording||i===selectedFiles.length-1;
  up.setAttribute('aria-label','Сдвинуть сцену '+(i+1)+' вверх');
  down.setAttribute('aria-label','Сдвинуть сцену '+(i+1)+' вниз');
  up.addEventListener('click',()=>{if(recording)return;
   if(preview)stopPreview({notify:true});
   [selectedFiles[i-1],selectedFiles[i]]=[selectedFiles[i],selectedFiles[i-1]];
   showSceneOrder();
  });
  down.addEventListener('click',()=>{if(recording)return;
   if(preview)stopPreview({notify:true});
   [selectedFiles[i],selectedFiles[i+1]]=[selectedFiles[i+1],selectedFiles[i]];
   showSceneOrder();
  });
  const result=sceneAudit.get(file);
  const auditFlag=document.createElement('span');
  auditFlag.className='scene-audit-flag';
  if(result?.warnings?.length){
   auditFlag.textContent='⚠ '+result.warnings.length+' техн. замеч.';
  }else if(result){
   auditFlag.textContent=result.type==='video'?'Видеофрагмент — проверь движение':
    '✓ Автоаудит: без явных замечаний';
  }else auditFlag.textContent='';
  row.append(img,title,durationLabel,depthLabel,details,up,down,auditFlag);
  target.append(row);
 });
 showAuditResults();
}
function mediaRecorderFor(stream,quality){
 const bitrate=quality===1080?9500000:quality===720?5200000:3200000;
 const candidates=core.MIMES.filter(type=>{
  try{return MediaRecorder.isTypeSupported(type);}catch{return false;}
 });
 for(const type of candidates){
  try{return new MediaRecorder(stream,{
   mimeType:type,videoBitsPerSecond:bitrate,audioBitsPerSecond:128000
  });}catch{/* Advertised MIME can still fail with actual audio+canvas. */}
 }
 try{return new MediaRecorder(stream,{
  videoBitsPerSecond:bitrate,audioBitsPerSecond:128000
 });}catch{
  throw Error('Браузер не смог запустить видеозапись со звуком ни с одним кодеком.');
 }
}
async function bitmapOf(file,quality=540){
 // Decode one at a time and ask browser to downsample before allocation.
 try{
  return await createImageBitmap(file,{resizeWidth:quality===1080?1200:quality===720?900:680,resizeQuality:'high'});
 }catch{
  return await createImageBitmap(file);
 }
}
async function videoSceneOf(file){
 const video=document.createElement('video'),url=URL.createObjectURL(file);
 video.src=url;video.muted=true;video.defaultMuted=true;video.volume=0;
 video.loop=true;video.playsInline=true;video.preload='auto';
 try{
  await new Promise((resolve,reject)=>{
   if(video.readyState>=2)return resolve();
   let timer=null;
   const cleanup=()=>{
    clearTimeout(timer);
    video.removeEventListener('loadeddata',ready);
    video.removeEventListener('error',fail);
   };
   const ready=()=>{cleanup();resolve();};
   const fail=()=>{cleanup();reject(Error('Браузер не декодирует '+file.name));};
   video.addEventListener('loadeddata',ready,{once:true});
   video.addEventListener('error',fail,{once:true});
   timer=setTimeout(()=>{cleanup();reject(Error('Видеосцена '+file.name+' не загрузилась за 20 секунд.'));},20000);
   video.load();
  });
  if(!video.videoWidth||!video.videoHeight||!Number.isFinite(video.duration)||video.duration<0.25)
   throw Error('Некорректный видеофайл: '+file.name);
  return {kind:'video',video,url,width:video.videoWidth,height:video.videoHeight,
   duration:video.duration,active:false,failed:false};
 }catch(error){
  video.pause();video.removeAttribute('src');video.load();
  URL.revokeObjectURL(url);throw error;
 }
}
function scheduleWhooshes(context,dest,timeline,startAt){
 const cuts=timeline.segments.slice(0,-1);
 if(!cuts.length)return;
 const rate=context.sampleRate,samples=Math.round(rate*0.21);
 const buffer=context.createBuffer(1,samples,rate),pcm=buffer.getChannelData(0);
 let seed=123456789;
 for(let i=0;i<samples;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const envelope=Math.sin(Math.PI*i/Math.max(1,samples-1));
  pcm[i]=((seed>>>0)/2147483648-1)*envelope;
 }
 cuts.forEach((segment,i)=>{
  if(i%2===1)return;
  const source=context.createBufferSource();source.buffer=buffer;
  const filter=context.createBiquadFilter();filter.type='bandpass';filter.Q.value=0.7;
  filter.frequency.value=900+(i%4)*180;
  const gain=context.createGain(),when=startAt+Math.max(0,segment.end-0.11);
  gain.gain.setValueAtTime(0.0001,when);
  gain.gain.linearRampToValueAtTime(0.018,when+0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001,when+0.21);
  source.connect(filter).connect(gain).connect(dest);
  source.start(when);source.stop(when+0.22);
  fxNodes.push(source);
 });
}
async function decoded(file,context){
 try{
  return await context.decodeAudioData(await file.arrayBuffer());
 }catch{
  throw Error('Не получается прочитать '+file.name+'. Используй WAV или MP3.');
 }
}
async function takeWakeLock(){
 if(!navigator.wakeLock?.request)return null;
 try{return await navigator.wakeLock.request('screen');}catch{return null;}
}
function disposeAudio(){
 if(raf)cancelAnimationFrame(raf);raf=0;
 if(stopTimer)clearTimeout(stopTimer);stopTimer=null;
 try{voiceSource?.stop();}catch{}
 try{musicSource?.stop();}catch{}
 for(const node of fxNodes)try{node.stop();}catch{}
 fxNodes=[];voiceSource=null;musicSource=null;
 try{recorder?.stream?.getTracks().forEach(track=>track.stop());}catch{}
 stream?.getTracks().forEach(track=>track.stop());stream=null;
 recorder=null;
 audio?.close?.().catch(()=>{});audio=null;
 wakeLock?.release?.().catch(()=>{});wakeLock=null;
 captionLayers.clear();releaseImages();activeTimeline=null;sceneTransitions=[];setBusy(false);
 if(selectedFiles.length)showSceneOrder();
}
// Storyboard uses exactly the final renderFrame(), transitions and focal
// cropping. Audio comes from the user's own local object URL, not an API.
function stopPreview({notify=false}={}){
 previewGeneration++;
 const player=$('storyboard-audio');
 if(previewRaf)cancelAnimationFrame(previewRaf);
 previewRaf=0;player.pause();
 if(preview?.voiceUrl)URL.revokeObjectURL(preview.voiceUrl);
 if((preview&&images===preview.assets)||previewLoading)releaseImages();
 preview=null;sceneTransitions=[];
 player.removeAttribute('src');player.load();player.hidden=true;
 $('storyboard-scrub').disabled=true;$('storyboard-scrub').value=0;
 $('storyboard-timestamp').textContent='0:00 / 0:00';
 $('preview-clear').hidden=true;
 const mirror=$('storyboard-mirror');
 const mirrorCtx=mirror.getContext('2d',{alpha:false});
 mirrorCtx.fillStyle='#08170e';mirrorCtx.fillRect(0,0,mirror.width,mirror.height);
 if(notify)$('preview-status').textContent='Предпросмотр очищен. Исходные файлы сохранены.';
}
function previewTimeText(seconds){
 const time=Math.max(0,Math.floor(Number(seconds)||0));
 return Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
}
function updatePreviewFrame({playing=false,seek=true}={}){
 if(!preview||recording)return;
 const player=$('storyboard-audio');
 const t=Math.min(preview.timeline.duration,Math.max(0,
  Number(player.currentTime)||0));
 const plan=core.planSceneTimeline(preview.timeline,t);
 if(seek&&!playing){
  for(const item of images)if(item.kind==='video'){item.video.pause();item.active=false;}
  for(const index of [plan.index,...(plan.fade>0?[plan.next]:[])]){
   const item=images[index],seg=preview.timeline.segments[index];
   if(!item||item.kind!=='video')continue;
   const desired=Math.max(0,Math.min(item.duration-0.03,
    (t-seg.start+item.duration)%item.duration));
   if(Math.abs(item.video.currentTime-desired)>0.12){
    item.video.addEventListener('seeked',()=>{
     if(preview&&player.paused)updatePreviewFrame({seek:false});
    },{once:true});
    try{item.video.currentTime=desired;}catch{}
   }
  }
 }
 activeLook=$('grade').value;
 sceneTransitions=preview.files.map(f=>(shotOptions.get(f)||{}).transition||'auto');
 renderFrame(t,preview.timeline,preview.cues,{activate:playing});
 const mirror=$('storyboard-mirror');
 const m=mirror.getContext('2d',{alpha:false});
 m.drawImage(canvas,0,0,mirror.width,mirror.height);
 $('storyboard-scrub').value=String(Math.min(Number($('storyboard-scrub').max),
  Math.floor(t*1000)));
 $('storyboard-timestamp').textContent=previewTimeText(t)+' / '+
  previewTimeText(preview.timeline.duration);
}
function previewPlaybackLoop(){
 if(!preview||recording||$('storyboard-audio').paused){previewRaf=0;return;}
 try{updatePreviewFrame({playing:true,seek:false});}catch(e){
  $('storyboard-audio').pause();
  $('preview-status').textContent='Ошибка предпросмотра: '+String(e.message||e);
  return;
 }
 previewRaf=requestAnimationFrame(previewPlaybackLoop);
}
async function buildPreview(){
 if(recording||previewLoading)return;
 const files=selectedFiles.slice(),voice=$('voice').files?.[0],srt=$('srt').files?.[0];
 try{core.safeFiles(files,{audio:voice});}
 catch(e){$('preview-status').textContent=e.message;return;}
 stopPreview();previewLoading=true;
 const generation=previewGeneration;
 $('preview-build').disabled=true;
 let reading=null,objectURL=null;
 try{
  reading=new (window.AudioContext||window.webkitAudioContext)();
  const buffer=await decoded(voice,reading),duration=buffer.duration;
  if(generation!==previewGeneration)throw Error('Исходники изменились.');
  core.safeFiles(files,{audio:voice,seconds:duration});
  const timeline=core.buildSceneTimeline(files.length,duration,{
   rhythm:$('rhythm').value,seconds:files.map(f=>sceneSeconds.get(f)||null)
  });
  const script=$('script-text').value.trim();
  const cues=srt?core.parseSrt(await srt.text()):
   script?($('audio-aware').checked?core.audioAwareCaptions(script,buffer):
    core.approximateCaptions(script,duration)):[];
  const analysis=core.analyzeVoiceSignal(buffer);
  canvas.width=540;canvas.height=960;
  activeLook=$('grade').value;
  $('preview-status').textContent='Подготавливаем предпросмотр без экспорта MP4…';
  for(const f of files){
   if(generation!==previewGeneration)throw Error('Исходники изменились.');
   let item;
   if(core.isVideoAsset(f))item=await videoSceneOf(f);
   else{
    const bitmap=await bitmapOf(f,540);
    let foreground=null;
    const mask=depthFiles.get(f);
    if(mask)foreground=await bitmapOf(mask,540);
    item={kind:'image',bitmap,foreground,width:bitmap.width,height:bitmap.height};
   }
   if(generation!==previewGeneration){
    if(item.kind==='video'){
     item.video.pause();item.video.removeAttribute('src');URL.revokeObjectURL(item.url);
    }else{item.bitmap?.close?.();item.foreground?.close?.();}
    throw Error('Исходники изменились.');
   }
   item.focus=shotOptions.get(f)||{x:50,y:50,transition:'auto'};
   images.push(item);
  }
  sceneTransitions=files.map(f=>(shotOptions.get(f)||{}).transition||'auto');
  objectURL=URL.createObjectURL(voice);
  preview={files,assets:images,timeline,cues,voiceUrl:objectURL,analysis};
  $('storyboard-audio').src=objectURL;$('storyboard-audio').hidden=false;
  $('storyboard-scrub').max=String(Math.floor(duration*1000));
  $('storyboard-scrub').disabled=false;$('preview-clear').hidden=false;
  renderFrame(0,timeline,cues,{activate:false});
  updatePreviewFrame({seek:false});
  $('preview-status').textContent='Черновик готов: '+files.length+' сцен, '+
   duration.toFixed(1)+' с. Прокрути ползунок или включи озвучку.'+
   (analysis.clipping?' В исходной озвучке обнаружены пики у 0 dBFS.':'');
  objectURL=null;
 }catch(error){
  if(objectURL)URL.revokeObjectURL(objectURL);
  stopPreview();
  // stopPreview only releases assets when preview already exists.
  if(images.length)releaseImages();
  $('preview-status').textContent='Не удалось создать черновик: '+
   String(error?.message||error).slice(0,250)+
   '. Сократи количество видеосцен или используй MP4 H.264.';
 }finally{
  await reading?.close?.().catch(()=>{});
  previewLoading=false;$('preview-build').disabled=recording;
 }
}
async function applyAutomaticDirection(){
 if(recording)return;
 const voice=$('voice').files?.[0];
 if(!voice||!selectedFiles.length){
  $('director-summary').textContent='Для монтажного плана нужны исходные сцены и озвучка.';
  return false;
 }
 const button=$('auto-direct');button.disabled=true;
 let ctxAudio=null;
 try{
  ctxAudio=new (window.AudioContext||window.webkitAudioContext)();
  const voiceBuffer=await decoded(voice,ctxAudio);
  const plan=core.suggestDirectorPlan({
   sceneCount:selectedFiles.length,duration:voiceBuffer.duration,
   script:$('script-text').value,style:$('director-style').value,
   videoCount:selectedFiles.filter(core.isVideoAsset).length
  });
  for(const [id,value] of Object.entries({
   rhythm:plan.rhythm,transition:plan.transition,motion:plan.motion,
   grade:plan.color,'audio-profile':plan.audioProfile,'caption-style':plan.captions
  }))$(id).value=value;
  $('sfx').checked=plan.suggestedWhoosh;
  $('director-summary').textContent=
   'Алгоритмический монтажный план: '+plan.scenes+' сцен, '+plan.durationSeconds.toFixed(1)+
   ' сек. · переходы '+plan.transition+' · цвет '+plan.color+
   ' · склейки: '+plan.cuts.slice(0,15).join(', ')+' с'+
   (plan.cuts.length>15?' …':'')+
   '. Рекомендации не являются анализом смысла кадров.';
  $('timeline-summary').textContent='Ритм '+plan.rhythm+
   '. Ручные длительности сохраняются. Остаток распределится при сборке.';
  return true;
 }catch(error){
  $('director-summary').textContent='Не удалось подобрать монтаж: '+
   String(error?.message||error).slice(0,200);
  return false;
 }finally{
  await ctxAudio?.close?.().catch(()=>{});
  button.disabled=false;
 }
}
async function render(){
 if(recording)return;
 const support=detect();
 if(!support.supported){note('Устройство не поддерживает браузерную запись видео со звуком. Нужен Chrome/Edge или другой совместимый браузер.');return;}
 const photos=selectedFiles.slice(),voice=$('voice').files?.[0],
  music=$('music').files?.[0],srt=$('srt').files?.[0];
 const wantAutomaticMp4=$('auto-mp4').checked;
 try{
  core.safeFiles(photos,{audio:voice});
  if(music&&(music.size>25*1024*1024||music.size<1000||!music.type.startsWith('audio/')))
   throw Error('Фоновая музыка должна быть аудиофайлом до 25 МБ.');
  if(srt&&srt.size>25000)throw Error('SRT не должен превышать 25 КБ.');
 }catch(error){note(error.message);return;}
 // Every browser render is an explicit user action.
 if(previewLoading){note('Предпросмотр ещё загружается. Повтори экспорт после его подготовки.');return;}
 if(!confirm('Собрать ролик на этом устройстве? Фотографии, видеосцены, звук и SRT останутся локально.'+
  (wantAutomaticMp4?' После записи FFmpeg.wasm попытается автоматически конвертировать видео в H.264/AAC на устройстве (требует памяти).':'')+
  ' Не блокируй экран и не переключай вкладку.'))return;
 if(preview)stopPreview();
 cancelled=false;wasHidden=false;setBusy(true);clearOutput();
 showSceneOrder();
 const quality=['540','720','1080'].includes($('quality').value)?
  Number($('quality').value):540;
 const fps=$('fps').value==='30'?30:24;
 if(quality===1080){
  if(navigator.deviceMemory&&navigator.deviceMemory<6){
   setBusy(false);showSceneOrder();
   note('На этом устройстве 1080p рискованно из-за памяти. Выбери 720p или 540p.');return;
  }
  if(!confirm('1080p использует намного больше памяти и может завершиться ошибкой на телефоне. Продолжить?')){
   setBusy(false);showSceneOrder();return;
  }
 }
 canvas.width=quality;canvas.height=quality*16/9;
 const chunks=[];
 sceneTransitions=[];
 try{
  audio=new (window.AudioContext||window.webkitAudioContext)();
  await audio.resume();
  note('Читаем озвучку локально…');
  const voiceBuffer=await decoded(voice,audio);
  voiceAnalysis=core.analyzeVoiceSignal(voiceBuffer);
  const duration=voiceBuffer.duration;
  core.safeFiles(photos,{audio:voice,seconds:duration});
  activeTimeline=core.buildSceneTimeline(photos.length,duration,{
   rhythm:$('rhythm').value,
   seconds:photos.map(file=>sceneSeconds.get(file)||null)
  });
  $('timeline-summary').textContent='Сцены: '+
   activeTimeline.segments.map(s=>(s.index+1)+': '+s.length.toFixed(2)+' с').join(' · ')+
   ' · всего '+duration.toFixed(2)+' с';
  if(!Number.isFinite(duration))throw Error('Не удалось определить длительность озвучки.');
  activeLook=$('grade').value;
  note('Подготавливаем фотографии и видеосцены локально…');
  for(let i=0;i<photos.length;i++){
   if(cancelled)throw Error('Сборка отменена.');
   const file=photos[i];
   let item;
   if(core.isVideoAsset(file))item=await videoSceneOf(file);
   else{
    const bitmap=await bitmapOf(file,quality);
    let foreground=null;
    const depthFile=depthFiles.get(file);
    if(depthFile)foreground=await bitmapOf(depthFile,quality);
    item={kind:'image',bitmap,foreground,width:bitmap.width,height:bitmap.height};
   }
   item.focus=shotOptions.get(file)||{x:50,y:50,transition:'auto'};
   images.push(item);
   sceneTransitions.push(item.focus.transition||'auto');
   $('progress').value=Math.round(15*(i+1)/photos.length);
  }
  const script=$('script-text').value.trim();
  const cues=srt?core.parseSrt(await srt.text()):
   script?($('audio-aware').checked?core.audioAwareCaptions(script,voiceBuffer):
     core.approximateCaptions(script,duration)):[];
  const musicBuffer=music?await decoded(music,audio):null;
  if(cancelled)throw Error('Сборка отменена.');
  renderFrame(0,activeTimeline,cues,{activate:false});
  let duckNode=null,duckCurve=null;
  const dest=audio.createMediaStreamDestination();
  voiceSource=audio.createBufferSource();
  voiceSource.buffer=voiceBuffer;
  const gainVoice=audio.createGain();
  gainVoice.gain.value=$('audio-profile').value==='raw'?0.88:
   Math.max(0.65,Math.min(1.32,voiceAnalysis?.recommendedGain||0.88));
  const voiceProfile=$('audio-profile').value;
  if(voiceProfile==='raw')voiceSource.connect(gainVoice).connect(dest);
  else{
   // Gentle EQ and compression: not voice denoising or neural restoration.
   const highpass=audio.createBiquadFilter();
   highpass.type='highpass';highpass.frequency.value=voiceProfile==='warm'?72:95;
   const presence=audio.createBiquadFilter();
   presence.type='peaking';presence.frequency.value=3100;presence.Q.value=0.85;
   presence.gain.value=voiceProfile==='present'?2.5:voiceProfile==='warm'?0.5:1.4;
   const compressor=audio.createDynamicsCompressor();
   compressor.threshold.value=voiceProfile==='present'?-22:-17;
   compressor.knee.value=18;compressor.ratio.value=voiceProfile==='present'?2.8:2;
   compressor.attack.value=0.009;compressor.release.value=0.19;
   voiceSource.connect(highpass).connect(presence).connect(compressor).connect(gainVoice).connect(dest);
  }
  if(musicBuffer){
   musicSource=audio.createBufferSource();musicSource.buffer=musicBuffer;
   musicSource.loop=true;
   const gainMusic=audio.createGain();
   gainMusic.gain.value=capNumber($('music-volume').value,0,40)/100;
   duckNode=audio.createGain();
   duckCurve=$('duck').checked?core.musicDuckingEnvelope(voiceBuffer):null;
   duckNode.gain.value=1;
   musicSource.connect(gainMusic).connect(duckNode).connect(dest);
  }
  // Manual requestFrame is supported by Chromium but not every browser.
  // Paint only the selected 24/30 slots; fallback to normal captureStream(fps).
  let pictureStream=null,pictureTrack=null;
  try{pictureStream=canvas.captureStream(0);}catch{/* browser without manual capture */}
  pictureTrack=pictureStream?.getVideoTracks()[0]||null;
  const manualFrames=Boolean(pictureTrack&&typeof pictureTrack.requestFrame==='function');
  if(!manualFrames){
   pictureStream?.getTracks().forEach(track=>track.stop());
   pictureStream=canvas.captureStream(fps);
   pictureTrack=pictureStream.getVideoTracks()[0];
  }
  const framePacer=core.createFramePacer(fps);
  stream=new MediaStream([...pictureStream.getVideoTracks(),...dest.stream.getAudioTracks()]);
  recorder=mediaRecorderFor(stream,quality);
  const finished=new Promise((resolve,reject)=>{
   recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
   recorder.onerror=e=>reject(Error('Ошибка кодека: '+(e.error?.message||'MediaRecorder')));
   recorder.onstop=()=>resolve();
  });
  wakeLock=await takeWakeLock();
  if(cancelled)throw Error('Сборка отменена.');
  recorder.start(500);
  // Derive startAt only after the recorder is running. Preparing images,
  // codecs and ducking automation must NEVER consume the 200ms preroll.
  const startAt=audio.currentTime+0.2;
  if(duckNode&&duckCurve){
   for(const point of duckCurve)duckNode.gain.setValueAtTime(point.gain,startAt+point.time);
  }
  voiceSource.start(startAt);
  if(musicSource)musicSource.start(startAt);
  if($('sfx').checked)scheduleWhooshes(audio,dest,activeTimeline,startAt);
  // WebAudio drives the clock. Mixed scenes may still drop frames if the
  // device is under load, so failures invalidate the video output.
  let frameError=null,lastNotice=-1;
  const tick=()=>{
   if(cancelled)return;
   const t=Math.max(0,audio.currentTime-startAt);
   // Last valid frame belongs just BEFORE narration end. Do not emit a
   // spurious frame at time == duration (e.g. 181/180 for a six-second clip).
   const frameAt=Math.min(t,Math.max(0,duration-0.001));
   if(framePacer.shouldPaint(frameAt)){
    try{
     renderFrame(frameAt,activeTimeline,cues);
     if(manualFrames)pictureTrack.requestFrame();
    }catch(e){
     frameError=e;cancelled=true;
     if(recorder?.state==='recording')recorder.stop();
     return;
    }
   }
   const notice=Math.floor(t*2);
   if(notice>lastNotice){
    lastNotice=notice;
    $('progress').value=Math.min(98,Math.round(t/duration*100));
    note('Сборка на устройстве: '+Math.min(duration,t).toFixed(1)+
     ' / '+duration.toFixed(1)+' сек. · только локальная обработка.');
   }
   if(t>=duration+0.12){
    if(recorder?.state==='recording')recorder.stop();
   }else raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);
  // Avoid holding the microphone/media recorder forever if mobile browser
  // throttles requestAnimationFrame or a document is backgrounded.
  stopTimer=setTimeout(()=>{
   if(recorder?.state==='recording')recorder.stop();
  },(duration+3)*1000);
  await finished;
  if(frameError)throw frameError;
  if(cancelled)throw Error('Сборка отменена. Файл не сохранён.');
  if(wasHidden)throw Error('Вкладка была свёрнута во время монтажа. Запись могла потерять кадры — собери снова, не выключая экран.');
  frameStats=framePacer.metrics(duration);
  $('frame-health').textContent=frameStats.underpowered?
   'Осторожно: нарисовано '+frameStats.paintedFrames+' из '+frameStats.expectedFrames+
   ' запланированных кадров (~'+frameStats.estimatedDrawFps+
   ' FPS). Возможно дёргание. Попробуй 540×960, 24 FPS.':
   'Нарисовано '+frameStats.paintedFrames+' из '+frameStats.expectedFrames+
   ' плановых кадров (~'+frameStats.estimatedDrawFps+
   ' FPS). В итоговом файле реальная частота может быть ниже.'+
   (manualFrames?' Ручной захват кадров.':' Автоматический захват.');
  const claimedType=recorder.mimeType||support.mime;
  const recorded=new Blob(chunks,{type:claimedType});
  if(recorded.size<10000)throw Error('Браузер не записал полноценное видео. Проверь поддержку записи и доступную память.');
  const header=new Uint8Array(await recorded.slice(0,16).arrayBuffer());
  const type=core.sniffContainer(header);
  if(!type)throw Error('Браузер вернул видео с неизвестным контейнером. Сохранять непроверенный файл нельзя.');
  const blob=new Blob([recorded],{type});
  const ext=core.extension(type);
  const head=await recorded.slice(0,2*1024*1024).arrayBuffer();
  const tail=type==='video/mp4'&&recorded.size>2*1024*1024?
   await recorded.slice(-2*1024*1024).arrayBuffer():null;
  const codec=type==='video/mp4'?core.mp4CodecSummary(
   new Uint8Array(head),tail?new Uint8Array(tail):null
  ):null;
  outputReady=type==='video/mp4'&&codec.standard&&!frameStats.underpowered;
  outputBlob=blob;outputMime=type;
  outputURL=URL.createObjectURL(blob);
  $('output-preview').src=outputURL;
  $('download').href=outputURL;
  $('download').download='golosovaya-'+(outputReady?'final':'source')+
   '-'+Math.round(Date.now()/1000)+'.'+ext;
  $('download').textContent=outputReady?'Скачать MP4 (H.264 / AAC)':
   'Скачать исходник (не для сдачи)';
  $('output-section').hidden=false;
  $('convert').hidden=Boolean(codec?.standard);
  $('convert').textContent='Получить MP4 H.264 + AAC локально';
  if(outputReady){
   $('format-warning').textContent='Проверены кодеки MP4: H.264 + AAC. Просмотри видео и звук перед выдачей.';
  }else if(codec?.standard&&frameStats.underpowered){
   $('format-warning').textContent='H.264/AAC есть, но исходная запись недостаточно плавная. Это черновик, перекодирование не возвращает потерянные кадры.';
  }else if(codec){
   $('format-warning').textContent='ВНИМАНИЕ: MP4 содержит '+codec.video.toUpperCase()+
    ' / '+codec.audio.toUpperCase()+', а не H.264/AAC. Это черновой файл: '+
    'перекодируй через кнопку ниже или проверь исходник на компьютере. TikTok-совместимость не гарантирована.';
  }else{
   $('format-warning').textContent='Это WebM, а не стандартный MP4 для выдачи клиенту. '+
    'Для совместимости потребуется локальное перекодирование в H.264/AAC.';
  }
  const qualityAudit=core.videoQualityChecklist({
   sceneCount:photos.length,duration,fps,width:quality,
   drawFps:frameStats.estimatedDrawFps,
   hasSubtitles:cues.length>0,hasMusic:Boolean(musicBuffer),
   videoCount:photos.filter(core.isVideoAsset).length
  });
  if(voiceAnalysis?.clipping)qualityAudit.warnings.push(
   'В исходной озвучке заметны клиппированные пики. Эквалайзер их не исправляет.');
  if(voiceAnalysis?.silence)qualityAudit.warnings.push(
   'Озвучка очень тихая или почти беззвучная. Проверь исходник.');
  const audited=photos.map(f=>sceneAudit.get(f)).filter(Boolean);
  const perceptual=auditSnapshot();
  if(audited.length>0){
   if(audited.length<photos.length)qualityAudit.notes.push(
    'Часть исходников не прошла предварительную проверку. Запусти аудит всех сцен.');
   const flagged=audited.filter(record=>record.warnings?.length).length;
   if(flagged)qualityAudit.warnings.push(
    'У '+flagged+' исходных сцен есть замечания по яркости, контрасту или деталям.');
   if(perceptual.duplicates.length)qualityAudit.warnings.push(
    'Обнаружены '+perceptual.duplicates.length+
    ' потенциально повторяющихся изображения. Проверь необходимость повторов.');
  }else qualityAudit.notes.push(
   'Кадры не проверялись на возможные повторы и проблемы яркости. '+
   'Рекомендуется отдельная проверка исходных сцен.');
  $('quality-report').textContent=
   'Технический контроль: '+(qualityAudit.warnings.length===0?'без критичных предупреждений':'есть замечания')+
   '\n'+[...qualityAudit.warnings,...qualityAudit.notes].join('\n')+
   '\nВнешний вид, права на материалы и точность слов требуют ручной проверки.';
  $('progress').value=100;
  note('✓ Видео записано без платных API ('+(blob.size/1024/1024).toFixed(1)+' МБ). '+
   (outputReady?'Кодеки H.264/AAC проверены.':'Готов только исходник. Нужен стандартный MP4 H.264/AAC для сдачи.'));
 }catch(error){
  if(outputURL){URL.revokeObjectURL(outputURL);outputURL=null;}
  note('Не удалось собрать: '+String(error?.message||error)+
   '. Исходники не отправлялись на сервер. Попробуй 540×960, меньше кадров или другой браузер.');
 }finally{disposeAudio();}
 // The user opted in before capture; never automatically run memory-heavy
 // FFmpeg on weak phones or when the source recording lost frames.
 if(wantAutomaticMp4&&outputBlob&&!outputReady&&!frameStats?.underpowered){
  await convertMp4({automatic:true});
 }
}
function stop(){
 if(!recording)return;
 cancelled=true;
 if(recorder?.state==='recording')recorder.stop();
 note('Останавливаем запись. Исходные файлы остаются на устройстве.');
}
async function convertMp4({automatic=false}={}){
 if(recording||!outputBlob||outputReady)return;
 if(automatic&&navigator.deviceMemory&&navigator.deviceMemory<4){
  note('Исходник сохранён. Автоконвертация пропущена: устройству нужно больше оперативной памяти. Можно попробовать ручной режим.');
  return;
 }
 const maxBytes=(navigator.deviceMemory||0)>=8?70*1024*1024:35*1024*1024;
 if(outputBlob.size>maxBytes){
  note('Исходный файл слишком большой для безопасной локальной конвертации. Сократи видео или используй более мощный компьютер.');return;
 }
 if(!automatic&&!confirm('Перекодировать исходник в совместимый MP4 с H.264/AAC на этом устройстве? FFmpeg.wasm загрузится с этого сайта (~31 МБ) и может потребовать много памяти. На слабом Android возможен сбой. Исходное видео НЕ передаётся на сервер.'))return;
 $('convert').disabled=true;
 let engine=null,wasmURL=null;
 try{
  if(!window.__studioFreeWasm?.loadLocalWasm)
   throw Error('Не загружен локальный модуль FFmpeg.wasm.');
  note('Проверяем и загружаем части FFmpeg.wasm с этого сайта…');
  const wasm=await window.__studioFreeWasm.loadLocalWasm({
   onProgress:p=>note('Подготавливаем бесплатную локальную конвертацию: '+Math.round(p*100)+'%.')
  });
  wasmURL=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));
  const moduleURL=new URL('./vendor/ffmpeg/index.js',location.href);
  if(moduleURL.origin!==location.origin)
   throw Error('FFmpeg должен размещаться на этом сайте.');
  const {FFmpeg}=await import(moduleURL.href);
  engine=new FFmpeg();
  engine.on('progress',({progress})=>{
   if(Number.isFinite(progress))note('FFmpeg.wasm · локальное MP4: '+Math.round(capNumber(progress,0,1)*100)+'%.');
  });
  await engine.load({
   coreURL:new URL('./vendor/core/ffmpeg-core.js',location.href).href,
   wasmURL
  });
  const inputName=core.extension(outputMime)==='mp4'?'input.mp4':'input.webm';
  await engine.writeFile(inputName,new Uint8Array(await outputBlob.arrayBuffer()));
  // MediaRecorder may label VFR video as 60fps although only ~24 actual
  // frames/second were painted. Encode at the editor's selected real FPS
  // instead of inflating MP4 with duplicated frames.
  const targetFps=$('fps').value==='30'?'30':'24';
  const code=await engine.exec([
   '-i',inputName,'-r',targetFps,'-c:v','libx264','-preset','superfast','-crf','23',
   '-pix_fmt','yuv420p','-c:a','aac','-b:a','160k',
   '-movflags','+faststart','-y','output.mp4'
  ],200000);
  if(code!==0)throw Error('FFmpeg завершил конвертацию с кодом '+code);
  const output=await engine.readFile('output.mp4');
  if(!output||output.length<10000||core.sniffContainer(output.subarray(0,16))!=='video/mp4')
   throw Error('FFmpeg не создал корректный MP4.');
  const verified=core.mp4CodecSummary(
   output.subarray(0,Math.min(2*1024*1024,output.length)),
   output.subarray(Math.max(0,output.length-2*1024*1024))
  );
  if(!verified.standard)
   throw Error('После перекодирования нет проверенных H.264/AAC: '+
    verified.video+' / '+verified.audio+'. Черновик сохранён.');
  // Original source remains available unless fully compatible MP4 was created.
  const blob=new Blob([output],{type:'video/mp4'});
  const url=URL.createObjectURL(blob);
  if(outputURL)URL.revokeObjectURL(outputURL);
  outputURL=url;outputBlob=blob;outputMime='video/mp4';outputReady=!frameStats?.underpowered;
  $('output-preview').src=url;
  $('download').href=url;
  $('download').download=outputReady?'golosovaya-free-final.mp4':'golosovaya-unsteady-draft.mp4';
  $('download').textContent=outputReady?'Скачать MP4 (H.264 / AAC)':'Скачать MP4-черновик (недостаточно плавный)';
  $('convert').hidden=true;
  $('format-warning').textContent='MP4 перекодирован в H.264/AAC (проверено по дорожкам). '+
   (outputReady?'Проверь воспроизведение и качество перед сдачей.':
    'Исходник содержал пропуски кадров — это черновик, не для клиента.');
  note(outputReady?'✓ MP4 готов без платного сервера, GPU или AI API.':
   'MP4 готов, но исходник не прошёл проверку плавности. Выбери 540×960, 24 FPS и повтори.');
 }catch(error){
  note('Конвертация в MP4 не удалась: '+String(error?.message||error).slice(0,250)+
   ' Первоначальный исходник сохранён. На тестовом Railway FFmpeg.wasm может отсутствовать; полная библиотека включается при сборке бесплатного статического сайта.');
 }finally{
  try{engine?.terminate();}catch{}
  if(wasmURL)URL.revokeObjectURL(wasmURL);
  $('convert').disabled=false;
 }
}
$('check').addEventListener('click',()=>{const r=detect();note(r.supported?
 'Запись поддерживается. Итоговый MP4 зависит от кодека браузера; можно пробовать локальный монтаж.':
 'Для этой версии нужна поддержка Canvas, Web Audio и MediaRecorder.');});
$('preview-build').addEventListener('click',buildPreview);
$('preview-clear').addEventListener('click',()=>stopPreview({notify:true}));
$('storyboard-scrub').addEventListener('input',()=>{
 if(!preview)return;
 const player=$('storyboard-audio');player.pause();
 player.currentTime=Number($('storyboard-scrub').value)/1000;
 try{updatePreviewFrame({seek:true});}catch(e){
  $('preview-status').textContent='Ошибка перемотки: '+String(e.message||e);
 }
});
$('storyboard-audio').addEventListener('play',()=>{
 if(!preview)return;
 if(previewRaf)cancelAnimationFrame(previewRaf);
 previewRaf=requestAnimationFrame(previewPlaybackLoop);
});
$('storyboard-audio').addEventListener('pause',()=>{
 if(previewRaf)cancelAnimationFrame(previewRaf);
 previewRaf=0;
 if(preview){
  for(const item of images)if(item.kind==='video'){item.video.pause();item.active=false;}
  updatePreviewFrame({seek:false});
 }
});
$('storyboard-audio').addEventListener('ended',()=>{
 if(previewRaf)cancelAnimationFrame(previewRaf);
 previewRaf=0;
 if(preview)updatePreviewFrame({seek:false});
});
for(const id of ['grade','transition','motion','caption-style','hook-text']){
 $(id).addEventListener(id==='hook-text'?'input':'change',()=>{
  if(preview){
   try{updatePreviewFrame({seek:false});}catch(e){$('preview-status').textContent=e.message;}
  }
 });
}
for(const id of ['voice','srt','rhythm','script-text','audio-aware','quality']){
 $(id).addEventListener(id==='script-text'?'input':'change',()=>{
  if(preview||previewLoading)stopPreview({notify:true});
 });
}
$('auto-direct').addEventListener('click',applyAutomaticDirection);
$('auto-render').addEventListener('click',async()=>{
 // A true one-click client workflow includes scene QA before the director
 // chooses the timeline. It only warns; it never silently deletes footage.
 if(recording||auditBusy)return;
 if(selectedFiles.length&&selectedFiles.some(file=>!sceneAudit.get(file)))
  await auditScenes();
 const ok=await applyAutomaticDirection();
 if(ok&&!recording)await render();
});
$('audit-scenes').addEventListener('click',auditScenes);
$('audit-clear').addEventListener('click',()=>{
 if(recording||auditBusy)return;
 sceneAudit=new WeakMap();
 showSceneOrder();showAuditResults();
});
$('render').addEventListener('click',render);
$('stop').addEventListener('click',stop);
$('convert').addEventListener('click',()=>convertMp4());
$('music-volume').addEventListener('input',()=>{
 $('music-volume-label').textContent=$('music-volume').value+'%';
});
$('images').addEventListener('change',()=>{
 if(recording)return;
 if(preview||previewLoading)stopPreview({notify:true});
 selectedFiles=Array.from($('images').files||[]).slice(0,core.MAX_SCENES);
 sceneAudit=new WeakMap();showAuditResults();
 if(($('images').files||[]).length>core.MAX_SCENES)
  note('Выбрано слишком много сцен: использованы только первые 30 файлов. Удали лишние или выбери заново.');
 showSceneOrder();
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&preview)$('storyboard-audio').pause();
 if(recording&&document.hidden){
  wasHidden=true;
  note('Вкладка свёрнута — мобильный браузер может пропустить кадры. Результат не будет выдан как готовый.');
 }
});
window.addEventListener('pagehide',()=>{stopPreview();clearScenePreviews();});
if('serviceWorker' in navigator&&location.protocol==='https:'){
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
 });
}

detect();
ctx.fillStyle='#0d2218';ctx.fillRect(0,0,canvas.width,canvas.height);
ctx.font='bold 24px system-ui';ctx.fillStyle='#a0eab8';ctx.textAlign='center';
ctx.fillText('ГОЛОСОВАЯ',canvas.width/2,canvas.height/2-12);
ctx.fillText('STUDIO',canvas.width/2,canvas.height/2+28);
})();
