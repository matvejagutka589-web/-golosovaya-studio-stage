// Topic -> locally generated factual draft -> 3 director storyboard concepts.
// NO paid model calls. Qwen is opt-in by clicking "from topic" and works only
// when device WebGPU is available; otherwise the no-AI template is clearly marked.
// A human reviews historical claims before photos, voice or video are produced.
(function(global){
'use strict';
const $=id=>document.getElementById(id);
let api=null,busy=false,revision=0;
const message=text=>{const node=$('topic-workflow-status');if(node)node.textContent=String(text).slice(0,350);};
function sync(){
 const start=$('topic-workflow-start'),approve=$('topic-workflow-approve');
 if(start)start.disabled=busy;
 if(approve)approve.disabled=busy;
}
function clearApproval(){
 const m=api?.getModel?.();
 if(m)m.factsReviewed=false;
 const checkbox=$('topic-facts-reviewed');if(checkbox)checkbox.checked=false;
 api?.persist?.();
}
async function draft(){
 if(busy)return false;
 api.readBrief();
 const m=api.getModel(),project=m.id,topic=String(m.topic||'').trim(),duration=Number(m.duration);
 if(topic.length<6){message('Напиши тему хотя бы из шести символов.');return false;}
 if(!Number.isInteger(duration)||duration<12||duration>65){
  message('Бесплатный автоконвейер поддерживает ролики от 12 до 65 секунд. Измени длительность в настройках.');return false;
 }
 if((m.script?.trim()||m.concepts?.length)&&!confirm('Заменить имеющийся сценарий и раскадровку? Прикреплённые файлы проекта остаются на сервере, а план монтажа будет создан заново.')){
  message('Существующий сценарий и раскадровка сохранены.');return false;
 }
 if(!confirm('Подготовить черновик сценария и раскадровку бесплатно? Qwen3 будет работать только на твоём устройстве, если поддерживается WebGPU. Иначе создадим шаблон для доработки. Исторические факты нужно проверить перед монтажом.'))return false;
 busy=true;sync();const own=++revision;
 message('Готовим сценарий на устройстве. Платные AI API не используются…');
 try{
  const client=global.__studioFreeQwen;
  const local=Boolean(client?.supported?.());
  let result,origin,localShots=null,shotWarning='';
  if(local){
   result=await client.generateScript({
    topic,duration,genre:m.genre,pace:m.pace,
    onProgress:text=>{if(own===revision)message(String(text||'Генерируем локальный сценарий…'));}
   });
   if(!result||result.execution!=='device'||result.source!=='ai')
    throw Error('Локальная модель не подтвердила выполнение без внешнего AI API.');
   origin='ИИ · локальная Qwen3 · проверь факты';
   // Reuse the local model for a scene-specific storyboard, if supported.
   // An invalid second response falls back safely to deterministic camera shots.
   if(typeof client.generateShots==='function'){
    try{
     const count=Math.max(3,Math.min(10,Math.ceil(duration/5)));
     message('Qwen3 подбирает действия и архивные поисковые запросы для '+count+' сцен…');
     const generated=await client.generateShots({
      topic,script:result.script,sceneCount:count,style:m.style||'cinematic',
      onProgress:text=>{if(own===revision)message(String(text||'Создаём раскадровку локально…'));}
     });
     if(generated?.execution!=='device'||!Array.isArray(generated.shots)||generated.shots.length!==count)
      throw Error('Нет подтверждённой локальной раскадровки');
     localShots=generated;
    }catch(error){
     shotWarning=' Локальная раскадровка недоступна: использованы стандартные ракурсы.';
    }
   }
  }else{
   result=api.localDraft();
   origin='Шаблон · без ИИ · требуется переписать';
  }
  if(own!==revision||api.getModel().id!==project||api.getModel().topic!==topic||
   Number(api.getModel().duration)!==duration)
   throw Error('Параметры проекта изменились. Старый результат не применён.');
  if(typeof result?.script!=='string'||result.script.trim().length<40)
   throw Error('Недостаточно текста для раскадровки.');
  api.assignScript(result,origin);
  const current=api.getModel();
  current.factsReviewed=false;
  current.topicTemplateBase=local?null:current.script;
  current.concepts=api.buildConcepts();
  if(localShots&&Array.isArray(current.concepts?.[0]?.scenes)&&
   current.concepts[0].scenes.length===localShots.shots.length){
   const first=current.concepts[0];
   first.description=String(localShots.description||first.description).slice(0,260);
   first.world=String(localShots.world||first.world).slice(0,1700);
   for(let i=0;i<first.scenes.length;i++){
    const scene=first.scenes[i];
    scene.shot=String(localShots.shots[i]).slice(0,220);
    scene.archiveQuery=String(localShots.archiveQueries?.[i]||'').slice(0,120);
    if(typeof api.makeScenePrompt==='function')
     scene.prompt=api.makeScenePrompt({shot:scene.shot,narration:scene.narration,index:0,i});
   }
  }
  if(!Array.isArray(current.concepts)||current.concepts.length!==3||
   current.concepts.some(c=>!Array.isArray(c.scenes)||c.scenes.length<1||c.scenes.length>10))
    throw Error('План сцен превышает возможности бесплатного монтажа.');
  current.director=0;
  api.renderConcepts();
  api.renderScenes();
  api.updateSummary();
  api.persist();
  api.switchStage('script');
  const chk=$('topic-facts-reviewed');if(chk)chk.checked=false;
  message(local
   ?'✓ Локальная Qwen3 подготовила сценарий и три раскадровки. Проверь все факты и затем подтверди текст ниже.'+shotWarning
   :'✓ Подготовлен черновой шаблон и три раскадровки. Это НЕ достоверный сценарий: допиши факты и проверь источники перед продолжением.');
  return true;
 }catch(error){
  message('Подготовка темы: '+String(error?.message||error).slice(0,230));
  return false;
 }finally{busy=false;sync();}
}
async function approve(){
 if(busy)return false;
 api.listenInput();
 const m=api.getModel(),verified=$('topic-facts-reviewed')?.checked;
 if(!verified){
  message('Проверь факты и отметь подтверждение перед запуском конвейера.');
  return false;
 }
 if(m.topicTemplateBase&&m.script.trim()===m.topicTemplateBase.trim()){
  message('Шаблон без ИИ нельзя выдавать за готовую историю. Сначала замени общие фразы фактами из проверенных источников.');return false;
 }
 if(typeof m.script!=='string'||m.script.trim().length<40){
  message('Нужно минимум 40 символов проверенного сценария.');return false;
 }
 if(!m.concepts?.length){
  m.concepts=api.buildConcepts();
  m.director=0;
 }
 if(!m.concepts[Number(m.director)]?.scenes?.length||
  m.concepts[Number(m.director)].scenes.length>10){
  message('Раскадровка не готова к монтажу.');return false;
 }
 m.factsReviewed=true;api.persist();
 api.renderConcepts();api.renderScenes();api.updateSummary();
 api.switchStage('production');
 message('✓ Сценарий подтверждён. Проверяем архивные кадры, озвучку и музыку…');
 await api.refreshAssets();
 return api.autoPrepare({alreadyApproved:true});
}
function init(options){
 api=options;
 $('topic-workflow-start')?.addEventListener('click',()=>draft());
 $('topic-workflow-approve')?.addEventListener('click',()=>approve());
 $('topic-facts-reviewed')?.addEventListener('change',()=>{
  const m=api.getModel();
  if(!$('topic-facts-reviewed').checked)m.factsReviewed=false;
  api.persist();
 });
 const m=api.getModel();
 const chk=$('topic-facts-reviewed');if(chk)chk.checked=Boolean(m.factsReviewed);
 message('Тема → черновик сценария → три раскадровки. Дальше потребуется проверка фактов и кадров.');
 sync();
}
global.__studioTopicWorkflow=Object.freeze({init,draft,approve,clearApproval,sync});
})(window);
