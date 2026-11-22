// Original CPU-only soundtrack panel. Uses the existing private project code
// and existing FFmpeg uploaded-music mixer, never a metered music API.
(function(global){
'use strict';
const el=id=>document.getElementById(id);
let getModel=()=>({}),getCode=()=>'',refreshAssets=async()=>{},flash=()=>{},askCode=()=>{},persist=()=>{};
let busy=false,lastProject='',musicKind=null,musicReady=false,previewUrl=null;
const endpoint=(action,projectId)=>'/api/video/free/'+action+'?'+new URLSearchParams({projectId});
function message(content){
 const target=el('free-music-state');if(target)target.textContent=String(content).slice(0,320);
}
function resetAudio(){
 if(previewUrl&&global.URL?.revokeObjectURL)global.URL.revokeObjectURL(previewUrl);
 previewUrl=null;
 const player=el('free-music-player');
 if(player){player.removeAttribute('src');player.load?.();player.hidden=true;}
}
function sync(assets){
 const project=getModel().id||'';
 if(project!==lastProject){lastProject=project;resetAudio();musicReady=false;musicKind=null;}
 if(assets){
  musicKind=assets.musicKind||null;
  musicReady=Boolean(assets.music);
  if(musicKind==='procedural'&&!busy)
   message('✓ Оригинальная музыка готова. Её можно прослушать или выбрать для монтажа.');
 }
 const submit=el('free-music-generate'),preview=el('free-music-preview');
 if(submit)submit.disabled=busy||!project;
 if(preview)preview.disabled=busy||!project||musicKind!=='procedural'||!musicReady;
}
async function generate(){
 if(busy)return;
 const project=getModel().id;
 if(!project)return flash('Сначала создай проект.');
 if(!getCode())return askCode();
 const mood=el('free-music-mood').value;
 const seconds=Number(el('free-music-duration').value);
 if(!Number.isInteger(seconds)||seconds<12||seconds>65)return flash('Длительность: от 12 до 65 секунд.');
 const replace=musicReady;
 if(replace&&!confirm('Заменить текущую музыку в монтаже новым оригинальным фоном? Готовое видео не затронется.'))return;
 const seed=Number(el('free-music-variant').value);
 busy=true;sync();
 message('Создаём инструментальный фон на CPU без платного ИИ…');
 try{
  const response=await fetch(endpoint('music',project),{
   method:'POST',
   headers:{'X-Video-Access':getCode(),'Content-Type':'application/json'},
   body:JSON.stringify({mood,duration:seconds,seed,replace}),
   cache:'no-store'
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error||'Не удалось создать дорожку: HTTP '+response.status);
  if(getModel().id!==project){
   message('Музыка сохранена на сервере, но проект был переключён.');return;
  }
  resetAudio();musicReady=true;musicKind='procedural';
  const select=el('render-music-source');
  if(select)select.value='uploaded';
  await refreshAssets();
  const m=getModel();
  if(m.id===project){
   m.renderOptions={...(m.renderOptions||{}),musicMode:'uploaded'};
   persist();
  }
  message('✓ '+seconds+' сек., '+mood+' · готовый WAV. Осталось '+result.remainingProjectAttempts+' попыток на проект.');
  flash('Оригинальная фоновая музыка подключена к FFmpeg. API-расходов нет.');
 }catch(error){message('Музыка: '+String(error?.message||error).slice(0,240));}
 finally{busy=false;sync();}
}
async function preview(){
 const project=getModel().id;
 if(busy||!getCode()||musicKind!=='procedural'||!musicReady)return;
 busy=true;sync();message('Загружаем WAV для прослушивания…');
 try{
  const response=await fetch(endpoint('music-file',project),{
   headers:{'X-Video-Access':getCode()},cache:'no-store'
  });
  if(!response.ok)throw Error('WAV недоступен: HTTP '+response.status);
  const blob=await response.blob();
  if(getModel().id!==project)return;
  resetAudio();previewUrl=global.URL.createObjectURL(blob);
  const audio=el('free-music-player');
  audio.src=previewUrl;audio.hidden=false;
  message('✓ Дорожка загружена. Нажми Play для прослушивания.');
 }catch(error){message('Прослушивание: '+String(error?.message||error).slice(0,220));}
 finally{busy=false;sync();}
}
function init(options){
 getModel=options.getModel;getCode=options.getCode;
 refreshAssets=options.refreshAssets;flash=options.flash;askCode=options.askCode;
 persist=options.persist||(()=>{});
 el('free-music-generate')?.addEventListener('click',generate);
 el('free-music-preview')?.addEventListener('click',preview);
 const duration=el('free-music-duration');
 if(duration)duration.value=String(Math.min(65,Math.max(12,Math.round(Number(getModel().duration)||40))));
 sync();
}
global.__studioFreeMusicUI=Object.freeze({init,sync,generate,preview});
})(window);
