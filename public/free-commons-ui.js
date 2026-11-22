// Lightweight archival-media browser. No third-party API keys are used.
// The Studio backend rechecks each file's license before it can be imported.
(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const BASE='/api/video/free/commons/';
let getModel=()=>({}),refreshAssets=async()=>{},flash=()=>{},items=[],busy=false,assets={clips:[]};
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
 byId('commons-fill').disabled=busy||!items.length||!plan().some((_,i)=>!assets.clips?.includes(sceneKey(i)));
 byId('commons-credits').disabled=busy;
}
function draw(){
 const root=byId('commons-results');root.replaceChildren();
 for(const item of items){
  const div=document.createElement('div');div.style.cssText='display:flex;flex-direction:column;gap:7px;padding:9px;border-radius:10px;background:#0d1711;border:1px solid #344937';
  const picture=document.createElement('img');picture.loading='lazy';picture.decoding='async';
  picture.alt=item.title;picture.style.cssText='width:100%;height:125px;object-fit:cover;border-radius:7px';
  if(typeof item.thumbUrl==='string'&&item.thumbUrl.startsWith('https://upload.wikimedia.org/wikipedia/commons/'))picture.src=item.thumbUrl;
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
  status(items.length?'Найдено '+items.length+' архивных фото CC0 / public domain. Выбери кадр и сцену.':'Фото с разрешёнными метками не найдены. Попробуй более общую тему или английские ключевые слова.');
 }catch(error){items=[];draw();status('Ошибка поиска: '+error.message);}
 finally{busy=false;await sync({refresh:false});}
}
async function add(item,index,{automatic=false}={}){
 if(!automatic&&busy)return false;
 if(!Number.isInteger(index)||index<0||index>=plan().length)return false;
 const existing=assets.clips?.includes(sceneKey(index));
 if(existing&&automatic)return false;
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
 if(busy)return;
 await sync();
 const missing=plan().map((_,i)=>i).filter(i=>!assets.clips?.includes(sceneKey(i)));
 if(!items.length||!missing.length)return flash('Сначала найди архивные фотографии и проверь пустые сцены.');
 const count=Math.min(items.length,missing.length);
 if(!confirm('Взять '+count+' проверенных архивных изображений и заполнить пустые сцены? Изображения могут отличаться от сюжета, проверь их перед публикацией.'))return;
 busy=true;await sync({refresh:false});let added=0,broken=false;
 try{
  for(let i=0;i<count;i++){
   if(await add(items[i],missing[i],{automatic:true})){added++;assets.clips.push(sceneKey(missing[i]));}
   else{broken=true;break;}
  }
  await sync();await refreshAssets();
  status('Добавлено '+added+' архивных изображений.'+(broken?' Дальнейший импорт остановлен из-за ошибки.':'')+' Проверь соответствие сцен сюжету.');
 }finally{busy=false;await sync({refresh:false});}
}
async function credits(){
 if(busy)return;
 try{
  const result=await request('credits?'+new URLSearchParams({projectId:getModel().id}));
  const lines=['ИСТОЧНИКИ КАДРОВ · ГОЛОСОВАЯ STUDIO','Проект: '+getModel().id,''];
  for(const item of result.items||[]){
   lines.push('Сцена '+item.scene,'Файл: '+item.title,'Источник: '+item.sourcePage,
   'Лицензия: '+item.license,'Ссылка на лицензию: '+(item.licenseUrl||'—'),
   'Автор: '+(item.creator||'не указан'),'');
  }
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='golosovaya-archive-credits.txt';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  flash('Экспортирован список источников · '+(result.items||[]).length+' файлов');
 }catch(error){flash('Не удалось получить источники: '+error.message);}
}
function reset(){
 items=[];assets={clips:[]};
 byId('commons-query').value='';byId('commons-results').replaceChildren();
 status('Введите тему на русском или английском и нажмите «Найти кадры».');
 sync({refresh:false}).catch(()=>{});
}
function init(options){
 getModel=options.getModel;refreshAssets=options.refreshAssets;flash=options.flash;
 byId('commons-search').addEventListener('click',search);
 byId('commons-fill').addEventListener('click',fill);
 byId('commons-credits').addEventListener('click',credits);
 const q=byId('commons-query');q.addEventListener('keydown',event=>{if(event.key==='Enter')search();});
 sync({refresh:false}).catch(()=>{});
}
window.__studioCommons=Object.freeze({init,reset,sync});
})();
