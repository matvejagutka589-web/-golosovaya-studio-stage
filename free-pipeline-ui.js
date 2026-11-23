// Free-only production orchestrator. One approval -> original soundtrack
// (optional) -> Whisper subtitles + FFmpeg via the existing protected endpoint.
// Missing archival images are proposed for human factual/license review.
(function(global){
'use strict';
const byId=id=>document.getElementById(id);
let getModel=()=>({}),getCode=()=>'',refreshAssets=async()=>{},
 autoSubmit=async()=>false,persist=()=>{},flash=()=>{},askCode=()=>{};
let busy=false,review=null,previewMessage='';
function status(message){
 previewMessage=String(message).slice(0,400);
 const target=byId('free-pipeline-status');
 if(target)target.textContent=previewMessage;
}
function ensureSame(project,concept){
 const model=getModel();
 if(model.id!==project||model.director!==concept)
  throw Error('Проект или раскадровка изменились. Конвейер остановлен без монтажа.');
}
async function request(endpoint,project,options){
 const response=await fetch('/api/video/'+endpoint+'?'+new URLSearchParams({projectId:project}),{
  ...options,cache:'no-store',headers:{
   'X-Video-Access':getCode(),
   ...(options?.body?{'Content-Type':'application/json'}:{})
  }
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(String(data.error||'Ошибка Studio HTTP '+response.status).slice(0,210));
 return data;
}
function sync(){
 const button=byId('free-pipeline-start');
 if(button)button.disabled=busy;
}
function option(key,defaultValue=false){
 const node=byId(key);
 return node?Boolean(node.checked):defaultValue;
}
function activeJob(job){
 return ['SPEAKING','TRANSCRIBING','QUEUED','PROCESSING','RENDERING','RUNNING'].includes(job?.status);
}
async function prepare({alreadyApproved=false}={}){
 if(busy)return false;
 const m=getModel(),project=m.id,concept=m.director,scenes=m.concepts?.[concept]?.scenes||[];
 if(!project||!scenes.length||scenes.length>10){
  status('Нужна раскадровка из 1–10 сцен. Создай её перед автоконвейером.');return false;
 }
 if(!getCode()){askCode();return false;}
 if((/^(?:Шаблон|ИИ · локальная Qwen3)/.test(String(m.scriptOrigin||'')))&&!m.factsReviewed){
  status('Сначала проверь исторические факты на вкладке «Сценарий» и подтверди содержание перед монтажом.');return false;
 }
 if(m.topicTemplateBase&&String(m.script||'').trim()===String(m.topicTemplateBase).trim()){
  status('Нельзя монтировать неотредактированный шаблон без фактического содержания.');return false;
 }
 if(!alreadyApproved&&!confirm('Запустить бесплатный конвейер для '+scenes.length+' сцен? При необходимости Studio предложит лицензированные архивные кадры на проверку. Если включены оригинальные иллюстрации, Studio заполнит пустые сцены рисунками (НЕ архивными фото). Затем создаст фон, субтитры и MP4. Ничего не публикуется автоматически.'))return false;
 busy=true;sync();
 try{
  status('1/4 · Проверяем озвучку, сцены и лимиты проекта…');
  let [assets,job]=await Promise.all([
   request('render/assets',project),
   request('render/status',project)
  ]);
  ensureSame(project,concept);
  if(activeJob(job))throw Error('Монтаж уже выполняется. Дождись готового MP4.');
  if(Number(job.attempts||0)>=3)throw Error('Исчерпано три попытки монтажа. Исходный проект сохранён.');
  const missing=scenes.map((_,i)=>i).filter(i=>!assets.clips?.includes(concept+'-'+i));

  if(missing.length&&option('free-pipeline-original-art')){
   // User opted into non-archival ART in the same one-click approval.
   // We never replace existing files or masquerade art as historic evidence.
   if(!assets.voice||assets.voiceSource==='espeak-ng'){
    status('Прежде чем создавать иллюстрации и MP4, добавь качественную озвучку из «Голосовой».');
    return false;
   }
   for(const index of missing){
    ensureSame(project,concept);
    status('2/5 · Иллюстрация '+(index+1)+' из '+scenes.length+'; локальный SVG/FFmpeg без AI API…');
    const scene=scenes[index]||{};
    const art=await request('free/illustration',project,{
     method:'POST',body:JSON.stringify({conceptIndex:concept,sceneIndex:index,
      topic:String(m.topic||'').slice(0,180),
      sceneHint:String(scene.archiveQuery||scene.shot||scene.prompt||'').slice(0,260)})
    });
    if(!art.ok||art.source!=='original-illustration'||art.externalAIRequests!==0)
     throw Error('Нельзя подтвердить бесплатный источник иллюстрации для сцены '+(index+1));
   }
   assets=await request('render/assets',project);
   if(scenes.some((_,i)=>!assets.clips?.includes(concept+'-'+i)))
    throw Error('После подготовки иллюстраций не все сцены доступны');
   status('✓ Все пустые сцены заполнены оригинальными художественными кадрами. Продолжаем сборку.');
  }else if(missing.length){
   const commons=global.__studioCommons;
   if(typeof commons?.suggestScenes!=='function')throw Error('Модуль поиска архива недоступен');
   review={project,concept,sceneCount:scenes.length};
   status('2/4 · Подбираем изображения для '+missing.length+' пустых сцен. Перед импортом проверь фото и источники.');
   const result=await commons.suggestScenes();
   ensureSame(project,concept);
   if(!result||!result.found){
    status('Подходящих архивных кадров пока не найдено. Уточни запросы и загрузи свои фото. Остальные материалы сохранены.');
    review=null;return false;
   }
   // The existing archive UI requires a second, explicit import approval.
   // Do not silently publish uncertain history photos.
   const auto=byId('commons-auto-render');
   if(auto)auto.checked=Boolean(assets.voice&&assets.voiceSource!=='espeak-ng'&&result.found===missing.length);
   byId('commons-smart-panel')?.scrollIntoView?.({block:'start',behavior:'smooth'});
   status('Подобрано '+result.found+' из '+missing.length+' сцен. Проверь каждый кадр и нажми «Применить подобранные кадры». Неподтверждённые изображения не загружаются.');
   return false;
  }
  review=null;
  const hasGoodVoice=assets.voice&&assets.voiceSource!=='espeak-ng';
  const explicitRobot=option('render-allow-test-voice')&&Boolean(getModel().script?.trim());
  if(!hasGoodVoice&&!explicitRobot){
   status('Нужна качественная озвучка. Передай её из «Голосовой» или загрузи MP3/WAV; тестового робота мы не включаем автоматически.');
   return false;
  }
  if(assets.voiceSource==='espeak-ng'&&!option('render-allow-test-voice')){
   status('Выбрана тестовая роботизированная озвучка. Для коммерческого ролика замени её качественным голосом.');
   return false;
  }
  // Optional device-only MediaPipe portrait cutout + FFmpeg 2.5D.
  // Checkbox is off by default; do not silently animate archival portraits,
  // and never overwrite existing MP4 footage. If a photo contains no
  // segmentable person, the existing 2D FFmpeg camera treatment remains.
  let animationSummary='';
  if(option('free-pipeline-animate')){
   const parallax=global.__studioParallaxUI;
   if(!parallax?.runBatch||!global.__studioPersonCutout?.supported?.()){
    animationSummary='2.5D недоступна на этом устройстве; FFmpeg использует обычное движение камеры.';
   }else if(!Object.entries(assets.clipFormats||{}).some(([key,format])=>
      key.startsWith(concept+'-')&&(format==='jpg'||format==='png'))){
    animationSummary='Нет статичных JPG/PNG для 2.5D. Готовые видеоклипы не изменены.';
   }else{
    status('3/5 · Выделяем людей локальной MediaPipe. Исходники и готовые MP4 сохраняются…');
    const summary=await parallax.runBatch({alreadyApproved:true});
    ensureSame(project,concept);
    const issue=String(summary?.blocked||'');
    if(issue==='busy'||/остановлен|останавливаем|проект изменил|сервер занят|лимит обработки/i.test(issue))
     throw Error('Пакетная анимация остановлена без запуска финального монтажа: '+issue);
    animationSummary='2.5D: '+(summary?.done||0)+' MP4, '+(summary?.failed||0)+
     ' неподходящих или ошибочных сцен. Остальные фото сохранят стандартное движение камеры.';
   }
   status(animationSummary);
  }
  const wantMusic=option('free-pipeline-music',true);
  if(wantMusic){
   status('3/4 · Проверяем музыку…');
   if(!assets.music){
    const mood=byId('free-music-mood')?.value||'tension';
    const duration=Math.max(12,Math.min(65,Math.round(Number(m.duration)||40)));
    const seed=Number(byId('free-music-variant')?.value||17);
    const music=await request('free/music',project,{
     method:'POST',body:JSON.stringify({mood,duration,seed,replace:false})
    });
    ensureSame(project,concept);
    if(!music.ok||music.externalAIRequests!==0)
     throw Error('Не удалось подтвердить бесплатное создание фоновой музыки');
    status('✓ Оригинальная музыка создана на CPU и сохранена.');
   }
   const select=byId('render-music-source');
   if(select)select.value='uploaded';
   m.renderOptions={...(m.renderOptions||{}),musicMode:'uploaded'};
   persist();
  }
  ensureSame(project,concept);
  status('4/5 · Запускаем Whisper и FFmpeg. Готовый MP4 появится в блоке результата…');
  await refreshAssets();
  ensureSame(project,concept);
  const launched=await autoSubmit({alreadyApproved:true});
  if(launched===true){
   status('✓ Автоматический монтаж запущен. Studio сама создаст SRT и MP4. '+animationSummary+' Проверяй результат внизу страницы.');
   return true;
  }
  status('Монтаж не запущен. Проверь сообщение Studio и готовность озвучки/кадров.');
  return false;
 }catch(error){
  status('Автоконвейер: '+String(error?.message||error).slice(0,260));
  return false;
 }finally{busy=false;sync();}
}
async function afterArchive(options={}){
 const r=review,m=getModel();
 review=null;
 if(r&&m.id===r.project&&m.director===r.concept){
  status('Все архивные кадры импортированы и одобрены. Продолжаем бесплатный конвейер…');
  return prepare({alreadyApproved:true});
 }
 // Preserve existing archive behaviour for a manually initiated import.
 return autoSubmit(options);
}
function reset(){
 review=null;
 status('Готово к запуску. Неиспользуемые платные AI API не включатся.');
 sync();
}
function init(options={}){
 getModel=options.getModel;getCode=options.getCode;
 refreshAssets=options.refreshAssets;autoSubmit=options.autoSubmit;
 persist=options.persist||(()=>{});flash=options.flash||(()=>{});
 askCode=options.askCode||(()=>{});
 byId('free-pipeline-start')?.addEventListener('click',()=>prepare());
 reset();
}
global.__studioAutopilot=Object.freeze({init,prepare,afterArchive,reset,sync});
})(window);
