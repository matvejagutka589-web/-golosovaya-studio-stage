// Lightweight archival-media browser. No third-party API keys are used.
// The Studio backend rechecks each file's license before it can be imported.
(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const BASE='/api/video/free/commons/';
let getModel=()=>({}),refreshAssets=async()=>{},autoAssemble=async()=>{},flash=()=>{},items=[],busy=false,assets={clips:[]},suggestions=[],videos=[];
const auth=()=>sessionStorage.getItem('golosovaya-video-access-code')||'';
const sceneKey=i=>getModel().director+'-'+i;
const plan=()=>getModel().concepts?.[getModel().director]?.scenes||[];
const status=s=>{const el=byId('commons-status');if(el)el.textContent=String(s).slice(0,280);};
async function request(route,init={}){
 if(!auth()){byId('ai-code-open')?.click();throw Error('Сначала введи код закрытой Studio');}
 const response=await fetch(BASE+route,{...init,
  headers:{'X-Video-Access':auth(),...(init.body?{'Content-Type':'application/json'}:{})},cache:'no-store'});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Сервис архива: HTTP '+response.status);
 return data;
}
async function sync({refresh=true}={}){
 if(refresh){
  try{
   const m=getModel();
   if(m.id)assets=await fetch('/api/video/render/assets?'+new URLSearchParams({projectId:m.id}),{
    headers:{'X-Video-Access':auth()},cache:'no-store'
   }).then(r=>r.ok?r.json():{clips:[]});
  }catch{assets={clips:[]};}
 }
 const pick=byId('commons-scene');if(!pick)return;
 const old=Number(pick.value);
 pick.replaceChildren();
 for(const [i] of plan().entries()){
  const opt=document.createElement('option');opt.value=String(i);opt.textContent='Сцена '+(i+1);pick.append(opt);
 }
 pick.value=Number.isInteger(old)&&old>=0&&old<plan().length?String(old):'0';
 byId('commons-search').disabled=busy;
 if(byId('commons-video-search'))byId('commons-video-search').disabled=busy;
 byId('commons-fill').disabled=busy||!items.length||!plan().some((_,i)=>!assets.clips?.includes(sceneKey(i)));
 byId('commons-credits').disabled=busy;
 byId('commons-smart').disabled=busy||!plan().length;
 if(byId('commons-illustrate'))byId('commons-illustrate').disabled=busy||!plan().length;
 byId('commons-smart-apply').disabled=busy||!suggestions.some(x=>x.match&&x.accepted);
}
function draw(){
 const root=byId('commons-results');root.replaceChildren();
 for(const item of items){
  const div=document.createElement('div');div.style.cssText='display:flex;flex-direction:column;gap:7px;padding:9px;border-radius:10px;background:#0d1711;border:1px solid #344937';
  const picture=document.createElement('img');picture.loading='lazy';picture.decoding='async';
  picture.alt=item.title;picture.style.cssText='width:100%;height:125px;object-fit:cover;border-radius:7px';
  if(typeof item.thumbUrl==='string'&&/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(item.thumbUrl))picture.src=item.thumbUrl;
  const name=document.createElement('small');name.textContent=item.title.replace(/^File:/,'').slice(0,78);name.style.cssText='overflow-wrap:anywhere;color:#cadbc6';
  const link=document.createElement('a');link.href=item.pageUrl;link.textContent=item.license+' · источник';link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='font-size:10px;color:#9fcea5';
  const select=document.createElement('button');select.type='button';select.className='ghost-btn';select.textContent='Использовать кадр';select.disabled=busy;
  select.addEventListener('click',()=>add(item,Number(byId('commons-scene').value)));
  div.append(picture,name,link,select);root.append(div);
 }
}
async function search(){
 if(busy)return;
 const query=(byId('commons-query').value||getModel().topic||'').trim().slice(0,130);
 if(query.length<3)return flash('Для архива укажи тему от трёх символов.');
 busy=true;await sync({refresh:false});status('Поиск архивных материалов и проверка открытых лицензий…');
 try{
  const result=await request('search?'+new URLSearchParams({q:query}));
  items=Array.isArray(result.items)?result.items.slice(0,12):[];
  draw();
  status(items.length?'Найдено '+items.length+' архивных фото: public domain, CC0 или CC BY (с указанием автора). Выбери кадр и сцену.':'Фото с разрешёнными метками не найдены. Попробуй более общую тему или английские ключевые слова.');
 }catch(error){items=[];draw();status('Ошибка поиска: '+error.message);}
 finally{busy=false;await sync({refresh:false});}
}
async function add(item,index,{automatic=false}={}){
 if(!automatic&&busy)return false;
 if(!Number.isInteger(index)||index<0||index>=plan().length)return false;
 const existing=assets.clips?.includes(sceneKey(index));
 if(existing&&automatic)return false;
 const planner=window.__studioArchivePlan;
 const relevance=planner?.evaluate?.(item,planner.queryFor(plan()[index],getModel().topic),getModel().topic);
 if(automatic&&relevance&&!relevance.matched){
  status('Сцена '+(index+1)+': архивный файл отклонён — '+relevance.reason);return false;
 }
 if(!automatic&&relevance&&!relevance.matched&&!confirm('ВНИМАНИЕ: название фото не подтверждает соответствие сюжету. '+relevance.reason+'. Импортировать вручную?'))return false;
 if(existing&&!automatic&&!confirm('Сцена '+(index+1)+' уже содержит кадр. Заменить его архивной фотографией?'))return false;
 if(!automatic){busy=true;await sync({refresh:false});}
 status('Загружаем архивный кадр для сцены '+(index+1)+'…');
 try{
  await request('import',{method:'POST',body:JSON.stringify({
   projectId:getModel().id,conceptIndex:getModel().director,sceneIndex:index,
   title:item.title,replace:Boolean(existing&&!automatic)
  })});
  if(!automatic){await sync();await refreshAssets();}
  status('✓ Архивное фото добавлено в сцену '+(index+1)+'. Лицензия и источник сохранены.');
  return true;
 }catch(error){status('Сцена '+(index+1)+': '+error.message);return false;}
 finally{if(!automatic){busy=false;await sync({refresh:false});}}
}
async function fill(){
 // Never fill scene slots by search ranking alone. Preview relevant photos
 // and require explicit per-image acceptance first.
 await suggestScenes();
 status('Подбор готов: отметь только те фотографии, которые действительно соответствуют сценам.');
}

async function illustrateEmptyScenes(){
 if(busy)return;
 if(!auth()){byId('ai-code-open')?.click();return;}
 await sync();
 const m=getModel(),scenes=plan(),missing=scenes.map((scene,index)=>({scene,index})).filter(x=>!assets.clips?.includes(sceneKey(x.index)));
 if(!missing.length)return flash('Все сцены уже заполнены. Исходники сохраняем.');
 if(!confirm('Создать '+missing.length+' оригинальных тематических иллюстраций бесплатно? Это НЕ подлинные архивные фотографии и НЕ нейросетевая генерация. Загруженные файлы не заменяются.'))return;
 busy=true;await sync({refresh:false});
 let success=0,failed='';
 try{
  for(const {scene,index} of missing){
   status('Рисуем оригинальный кадр '+(index+1)+' из '+scenes.length+' — без API и платных моделей');
   const response=await fetch('/api/video/free/illustration?'+new URLSearchParams({projectId:m.id}),{
    method:'POST',cache:'no-store',
    headers:{'X-Video-Access':auth(),'Content-Type':'application/json'},
    body:JSON.stringify({conceptIndex:m.director,sceneIndex:index,
      topic:String(m.topic||'').slice(0,180),
      sceneHint:String(scene.shot||scene.prompt||scene.archiveQuery||'').slice(0,260)})
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok||data.source!=='original-illustration'){
    failed=String(data.error||'Не удалось создать иллюстрацию').slice(0,150);break;
   }
   success++;assets.clips.push(sceneKey(index));
  }
  await sync();await refreshAssets();
  if(!failed&&byId('commons-auto-render')?.checked&&assets.voice&&assets.voiceSource!=='espeak-ng'&&
     scenes.every((_,index)=>assets.clips?.includes(sceneKey(index)))){
   status('Тематические кадры готовы. Запускаем сборку MP4…');
   await autoAssemble({alreadyApproved:true});
  }else{
   status('Сделано '+success+' из '+missing.length+' оригинальных иллюстраций.'+
    (failed?' Остановлено: '+failed+'.':'')+
    ' Они не заменяют исторические фотодокументы.');
  }
 }catch(error){status('Иллюстрация: '+String(error.message||error).slice(0,170));}
 finally{busy=false;await sync({refresh:false});}
}

function motionStatus(message){
 const el=byId('commons-video-status');
 if(el)el.textContent=String(message||'').slice(0,290);
}
async function videoRequest(route,init={}){
 if(!auth()){byId('ai-code-open')?.click();throw Error('Сначала введи код Studio');}
 const response=await fetch('/api/video/free/commons-video/'+route,{
  ...init,headers:{'X-Video-Access':auth(),
   ...(init.body?{'Content-Type':'application/json'}:{})},cache:'no-store'});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(payload.error||'Ошибка импорта хроники '+response.status);
 return payload;
}
function drawVideos(){
 const root=byId('commons-video-results');if(!root)return;
 root.replaceChildren();
 for(const v of videos){
  const card=document.createElement('div');
  card.style.cssText='border:1px solid #36503b;border-radius:10px;padding:10px;display:grid;gap:8px;background:#101d16';
  const title=document.createElement('strong');
  title.textContent=v.title.replace(/^File:/,'').slice(0,130);
  title.style.cssText='font-size:12px;overflow-wrap:anywhere;color:#d9ead4';
  const note=document.createElement('small');
  note.textContent=(v.description||'Описание видео не установлено').slice(0,180);
  note.style.cssText='font-size:10px;color:#bdc8b5';
  const source=document.createElement('a');
  source.href=v.sourceUrl;source.target='_blank';source.rel='noopener noreferrer';
  source.textContent='▶ Посмотреть оригинал · '+v.license+' · '+(v.sizeBytes/1024/1024).toFixed(1)+' МБ';
  source.style.cssText='font-size:11px;color:#a1d8ad';
  const approval=document.createElement('label');
  approval.style.cssText='display:flex;align-items:center;gap:8px;font-size:11px;color:#dcebd6;line-height:1.4';
  const check=document.createElement('input');check.type='checkbox';
  approval.append(check,document.createTextNode('Я просмотрел оригинал и подтвердил соответствие сюжету и сцене'));
  const btn=document.createElement('button');btn.type='button';btn.className='ghost-btn';
  btn.textContent='Импортировать 4 секунды видео';btn.disabled=true;
  check.addEventListener('change',()=>{btn.disabled=!check.checked||busy;});
  btn.addEventListener('click',async()=>{
   if(!check.checked||busy)return;
   const index=Number(byId('commons-scene')?.value);
   const current=plan();
   if(!Number.isInteger(index)||index<0||index>=current.length)
    return motionStatus('Сначала выбери сцену для хроники');
   const existing=assets.clips?.includes(sceneKey(index));
   if(existing&&!confirm('В сцене уже есть изображение или ролик. Заменить его выбранной хроникой?'))return;
   const start=Number(byId('commons-video-start')?.value||0);
   if(!Number.isFinite(start)||start<0||start>100)
    return motionStatus('Начало отрывка должно быть от 0 до 100 секунд');
   busy=true;btn.disabled=true;await sync({refresh:false});
   motionStatus('Загружаем лицензированную кинохронику, преобразуем WebM/OGV в MP4 без платного API…');
   try{
    const response=await videoRequest('import',{method:'POST',body:JSON.stringify({
     projectId:getModel().id,conceptIndex:getModel().director,
     sceneIndex:index,title:v.title,replace:Boolean(existing),
     confirmedHistoricalContext:true,startSeconds:start,clipSeconds:4,
     framingMode:byId('commons-video-fill')?.checked?'fill':'preserve'
    })});
    await sync();await refreshAssets();
    motionStatus('✓ В сцену '+(index+1)+' добавлено '+response.duration.toFixed(1)+
     ' сек. настоящей хроники. Звук оригинала удалён; автор и лицензия сохранены.');
    check.checked=false;
   }catch(error){motionStatus(String(error.message).slice(0,220));}
   finally{busy=false;await sync({refresh:false});}
  });
  card.append(title,note,source,approval,btn);root.append(card);
 }
}
async function searchVideos(){
 if(busy)return;
 const query=String(byId('commons-video-query')?.value||getModel().topic||'').trim().slice(0,125);
 if(query.length<3)return motionStatus('Напиши тему хроники, например Gagarin Universal Newsreel');
 busy=true;await sync({refresh:false});
 motionStatus('Ищем только видео с разрешённой лицензией на Wikimedia Commons…');
 try{
  const result=await videoRequest('search?'+new URLSearchParams({q:query}));
  videos=Array.isArray(result.items)?result.items.slice(0,9):[];
  drawVideos();
  motionStatus(videos.length?'Найдено '+videos.length+
   ' видеозаписей. Просмотри оригинал и проверь событие перед импортом.':
   'Доступная хроника не найдена; попробуй другой запрос. Рисунки не выдаются за съёмку.');
 }catch(error){videos=[];drawVideos();motionStatus('Ошибка архива видео: '+String(error.message).slice(0,210));}
 finally{busy=false;await sync({refresh:false});}
}
function resetSuggestions(){
 suggestions=[];
 const panel=byId('commons-smart-panel');if(panel)panel.hidden=true;
 byId('commons-smart-results')?.replaceChildren();
 if(byId('commons-smart-apply'))byId('commons-smart-apply').disabled=true;
}
function drawSuggestions(){
 const root=byId('commons-smart-results');root.replaceChildren();
 byId('commons-smart-panel').hidden=false;
 for(const suggestion of suggestions){
  const card=document.createElement('div');
  card.style.cssText='display:flex;flex-direction:column;gap:7px;padding:10px;border-radius:10px;background:#101d16;border:1px solid #37513d';
  const heading=document.createElement('strong');heading.textContent='Сцена '+(suggestion.index+1);
  const query=document.createElement('small');query.textContent='Запрос: '+suggestion.query;
  query.style.cssText='overflow-wrap:anywhere;color:#9eac9a;line-height:1.4';
  card.append(heading,query);
  if(suggestion.match){
   const pic=document.createElement('img');pic.src=suggestion.match.thumbUrl;
   pic.alt='Предложение для сцены '+(suggestion.index+1);
   pic.loading='lazy';pic.decoding='async';pic.style.cssText='width:100%;height:130px;object-fit:cover;border-radius:7px';
   const name=document.createElement('small');name.textContent=suggestion.match.title.slice(0,85);
   name.style.cssText='overflow-wrap:anywhere;color:#cedac9';
   const link=document.createElement('a');link.href=suggestion.match.pageUrl;link.target='_blank';
   link.rel='noopener noreferrer';link.textContent='Источник · '+suggestion.match.license;
   link.style.cssText='font-size:10px;color:#a7d9a6';
   const choose=document.createElement('label');
   choose.style.cssText='display:flex;align-items:center;gap:8px;font-size:11px;line-height:1.5;color:#ddebd7';
   const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=false;
   checkbox.addEventListener('change',()=>{suggestion.accepted=checkbox.checked;byId('commons-smart-apply').disabled=busy||!suggestions.some(x=>x.match&&x.accepted);});
   choose.append(checkbox,document.createTextNode('Я просмотрел фото и подтверждаю сюжет'));
   const caution=document.createElement('small');
   caution.textContent=suggestion.reason||'Название совпало с запросом, проверь содержание фотографии';
   caution.style.cssText='font-size:10px;line-height:1.4;color:#d2bb88';
   card.append(pic,name,link,caution,choose);
  }else{
   const note=document.createElement('small');note.textContent='Не найдено достаточно релевантных фотографий. Уточни запрос в раскадровке.';
   note.style.cssText='color:#e5bc99;line-height:1.5';card.append(note);
  }
  root.append(card);
 }
 byId('commons-smart-apply').disabled=busy||!suggestions.some(x=>x.match&&x.accepted);
}
async function suggestScenes(){
 if(busy)return;
 const planner=window.__studioArchivePlan;
 if(!planner?.suggestForScenes)return flash('Модуль подбора архива не загружен');
 if(!auth()){byId('ai-code-open')?.click();return;}
 await sync();
 const scenes=plan(),topic=getModel().topic;
 const empty=scenes.map((scene,i)=>({scene,index:i})).filter(x=>!assets.clips?.includes(sceneKey(x.index)));
 if(!empty.length)return flash('Все сцены уже содержат изображения.');
 // The backend allows 10 archival photos per project.
 const shortlist=empty.slice(0,10);
 const queries=[...new Set(shortlist.map(({scene})=>planner.queryFor(scene,topic)))].filter(q=>q.length>=3);
 if(!queries.length)return flash('Укажи тему или поисковые запросы для сцен.');
 busy=true;resetSuggestions();await sync({refresh:false});
 const lookup={};let errors=0;
 try{
  for(const [i,q] of queries.entries()){
   status('Подбираем кадры под сценарий: поиск '+(i+1)+' из '+queries.length+' · '+q);
   try{
    const data=await request('search?'+new URLSearchParams({q}));
    lookup[q]=Array.isArray(data.items)?data.items:[];
   }catch(error){
    errors++;
    lookup[q]=[];
    if(/лимит|429|Wikimedia API/.test(String(error.message)))break;
   }
  }
  const proposals=planner.suggestForScenes({
   scenes:shortlist.map(x=>x.scene),topic,resultsByQuery:lookup,
   existingTitles:Object.values(assets.clipSources||{}).map(x=>x.title).filter(Boolean)
  });
  suggestions=proposals.map((x,i)=>({...x,index:shortlist[i].index,accepted:false}));
  drawSuggestions();
  const matches=suggestions.filter(x=>x.match).length;
  status('Найдено '+matches+' возможных совпадений из '+shortlist.length+' сцен. Ничего не выбрано автоматически.'+
   (errors?' Не удалось выполнить '+errors+' запросов.':'')+
   ' Открой фотографии, убедись в сюжете и только затем отметь подходящие.');
  return {found:matches,missing:shortlist.length,errors};
 }catch(error){status('Подбор архивных кадров не удался: '+String(error.message).slice(0,170));}
 finally{busy=false;await sync({refresh:false});}
}
async function applySuggestions(){
 if(busy||!suggestions.length)return;
 await sync();
 const ready=suggestions.filter(x=>x.accepted&&x.match&&!assets.clips?.includes(sceneKey(x.index)));
 if(!ready.length)return flash('Нет подтверждённых кадров для импорта.');
 const wantRender=byId('commons-auto-render').checked;
 if(!confirm('Загрузить '+ready.length+' выбранных архивных фотографий в пустые сцены?'+
  (wantRender?' Если все кадры и качественная озвучка готовы, автоматически запустится монтаж MP4.':'')+
  ' Авторские права и соответствие сюжету необходимо проверить.'))return;
 busy=true;await sync({refresh:false});
 let imported=0,errors=0;
 try{
  for(const x of ready){
   if(await add(x.match,x.index,{automatic:true})){
    imported++;assets.clips.push(sceneKey(x.index));x.accepted=false;
   }else{errors++;break;}
  }
  await sync();await refreshAssets();
  resetSuggestions();
  const readyToFinish=wantRender&&!errors
   &&assets.voice&&assets.voiceSource!=='espeak-ng'&&plan().length>0
   &&plan().every((_,i)=>assets.clips?.includes(sceneKey(i)));
  if(readyToFinish){
   status('Кадры и качественный голос готовы. Запускаем автоматический монтаж MP4…');
   await autoAssemble({alreadyApproved:true});
  }else{
   status('Импортировано '+imported+' архивных фото.'+
     (errors?' Остальные оставлены без изменений после ошибки.':'')+
     (wantRender?' Для автоматического MP4 ещё нужны все кадры и качественная озвучка.':' Проверь кадры в монтаже и скачай список источников.'));
  }
 }finally{busy=false;await sync({refresh:false});}
}

async function credits(){
 if(busy)return;
 try{
  const result=await request('credits?'+new URLSearchParams({projectId:getModel().id}));
  const lines=['ИСТОЧНИКИ КАДРОВ · ГОЛОСОВАЯ STUDIO','Проект: '+getModel().id,'','Для исторических фото и видео CC BY обязательны автор, ссылка на источник и лицензия в описании опубликованного ролика.',''];
  for(const item of result.items||[]){
   lines.push('Сцена '+item.scene,'Файл: '+item.title,'Тип материала: '+(item.medium||'архивный кадр'),'Источник: '+item.sourcePage,
   'Лицензия: '+item.license,'Указать автора обязательно: '+(item.attributionRequired?'да':'нет'),'Ссылка на лицензию: '+(item.licenseUrl||'—'),
   'Автор: '+(item.creator||'не указан'),'');
  }
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='golosovaya-archive-credits.txt';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  flash('Экспортирован список источников · '+(result.items||[]).length+' файлов');
 }catch(error){flash('Не удалось получить источники: '+error.message);}
}
function reset(){
 resetSuggestions();
 if(byId('commons-auto-render'))byId('commons-auto-render').checked=false;
 items=[];videos=[];assets={clips:[]};
 byId('commons-video-results')?.replaceChildren();
 byId('commons-query').value='';byId('commons-results').replaceChildren();
 status('Введите тему на русском или английском и нажмите «Найти кадры».');
 sync({refresh:false}).catch(()=>{});
}
function init(options){
 getModel=options.getModel;refreshAssets=options.refreshAssets;autoAssemble=options.autoAssemble||autoAssemble;flash=options.flash;
 resetSuggestions();
 byId('commons-search').addEventListener('click',search);
 byId('commons-video-search')?.addEventListener('click',searchVideos);
 byId('commons-video-query')?.addEventListener('keydown',event=>{if(event.key==='Enter')searchVideos();});
 byId('commons-fill').addEventListener('click',fill);
 byId('commons-credits').addEventListener('click',credits);
 byId('commons-smart').addEventListener('click',suggestScenes);
 byId('commons-illustrate')?.addEventListener('click',illustrateEmptyScenes);
 byId('commons-smart-apply').addEventListener('click',applySuggestions);
 const q=byId('commons-query');q.addEventListener('keydown',event=>{if(event.key==='Enter')search();});
 sync({refresh:false}).catch(()=>{});
}
window.__studioCommons=Object.freeze({init,reset,sync,resetSuggestions,suggestScenes});
})();
