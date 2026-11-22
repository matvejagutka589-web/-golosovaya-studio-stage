// User interface for CPU-only MediaPipe person cutout -> FFmpeg 2.5D scene.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
let getModel=()=>({}),getCode=()=>'',refresh=async()=>{},flash=()=>{},askCode=()=>{};
let working=false,pending=null,pendingSlot=null,pendingProject=null,previewUrl=null,videoUrl=null,checking=false;
const scenes=()=>getModel().concepts?.[getModel().director]?.scenes||[];
function note(text){$('parallax-status').textContent=String(text).slice(0,320);}
function release(){
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 if(videoUrl)URL.revokeObjectURL(videoUrl);
 previewUrl=null;videoUrl=null;pending=null;pendingSlot=null;pendingProject=null;
 $('parallax-cutout').hidden=true;$('parallax-video').hidden=true;
 $('parallax-save').disabled=true;
}
function sync(){
 const picker=$('parallax-scene');if(!picker)return;
 const previous=picker.value;picker.replaceChildren();
 for(const [i] of scenes().entries()){
  const option=document.createElement('option');option.value=String(i);option.textContent='Сцена '+(i+1);
  picker.append(option);
 }
 if(previous!==''&&Number.isInteger(Number(previous))&&Number(previous)>=0&&Number(previous)<scenes().length)
  picker.value=previous;
 else if(scenes().length)picker.value='0';
 $('parallax-isolate').disabled=working||!scenes().length||!global.__studioPersonCutout?.supported?.();
 $('parallax-save').disabled=working||!pending||pendingProject!==getModel().id;
 if(working)$('parallax-revert').disabled=true;
}
async function isolate(){
 if(working)return;
 const model=getModel(),slot=Number($('parallax-scene').value);
 if(!model.id||!Number.isInteger(slot)||slot<0||slot>=scenes().length)return flash('Сначала создай раскадровку.');
 if(!getCode())return askCode();
 if(!global.__studioPersonCutout?.supported?.())return note('Этому браузеру недоступен Canvas. Используй архив или обычное приближение.');
 if(!confirm('Запустить бесплатную MediaPipe для выделения человека? Браузер загрузит около 250 КБ весов и библиотеку обработки.'))return;
 working=true;release();sync();note('Получаем исходный кадр из Studio…');
 try{
  const q=new URLSearchParams({projectId:model.id,conceptIndex:String(model.director),sceneIndex:String(slot)});
  const response=await fetch('/api/video/render/parallax-source?'+q,{
   headers:{'X-Video-Access':getCode()},cache:'no-store'
  });
  if(!response.ok){
   const err=await response.json().catch(()=>({}));
   throw Error(err.error||'Нужен исходный JPG/PNG, уже загруженный в сцену.');
  }
  const original=await response.blob();
  const cut=await global.__studioPersonCutout.cutout(original,{progress:note});
  if(getModel().id!==model.id||getModel().director!==model.director){
   note('Проект сменился. Результат не сохранён.');return;
  }
  pending=cut.blob;pendingSlot=slot;pendingProject=model.id;
  previewUrl=URL.createObjectURL(pending);
  $('parallax-cutout').src=previewUrl;$('parallax-cutout').hidden=false;
  note('Вырезан человек: '+cut.subjectPercent+'% кадра. Проверь контур и нажми «Собрать MP4». Движение будет мягким и без артикуляции тела.');
 }catch(error){note('Не удалось выделить человека: '+String(error?.message||error).slice(0,240));}
 finally{working=false;sync();}
}
async function checkOriginal(){
 if(working||checking||!getCode()||!getModel()?.id||!scenes().length)return;
 const model=getModel(),index=Number($('parallax-scene').value);
 if(!Number.isInteger(index)||index<0||index>=scenes().length)return;
 checking=true;
 try{
  const q=new URLSearchParams({projectId:model.id,conceptIndex:String(model.director),sceneIndex:String(index)});
  const response=await fetch('/api/video/render/parallax-status?'+q,{
   headers:{'X-Video-Access':getCode()},cache:'no-store'
  });
  const result=await response.json().catch(()=>({}));
  if(model.id===getModel().id&&index===Number($('parallax-scene').value))
   $('parallax-revert').disabled=!response.ok||!result.hasOriginal;
 }catch{$('parallax-revert').disabled=true;}
 finally{checking=false;}
}
async function revert(){
 if(working||!getCode())return;
 const model=getModel(),slot=Number($('parallax-scene').value);
 if(!confirm('Восстановить исходную фотографию в сцене '+(slot+1)+'? Промежуточная 2.5D-анимация будет убрана из активного монтажа, готовые финальные MP4 сохранятся.'))return;
 working=true;sync();note('Восстанавливаем исходную фотографию…');
 try{
  const q=new URLSearchParams({projectId:model.id,conceptIndex:String(model.director),sceneIndex:String(slot)});
  const response=await fetch('/api/video/render/parallax-revert?'+q,{
   method:'POST',headers:{'X-Video-Access':getCode()},cache:'no-store'
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error||'Ошибка возврата '+response.status);
  release();
  await refresh();
  note('✓ Исходный '+result.restoredFormat.toUpperCase()+' восстановлен. Сведения об источнике и готовые финальные видео сохранены.');
  flash('Исходный кадр возвращён без повторной загрузки.');
 }catch(error){note('Не удалось восстановить кадр: '+String(error.message).slice(0,190));}
 finally{working=false;sync();checkOriginal().catch(()=>{});}
}
async function save(){
 if(working||!pending||pendingProject!==getModel().id)return;
 if(!getCode())return askCode();
 const model=getModel(),slot=pendingSlot,duration=Number($('parallax-duration').value);
 if(!Number.isInteger(slot)||slot<0||slot>=scenes().length)return flash('Проект или сцена изменились.');
 if(!confirm('FFmpeg создаст '+duration+'-секундный 2.5D MP4, заменив исходный кадр в активной сцене. Оригинальный JPG/PNG останется сохранённым. Продолжить?'))return;
 working=true;sync();note('FFmpeg независимо двигает человека и размытый фон. Создаём настоящий MP4 на CPU…');
 try{
  const q=new URLSearchParams({projectId:model.id,conceptIndex:String(model.director),sceneIndex:String(slot),duration:String(duration)});
  const response=await fetch('/api/video/render/parallax-submit?'+q,{
   method:'POST',headers:{'X-Video-Access':getCode(),'Content-Type':'image/png'},
   body:pending,cache:'no-store'
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Ошибка FFmpeg '+response.status);
  release();
  if(getModel().id!==model.id){note('Видео сохранено, но проект уже изменён.');return;}
  await refresh();
  note('✓ 2.5D-анимация готова: '+data.seconds.toFixed(1)+' сек., MP4 '+Math.round(data.bytes/1024)+' КБ. Человек движется отдельно от фона.');
  flash('2.5D MP4 добавлен в выбранную сцену — без платных API.');
  checkOriginal().catch(()=>{});
  const preview=await fetch('/api/video/render/parallax-preview?'+q,{headers:{'X-Video-Access':getCode()},cache:'no-store'});
  if(preview.ok){
   videoUrl=URL.createObjectURL(await preview.blob());
   $('parallax-video').src=videoUrl;$('parallax-video').hidden=false;
  }
 }catch(error){note('2.5D MP4 не создан: '+String(error?.message||error).slice(0,240));}
 finally{working=false;sync();checkOriginal().catch(()=>{});}
}
function reset(){if(working)return;release();$('parallax-revert').disabled=true;note('Загрузи JPG/PNG в сцену и выбери её. Модель не загружается до нажатия кнопки.');sync();}
function init(options){
 getModel=options.getModel;getCode=options.getCode;refresh=options.refreshAssets;flash=options.flash;askCode=options.askCode;
 $('parallax-isolate').addEventListener('click',isolate);
 $('parallax-save').addEventListener('click',save);
 $('parallax-revert').addEventListener('click',revert);
 $('parallax-scene').addEventListener('change',()=>{if(pending&&pendingSlot!==Number($('parallax-scene').value))release();$('parallax-revert').disabled=true;sync();checkOriginal().catch(()=>{});});
 sync();checkOriginal().catch(()=>{});
 if(!global.__studioPersonCutout?.supported?.())note('Нет поддержки Canvas/CreateImageBitmap. Этот режим недоступен; FFmpeg-камера и архив работают.');
}
global.__studioParallaxUI=Object.freeze({init,sync,reset});
})(window);
