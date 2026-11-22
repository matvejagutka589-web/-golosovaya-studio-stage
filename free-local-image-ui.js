// UI for explicitly opt-in browser-local Janus image creation.
// Existing Commons/upload flows remain primary and always usable.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
let model=()=>({}),getCode=()=>'',refresh=async()=>{},flash=()=>{},askCode=()=>{};
let pending=null,pendingScene=null,pendingProject=null,previewUrl=null,working=false,readyDevice=false;
const scenes=()=>model().concepts?.[model().director]?.scenes||[];
function note(text){$('local-image-status').textContent=String(text).slice(0,240);}
function dispose(){
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 previewUrl=null;pending=null;pendingScene=null;pendingProject=null;
 $('local-image-preview').hidden=true;$('local-image-preview').removeAttribute('src');
 $('local-image-apply').disabled=true;
}
function sync(){
 if(!$('local-image-scene'))return;
 const picker=$('local-image-scene'),old=Number(picker.value);
 picker.replaceChildren();
 for(const [i] of scenes().entries()){
  const opt=document.createElement('option');opt.value=String(i);opt.textContent='Сцена '+(i+1);
  picker.append(opt);
 }
 picker.value=Number.isInteger(old)&&old>=0&&old<scenes().length?String(old):'0';
 if(scenes().length){
  const selected=scenes()[Number(picker.value)];
  const raw=selected?.prompt||selected?.shot||'';
  if(!$('local-image-prompt').value)$('local-image-prompt').value=String(raw).slice(0,450);
 }
 $('local-image-generate').disabled=working||!readyDevice||scenes().length===0;
 $('local-image-apply').disabled=working||!pending||pendingProject!==model().id;
}
async function checkDevice(){
 const engine=global.__studioLocalImage;
 if(!engine){note('Локальный генератор не загрузился. Архивный поиск продолжает работать.');return;}
 note('Проверяем WebGPU и совместимость видеокарты…');
 try{
  const caps=await engine.compatible();
  readyDevice=Boolean(caps.supported);
  if(!caps.supported)note('Недоступно: '+caps.reason);
  else{
   const memory=caps.deviceMemory?(' · память устройства: примерно '+caps.deviceMemory+' ГБ'):'';
   note('WebGPU доступен'+memory+'. Janus требует ~2.4 ГБ скачивания и много памяти. '+
     (caps.warning?'⚠ '+caps.warning+' ':'')+
     (caps.recommendedBatchSize===1?'На этом устройстве рекомендуем не больше одного кадра за запуск. ':'')+
     'Модель скачивается только по твоей команде.');
  }
 }catch(error){readyDevice=false;note('Не удалось проверить WebGPU: '+String(error.message).slice(0,155));}
 sync();
}
async function generate(){
 const engine=global.__studioLocalImage;
 if(working||!engine||!readyDevice)return;
 const current=model(),slot=Number($('local-image-scene').value);
 if(!current?.id||!Number.isInteger(slot)||slot<0||slot>=scenes().length)return flash('Сначала создай сцены раскадровки.');
 const prompt=$('local-image-prompt').value.replace(/\s+/g,' ').trim().slice(0,450);
 if(prompt.length<15)return flash('Опиши изображение подробнее — хотя бы 15 символов.');
 if(engine.status()!=='ready'&&!confirm('Локальная Janus-Pro-1B скачает около 2.4 ГБ на это устройство. На Android возможны зависание или нехватка памяти. Продолжить?'))return;
 working=true;dispose();sync();
 try{
  const result=await engine.generate({prompt,onProgress:note});
  if(current.id!==model().id||current.director!==model().director){note('Проект изменился: новый кадр не применён.');return;}
  pending=result.blob;pendingScene=slot;pendingProject=current.id;
  previewUrl=URL.createObjectURL(pending);
  const preview=$('local-image-preview');preview.src=previewUrl;preview.hidden=false;
  note('AI-кадр готов локально (исходное разрешение '+result.nativeWidth+'×'+result.nativeHeight+'). Проверь его и нажми «Добавить в сцену».');
 }catch(error){note('Janus: '+String(error?.message||error).slice(0,200));}
 finally{working=false;sync();}
}
async function apply(){
 if(working||!pending||pendingProject!==model().id)return;
 if(!getCode())return askCode();
 const current=model(),slot=pendingScene,blob=pending;
 if(!Number.isInteger(slot)||slot<0||slot>=scenes().length)return flash('Сцена проекта изменилась. Создай новый кадр.');
 if(!confirm('Применить этот экспериментальный AI-кадр к сцене '+(slot+1)+'? Если там уже есть фото или MP4, Studio заменит его в активном монтаже.'))return;
 working=true;sync();note('Загружаем подтверждённый кадр в проект Studio…');
 try{
  const projectId=current.id;
  const query=new URLSearchParams({projectId,kind:'clip',conceptIndex:String(current.director),index:String(slot)});
  const response=await fetch('/api/video/render/upload?'+query,{
   method:'POST',headers:{'X-Video-Access':getCode(),'Content-Type':'image/png'},
   body:blob,cache:'no-store'
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error||'HTTP '+response.status);
  if(model().id!==projectId){note('Кадр сохранён, но проект сменился.');return;}
  dispose();
  await refresh();
  note('✓ AI-изображение применено к сцене '+(slot+1)+'. FFmpeg добавит движение камеры при монтаже.');
  flash('Локальный AI-кадр добавлен без платных API.');
 }catch(error){note('Не удалось сохранить кадр: '+String(error.message).slice(0,170));}
 finally{working=false;sync();}
}
function reset(){if(working)return;dispose();$('local-image-prompt').value='';sync();}
function init(options){
 model=options.getModel;getCode=options.getCode;refresh=options.refreshAssets;flash=options.flash;askCode=options.askCode;
 $('local-image-check').addEventListener('click',checkDevice);
 $('local-image-generate').addEventListener('click',generate);
 $('local-image-apply').addEventListener('click',apply);
 $('local-image-scene').addEventListener('change',()=>{
  if(pending&&pendingScene!==Number($('local-image-scene').value))dispose();
  const current=scenes()[Number($('local-image-scene').value)];
  $('local-image-prompt').value=String(current?.prompt||current?.shot||'').slice(0,450);
  sync();
 });
 sync();
 // Compatibility check loads NO weights and makes NO paid inference calls.
 checkDevice().catch(()=>{});
}
global.__studioLocalImageUI=Object.freeze({init,sync,reset,checkDevice});
})(window);
