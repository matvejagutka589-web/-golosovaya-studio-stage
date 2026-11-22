// Batch Janus-Pro drafts generated on user's browser WebGPU. Up to four
// images per opt-in batch; nothing is uploaded without gallery review.
// No AI API: browser model library + local processor are the only inference.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
const MAX_BATCH=4,MAX_REROLLS=2,MAX_UPSCALES=2;
let getModel=()=>({}),getCode=()=>'',askCode=()=>{},refreshAssets=async()=>{},flash=()=>{};
let running=false,uploading=false,stop=false,session=null,drafts=[],urls=[],retryButtons=[],rerolls=0,upscales=0;
function note(message){
 const el=$('local-image-batch-status');
 if(el)el.textContent=String(message||'').slice(0,430);
}
function isSame(sessionToCheck=session){
 const m=getModel();
 return Boolean(sessionToCheck&&m.id===sessionToCheck.project&&
  Number(m.director)===sessionToCheck.concept);
}
function sync(){
 const start=$('local-image-batch-start'),accept=$('local-image-batch-accept'),stopBtn=$('local-image-batch-stop');
 if(start)start.disabled=running||uploading||drafts.length>0;
 if(accept)accept.disabled=running||uploading||!drafts.some(x=>x.accepted);
 if(stopBtn)stopBtn.disabled=!running||stop;
 const clear=$('local-image-batch-clear');
 if(clear)clear.disabled=running||uploading||!drafts.length;
 for(const entry of retryButtons)entry.node.disabled=running||uploading||
  (entry.type==='reroll'?rerolls>=MAX_REROLLS:upscales>=MAX_UPSCALES||entry.upscaled);
}
function releaseDrafts(){
 for(const url of urls)global.URL?.revokeObjectURL?.(url);
 urls=[];
 drafts=[];session=null;rerolls=0;upscales=0;retryButtons=[];
 const area=$('local-image-batch-gallery');
 area?.replaceChildren?.();
 sync();
}
function draw(){
 const area=$('local-image-batch-gallery');
 if(!area)return;
 area.replaceChildren();retryButtons=[];
 for(const draft of drafts){
  const card=document.createElement('div');
  card.style.cssText='padding:9px;border:1px solid #506c50;border-radius:10px;display:flex;flex-direction:column;gap:7px;background:#14231a';
  const title=document.createElement('strong');
  title.textContent='Сцена '+(draft.index+1)+' · AI-реконструкция';
  title.style.cssText='font-size:11px;line-height:1.5';
  const img=document.createElement('img');
  img.src=draft.preview;img.alt='Иллюстративная AI-реконструкция сцены '+(draft.index+1);
  img.loading='lazy';
  img.style.cssText='width:100%;height:205px;object-fit:contain;background:#091710;border-radius:7px';
  const label=document.createElement('label');
  label.style.cssText='display:flex;align-items:flex-start;gap:7px;font-size:11px;line-height:1.5';
  const check=document.createElement('input');
  check.type='checkbox';check.checked=draft.accepted;
  check.addEventListener('change',()=>{draft.accepted=check.checked;sync();});
  const words=document.createElement('span');
  words.textContent='Использовать после просмотра (не подлинное архивное фото)';
  label.append(check,words);
  const help=document.createElement('small');
  help.textContent=draft.prompt.slice(0,115);
  help.style.cssText='overflow-wrap:anywhere;color:#acbda8;font-size:10px;line-height:1.45';
  const quality=document.createElement('small');
  quality.style.cssText='font-size:10px;line-height:1.5;color:'+(draft.quality?.critical?'#ffb18e':'#b8d6aa');
  quality.textContent=draft.quality?.flags?.length
   ?'⚠ Автопроверка: '+draft.quality.flags.join('; ')
   :'✓ Технические признаки серьёзного брака не обнаружены. Проверь смысл и детали вручную.';
  const retry=document.createElement('button');
  retry.type='button';
  retry.className='ghost-btn';
  retry.style.cssText='font-size:11px;padding:7px 8px';
  retry.textContent='↻ Пересоздать этот кадр (макс. 2 повтора на пакет)';
  retry.disabled=running||uploading||rerolls>=MAX_REROLLS;
  retry.addEventListener('click',()=>reroll(draft.index));
  retryButtons.push({node:retry,type:'reroll'});
  const enhance=document.createElement('button');
  enhance.type='button';enhance.className='ghost-btn';
  enhance.style.cssText='font-size:11px;padding:7px 8px';
  enhance.textContent=draft.upscaled?'✓ Уточнено моделью Swin2SR ×2':'✧ Улучшить детали ×2 (локально)';
  enhance.disabled=running||uploading||upscales>=MAX_UPSCALES||Boolean(draft.upscaled);
  enhance.addEventListener('click',()=>upscale(draft.index));
  retryButtons.push({node:enhance,type:'upscale',upscaled:Boolean(draft.upscaled)});
  card.append(title,img,label,quality,help,retry,enhance);
  area.append(card);
 }
 sync();
}
function getPrompt(scene,topic,index=0){
 const renderer=global.__studioScenePrompt;
 if(typeof renderer?.compose==='function')return renderer.compose({
  scene,topic,index,style:getModel().style||'cinematic'
 });
 const raw=String(scene?.prompt||scene?.shot||'').replace(/\s+/g,' ').trim().slice(0,450);
 if(raw.length>=15)return raw;
 return ('Cinematic documentary illustration, atmospheric environment, '+String(topic||'').replace(/\s+/g,' ').slice(0,220)).slice(0,450);
}
async function assets(project){
 const res=await fetch('/api/video/render/assets?'+new URLSearchParams({projectId:project}),{
  headers:{'X-Video-Access':getCode()},cache:'no-store'
 });
 const result=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(result.error||'Не удалось проверить существующие сцены ('+res.status+')');
 return result;
}
async function start(){
 if(running||uploading)return {generated:0,blocked:'busy'};
 if(drafts.length){
  note('Вначале утверди или сбрось предыдущую подборку.');return {generated:0,blocked:'pending-review'};
 }
 const m=getModel(),project=m.id,concept=Number(m.director),scenes=m.concepts?.[concept]?.scenes||[];
 if(!project||!Number.isInteger(concept)||concept<0||concept>2||!scenes.length){
  note('Сначала создай раскадровку.');return {generated:0,blocked:'no-storyboard'};
 }
 if(!getCode()){askCode();return {generated:0,blocked:'access'};}
 const engine=global.__studioLocalImage;
 if(!engine?.generate||!engine?.compatible){
  note('Модуль Janus не найден. Для материалов можно использовать архив Commons.');return {generated:0,blocked:'engine'};
 }
 let caps;
 try{caps=await engine.compatible();}
 catch(error){note('Проверка WebGPU: '+String(error?.message||error));return {generated:0,blocked:'device'};}
 if(!caps?.supported){
  note('На этом устройстве Janus не запустится: '+String(caps?.reason||'WebGPU недоступен'));
  return {generated:0,blocked:'incompatible'};
 }
 const allowed=Math.min(scenes.length,10);
 let occupied;
 try{
  const available=await assets(project);
  if(getModel().id!==project||Number(getModel().director)!==concept)
   throw Error('Проект изменился до начала генерации');
  occupied=new Set(available.clips||[]);
 }catch(error){note(String(error?.message||error));return {generated:0,blocked:'assets'};}
 const missing=Array.from({length:allowed},(_,i)=>i).filter(i=>!occupied.has(concept+'-'+i));
 if(!missing.length){
  note('Все сцены заполнены. Janus не перезаписывает готовые фотографии и MP4.');
  return {generated:0,blocked:'all-filled'};
 }
 const budget=Math.max(1,Math.min(MAX_BATCH,Number(caps.recommendedBatchSize)||MAX_BATCH));
 const indices=missing.slice(0,budget);
 const size='2,4 ГБ';
 if(!confirm('Создать на устройстве '+indices.length+' иллюстративных AI-кадров?'+
    (engine.status?.()!=='ready'?' Браузер может скачать около '+size+' модели.':'')+
    (caps.warning?' Внимание: '+caps.warning:'')+
    ' Это экспериментальная 384×384 Janus, не фотореалистичный FLUX. Кадры будут показаны перед загрузкой. Дальнейший монтаж не запустится автоматически.'))return {generated:0,blocked:'not-approved'};
 running=true;stop=false;
 const current={project,concept,indices,scenePrompts:indices.map(i=>getPrompt(scenes[i],m.topic,i))};
 session=current;sync();
 let count=0,failed=null;
 try{
  for(let pos=0;pos<indices.length;pos++){
   if(stop||!isSame(current))break;
   const index=indices[pos],prompt=current.scenePrompts[pos];
   note('Janus · '+(pos+1)+'/'+indices.length+' · готовим сцену '+(index+1)+'. Не закрывай вкладку…');
   let image;
   try{
    image=await engine.generate({
     prompt,
     onProgress:p=>{if(isSame(current)&&!stop)note('Сцена '+(index+1)+': '+String(p).slice(0,330));}
    });
   }catch(error){failed=String(error?.message||error).slice(0,220);break;}
   if(stop||!isSame(current))break;
   if(image?.source!=='local-ai'||image.externalAIRequests!==0||
      image.blob?.type!=='image/png'||image.blob.size<300||image.blob.size>24*1024*1024){
    failed='Модель вернула неподтверждённый или повреждённый результат. Загрузка остановлена.';
    break;
   }
   // These are technical heuristics on the central AI square, not a fact
   // check or an aesthetic score. Critical blank/repetitive frames start off
   // deselected, but the creator can still inspect and choose them manually.
   let quality;
   try{
    quality=await global.__studioImageQuality?.inspectBlob?.(
     image.blob,drafts.map(x=>({scene:x.index,fingerprint:x.quality?.fingerprint}))
    );
   }catch(error){
    quality={checked:false,critical:false,
     flags:['Автоматическая проверка недоступна: '+String(error?.message||error).slice(0,80)],
     fingerprint:null};
   }
   if(!quality)quality={checked:false,critical:false,flags:['Оцени качество вручную'],fingerprint:null};
   if(stop||!isSame(current))break;
   const preview=global.URL.createObjectURL(image.blob);
   urls.push(preview);
   drafts.push({index,prompt,blob:image.blob,preview,quality,accepted:!quality.critical});
   count++;draw();
   // Give the mobile browser a paint opportunity between GPU generations.
   await Promise.resolve();
  }
 }finally{
  running=false;sync();
  if(count){
   const risky=drafts.filter(x=>x.quality?.critical).length;
   note('Создано '+count+' AI-иллюстраций.'+
    (risky?' '+risky+' сомнительных кадров сняты с выделения автоматически.':'')+
    (stop?' Остановлено пользователем.':'')+
    (failed?' Генерация остановилась: '+failed:'')+
    ' Проверь изображения ниже и подтверди выбранные одной кнопкой. Это не подлинные исторические фото.');
  }else{
   releaseDrafts();
   note(stop?'Создание остановлено, файлы на сервер не отправлены':
    'Кадры не созданы. '+(failed||'Проверь проект и память устройства.'));
  }
 }
 return {generated:count,blocked:failed|| (stop?'stopped':null),awaitingReview:count>0};
}
// A bounded, opt-in GPU retry for a draft that looks wrong. The original
// remains available if the retry errors or the new output is technically bad.
async function reroll(index){
 if(running||uploading)return {replaced:false,blocked:'busy'};
 if(rerolls>=MAX_REROLLS){note('Два дополнительных запуска исчерпаны. Начни новый пакет при необходимости.');return {replaced:false,blocked:'limit'};}
 const old=drafts.find(x=>x.index===index),current=session;
 if(!old||!current||!isSame(current))return {replaced:false,blocked:'project'};
 const scene=getModel().concepts?.[current.concept]?.scenes?.[index];
 if(!scene||getPrompt(scene,getModel().topic,index)!==old.prompt)
  return {replaced:false,blocked:'storyboard-changed'};
 const engine=global.__studioLocalImage;
 if(typeof engine?.generate!=='function')return {replaced:false,blocked:'no-model'};
 if(!confirm('Повторно создать AI-кадр сцены '+(index+1)+' на устройстве? Это дополнительная нагрузка на GPU. Исходный черновик сохранится, если новый получится хуже. Никаких платных API и автоматической загрузки.'))
  return {replaced:false,blocked:'declined'};
 rerolls++;running=true;stop=false;sync();
 let generated=null;
 try{
  note('Повторный локальный AI-кадр для сцены '+(index+1)+' · '+rerolls+'/'+MAX_REROLLS+'…');
  generated=await engine.generate({
   prompt:old.prompt,
   onProgress:p=>{if(isSame(current)&&!stop)note('Повтор сцены '+(index+1)+': '+String(p).slice(0,260));}
  });
  if(!isSame(current)||stop){
   note('Результат повторной генерации отброшен: остановка или смена проекта.');
   return {replaced:false,blocked:'stopped'};
  }
  if(generated?.source!=='local-ai'||generated.externalAIRequests!==0||
   generated.blob?.type!=='image/png'||generated.blob.size<300||
   generated.blob.size>24*1024*1024)throw Error('Неверный файл или источник локального AI.');
  let quality;
  try{
   quality=await global.__studioImageQuality?.inspectBlob?.(
    generated.blob,drafts.filter(d=>d.index!==index).map(d=>({
     scene:d.index,fingerprint:d.quality?.fingerprint
    }))
   );
  }catch(error){
   quality={checked:false,critical:false,flags:['Проверка нового кадра недоступна: '+String(error?.message||error).slice(0,80)]};
  }
  if(!quality)quality={checked:false,critical:false,flags:['Проверь кадр вручную']};
  if(!isSame(current)||stop)return {replaced:false,blocked:'stopped'};
  if(quality.critical&&!old.quality?.critical){
   note('Повтор оказался сомнительным по технической проверке. Предыдущий хороший кадр сохранён.');
   return {replaced:false,blocked:'quality'};
  }
  const fresh=global.URL.createObjectURL(generated.blob);
  const oldUrl=old.preview;
  old.preview=fresh;old.blob=generated.blob;old.quality=quality;old.accepted=!quality.critical;old.upscaled=false;
  const at=urls.indexOf(oldUrl);
  if(at>=0)urls[at]=fresh;else urls.push(fresh);
  global.URL.revokeObjectURL(oldUrl);
  note('Повторный кадр готов. Просмотри новый результат и выбери, отправлять ли его в проект.');
  return {replaced:true,critical:quality.critical};
 }catch(error){
  note('Повторная генерация не удалась; предыдущий кадр сохранён: '+String(error?.message||error).slice(0,180));
  return {replaced:false,blocked:'generation-error'};
 }finally{
  running=false;draw();sync();
 }
}
// Optional, explicitly approved x2 refinement after the Janus draft.
// Swin2SR is a separate on-device model; do not mutate server scenes or
// increase apparent detail by merely resizing the 720x1280 PNG.
async function upscale(index){
 if(running||uploading)return {enhanced:false,blocked:'busy'};
 if(upscales>=MAX_UPSCALES)return {enhanced:false,blocked:'limit'};
 const current=session,item=drafts.find(x=>x.index===index);
 if(!current||!item||!isSame(current))return {enhanced:false,blocked:'project'};
 if(item.upscaled)return {enhanced:false,blocked:'already-upscaled'};
 const scene=getModel().concepts?.[current.concept]?.scenes?.[index];
 if(!scene||getPrompt(scene,getModel().topic,index)!==item.prompt)
  return {enhanced:false,blocked:'storyboard-changed'};
 const engine=global.__studioImageUpscale;
 if(typeof engine?.enhance!=='function'||!engine.available?.()){
  note('Swin2SR недоступна на этом телефоне. Исходная иллюстрация сохранена.');
  return {enhanced:false,blocked:'device'};
 }
 if(!confirm('Запустить дополнительную Swin2SR ×2 только на устройстве для сцены '+(index+1)+'? Браузер скачает отдельную модель. Исходное изображение останется при ошибке. Это не гарантирует улучшение художественного качества.'))
  return {enhanced:false,blocked:'declined'};
 upscales++;running=true;stop=false;sync();
 try{
  const output=await engine.enhance(item.blob,{onProgress:p=>{
   if(isSame(current)&&!stop)note('Swin2SR · сцена '+(index+1)+': '+String(p).slice(0,290));
  }});
  if(!isSame(current)||stop)return {enhanced:false,blocked:'stopped'};
  if(output?.source!=='local-upscale'||output.externalAIRequests!==0||
   output.blob?.type!=='image/png'||output.blob.size<300||
   output.width!==720||output.height!==1280||output.nativeWidth!==768)
   throw Error('Swin2SR вернула файл неподтверждённого происхождения или размера.');
  let quality;
  try{
   quality=await global.__studioImageQuality?.inspectBlob?.(
    output.blob,drafts.filter(d=>d.index!==index).map(d=>({
     scene:d.index,fingerprint:d.quality?.fingerprint
    }))
   );
  }catch(error){
   quality={checked:false,critical:false,flags:['Не удалось проверить улучшенный кадр: '+String(error?.message||error).slice(0,75)]};
  }
  if(!quality)quality={checked:false,critical:false,flags:['Просмотри детали вручную']};
  if(!isSame(current)||stop)return {enhanced:false,blocked:'stopped'};
  if(quality.critical&&!item.quality?.critical){
   note('Swin2SR ухудшила технические показатели. Исходный кадр сохранён.');
   return {enhanced:false,blocked:'quality'};
  }
  const url=global.URL.createObjectURL(output.blob),oldUrl=item.preview;
  item.blob=output.blob;item.preview=url;item.quality=quality;
  item.upscaled=true;item.accepted=!quality.critical;
  const at=urls.indexOf(oldUrl);
  if(at>=0)urls[at]=url;else urls.push(url);
  global.URL.revokeObjectURL(oldUrl);
  note('✓ Локальное ×2-уточнение завершено. Просмотри изображение перед выбором для проекта. Исходная Janus была 384×384.');
  return {enhanced:true};
 }catch(error){
  note('Не удалось улучшить, исходный кадр остался: '+String(error?.message||error).slice(0,185));
  return {enhanced:false,blocked:'error'};
 }finally{running=false;draw();sync();}
}
async function accept(){
 if(running||uploading||!drafts.length||!session)return {uploaded:0,blocked:'nothing-to-review'};
 const current=session;
 if(!isSame(current)){
  note('Проект изменился. Нельзя отправлять AI-кадры в другой проект.');
  return {uploaded:0,blocked:'project-switch'};
 }
 const selected=drafts.filter(x=>x.accepted);
 if(!selected.length){note('Отметь хотя бы одно изображение после просмотра.');return {uploaded:0,blocked:'nothing-selected'};}
 if(!getCode()){askCode();return {uploaded:0,blocked:'access'};}
 const risk=selected.filter(x=>x.quality?.critical).length;
 if(!confirm('Загрузить '+selected.length+' выбранных AI-иллюстраций только в ПУСТЫЕ сцены?'+
  (risk?' Среди них '+risk+' кадров с предупреждениями технической проверки — просмотри их особенно внимательно.':'')+
  ' Они не являются историческими фотодокументами. Ничего не будет опубликовано автоматически.'))return {uploaded:0,blocked:'not-approved'};
 uploading=true;sync();
 let uploaded=0,skipped=0,error='';
 try{
  const latest=await assets(current.project);
  const occupied=new Set(latest.clips||[]);
  for(const item of selected){
   if(!isSame(current)){error='Проект изменился. Оставшиеся кадры не отправлены.';break;}
   const scene=getModel().concepts?.[current.concept]?.scenes?.[item.index];
   if(!scene||getPrompt(scene,getModel().topic,item.index)!==item.prompt){
    error='Раскадровка изменилась. Оставшиеся кадры не отправлены.';break;
   }
   const key=current.concept+'-'+item.index;
   if(occupied.has(key)){skipped++;continue;}
   note('Загружаем проверенный AI-кадр в сцену '+(item.index+1)+'…');
   const query=new URLSearchParams({
    projectId:current.project,kind:'clip',conceptIndex:String(current.concept),
    index:String(item.index),ifAbsent:'1'
   });
   try{
    const response=await fetch('/api/video/render/upload?'+query,{
     method:'POST',
     headers:{'X-Video-Access':getCode(),'Content-Type':'image/png'},
     body:item.blob,cache:'no-store'
    });
    const result=await response.json().catch(()=>({}));
    if(response.status===409){skipped++;occupied.add(key);continue;}
    if(!response.ok)throw Error(result.error||'Сервер: '+response.status);
    uploaded++;occupied.add(key);
   }catch(problem){error=String(problem?.message||problem).slice(0,200);break;}
  }
  if(uploaded)await refreshAssets();
  note('AI-кадры: загружено '+uploaded+', пропущено '+skipped+
   (error?'. Остановлено: '+error:'.')+
   ' Проверь сюжет и визуальные ошибки перед финальным MP4.');
  if(uploaded)flash('Добавлено '+uploaded+' локальных AI-кадров, без платных запросов.');
 }catch(problem){error=String(problem?.message||problem).slice(0,200);note('Загрузка AI-кадров: '+error);}
 finally{uploading=false;releaseDrafts();}
 return {uploaded,skipped,error};
}
function stopAfterFrame(){
 if(!running)return;
 stop=true;sync();
 note('Останавливаем пакет после текущего кадра. Ничего не загружается на сервер.');
}
function clear({confirmClear=true}={}){
 if(running||uploading)return false;
 if(drafts.length&&confirmClear&&!confirm('Удалить неприменённые локальные AI-черновики из памяти браузера? Серверные материалы сохранятся.'))return false;
 releaseDrafts();
 note('Пакет сброшен. Существующие кадры и MP4 проекта не изменены.');
 return true;
}
function reset(){if(!running&&!uploading)clear({confirmClear:false});}
function init(options){
 getModel=options.getModel;getCode=options.getCode;askCode=options.askCode;
 refreshAssets=options.refreshAssets;flash=options.flash;
 $('local-image-batch-start')?.addEventListener('click',start);
 $('local-image-batch-stop')?.addEventListener('click',stopAfterFrame);
 $('local-image-batch-accept')?.addEventListener('click',accept);
 $('local-image-batch-clear')?.addEventListener('click',()=>clear());
 sync();
 note('До четырёх AI-черновиков за запуск. Сначала посмотреть, затем подтвердить загрузку.');
 const engine=global.__studioLocalImage;
 if(engine?.compatible)Promise.resolve(engine.compatible()).then(caps=>{
  if(running||drafts.length)return;
  note(caps.supported?
   '✓ WebGPU доступен. Рекомендация: '+(caps.recommendedBatchSize||MAX_BATCH)+
    ' кадр(а) за запуск. '+(caps.warning||'Это не гарантия успешной загрузки модели.') :
   'Локальная Janus недоступна: '+String(caps.reason||'браузер не поддерживается')+
    '. Используй бесплатный архив Commons.');
 }).catch(error=>{
  note('Не удалось оценить устройство: '+String(error?.message||error).slice(0,100));
 });
}
global.__studioImageBatch=Object.freeze({init,start,reroll,upscale,accept,clear,reset,sync,stopAfterFrame});
})(window);
